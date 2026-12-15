"use client";

import { ApiError, deleteMedia, readMedia } from "@/lib/api";
import { downloadUrl } from "@/lib/config";
import {
  asId,
  formatDate,
  formatDuration,
  formatFileSize,
  mediaTitle,
} from "@/lib/format";
import type { MediaReadRes } from "@/lib/types";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ConfirmDialog } from "./ConfirmDialog";
import { MediaFavorite } from "./MediaFavorite";
import { MediaLike } from "./MediaLike";
import { MediaRating } from "./MediaRating";
import { RandomMediaButton } from "./RandomMediaButton";
import { VideoPlayer } from "./VideoPlayer";
import { WatchPlaylist } from "./WatchPlaylist";

export function WatchView() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const rawId = params.id;
  const id = decodeURIComponent(
    Array.isArray(rawId) ? (rawId[0] ?? "") : (rawId ?? ""),
  );
  const from = searchParams.get("from");
  if (!id) {
    return null;
  }
  return <WatchInner key={id} id={id} from={from} />;
}

function WatchInner({ id, from }: { id: string; from: string | null }) {
  const router = useRouter();
  const backHref =
    from != null && from !== ""
      ? /^\d+$/.test(from)
        ? `/?page=${from}`
        : `/?${from}`
      : "/";
  const fromQs =
    from != null && from !== "" ? `?from=${encodeURIComponent(from)}` : "";

  const [data, setData] = useState<MediaReadRes | null>(null);
  const [error, setError] = useState<{ status: number; message: string } | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    readMedia(id)
      .then((res) => {
        if (cancelled) {
          return;
        }
        setData({
          ...res,
          Media: { ...res.Media, ID: asId(res.Media.ID) },
          pervID: res.pervID ? asId(res.pervID) : null,
          nextID: res.nextID ? asId(res.nextID) : null,
        });
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) {
          return;
        }
        setData(null);
        if (err instanceof ApiError) {
          setError({ status: err.status, message: err.message });
        } else {
          setError({
            status: 0,
            message: err instanceof Error ? err.message : "Could not load video",
          });
        }
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id, reloadKey]);

  function retryLoad() {
    setLoading(true);
    setError(null);
    setReloadKey((k) => k + 1);
  }

  const prevId = data?.pervID ?? null;
  const nextId = data?.nextID ?? null;

  const goPrev = useCallback(() => {
    if (prevId) {
      router.push(`/watch/${encodeURIComponent(prevId)}${fromQs}`);
    }
  }, [prevId, fromQs, router]);

  const goNext = useCallback(() => {
    if (nextId) {
      router.push(`/watch/${encodeURIComponent(nextId)}${fromQs}`);
    }
  }, [nextId, fromQs, router]);

  const handleDelete = useCallback(async () => {
    setDeleting(true);
    setActionError(null);
    try {
      await deleteMedia(id);
      router.push(backHref);
    } catch (err: unknown) {
      setActionError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Could not delete video. Try again.",
      );
      setDeleting(false);
      setConfirmOpen(false);
    }
  }, [id, router, backHref]);

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-6">
          <div>
            <div className="aspect-video animate-pulse rounded-thumb bg-skeleton" />
            <div className="mt-4 h-5 w-1/3 animate-pulse rounded-thumb bg-skeleton" />
          </div>
          <div className="mt-6 hidden space-y-2 lg:mt-0 lg:block">
            <div className="h-4 w-20 animate-pulse rounded-thumb bg-skeleton" />
            <div className="h-16 animate-pulse rounded-control bg-skeleton" />
            <div className="h-16 animate-pulse rounded-control bg-skeleton" />
          </div>
        </div>
      </main>
    );
  }

  if (error || !data) {
    const notFound = error && (error.status === 400 || error.status === 404);
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-16 sm:px-6">
        <div className="max-w-xl">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
            {notFound ? "Video not found" : "Could not load video"}
          </h1>
          <p className="mt-2 text-sm text-muted">
            {notFound
              ? "This video may have been deleted, or the link is no longer valid."
              : (error?.message ??
                "Something went wrong while loading this video.")}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-4">
            {!notFound ? (
              <button
                type="button"
                onClick={retryLoad}
                className="inline-flex h-9 items-center rounded-control border border-border bg-surface px-3 text-sm text-foreground outline-none hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-focus"
              >
                Try again
              </button>
            ) : null}
            <Link
              href="/"
              className="inline-flex h-9 items-center text-sm text-accent hover:underline focus-visible:outline-2 focus-visible:outline-focus"
            >
              Back to library
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const title = mediaTitle(data.Media);
  const duration = data.Media.Meta?.Duration ?? 0;
  const fileSize = formatFileSize(data.Media.Meta?.FileSize ?? 0);
  const mimeType = data.Media.Meta?.MimeType ?? "";
  const formatLabel = mimeType.startsWith("video/")
    ? mimeType.slice("video/".length).toUpperCase()
    : mimeType;
  const added = formatDate(data.Media.CreatedAt ?? data.Meta?.CreatedAt);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
      <Link
        href={backHref}
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
      >
        ← Library
      </Link>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start lg:gap-6">
        <div className="min-w-0">
          <VideoPlayer
            key={data.Media.ID}
            media={data.Media}
            checkpoint={data.Meta?.Checkpoint ?? 0}
            prevId={prevId}
            nextId={nextId}
            onPrev={goPrev}
            onNext={goNext}
          />
          <div className="mt-4">
            <h1 className="text-xl font-semibold leading-snug tracking-tight sm:text-2xl">
              {title}
            </h1>
            <dl className="mt-2.5 flex flex-wrap items-baseline gap-x-5 gap-y-1.5 text-sm">
              {duration > 0 ? (
                <div className="flex items-baseline gap-1.5">
                  <dt className="text-muted">Duration</dt>
                  <dd className="tabular-nums text-foreground">
                    {formatDuration(duration)}
                  </dd>
                </div>
              ) : null}
              {fileSize ? (
                <div className="flex items-baseline gap-1.5">
                  <dt className="text-muted">Size</dt>
                  <dd className="tabular-nums text-foreground">{fileSize}</dd>
                </div>
              ) : null}
              {formatLabel ? (
                <div className="flex items-baseline gap-1.5">
                  <dt className="text-muted">Format</dt>
                  <dd className="text-foreground">{formatLabel}</dd>
                </div>
              ) : null}
              {added ? (
                <div className="flex items-baseline gap-1.5">
                  <dt className="text-muted">Added</dt>
                  <dd className="text-foreground">{added}</dd>
                </div>
              ) : null}
            </dl>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-border pt-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <MediaRating
                mediaId={data.Media.ID}
                score={data.Meta?.Score ?? 0}
              />
              <MediaFavorite
                mediaId={data.Media.ID}
                favorite={Boolean(data.Meta?.IsFavorite)}
              />
              <MediaLike mediaId={data.Media.ID} likes={data.Meta?.Likes ?? 0} />
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-1">
              <RandomMediaButton
                variant="label"
                fromQs={fromQs}
                currentId={id}
                onError={(msg) => setActionError(msg || null)}
              />
              <a
                href={downloadUrl(data.Media.ID)}
                download
                title="Download video"
                className="inline-flex h-9 items-center gap-1.5 rounded-control px-2.5 text-sm text-muted outline-none hover:bg-surface-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-focus motion-safe:transition-colors"
              >
                <DownloadIcon />
                <span>Download</span>
              </a>
              <button
                type="button"
                disabled={deleting}
                onClick={() => {
                  setActionError(null);
                  setConfirmOpen(true);
                }}
                title="Delete video"
                className="inline-flex h-9 items-center gap-1.5 rounded-control px-2.5 text-sm text-muted outline-none hover:bg-surface-hover hover:text-danger focus-visible:ring-2 focus-visible:ring-danger disabled:opacity-60 motion-safe:transition-colors"
              >
                <TrashIcon />
                <span>Delete</span>
              </button>
            </div>
          </div>
          {actionError ? (
            <p className="mt-2 text-sm text-danger" role="alert">
              {actionError}
            </p>
          ) : null}
        </div>
        <WatchPlaylist
          currentId={id}
          current={data}
          fromQs={fromQs}
          className="mt-8 lg:mt-0 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto"
        />
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Delete this video?"
        description={`This permanently deletes "${title}" and cannot be undone.`}
        confirmLabel="Delete video"
        pendingLabel="Deleting…"
        pending={deleting}
        danger
        onConfirm={() => void handleDelete()}
        onCancel={() => setConfirmOpen(false)}
      />
    </main>
  );
}

function DownloadIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden
    >
      <path d="M12 3v12m0 0 4-4m-4 4-4-4M5 21h14" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden
    >
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
  );
}
