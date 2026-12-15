"use client";

import { useCallback, useEffect, useState } from "react";
import { patchMediaMeta } from "@/lib/api";

type Props = {
  mediaId: string;
  favorite: boolean;
};

export function MediaFavorite({ mediaId, favorite: initialFavorite }: Props) {
  const [favorite, setFavorite] = useState(initialFavorite);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setFavorite(initialFavorite);
    setError("");
  }, [initialFavorite, mediaId]);

  const toggleFavorite = useCallback(() => {
    const prev = favorite;
    const next = !prev;
    setFavorite(next);
    setSaving(true);
    setError("");
    void patchMediaMeta(mediaId, { IsFavorite: next })
      .catch(() => {
        setFavorite(prev);
        setError("Could not save favorite. Try again.");
      })
      .finally(() => {
        setSaving(false);
      });
  }, [mediaId, favorite]);

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={saving}
        onClick={toggleFavorite}
        aria-pressed={favorite}
        aria-label={favorite ? "Remove from favorites" : "Add to favorites"}
        title={favorite ? "Remove from favorites" : "Add to favorites"}
        className={`inline-flex h-9 items-center gap-1.5 rounded-control px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-60 motion-safe:transition-colors ${
          favorite ? "text-accent" : "text-muted hover:text-foreground"
        }`}
      >
        <BookmarkIcon filled={favorite} />
        <span>{favorite ? "Favorited" : "Favorite"}</span>
      </button>
      {error ? (
        <span role="alert" className="text-xs text-danger">
          {error}
        </span>
      ) : null}
    </span>
  );
}

function BookmarkIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M6 4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21l-6-3.5L6 21V4.5Z" />
    </svg>
  );
}
