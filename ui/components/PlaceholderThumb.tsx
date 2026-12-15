import { formatDuration } from "@/lib/format";

export function PlaceholderThumb({
  duration,
  className = "",
}: {
  duration?: number;
  className?: string;
}) {
  return (
    <div
      className={`flex items-center justify-center bg-thumb ${className}`}
    >
      {duration && duration > 0 ? (
        <span className="text-sm tabular-nums text-muted">
          {formatDuration(duration)}
        </span>
      ) : (
        <svg
          viewBox="0 0 32 20"
          className="h-5 w-8 text-muted/60"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden
        >
          <rect x="1" y="1" width="30" height="18" rx="1" />
          <path d="M2 5h28M2 15h28" />
        </svg>
      )}
    </div>
  );
}
