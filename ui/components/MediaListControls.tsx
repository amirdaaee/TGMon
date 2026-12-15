"use client";

import type { MediaListParams } from "@/lib/api";
import { MEDIA_SORT_OPTIONS } from "@/lib/mediaListQuery";

const selectClass =
  "rounded-control border border-border bg-surface px-2 py-1.5 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-focus";

type Props = {
  params: MediaListParams;
  onChange: (patch: Partial<MediaListParams>) => void;
  onClear?: () => void;
  disabled?: boolean;
};

export function MediaListControls({
  params,
  onChange,
  onClear,
  disabled,
}: Props) {
  const activeCount =
    Number(Boolean(params.sort)) + Number(params.scoreMin != null);

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <label className="flex items-center gap-2 text-sm text-muted">
        <span>Sort</span>
        <select
          className={`${selectClass} ${params.sort ? "border-accent" : ""}`}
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

      <label className="flex items-center gap-2 text-sm text-muted">
        <span>Score</span>
        <select
          className={`${selectClass} ${
            params.scoreMin != null ? "border-accent" : ""
          }`}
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
          <option value="0">No score</option>
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {n}+ stars
            </option>
          ))}
        </select>
      </label>

      {activeCount > 0 ? (
        <div className="flex items-center gap-2">
          <span className="rounded-thumb bg-accent/10 px-2 py-1 text-xs font-medium tabular-nums text-accent">
            {activeCount} active {activeCount === 1 ? "filter" : "filters"}
          </span>
          {onClear ? (
            <button
              type="button"
              onClick={onClear}
              className="rounded-control px-2 py-1 text-sm text-accent outline-none hover:underline focus-visible:ring-2 focus-visible:ring-focus"
            >
              Clear filters
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
