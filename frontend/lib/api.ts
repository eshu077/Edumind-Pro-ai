import { useAuthStore } from "./auth-store";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").replace(/\/+$/, "");

export const NETWORK_ERROR =
  "Can't reach the server. On the free plan it sleeps when idle, so give it up to a minute and try again.";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

interface RequestOptions extends RequestInit {
  skipAuth?: boolean;
}

// Auth routes are same-origin (proxied by next.config.js rewrites); everything else hits the API directly.
function urlFor(path: string) {
  return path.startsWith("/api/auth/") ? path : `${API_URL}${path}`;
}

let refreshInFlight: Promise<string | null> | null = null;

// Single-flight: concurrent callers share one refresh. Refresh tokens rotate, so two
// parallel refreshes would invalidate each other and log the user out.
export function refreshAccessToken(): Promise<string | null> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const res = await fetch("/api/auth/refresh", { method: "POST", credentials: "include" });
        if (!res.ok) return null;
        const data = await res.json();
        useAuthStore.getState().setSession(data.user, data.accessToken);
        return data.accessToken as string;
      } catch {
        return null;
      } finally {
        refreshInFlight = null;
      }
    })();
  }
  return refreshInFlight;
}

// fetch with the bearer token; on 401 it refreshes once and retries.
export async function authedFetch(path: string, init: RequestInit = {}, retried = false): Promise<Response> {
  const token = useAuthStore.getState().accessToken;
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let res: Response;
  try {
    res = await fetch(urlFor(path), { ...init, headers, credentials: "include" });
  } catch {
    throw new ApiError(NETWORK_ERROR, 0);
  }

  if (res.status === 401 && !retried) {
    const newToken = await refreshAccessToken();
    if (newToken) return authedFetch(path, init, true);
    useAuthStore.getState().clearSession();
  }
  return res;
}

export async function apiFetch<T = any>(path: string, options: RequestOptions = {}): Promise<T> {
  const { skipAuth, headers, ...rest } = options;
  const h = new Headers(headers);
  if (!h.has("Content-Type") && !(rest.body instanceof FormData)) h.set("Content-Type", "application/json");

  let res: Response;
  if (skipAuth) {
    try {
      res = await fetch(urlFor(path), { ...rest, headers: h, credentials: "include" });
    } catch {
      throw new ApiError(NETWORK_ERROR, 0);
    }
  } else {
    res = await authedFetch(path, { ...rest, headers: h });
  }

  const contentType = res.headers.get("content-type") || "";
  const body = contentType.includes("application/json") ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    throw new ApiError(body?.message || `Request failed (${res.status})`, res.status);
  }
  return body as T;
}
