import type {
  FreeFireAccountProfile,
  ServerRegion,
} from '../src/types/krypton.ts';
import {
  clearProviderCache,
  fetchGexImage,
  lookupFreeFireAccountWithConfig,
  testProviderConnection,
  validateProviderBaseUrl,
} from './providers/gex-provider.ts';
import {
  getDb,
  getEnvProviderConfig,
  saveDb,
  type StoredApiProviderConfig,
} from './store.ts';
import {
  getProviderConfigFromSupabase,
  isSupabaseConfigured,
  saveProviderConfigToSupabase,
} from './supabase.ts';

export { clearProviderCache, validateProviderBaseUrl };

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
  const check = validateProviderBaseUrl(cfg.baseUrl, {
    allowTemplate: cfg.providerType === 'custom',
  });
  return check.valid;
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

  if (patch.name !== undefined) next.name = patch.name.trim();
  if (patch.baseUrl !== undefined) {
    const rawUrl = patch.baseUrl.trim();
    if (rawUrl) {
      const check = validateProviderBaseUrl(rawUrl, {
        allowTemplate: next.providerType === 'custom',
      });
      if (!check.valid) {
        return { ok: false, error: check.error };
      }
      next.baseUrl = check.normalizedUrl;
    } else {
      next.baseUrl = '';
      next.enabled = false;
    }
  }
  if (patch.clearApiKey) {
    next.apiKey = null;
    next.hasApiKey = false;
  } else if (patch.apiKey !== undefined && patch.apiKey.trim().length > 0) {
    next.apiKey = patch.apiKey.trim();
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

  next.hasApiKey = Boolean(next.apiKey);

  // Also keep in-memory store synced for fast checks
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

export async function lookupFreeFireAccount(
  uid: string,
  region: ServerRegion
): Promise<
  | { ok: true; profile: FreeFireAccountProfile }
  | { ok: false; status: number; error: string }
> {
  const cfg = await resolveActiveProviderConfig();
  if (!isConfigValidAndEnabled(cfg)) {
    return {
      ok: false,
      status: 503,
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

export async function testActiveProviderConnection() {
  const cfg = await resolveActiveProviderConfig();
  if (!isConfigValidAndEnabled(cfg)) {
    return {
      ok: false,
      status: 'error' as const,
      message:
        'خدمة الفحص غير مفعّلة حاليًا. اضبط رابط مزود Free Fire API أو متغير البيئة FREE_FIRE_API_URL.',
      capabilities: [] as string[],
      latencyMs: 0,
      config: cfg,
    };
  }
  const result = await testProviderConnection(cfg);
  recordProviderTelemetry(result.ok, result.latencyMs);

  const next: StoredApiProviderConfig = {
    ...cfg,
    lastStatus: result.status,
    lastError: result.ok ? null : result.message,
    lastTestedAt: new Date().toISOString(),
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
    config: next,
  };
}
