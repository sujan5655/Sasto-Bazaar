import { clearTokens, getAccessToken, getRefreshToken } from "./auth";

export const API_BASE =
  process.env.NEXT_PUBLIC_DJANGO_BASE_URL ?? "http://127.0.0.1:8000";

export class ApiError extends Error {
  status: number;
  field?: string;
  data: unknown;

  constructor(message: string, status: number, data?: unknown, field?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
    this.field = field;
  }
}

type Query = Record<string, string | number | boolean | undefined | null>;

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  /** A plain object (sent as JSON) or FormData (sent as multipart). */
  body?: unknown;
  query?: Query;
  /** Send the access token (default true). */
  auth?: boolean;
  signal?: AbortSignal;
}

export const AUTH_LOGOUT_EVENT = "auth:logout";

let refreshing: Promise<boolean> | null = null;

/** Trade the refresh token for a new access token. Shared so parallel 401s refresh once. */
function refreshAccessToken(): Promise<boolean> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const refresh = getRefreshToken();
    if (!refresh) return false;
    try {
      const res = await fetch(`${API_BASE}/api/token/refresh/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh }),
      });
      if (!res.ok) return false;
      const data = await res.json();
      if (!data.access) return false;
      localStorage.setItem("access_token", data.access);
      if (data.refresh) localStorage.setItem("refresh_token", data.refresh);
      return true;
    } catch {
      return false;
    } finally {
      setTimeout(() => (refreshing = null), 0);
    }
  })();
  return refreshing;
}

function buildUrl(path: string, query?: Query) {
  // An empty API_BASE means "same origin" (the Docker setup serves site and API from one nginx address).
  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost";
  const url = new URL(path.startsWith("http") ? path : `${API_BASE}${path}`, origin);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url.toString();
}

/** Turn whatever the API sent back into one readable sentence. */
function messageFrom(data: unknown, fallback: string): { message: string; field?: string } {
  if (data && typeof data === "object") {
    const d = data as Record<string, unknown>;
    if (typeof d.error === "string") {
      return { message: d.error, field: typeof d.field === "string" ? d.field : undefined };
    }
    if (typeof d.detail === "string") return { message: d.detail };
    for (const [key, value] of Object.entries(d)) {
      const first = Array.isArray(value) ? value[0] : value;
      if (typeof first === "string") {
        const label = key === "non_field_errors" ? "" : `${key.replace(/_/g, " ")}: `;
        return { message: `${label}${first}`, field: key };
      }
    }
  }
  return { message: fallback };
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, query, auth = true, signal } = options;

  const send = () => {
    const headers: Record<string, string> = {};
    const token = auth ? getAccessToken() : null;
    if (token) headers.Authorization = `Bearer ${token}`;

    let payload: BodyInit | undefined;
    if (body instanceof FormData) {
      payload = body; // the browser sets the multipart boundary
    } else if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(body);
    }
    return fetch(buildUrl(path, query), { method, headers, body: payload, signal });
  };

  let res: Response;
  try {
    res = await send();
    if (res.status === 401 && auth && getRefreshToken()) {
      if (await refreshAccessToken()) {
        res = await send();
      } else {
        clearTokens();
        if (typeof window !== "undefined") window.dispatchEvent(new Event(AUTH_LOGOUT_EVENT));
      }
    }
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new ApiError("Cannot reach the server. Check your connection and try again.", 0);
  }

  if (res.status === 204) return null as T;

  let data: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const { message, field } = messageFrom(data, `Request failed (${res.status}).`);
    throw new ApiError(message, res.status, data, field);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string, query?: Query, signal?: AbortSignal) =>
    request<T>(path, { query, signal }),
  post: <T>(path: string, body?: unknown, opts: Pick<RequestOptions, "auth" | "query"> = {}) =>
    request<T>(path, { method: "POST", body: body ?? {}, ...opts }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: "PATCH", body: body ?? {} }),
  del: <T = null>(path: string) => request<T>(path, { method: "DELETE" }),
};

/** Resolve a media path from the API ("/media/x.jpg" or absolute) to a loadable URL. */
export const mediaUrl = (src?: string | null) =>
  !src ? "" : /^https?:\/\//i.test(src) ? src : `${API_BASE}${src.startsWith("/") ? "" : "/media/"}${src}`;
