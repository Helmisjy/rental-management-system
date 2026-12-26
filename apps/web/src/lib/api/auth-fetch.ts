export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

const TOKEN_STORAGE_KEY = 'apexfleet_access_token';

type UnauthorizedListener = () => void;
const unauthorizedListeners = new Set<UnauthorizedListener>();

export function getStoredAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredAccessToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function subscribeUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function notifyUnauthorized(): void {
  setStoredAccessToken(null);
  for (const listener of unauthorizedListeners) {
    listener();
  }
}

export function getAuthHeaders(
  extra?: HeadersInit,
): Record<string, string> {
  const headers: Record<string, string> = {};
  if (extra) {
    if (extra instanceof Headers) {
      extra.forEach((v, k) => {
        headers[k] = v;
      });
    } else if (Array.isArray(extra)) {
      for (const [k, v] of extra) {
        headers[k] = v;
      }
    } else {
      Object.assign(headers, extra);
    }
  }
  const token = getStoredAccessToken();
  if (token && !headers.Authorization && !headers.authorization) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

interface ApiErrorPayload {
  message?: string | string[];
}

export async function apiFetch(
  path: string,
  options?: RequestInit,
  opts?: { skipAuthRedirect?: boolean },
): Promise<Response> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: getAuthHeaders(options?.headers),
    cache: 'no-store',
  });

  if (response.status === 401 && !opts?.skipAuthRedirect) {
    notifyUnauthorized();
  }

  return response;
}

export async function extractApiError(response: Response): Promise<string> {
  let errorMessage = `Request gagal (${response.status})`;
  try {
    const payload = (await response.json()) as ApiErrorPayload;
    if (Array.isArray(payload.message)) {
      errorMessage = payload.message.join(', ');
    } else if (payload.message) {
      errorMessage = payload.message;
    }
  } catch {
    // Fallback to status message when body is not JSON
  }
  return errorMessage;
}

export async function requestJson<T>(
  path: string,
  options?: RequestInit,
  opts?: { skipAuthRedirect?: boolean },
): Promise<T> {
  const headers = getAuthHeaders({
    'Content-Type': 'application/json',
    ...(options?.headers ?? {}),
  });

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
    cache: 'no-store',
  });

  if (response.status === 401 && !opts?.skipAuthRedirect) {
    notifyUnauthorized();
  }

  if (!response.ok) {
    throw new Error(await extractApiError(response));
  }

  return (await response.json()) as T;
}
