"use client";

import { useCallback, useEffect, useState } from "react";
import { patchMediaMeta } from "@/lib/api";

type Props = {
  mediaId: string;
  likes: number;
};

export function MediaLike({ mediaId, likes: initialLikes }: Props) {
  const [likes, setLikes] = useState(initialLikes);
  const [liked, setLiked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const storageKey = `tgmon:liked:${mediaId}`;

  useEffect(() => {
    setLikes(initialLikes);
    setError("");
    try {
      setLiked(window.localStorage.getItem(storageKey) === "1");
    } catch {
      setLiked(false);
    }
  }, [initialLikes, mediaId, storageKey]);

  const toggleLike = useCallback(() => {
    const prevLikes = likes;
    const prevLiked = liked;
    const nextLiked = !prevLiked;
    const next = Math.max(0, likes + (nextLiked ? 1 : -1));
    setLiked(nextLiked);
    setLikes(next);
    setSaving(true);
    setError("");
    void patchMediaMeta(mediaId, { Likes: next })
      .then(() => {
        try {
          if (nextLiked) {
            window.localStorage.setItem(storageKey, "1");
          } else {
            window.localStorage.removeItem(storageKey);
          }
        } catch {
          // Storage is optional; the like is already saved on the server.
        }
      })
      .catch(() => {
        setLiked(prevLiked);
        setLikes(prevLikes);
        setError("Could not save like. Try again.");
      })
      .finally(() => {
        setSaving(false);
      });
  }, [mediaId, likes, liked, storageKey]);

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={saving}
        onClick={toggleLike}
        aria-pressed={liked}
        aria-label={liked ? "Remove like" : "Like this video"}
        title={liked ? "Remove like" : "Like this video"}
        className={`inline-flex h-9 items-center gap-1.5 rounded-control px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-60 motion-safe:transition-colors ${
          liked ? "text-accent" : "text-muted hover:text-foreground"
        }`}
      >
        <HeartIcon filled={liked} />
        <span>{liked ? "Liked" : "Like"}</span>
        <span className="tabular-nums">{likes}</span>
      </button>
      {error ? (
        <span role="alert" className="text-xs text-danger">
          {error}
        </span>
      ) : null}
    </span>
  );
}

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden
    >
      <path d="M12 21s-7.2-4.6-9.4-9.1C1.2 8.7 3.1 5.5 6.6 5.2c1.8-.2 3.4.7 4.4 2.1 1-1.4 2.6-2.3 4.4-2.1 3.5.3 5.4 3.5 4 6.7C19.2 16.4 12 21 12 21Z" />
    </svg>
  );
}
