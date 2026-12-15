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
        <span className="text-2xl text-muted" aria-hidden>
          ▶
        </span>
      )}
    </div>
  );
}
