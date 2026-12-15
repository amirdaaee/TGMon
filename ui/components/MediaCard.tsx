import { assetUrl, downloadUrl } from "@/lib/config";
import {
  formatDuration,
  formatFileSize,
  isResumable,
  mediaTitle,
} from "@/lib/format";
import type { JobTypeEnum, MediaWithMeta } from "@/lib/types";
import Link from "next/link";
import { JobStatusBadges } from "./JobStatusBadges";
import { PlaceholderThumb } from "./PlaceholderThumb";

export function MediaCard({
  item,
  fromQs,
  selected,
  pendingJobs = [],
  onToggleSelect,
}: {
  item: MediaWithMeta;
  /** Encoded library search string for watch back-nav (may be empty). */
  fromQs: string;
  selected: boolean;
  pendingJobs?: JobTypeEnum[];
  onToggleSelect: (id: string) => void;
}) {
  const media = item.Media;
  const meta = item.Meta;
  const id = String(media.ID);
  const title = mediaTitle(media);
  const duration = media.Meta?.Duration ?? 0;
  const fileSize = formatFileSize(media.Meta?.FileSize ?? 0);
  const score = meta?.Score ?? 0;
  const likes = meta?.Likes ?? 0;
  const isFavorite = Boolean(meta?.IsFavorite);
  const checkpoint = meta?.Checkpoint ?? 0;
  const thumb = assetUrl(media.Thumbnail);
  const resumable = isResumable(checkpoint, duration);
  const progress = duration > 0 ? Math.min(1, checkpoint / duration) : 0;
  const overlayReveal =
    "opacity-100 lg:[@media(hover:hover)_and_(pointer:fine)]:opacity-0 lg:[@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100 lg:[@media(hover:hover)_and_(pointer:fine)]:focus-visible:opacity-100";

  return (
    <article
      className={`group relative overflow-hidden rounded-thumb bg-surface outline-none motion-safe:transition-[transform,box-shadow] motion-safe:hover:-translate-y-0.5 ${
        selected ? "ring-2 ring-accent" : ""
      }`}
    >
      <button
        type="button"
        aria-label={selected ? "Deselect video" : "Select video"}
        aria-pressed={selected}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onToggleSelect(id);
        }}
        className={`absolute top-2 left-2 z-20 flex h-7 w-7 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-focus ${
          selected
            ? "bg-accent text-accent-fg opacity-100"
            : `bg-overlay/80 text-overlay-fg ${overlayReveal}`
        }`}
      >
        <CheckIcon />
      </button>
      <a
        href={downloadUrl(id)}
        download
        aria-label="Download video"
        title="Download"
        className={`absolute top-2 z-20 flex h-7 w-7 items-center justify-center rounded-full bg-overlay/80 text-overlay-fg outline-none focus-visible:ring-2 focus-visible:ring-focus ${overlayReveal} ${
          isFavorite ? "right-11" : "right-2"
        }`}
      >
        <DownloadIcon />
      </a>
      <Link
        href={
          fromQs
            ? `/watch/${encodeURIComponent(id)}?from=${encodeURIComponent(fromQs)}`
            : `/watch/${encodeURIComponent(id)}`
        }
        className="block outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-inset"
      >
        <div className="relative aspect-video overflow-hidden bg-thumb">
          {thumb ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={thumb}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover"
            />
          ) : (
            <PlaceholderThumb duration={duration} className="h-full w-full" />
          )}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-overlay/0 motion-safe:transition-colors group-hover:bg-overlay/35">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-overlay/75 text-overlay-fg opacity-0 group-hover:opacity-100 motion-safe:transition-opacity">
              <PlayIcon />
            </span>
          </div>
          {isFavorite ? (
            <span
              className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-overlay/80 text-accent"
              title="Favorite"
              aria-label="Favorite"
            >
              <HeartIcon filled />
            </span>
          ) : null}
          <JobStatusBadges jobs={pendingJobs} />
          {duration > 0 ? (
            <span className="absolute right-2 bottom-2 rounded-thumb bg-overlay/80 px-1.5 py-0.5 text-[11px] tabular-nums text-overlay-fg">
              {formatDuration(duration)}
            </span>
          ) : null}
          {resumable ? (
            <div className="absolute inset-x-0 bottom-0 h-1 bg-overlay/60">
              <div
                className="h-full bg-accent"
                style={{ width: `${progress * 100}%` }}
              />
            </div>
          ) : null}
        </div>
        <div className="px-3 py-2.5">
          <h2
            className="truncate text-sm font-medium text-foreground"
            title={title}
          >
            {title}
          </h2>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-muted">
            <span className="truncate">{fileSize}</span>
            {score > 0 || likes > 0 ? (
              <span className="inline-flex shrink-0 items-center gap-2">
                {score > 0 ? (
                  <span className="inline-flex items-center gap-0.5 text-accent">
                    <StarIcon />
                    <span className="tabular-nums">{score}</span>
                  </span>
                ) : null}
                {likes > 0 ? (
                  <span className="inline-flex items-center gap-0.5">
                    <HeartIcon filled />
                    <span className="tabular-nums">{likes}</span>
                  </span>
                ) : null}
              </span>
            ) : null}
          </div>
        </div>
      </Link>
    </article>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden>
      <path d="m9.5 16.2-3.7-3.7 1.4-1.4 2.3 2.3 5.3-5.3 1.4 1.4-6.7 6.7Z" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden
    >
      <path d="M12 3v12m0 0 4-4m-4 4-4-4M5 21h14" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden>
      <path d="M8 5.14v13.72L19 12 8 5.14Z" />
    </svg>
  );
}

function HeartIcon({ filled }: { filled?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden
    >
      <path d="M12 21s-7.2-4.6-9.4-9.1C1.2 8.7 3.1 5.5 6.6 5.2c1.8-.2 3.4.7 4.4 2.1 1-1.4 2.6-2.3 4.4-2.1 3.5.3 5.4 3.5 4 6.7C19.2 16.4 12 21 12 21Z" />
    </svg>
  );
}

function StarIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3 w-3 fill-current" aria-hidden>
      <path d="m12 2.5 2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 16.4 6.6 19.3l1-6.1-4.4-4.3 6.1-.9L12 2.5Z" />
    </svg>
  );
}
