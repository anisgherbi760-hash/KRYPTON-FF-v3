const rawApiBase = (
  import.meta.env.VITE_API_BASE_URL as string | undefined
)
  ?.trim()
  .replace(/\/+$/, '');

const AUTH_TOKEN_KEY = 'krypton_auth_token';

export function isCapacitorNative(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
  };
  if (typeof win.Capacitor?.isNativePlatform === 'function') {
    return win.Capacitor.isNativePlatform();
  }
  return (
    window.location.protocol === 'capacitor:' ||
    (window.location.protocol === 'https:' &&
      window.location.hostname === 'localhost')
  );
}

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (!rawApiBase) return normalizedPath;
  const isApiPath =
    normalizedPath === '/api' || normalizedPath.startsWith('/api/');
  if (rawApiBase === '/api' && isApiPath) {
    return normalizedPath;
  }
  if (rawApiBase.endsWith('/api') && isApiPath) {
    return `${rawApiBase.slice(0, -4)}${normalizedPath}`;
  }
  return `${rawApiBase}${normalizedPath}`;
}

export function getApiBaseUrl(): string {
  return rawApiBase || '';
}

export function getStoredAuthToken(): string | null {
  if (!isCapacitorNative()) return null;
  try {
    return window.localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredAuthToken(token: string | null): void {
  try {
    if (!token || !isCapacitorNative()) {
      window.sessionStorage.removeItem(AUTH_TOKEN_KEY);
      window.localStorage.removeItem(AUTH_TOKEN_KEY);
      return;
    }
    window.localStorage.setItem(AUTH_TOKEN_KEY, token);
  } catch {
    // ignore storage restrictions
  }
}

export function clearStoredAuthToken(): void {
  setStoredAuthToken(null);
}

export function getAuthHeaders(
  explicitToken?: string | null,
  extraHeaders?: Record<string, string>
): Record<string, string> {
  const headers: Record<string, string> = { ...(extraHeaders || {}) };
  const token = explicitToken ?? getStoredAuthToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export async function readJsonSafe<T>(res: Response): Promise<{
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
}> {
  const contentType = (res.headers.get('content-type') || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  const isJsonContentType =
    contentType === 'application/json' || contentType.endsWith('+json');

  const text = await res.text();
  if (!text) {
    return {
      ok: res.ok,
      status: res.status,
      data: null,
      error: res.ok ? undefined : `خطأ من الخادم (${res.status}).`,
    };
  }
  if (!isJsonContentType) {
    return {
      ok: false,
      status: res.status,
      data: null,
      error: `استجابة غير صالحة من الخادم (${res.status}) - نوع المحتوى ليس JSON (${contentType || 'unknown'}).`,
    };
  }
  try {
    const parsed = JSON.parse(text) as T & { error?: string };
    return {
      ok: res.ok,
      status: res.status,
      data: parsed,
      error: !res.ok ? parsed?.error || `خطأ من الخادم (${res.status}).` : undefined,
    };
  } catch {
    return {
      ok: false,
      status: res.status,
      data: null,
      error: `استجابة غير صالحة من الخادم (${res.status}). تأكد من اتصال الواجهة بالباك إند.`,
    };
  }
}

export async function apiJson<T = any>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(apiUrl(path), { credentials: 'include', ...init });
  const type = res.headers.get('content-type') || '';
  if (!type.includes('application/json')) {
    throw new Error(`الخادم لم يرجع JSON (${res.status}). تأكد أن الـ API منشور وأن التوجيه صحيح.`);
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `خطأ ${res.status}`);
  return data as T;
}
