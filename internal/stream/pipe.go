package stream

import (
	"context"
	"fmt"
	"io"
	"sync"
	"time"

	"github.com/amirdaaee/TGMon/internal/log"
	"github.com/amirdaaee/TGMon/internal/tlg"
	"github.com/celestix/gotgproto"
	"github.com/gotd/td/tg"
	"go.uber.org/zap"
)

// calculateBlockSize func determines optimal block size based on the range requested.
// Smaller ranges use smaller blocks to reduce wasted bandwidth during seeks.
func calculateBlockSize(start, end int64) int64 {
	size := end - start + 1

	switch {
	case size < 512*1024: // < 512KB
		return 64 * 1024 // 64KB blocks
	case size < 4*1024*1024: // < 4MB
		return 256 * 1024 // 256KB blocks
	case size < 32*1024*1024: // < 32MB
		return 512 * 1024 // 512KB blocks
	default:
		return 1024 * 1024 // 1MB blocks by default
	}
}

type StreamConfig struct {
	StreamBufferCount int
	StreamConcurrency int
	StreamMaxRetries  int
	StreamTimeoutSec  int
}
type StreamOpts struct {
	Start int64
	End   int64
}

// StreamPipe reads data from Telegram with concurrent prefetching. implements `io.ReadCloser`.
// credits: [teldrive](https://github.com/tgdrive/teldrive/blob/1071a6e8b5a4076cacc5a0989ef245fae517d837/internal/reader/tg_reader.go)
type StreamPipe struct {
	ctx    context.Context
	cancel context.CancelFunc
	ll     *zap.Logger

	// tg connection
	client   *gotgproto.Client
	location tg.InputFileLocationClass

	// range stuff
	start      int64
	end        int64
	blockSize  int64
	totalBytes int64

	// prefetch pipeline
	blockQueue chan []byte

	// current read state
	currentBlock []byte
	blockOffset  int64
	bytesRead    int64

	// lifecycle
	closeOnce sync.Once

	streamConfig *StreamConfig
}

// Read implements io.Reader
func (p *StreamPipe) Read(buf []byte) (n int, err error) {
	ll := p.ll.Named("Read")
	if p.bytesRead >= p.totalBytes {
		ll.Debug("EOF (bytesread == contentLength)")
		return 0, io.EOF
	}

	// need a new block?
	if p.blockOffset >= int64(len(p.currentBlock)) {
		select {
		case block, ok := <-p.blockQueue:
			if !ok {
				if p.bytesRead >= p.totalBytes {
					return 0, io.EOF
				}
				return 0, ErrPipeDrained
			}
			p.currentBlock = block
			p.blockOffset = 0
		case <-p.ctx.Done():
			return 0, p.ctx.Err()
		}
	}

	// copy available data
	n = copy(buf, p.currentBlock[p.blockOffset:])
	p.blockOffset += int64(n)
	p.bytesRead += int64(n)

	return n, nil
}

// Close implements io.Closer.
// it cancels prefetching and releases resources.
func (p *StreamPipe) Close() error {
	p.closeOnce.Do(func() {
		p.cancel()
	})
	return nil
}

// prefetch runs in a goroutine, fetching blocks concurrently and sending to blockQueue.
// Blocks are emitted in order as soon as they become ready (no batch barrier), while
// download concurrency is bounded by StreamConcurrency.
func (p *StreamPipe) prefetch() {
	ll := p.ll.Named("prefetch")
	defer close(p.blockQueue)

	// calc block boundaries
	alignedStart := p.start - (p.start % p.blockSize)
	leftTrim := p.start - alignedStart
	rightTrim := (p.end % p.blockSize) + 1
	totalBlocks := int((p.end - alignedStart + p.blockSize) / p.blockSize)

	concurrency := p.streamConfig.StreamConcurrency
	if concurrency < 1 {
		concurrency = 1
	}
	// Allow a bounded lookahead beyond in-flight requests so a slow block does not
	// prevent scheduling the next block into a free download slot.
	window := concurrency * 2
	if p.streamConfig.StreamBufferCount > 0 && window > p.streamConfig.StreamBufferCount {
		window = p.streamConfig.StreamBufferCount
	}
	if window < concurrency {
		window = concurrency
	}

	type fetchedBlock struct {
		index int
		data  []byte
		err   error
	}

	results := make(chan fetchedBlock, concurrency)
	pending := make(map[int][]byte, window)

	nextFetch := 0
	nextEmit := 0
	inFlight := 0

	launch := func(idx int) {
		blockOffset := alignedStart + int64(idx)*p.blockSize
		go func() {
			data, err := p.downloadBlockWithRetry(blockOffset)
			select {
			case results <- fetchedBlock{index: idx, data: data, err: err}:
			case <-p.ctx.Done():
			}
		}()
	}

	for nextEmit < totalBlocks {
		// Keep the pipeline full while respecting concurrency and lookahead bounds.
		for inFlight < concurrency && nextFetch < totalBlocks && nextFetch-nextEmit < window {
			launch(nextFetch)
			nextFetch++
			inFlight++
		}

		var res fetchedBlock
		select {
		case res = <-results:
			inFlight--
		case <-p.ctx.Done():
			return
		}

		if res.err != nil {
			if p.ctx.Err() == nil {
				ll.Error("block download failed", zap.Error(res.err))
			}
			return
		}
		pending[res.index] = res.data

		// Emit every contiguous block that is ready, in offset order.
		for {
			data, ok := pending[nextEmit]
			if !ok {
				break
			}
			delete(pending, nextEmit)

			dataLen := int64(len(data))
			if totalBlocks == 1 {
				lt := min(leftTrim, dataLen)
				rt := min(rightTrim, dataLen)
				data = data[lt:rt]
			} else if nextEmit == 0 {
				lt := min(leftTrim, dataLen)
				data = data[lt:]
			} else if nextEmit == totalBlocks-1 {
				if dataLen > rightTrim {
					data = data[:rightTrim]
				}
			}
			if data == nil {
				ll.Error("unexpected nil block, aborting prefetch")
				return
			}
			select {
			case p.blockQueue <- data:
			case <-p.ctx.Done():
				return
			}
			nextEmit++
		}
	}
}

// downloadBlockWithRetry fetches a block with exponential backoff retry.
func (p *StreamPipe) downloadBlockWithRetry(offset int64) ([]byte, error) {
	var lastErr error

	// TODO: make configurable later
	backoff := 100 * time.Millisecond   // initial backoff = 100ms
	const maxBackoff = 15 * time.Second // max backoff = 15s

	for attempt := 0; attempt < p.streamConfig.StreamMaxRetries; attempt++ {
		// check context before each attempt
		if p.ctx.Err() != nil {
			return nil, p.ctx.Err()
		}

		ctx, cancel := context.WithTimeout(p.ctx, time.Duration(p.streamConfig.StreamTimeoutSec)*time.Second)
		data, err := p.downloadBlock(ctx, offset)
		cancel()

		if err == nil {
			return data, nil
		}

		lastErr = err

		// don't retry on context cancellation
		if p.ctx.Err() != nil {
			return nil, p.ctx.Err()
		}

		// exponential backoff
		select {
		case <-time.After(backoff):
			backoff *= 2
			// making sure backoff doesn't grow indefinitely in case of persistent failures
			if backoff > maxBackoff {
				backoff = maxBackoff
			}
		case <-p.ctx.Done():
			return nil, p.ctx.Err()
		}
	}

	return nil, fmt.Errorf("%w: %v", ErrMaxRetriesExceeded, lastErr)
}

// downloadBlock fetches a single block from Telegram.
func (p *StreamPipe) downloadBlock(ctx context.Context, offset int64) ([]byte, error) {
	ll := p.ll.Named("downloadBlock")
	ll.Sugar().Debugf("Downloading block at offset %d (block size: %d)", offset, p.blockSize)
	res, err := p.client.API().UploadGetFile(ctx, &tg.UploadGetFileRequest{
		Offset:   offset,
		Limit:    int(p.blockSize),
		Location: p.location,
	})

	if err != nil {
		return nil, err
	}

	switch result := res.(type) {
	case *tg.UploadFile:
		return result.Bytes, nil
	case *tg.UploadFileCDNRedirect:
		// handle CDN redirect if needed (not implemented here, but could be added)
		// https://core.telegram.org/cdn
		return nil, fmt.Errorf("CDN redirect not supported in this implementation (redirect to DC %d)", result.DCID)
	default:
		return nil, fmt.Errorf("unexpected response type: %T", res)
	}
}

// class function which creates a StreamPipe with default configuration.
func NewStreamPipe(
	ctx context.Context,
	client tlg.IClient,
	location tg.InputFileLocationClass,
	streamOpts *StreamOpts,
	streamConfig *StreamConfig,
) (io.ReadCloser, error) {
	start := streamOpts.Start
	end := streamOpts.End
	if start > end {
		return nil, fmt.Errorf("invalid range: start (%d) > end (%d)", start, end)
	}

	ctx, cancel := context.WithCancel(ctx)

	totalBytes := end - start + 1
	blockSize := calculateBlockSize(start, end)

	p := &StreamPipe{
		ctx:          ctx,
		cancel:       cancel,
		ll:           log.GetLogger(log.StreamModule),
		client:       client.GetClient(),
		location:     location,
		start:        start,
		end:          end,
		blockSize:    blockSize,
		totalBytes:   totalBytes,
		blockQueue:   make(chan []byte, streamConfig.StreamBufferCount),
		streamConfig: streamConfig,
	}

	// start prefetching in background
	go p.prefetch()

	return p, nil
}
