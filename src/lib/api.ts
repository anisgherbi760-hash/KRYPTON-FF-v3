import { notifyAccountBanned, notifyVpnBlocked, type VpnStrikeMeta } from './vpnGate.ts';

const rawApiBase = (
  (import.meta as { env?: Record<string, string | undefined> }).env
    ?.VITE_API_BASE_URL as string | undefined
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

function getApiLang(): 'ar' | 'en' | 'fr' {
  if (typeof window === 'undefined') return 'ar';
  try {
    const saved = window.localStorage.getItem('krypton_lang');
    if (saved === 'en' || saved === 'fr' || saved === 'ar') return saved;
  } catch {
    // ignore
  }
  return 'ar';
}

function localizedServerErr(status: number, kind: 'generic' | 'nonJson' | 'invalidJson', contentType?: string): string {
  const lang = getApiLang();
  if (kind === 'nonJson') {
    if (lang === 'en') return `Invalid server response (${status}) — unexpected content type (${contentType || 'unknown'}).`;
    if (lang === 'fr') return `Réponse serveur invalide (${status}) — type inattendu (${contentType || 'inconnu'}).`;
    return `استجابة غير صالحة من الخادم (${status}) - نوع المحتوى ليس JSON (${contentType || 'unknown'}).`;
  }
  if (kind === 'invalidJson') {
    if (lang === 'en') return `Invalid JSON response from server (${status}). Please check connectivity.`;
    if (lang === 'fr') return `Réponse JSON invalide du serveur (${status}). Vérifiez la connexion.`;
    return `استجابة غير صالحة من الخادم (${status}). تأكد من اتصال الواجهة بالباك إند.`;
  }
  if (lang === 'en') return `Server error (${status}).`;
  if (lang === 'fr') return `Erreur serveur (${status}).`;
  return `خطأ من الخادم (${status}).`;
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
      error: res.ok ? undefined : localizedServerErr(res.status, 'generic'),
    };
  }
  if (!isJsonContentType) {
    return {
      ok: false,
      status: res.status,
      data: null,
      error: localizedServerErr(res.status, 'nonJson', contentType),
    };
  }
  try {
    const parsed = JSON.parse(text) as T & {
      error?: string;
      errorCode?: string;
      reason?: string;
      detail?: string;
      ipMasked?: string;
      banned?: boolean;
      banReason?: string | null;
      bannedAt?: string | null;
      vpnStrikes?: number;
      vpnStrike?: VpnStrikeMeta | null;
    };
    if (
      res.status === 403 &&
      (parsed?.banned === true || parsed?.errorCode === 'ACCOUNT_BANNED')
    ) {
      notifyAccountBanned({
        banReason: parsed.banReason,
        bannedAt: parsed.bannedAt,
        vpnStrikes: parsed.vpnStrikes,
      });
    } else if (
      res.status === 403 &&
      parsed?.errorCode === 'VPN_OR_PROXY_DETECTED'
    ) {
      notifyVpnBlocked({
        reason: parsed.reason,
        detail: parsed.detail,
        ipMasked: parsed.ipMasked,
        vpnStrike: parsed.vpnStrike,
      });
    }
    return {
      ok: res.ok,
      status: res.status,
      data: parsed,
      error: !res.ok ? parsed?.error || localizedServerErr(res.status, 'generic') : undefined,
    };
  } catch {
    return {
      ok: false,
      status: res.status,
      data: null,
      error: localizedServerErr(res.status, 'invalidJson'),
    };
  }
}

const inFlightGetRequests = new Map<string, Promise<unknown>>();

export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = 15000
): Promise<Response> {
  const controller = new AbortController();
  const externalSignal = init.signal;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    globalThis.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export async function apiJson<T = any>(
  path: string,
  init?: RequestInit & { timeoutMs?: number }
): Promise<T> {
  const url = apiUrl(path);
  const method = (init?.method || 'GET').toUpperCase();
  const canDedupe = method === 'GET' && !init?.signal && !init?.body;
  const authHeader =
    init?.headers &&
    typeof init.headers === 'object' &&
    !Array.isArray(init.headers) &&
    !(init.headers instanceof Headers)
      ? (init.headers as Record<string, string>)['Authorization'] || ''
      : '';
  const dedupeKey = `${method}:${url}:${authHeader}`;

  if (canDedupe) {
    const existing = inFlightGetRequests.get(dedupeKey);
    if (existing) {
      return existing as Promise<T>;
    }
  }

  const { timeoutMs = 15000, ...fetchInit } = init || {};

  const requestPromise = (async () => {
    const res = await fetchWithTimeout(
      url,
      { credentials: 'include', cache: fetchInit.cache ?? 'no-store', ...fetchInit },
      timeoutMs
    );
    const type = res.headers.get('content-type') || '';
    if (!type.includes('application/json')) {
      throw new Error(localizedServerErr(res.status, 'nonJson', type));
    }
    const data = await res.json();
    if (
      res.status === 403 &&
      (data?.banned === true || data?.errorCode === 'ACCOUNT_BANNED')
    ) {
      notifyAccountBanned({
        banReason: data.banReason,
        bannedAt: data.bannedAt,
        vpnStrikes: data.vpnStrikes,
      });
    } else if (
      res.status === 403 &&
      data?.errorCode === 'VPN_OR_PROXY_DETECTED'
    ) {
      notifyVpnBlocked({
        reason: data.reason,
        detail: data.detail,
        ipMasked: data.ipMasked,
        vpnStrike: data.vpnStrike,
      });
    }
    if (!res.ok) throw new Error(data?.error || localizedServerErr(res.status, 'generic'));
    return data as T;
  })();

  if (canDedupe) {
    inFlightGetRequests.set(dedupeKey, requestPromise);
    try {
      return await requestPromise;
    } finally {
      if (inFlightGetRequests.get(dedupeKey) === requestPromise) {
        inFlightGetRequests.delete(dedupeKey);
      }
    }
  }

  return requestPromise;
}

const getMemoryCache = new Map<string, { expiresAt: number; value: unknown }>();

export async function apiJsonCached<T = any>(
  path: string,
  ttlMs = 30_000,
  init?: RequestInit & { timeoutMs?: number; forceRefresh?: boolean }
): Promise<T> {
  const url = apiUrl(path);
  const now = Date.now();
  const { forceRefresh = false, ...restInit } = init || {};
  const cached = !forceRefresh ? getMemoryCache.get(url) : undefined;
  if (cached && cached.expiresAt > now) {
    return cached.value as T;
  }
  const value = await apiJson<T>(path, {
    ...restInit,
    cache: forceRefresh ? 'no-store' : restInit.cache ?? 'no-store',
  });
  if (getMemoryCache.size > 60) {
    const oldestKey = getMemoryCache.keys().next().value;
    if (oldestKey) getMemoryCache.delete(oldestKey);
  }
  getMemoryCache.set(url, { expiresAt: now + Math.max(1000, ttlMs), value });
  return value;
}

export function invalidateApiCache(pathPrefix?: string): void {
  if (!pathPrefix) {
    getMemoryCache.clear();
    return;
  }
  const normalized = apiUrl(pathPrefix);
  for (const key of getMemoryCache.keys()) {
    if (key.includes(normalized) || key.includes(pathPrefix)) {
      getMemoryCache.delete(key);
    }
  }
}
