import type {
  FreeFireAccountProfile,
  ServerRegion,
} from '../src/types/krypton.ts';
import { encryptSecret, extractApiKeyLast4 } from './crypto.ts';
import {
  clearProviderCache,
  fetchGexImage,
  lookupFreeFireAccountWithConfig,
  testProviderConnection,
  validateProviderBaseUrl,
  validateProviderEndpoint,
} from './providers/gex-provider.ts';
import {
  getDb,
  getEnvProviderConfig,
  inferProviderTypeAndEndpoint,
  saveDb,
  type StoredApiProviderConfig,
} from './store.ts';
import {
  getProviderConfigFromSupabase,
  isSupabaseConfigured,
  resetProviderConfigInSupabase,
  saveProviderConfigToSupabase,
} from './supabase.ts';

export { clearProviderCache, validateProviderBaseUrl, validateProviderEndpoint };

const providerTelemetry = {
  requestsTotal: 0,
  errorsTotal: 0,
  lastLatencyMs: null as number | null,
  avgLatencyMs: 0,
  latencyAccumulatorMs: 0,
};

function recordProviderTelemetry(ok: boolean, latencyMs: number) {
  providerTelemetry.requestsTotal += 1;
  providerTelemetry.lastLatencyMs = latencyMs;
  providerTelemetry.latencyAccumulatorMs += latencyMs;
  providerTelemetry.avgLatencyMs = Math.round(
    providerTelemetry.latencyAccumulatorMs / providerTelemetry.requestsTotal
  );
  if (!ok) {
    providerTelemetry.errorsTotal += 1;
  }
}

function isConfigValidAndEnabled(cfg: StoredApiProviderConfig): boolean {
  if (!cfg.enabled || !cfg.baseUrl) return false;
  const check = validateProviderBaseUrl(cfg.baseUrl, { allowTemplate: true });
  if (!check.valid) return false;
  if (cfg.endpoint) {
    const epCheck = validateProviderEndpoint(cfg.endpoint);
    if (!epCheck.valid) return false;
  }
  return true;
}

export async function resolveActiveProviderConfig(): Promise<StoredApiProviderConfig> {
  const base = isSupabaseConfigured()
    ? await getProviderConfigFromSupabase()
    : getDb().apiProvider || getEnvProviderConfig();
  return {
    ...base,
    requestsTotal: providerTelemetry.requestsTotal,
    errorsTotal: providerTelemetry.errorsTotal,
    lastLatencyMs: providerTelemetry.lastLatencyMs,
    avgLatencyMs: providerTelemetry.avgLatencyMs,
  };
}

export function isFreeFireApiConfigured(): boolean {
  const cfg = getDb().apiProvider || getEnvProviderConfig();
  return isConfigValidAndEnabled(cfg);
}

export async function isFreeFireApiConfiguredAsync(): Promise<boolean> {
  const cfg = await resolveActiveProviderConfig();
  return isConfigValidAndEnabled(cfg);
}

export async function updateActiveProviderConfig(patch: {
  name?: string;
  baseUrl?: string;
  endpoint?: string;
  apiKey?: string;
  clearApiKey?: boolean;
  enabled?: boolean;
  timeoutMs?: number;
  cacheTtlSeconds?: number;
  rateLimitPerMinute?: number;
  supportedRegions?: ServerRegion[];
}): Promise<
  { ok: true; config: StoredApiProviderConfig } | { ok: false; error: string }
> {
  const current = await resolveActiveProviderConfig();
  const next: StoredApiProviderConfig = { ...current };
  const nowIso = new Date().toISOString();

  if (patch.name !== undefined) next.name = patch.name.trim();
  if (patch.baseUrl !== undefined) {
    const rawUrl = patch.baseUrl.trim();
    if (rawUrl) {
      const check = validateProviderBaseUrl(rawUrl, { allowTemplate: true });
      if (!check.valid) {
        return { ok: false, error: check.error };
      }
      next.baseUrl = check.normalizedUrl;
    } else {
      next.baseUrl = '';
      next.enabled = false;
    }
  }
  if (patch.endpoint !== undefined) {
    const epCheck = validateProviderEndpoint(patch.endpoint);
    if (!epCheck.valid) {
      return { ok: false, error: epCheck.error };
    }
    next.endpoint = epCheck.normalizedEndpoint;
  }

  const inferred = inferProviderTypeAndEndpoint(next.baseUrl, next.endpoint);
  next.providerType = inferred.providerType;
  next.endpoint = inferred.endpoint;

  if (patch.clearApiKey) {
    next.apiKey = null;
    next.encryptedApiKey = null;
    next.apiKeyLast4 = null;
    next.apiKeyUpdatedAt = nowIso;
    next.useEnvApiKeyFallback = false;
    next.apiKeyDisabled = true;
    next.apiKeySource = 'none';
    next.hasApiKey = false;
  } else if (patch.apiKey !== undefined && patch.apiKey.trim().length > 0) {
    const cleanKey = patch.apiKey.trim();
    next.apiKey = cleanKey;
    next.encryptedApiKey = encryptSecret(cleanKey);
    next.apiKeyLast4 = extractApiKeyLast4(cleanKey);
    next.apiKeyUpdatedAt = nowIso;
    next.useEnvApiKeyFallback = true;
    next.apiKeyDisabled = false;
    next.apiKeySource = 'encrypted_db';
    next.hasApiKey = true;
  }

  if (patch.enabled !== undefined) {
    if (patch.enabled && !next.baseUrl) {
      return {
        ok: false,
        error: 'أدخل رابط مزود Free Fire API (HTTPS) قبل التفعيل.',
      };
    }
    next.enabled = patch.enabled;
  }
  if (patch.timeoutMs !== undefined) next.timeoutMs = patch.timeoutMs;
  if (patch.cacheTtlSeconds !== undefined) {
    next.cacheTtlSeconds = patch.cacheTtlSeconds;
  }
  if (patch.rateLimitPerMinute !== undefined) {
    next.rateLimitPerMinute = patch.rateLimitPerMinute;
  }
  if (patch.supportedRegions !== undefined && patch.supportedRegions.length > 0) {
    next.supportedRegions = patch.supportedRegions;
  }

  const allowEnv = next.useEnvApiKeyFallback !== false;
  const effectiveKey =
    next.apiKey?.trim() ||
    (allowEnv ? process.env.FREE_FIRE_API_KEY?.trim() : '') ||
    '';
  next.hasApiKey = Boolean(effectiveKey);
  next.lastStatus = 'untested';
  next.lastError = null;
  next.lastHttpStatus = null;
  next.lastContentType = null;
  next.lastDiagnosticDetail = null;

  // Keep in-memory store synced for fast checks
  const db = getDb();
  db.apiProvider = { ...next };

  if (isSupabaseConfigured()) {
    const saved = await saveProviderConfigToSupabase(next);
    if (!saved.ok) {
      return {
        ok: false,
        error: saved.error || 'تعذّر حفظ إعدادات مزود API في قاعدة البيانات.',
      };
    }
  } else {
    saveDb();
  }

  clearProviderCache();
  return { ok: true, config: await resolveActiveProviderConfig() };
}

export async function resetActiveProviderConfig(): Promise<{
  ok: boolean;
  config: StoredApiProviderConfig;
  error?: string;
}> {
  const envDefaults = getEnvProviderConfig();
  if (isSupabaseConfigured()) {
    const res = await resetProviderConfigInSupabase();
    if (!res.ok) {
      return {
        ok: false,
        config: await resolveActiveProviderConfig(),
        error: res.error || 'تعذّر إعادة تعيين إعدادات مزود API في Supabase.',
      };
    }
  }

  const db = getDb();
  db.apiProvider = { ...envDefaults };
  if (!isSupabaseConfigured()) {
    saveDb();
  }

  providerTelemetry.requestsTotal = 0;
  providerTelemetry.errorsTotal = 0;
  providerTelemetry.lastLatencyMs = null;
  providerTelemetry.avgLatencyMs = 0;
  providerTelemetry.latencyAccumulatorMs = 0;
  clearProviderCache();

  return { ok: true, config: await resolveActiveProviderConfig() };
}

export async function lookupFreeFireAccount(
  uid: string,
  region: ServerRegion
): Promise<
  | {
      ok: true;
      profile: FreeFireAccountProfile;
      httpStatus?: number;
      contentType?: string;
      latencyMs?: number;
    }
  | {
      ok: false;
      status: number;
      error: string;
      httpStatus?: number;
      contentType?: string;
      diagnosticDetail?: string;
      latencyMs?: number;
    }
> {
  const cfg = await resolveActiveProviderConfig();
  if (!isConfigValidAndEnabled(cfg)) {
    return {
      ok: false,
      status: 503,
      httpStatus: 503,
      contentType: 'none',
      error:
        'خدمة فحص Free Fire غير مفعّلة حاليًا على الخادم · Free Fire UID API provider is currently unavailable or not configured · Le service de vérification UID Free Fire est actuellement indisponible.',
    };
  }
  const startedAt = Date.now();
  const res = await lookupFreeFireAccountWithConfig(uid, region, cfg);
  const latencyMs = Math.max(1, Date.now() - startedAt);
  const countedOk = res.ok || res.status === 404;
  recordProviderTelemetry(countedOk, latencyMs);

  const db = getDb();
  if (db.apiProvider) {
    db.apiProvider.lastStatus = countedOk
      ? 'ok'
      : res.status >= 500
      ? 'error'
      : 'degraded';
    db.apiProvider.lastError = countedOk ? null : res.error;
    db.apiProvider.lastHttpStatus = res.httpStatus ?? (res.ok ? 200 : res.status);
    db.apiProvider.lastContentType = res.contentType ?? null;
    db.apiProvider.lastDiagnosticDetail = res.ok ? null : res.diagnosticDetail ?? res.error;
  }
  return res;
}

export async function fetchActiveProviderImage(params: {
  kind?: 'avatar' | 'banner';
  uid?: string;
  itemID?: string;
}) {
  const cfg = await resolveActiveProviderConfig();
  if (!isConfigValidAndEnabled(cfg)) {
    return {
      ok: false as const,
      status: 503,
      error:
        'خدمة صور Free Fire غير مفعّلة حاليًا · Free Fire image provider is not configured · Service image Free Fire non configuré.',
    };
  }
  return fetchGexImage(cfg, params);
}

export interface ProviderDraftOverrides {
  baseUrl?: string;
  endpoint?: string;
  apiKey?: string;
  enabled?: boolean;
  timeoutMs?: number;
}

function buildEffectiveConfigWithDraft(
  cfg: StoredApiProviderConfig,
  draft?: ProviderDraftOverrides
): { effectiveCfg: StoredApiProviderConfig; hasDraftOverrides: boolean; validationError?: string } {
  const cleanKey = draft?.apiKey?.trim();
  const cleanBase = draft?.baseUrl?.trim();
  const cleanEndpoint = draft?.endpoint !== undefined ? draft.endpoint.trim() : undefined;

  const hasDraftOverrides = Boolean(
    cleanKey ||
      (cleanBase !== undefined && cleanBase !== cfg.baseUrl) ||
      (cleanEndpoint !== undefined && cleanEndpoint !== (cfg.endpoint || '')) ||
      (draft?.enabled !== undefined && draft.enabled !== cfg.enabled)
  );

  if (cleanBase !== undefined && cleanBase !== '') {
    const baseCheck = validateProviderBaseUrl(cleanBase, { allowTemplate: true });
    if (!baseCheck.valid) {
      return {
        effectiveCfg: cfg,
        hasDraftOverrides,
        validationError: baseCheck.error,
      };
    }
  }
  if (cleanEndpoint !== undefined && cleanEndpoint !== '') {
    const epCheck = validateProviderEndpoint(cleanEndpoint);
    if (!epCheck.valid) {
      return {
        effectiveCfg: cfg,
        hasDraftOverrides,
        validationError: epCheck.error,
      };
    }
  }

  const nextBase = cleanBase !== undefined ? cleanBase.replace(/\/+$/, '') : cfg.baseUrl;
  const nextEpRaw = cleanEndpoint !== undefined ? cleanEndpoint : cfg.endpoint;
  const inferred = inferProviderTypeAndEndpoint(nextBase, nextEpRaw);

  const effectiveCfg: StoredApiProviderConfig = {
    ...cfg,
    baseUrl: nextBase,
    endpoint: inferred.endpoint,
    providerType: inferred.providerType,
    enabled: draft?.enabled !== undefined ? draft.enabled : nextBase ? true : cfg.enabled,
    timeoutMs:
      typeof draft?.timeoutMs === 'number' && draft.timeoutMs >= 1500
        ? Math.min(30_000, draft.timeoutMs)
        : cfg.timeoutMs,
    apiKey: cleanKey || cfg.apiKey,
    useEnvApiKeyFallback: cleanKey ? false : cfg.useEnvApiKeyFallback,
    hasApiKey: Boolean(cleanKey || cfg.hasApiKey),
  };

  return { effectiveCfg, hasDraftOverrides };
}

export async function testActiveProviderConnection(
  draft?: string | ProviderDraftOverrides
) {
  const cfg = await resolveActiveProviderConfig();
  const normalizedDraft: ProviderDraftOverrides | undefined =
    typeof draft === 'string' ? { apiKey: draft } : draft;

  const { effectiveCfg, hasDraftOverrides, validationError } =
    buildEffectiveConfigWithDraft(cfg, normalizedDraft);

  if (validationError) {
    return {
      ok: false,
      status: 'error' as const,
      statusLabel: 'Bad Request (400)' as const,
      httpStatus: 400,
      contentType: 'none',
      endpointTested: effectiveCfg.baseUrl || '',
      message: validationError,
      diagnosticDetail: validationError,
      capabilities: [] as string[],
      latencyMs: 0,
      testedAt: new Date().toISOString(),
      config: cfg,
    };
  }

  if (!isConfigValidAndEnabled(effectiveCfg)) {
    return {
      ok: false,
      status: 'error' as const,
      statusLabel: 'Provider Unavailable' as const,
      httpStatus: 503,
      contentType: 'none',
      endpointTested: effectiveCfg.baseUrl || '',
      message:
        'خدمة الفحص غير مفعّلة حاليًا. اضبط Provider Base URL و API Endpoint أو فعّل المزود.',
      diagnosticDetail: 'Provider baseUrl is missing or provider is disabled.',
      capabilities: [] as string[],
      latencyMs: 0,
      testedAt: new Date().toISOString(),
      config: cfg,
    };
  }

  const result = await testProviderConnection(effectiveCfg);
  const testedAt = new Date().toISOString();
  recordProviderTelemetry(result.ok, result.latencyMs);

  // Only persist telemetry onto stored provider when testing the stored active configuration (not unsaved drafts)
  if (!hasDraftOverrides) {
    const next: StoredApiProviderConfig = {
      ...cfg,
      lastStatus: result.status,
      lastError: result.ok ? null : result.message,
      lastTestedAt: testedAt,
      lastHttpStatus: result.httpStatus,
      lastContentType: result.contentType,
      lastDiagnosticDetail: result.diagnosticDetail,
      capabilities: result.capabilities,
      requestsTotal: providerTelemetry.requestsTotal,
      errorsTotal: providerTelemetry.errorsTotal,
      lastLatencyMs: providerTelemetry.lastLatencyMs,
      avgLatencyMs: providerTelemetry.avgLatencyMs,
    };

    const db = getDb();
    db.apiProvider = { ...next };
    if (isSupabaseConfigured()) {
      await saveProviderConfigToSupabase(next).catch(() => {});
    } else {
      saveDb();
    }

    return {
      ...result,
      testedAt,
      config: next,
    };
  }

  return {
    ...result,
    testedAt,
    config: cfg,
  };
}

export async function adminTestAccountLookup(params: {
  uid: string;
  region: ServerRegion;
  draft?: ProviderDraftOverrides;
}) {
  const cfg = await resolveActiveProviderConfig();
  const { effectiveCfg, validationError } = buildEffectiveConfigWithDraft(
    cfg,
    params.draft
  );

  if (validationError) {
    return {
      ok: false as const,
      status: 400,
      httpStatus: 400,
      contentType: 'none',
      error: validationError,
      diagnosticDetail: validationError,
      latencyMs: 0,
    };
  }

  if (!isConfigValidAndEnabled(effectiveCfg)) {
    return {
      ok: false as const,
      status: 503,
      httpStatus: 503,
      contentType: 'none',
      error: 'مزود Free Fire API غير مفعّل أو الرابط غير مضبوط.',
      diagnosticDetail: 'Provider baseUrl missing or disabled.',
      latencyMs: 0,
    };
  }

  return lookupFreeFireAccountWithConfig(params.uid, params.region, {
    ...effectiveCfg,
    cacheTtlSeconds: params.draft ? 0 : effectiveCfg.cacheTtlSeconds,
  });
}
