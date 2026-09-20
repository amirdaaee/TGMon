import { getToken } from "./auth";
import { getApiUrl } from "./config";
import type {
  ApiErrorBody,
  JobReqDoc,
  LoginPostRes,
  MediaListRes,
  MediaMetaPatchReq,
  MediaReadRes,
  RandomMediaGetRes,
} from "./types";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

function errorMessage(status: number, body: unknown): string {
  if (body && typeof body === "object") {
    const b = body as ApiErrorBody;
    if (b.msg) {
      return b.msg;
    }
    if (b.message) {
      return b.message;
    }
  }
  if (status === 401) {
    return "Invalid username or password";
  }
  if (status === 0) {
    return "Could not reach the server";
  }
  return `Request failed (${status})`;
}

async function parseBody(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

type FetchOpts = {
  method?: string;
  body?: unknown;
  auth?: boolean;
};

async function request<T>(path: string, opts: FetchOpts = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (opts.auth !== false) {
    const token = getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let res: Response;
  try {
    res = await fetch(`${getApiUrl()}${path}`, {
      method: opts.method ?? "GET",
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError(0, errorMessage(0, null));
  }

  if (res.status === 401 && opts.auth !== false) {
    unauthorizedHandler?.();
    throw new ApiError(401, "Session expired");
  }

  const body = await parseBody(res);
  if (!res.ok) {
    throw new ApiError(res.status, errorMessage(res.status, body));
  }
  return body as T;
}

export function loginRequest(
  username: string,
  password: string,
): Promise<LoginPostRes> {
  return request<LoginPostRes>("/api/auth/login/", {
    method: "POST",
    auth: false,
    body: { Username: username, Password: password },
  });
}

export function sessionRequest(): Promise<LoginPostRes> {
  return request<LoginPostRes>("/api/auth/session/");
}

export type MediaListParams = {
  page?: number;
  sort?: string;
  isFavorite?: boolean;
  seen?: boolean;
  scoreMin?: number;
};

/** Build /api/media/ query; encodes + in sort and comparison ops for mgs. */
export function buildMediaListQuery(params: MediaListParams): string {
  const parts: string[] = [];
  const page = params.page ?? 0;
  if (page > 0) {
    parts.push(`page=${page}`);
  }
  if (params.sort) {
    parts.push(`sort=${encodeSortValue(params.sort)}`);
  }
  if (params.isFavorite === true) {
    parts.push("isFavorite=true");
  }
  if (params.seen === true) {
    parts.push("seen=true");
  } else if (params.seen === false) {
    parts.push("seen=false");
  }
  if (
    params.scoreMin != null &&
    Number.isFinite(params.scoreMin) &&
    params.scoreMin > 0
  ) {
    parts.push(`score%3E%3D${Math.floor(params.scoreMin)}`);
  }
  return parts.join("&");
}

function encodeSortValue(sort: string): string {
  return sort
    .split(",")
    .map((part) => {
      const p = part.trim();
      if (p.startsWith("+")) {
        return `%2B${encodeURIComponent(p.slice(1))}`;
      }
      if (p.startsWith("-")) {
        return `-${encodeURIComponent(p.slice(1))}`;
      }
      return encodeURIComponent(p);
    })
    .join(",");
}

export function listMedia(params: MediaListParams): Promise<MediaListRes> {
  const qs = buildMediaListQuery(params);
  return request<MediaListRes>(qs ? `/api/media/?${qs}` : "/api/media/");
}

export function readMedia(id: string): Promise<MediaReadRes> {
  return request<MediaReadRes>(`/api/media/${encodeURIComponent(id)}`);
}

export function getRandomMedia(): Promise<RandomMediaGetRes> {
  return request<RandomMediaGetRes>("/api/media/random/");
}

export function patchMediaMeta(
  id: string,
  patch: MediaMetaPatchReq,
): Promise<void> {
  return request(`/api/media/${encodeURIComponent(id)}/meta/`, {
    method: "PATCH",
    body: patch,
  }).then(() => undefined);
}

export function deleteMedia(id: string): Promise<void> {
  return request(`/api/media/${encodeURIComponent(id)}/`, {
    method: "DELETE",
  }).then(() => undefined);
}

export function listJobReqs(): Promise<JobReqDoc[]> {
  return request<JobReqDoc[]>("/api/jobReq/");
}
