"use client";

import { useCallback, useEffect, useState } from "react";
import { patchMediaMeta } from "@/lib/api";

type Props = {
  mediaId: string;
  score: number;
};

export function MediaRating({ mediaId, score: initialScore }: Props) {
  const [score, setScore] = useState(initialScore);
  const [hover, setHover] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setScore(initialScore);
    setError("");
  }, [initialScore, mediaId]);

  const display = hover ?? score;

  const rate = useCallback(
    (value: number) => {
      const prev = score;
      const next = value === prev ? 0 : value;
      if (next === prev) {
        return;
      }
      setScore(next);
      setSaving(true);
      setError("");
      void patchMediaMeta(mediaId, { Score: next })
        .catch(() => {
          setScore(prev);
          setError("Could not save rating. Try again.");
        })
        .finally(() => {
          setSaving(false);
        });
    },
    [mediaId, score],
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        role="group"
        aria-label="Rating"
        className="inline-flex items-center gap-0.5"
        onMouseLeave={() => setHover(null)}
      >
        {[1, 2, 3, 4, 5].map((value) => {
          const filled = display >= value;
          const clearing = score === value;
          return (
            <button
              key={value}
              type="button"
              disabled={saving}
              onClick={() => rate(value)}
              onMouseEnter={() => setHover(value)}
              aria-label={
                clearing
                  ? `Clear rating (currently ${value} out of 5)`
                  : `Rate ${value} out of 5`
              }
              aria-pressed={score >= value}
              title={
                clearing
                  ? "Click again to clear rating"
                  : `Rate ${value} out of 5`
              }
              className={`flex h-8 w-8 items-center justify-center rounded-control outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-60 motion-safe:transition-colors ${
                filled
                  ? "text-accent"
                  : "text-border hover:text-accent focus-visible:text-accent"
              }`}
            >
              <StarIcon filled={filled} />
            </button>
          );
        })}
      </div>
      {score > 0 ? (
        <>
          <span className="text-xs tabular-nums text-muted">{score}/5</span>
          <button
            type="button"
            disabled={saving}
            onClick={() => rate(score)}
            className="rounded-control px-1.5 py-0.5 text-xs text-muted outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-60"
          >
            Clear
          </button>
        </>
      ) : (
        <span className="text-xs text-muted">Rate this video</span>
      )}
      {error ? (
        <span role="alert" className="text-xs text-danger">
          {error}
        </span>
      ) : null}
    </div>
  );
}

function StarIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden
    >
      <path d="m12 2.5 2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 16.4 6.6 19.3l1-6.1-4.4-4.3 6.1-.9L12 2.5Z" />
    </svg>
  );
}
