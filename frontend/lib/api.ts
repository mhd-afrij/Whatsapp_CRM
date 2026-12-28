import { closeWhatsAppSocket } from "./socket";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ||
  "http://localhost:4000";

export function resolveApiUrl(path: string): string {
  if (!path) return path;
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
}

const TOKEN_KEY = "crm_session_token";
const CSRF_COOKIE_NAME = "crm_csrf";
const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

let inFlightRefresh: Promise<string | null> | null = null;

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) {
    window.localStorage.setItem(TOKEN_KEY, token);
  } else {
    window.localStorage.removeItem(TOKEN_KEY);
  }
}

export function getCsrfToken(): string | null {
  if (typeof document === "undefined") return null;
  for (const part of document.cookie.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === CSRF_COOKIE_NAME) {
      return decodeURIComponent(rest.join("="));
    }
  }
  return null;
}

function redirectToLogin(): void {
  if (typeof window === "undefined") return;
  if (window.location.pathname !== "/login") {
    window.location.assign("/login");
  }
}

async function refreshSession(): Promise<string | null> {
  if (inFlightRefresh) return inFlightRefresh;

  inFlightRefresh = (async () => {
    try {
      const headers = new Headers({ "Content-Type": "application/json" });
      const csrf = getCsrfToken();
      if (csrf) {
        headers.set("X-CSRF-Token", csrf);
      }

      const res = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
        method: "POST",
        headers,
        credentials: "include",
      });

      if (!res.ok) {
        return null;
      }

      const data = (await res.json()) as {
        token?: string;
        accessToken?: string;
      };
      const nextToken = data.token ?? data.accessToken ?? null;
      setStoredToken(nextToken);
      return nextToken;
    } catch {
      return null;
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

function buildHeaders(options: RequestInit, tokenOverride?: string | null): Headers {
  const token = tokenOverride !== undefined ? tokenOverride : getStoredToken();
  const headers = new Headers(options.headers);
  if (
    !headers.has("Content-Type") &&
    options.body &&
    !(typeof FormData !== "undefined" && options.body instanceof FormData)
  ) {
    headers.set("Content-Type", "application/json");
  }
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const method = (options.method ?? "GET").toUpperCase();
  if (STATE_CHANGING_METHODS.has(method) && !headers.has("X-CSRF-Token")) {
    const csrf = getCsrfToken();
    if (csrf) {
      headers.set("X-CSRF-Token", csrf);
    }
  }
  return headers;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  _retried = false,
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: buildHeaders(options),
    credentials: "include",
  });

  const isAuthBypass =
    path.startsWith("/api/v1/auth/login") ||
    path.startsWith("/api/v1/auth/refresh") ||
    path.startsWith("/api/v1/auth/logout");

  if (res.status === 401 && !_retried && !isAuthBypass) {
    const nextToken = await refreshSession();
    if (nextToken) {
      const retryRes = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers: buildHeaders(options, nextToken),
        credentials: "include",
      });
      if (retryRes.ok) {
        return (await retryRes.json()) as T;
      }
      if (retryRes.status === 401) {
        setStoredToken(null);
        closeWhatsAppSocket();
        redirectToLogin();
      }
      const retryBody = (await retryRes.json().catch(() => ({}))) as {
        error?: string | { message?: string };
      };
      const retryMsg =
        typeof retryBody.error === "string"
          ? retryBody.error
          : retryBody.error?.message;
      throw new Error(
        retryMsg || `Request failed (${retryRes.status})`,
      );
    }

    setStoredToken(null);
    closeWhatsAppSocket();
    redirectToLogin();
  }

  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as {
      error?: string | { message?: string };
    };
    const msg =
      typeof body.error === "string" ? body.error : body.error?.message;
    throw Object.assign(
      new Error(msg || `Request failed (${res.status})`),
      { status: res.status },
    );
  }

  return (await res.json()) as T;
}
