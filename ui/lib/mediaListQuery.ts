import type { MediaListParams } from "./api";

export const MEDIA_SORT_OPTIONS = [
  { value: "", label: "Newest" },
  { value: "+createdAt", label: "Oldest" },
  { value: "-score", label: "Highest score" },
  { value: "-likes", label: "Most likes" },
  { value: "-lastPlayedAt", label: "Recently played" },
  { value: "+fileName", label: "Name A–Z" },
] as const;

const ALLOWED_SORTS: Set<string> = new Set(
  MEDIA_SORT_OPTIONS.map((o) => o.value).filter(Boolean),
);

function parseScoreMin(raw: string | null): number | undefined {
  if (raw == null || raw === "") {
    return undefined;
  }
  const n = Number(raw);
  if (Number.isInteger(n) && n >= 0 && n <= 5) {
    return n;
  }
  return undefined;
}

/** Parse library URL search params into list API params. */
export function parseMediaListSearchParams(
  searchParams: URLSearchParams,
): MediaListParams {
  const page = Math.max(0, Number(searchParams.get("page") ?? 0) || 0);
  const sortRaw = searchParams.get("sort") ?? "";
  const sort = ALLOWED_SORTS.has(sortRaw) ? sortRaw : undefined;

  const scoreMin = parseScoreMin(searchParams.get("scoreMin"));

  return { page, sort, scoreMin };
}

export function mediaListParamsActive(params: MediaListParams): boolean {
  return Boolean(params.sort || params.scoreMin != null);
}

/** Serialize list params for the library URL (friendly keys, not mgs ops). */
export function mediaListParamsToSearchParams(
  params: MediaListParams,
): URLSearchParams {
  const out = new URLSearchParams();
  if (params.page != null && params.page > 0) {
    out.set("page", String(params.page));
  }
  if (params.sort) {
    out.set("sort", params.sort);
  }
  if (params.scoreMin != null && params.scoreMin >= 0 && params.scoreMin <= 5) {
    out.set("scoreMin", String(params.scoreMin));
  }
  return out;
}

export function mediaListParamsKey(params: MediaListParams): string {
  return mediaListParamsToSearchParams(params).toString();
}
