import crypto from 'crypto';
import type {
  ApiAuthType,
  ApiHttpMethod,
  ApiRegionCode,
  FreeFireLikesCount,
  FreeFireLikesLog,
  FreeFireLikesOrderResult,
  FreeFireLikesProviderEntry,
  FreeFireLikesProviderPublicConfig,
  FreeFireLikesProvidersOverview,
  FreeFireLikesRequestParamsConfig,
  FreeFireLikesResponseMapping,
  FreeFireLikesTestResult,
} from '../src/types/krypton.ts';
import {
  decryptSecret,
  encryptSecret,
  extractApiKeyLast4,
  getProviderEncryptionStatus,
} from './crypto.ts';
import {
  extractJsonByPath,
  validateCustomProviderBaseUrl,
  validateCustomProviderEndpoint,
} from './providers/generic-provider.ts';
import type { FetchLike } from './providers/nftoken-provider.ts';
import {
  assertSafeExternalHttpsUrl,
  validateExternalHttpsUrlSyntax,
} from './security.ts';
import {
  ALL_PROVIDER_REGIONS,
  getDb,
  sanitizeProviderHeadersForStore,
  sanitizeStringRecordForStore,
  saveDb,
} from './store.ts';
import {
  getAppSettingFromSupabase,
  isSupabaseConfigured,
  persistAppSettingToSupabase,
  prependAppSettingListInSupabaseUnlocked,
  withAppSettingLock,
} from './supabase.ts';
import { clearSystemStatusCache } from './system-status.ts';

export const ALLOWED_LIKES_COUNTS: readonly FreeFireLikesCount[] = [25, 50, 100];

export interface StoredLikesProviderConfig extends FreeFireLikesProviderPublicConfig {
  apiKey: string | null;
  encryptedApiKey?: string | null;
}

export interface LikesProviderMutationInput {
  enabled?: boolean;
  name?: string;
  baseUrl?: string;
  endpoint?: string;
  apiKey?: string;
  clearApiKey?: boolean;
  httpMethod?: ApiHttpMethod;
  authType?: ApiAuthType;
  authParamName?: string;
  headers?: Record<string, string>;
  requestParams?: Partial<FreeFireLikesRequestParamsConfig>;
  responseMapping?: Partial<FreeFireLikesResponseMapping>;
  supportedRegions?: ApiRegionCode[];
  timeoutMs?: number;
}

export const DEFAULT_LIKES_RESPONSE_MAPPING: FreeFireLikesResponseMapping = {
  rootDataPath: '',
  successPath: 'success',
  nicknamePath: 'nickname',
  uidPath: 'uid',
  regionPath: 'region',
  likesBeforePath: 'likesBefore',
  likesAfterPath: 'likesAfter',
  likesAddedPath: 'likesAdded',
  statusPath: 'status',
  messagePath: 'message',
};

export function createDefaultLikesProviderConfig(): StoredLikesProviderConfig {
  const now = new Date().toISOString();
  return {
    enabled: false,
    name: 'Free Fire Likes API',
    baseUrl: '',
    endpoint: '/likes',
    httpMethod: 'POST',
    authType: 'none',
    authParamName: '',
    headers: {},
    requestParams: {
      uidParam: 'uid',
      countParam: 'count',
      regionParam: 'region',
      extraParams: {},
    },
    responseMapping: { ...DEFAULT_LIKES_RESPONSE_MAPPING },
    supportedRegions: ['AUTO', 'ME', 'EU', 'IND', 'BD', 'BR', 'SG', 'ID', 'TH'],
    timeoutMs: 12000,
    apiKey: null,
    encryptedApiKey: null,
    hasApiKey: false,
    apiKeyLast4: null,
    apiKeyUpdatedAt: null,
    source: 'none',
    lastStatus: 'untested',
    lastError: null,
    lastTestedAt: null,
    lastHttpStatus: null,
    lastLatencyMs: null,
    requestsTotal: 0,
    successCount: 0,
    failedCount: 0,
    updatedAt: now,
  };
}

function getEnvLikesProviderConfig(): StoredLikesProviderConfig | null {
  const rawUrl = process.env.FF_LIKES_API_URL?.trim() || '';
  if (!rawUrl) return null;
  const urlCheck = validateExternalHttpsUrlSyntax(rawUrl);
  if (!urlCheck.valid) return null;

  const epRaw = process.env.FF_LIKES_API_ENDPOINT?.trim() || '/likes';
  const epCheck = validateCustomProviderEndpoint(epRaw);
  const endpoint = epCheck.valid ? epCheck.normalizedEndpoint : '/likes';

  const rawKey = process.env.FF_LIKES_API_KEY?.trim() || '';
  const authRaw = (process.env.FF_LIKES_AUTH_TYPE?.trim() || (rawKey ? 'bearer' : 'none')).toLowerCase();
  const authType: ApiAuthType =
    authRaw === 'bearer' || authRaw === 'header' || authRaw === 'query' || authRaw === 'none'
      ? authRaw
      : rawKey
      ? 'bearer'
      : 'none';
  const httpMethod: ApiHttpMethod =
    (process.env.FF_LIKES_HTTP_METHOD?.trim() || 'POST').toUpperCase() === 'GET'
      ? 'GET'
      : 'POST';

  return {
    ...createDefaultLikesProviderConfig(),
    enabled: true,
    name: process.env.FF_LIKES_PROVIDER_NAME?.trim() || 'Free Fire Likes API (Env)',
    baseUrl: urlCheck.normalizedBase,
    endpoint,
    httpMethod,
    authType,
    authParamName: process.env.FF_LIKES_AUTH_PARAM?.trim() || '',
    requestParams: {
      uidParam: process.env.FF_LIKES_UID_PARAM?.trim() || 'uid',
      countParam: process.env.FF_LIKES_COUNT_PARAM?.trim() || 'count',
      regionParam: process.env.FF_LIKES_REGION_PARAM?.trim() || 'region',
      extraParams: {},
    },
    apiKey: rawKey || null,
    encryptedApiKey: null,
    hasApiKey: Boolean(rawKey),
    apiKeyLast4: rawKey ? extractApiKeyLast4(rawKey) : null,
    source: 'env',
  };
}

export function normalizeStoredLikesProviderConfig(
  raw: Partial<StoredLikesProviderConfig> | null | undefined
): StoredLikesProviderConfig {
  const base = createDefaultLikesProviderConfig();
  if (!raw || typeof raw !== 'object') return base;

  const rawBaseUrl = typeof raw.baseUrl === 'string' ? raw.baseUrl.trim().replace(/\/+$/, '') : '';
  const epCheck = validateCustomProviderEndpoint(
    typeof raw.endpoint === 'string' && raw.endpoint.trim() ? raw.endpoint.trim() : '/likes'
  );
  const endpoint = epCheck.valid ? epCheck.normalizedEndpoint : '/likes';

  const httpMethod: ApiHttpMethod = raw.httpMethod === 'GET' ? 'GET' : 'POST';
  const authType: ApiAuthType =
    raw.authType === 'bearer' ||
    raw.authType === 'header' ||
    raw.authType === 'query' ||
    raw.authType === 'none'
      ? raw.authType
      : 'none';

  const encryptedApiKey =
    typeof raw.encryptedApiKey === 'string' && raw.encryptedApiKey.trim()
      ? raw.encryptedApiKey.trim()
      : null;
  const hasApiKey = Boolean(encryptedApiKey);

  const regionsRaw = Array.isArray(raw.supportedRegions)
    ? raw.supportedRegions.filter((r): r is ApiRegionCode =>
        ALL_PROVIDER_REGIONS.includes(r as ApiRegionCode)
      )
    : [];

  const reqRaw = (raw.requestParams || {}) as Partial<FreeFireLikesRequestParamsConfig>;
  const mapRaw = (raw.responseMapping || {}) as Partial<FreeFireLikesResponseMapping>;

  return {
    enabled: Boolean(raw.enabled),
    name:
      typeof raw.name === 'string' && raw.name.trim()
        ? raw.name.trim().slice(0, 80)
        : base.name,
    baseUrl: rawBaseUrl,
    endpoint,
    httpMethod,
    authType,
    authParamName:
      typeof raw.authParamName === 'string' ? raw.authParamName.trim().slice(0, 64) : '',
    headers: sanitizeProviderHeadersForStore(raw.headers as Record<string, unknown> | undefined),
    requestParams: {
      uidParam:
        typeof reqRaw.uidParam === 'string' && reqRaw.uidParam.trim()
          ? reqRaw.uidParam.trim().slice(0, 48)
          : 'uid',
      countParam:
        typeof reqRaw.countParam === 'string' && reqRaw.countParam.trim()
          ? reqRaw.countParam.trim().slice(0, 48)
          : 'count',
      regionParam:
        typeof reqRaw.regionParam === 'string'
          ? reqRaw.regionParam.trim().slice(0, 48)
          : 'region',
      extraParams: sanitizeStringRecordForStore(reqRaw.extraParams as Record<string, unknown> | undefined),
    },
    responseMapping: {
      rootDataPath: typeof mapRaw.rootDataPath === 'string' ? mapRaw.rootDataPath.trim() : '',
      successPath:
        typeof mapRaw.successPath === 'string'
          ? mapRaw.successPath.trim()
          : DEFAULT_LIKES_RESPONSE_MAPPING.successPath,
      nicknamePath:
        typeof mapRaw.nicknamePath === 'string'
          ? mapRaw.nicknamePath.trim()
          : DEFAULT_LIKES_RESPONSE_MAPPING.nicknamePath,
      uidPath:
        typeof mapRaw.uidPath === 'string'
          ? mapRaw.uidPath.trim()
          : DEFAULT_LIKES_RESPONSE_MAPPING.uidPath,
      regionPath:
        typeof mapRaw.regionPath === 'string'
          ? mapRaw.regionPath.trim()
          : DEFAULT_LIKES_RESPONSE_MAPPING.regionPath,
      likesBeforePath:
        typeof mapRaw.likesBeforePath === 'string'
          ? mapRaw.likesBeforePath.trim()
          : DEFAULT_LIKES_RESPONSE_MAPPING.likesBeforePath,
      likesAfterPath:
        typeof mapRaw.likesAfterPath === 'string'
          ? mapRaw.likesAfterPath.trim()
          : DEFAULT_LIKES_RESPONSE_MAPPING.likesAfterPath,
      likesAddedPath:
        typeof mapRaw.likesAddedPath === 'string'
          ? mapRaw.likesAddedPath.trim()
          : DEFAULT_LIKES_RESPONSE_MAPPING.likesAddedPath,
      statusPath:
        typeof mapRaw.statusPath === 'string'
          ? mapRaw.statusPath.trim()
          : DEFAULT_LIKES_RESPONSE_MAPPING.statusPath,
      messagePath:
        typeof mapRaw.messagePath === 'string'
          ? mapRaw.messagePath.trim()
          : DEFAULT_LIKES_RESPONSE_MAPPING.messagePath,
    },
    supportedRegions:
      regionsRaw.length > 0 ? regionsRaw : [...base.supportedRegions],
    timeoutMs:
      typeof raw.timeoutMs === 'number' && Number.isFinite(raw.timeoutMs)
        ? Math.min(30_000, Math.max(2000, Math.round(raw.timeoutMs)))
        : 12000,
    apiKey: null,
    encryptedApiKey,
    hasApiKey,
    apiKeyLast4: hasApiKey ? raw.apiKeyLast4 ?? '••••' : null,
    apiKeyUpdatedAt: hasApiKey ? raw.apiKeyUpdatedAt ?? null : null,
    source: rawBaseUrl ? 'encrypted_db' : 'none',
    lastStatus: raw.lastStatus === 'ok' || raw.lastStatus === 'error' ? raw.lastStatus : 'untested',
    lastError: raw.lastError ?? null,
    lastTestedAt: raw.lastTestedAt ?? null,
    lastHttpStatus: raw.lastHttpStatus ?? null,
    lastLatencyMs: typeof raw.lastLatencyMs === 'number' ? raw.lastLatencyMs : null,
    requestsTotal: Number(raw.requestsTotal ?? 0) || 0,
    successCount: Number(raw.successCount ?? 0) || 0,
    failedCount: Number(raw.failedCount ?? 0) || 0,
    updatedAt: raw.updatedAt ?? base.updatedAt,
  };
}

export function sanitizeLikesProviderForPersistence(
  cfg: StoredLikesProviderConfig
): StoredLikesProviderConfig {
  const norm = normalizeStoredLikesProviderConfig(cfg);
  return {
    ...norm,
    apiKey: null,
  };
}

export function toPublicLikesProviderConfig(
  cfg: StoredLikesProviderConfig
): FreeFireLikesProviderPublicConfig {
  const norm = normalizeStoredLikesProviderConfig(cfg);
  const { apiKey: _ak, encryptedApiKey: _ek, ...rest } = norm;
  return {
    ...rest,
    hasApiKey: Boolean(cfg.apiKey || cfg.encryptedApiKey || rest.hasApiKey),
    source: cfg.source || rest.source,
  };
}

const LIKES_SETTING_KEY = 'freefire_likes_provider';
const LIKES_LOGS_SETTING_KEY = 'freefire_likes_logs';

async function loadStoredLikesConfig(): Promise<StoredLikesProviderConfig> {
  if (isSupabaseConfigured()) {
    const remote = await getAppSettingFromSupabase<Partial<StoredLikesProviderConfig> | null>(
      LIKES_SETTING_KEY,
      null
    );
    if (remote && typeof remote === 'object' && remote.baseUrl) {
      const norm = normalizeStoredLikesProviderConfig(remote);
      getDb().likesProvider = norm;
      return norm;
    }
  }
  const db = getDb();
  if (db.likesProvider && db.likesProvider.baseUrl) {
    return normalizeStoredLikesProviderConfig(db.likesProvider);
  }
  const envCfg = getEnvLikesProviderConfig();
  if (envCfg) return envCfg;
  return createDefaultLikesProviderConfig();
}

async function persistLikesConfig(
  cfg: StoredLikesProviderConfig
): Promise<{ ok: boolean; config: StoredLikesProviderConfig; error?: string }> {
  return withAppSettingLock(LIKES_SETTING_KEY, async () => {
    const sanitized = sanitizeLikesProviderForPersistence(cfg);
    const db = getDb();
    db.likesProvider = sanitized;

    if (isSupabaseConfigured()) {
      const saved = await persistAppSettingToSupabase(LIKES_SETTING_KEY, sanitized);
      if (!saved.ok) {
        // Save local fallback as well so preview does not lose state if DB table is unreachable
        saveDb();
        return {
          ok: false,
          config: sanitized,
          error: saved.error || 'تعذّر حفظ إعدادات مزود الإعجابات في قاعدة البيانات.',
        };
      }
    } else {
      saveDb();
    }
    clearSystemStatusCache();
    return { ok: true, config: sanitized };
  });
}

export async function resolveActiveLikesProviderConfig(): Promise<StoredLikesProviderConfig> {
  const registry = await loadLikesProvidersRegistry();
  if (registry.length > 0) {
    const active = registry.find(
      (p) => p.enabled && p.baseUrl && validateCustomProviderBaseUrl(p.baseUrl).valid
    );
    if (active) return active;
    // Registry has providers but none are enabled: do NOT bypass with disabled provider or env
    return {
      ...registry[0],
      enabled: false,
    };
  }
  const stored = await loadStoredLikesConfig();
  if (stored.baseUrl && stored.enabled) {
    return stored;
  }
  // If DB record exists and was explicitly disabled, do not bypass with env
  if (stored.baseUrl && !stored.enabled) {
    return stored;
  }
  return getEnvLikesProviderConfig() || stored;
}

export function isLikesServiceConfiguredSync(): boolean {
  const db = getDb();
  const local = db.likesProvider ? normalizeStoredLikesProviderConfig(db.likesProvider) : null;
  if (local?.baseUrl) {
    return Boolean(local.enabled && validateCustomProviderBaseUrl(local.baseUrl).valid);
  }
  const envCfg = getEnvLikesProviderConfig();
  return Boolean(envCfg && envCfg.enabled);
}

export async function isLikesServiceConfiguredAsync(): Promise<{
  configured: boolean;
  providerName: string | null;
  supportedRegions: ApiRegionCode[];
}> {
  const cfg = await resolveActiveLikesProviderConfig();
  const valid = Boolean(
    cfg.enabled &&
      cfg.baseUrl &&
      validateCustomProviderBaseUrl(cfg.baseUrl).valid
  );
  return {
    configured: valid,
    providerName: valid ? cfg.name : null,
    supportedRegions: cfg.supportedRegions,
  };
}

export async function getLikesProviderPublicConfig(): Promise<FreeFireLikesProviderPublicConfig> {
  const cfg = await resolveActiveLikesProviderConfig();
  return toPublicLikesProviderConfig(cfg);
}

export async function updateLikesProviderConfig(
  input: LikesProviderMutationInput,
  options: { skipDnsCheck?: boolean } = {}
): Promise<
  | { ok: true; config: FreeFireLikesProviderPublicConfig }
  | { ok: false; error: string }
> {
  const current = await loadStoredLikesConfig();
  const now = new Date().toISOString();

  const nextBaseUrl =
    input.baseUrl !== undefined
      ? input.baseUrl.trim().replace(/\/+$/, '')
      : current.baseUrl;

  const nextEnabled =
    input.enabled !== undefined ? Boolean(input.enabled) : current.enabled;

  if ((nextEnabled || nextBaseUrl) && nextBaseUrl) {
    const urlCheck = options.skipDnsCheck
      ? validateCustomProviderBaseUrl(nextBaseUrl)
      : await assertSafeExternalHttpsUrl(nextBaseUrl);
    if (!urlCheck.valid) {
      return { ok: false, error: urlCheck.error };
    }
  } else if (nextEnabled && !nextBaseUrl) {
    return {
      ok: false,
      error: 'يجب إدخال رابط Base URL صالح (HTTPS) قبل تفعيل مزوّد الإعجابات.',
    };
  }

  const epCheck = validateCustomProviderEndpoint(
    input.endpoint !== undefined ? input.endpoint : current.endpoint || '/likes'
  );
  if (!epCheck.valid) {
    return { ok: false, error: epCheck.error };
  }

  let encryptedApiKey = current.encryptedApiKey ?? null;
  let apiKeyLast4 = current.apiKeyLast4 ?? null;
  let apiKeyUpdatedAt = current.apiKeyUpdatedAt ?? null;

  if (input.clearApiKey) {
    encryptedApiKey = null;
    apiKeyLast4 = null;
    apiKeyUpdatedAt = null;
  } else if (typeof input.apiKey === 'string' && input.apiKey.trim()) {
    const clean = input.apiKey.trim();
    encryptedApiKey = encryptSecret(clean);
    apiKeyLast4 = extractApiKeyLast4(clean);
    apiKeyUpdatedAt = now;
  }

  const nextAuthType = input.authType ?? current.authType;
  if (nextEnabled && nextAuthType !== 'none' && !encryptedApiKey) {
    return {
      ok: false,
      error: `نوع المصادقة (${nextAuthType}) يتطلب إدخال API Key قبل التفعيل.`,
    };
  }

  const next = normalizeStoredLikesProviderConfig({
    ...current,
    enabled: nextEnabled,
    name: input.name !== undefined && input.name.trim() ? input.name.trim() : current.name,
    baseUrl: nextBaseUrl,
    endpoint: epCheck.normalizedEndpoint,
    httpMethod: input.httpMethod ?? current.httpMethod,
    authType: nextAuthType,
    authParamName:
      input.authParamName !== undefined ? input.authParamName : current.authParamName,
    headers: input.headers ?? current.headers,
    requestParams: {
      ...current.requestParams,
      ...(input.requestParams || {}),
    },
    responseMapping: {
      ...current.responseMapping,
      ...(input.responseMapping || {}),
    },
    supportedRegions:
      Array.isArray(input.supportedRegions) && input.supportedRegions.length > 0
        ? input.supportedRegions
        : current.supportedRegions,
    timeoutMs: input.timeoutMs ?? current.timeoutMs,
    encryptedApiKey,
    hasApiKey: Boolean(encryptedApiKey),
    apiKeyLast4,
    apiKeyUpdatedAt,
    updatedAt: now,
  });

  const persisted = await persistLikesConfig(next);
  if (!persisted.ok) {
    return { ok: false, error: persisted.error || 'فشل حفظ الإعدادات.' };
  }
  return { ok: true, config: toPublicLikesProviderConfig(persisted.config) };
}

function resolveLikesSecret(cfg: StoredLikesProviderConfig): string | null {
  if (typeof cfg.apiKey === 'string' && cfg.apiKey.trim()) {
    return cfg.apiKey.trim();
  }
  if (typeof cfg.encryptedApiKey === 'string' && cfg.encryptedApiKey.trim()) {
    return decryptSecret(cfg.encryptedApiKey);
  }
  return null;
}

function redactSecret(text: string, secret?: string | null): string {
  let clean = text;
  if (secret && secret.length >= 4) {
    clean = clean.split(secret).join('[REDACTED]');
  }
  return clean
    .replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]')
    .replace(/([?&](?:api[_-]?key|token|key|secret|auth)=)[^&\s]+/gi, '$1[REDACTED]');
}

function pickFirstString(obj: unknown, candidates: Array<string | undefined>): string | null {
  for (const path of candidates) {
    if (!path) continue;
    const val = extractJsonByPath(obj, path);
    if (typeof val === 'string' && val.trim()) return val.trim();
    if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  }
  return null;
}

function pickFirstNumber(obj: unknown, candidates: Array<string | undefined>): number | null {
  for (const path of candidates) {
    if (!path) continue;
    const val = extractJsonByPath(obj, path);
    if (val === null || val === undefined || String(val).trim() === '') continue;
    const n = Number(val);
    if (Number.isFinite(n)) return Math.round(n);
  }
  return null;
}

function isLikelyHtmlPayload(text: string, contentType: string): boolean {
  const lowerCt = contentType.toLowerCase();
  if (lowerCt.includes('text/html') || lowerCt.includes('application/xhtml')) {
    return true;
  }
  const head = text.trimStart().slice(0, 128).toLowerCase();
  return head.startsWith('<!doctype html') || head.startsWith('<html');
}

export function buildLikesRequest(
  cfg: StoredLikesProviderConfig,
  params: { uid: string; count: FreeFireLikesCount; region: string }
): {
  url: string;
  method: 'GET' | 'POST';
  headers: Record<string, string>;
  body?: string;
  secretUsed: string | null;
} {
  // Join base URL and endpoint by path semantics instead of raw string
  // concatenation. Admins may enter either a host-only base URL with a full
  // endpoint, or a base URL that already includes the endpoint path.
  const targetUrl = new URL(cfg.baseUrl.trim());
  const basePath = targetUrl.pathname.replace(/\/+$/, '');
  const endpointPath = (cfg.endpoint || '').trim();
  const normalizedEndpoint = endpointPath
    ? (endpointPath.startsWith('/') ? endpointPath : `/${endpointPath}`)
    : '';
  let joinedPath: string;
  if (!normalizedEndpoint || normalizedEndpoint === '/') {
    joinedPath = basePath || '/';
  } else if (
    basePath &&
    (normalizedEndpoint === basePath || normalizedEndpoint.startsWith(`${basePath}/`))
  ) {
    joinedPath = normalizedEndpoint;
  } else {
    joinedPath = `${basePath}/${normalizedEndpoint.replace(/^\/+/, '')}`;
  }
  targetUrl.pathname = joinedPath.replace(/\/{2,}/g, '/');

  const uidParam = cfg.requestParams.uidParam?.trim() || 'uid';
  const countParam = cfg.requestParams.countParam?.trim() || 'count';
  const regionParam = cfg.requestParams.regionParam?.trim() || '';
  const extra = cfg.requestParams.extraParams || {};

  const method: 'GET' | 'POST' = cfg.httpMethod === 'GET' ? 'GET' : 'POST';
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'KRYPTON-FF-Likes/1.0',
    ...(cfg.headers || {}),
  };

  const secret = resolveLikesSecret(cfg);
  if (cfg.authType === 'bearer' && secret) {
    headers.Authorization = `Bearer ${secret}`;
  } else if (cfg.authType === 'header' && secret) {
    const headerName = (cfg.authParamName || 'X-API-Key').trim();
    if (!/[\r\n\0]/.test(headerName)) {
      headers[headerName] = secret;
    }
  } else if (cfg.authType === 'query' && secret) {
    const qName = (cfg.authParamName || 'apikey').trim();
    targetUrl.searchParams.set(qName, secret);
  }

  let body: string | undefined;
  if (method === 'POST') {
    headers['Content-Type'] = 'application/json';
    const payload: Record<string, unknown> = {
      ...extra,
      [uidParam]: params.uid,
      [countParam]: params.count,
    };
    if (regionParam && params.region !== 'AUTO') {
      payload[regionParam] = params.region;
    }
    body = JSON.stringify(payload);
  } else {
    for (const [k, v] of Object.entries(extra)) {
      targetUrl.searchParams.set(k, v);
    }
    targetUrl.searchParams.set(uidParam, params.uid);
    targetUrl.searchParams.set(countParam, String(params.count));
    if (regionParam && params.region !== 'AUTO') {
      targetUrl.searchParams.set(regionParam, params.region);
    }
  }

  return { url: targetUrl.toString(), method, headers, body, secretUsed: secret };
}

// Concurrency & short-window duplicate submission protection
const inFlightOrders = new Set<string>();
const recentIdempotencyResults = new Map<
  string,
  { result: FreeFireLikesOrderResult; expiresAt: number }
>();

export function clearLikesIdempotencyCacheForTests(): void {
  inFlightOrders.clear();
  recentIdempotencyResults.clear();
}

export async function appendLikesLog(entry: FreeFireLikesLog): Promise<void> {
  await withAppSettingLock(LIKES_LOGS_SETTING_KEY, async () => {
    const db = getDb();
    if (!Array.isArray(db.likesLogs)) db.likesLogs = [];

    if (isSupabaseConfigured()) {
      const res = await prependAppSettingListInSupabaseUnlocked<FreeFireLikesLog>(
        LIKES_LOGS_SETTING_KEY,
        entry,
        100
      ).catch(() => ({ ok: false, value: [entry] as FreeFireLikesLog[] }));

      if (res.ok && Array.isArray(res.value)) {
        db.likesLogs = res.value.slice(0, 100);
      } else {
        db.likesLogs.unshift(entry);
        if (db.likesLogs.length > 200) db.likesLogs.length = 200;
      }
      return;
    }

    db.likesLogs.unshift(entry);
    if (db.likesLogs.length > 200) db.likesLogs.length = 200;
    saveDb();
  });
}

export async function listRecentLikesLogs(limit = 50): Promise<FreeFireLikesLog[]> {
  if (isSupabaseConfigured()) {
    const remote = await getAppSettingFromSupabase<FreeFireLikesLog[]>(
      LIKES_LOGS_SETTING_KEY,
      []
    );
    if (Array.isArray(remote) && remote.length > 0) {
      return remote.slice(0, limit);
    }
  }
  const db = getDb();
  return (db.likesLogs || []).slice(0, limit);
}

export type SubmitLikesOrderOutcome =
  | {
      ok: true;
      status: 200;
      result: FreeFireLikesOrderResult;
    }
  | {
      ok: false;
      status: number;
      error: string;
      retryAfterSec?: number;
      diagnosticDetail?: string;
    };

export async function submitFreeFireLikesOrder(params: {
  uid: string;
  count: number;
  region?: string;
  userId?: string | null;
  idempotencyKey?: string;
  fetchImpl?: FetchLike;
  onProgress?: (stage: 'connecting' | 'fetching' | 'processing', percent: number) => void;
}): Promise<SubmitLikesOrderOutcome> {
  const cleanUid = String(params.uid || '').trim();
  if (!/^\d{6,12}$/.test(cleanUid)) {
    return {
      ok: false,
      status: 400,
      error: 'معرّف اللاعب (UID) غير صالح. يجب أن يتكون من 6 إلى 12 رقماً فقط.',
    };
  }

  const parsedCount = Number(params.count) as FreeFireLikesCount;
  if (!ALLOWED_LIKES_COUNTS.includes(parsedCount)) {
    return {
      ok: false,
      status: 400,
      error: 'عدد الإعجابات غير صالح. الخيارات المتاحة هي 25 أو 50 أو 100 فقط.',
    };
  }

  const cleanRegion = String(params.region || 'AUTO').trim().toUpperCase() || 'AUTO';
  const idempKey = params.idempotencyKey?.trim()
    ? `idem:${params.idempotencyKey.trim().slice(0, 80)}`
    : `uid:${cleanUid}:cnt:${parsedCount}:reg:${cleanRegion}`;

  const nowMs = Date.now();
  for (const [k, v] of recentIdempotencyResults.entries()) {
    if (v.expiresAt <= nowMs) recentIdempotencyResults.delete(k);
  }
  const cached = recentIdempotencyResults.get(idempKey);
  if (cached && cached.expiresAt > nowMs) {
    return {
      ok: true,
      status: 200,
      result: {
        ...cached.result,
        deduplicated: true,
      },
    };
  }

  const lockKey = `uid:${cleanUid}`;
  if (inFlightOrders.has(lockKey) || inFlightOrders.has(idempKey)) {
    return {
      ok: false,
      status: 409,
      error: 'يوجد طلب قيد التنفيذ بالفعل لهذا الحساب. يرجى الانتظار حتى يكتمل.',
    };
  }

  params.onProgress?.('connecting', 18);

  const provider = await resolveActiveLikesProviderConfig();
  if (!provider.enabled || !provider.baseUrl) {
    return {
      ok: false,
      status: 503,
      error:
        'خدمة إرسال الإعجابات غير مهيّأة بعد بمزوّد API خارجي فعّال. يرجى ربط المزوّد من لوحة الإدارة.',
      diagnosticDetail: 'No active Free Fire Likes provider URL configured.',
    };
  }

  const urlSyntax = validateExternalHttpsUrlSyntax(provider.baseUrl);
  if (!urlSyntax.valid) {
    return {
      ok: false,
      status: 503,
      error: urlSyntax.error,
    };
  }

  if (!params.fetchImpl) {
    const ssrf = await assertSafeExternalHttpsUrl(provider.baseUrl);
    if (!ssrf.valid) {
      return { ok: false, status: 403, error: ssrf.error };
    }
  }

  inFlightOrders.add(lockKey);
  inFlightOrders.add(idempKey);

  const startedAt = Date.now();
  const reqSpec = buildLikesRequest(provider, {
    uid: cleanUid,
    count: parsedCount,
    region: cleanRegion,
  });

  try {
    params.onProgress?.('fetching', 46);
    const doFetch = params.fetchImpl ?? globalThis.fetch;
    const response = await doFetch(reqSpec.url, {
      method: reqSpec.method,
      headers: reqSpec.headers,
      body: reqSpec.method === 'POST' ? reqSpec.body : undefined,
      redirect: 'manual',
      signal: AbortSignal.timeout(Math.min(Math.max(provider.timeoutMs || 12000, 1000), 30_000)),
    });

    const latencyMs = Math.max(1, Date.now() - startedAt);
    const contentType = response.headers.get('content-type') || 'unknown';

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const errMsg = 'تم رفض استجابة إعادة التوجيه من مزوّد الإعجابات الخارجي.';
      await recordProviderStat(provider, false, response.status, latencyMs, errMsg);
      await appendLikesLog({
        id: crypto.randomUUID(),
        userId: params.userId ?? null,
        uid: cleanUid,
        region: cleanRegion,
        countRequested: parsedCount,
        success: false,
        errorMessage: errMsg,
        providerName: provider.name,
        latencyMs,
        createdAt: new Date().toISOString(),
      });
      return { ok: false, status: 502, error: errMsg };
    }

    const rawText = await response.text();
    if (isLikelyHtmlPayload(rawText, contentType)) {
      const errMsg =
        'أرجع المزوّد صفحة HTML بدلاً من استجابة JSON صالحة. تحقق من عنوان endpoint.';
      await recordProviderStat(provider, false, response.status, latencyMs, errMsg);
      await appendLikesLog({
        id: crypto.randomUUID(),
        userId: params.userId ?? null,
        uid: cleanUid,
        region: cleanRegion,
        countRequested: parsedCount,
        success: false,
        errorMessage: errMsg,
        providerName: provider.name,
        latencyMs,
        createdAt: new Date().toISOString(),
      });
      return {
        ok: false,
        status: 502,
        error: errMsg,
        diagnosticDetail: `Unexpected HTML response (HTTP ${response.status})`,
      };
    }

    let parsedJson: unknown = null;
    try {
      parsedJson = rawText ? JSON.parse(rawText) : null;
    } catch {
      const errMsg = 'استجابة مزوّد الإعجابات ليست بتنسيق JSON صالح.';
      await recordProviderStat(provider, false, response.status, latencyMs, errMsg);
      await appendLikesLog({
        id: crypto.randomUUID(),
        userId: params.userId ?? null,
        uid: cleanUid,
        region: cleanRegion,
        countRequested: parsedCount,
        success: false,
        errorMessage: errMsg,
        providerName: provider.name,
        latencyMs,
        createdAt: new Date().toISOString(),
      });
      return { ok: false, status: 502, error: errMsg };
    }

    params.onProgress?.('processing', 78);

    const rootObj = provider.responseMapping.rootDataPath
      ? extractJsonByPath(parsedJson, provider.responseMapping.rootDataPath)
      : parsedJson;

    const upstreamMsg = pickFirstString(rootObj ?? parsedJson, [
      provider.responseMapping.messagePath,
      'message',
      'error',
      'detail',
      'msg',
    ]);

    if (response.status === 429) {
      const retryHeader = Number(response.headers.get('retry-after'));
      const retryAfterSec =
        Number.isFinite(retryHeader) && retryHeader > 0 ? Math.min(300, Math.round(retryHeader)) : 30;
      const errMsg =
        upstreamMsg ||
        `تجاوز المزوّد حد الطلبات المسموح (HTTP 429). يرجى الانتظار ${retryAfterSec} ثانية.`;
      await recordProviderStat(provider, false, 429, latencyMs, errMsg);
      await appendLikesLog({
        id: crypto.randomUUID(),
        userId: params.userId ?? null,
        uid: cleanUid,
        region: cleanRegion,
        countRequested: parsedCount,
        success: false,
        errorMessage: errMsg,
        providerName: provider.name,
        latencyMs,
        createdAt: new Date().toISOString(),
      });
      return { ok: false, status: 429, error: errMsg, retryAfterSec };
    }

    if (!response.ok || !rootObj || typeof rootObj !== 'object') {
      const safeStatus = response.status === 404 || response.status === 400 ? response.status : 502;
      const errMsg =
        redactSecret(upstreamMsg || `فشل طلب الإعجابات من المزوّد (HTTP ${response.status}).`, reqSpec.secretUsed);
      await recordProviderStat(provider, false, response.status, latencyMs, errMsg);
      await appendLikesLog({
        id: crypto.randomUUID(),
        userId: params.userId ?? null,
        uid: cleanUid,
        region: cleanRegion,
        countRequested: parsedCount,
        success: false,
        errorMessage: errMsg,
        providerName: provider.name,
        latencyMs,
        createdAt: new Date().toISOString(),
      });
      return { ok: false, status: safeStatus, error: errMsg };
    }

    const explicitSuccess = provider.responseMapping.successPath
      ? extractJsonByPath(rootObj, provider.responseMapping.successPath)
      : (rootObj as Record<string, unknown>).success;
    const explicitOk = (rootObj as Record<string, unknown>).ok;
    const statusText = pickFirstString(rootObj, [provider.responseMapping.statusPath, 'status']);

    if (
      explicitSuccess === false ||
      explicitOk === false ||
      (statusText && /^(fail|failed|error|denied|invalid)$/i.test(statusText))
    ) {
      const errMsg = redactSecret(
        upstreamMsg || 'أبلغ المزوّد عن فشل تنفيذ طلب الإعجابات لهذا الحساب.',
        reqSpec.secretUsed
      );
      await recordProviderStat(provider, false, response.status, latencyMs, errMsg);
      await appendLikesLog({
        id: crypto.randomUUID(),
        userId: params.userId ?? null,
        uid: cleanUid,
        region: cleanRegion,
        countRequested: parsedCount,
        success: false,
        errorMessage: errMsg,
        providerName: provider.name,
        latencyMs,
        createdAt: new Date().toISOString(),
      });
      return { ok: false, status: 400, error: errMsg };
    }

    const nickname = pickFirstString(rootObj, [
      provider.responseMapping.nicknamePath,
      'nickname',
      'playerName',
      'player_name',
      'name',
      'basicInfo.nickname',
    ]);
    const returnedUid =
      pickFirstString(rootObj, [
        provider.responseMapping.uidPath,
        'uid',
        'accountId',
        'playerId',
        'basicInfo.accountId',
      ]) || cleanUid;
    const returnedRegion =
      pickFirstString(rootObj, [
        provider.responseMapping.regionPath,
        'region',
        'server',
        'basicInfo.region',
      ]) || cleanRegion;
    const likesBefore = pickFirstNumber(rootObj, [
      provider.responseMapping.likesBeforePath,
      'likesBefore',
      'likes_before',
      'LikesbeforeCommand',
      'before',
    ]);
    const likesAfter = pickFirstNumber(rootObj, [
      provider.responseMapping.likesAfterPath,
      'likesAfter',
      'likes_after',
      'LikesafterCommand',
      'after',
    ]);
    const parsedAdded = pickFirstNumber(rootObj, [
      provider.responseMapping.likesAddedPath,
      'likesAdded',
      'likes_added',
      'LikesGivenByAPI',
      'added',
      'count',
    ]);

    const likesAdded =
      parsedAdded !== null
        ? parsedAdded
        : likesBefore !== null && likesAfter !== null
        ? Math.max(0, likesAfter - likesBefore)
        : parsedCount;

    const result: FreeFireLikesOrderResult = {
      id: crypto.randomUUID(),
      uid: returnedUid,
      nickname,
      region: returnedRegion,
      countRequested: parsedCount,
      likesBefore,
      likesAfter,
      likesAdded,
      status: 'success',
      message:
        upstreamMsg ||
        `تم إرسال ${likesAdded} إعجاباً إلى الحساب ${returnedUid} بنجاح.`,
      providerName: provider.name,
      httpStatus: response.status,
      latencyMs,
      processedAt: new Date().toISOString(),
    };

    recentIdempotencyResults.set(idempKey, {
      result,
      expiresAt: Date.now() + 30_000,
    });

    await recordProviderStat(provider, true, response.status, latencyMs, null);
    await appendLikesLog({
      id: result.id,
      userId: params.userId ?? null,
      uid: result.uid,
      region: result.region,
      countRequested: parsedCount,
      nickname: result.nickname,
      likesBefore: result.likesBefore,
      likesAfter: result.likesAfter,
      likesAdded: result.likesAdded,
      success: true,
      providerName: provider.name,
      latencyMs,
      createdAt: result.processedAt,
    });

    return { ok: true, status: 200, result };
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const isTimeout = err instanceof Error && err.name === 'TimeoutError';
    const errMsg = isTimeout
      ? 'انتهت مهلة الاتصال بمزوّد الإعجابات الخارجي. يرجى المحاولة لاحقاً.'
      : 'تعذّر الاتصال بمزوّد الإعجابات الخارجي. يرجى التحقق من اتصال الخادم والمحاولة لاحقاً.';
    await recordProviderStat(provider, false, isTimeout ? 504 : 502, latencyMs, errMsg);
    await appendLikesLog({
      id: crypto.randomUUID(),
      userId: params.userId ?? null,
      uid: cleanUid,
      region: cleanRegion,
      countRequested: parsedCount,
      success: false,
      errorMessage: errMsg,
      providerName: provider.name,
      latencyMs,
      createdAt: new Date().toISOString(),
    });
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      error: errMsg,
    };
  } finally {
    inFlightOrders.delete(lockKey);
    inFlightOrders.delete(idempKey);
  }
}

async function recordProviderStat(
  provider: StoredLikesProviderConfig,
  success: boolean,
  httpStatus: number,
  latencyMs: number,
  errorMsg: string | null
): Promise<void> {
  if (provider.source !== 'encrypted_db') return;
  const next: StoredLikesProviderConfig = {
    ...provider,
    requestsTotal: (provider.requestsTotal ?? 0) + 1,
    successCount: (provider.successCount ?? 0) + (success ? 1 : 0),
    failedCount: (provider.failedCount ?? 0) + (success ? 0 : 1),
    lastStatus: success ? 'ok' : 'error',
    lastError: success ? null : errorMsg,
    lastHttpStatus: httpStatus,
    lastLatencyMs: latencyMs,
    lastTestedAt: new Date().toISOString(),
  };
  await persistLikesConfig(next).catch(() => {});
}

export async function testLikesProviderConnection(params: {
  uid?: string;
  count?: number;
  region?: string;
  fetchImpl?: FetchLike;
}): Promise<FreeFireLikesTestResult> {
  const provider = await resolveActiveLikesProviderConfig();
  const testedAt = new Date().toISOString();

  if (!provider.baseUrl) {
    return {
      ok: false,
      status: 'error',
      httpStatus: 0,
      contentType: 'none',
      latencyMs: 0,
      message: 'لم يتم إدخال رابط API (Base URL) لمزوّد الإعجابات بعد.',
      testedAt,
    };
  }

  const testUid = /^\d{6,12}$/.test(String(params.uid || '').trim())
    ? String(params.uid).trim()
    : '338277714';
  const testCount = ALLOWED_LIKES_COUNTS.includes(Number(params.count) as FreeFireLikesCount)
    ? (Number(params.count) as FreeFireLikesCount)
    : 25;
  const testRegion = String(params.region || provider.supportedRegions[0] || 'AUTO').toUpperCase();

  const urlCheck = params.fetchImpl
    ? validateExternalHttpsUrlSyntax(provider.baseUrl)
    : await assertSafeExternalHttpsUrl(provider.baseUrl);
  if (!urlCheck.valid) {
    return {
      ok: false,
      status: 'error',
      httpStatus: 400,
      contentType: 'none',
      latencyMs: 0,
      message: urlCheck.error,
      testedAt,
    };
  }

  const reqSpec = buildLikesRequest(provider, {
    uid: testUid,
    count: testCount,
    region: testRegion,
  });
  const startedAt = Date.now();
  const doFetch = params.fetchImpl ?? globalThis.fetch;

  try {
    const response = await doFetch(reqSpec.url, {
      method: reqSpec.method,
      headers: reqSpec.headers,
      body: reqSpec.method === 'POST' ? reqSpec.body : undefined,
      redirect: 'manual',
      signal: AbortSignal.timeout(Math.min(Math.max(provider.timeoutMs || 12000, 1000), 30_000)),
    });
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const contentType = response.headers.get('content-type') || 'unknown';
    const rawText = await response.text();

    if (isLikelyHtmlPayload(rawText, contentType)) {
      return {
        ok: false,
        status: 'error',
        httpStatus: response.status,
        contentType,
        latencyMs,
        message: 'أرجع الرابط صفحة HTML بدلاً من JSON.',
        testedAt,
      };
    }

    let json: unknown = null;
    try {
      json = rawText ? JSON.parse(rawText) : null;
    } catch {
      return {
        ok: false,
        status: 'error',
        httpStatus: response.status,
        contentType,
        latencyMs,
        message: 'الرد من المزوّد ليس JSON صالحاً.',
        testedAt,
      };
    }

    const ok = response.ok && Boolean(json && typeof json === 'object');
    await recordProviderStat(
      provider,
      ok,
      response.status,
      latencyMs,
      ok ? null : `HTTP ${response.status}`
    );

    return {
      ok,
      status: ok ? 'ok' : 'error',
      httpStatus: response.status,
      contentType,
      latencyMs,
      message: ok
        ? `تم الاتصال بمزوّد الإعجابات (${provider.name}) بنجاح (HTTP ${response.status}).`
        : `استجاب المزوّد برمز HTTP ${response.status}.`,
      sample: json && typeof json === 'object' ? (json as Record<string, unknown>) : undefined,
      testedAt,
    };
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    return {
      ok: false,
      status: 'error',
      httpStatus: 0,
      contentType: 'none',
      latencyMs,
      message: err instanceof Error ? err.message : 'تعذّر الاتصال بالمزوّد.',
      testedAt,
    };
  }
}

// ==================================================
// INDEPENDENT MULTI-PROVIDER LIKES REGISTRY
// Strictly isolated from Free Fire Account Checker providers
// ==================================================

const LIKES_PROVIDERS_SETTING_KEY = 'freefire_likes_providers_v1';

interface StoredLikesProviderEntry extends StoredLikesProviderConfig {
  id: string;
  lastResponseSummary?: string | null;
  createdAt: string;
}

const memoryLikesProvidersFallback: { items: StoredLikesProviderEntry[] } = {
  items: [],
};

function normalizeStoredLikesProviderEntry(
  raw: Partial<StoredLikesProviderEntry>
): StoredLikesProviderEntry {
  const base = normalizeStoredLikesProviderConfig(raw);
  const now = new Date().toISOString();
  return {
    ...base,
    id:
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim().slice(0, 64)
        : `likes-${crypto.randomUUID().slice(0, 8)}`,
    lastResponseSummary:
      typeof raw.lastResponseSummary === 'string'
        ? raw.lastResponseSummary.slice(0, 320)
        : null,
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : now,
  };
}

function toPublicLikesProviderEntry(
  entry: StoredLikesProviderEntry
): FreeFireLikesProviderEntry {
  return {
    ...toPublicLikesProviderConfig(entry),
    id: entry.id,
    lastResponseSummary: entry.lastResponseSummary ?? null,
    createdAt: entry.createdAt,
  };
}

function sanitizeLikesProviderEntryForPersistence(
  entry: StoredLikesProviderEntry
): StoredLikesProviderEntry {
  return {
    ...entry,
    apiKey: null,
    hasApiKey: Boolean(entry.encryptedApiKey),
  };
}

async function loadLikesProvidersRegistry(): Promise<StoredLikesProviderEntry[]> {
  if (isSupabaseConfigured()) {
    const raw = await getAppSettingFromSupabase<StoredLikesProviderEntry[] | null>(
      LIKES_PROVIDERS_SETTING_KEY,
      null
    ).catch(() => null);
    if (Array.isArray(raw)) {
      return raw.map((item) => normalizeStoredLikesProviderEntry(item));
    }
    return [];
  }
  const db = getDb() as unknown as Record<string, unknown>;
  const raw = db.likesProvidersRegistry;
  if (Array.isArray(raw)) {
    return raw.map((item) =>
      normalizeStoredLikesProviderEntry(item as Partial<StoredLikesProviderEntry>)
    );
  }
  return memoryLikesProvidersFallback.items.map((item) =>
    normalizeStoredLikesProviderEntry(item)
  );
}

async function persistLikesProvidersRegistry(
  items: StoredLikesProviderEntry[]
): Promise<{ ok: boolean; error?: string }> {
  const sanitized = items.map(sanitizeLikesProviderEntryForPersistence);
  if (isSupabaseConfigured()) {
    const saved = await persistAppSettingToSupabase(
      LIKES_PROVIDERS_SETTING_KEY,
      sanitized
    );
    if (!saved.ok) {
      return {
        ok: false,
        error: saved.error || 'تعذّر حفظ سجل مزوّدي الإعجابات في قاعدة البيانات.',
      };
    }
  } else {
    const db = getDb() as unknown as Record<string, unknown>;
    db.likesProvidersRegistry = sanitized;
    memoryLikesProvidersFallback.items = sanitized;
    saveDb();
  }
  clearSystemStatusCache();
  return { ok: true };
}

function applyLikesProviderMutation(
  existing: StoredLikesProviderEntry,
  input: LikesProviderMutationInput
): { ok: true; next: StoredLikesProviderEntry } | { ok: false; error: string } {
  const next: StoredLikesProviderEntry = {
    ...existing,
    headers: { ...existing.headers },
    requestParams: {
      ...existing.requestParams,
      extraParams: { ...(existing.requestParams?.extraParams || {}) },
    },
    responseMapping: { ...existing.responseMapping },
    supportedRegions: [...existing.supportedRegions],
  };

  if (typeof input.name === 'string' && input.name.trim()) {
    next.name = input.name.trim().slice(0, 80);
  }
  if (typeof input.baseUrl === 'string') {
    const trimmed = input.baseUrl.trim().replace(/\/+$/, '');
    if (trimmed) {
      const check = validateExternalHttpsUrlSyntax(trimmed);
      if (!check.valid) {
        return { ok: false, error: check.error };
      }
      next.baseUrl = check.normalizedBase;
    } else {
      next.baseUrl = '';
    }
  }
  if (typeof input.endpoint === 'string' && input.endpoint.trim()) {
    const ep = validateCustomProviderEndpoint(input.endpoint.trim());
    if (!ep.valid) {
      return { ok: false, error: ep.error };
    }
    next.endpoint = ep.normalizedEndpoint;
  }
  if (input.httpMethod === 'GET' || input.httpMethod === 'POST') {
    next.httpMethod = input.httpMethod;
  }
  if (
    input.authType === 'none' ||
    input.authType === 'bearer' ||
    input.authType === 'header' ||
    input.authType === 'query'
  ) {
    next.authType = input.authType;
  }
  if (typeof input.authParamName === 'string') {
    next.authParamName = input.authParamName.trim().slice(0, 64);
  }
  if (input.headers && typeof input.headers === 'object') {
    next.headers = sanitizeProviderHeadersForStore(input.headers);
  }
  if (input.requestParams && typeof input.requestParams === 'object') {
    next.requestParams = {
      uidParam: (input.requestParams.uidParam || next.requestParams.uidParam || 'uid').trim().slice(0, 48),
      countParam: (input.requestParams.countParam || next.requestParams.countParam || 'count').trim().slice(0, 48),
      regionParam:
        typeof input.requestParams.regionParam === 'string'
          ? input.requestParams.regionParam.trim().slice(0, 48)
          : next.requestParams.regionParam,
      extraParams: input.requestParams.extraParams
        ? sanitizeStringRecordForStore(input.requestParams.extraParams)
        : next.requestParams.extraParams,
    };
  }
  if (input.responseMapping && typeof input.responseMapping === 'object') {
    next.responseMapping = {
      ...next.responseMapping,
      ...input.responseMapping,
    };
  }
  if (Array.isArray(input.supportedRegions) && input.supportedRegions.length > 0) {
    const valid = input.supportedRegions.filter((r): r is ApiRegionCode =>
      ALL_PROVIDER_REGIONS.includes(r)
    );
    if (valid.length > 0) next.supportedRegions = valid;
  }
  if (typeof input.timeoutMs === 'number' && Number.isFinite(input.timeoutMs)) {
    next.timeoutMs = Math.min(Math.max(Math.round(input.timeoutMs), 2000), 30000);
  }
  if (input.clearApiKey) {
    next.encryptedApiKey = null;
    next.apiKey = null;
    next.hasApiKey = false;
    next.apiKeyLast4 = null;
    next.apiKeyUpdatedAt = new Date().toISOString();
  } else if (typeof input.apiKey === 'string' && input.apiKey.trim()) {
    const keyClean = input.apiKey.trim();
    next.encryptedApiKey = encryptSecret(keyClean);
    next.apiKey = null;
    next.hasApiKey = true;
    next.apiKeyLast4 = extractApiKeyLast4(keyClean);
    next.apiKeyUpdatedAt = new Date().toISOString();
    next.source = 'encrypted_db';
  }
  if (typeof input.enabled === 'boolean') {
    if (input.enabled && !next.baseUrl) {
      return {
        ok: false,
        error: 'أدخل رابط API صالح (HTTPS) قبل تفعيل مزوّد الإعجابات.',
      };
    }
    next.enabled = input.enabled;
  }
  next.source = next.baseUrl ? 'encrypted_db' : 'none';
  next.updatedAt = new Date().toISOString();
  return { ok: true, next };
}

export async function listLikesProvidersOverview(
  logsLimit = 60
): Promise<FreeFireLikesProvidersOverview> {
  const [items, logs] = await Promise.all([
    loadLikesProvidersRegistry(),
    listRecentLikesLogs(logsLimit),
  ]);
  const enc = getProviderEncryptionStatus();
  return {
    providers: items.map(toPublicLikesProviderEntry),
    logs,
    encryptionConfigured: enc.encryptionConfigured,
    encryptionSource: enc.encryptionSource,
  };
}

export async function createLikesProvider(
  input: LikesProviderMutationInput
): Promise<
  { ok: true; provider: FreeFireLikesProviderEntry } | { ok: false; error: string }
> {
  return withAppSettingLock(LIKES_PROVIDERS_SETTING_KEY, async () => {
    const items = await loadLikesProvidersRegistry();
    if (items.length >= 20) {
      return { ok: false, error: 'تم بلوغ الحد الأقصى لمزوّدي الإعجابات (20 مزوّداً).' };
    }
    const base = normalizeStoredLikesProviderEntry({
      ...createDefaultLikesProviderConfig(),
      id: `likes-${crypto.randomUUID().slice(0, 8)}`,
      name: input.name?.trim() || `Likes Provider #${items.length + 1}`,
      createdAt: new Date().toISOString(),
    });
    const applied = applyLikesProviderMutation(base, input);
    if (!applied.ok) return applied;
    items.unshift(applied.next);
    const saved = await persistLikesProvidersRegistry(items);
    if (!saved.ok) return { ok: false, error: saved.error || 'تعذّر حفظ المزوّد.' };
    return { ok: true, provider: toPublicLikesProviderEntry(applied.next) };
  });
}

export async function updateLikesProviderById(
  id: string,
  input: LikesProviderMutationInput
): Promise<
  { ok: true; provider: FreeFireLikesProviderEntry } | { ok: false; error: string; status?: number }
> {
  return withAppSettingLock(LIKES_PROVIDERS_SETTING_KEY, async () => {
    const items = await loadLikesProvidersRegistry();
    const idx = items.findIndex((p) => p.id === id);
    if (idx < 0) {
      return { ok: false, error: 'لم يتم العثور على مزوّد الإعجابات المطلوب.', status: 404 };
    }
    const applied = applyLikesProviderMutation(items[idx], input);
    if (!applied.ok) return { ok: false, error: applied.error, status: 400 };
    items[idx] = applied.next;
    const saved = await persistLikesProvidersRegistry(items);
    if (!saved.ok) return { ok: false, error: saved.error || 'تعذّر تحديث المزوّد.', status: 500 };
    return { ok: true, provider: toPublicLikesProviderEntry(applied.next) };
  });
}

export async function setLikesProviderEnabled(
  id: string,
  enabled: boolean
): Promise<
  { ok: true; provider: FreeFireLikesProviderEntry } | { ok: false; error: string; status?: number }
> {
  return updateLikesProviderById(id, { enabled });
}

export async function deleteLikesProviderById(
  id: string
): Promise<{ ok: true } | { ok: false; error: string; status?: number }> {
  return withAppSettingLock(LIKES_PROVIDERS_SETTING_KEY, async () => {
    const items = await loadLikesProvidersRegistry();
    const next = items.filter((p) => p.id !== id);
    if (next.length === items.length) {
      return { ok: false, error: 'لم يتم العثور على مزوّد الإعجابات المطلوب.', status: 404 };
    }
    const saved = await persistLikesProvidersRegistry(next);
    if (!saved.ok) return { ok: false, error: saved.error || 'تعذّر حذف المزوّد.', status: 500 };
    return { ok: true };
  });
}

export async function testLikesProviderById(
  id: string,
  params: { uid?: string; count?: FreeFireLikesCount; region?: string; fetchImpl?: FetchLike } = {}
): Promise<{ test: FreeFireLikesTestResult; provider: FreeFireLikesProviderEntry | null }> {
  const testedAt = new Date().toISOString();
  const items = await loadLikesProvidersRegistry();
  const idx = items.findIndex((p) => p.id === id);
  if (idx < 0) {
    return {
      provider: null,
      test: {
        ok: false,
        status: 'error',
        httpStatus: 404,
        contentType: 'none',
        latencyMs: 0,
        message: 'لم يتم العثور على مزوّد الإعجابات المطلوب.',
        testedAt,
      },
    };
  }
  const provider = items[idx];
  if (!provider.baseUrl) {
    return {
      provider: toPublicLikesProviderEntry(provider),
      test: {
        ok: false,
        status: 'error',
        httpStatus: 400,
        contentType: 'none',
        latencyMs: 0,
        message: 'لم يتم ضبط رابط API لهذا المزوّد بعد.',
        testedAt,
      },
    };
  }
  const urlCheck = params.fetchImpl
    ? validateExternalHttpsUrlSyntax(provider.baseUrl)
    : await assertSafeExternalHttpsUrl(provider.baseUrl);
  if (!urlCheck.valid) {
    return {
      provider: toPublicLikesProviderEntry(provider),
      test: {
        ok: false,
        status: 'error',
        httpStatus: 400,
        contentType: 'none',
        latencyMs: 0,
        message: urlCheck.error,
        testedAt,
      },
    };
  }

  const resolvedKey = provider.encryptedApiKey ? decryptSecret(provider.encryptedApiKey) : provider.apiKey;
  const spec = buildLikesRequest(
    { ...provider, apiKey: resolvedKey },
    {
      uid: params.uid && /^\d{6,12}$/.test(params.uid) ? params.uid : '338277714',
      count: params.count === 25 || params.count === 50 || params.count === 100 ? params.count : 25,
      region: String(params.region || provider.supportedRegions[0] || 'AUTO').toUpperCase(),
    }
  );
  const startedAt = Date.now();
  const doFetch = params.fetchImpl ?? globalThis.fetch;

  const persistEntryStats = async (patch: Partial<StoredLikesProviderEntry>) => {
    await withAppSettingLock(LIKES_PROVIDERS_SETTING_KEY, async () => {
      const latest = await loadLikesProvidersRegistry();
      const targetIdx = latest.findIndex((p) => p.id === id);
      if (targetIdx < 0) return;
      latest[targetIdx] = { ...latest[targetIdx], ...patch, updatedAt: testedAt };
      await persistLikesProvidersRegistry(latest);
    });
  };

  try {
    const response = await doFetch(spec.url, {
      method: spec.method,
      headers: spec.headers,
      body: spec.method === 'POST' ? spec.body : undefined,
      redirect: 'manual',
      signal: AbortSignal.timeout(Math.min(Math.max(provider.timeoutMs || 12000, 1000), 30000)),
    });
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const contentType = response.headers.get('content-type') || 'unknown';
    const rawText = await response.text();

    if (isLikelyHtmlPayload(rawText, contentType)) {
      const msg = 'أرجع الرابط صفحة HTML بدلاً من استجابة JSON.';
      await persistEntryStats({
        lastStatus: 'error',
        lastError: msg,
        lastResponseSummary: `HTTP ${response.status} (${contentType})`,
        lastHttpStatus: response.status,
        lastLatencyMs: latencyMs,
        lastTestedAt: testedAt,
        requestsTotal: (provider.requestsTotal ?? 0) + 1,
        failedCount: (provider.failedCount ?? 0) + 1,
      });
      const updated = (await loadLikesProvidersRegistry()).find((p) => p.id === id) || null;
      return {
        provider: updated ? toPublicLikesProviderEntry(updated) : null,
        test: { ok: false, status: 'error', httpStatus: response.status, contentType, latencyMs, message: msg, testedAt },
      };
    }

    let json: unknown = null;
    try {
      json = rawText ? JSON.parse(rawText) : null;
    } catch {
      const msg = 'استجابة المزوّد ليست JSON صالحاً.';
      await persistEntryStats({
        lastStatus: 'error',
        lastError: msg,
        lastResponseSummary: rawText.slice(0, 180),
        lastHttpStatus: response.status,
        lastLatencyMs: latencyMs,
        lastTestedAt: testedAt,
        requestsTotal: (provider.requestsTotal ?? 0) + 1,
        failedCount: (provider.failedCount ?? 0) + 1,
      });
      const updated = (await loadLikesProvidersRegistry()).find((p) => p.id === id) || null;
      return {
        provider: updated ? toPublicLikesProviderEntry(updated) : null,
        test: { ok: false, status: 'error', httpStatus: response.status, contentType, latencyMs, message: msg, testedAt },
      };
    }

    // Strict check: HTTP 200 alone is NOT proof of confirmed likes delivery!
    const root =
      provider.responseMapping?.rootDataPath && json && typeof json === 'object'
        ? extractJsonByPath(json, provider.responseMapping.rootDataPath) ?? json
        : json;
    const successField = extractJsonByPath(root, provider.responseMapping?.successPath || 'success');
    const likesAddedField = extractJsonByPath(root, provider.responseMapping?.likesAddedPath || 'likesAdded');
    const likesBeforeField = extractJsonByPath(root, provider.responseMapping?.likesBeforePath || 'likesBefore');
    const likesAfterField = extractJsonByPath(root, provider.responseMapping?.likesAfterPath || 'likesAfter');
    const statusField = String(extractJsonByPath(root, provider.responseMapping?.statusPath || 'status') || '').toLowerCase();

    const explicitlyConfirmed =
      successField === true ||
      statusField === 'success' ||
      statusField === 'ok' ||
      (typeof likesAddedField === 'number' && likesAddedField > 0) ||
      (typeof likesAfterField === 'number' &&
        typeof likesBeforeField === 'number' &&
        likesAfterField > likesBeforeField);

    const explicitlyFailed =
      successField === false || statusField === 'error' || statusField === 'failed';

    const ok = response.ok && !explicitlyFailed && explicitlyConfirmed;
    const summary = JSON.stringify(json).slice(0, 220);
    const msg = ok
      ? `استجابة مؤكدة من المزوّد (${provider.name}) — HTTP ${response.status}`
      : response.ok
      ? `تم الاتصال (HTTP ${response.status}) لكن الاستجابة لا تؤكد نجاح زيادة الإعجابات.`
      : `فشل الطلب برمز HTTP ${response.status}.`;

    await persistEntryStats({
      lastStatus: ok ? 'ok' : 'error',
      lastError: ok ? null : msg,
      lastResponseSummary: summary,
      lastHttpStatus: response.status,
      lastLatencyMs: latencyMs,
      lastTestedAt: testedAt,
      requestsTotal: (provider.requestsTotal ?? 0) + 1,
      successCount: (provider.successCount ?? 0) + (ok ? 1 : 0),
      failedCount: (provider.failedCount ?? 0) + (ok ? 0 : 1),
    });

    const updated = (await loadLikesProvidersRegistry()).find((p) => p.id === id) || null;
    return {
      provider: updated ? toPublicLikesProviderEntry(updated) : null,
      test: {
        ok,
        status: ok ? 'ok' : 'error',
        httpStatus: response.status,
        contentType,
        latencyMs,
        message: msg,
        sample: json && typeof json === 'object' ? (json as Record<string, unknown>) : undefined,
        testedAt,
      },
    };
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const msg = err instanceof Error ? err.message : 'تعذّر الاتصال بالمزوّد.';
    await persistEntryStats({
      lastStatus: 'error',
      lastError: msg,
      lastHttpStatus: 0,
      lastLatencyMs: latencyMs,
      lastTestedAt: testedAt,
      requestsTotal: (provider.requestsTotal ?? 0) + 1,
      failedCount: (provider.failedCount ?? 0) + 1,
    });
    const updated = (await loadLikesProvidersRegistry()).find((p) => p.id === id) || null;
    return {
      provider: updated ? toPublicLikesProviderEntry(updated) : null,
      test: { ok: false, status: 'error', httpStatus: 0, contentType: 'none', latencyMs, message: msg, testedAt },
    };
  }
}
