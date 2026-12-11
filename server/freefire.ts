import type {
  CheckerRegion,
  FreeFireAccountProfile,
} from '../src/types/krypton.ts';
import {
  clearProviderCache,
  fetchNftokenImage,
  lookupNftokenAccount,
  NFTOKEN_BASE_URL,
  NFTOKEN_CONFIRMED_REGIONS,
  NFTOKEN_PLAYER_ENDPOINT,
  NFTOKEN_PROVIDER_NAME,
  testNftokenConnection,
  validateProviderBaseUrl,
  validateProviderEndpoint,
} from './providers/nftoken-provider.ts';
import {
  getDb,
  getEnvProviderConfig,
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
  initialized: false,
  requestsTotal: 0,
  errorsTotal: 0,
  successCount: 0,
  failedCount: 0,
  lastLatencyMs: null as number | null,
  avgLatencyMs: 0,
  latencyAccumulatorMs: 0,
  lastSuccessAt: null as string | null,
};

function hydrateTelemetryFromStored(base: StoredApiProviderConfig): void {
  if (providerTelemetry.initialized) return;
  providerTelemetry.initialized = true;
  providerTelemetry.requestsTotal = Number(base.requestsTotal ?? 0);
  providerTelemetry.errorsTotal = Number(base.errorsTotal ?? 0);
  providerTelemetry.successCount = Number(base.successCount ?? 0);
  providerTelemetry.failedCount = Number(base.failedCount ?? 0);
  providerTelemetry.lastLatencyMs = base.lastLatencyMs ?? null;
  providerTelemetry.avgLatencyMs = Number(base.avgLatencyMs ?? 0);
  providerTelemetry.latencyAccumulatorMs =
    providerTelemetry.avgLatencyMs * providerTelemetry.requestsTotal;
  providerTelemetry.lastSuccessAt = base.lastSuccessAt ?? null;
}

function recordLookupTelemetry(ok: boolean, latencyMs: number) {
  providerTelemetry.requestsTotal += 1;
  providerTelemetry.lastLatencyMs = latencyMs;
  providerTelemetry.latencyAccumulatorMs += latencyMs;
  providerTelemetry.avgLatencyMs = Math.round(
    providerTelemetry.latencyAccumulatorMs / providerTelemetry.requestsTotal
  );
  if (ok) {
    providerTelemetry.successCount += 1;
  } else {
    providerTelemetry.failedCount += 1;
    providerTelemetry.errorsTotal += 1;
  }
}

function isConfigValidAndEnabled(cfg: StoredApiProviderConfig): boolean {
  if (!cfg.enabled || !cfg.baseUrl) return false;
  const check = validateProviderBaseUrl(cfg.baseUrl);
  return check.valid;
}

export async function resolveActiveProviderConfig(): Promise<StoredApiProviderConfig> {
  const base = isSupabaseConfigured()
    ? await getProviderConfigFromSupabase()
    : getDb().apiProvider || getEnvProviderConfig();
  hydrateTelemetryFromStored(base);
  return {
    ...base,
    providerType: 'nftoken',
    name: NFTOKEN_PROVIDER_NAME,
    baseUrl: NFTOKEN_BASE_URL,
    endpoint: NFTOKEN_PLAYER_ENDPOINT,
    hasApiKey: false,
    apiKey: null,
    encryptedApiKey: null,
    apiKeyLast4: null,
    apiKeySource: 'none',
    apiKeyDisabled: true,
    supportedRegions: [...NFTOKEN_CONFIRMED_REGIONS],
    requestsTotal: providerTelemetry.requestsTotal,
    errorsTotal: providerTelemetry.errorsTotal,
    successCount: providerTelemetry.successCount,
    failedCount: providerTelemetry.failedCount,
    lastLatencyMs: providerTelemetry.lastLatencyMs,
    avgLatencyMs: providerTelemetry.avgLatencyMs,
    lastSuccessAt: providerTelemetry.lastSuccessAt ?? base.lastSuccessAt ?? null,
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
  supportedRegions?: CheckerRegion[];
}): Promise<
  { ok: true; config: StoredApiProviderConfig } | { ok: false; error: string }
> {
  if (patch.baseUrl !== undefined && patch.baseUrl.trim()) {
    const check = validateProviderBaseUrl(patch.baseUrl);
    if (!check.valid) {
      return { ok: false, error: check.error };
    }
  }

  const current = await resolveActiveProviderConfig();
  const next: StoredApiProviderConfig = {
    ...current,
    providerType: 'nftoken',
    name: NFTOKEN_PROVIDER_NAME,
    baseUrl: NFTOKEN_BASE_URL,
    endpoint: NFTOKEN_PLAYER_ENDPOINT,
    apiKey: null,
    encryptedApiKey: null,
    apiKeyLast4: null,
    apiKeyUpdatedAt: null,
    useEnvApiKeyFallback: false,
    apiKeyDisabled: true,
    apiKeySource: 'none',
    hasApiKey: false,
    supportedRegions: [...NFTOKEN_CONFIRMED_REGIONS],
  };

  if (patch.enabled !== undefined) next.enabled = patch.enabled;
  if (patch.timeoutMs !== undefined) {
    next.timeoutMs = Math.min(30_000, Math.max(1500, patch.timeoutMs));
  }
  if (patch.cacheTtlSeconds !== undefined) {
    next.cacheTtlSeconds = Math.min(3600, Math.max(0, patch.cacheTtlSeconds));
  }
  if (patch.rateLimitPerMinute !== undefined) {
    next.rateLimitPerMinute = Math.min(300, Math.max(1, patch.rateLimitPerMinute));
  }

  const db = getDb();
  db.apiProvider = { ...next };

  if (isSupabaseConfigured()) {
    const saved = await saveProviderConfigToSupabase(next);
    if (!saved.ok) {
      return {
        ok: false,
        error: saved.error || 'تعذّر حفظ إعدادات مزود NFTOKEN API في قاعدة البيانات.',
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
        error: res.error || 'تعذّر إعادة تعيين إعدادات NFTOKEN API في Supabase.',
      };
    }
  }

  const db = getDb();
  db.apiProvider = { ...envDefaults };
  if (!isSupabaseConfigured()) {
    saveDb();
  }

  providerTelemetry.initialized = true;
  providerTelemetry.requestsTotal = 0;
  providerTelemetry.errorsTotal = 0;
  providerTelemetry.successCount = 0;
  providerTelemetry.failedCount = 0;
  providerTelemetry.lastLatencyMs = null;
  providerTelemetry.avgLatencyMs = 0;
  providerTelemetry.latencyAccumulatorMs = 0;
  providerTelemetry.lastSuccessAt = null;
  clearProviderCache();

  return { ok: true, config: await resolveActiveProviderConfig() };
}

export async function lookupFreeFireAccount(
  uid: string,
  region: CheckerRegion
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
      latencyMs: 0,
      error: 'خدمة فحص حسابات Free Fire (NFTOKEN API) موقوفة حالياً من الإدارة.',
      diagnosticDetail: 'NFTOKEN provider is disabled in admin settings.',
    };
  }

  const startedAt = Date.now();
  const res = await lookupNftokenAccount(uid, region, cfg);
  const latencyMs = res.latencyMs ?? Math.max(1, Date.now() - startedAt);
  recordLookupTelemetry(res.ok, latencyMs);

  const isUpstreamOutage =
    !res.ok &&
    (res.upstreamOutage ??
      (res.status >= 500 ||
        res.status === 429 ||
        (res.contentType || '').includes('html')));

  const db = getDb();
  const next: StoredApiProviderConfig = {
    ...(db.apiProvider || cfg),
    providerType: 'nftoken',
    name: NFTOKEN_PROVIDER_NAME,
    baseUrl: NFTOKEN_BASE_URL,
    endpoint: NFTOKEN_PLAYER_ENDPOINT,
    // Keep 'untested' until live connection test succeeds, or drop to 'error' on upstream outage
    lastStatus: isUpstreamOutage ? 'error' : cfg.lastStatus,
    lastError: res.ok ? null : res.error,
    lastHttpStatus: res.httpStatus ?? (res.ok ? 200 : res.status),
    lastContentType: res.contentType ?? null,
    lastDiagnosticDetail: res.ok ? null : res.diagnosticDetail ?? res.error,
    requestsTotal: providerTelemetry.requestsTotal,
    errorsTotal: providerTelemetry.errorsTotal,
    successCount: providerTelemetry.successCount,
    failedCount: providerTelemetry.failedCount,
    lastLatencyMs: providerTelemetry.lastLatencyMs,
    avgLatencyMs: providerTelemetry.avgLatencyMs,
    lastSuccessAt: providerTelemetry.lastSuccessAt ?? cfg.lastSuccessAt ?? null,
  };
  db.apiProvider = next;

  if (isSupabaseConfigured()) {
    void saveProviderConfigToSupabase(next).catch(() => {});
  } else {
    saveDb();
  }

  return res;
}

export async function fetchActiveProviderImage(params: {
  kind?: 'avatar' | 'banner';
  uid?: string;
  region?: string;
}) {
  const cfg = await resolveActiveProviderConfig();
  if (!isConfigValidAndEnabled(cfg)) {
    return {
      ok: false as const,
      status: 503,
      error: 'خدمة صور Free Fire (NFTOKEN API) متوقفة حالياً.',
    };
  }
  if (!params.kind || !params.uid) {
    return {
      ok: false as const,
      status: 400,
      error: 'Missing kind or uid parameter.',
    };
  }
  return fetchNftokenImage(
    { kind: params.kind, uid: params.uid, region: params.region },
    cfg.timeoutMs
  );
}

export interface ProviderDraftOverrides {
  baseUrl?: string;
  endpoint?: string;
  apiKey?: string;
  enabled?: boolean;
  timeoutMs?: number;
}

export async function testActiveProviderConnection(
  draft?: string | ProviderDraftOverrides
) {
  const cfg = await resolveActiveProviderConfig();
  const normalizedDraft: ProviderDraftOverrides | undefined =
    typeof draft === 'string' ? undefined : draft;

  if (normalizedDraft?.baseUrl !== undefined && normalizedDraft.baseUrl.trim()) {
    const check = validateProviderBaseUrl(normalizedDraft.baseUrl);
    if (!check.valid) {
      return {
        ok: false,
        status: 'error' as const,
        statusLabel: 'Blocked Provider URL (400)',
        httpStatus: 400,
        contentType: 'none',
        endpointTested: normalizedDraft.baseUrl,
        message: check.error,
        diagnosticDetail: check.error,
        capabilities: [] as string[],
        latencyMs: 0,
        testedAt: new Date().toISOString(),
        config: cfg,
      };
    }
  }

  const effectiveCfg: StoredApiProviderConfig = {
    ...cfg,
    enabled:
      normalizedDraft?.enabled !== undefined ? normalizedDraft.enabled : cfg.enabled,
    timeoutMs:
      typeof normalizedDraft?.timeoutMs === 'number' &&
      normalizedDraft.timeoutMs >= 1500
        ? Math.min(30_000, normalizedDraft.timeoutMs)
        : cfg.timeoutMs,
  };

  if (!isConfigValidAndEnabled(effectiveCfg)) {
    return {
      ok: false,
      status: 'error' as const,
      statusLabel: 'Provider Disabled',
      httpStatus: 503,
      contentType: 'none',
      endpointTested: NFTOKEN_BASE_URL,
      message: 'مزود NFTOKEN API معطّل حالياً. فعّل المزود أولاً لإجراء الاختبار.',
      diagnosticDetail: 'NFTOKEN API provider is disabled.',
      capabilities: [] as string[],
      latencyMs: 0,
      testedAt: new Date().toISOString(),
      config: cfg,
    };
  }

  const result = await testNftokenConnection(effectiveCfg);
  const testedAt = result.testedAt || new Date().toISOString();

  providerTelemetry.lastLatencyMs = result.latencyMs;
  if (result.ok) {
    providerTelemetry.lastSuccessAt = testedAt;
  } else {
    providerTelemetry.errorsTotal += 1;
  }

  const next: StoredApiProviderConfig = {
    ...cfg,
    lastStatus: result.ok ? 'ok' : 'error',
    lastError: result.ok ? null : result.message,
    lastTestedAt: testedAt,
    lastSuccessAt: result.ok
      ? testedAt
      : providerTelemetry.lastSuccessAt ?? cfg.lastSuccessAt ?? null,
    lastHttpStatus: result.httpStatus,
    lastContentType: result.contentType,
    lastDiagnosticDetail: result.diagnosticDetail ?? null,
    capabilities:
      result.capabilities && result.capabilities.length > 0
        ? result.capabilities
        : cfg.capabilities,
    requestsTotal: providerTelemetry.requestsTotal,
    errorsTotal: providerTelemetry.errorsTotal,
    successCount: providerTelemetry.successCount,
    failedCount: providerTelemetry.failedCount,
    lastLatencyMs: result.latencyMs,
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

export async function adminTestAccountLookup(params: {
  uid: string;
  region: CheckerRegion;
  draft?: ProviderDraftOverrides;
}) {
  const cfg = await resolveActiveProviderConfig();

  if (params.draft?.baseUrl !== undefined && params.draft.baseUrl.trim()) {
    const check = validateProviderBaseUrl(params.draft.baseUrl);
    if (!check.valid) {
      return {
        ok: false as const,
        status: 400,
        httpStatus: 400,
        contentType: 'none',
        error: check.error,
        diagnosticDetail: check.error,
        latencyMs: 0,
      };
    }
  }

  const effectiveCfg: StoredApiProviderConfig = {
    ...cfg,
    enabled:
      params.draft?.enabled !== undefined ? params.draft.enabled : cfg.enabled,
    timeoutMs:
      typeof params.draft?.timeoutMs === 'number' && params.draft.timeoutMs >= 1500
        ? Math.min(30_000, params.draft.timeoutMs)
        : cfg.timeoutMs,
  };

  if (!isConfigValidAndEnabled(effectiveCfg)) {
    return {
      ok: false as const,
      status: 503,
      httpStatus: 503,
      contentType: 'none',
      error: 'مزود NFTOKEN API غير مفعّل حالياً.',
      diagnosticDetail: 'NFTOKEN provider disabled.',
      latencyMs: 0,
    };
  }

  return lookupNftokenAccount(params.uid, params.region, effectiveCfg, {
    bypassCache: Boolean(params.draft),
  });
}
