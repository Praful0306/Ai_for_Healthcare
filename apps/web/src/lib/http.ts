import type { ApiError, AuthResponse, ErrorCode } from "@contracts";

export type HttpMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

export interface MockRequest {
  params: Record<string, string>;
  query: URLSearchParams;
  body: unknown;
}

export type MockHandler = (req: MockRequest) => unknown | Promise<unknown>;

interface MockModule {
  handlers?: Record<string, MockHandler>;
}

export class ApiClientError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly requestId: string;
  readonly details?: Record<string, unknown> | null;

  constructor(
    code: ErrorCode,
    message: string,
    status: number,
    requestId = "",
    details?: Record<string, unknown> | null,
  ) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.status = status;
    this.requestId = requestId;
    this.details = details;
  }
}

let accessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function clearAccessToken(): void {
  accessToken = null;
}

const mockModules = import.meta.glob<MockModule>("/src/features/*/mocks.ts", {
  eager: true,
});

function matchRoutePattern(pattern: string, actual: string): Record<string, string> | null {
  const patParts = pattern.split("/").filter(Boolean);
  const actParts = actual.split("/").filter(Boolean);
  if (patParts.length !== actParts.length) return null;

  const params: Record<string, string> = {};
  for (let i = 0; i < patParts.length; i += 1) {
    const p = patParts[i];
    const a = actParts[i];
    if (p.startsWith("{") && p.endsWith("}")) {
      params[p.slice(1, -1)] = decodeURIComponent(a);
    } else if (p !== a) {
      return null;
    }
  }
  return params;
}

async function dispatchMock<T>(
  method: HttpMethod,
  normalizedPath: string,
  body?: unknown,
): Promise<T> {
  const [pathname, search = ""] = normalizedPath.split("?");
  const query = new URLSearchParams(search);

  for (const mod of Object.values(mockModules)) {
    const handlers = mod.handlers;
    if (!handlers) continue;
    for (const [key, handler] of Object.entries(handlers)) {
      const spaceIdx = key.indexOf(" ");
      if (spaceIdx === -1) continue;
      const keyMethod = key.slice(0, spaceIdx).toUpperCase();
      const keyPattern = key.slice(spaceIdx + 1);
      if (keyMethod !== method) continue;

      const params = matchRoutePattern(keyPattern, pathname);
      if (params !== null) {
        const result = await handler({ params, query, body });
        return result as T;
      }
    }
  }

  throw new ApiClientError(
    "NOT_FOUND",
    `No mock handler registered for ${method} ${pathname}`,
    404,
    "mock",
  );
}

function normalizePath(path: string): string {
  return path.startsWith("/") ? path : `/${path}`;
}

async function parseErrorResponse(res: Response): Promise<ApiClientError> {
  try {
    const data = (await res.json()) as Partial<ApiError>;
    if (data?.error?.code) {
      return new ApiClientError(
        data.error.code,
        data.error.message || res.statusText || "Request failed",
        res.status,
        data.error.request_id || "",
        data.error.details ?? null,
      );
    }
  } catch {
    // Non-JSON error body; fall through to generic status mapping
  }

  const fallbackCode: ErrorCode =
    res.status === 401
      ? "AUTH_TOKEN_EXPIRED"
      : res.status === 403
        ? "FORBIDDEN"
        : res.status === 404
          ? "NOT_FOUND"
          : res.status === 429
            ? "RATE_LIMITED"
            : "INTERNAL_ERROR";

  return new ApiClientError(
    fallbackCode,
    res.statusText || "Request failed",
    res.status,
    "",
  );
}

async function performSingleFlightRefresh(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const res = await fetch("/api/v1/auth/refresh", {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) {
        clearAccessToken();
        return null;
      }
      const data = (await res.json()) as AuthResponse;
      setAccessToken(data.access_token);
      return data.access_token;
    } catch {
      clearAccessToken();
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

const SKIP_REFRESH_PATHS = new Set([
  "/auth/login",
  "/auth/register",
  "/auth/refresh",
  "/auth/logout",
]);

export async function apiFetch<T>(
  method: HttpMethod,
  path: string,
  body?: unknown,
  opts?: { form?: FormData; signal?: AbortSignal },
): Promise<T> {
  const normalizedPath = normalizePath(path);

  if (import.meta.env.VITE_USE_MOCKS === "true") {
    return dispatchMock<T>(method, normalizedPath, body);
  }

  const doRequest = async (token: string | null): Promise<Response> => {
    const headers = new Headers();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
    let payload: BodyInit | undefined;
    if (opts?.form) {
      payload = opts.form;
    } else if (body !== undefined && method !== "GET") {
      headers.set("Content-Type", "application/json");
      payload = JSON.stringify(body);
    }

    return fetch(`/api/v1${normalizedPath}`, {
      method,
      headers,
      body: payload,
      credentials: "include",
      signal: opts?.signal,
    });
  };

  let res = await doRequest(accessToken);

  const basePath = normalizedPath.split("?")[0];
  if (res.status === 401 && !SKIP_REFRESH_PATHS.has(basePath)) {
    const nextToken = await performSingleFlightRefresh();
    if (nextToken) {
      res = await doRequest(nextToken);
    }
  }

  if (!res.ok) {
    throw await parseErrorResponse(res);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    return (await res.json()) as T;
  }
  return (await res.text()) as T;
}
