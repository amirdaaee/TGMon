"use client";

import type { MediaListParams } from "@/lib/api";
import { MEDIA_SORT_OPTIONS } from "@/lib/mediaListQuery";

const selectClass =
  "rounded-md border border-border bg-surface px-2 py-1.5 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-accent";

const chipClass =
  "rounded-md px-2.5 py-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-accent";

type Props = {
  params: MediaListParams;
  onChange: (patch: Partial<MediaListParams>) => void;
  disabled?: boolean;
};

export function MediaListControls({ params, onChange, disabled }: Props) {
  const seenValue =
    params.seen === true ? "true" : params.seen === false ? "false" : "";

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-1.5 text-sm text-muted">
        <span className="sr-only">Sort</span>
        <select
          className={selectClass}
          disabled={disabled}
          value={params.sort ?? ""}
          onChange={(e) =>
            onChange({ sort: e.target.value || undefined })
          }
        >
          {MEDIA_SORT_OPTIONS.map((opt) => (
            <option key={opt.value || "newest"} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </label>

      <label className="flex items-center gap-1.5 text-sm text-muted">
        <span className="sr-only">Min score</span>
        <select
          className={selectClass}
          disabled={disabled}
          value={params.scoreMin ?? ""}
          onChange={(e) => {
            const v = e.target.value;
            onChange({
              scoreMin: v === "" ? undefined : Number(v),
            });
          }}
        >
          <option value="">Any score</option>
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {n}+ stars
            </option>
          ))}
        </select>
      </label>

      <label className="flex items-center gap-1.5 text-sm text-muted">
        <span className="sr-only">Seen</span>
        <select
          className={selectClass}
          disabled={disabled}
          value={seenValue}
          onChange={(e) => {
            const v = e.target.value;
            onChange({
              seen: v === "" ? undefined : v === "true",
            });
          }}
        >
          <option value="">All</option>
          <option value="true">Seen</option>
          <option value="false">Unseen</option>
        </select>
      </label>

      <button
        type="button"
        disabled={disabled}
        aria-pressed={params.isFavorite === true}
        onClick={() =>
          onChange({
            isFavorite: params.isFavorite === true ? undefined : true,
          })
        }
        className={`${chipClass} ${
          params.isFavorite === true
            ? "bg-accent/20 text-accent"
            : "text-muted hover:bg-surface-hover hover:text-foreground"
        } disabled:opacity-60`}
      >
        Favorites
      </button>
    </div>
  );
}
