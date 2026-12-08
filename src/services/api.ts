const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000';

let authToken: string | null = null;
export const setAuthToken = (token: string | null) => {
  authToken = token;
};

export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(status: number, message: string, body?: unknown) {
    super(message);
    this.status = status;
    this.body = body;
  }

  fieldError(field: string): string | undefined {
    if (!this.body || typeof this.body !== 'object') return undefined;

    const value = (this.body as Record<string, unknown>)[field];
    const first = Array.isArray(value) ? value[0] : value;

    return typeof first === 'string' ? first : undefined;
  }
}

/** DRF returns `{detail}` or field errors like `{document: ["..."]}`; show the first message. */
function errorMessage(body: unknown): string | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const record = body as Record<string, unknown>;
  if (typeof record.detail === 'string') return record.detail;
  for (const value of Object.values(record)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (typeof first === 'string') return first;
  }
  return undefined;
}

/** A message safe to show the user for anything thrown by `api()`. */
export const describeError = (err: unknown) => {
  if (!(err instanceof ApiError)) {
    return 'We could not reach the server. Check your connection and try again.';
  }
  // The server's built-in wording ("No InterpreterProfile matches the given query.") is for developers.
  if (err.status === 404 && /matches the given query/i.test(err.message)) {
    return 'We could not find that. It may have been removed.';
  }
  if (err.status === 405) return 'That action is not available yet.';
  return err.message;
};

let refreshHandler: (() => Promise<string | null>) | null = null;

/**
 * Registers how to get a new access token when the current one has expired (401).
 * It returns the new token, or null when the session can no longer be renewed.
 */
export const setRefreshHandler = (handler: (() => Promise<string | null>) | null) => {
  refreshHandler = handler;
};

// If several requests fail at once, they share one refresh instead of each starting their own.
let refreshing: Promise<string | null> | null = null;
const refreshOnce = () => {
  refreshing ??= (refreshHandler?.() ?? Promise.resolve(null)).finally(() => {
    refreshing = null;
  });
  return refreshing;
};

const NO_REFRESH = ['/api/v1/auth/login/', '/api/v1/auth/token/refresh/'];

function send(path: string, init: RequestInit) {
  const isFormData = init.body instanceof FormData;

  return fetch(`${BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      ...init.headers,
    },
  });
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res = await send(path, init);
  // An expired access token: renew it once and repeat the request. Login and the refresh call
  // itself are excluded so a wrong password or a dead refresh token cannot loop.
  if (res.status === 401 && authToken && refreshHandler && !NO_REFRESH.includes(path)) {
    const renewed = await refreshOnce();
    if (renewed) {
      authToken = renewed;
      res = await send(path, init);
    }
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, errorMessage(body) ?? res.statusText, body);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export async function apiBlob(path: string, init: RequestInit = {}): Promise<Blob> {
  let res = await send(path, init);

  if (res.status === 401 && authToken && refreshHandler && !NO_REFRESH.includes(path)) {
    const renewed = await refreshOnce();

    if (renewed) {
      authToken = renewed;
      res = await send(path, init);
    }
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, errorMessage(body) ?? res.statusText);
  }

  return res.blob();
}
