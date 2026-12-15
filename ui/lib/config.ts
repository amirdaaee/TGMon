export type RuntimeConfig = {
  apiUrl: string;
  minioUrl: string;
  previewFrameMs: number;
};

function stripSlash(value: string): string {
  return value.replace(/\/$/, "");
}

export const DEFAULT_PREVIEW_FRAME_MS = 1000;
const MIN_PREVIEW_FRAME_MS = 200;
const MAX_PREVIEW_FRAME_MS = 10000;

function parsePreviewFrameMs(raw: string | undefined): number {
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    return DEFAULT_PREVIEW_FRAME_MS;
  }
  return Math.min(MAX_PREVIEW_FRAME_MS, Math.max(MIN_PREVIEW_FRAME_MS, Math.round(value)));
}

let apiUrl = "http://localhost:8080";
let minioUrl = "";
let previewFrameMs = DEFAULT_PREVIEW_FRAME_MS;

export function readPublicRuntimeConfig(): RuntimeConfig {
  return {
    apiUrl: stripSlash(
      process.env["NEXT_PUBLIC_API_URL"] || "http://localhost:8080",
    ),
    minioUrl: stripSlash(process.env["NEXT_PUBLIC_MINIO_URL"] || ""),
    // Read off the environment at request time, so the interval can be tuned
    // per deployment without rebuilding the image.
    previewFrameMs: parsePreviewFrameMs(process.env["PREVIEW_FRAME_MS"]),
  };
}

export function setRuntimeConfig(config: RuntimeConfig): void {
  apiUrl = stripSlash(config.apiUrl);
  minioUrl = stripSlash(config.minioUrl);
  previewFrameMs = config.previewFrameMs;
}

export function getApiUrl(): string {
  return apiUrl;
}

export function getMinioUrl(): string {
  return minioUrl;
}

export function getPreviewFrameMs(): number {
  return previewFrameMs;
}

export const PAGE_SIZE = 12;

export const RESUME_MIN_SEC = 15;
export const RESUME_END_GAP_SEC = 10;

export function assetUrl(key: string | null | undefined): string | null {
  if (!key || !getMinioUrl()) {
    return null;
  }
  const encoded = key
    .replace(/^\//, "")
    .split("/")
    .map(encodeURIComponent)
    .join("/");
  return `/minio/${encoded}`;
}

export function streamUrl(id: string): string {
  return `${getApiUrl()}/stream/${id}`;
}

export function downloadUrl(id: string): string {
  return `${streamUrl(id)}?d=true`;
}
