"use client";

import type { MediaListParams } from "@/lib/api";
import { MEDIA_SORT_OPTIONS } from "@/lib/mediaListQuery";

const selectClass =
  "rounded-control border border-border bg-surface px-2 py-1.5 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-focus";

type Props = {
  params: MediaListParams;
  onChange: (patch: Partial<MediaListParams>) => void;
  disabled?: boolean;
};

export function MediaListControls({ params, onChange, disabled }: Props) {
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
          <option value="0">No score</option>
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {n}+ stars
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
