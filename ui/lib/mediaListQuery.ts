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

/** Parse library URL search params into list API params. */
export function parseMediaListSearchParams(
  searchParams: URLSearchParams,
): MediaListParams {
  const page = Math.max(0, Number(searchParams.get("page") ?? 0) || 0);
  const sortRaw = searchParams.get("sort") ?? "";
  const sort = ALLOWED_SORTS.has(sortRaw) ? sortRaw : undefined;

  let isFavorite: boolean | undefined;
  if (searchParams.get("isFavorite") === "true") {
    isFavorite = true;
  }

  let seen: boolean | undefined;
  const seenRaw = searchParams.get("seen");
  if (seenRaw === "true") {
    seen = true;
  } else if (seenRaw === "false") {
    seen = false;
  }

  let scoreMin: number | undefined;
  const scoreRaw = searchParams.get("scoreMin");
  if (scoreRaw != null && scoreRaw !== "") {
    const n = Number(scoreRaw);
    if (Number.isInteger(n) && n >= 1 && n <= 5) {
      scoreMin = n;
    }
  }

  return { page, sort, isFavorite, seen, scoreMin };
}

export function mediaListParamsActive(params: MediaListParams): boolean {
  return Boolean(
    params.sort ||
      params.isFavorite === true ||
      params.seen !== undefined ||
      (params.scoreMin != null && params.scoreMin > 0),
  );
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
  if (params.isFavorite === true) {
    out.set("isFavorite", "true");
  }
  if (params.seen === true) {
    out.set("seen", "true");
  } else if (params.seen === false) {
    out.set("seen", "false");
  }
  if (params.scoreMin != null && params.scoreMin > 0) {
    out.set("scoreMin", String(params.scoreMin));
  }
  return out;
}

export function mediaListParamsKey(params: MediaListParams): string {
  return mediaListParamsToSearchParams(params).toString();
}
