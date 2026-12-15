package tlg

import (
	"fmt"
	"os"
	"strings"
	"time"

	"github.com/amirdaaee/TGMon/internal/log"
	"github.com/celestix/gotgproto"
	"github.com/celestix/gotgproto/sessionMaker"
	"github.com/glebarez/sqlite"
	"github.com/gotd/contrib/middleware/floodwait"
	"github.com/gotd/contrib/middleware/ratelimit"
	"github.com/gotd/td/telegram"
	"go.uber.org/zap"
	"golang.org/x/time/rate"
)

//go:generate mockgen -source=client.go -destination=../../mocks/tlg/client.go -package=mocks_tlg
type IClient interface {
	Connect() error
	GetClient() *gotgproto.Client
}

type client struct {
	sessCfg *SessionConfig
	client  *gotgproto.Client
	token   string
}

func (tc *client) Connect() error {
	ll := tc.getLogger("Connect")
	if tc.client != nil {
		ll.Warn("client is already connected")
		return nil
	}
	ll.Info("connecting to tg")
	cl, err := tc.getTgClient()
	if err != nil {
		return fmt.Errorf("can not get tg client: %w", err)
	}
	tc.client = cl
	return nil
}
func (tc *client) GetClient() *gotgproto.Client {
	return tc.client
}
func (tc *client) getTgClient() (*gotgproto.Client, error) {
	ll := tc.getLogger("getTgClient")
	sessCfg := tc.sessCfg
	if err := os.Mkdir(sessCfg.SessionDir, os.ModePerm); err != nil && !os.IsExist(err) {
		return nil, fmt.Errorf("can not create session dir: %s", err)
	}
	ll.Sugar().Debugf("session dir: %s", sessCfg.SessionDir)
	sessionDBPath := fmt.Sprintf("%s/worker-%s.sqlite3", sessCfg.SessionDir, strings.Split(tc.token, ":")[0])
	ll.Sugar().Debugf("session db path: %s", sessionDBPath)
	sessionType := sessionMaker.SqlSession(sqlite.Open(sessionDBPath))
	clOpts := gotgproto.ClientOpts{
		Session:          sessionType,
		DisableCopyright: true,
		Middlewares:      tc.getMiddlewares(),
	}
	if resolver, err := sessCfg.getSocksDialer(); err != nil {
		ll.With(zap.Error(err)).Error("can not get socks dialer. using default")
	} else if resolver != nil {
		ll.Sugar().Debugf("using socks dialer")
		clOpts.Resolver = *resolver
	}
	client, err := gotgproto.NewClient(
		sessCfg.AppID,
		sessCfg.AppHash,
		gotgproto.ClientTypeBot(tc.token),
		&clOpts,
	)
	if err != nil {
		return nil, fmt.Errorf("can not create gotgproto client: %w", err)
	}
	return client, nil
}

func (tc *client) getMiddlewares() []telegram.Middleware {
	ll := tc.getLogger("getMiddlewares")
	rps := tc.sessCfg.RateLimitRPS
	if rps <= 0 {
		rps = 30
	}
	burst := tc.sessCfg.RateLimitBurst
	if burst <= 0 {
		burst = 10
	}
	floodWaitRetries := tc.sessCfg.FloodWaitMaxRetries
	if floodWaitRetries <= 0 {
		floodWaitRetries = 10
	}
	floodWaitMaxWaitSec := tc.sessCfg.FloodWaitMaxWaitSec
	if floodWaitMaxWaitSec <= 0 {
		floodWaitMaxWaitSec = 60
	}
	ll.Sugar().Debugf("telegram middleware configured: rps=%d burst=%d floodwait_max_retries=%d floodwait_max_wait_sec=%d",
		rps, burst, floodWaitRetries, floodWaitMaxWaitSec)
	return []telegram.Middleware{
		floodwait.NewSimpleWaiter().
			WithMaxRetries(uint(floodWaitRetries)).
			WithMaxWait(time.Duration(floodWaitMaxWaitSec) * time.Second),
		ratelimit.New(rate.Limit(float64(rps)), burst),
	}
}
func (tc *client) getLogger(fn string) *zap.Logger {
	return log.Named(log.TlgModule, fmt.Sprintf("%T.%s", tc, fn))
}
func NewTgClient(sessCfg *SessionConfig, token string) IClient {
	return &client{
		sessCfg: sessCfg,
		token:   token,
	}
}
