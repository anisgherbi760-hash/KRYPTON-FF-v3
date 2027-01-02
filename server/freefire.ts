import crypto from 'crypto';
import type {
  AggregatedLookupMeta,
  ApiAuthType,
  ApiHttpMethod,
  ApiManagerOverview,
  ApiProviderChangeLogEntry,
  ApiProviderPublicConfig,
  ApiProviderStatus,
  ApiRegionCode,
  ApiRequestParamsConfig,
  ApiResponseMapping,
  CheckerRegion,
  FreeFireAccountProfile,
  LookupErrorCode,
  LookupProviderDiagnostics,
  MobileVersoSupplementaryConfig,
  NexffSupplementaryConfig,
  ProviderAlertEntry,
  ProviderAttemptDiagnostic,
  ProviderDiagnosticsResult,
  ProviderDiscoveryRequest,
  ProviderDiscoveryResult,
  ProviderFailureLogEntry,
  ProviderHealthStatus,
  ProviderMonitoringConfig,
  ProviderStatusType,
} from '../src/types/krypton.ts';
import {
  aggregateFreeFireProviders,
  validateProviderData,
} from './provider-aggregation.service.ts';
import {
  encryptSecret,
  extractApiKeyLast4,
  getProviderEncryptionStatus,
} from './crypto.ts';
import {
  canAttemptProviderCircuit,
  classifyProviderHealthStatus,
  clearInFlightLookups,
  consumeProviderRateLimit,
  getProviderCircuitSnapshot,
  isFailoverEligibleFailure,
  isLookupInFlight,
  isNonRetryableProviderFailure,
  maskUidForLog,
  onProviderCircuitTransition,
  recordProviderCircuitOutcome,
  resetProviderCircuit,
  resetProviderRateLimits,
  runDeduplicatedLookup,
  sanitizeProviderErrorText,
  type CircuitTransitionEvent,
  type FreeFireProviderAdapter,
} from './providers/adapter.ts';
import {
  clearIntelligentEngineCache,
  computeProviderSuccessRate,
  getCachedLookupResult,
  getLookupEngineMetrics,
  mapProviderSemanticStatus,
  ProviderQueueOverloadedError,
  recordEngineCacheHit,
  recordEngineCacheMiss,
  recordEngineDedupHit,
  recordEngineFailover,
  recordEngineTimeout,
  selectEligibleParallelProviders,
  selectOrderedProviders,
  setCachedLookupResult,
  setEngineCacheTtlSeconds,
  withProviderSlot,
} from './providers/intelligent-engine.ts';
import {
  computeJsonSchemaFingerprint,
  computeProviderQualityScore,
  discoverProviderEndpoint,
  redactJsonForPreview,
} from './providers/discovery.ts';
import {
  AURAFFX_FF_PROVIDER_ID,
  MOBILEVERSO_FF_PROVIDER_ID,
  SUPPLEMENTARY_FF_PROVIDER_ID,
  ALLOWED_FF_PROVIDER_IDS,
  INFOFF_PROVIDER_ID,
} from './providers/external-presets.ts';
import {
  assertSafeCustomProviderUrl,
  clearGenericProviderCache,
  lookupGenericProviderAccount,
  testGenericProviderConnection,
  validateCustomProviderBaseUrl,
  validateCustomProviderEndpoint,
} from './providers/generic-provider.ts';
import {
  buildCandidateCdnUrlsForItemId,
  clearImageValidationCache,
  isSafeDisplayImageUrl,
  type ImageProbeFn,
} from './providers/image-validator.ts';
import {
  clearMobileVersoCache,
  computeExactAccountAge,
  getDefaultMobileVersoConfig,
  mergeMobileVersoIntoProfile,
  MOBILEVERSO_DEFAULT_PLAYER_PATH,
  MOBILEVERSO_SUPPLEMENTARY_ID,
  MobileVersoProvider,
  parseExactTimestamp,
  testMobileVersoConnection,
} from './providers/mobileverso-provider.ts';
import {
  resolveNexffRegion,
  clearNexffCache,
  enrichPrimaryProfileImages,
  fetchNexffSupplementaryData,
  getDefaultNexffConfig,
  getNexffCooldownUntilIso,
  mergeNexffIntoProfile,
  NEXFF_DEFAULT_BANNER_ENDPOINT,
  NEXFF_DEFAULT_ENDPOINT,
  NEXFF_DEFAULT_HEALTH_ENDPOINT,
  NEXFF_SUPPLEMENTARY_ID,
  testNexffConnection,
  type NexffDiagnosticsResult,
} from './providers/nexff-provider.ts';
import {
  clearInfoFfCache,
  lookupInfoFfAccount,
  testInfoFfConnection,
} from './providers/infoff-provider.ts';
import {
  clearProviderCache as clearNftokenCache,
  fetchNftokenImage,
  lookupNftokenAccount,
  NFTOKEN_BASE_URL,
  NFTOKEN_CONFIRMED_REGIONS,
  NFTOKEN_PLAYER_ENDPOINT,
  NFTOKEN_PROVIDER_NAME,
  testNftokenConnection,
  type FetchLike,
} from './providers/nftoken-provider.ts';
import {
  assertSafeExternalHttpsUrl,
  validateExternalHttpsUrlSyntax,
} from './security.ts';
import {
  ALL_PROVIDER_REGIONS,
  createDefaultProvidersRegistry,
  getDb,
  getEnvProviderConfig,
  NFTOKEN_PROVIDER_ID,
  normalizeStoredProviderConfig,
  normalizeStoredProvidersRegistry,
  sanitizeProviderForPersistence,
  sanitizeProviderHeadersForStore,
  sanitizeStringRecordForStore,
  saveDb,
  toPublicProviderConfig,
  type StoredApiProviderConfig,
  type StoredApiProvidersRegistry,
} from './store.ts';
import {
  getApiProvidersRegistryFromSupabase,
  isSupabaseConfigured,
  resetProviderConfigInSupabase,
  saveApiProvidersRegistryToSupabaseUnlocked,
  updateApiProvidersRegistryAtomicallyInSupabase,
  withAppSettingLock,
} from './supabase.ts';

import { clearSystemStatusCache } from './system-status.ts';

export function clearProviderCache(providerId?: string): void {
  clearGenericProviderCache(providerId);
  clearIntelligentEngineCache();
  if (!providerId || providerId === NFTOKEN_PROVIDER_ID) {
    clearNftokenCache();
  }
  if (!providerId || providerId === MOBILEVERSO_SUPPLEMENTARY_ID || providerId === MOBILEVERSO_FF_PROVIDER_ID) {
    clearMobileVersoCache();
  }
  if (!providerId || providerId === NEXFF_SUPPLEMENTARY_ID || providerId === SUPPLEMENTARY_FF_PROVIDER_ID) {
    clearNexffCache();
  }
  if (!providerId) {
    clearImageValidationCache();
    clearInFlightLookups();
  }
  resetProviderRateLimits(providerId);
  clearSystemStatusCache();
}

export function validateProviderBaseUrl(rawUrl: string) {
  return validateCustomProviderBaseUrl(rawUrl);
}

export function validateProviderEndpoint(rawEndpoint: string) {
  return validateCustomProviderEndpoint(rawEndpoint);
}

export interface ApiProviderMutationInput {
  name?: string;
  baseUrl?: string;
  endpoint?: string;
  apiKey?: string;
  apiKeyEnvVar?: string | null;
  clearApiKey?: boolean;
  httpMethod?: ApiHttpMethod;
  authType?: ApiAuthType;
  authParamName?: string;
  headers?: Record<string, string>;
  requestParams?: Partial<ApiRequestParamsConfig>;
  responseMapping?: Partial<ApiResponseMapping>;
  supportedRegions?: ApiRegionCode[];
  timeoutMs?: number;
  retryCount?: number;
  cacheTtlSeconds?: number;
  rateLimitPerMinute?: number;
  status?: ApiProviderStatus;
  enabled?: boolean;
  testUid?: string;
}

export interface ProviderDraftOverrides extends ApiProviderMutationInput {}

function isConfigValidAndEnabled(cfg: StoredApiProviderConfig): boolean {
  if (cfg.status === 'disabled' || !cfg.enabled || !cfg.baseUrl) return false;
  return validateCustomProviderBaseUrl(cfg.baseUrl).valid;
}

function isNftokenNativeProvider(cfg: StoredApiProviderConfig): boolean {
  return (
    cfg.providerType === 'nftoken' &&
    cfg.baseUrl.replace(/\/+$/, '') === NFTOKEN_BASE_URL &&
    (cfg.endpoint || NFTOKEN_PLAYER_ENDPOINT) === NFTOKEN_PLAYER_ENDPOINT &&
    (cfg.httpMethod || 'GET') === 'GET' &&
    (cfg.authType || 'none') === 'none'
  );
}



function appendChangeLog(
  registry: StoredApiProvidersRegistry,
  entry: Omit<ApiProviderChangeLogEntry, 'id' | 'createdAt'>
): void {
  const log: ApiProviderChangeLogEntry = {
    id: `plog-${crypto.randomUUID()}`,
    ...entry,
    details: sanitizeProviderErrorText(entry.details),
    createdAt: new Date().toISOString(),
  };
  registry.changeLogs = [log, ...(registry.changeLogs || [])].slice(0, 200);
}

const pendingCircuitTransitions: CircuitTransitionEvent[] = [];

onProviderCircuitTransition((ev) => {
  pendingCircuitTransitions.push(ev);
  if (pendingCircuitTransitions.length > 50) {
    pendingCircuitTransitions.shift();
  }
});

function flushPendingCircuitTransitions(registry: StoredApiProvidersRegistry): void {
  if (pendingCircuitTransitions.length === 0) return;
  const events = pendingCircuitTransitions.splice(0, pendingCircuitTransitions.length);
  for (const ev of events) {
    const prov = registry.providers.find((p) => p.id === ev.providerId);
    const providerName = prov?.name || ev.providerId;
    appendChangeLog(registry, {
      action: 'PROVIDER_CIRCUIT_TRANSITION',
      providerId: ev.providerId,
      providerName,
      actorEmail: 'circuit_breaker',
      details: `[Circuit Breaker: ${ev.statusCategory}] ${ev.fromState} -> ${ev.toState}${ev.reason ? ` (${ev.reason})` : ''}`,
      ok: ev.statusCategory === 'Healthy',
    });
    if (ev.statusCategory === 'Unavailable') {
      appendProviderAlert(registry, {
        providerId: ev.providerId,
        providerName,
        severity: 'critical',
        kind: 'outage',
        message: `تم فتح قاطع الدائرة للمزوّد "${providerName}" (${ev.statusCategory}): ${ev.reason || 'تجاوز حد الأعطال المتتالية'}.`,
      });
    } else if (ev.statusCategory === 'Healthy' && ev.fromState !== 'closed') {
      appendProviderAlert(registry, {
        providerId: ev.providerId,
        providerName,
        severity: 'info',
        kind: 'recovered',
        message: `تعافى قاطع الدائرة للمزوّد "${providerName}" وأصبح بحالة Healthy.`,
      });
    }
  }
}

export function appendFailureLog(
  registry: StoredApiProvidersRegistry,
  entry: Omit<ProviderFailureLogEntry, 'id' | 'timestamp'> & { timestamp?: string }
): ProviderFailureLogEntry {
  const ts = entry.timestamp || new Date().toISOString();
  const cleanMsg = sanitizeProviderErrorText(entry.errorMessage);
  const pathVal =
    entry.path ||
    (entry.source === 'test'
      ? '/api/admin/api-manager/providers/test'
      : '/api/freefire/check-account');
  const existingList = registry.failureLogs || [];

  // Coalesce identical unresolved failures occurring within 60 seconds into occurrenceCount
  const top = existingList[0];
  if (
    top &&
    !top.resolved &&
    top.providerId === entry.providerId &&
    top.httpStatus === entry.httpStatus &&
    top.errorCode === entry.errorCode &&
    top.errorMessage === cleanMsg
  ) {
    const diffMs = Math.abs(Date.parse(ts) - Date.parse(top.timestamp));
    if (Number.isFinite(diffMs) && diffMs < 60_000) {
      const nextCount = (top.occurrenceCount ?? top.failureCount ?? 1) + 1;
      top.occurrenceCount = nextCount;
      top.failureCount = Math.max(nextCount, Math.round(entry.failureCount || 1));
      top.timestamp = ts;
      top.latencyMs = Math.max(0, Math.round(entry.latencyMs || top.latencyMs || 0));
      if (entry.endpoint) top.endpoint = entry.endpoint;
      return top;
    }
  }

  const initialCount = Math.max(1, Math.round(entry.occurrenceCount || entry.failureCount || 1));
  const log: ProviderFailureLogEntry = {
    id: `flog-${crypto.randomUUID()}`,
    timestamp: ts,
    path: pathVal,
    endpoint: entry.endpoint,
    providerId: entry.providerId,
    providerName: entry.providerName,
    httpStatus: entry.httpStatus,
    errorCode: entry.errorCode,
    healthStatus: entry.healthStatus,
    errorMessage: cleanMsg,
    latencyMs: Math.max(0, Math.round(entry.latencyMs || 0)),
    failureCount: Math.max(1, Math.round(entry.failureCount || 1)),
    occurrenceCount: initialCount,
    usedFallback: Boolean(entry.usedFallback),
    fallbackProviderId: entry.fallbackProviderId ?? null,
    fallbackProviderName: entry.fallbackProviderName ?? null,
    region: entry.region,
    uidMasked: entry.uidMasked,
    source: entry.source,
    resolved: Boolean(entry.resolved),
    resolvedAt: entry.resolvedAt ?? null,
    resolvedBy: entry.resolvedBy ?? null,
  };
  registry.failureLogs = [log, ...existingList].slice(0, 250);
  return log;
}

function appendProviderAlert(
  registry: StoredApiProvidersRegistry,
  entry: Omit<ProviderAlertEntry, 'id' | 'acknowledged' | 'createdAt' | 'acknowledgedAt'>
): void {
  const existing = registry.alerts || [];
  const tenMinAgo = Date.now() - 10 * 60_000;
  // Deduplicate identical unacknowledged alerts within 10 minutes
  const duplicate = existing.find(
    (a) =>
      !a.acknowledged &&
      a.providerId === entry.providerId &&
      a.kind === entry.kind &&
      Date.parse(a.createdAt) >= tenMinAgo
  );
  if (duplicate) return;

  const alert: ProviderAlertEntry = {
    id: `palert-${crypto.randomUUID()}`,
    ...entry,
    message: sanitizeProviderErrorText(entry.message),
    acknowledged: false,
    createdAt: new Date().toISOString(),
    acknowledgedAt: null,
  };
  registry.alerts = [alert, ...existing].slice(0, 50);
}

let isMonitorTickRunning = false;
let monitorIntervalHandle: ReturnType<typeof setInterval> | null = null;
const lastProviderMonitorAtMap = new Map<string, number>();

function enrichPublicProviderRuntime(cfg: StoredApiProviderConfig): ApiProviderPublicConfig {
  const pub = toPublicProviderConfig(cfg);
  const circuit = getProviderCircuitSnapshot(cfg.id);
  const resolvedHealth: ProviderHealthStatus =
    cfg.status === 'disabled' || !cfg.enabled
      ? 'disabled'
      : pub.healthStatus ||
        (pub.lastStatus === 'ok'
          ? 'healthy'
          : pub.lastStatus === 'error'
          ? 'server_error'
          : 'untested');
  const quality = computeProviderQualityScore(pub, circuit.circuitState);
  const successRate = pub.successRate ?? computeProviderSuccessRate(cfg);
  const semanticStatus = mapProviderSemanticStatus(cfg, circuit.circuitState);
  return {
    ...pub,
    healthStatus: resolvedHealth,
    semanticStatus,
    successRate,
    circuitState: circuit.circuitState,
    circuitCooldownUntil: circuit.cooldownUntil,
    consecutiveFailures: circuit.consecutiveFailures,
    qualityScore: quality.score,
    qualityBreakdown: quality.breakdown,
  };
}

export async function loadRegistry(): Promise<StoredApiProvidersRegistry> {
  if (isSupabaseConfigured()) {
    const supReg = await getApiProvidersRegistryFromSupabase();
    const db = getDb();
    db.apiProvidersRegistry = supReg;
    db.apiProvider =
      supReg.providers.find((p) => p.id === supReg.activeProviderId) ||
      supReg.providers[0] ||
      getEnvProviderConfig();
    return supReg;
  }

  const db = getDb();
  const norm = normalizeStoredProvidersRegistry(
    db.apiProvidersRegistry,
    db.apiProvider
  );
  db.apiProvidersRegistry = norm;
  db.apiProvider =
    norm.providers.find((p) => p.id === norm.activeProviderId) ||
    norm.providers[0] ||
    getEnvProviderConfig();
  return norm;
}

export async function persistRegistry(
  registry: StoredApiProvidersRegistry
): Promise<{ ok: boolean; registry: StoredApiProvidersRegistry; error?: string }> {
  return withAppSettingLock('api_providers_registry', async () => {
    const norm = normalizeStoredProvidersRegistry(registry);
    flushPendingCircuitTransitions(norm);
    const sanitizedProviders = norm.providers.map(sanitizeProviderForPersistence);
    const cleanRegistry: StoredApiProvidersRegistry = {
      activeProviderId: norm.activeProviderId,
      fallbackProviderId: norm.fallbackProviderId,
      providers: sanitizedProviders,
      supplementaryMobileVerso: norm.supplementaryMobileVerso,
      supplementaryNexff: norm.supplementaryNexff,
      changeLogs: norm.changeLogs.slice(0, 200),
      failureLogs: (norm.failureLogs || []).slice(0, 250),
      monitoring: norm.monitoring,
      alerts: (norm.alerts || []).slice(0, 50),
      registryInitialized: true,
      profileApiSeeded: true,
    };

    const active =
      cleanRegistry.providers.find((p) => p.id === cleanRegistry.activeProviderId) ||
      cleanRegistry.providers[0] ||
      getEnvProviderConfig();

    if (isSupabaseConfigured()) {
      const saved = await saveApiProvidersRegistryToSupabaseUnlocked(cleanRegistry);
      if (!saved.ok) {
        return {
          ok: false,
          registry: cleanRegistry,
          error: saved.error || 'تعذّر حفظ إعدادات مزودي API في قاعدة البيانات.',
        };
      }
      const db = getDb();
      db.apiProvidersRegistry = cleanRegistry;
      db.apiProvider = active;
    } else {
      const db = getDb();
      db.apiProvidersRegistry = cleanRegistry;
      db.apiProvider = active;
      saveDb();
    }

    clearSystemStatusCache();
    return { ok: true, registry: cleanRegistry };
  });
}

export async function setEngineCacheTtlSecondsSetting(
  seconds: number,
  actorEmail = 'super_admin'
): Promise<{ ok: true; cacheTtlSeconds: number; overview: ApiManagerOverview } | { ok: false; error: string }> {
  const ttl = Math.min(3600, Math.max(0, Math.round(seconds)));
  setEngineCacheTtlSeconds(ttl);
  const reg = await loadRegistry();
  appendChangeLog(reg, {
    action: 'PROVIDER_UPDATED',
    providerId: 'engine-cache',
    providerName: 'Intelligent Engine Cache',
    actorEmail,
    details: `Updated global lookup cache TTL to ${ttl}s.`,
    ok: true,
  });
  await persistRegistry(reg);
  return {
    ok: true,
    cacheTtlSeconds: ttl,
    overview: await getApiManagerOverview(),
  };
}

async function persistLookupTelemetryHooks(
  localFallbackReg: StoredApiProvidersRegistry,
  hooks: Array<(target: StoredApiProvidersRegistry) => void>
): Promise<void> {
  if (hooks.length === 0) return;
  if (isSupabaseConfigured()) {
    const res = await updateApiProvidersRegistryAtomicallyInSupabase((latest) => {
      const next: StoredApiProvidersRegistry = {
        ...latest,
        providers: latest.providers.map((p) => ({ ...p })),
        changeLogs: [...(latest.changeLogs || [])],
        failureLogs: [...(latest.failureLogs || [])],
      };
      for (const applyHook of hooks) {
        applyHook(next);
      }
      flushPendingCircuitTransitions(next);
      return next;
    });
    const db = getDb();
    db.apiProvidersRegistry = res.registry;
    db.apiProvider =
      res.registry.providers.find((p) => p.id === res.registry.activeProviderId) ||
      res.registry.providers[0] ||
      getEnvProviderConfig();
    clearSystemStatusCache();
    return;
  }

  for (const applyHook of hooks) {
    applyHook(localFallbackReg);
  }
  flushPendingCircuitTransitions(localFallbackReg);
  await persistRegistry(localFallbackReg).catch(() => {});
}

export async function getApiProvidersRegistry(): Promise<StoredApiProvidersRegistry> {
  return loadRegistry();
}

export async function getApiManagerOverview(): Promise<ApiManagerOverview> {
  const reg = await loadRegistry();
  const enc = getProviderEncryptionStatus();
  const cooldownUntil = getNexffCooldownUntilIso();
  const orderedProviders = [...reg.providers].sort(
    (a, b) => (a.priority ?? 999) - (b.priority ?? 999)
  );
  return {
    aggregationMode: 'parallel_aggregate',
    activeProviderId: null,
    fallbackProviderId: null,
    providers: orderedProviders.map((p) => enrichPublicProviderRuntime(p)),
    supplementaryMobileVerso: getDefaultMobileVersoConfig(reg.supplementaryMobileVerso),
    supplementaryNexff: {
      ...getDefaultNexffConfig(reg.supplementaryNexff),
      cooldownUntil,
    },
    changeLogs: (reg.changeLogs || []).slice(0, 100),
    failureLogs: (reg.failureLogs || []).slice(0, 200),
    monitoring: {
      enabled: Boolean(reg.monitoring?.enabled),
      intervalMinutes: reg.monitoring?.intervalMinutes ?? 15,
      testUid: reg.monitoring?.testUid || '1633864660',
      lastRunAt: reg.monitoring?.lastRunAt ?? null,
      nextRunAt: reg.monitoring?.nextRunAt ?? null,
      isRunning: isMonitorTickRunning,
    },
    alerts: (reg.alerts || []).slice(0, 50),
    encryptionConfigured: enc.encryptionConfigured,
    encryptionSource: enc.encryptionSource,
    engineMetrics: getLookupEngineMetrics(),
  };
}

export async function resolveActiveProviderConfig(): Promise<StoredApiProviderConfig> {
  const reg = await loadRegistry();
  const enabled = reg.providers.filter((p) => isConfigValidAndEnabled(p));
  return enabled[0] || reg.providers[0] || getEnvProviderConfig();
}

export function isFreeFireApiConfigured(): boolean {
  const db = getDb();
  const reg = normalizeStoredProvidersRegistry(
    db.apiProvidersRegistry,
    db.apiProvider
  );
  if (reg.providers.some((p) => isConfigValidAndEnabled(p))) {
    return true;
  }
  return isConfigValidAndEnabled(getEnvProviderConfig());
}

export async function isFreeFireApiConfiguredAsync(): Promise<boolean> {
  const reg = await loadRegistry();
  return reg.providers.some((p) => isConfigValidAndEnabled(p));
}

export async function getAvailableCheckerRegions(): Promise<ApiRegionCode[]> {
  const reg = await loadRegistry();
  const enabledProviders = reg.providers.filter((p) => isConfigValidAndEnabled(p));
  if (enabledProviders.length === 0) {
    return [...NFTOKEN_CONFIRMED_REGIONS];
  }
  const regionSet = new Set<ApiRegionCode>();
  for (const prov of enabledProviders) {
    for (const r of prov.supportedRegions || []) {
      regionSet.add(r);
    }
  }
  if (regionSet.size === 0) {
    return [...NFTOKEN_CONFIRMED_REGIONS];
  }
  return ALL_PROVIDER_REGIONS.filter((r) => regionSet.has(r));
}

function applyMutationToProvider(
  base: StoredApiProviderConfig,
  input: ApiProviderMutationInput,
  options: { isCreate?: boolean } = {}
): { next: StoredApiProviderConfig; connectionChanged: boolean } {
  const now = new Date().toISOString();
  let connectionChanged = Boolean(options.isCreate);

  const nextBaseUrl =
    input.baseUrl !== undefined && input.baseUrl.trim()
      ? input.baseUrl.trim().replace(/\/+$/, '')
      : base.baseUrl;
  if (nextBaseUrl !== base.baseUrl) connectionChanged = true;

  const epCheck =
    input.endpoint !== undefined
      ? validateCustomProviderEndpoint(input.endpoint)
      : { valid: true as const, normalizedEndpoint: base.endpoint || '/' };
  const nextEndpoint = epCheck.valid ? epCheck.normalizedEndpoint : base.endpoint || '/';
  if (nextEndpoint !== (base.endpoint || '/')) connectionChanged = true;

  const nextMethod: ApiHttpMethod =
    input.httpMethod !== undefined
      ? input.httpMethod === 'POST'
        ? 'POST'
        : 'GET'
      : base.httpMethod || 'GET';
  if (nextMethod !== base.httpMethod) connectionChanged = true;

  const nextAuthType: ApiAuthType =
    input.authType !== undefined ? input.authType : base.authType || 'none';
  if (nextAuthType !== base.authType) connectionChanged = true;

  const nextAuthParam =
    input.authParamName !== undefined
      ? input.authParamName.trim().slice(0, 64)
      : base.authParamName || '';
  if (nextAuthParam !== (base.authParamName || '')) connectionChanged = true;

  const nextHeaders =
    input.headers !== undefined
      ? sanitizeProviderHeadersForStore(input.headers)
      : base.headers || {};
  if (JSON.stringify(nextHeaders) !== JSON.stringify(base.headers || {})) {
    connectionChanged = true;
  }

  const nextReqParams: ApiRequestParamsConfig = {
    uidParam:
      input.requestParams?.uidParam !== undefined && input.requestParams.uidParam.trim()
        ? input.requestParams.uidParam.trim().slice(0, 48)
        : base.requestParams?.uidParam || 'uid',
    regionParam:
      input.requestParams?.regionParam !== undefined
        ? input.requestParams.regionParam.trim().slice(0, 48)
        : base.requestParams?.regionParam ?? 'region',
    extraParams:
      input.requestParams?.extraParams !== undefined
        ? sanitizeStringRecordForStore(input.requestParams.extraParams)
        : base.requestParams?.extraParams || {},
    ...(input.requestParams?.requestBody !== undefined
      ? input.requestParams.requestBody.trim()
        ? { requestBody: input.requestParams.requestBody.trim().slice(0, 4000) }
        : {}
      : base.requestParams?.requestBody
      ? { requestBody: base.requestParams.requestBody }
      : {}),
  };
  if (JSON.stringify(nextReqParams) !== JSON.stringify(base.requestParams)) {
    connectionChanged = true;
  }

  const nextMapping: ApiResponseMapping = {
    ...(base.responseMapping || {}),
    ...(input.responseMapping || {}),
    nicknamePath:
      input.responseMapping?.nicknamePath?.trim() ||
      base.responseMapping?.nicknamePath ||
      'basicInfo.nickname',
  };
  if (JSON.stringify(nextMapping) !== JSON.stringify(base.responseMapping)) {
    connectionChanged = true;
  }

  let encryptedApiKey = base.encryptedApiKey ?? null;
  let apiKeyLast4 = base.apiKeyLast4 ?? null;
  let apiKeyUpdatedAt = base.apiKeyUpdatedAt ?? null;
  let apiKeyEnvVar = base.apiKeyEnvVar ?? null;

  if (input.apiKeyEnvVar !== undefined) {
    const cleanEnvVar =
      typeof input.apiKeyEnvVar === 'string' ? input.apiKeyEnvVar.trim() : '';
    if (!cleanEnvVar) {
      apiKeyEnvVar = null;
      connectionChanged = true;
    } else if (/^[A-Z][A-Z0-9_]{1,63}$/.test(cleanEnvVar)) {
      apiKeyEnvVar = cleanEnvVar;
      connectionChanged = true;
    }
  }

  if (input.clearApiKey) {
    encryptedApiKey = null;
    apiKeyLast4 = null;
    apiKeyUpdatedAt = null;
    connectionChanged = true;
  } else if (typeof input.apiKey === 'string' && input.apiKey.trim()) {
    const cleanKey = input.apiKey.trim();
    encryptedApiKey = encryptSecret(cleanKey);
    apiKeyLast4 = extractApiKeyLast4(cleanKey);
    apiKeyUpdatedAt = now;
    connectionChanged = true;
  }

  const hasEnvKey = Boolean(apiKeyEnvVar && process.env[apiKeyEnvVar]?.trim());
  const hasKey = Boolean(encryptedApiKey || hasEnvKey);
  const nextStatus: ApiProviderStatus =
    input.status !== undefined
      ? input.status
      : input.enabled !== undefined
      ? input.enabled
        ? 'active'
        : 'disabled'
      : base.status || 'active';

  const nextRegions =
    Array.isArray(input.supportedRegions) && input.supportedRegions.length > 0
      ? input.supportedRegions.filter((r): r is ApiRegionCode =>
          ALL_PROVIDER_REGIONS.includes(r)
        )
      : base.supportedRegions;

  const isNativeNftoken =
    base.id === NFTOKEN_PROVIDER_ID &&
    nextBaseUrl === NFTOKEN_BASE_URL &&
    nextEndpoint === NFTOKEN_PLAYER_ENDPOINT &&
    nextAuthType === 'none' &&
    nextMethod === 'GET';

  const merged = normalizeStoredProviderConfig({
    ...base,
    providerType: isNativeNftoken
      ? 'nftoken'
      : base.providerType === 'mobileverso'
      ? 'mobileverso'
      : base.providerType === 'supplementary'
      ? 'supplementary'
      : 'custom_json',
    name: input.name !== undefined && input.name.trim() ? input.name.trim() : base.name,
    baseUrl: nextBaseUrl,
    endpoint: nextEndpoint,
    status: nextStatus,
    enabled: nextStatus === 'active',
    httpMethod: nextMethod,
    authType: nextAuthType,
    authParamName: nextAuthParam,
    headers: nextHeaders,
    requestParams: nextReqParams,
    responseMapping: nextMapping,
    testUid:
      input.testUid !== undefined && /^\d{6,12}$/.test(input.testUid.trim())
        ? input.testUid.trim()
        : base.testUid || '338277714',
    supportedRegions:
      nextRegions.length > 0 ? nextRegions : base.supportedRegions || ['AUTO'],
    timeoutMs:
      typeof input.timeoutMs === 'number'
        ? Math.min(8000, Math.max(1500, Math.round(input.timeoutMs)))
        : base.timeoutMs,
    retryCount:
      typeof input.retryCount === 'number'
        ? Math.min(3, Math.max(0, Math.round(input.retryCount)))
        : base.retryCount ?? 1,
    cacheTtlSeconds:
      typeof input.cacheTtlSeconds === 'number'
        ? Math.min(3600, Math.max(0, Math.round(input.cacheTtlSeconds)))
        : base.cacheTtlSeconds,
    rateLimitPerMinute:
      typeof input.rateLimitPerMinute === 'number'
        ? Math.min(300, Math.max(1, Math.round(input.rateLimitPerMinute)))
        : base.rateLimitPerMinute,
    apiKey: null,
    encryptedApiKey,
    apiKeyEnvVar,
    hasApiKey: hasKey,
    apiKeyLast4: encryptedApiKey ? apiKeyLast4 : null,
    apiKeyUpdatedAt,
    apiKeyDisabled: nextAuthType === 'none' && !hasKey && !apiKeyEnvVar,
    apiKeySource: encryptedApiKey ? 'encrypted_db' : hasEnvKey ? 'env' : 'none',
    lastStatus: connectionChanged ? 'untested' : base.lastStatus,
    lastError: connectionChanged ? null : base.lastError,
    lastHttpStatus: connectionChanged ? null : base.lastHttpStatus,
    lastDiagnosticDetail: connectionChanged ? null : base.lastDiagnosticDetail,
    updatedAt: now,
  });

  return { next: merged, connectionChanged };
}

export async function createApiProvider(
  input: ApiProviderMutationInput,
  actorEmail = 'super_admin',
  options: { skipDnsCheck?: boolean } = {}
): Promise<
  { ok: true; provider: ApiProviderPublicConfig; overview: ApiManagerOverview } | { ok: false; error: string }
> {
  const name = input.name?.trim() || '';
  if (!name || name.length < 2) {
    return { ok: false, error: 'اسم مزود API مطلوب (حرفان على الأقل).' };
  }

  const baseUrl = input.baseUrl?.trim() || '';
  const urlCheck = options.skipDnsCheck
    ? validateCustomProviderBaseUrl(baseUrl)
    : await assertSafeCustomProviderUrl(baseUrl);
  if (!urlCheck.valid) {
    return { ok: false, error: urlCheck.error };
  }

  const epCheck = validateCustomProviderEndpoint(input.endpoint || '/');
  if (!epCheck.valid) {
    return { ok: false, error: epCheck.error };
  }

  const cleanEnvVar =
    typeof input.apiKeyEnvVar === 'string' ? input.apiKeyEnvVar.trim() : '';
  if (cleanEnvVar && !/^[A-Z][A-Z0-9_]{1,63}$/.test(cleanEnvVar)) {
    return {
      ok: false,
      error: 'اسم متغير البيئة غير صالح. استخدم حروفاً إنجليزية كبيرة وأرقاماً و _ فقط (مثال: MY_PROVIDER_API_KEY).',
    };
  }
  if (input.authType && input.authType !== 'none' && !input.apiKey?.trim() && !cleanEnvVar) {
    return {
      ok: false,
      error: `نوع المصادقة (${input.authType}) يتطلب تحديد اسم متغير البيئة (process.env) أو مفتاح API.`,
    };
  }

  const reg = await loadRegistry();
  if (reg.providers.length >= 25) {
    return {
      ok: false,
      error: 'تم بلوغ الحد الأقصى لعدد المزودات (25 مزوداً). احذف مزوداً قديماً أولاً.',
    };
  }

  const normalizedBase =
    'normalizedBase' in urlCheck ? urlCheck.normalizedBase : urlCheck.normalizedUrl;
  const candidateBase = (normalizedBase ?? baseUrl).replace(/\/+$/, '').toLowerCase();
  const candidateEndpoint = `${candidateBase}${epCheck.normalizedEndpoint.toLowerCase()}`;
  const candidateMethod = input.httpMethod === 'POST' ? 'POST' : 'GET';
  const candidateName = name.toLowerCase();

  const duplicateProvider = reg.providers.find((p) => {
    const pName = (p.name || '').trim().toLowerCase();
    const pBase = (p.baseUrl || '').trim().replace(/\/+$/, '').toLowerCase();
    const pEp = validateCustomProviderEndpoint(p.endpoint || '/');
    const pEpNorm = pEp.valid ? pEp.normalizedEndpoint.toLowerCase() : (p.endpoint || '/').toLowerCase();
    const pEndpointKey = `${pBase}${pEpNorm}`;
    const pMethod = p.httpMethod === 'POST' ? 'POST' : 'GET';

    if (pName === candidateName && p.providerType === 'custom_json') return true;
    if (pName === candidateName && pEndpointKey === candidateEndpoint) return true;
    if (
      pEndpointKey === candidateEndpoint &&
      pMethod === candidateMethod &&
      (p.providerType === 'custom_json' || pName === candidateName)
    ) {
      return true;
    }
    return false;
  });

  if (duplicateProvider) {
    return {
      ok: false,
      error: `المزود مكرر: يوجد مزود مسجّل بالفعل (${duplicateProvider.name} · ${duplicateProvider.baseUrl}${duplicateProvider.endpoint || ''}).`,
    };
  }

  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  const newId = `prov-${slug || 'custom'}-${crypto.randomBytes(3).toString('hex')}`;
  const template = normalizeStoredProviderConfig({
    ...getEnvProviderConfig(),
    id: newId,
    isDefault: false,
    providerType: 'custom_json',
    name,
    baseUrl: normalizedBase ?? baseUrl.replace(/\/+$/, ''),
    endpoint: epCheck.normalizedEndpoint,
    createdAt: new Date().toISOString(),
  });

  const { next } = applyMutationToProvider(template, input, { isCreate: true });
  next.lastStatus = 'untested';
  next.requestsTotal = 0;
  next.errorsTotal = 0;
  next.successCount = 0;
  next.failedCount = 0;
  next.lastLatencyMs = null;
  next.avgLatencyMs = 0;
  next.lastTestedAt = null;
  next.lastSuccessAt = null;

  reg.providers.push(next);
  appendChangeLog(reg, {
    action: 'PROVIDER_CREATED',
    providerId: next.id,
    providerName: next.name,
    actorEmail,
    details: `Added ${next.httpMethod} ${next.baseUrl}${next.endpoint} · Auth: ${next.authType}`,
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'فشل حفظ المزود الجديد.' };
  }

  clearProviderCache(next.id);
  return {
    ok: true,
    provider: enrichPublicProviderRuntime(next),
    overview: await getApiManagerOverview(),
  };
}

export async function updateApiProviderById(
  id: string,
  input: ApiProviderMutationInput,
  actorEmail = 'super_admin',
  options: { skipDnsCheck?: boolean } = {}
): Promise<
  { ok: true; provider: ApiProviderPublicConfig; overview: ApiManagerOverview } | { ok: false; error: string }
> {
  const reg = await loadRegistry();
  const idx = reg.providers.findIndex((p) => p.id === id);
  if (idx === -1) {
    return { ok: false, error: 'مزود API غير موجود.' };
  }

  const existing = reg.providers[idx];

  if (input.baseUrl !== undefined && input.baseUrl.trim()) {
    const urlCheck = options.skipDnsCheck
      ? validateCustomProviderBaseUrl(input.baseUrl)
      : await assertSafeCustomProviderUrl(input.baseUrl);
    if (!urlCheck.valid) {
      return { ok: false, error: urlCheck.error };
    }
  }

  if (input.endpoint !== undefined) {
    const epCheck = validateCustomProviderEndpoint(input.endpoint);
    if (!epCheck.valid) {
      return { ok: false, error: epCheck.error };
    }
  }

  if (input.apiKeyEnvVar !== undefined && input.apiKeyEnvVar !== null && input.apiKeyEnvVar.trim() && !/^[A-Z][A-Z0-9_]{1,63}$/.test(input.apiKeyEnvVar.trim())) {
    return {
      ok: false,
      error: 'اسم متغير البيئة غير صالح. استخدم حروفاً إنجليزية كبيرة وأرقاماً و _ فقط.',
    };
  }

  const { next, connectionChanged } = applyMutationToProvider(existing, input);

  const nextNameLower = (next.name || '').trim().toLowerCase();
  const nextEpNorm = validateCustomProviderEndpoint(next.endpoint || '/');
  const nextEndpointKey = `${(next.baseUrl || '').trim().replace(/\/+$/, '').toLowerCase()}${
    nextEpNorm.valid ? nextEpNorm.normalizedEndpoint.toLowerCase() : (next.endpoint || '/').toLowerCase()
  }`;
  const nextMethod = next.httpMethod === 'POST' ? 'POST' : 'GET';
  const conflictingProvider = reg.providers.find((p) => {
    if (p.id === id) return false;
    const pName = (p.name || '').trim().toLowerCase();
    const pBase = (p.baseUrl || '').trim().replace(/\/+$/, '').toLowerCase();
    const pEp = validateCustomProviderEndpoint(p.endpoint || '/');
    const pEpKey = `${pBase}${pEp.valid ? pEp.normalizedEndpoint.toLowerCase() : (p.endpoint || '/').toLowerCase()}`;
    const pMethod = p.httpMethod === 'POST' ? 'POST' : 'GET';
    if (pName === nextNameLower && p.providerType === 'custom_json' && existing.providerType === 'custom_json') {
      return true;
    }
    if (pName === nextNameLower && pEpKey === nextEndpointKey) return true;
    if (
      pEpKey === nextEndpointKey &&
      pMethod === nextMethod &&
      p.providerType === 'custom_json' &&
      existing.providerType === 'custom_json'
    ) {
      return true;
    }
    return false;
  });
  if (conflictingProvider) {
    return {
      ok: false,
      error: `يتعارض التعديل مع مزود آخر مسجّل بالفعل (${conflictingProvider.name}).`,
    };
  }

  if (next.authType !== 'none' && !next.encryptedApiKey && !next.apiKeyEnvVar) {
    return {
      ok: false,
      error: `نوع المصادقة (${next.authType}) يتطلب تحديد اسم متغير البيئة (process.env) أو وجود مفتاح محفوظ.`,
    };
  }

  if (next.id === reg.activeProviderId && next.status === 'disabled') {
    const nextAvail = reg.providers.find((p) => p.id !== next.id && (p.status === 'active' || p.enabled));
    if (nextAvail) {
      reg.activeProviderId = nextAvail.id;
    }
  }

  if (next.id === reg.fallbackProviderId && next.status === 'disabled') {
    reg.fallbackProviderId = null;
  }

  reg.providers[idx] = next;
  appendChangeLog(reg, {
    action: 'PROVIDER_UPDATED',
    providerId: next.id,
    providerName: next.name,
    actorEmail,
    details: connectionChanged
      ? `Updated connection/auth config (${next.httpMethod} ${next.baseUrl}${next.endpoint}); re-test required.`
      : `Updated settings (Timeout ${next.timeoutMs}ms · Cache ${next.cacheTtlSeconds}s · Status ${next.status}).`,
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر حفظ تعديلات المزود.' };
  }

  clearProviderCache(next.id);
  return {
    ok: true,
    provider: toPublicProviderConfig(next),
    overview: await getApiManagerOverview(),
  };
}

export async function deleteApiProviderById(
  id: string,
  actorEmail = 'super_admin'
): Promise<
  | { ok: true; overview: ApiManagerOverview; clearedFallback?: boolean }
  | { ok: false; error: string; notFound?: boolean }
> {
  const reg = await loadRegistry();
  const idx = reg.providers.findIndex((p) => p.id === id);
  if (idx === -1) {
    return {
      ok: false,
      notFound: true,
      error: 'المزود المطلوب حذفه غير موجود.',
    };
  }
  if (reg.providers.length <= 1) {
    return {
      ok: false,
      error: 'لا يمكن حذف آخر مزود متبقٍ في النظام. أضف مزوداً بديلاً أولاً.',
    };
  }
  const target = reg.providers[idx];
  if (target.id === reg.activeProviderId) {
    const nextActive = reg.providers.find((p) => p.id !== target.id);
    if (nextActive) {
      reg.activeProviderId = nextActive.id;
    }
  }

  let clearedFallback = false;
  if (target.id === reg.fallbackProviderId) {
    reg.fallbackProviderId = null;
    clearedFallback = true;
  }

  reg.providers.splice(idx, 1);

  if (Array.isArray(reg.alerts) && reg.alerts.length > 0) {
    reg.alerts = reg.alerts.filter((a) => a.providerId !== target.id);
  }

  appendChangeLog(reg, {
    action: 'PROVIDER_DELETED',
    providerId: target.id,
    providerName: target.name,
    actorEmail,
    details: clearedFallback
      ? `Deleted fallback provider ${target.baseUrl}${target.endpoint || ''} (fallback cleared automatically).`
      : `Deleted provider ${target.baseUrl}${target.endpoint || ''}`,
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر حذف المزود من قاعدة البيانات.' };
  }

  clearProviderCache(target.id);
  resetProviderCircuit(target.id);
  resetProviderRateLimits(target.id);
  return { ok: true, overview: await getApiManagerOverview(), clearedFallback };
}

export async function setApiProviderStatusById(
  id: string,
  status: ApiProviderStatus,
  actorEmail = 'super_admin'
): Promise<
  { ok: true; provider: ApiProviderPublicConfig; overview: ApiManagerOverview } | { ok: false; error: string }
> {
  const reg = await loadRegistry();
  const idx = reg.providers.findIndex((p) => p.id === id);
  if (idx === -1) {
    return { ok: false, error: 'مزود API غير موجود.' };
  }
  const target = reg.providers[idx];

  if (status === 'disabled' && target.id === reg.activeProviderId) {
    const nextAvail = reg.providers.find((p) => p.id !== target.id && (p.status === 'active' || p.enabled));
    if (nextAvail) {
      reg.activeProviderId = nextAvail.id;
    }
  }

  const next: StoredApiProviderConfig = {
    ...target,
    status,
    enabled: status === 'active',
    updatedAt: new Date().toISOString(),
  };
  reg.providers[idx] = next;

  if (status === 'disabled' && reg.fallbackProviderId === target.id) {
    reg.fallbackProviderId = null;
  }

  appendChangeLog(reg, {
    action: status === 'disabled' ? 'PROVIDER_DISABLED' : 'PROVIDER_ENABLED',
    providerId: next.id,
    providerName: next.name,
    actorEmail,
    details:
      status === 'disabled'
        ? `Provider disabled.`
        : `Provider enabled (${next.lastStatus}).`,
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر تغيير حالة المزود.' };
  }

  clearProviderCache(next.id);
  return {
    ok: true,
    provider: enrichPublicProviderRuntime(next),
    overview: await getApiManagerOverview(),
  };
}

export async function testApiProviderById(
  id: string,
  options: {
    draft?: ApiProviderMutationInput;
    testUid?: string;
    region?: ApiRegionCode;
    fetchImpl?: FetchLike;
    actorEmail?: string;
  } = {}
): Promise<{
  provider: StoredApiProviderConfig;
  test: ProviderDiagnosticsResult;
  overview: ApiManagerOverview;
}> {
  const reg = await loadRegistry();
  const idx = reg.providers.findIndex((p) => p.id === id);
  const stored =
    idx >= 0 ? reg.providers[idx] : getEnvProviderConfig();

  let effectiveCfg: StoredApiProviderConfig = { ...stored };
  if (options.draft) {
    const mutated = applyMutationToProvider(stored, options.draft);
    effectiveCfg = mutated.next;
    // Allow ephemeral plaintext key during unsaved test without losing stored encrypted key
    if (typeof options.draft.apiKey === 'string' && options.draft.apiKey.trim()) {
      effectiveCfg.apiKey = options.draft.apiKey.trim();
    }
  }

  // Validate base URL & endpoint first unless fetchImpl test adapter is injected
  if (!options.fetchImpl) {
    const baseCheck = await assertSafeCustomProviderUrl(effectiveCfg.baseUrl);
    if (!baseCheck.valid) {
      const testedAt = new Date().toISOString();
      const failedResult: ProviderDiagnosticsResult = {
        ok: false,
        status: 'error',
        statusLabel: 'Blocked Provider URL (400)',
        httpStatus: 400,
        contentType: 'none',
        latencyMs: 0,
        endpointTested: effectiveCfg.baseUrl,
        message: baseCheck.error,
        diagnosticDetail: baseCheck.error,
        capabilities: [],
        testedAt,
      };
      return {
        provider: stored,
        test: failedResult,
        overview: await getApiManagerOverview(),
      };
    }
  }

  let result: ProviderDiagnosticsResult;
  if (effectiveCfg.status === 'disabled' && !options.draft?.status && options.draft?.enabled !== true) {
    result = {
      ok: false,
      status: 'error',
      statusLabel: 'Provider Disabled',
      httpStatus: 503,
      contentType: 'none',
      latencyMs: 0,
      endpointTested: `${effectiveCfg.baseUrl}${effectiveCfg.endpoint || ''}`,
      message: `المزود (${effectiveCfg.name}) معطّل حالياً. فعّل حالة المزود لإجراء اختبار الاتصال.`,
      diagnosticDetail: 'Provider status is disabled.',
      capabilities: [],
      testedAt: new Date().toISOString(),
    };

  } else if (isNftokenNativeProvider(effectiveCfg)) {
    result = await testNftokenConnection(effectiveCfg, {
      testUid: options.testUid,
      fetchImpl: options.fetchImpl,
    });
  } else if (
    effectiveCfg.providerType === 'mobileverso' ||
    effectiveCfg.id === MOBILEVERSO_FF_PROVIDER_ID ||
    effectiveCfg.id === MOBILEVERSO_SUPPLEMENTARY_ID
  ) {
    result = await testMobileVersoConnection(
      getDefaultMobileVersoConfig({
        name: effectiveCfg.name,
        installed: true,
        enabled: effectiveCfg.enabled,
        baseUrl: effectiveCfg.baseUrl,
        playerPathTemplate: effectiveCfg.endpoint || '/en/freefire/player/{uid}',
        timeoutMs: effectiveCfg.timeoutMs || 8000,
        cacheTtlSeconds: effectiveCfg.cacheTtlSeconds || 300,
        successCount: effectiveCfg.successCount || 0,
        errorsTotal: effectiveCfg.errorsTotal || 0,
        requestsTotal: effectiveCfg.requestsTotal || 0,
        avgLatencyMs: effectiveCfg.avgLatencyMs || 0,
      }),
      { testUid: options.testUid, fetchImpl: options.fetchImpl }
    );
  } else if (
    effectiveCfg.providerType === 'supplementary' ||
    effectiveCfg.id === SUPPLEMENTARY_FF_PROVIDER_ID ||
    effectiveCfg.id === NEXFF_SUPPLEMENTARY_ID
  ) {
    const nexffDiag = await testNexffConnection(
      getDefaultNexffConfig({
        name: effectiveCfg.name,
        installed: true,
        enabled: effectiveCfg.enabled,
        baseUrl: effectiveCfg.baseUrl,
        endpoint: effectiveCfg.endpoint || '/api/freefire/get',
        bannerEndpoint: '/api/banner',
        healthEndpoint: '/api/health',
        timeoutMs: effectiveCfg.timeoutMs || 8000,
        cacheTtlSeconds: effectiveCfg.cacheTtlSeconds || 300,
        successCount: effectiveCfg.successCount || 0,
        errorsTotal: effectiveCfg.errorsTotal || 0,
        requestsTotal: effectiveCfg.requestsTotal || 0,
        avgLatencyMs: effectiveCfg.avgLatencyMs || 0,
      }),
      { testUid: options.testUid, fetchImpl: options.fetchImpl }
    );
    result = {
      ...nexffDiag,
      // Let classifyProviderHealthStatus below derive the exact ProviderHealthStatus
      // (healthy, slow, timeout, auth_failed, rate_limited, server_error).
      healthStatus: undefined,
    };
  } else {
    result = await testGenericProviderConnection(effectiveCfg, {
      testUid: options.testUid,
      region: options.region,
      fetchImpl: options.fetchImpl,
    });
  }

  const testedAt = result.testedAt || new Date().toISOString();
  const classified = classifyProviderHealthStatus({
    ok: result.ok,
    disabled: effectiveCfg.status === 'disabled' && !options.draft?.status && options.draft?.enabled !== true,
    httpStatus: result.httpStatus,
    latencyMs: result.latencyMs,
    statusLabel: result.statusLabel,
    error: result.message,
    contentType: result.contentType,
  });
  result.healthStatus = result.healthStatus || classified.healthStatus;
  result.message = sanitizeProviderErrorText(result.message);
  if (result.diagnosticDetail) {
    result.diagnosticDetail = sanitizeProviderErrorText(result.diagnosticDetail);
  }

  // Ensure connectionStatus, authStatus, jsonParsingOk, extractionStatus & missingFields are always populated
  if (!result.connectionStatus) {
    result.connectionStatus =
      result.healthStatus === 'timeout'
        ? 'timeout'
        : effectiveCfg.status === 'disabled' && !options.draft?.status && options.draft?.enabled !== true
        ? 'failed'
        : result.httpStatus === 0 || result.httpStatus === 400
        ? 'failed'
        : 'connected';
  }
  if (!result.authStatus) {
    result.authStatus =
      result.healthStatus === 'auth_failed'
        ? 'failed'
        : effectiveCfg.authType && effectiveCfg.authType !== 'none'
        ? 'authenticated'
        : 'not_required';
  }
  if (typeof result.jsonParsingOk !== 'boolean') {
    result.jsonParsingOk =
      result.ok &&
      (Boolean(result.contentType?.includes('json')) || effectiveCfg.providerType !== 'mobileverso');
  }
  if (!result.extractionStatus) {
    const sample = (result.sampleMappedFields || {}) as Record<string, string | number | null>;
    const pickStrField = (val: unknown) =>
      typeof val === 'string' && val.trim() ? val.trim() : typeof val === 'number' ? String(val) : null;
    const pickNumField = (val: unknown) =>
      typeof val === 'number' && Number.isFinite(val) ? Math.trunc(val) : null;
    const uidVal = pickStrField(sample.uid);
    const nickVal = pickStrField(sample.nickname);
    const regVal = pickStrField(sample.region);
    const lvlVal = pickNumField(sample.level);
    const likesVal = pickNumField(sample.likes);
    result.extractionStatus = {
      uid: { extracted: Boolean(uidVal), value: uidVal, path: effectiveCfg.responseMapping?.uidPath || 'uid' },
      nickname: {
        extracted: Boolean(nickVal),
        value: nickVal,
        path: effectiveCfg.responseMapping?.nicknamePath || 'nickname',
      },
      region: {
        extracted: Boolean(regVal),
        value: regVal,
        path: effectiveCfg.responseMapping?.regionPath || 'region',
      },
      level: {
        extracted: lvlVal !== null,
        value: lvlVal,
        path: effectiveCfg.responseMapping?.levelPath || 'level',
      },
      likes: {
        extracted: likesVal !== null,
        value: likesVal,
        path: effectiveCfg.responseMapping?.likesPath || 'likes',
      },
    };
  }
  if (!result.missingFields) {
    const ex = result.extractionStatus;
    result.missingFields = (['uid', 'nickname', 'region', 'level', 'likes'] as const).filter(
      (k) => !ex[k]?.extracted
    );
  }
  // Enforce failure if required nickname field failed extraction
  if (result.ok && result.extractionStatus && !result.extractionStatus.nickname?.extracted) {
    result.ok = false;
    result.status = 'error';
    result.healthStatus = 'invalid_response';
    result.statusLabel = 'Invalid Response (Missing Required Field: nickname)';
    result.message = 'نجح الاتصال ولكن تعذّر استخراج الحقل الأساسي (nickname) من الاستجابة.';
  }

  if (idx >= 0 && !options.draft) {
    const nextFailedCount = result.ok
      ? stored.failedCount ?? 0
      : (stored.failedCount ?? 0) + 1;
    const circuitAfterTest = options.fetchImpl
      ? getProviderCircuitSnapshot(stored.id)
      : result.ok
      ? recordProviderCircuitOutcome(stored.id, { ok: true })
      : recordProviderCircuitOutcome(stored.id, {
          ok: false,
          httpStatus: result.httpStatus,
          errorCode: result.errorCode,
          reason: result.message,
          upstreamOutage: result.httpStatus >= 500 || result.httpStatus === 429 || result.httpStatus === 401 || result.httpStatus === 403,
        });

    const nextFingerprint =
      result.schemaFingerprint ||
      (result.ok && result.sampleMappedFields
        ? computeJsonSchemaFingerprint(result.sampleMappedFields)
        : null);
    const previousFingerprint = stored.schemaFingerprint ?? null;
    if (
      result.ok &&
      previousFingerprint &&
      nextFingerprint &&
      previousFingerprint !== nextFingerprint
    ) {
      appendProviderAlert(reg, {
        providerId: stored.id,
        providerName: stored.name,
        severity: 'warning',
        kind: 'schema_drift',
        message: `تم اكتشاف تغيّر في بنية JSON للمزوّد "${stored.name}". تحقق من تعيين الحقول.`,
        httpStatus: result.httpStatus,
        latencyMs: result.latencyMs,
      });
    }
    if (result.ok && result.healthStatus === 'slow') {
      appendProviderAlert(reg, {
        providerId: stored.id,
        providerName: stored.name,
        severity: 'warning',
        kind: 'slow',
        message: `استجابة بطيئة من "${stored.name}" (${result.latencyMs}ms).`,
        httpStatus: result.httpStatus,
        latencyMs: result.latencyMs,
      });
    }
    if (!result.ok) {
      appendProviderAlert(reg, {
        providerId: stored.id,
        providerName: stored.name,
        severity: stored.id === reg.activeProviderId ? 'critical' : 'warning',
        kind: result.healthStatus === 'auth_failed' ? 'auth_failed' : 'outage',
        message: `تعطل "${stored.name}" (${result.statusLabel}): ${result.message}`,
        httpStatus: result.httpStatus,
        latencyMs: result.latencyMs,
      });
    } else if (stored.lastStatus === 'error') {
      appendProviderAlert(reg, {
        providerId: stored.id,
        providerName: stored.name,
        severity: 'info',
        kind: 'recovered',
        message: `عاد المزوّد "${stored.name}" للعمل بشكل طبيعي (${result.latencyMs}ms).`,
        httpStatus: result.httpStatus,
        latencyMs: result.latencyMs,
      });
    }

    if (result.sanitizedResponsePreview) {
      result.sanitizedResponsePreview = redactJsonForPreview(
        result.sanitizedResponsePreview
      ) as Record<string, unknown> | string;
    }

    const updatedStored: StoredApiProviderConfig = {
      ...stored,
      lastStatus: result.ok ? 'ok' : 'error',
      healthStatus: result.healthStatus,
      schemaFingerprint: nextFingerprint ?? previousFingerprint,
      lastError: result.ok ? null : result.message,
      lastTestedAt: testedAt,
      lastSuccessAt: result.ok ? testedAt : stored.lastSuccessAt ?? null,
      lastHttpStatus: result.httpStatus,
      lastContentType: result.contentType,
      lastDiagnosticDetail: result.diagnosticDetail ?? null,
      lastLatencyMs: result.latencyMs,
      capabilities:
        result.capabilities && result.capabilities.length > 0
          ? result.capabilities
          : stored.capabilities,
      updatedAt: testedAt,
    };

    if (!result.ok) {
      updatedStored.errorsTotal = (updatedStored.errorsTotal ?? 0) + 1;
      updatedStored.failedCount = nextFailedCount;
      appendFailureLog(reg, {
        timestamp: testedAt,
        path: `/api/admin/api-manager/providers/${updatedStored.id}/test`,
        endpoint: result.endpointTested || `${updatedStored.baseUrl}${updatedStored.endpoint || ''}`,
        providerId: updatedStored.id,
        providerName: updatedStored.name,
        httpStatus: result.httpStatus,
        errorCode: result.healthStatus === 'timeout' ? 'TIMEOUT' : 'PROVIDER_UNAVAILABLE',
        healthStatus: result.healthStatus || 'server_error',
        errorMessage: result.message,
        latencyMs: result.latencyMs,
        failureCount: Math.max(1, circuitAfterTest.consecutiveFailures || nextFailedCount),
        occurrenceCount: 1,
        usedFallback: false,
        region: options.region || 'AUTO',
        uidMasked: options.testUid ? maskUidForLog(options.testUid) : undefined,
        source: 'test',
      });
    }

    reg.providers[idx] = updatedStored;

    // Never auto-activate a failed provider! Also if fallback failed a health test, keep log clear.
    appendChangeLog(reg, {
      action: 'PROVIDER_TESTED',
      providerId: updatedStored.id,
      providerName: updatedStored.name,
      actorEmail: options.actorEmail || 'super_admin',
      details: result.ok
        ? `Live test passed (${result.statusLabel} · HTTP ${result.httpStatus} · ${result.latencyMs}ms)`
        : `Live test failed (${result.statusLabel} · HTTP ${result.httpStatus})`,
      httpStatus: result.httpStatus,
      latencyMs: result.latencyMs,
      ok: result.ok,
    });
    flushPendingCircuitTransitions(reg);

    await persistRegistry(reg);

    return {
      provider: updatedStored,
      test: result,
      overview: await getApiManagerOverview(),
    };
  }

  return {
    provider: effectiveCfg,
    test: result,
    overview: await getApiManagerOverview(),
  };
}

export async function activateApiProviderById(
  id: string,
  actorEmail = 'super_admin'
): Promise<
  | {
      ok: true;
      activeProvider: ApiProviderPublicConfig;
      overview: ApiManagerOverview;
    }
  | { ok: false; error: string }
> {
  const reg = await loadRegistry();
  const target = reg.providers.find((p) => p.id === id);
  if (!target) {
    return { ok: false, error: 'مزود API المطلوب تفعيله غير موجود.' };
  }
  if (target.status === 'disabled' || !target.enabled) {
    return {
      ok: false,
      error: `المزود (${target.name}) معطّل حالياً. قم بتمكينه واختباره قبل تفعيله كمزود أساسي.`,
    };
  }
  if (target.lastStatus !== 'ok') {
    return {
      ok: false,
      error:
        target.lastStatus === 'error'
          ? `لا يمكن تفعيل (${target.name}) كمزود أساسي لأن آخر اختبار له انتهى بخطأ. أجرِ اختباراً ناجحاً أولاً.`
          : `يجب إجراء اختبار اتصال ناجح للمزود (${target.name}) قبل تفعيله كمزود أساسي.`,
    };
  }

  const prevActive = reg.providers.find((p) => p.id === reg.activeProviderId);
  reg.activeProviderId = target.id;
  if (reg.fallbackProviderId === target.id) {
    reg.fallbackProviderId = prevActive && prevActive.id !== target.id ? prevActive.id : null;
  }

  appendChangeLog(reg, {
    action: 'PROVIDER_ACTIVATED',
    providerId: target.id,
    providerName: target.name,
    actorEmail,
    details: prevActive
      ? `Switched Active Provider from "${prevActive.name}" to "${target.name}".`
      : `Activated "${target.name}" as Primary Provider.`,
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر تبديل المزود الأساسي.' };
  }

  clearProviderCache();
  return {
    ok: true,
    activeProvider: toPublicProviderConfig(target),
    overview: await getApiManagerOverview(),
  };
}

export async function setFallbackProviderById(
  fallbackId: string | null,
  actorEmail = 'super_admin'
): Promise<
  { ok: true; overview: ApiManagerOverview } | { ok: false; error: string }
> {
  const reg = await loadRegistry();
  if (!fallbackId) {
    reg.fallbackProviderId = null;
    appendChangeLog(reg, {
      action: 'PROVIDER_FALLBACK_SET',
      providerId: reg.activeProviderId,
      providerName: 'None',
      actorEmail,
      details: 'Cleared fallback provider.',
      ok: true,
    });
    const saved = await persistRegistry(reg);
    if (!saved.ok) return { ok: false, error: saved.error || 'Failed to update fallback.' };
    return { ok: true, overview: await getApiManagerOverview() };
  }

  if (fallbackId === reg.activeProviderId) {
    return {
      ok: false,
      error: 'المزود الاحتياطي (Fallback) يجب أن يكون مختلفاً عن المزود الأساسي النشط.',
    };
  }

  const target = reg.providers.find((p) => p.id === fallbackId);
  if (!target) {
    return { ok: false, error: 'المزود الاحتياطي غير موجود.' };
  }
  if (target.status === 'disabled' || !target.enabled) {
    return {
      ok: false,
      error: `لا يمكن تعيين مزود معطّل (${target.name}) كمزود احتياطي.`,
    };
  }
  if (target.lastStatus !== 'ok') {
    return {
      ok: false,
      error: `يجب اختبار المزود الاحتياطي (${target.name}) ونجاح اتصاله قبل تعيينه.`,
    };
  }

  reg.fallbackProviderId = target.id;
  appendChangeLog(reg, {
    action: 'PROVIDER_FALLBACK_SET',
    providerId: target.id,
    providerName: target.name,
    actorEmail,
    details: `Set "${target.name}" as automatic Fallback Provider.`,
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر حفظ المزود الاحتياطي.' };
  }
  clearProviderCache();
  return { ok: true, overview: await getApiManagerOverview() };
}

export async function updateProviderPriorityOrder(
  orderedIds: string[],
  actorEmail = 'super_admin'
): Promise<
  { ok: true; overview: ApiManagerOverview } | { ok: false; error: string }
> {
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
    return { ok: false, error: 'قائمة ترتيب الأولويات مطلوبة.' };
  }
  const reg = await loadRegistry();
  const validIds = new Set(reg.providers.map((p) => p.id));
  const cleanOrder: string[] = [];
  const seen = new Set<string>();
  for (const rawId of orderedIds) {
    const id = String(rawId || '').trim();
    if (!id || seen.has(id) || !validIds.has(id)) continue;
    seen.add(id);
    cleanOrder.push(id);
  }
  for (const prov of reg.providers) {
    if (!seen.has(prov.id)) {
      cleanOrder.push(prov.id);
    }
  }

  const orderMap = new Map<string, number>();
  cleanOrder.forEach((id, index) => orderMap.set(id, index + 1));

  reg.providers = reg.providers
    .map((prov) => ({
      ...prov,
      priority: orderMap.get(prov.id) ?? 999,
      updatedAt: new Date().toISOString(),
    }))
    .sort((a, b) => (a.priority ?? 999) - (b.priority ?? 999));

  appendChangeLog(reg, {
    action: 'PROVIDER_PRIORITY_UPDATED',
    providerId: reg.activeProviderId,
    providerName: 'Priority Order',
    actorEmail,
    details: `Updated provider failover priority: ${reg.providers
      .map((p, idx) => `${idx + 1}.${p.name}`)
      .join(' → ')}`,
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر حفظ ترتيب أولويات المزودين.' };
  }
  clearProviderCache();
  return { ok: true, overview: await getApiManagerOverview() };
}

export async function resetApiProviderCircuitById(
  id: string,
  actorEmail = 'super_admin'
): Promise<
  { ok: true; provider: ApiProviderPublicConfig; overview: ApiManagerOverview } | { ok: false; error: string }
> {
  const reg = await loadRegistry();
  const target = reg.providers.find((p) => p.id === id);
  if (!target) {
    return { ok: false, error: 'مزود API غير موجود.' };
  }
  resetProviderCircuit(target.id);
  resetProviderRateLimits(target.id);
  appendChangeLog(reg, {
    action: 'PROVIDER_CIRCUIT_RESET',
    providerId: target.id,
    providerName: target.name,
    actorEmail,
    details: `Manually reset circuit breaker & rate-limit window for "${target.name}".`,
    ok: true,
  });
  await persistRegistry(reg);
  return {
    ok: true,
    provider: enrichPublicProviderRuntime(target),
    overview: await getApiManagerOverview(),
  };
}

export interface PaginatedFailureLogsResult {
  items: ProviderFailureLogEntry[];
  failures: ProviderFailureLogEntry[];
  nextCursor: string | null;
  hasMore: boolean;
  total: number;
}

export async function getProviderFailureLogsPaginated(filters: {
  providerId?: string;
  status?: string;
  resolved?: 'all' | 'open' | 'resolved';
  search?: string;
  from?: string;
  to?: string;
  cursor?: string;
  limit?: number;
} = {}): Promise<PaginatedFailureLogsResult> {
  const reg = await loadRegistry();
  let list = [...(reg.failureLogs || [])];

  if (filters.providerId && filters.providerId.trim()) {
    const target = filters.providerId.trim();
    list = list.filter((entry) => entry.providerId === target);
  }
  if (filters.status && filters.status.trim()) {
    const st = filters.status.trim().toLowerCase();
    const numeric = /^\d{3}$/.test(st) ? Number(st) : null;
    list = list.filter((entry) => {
      if (numeric !== null) return entry.httpStatus === numeric;
      return (
        entry.healthStatus.toLowerCase() === st ||
        entry.errorCode.toLowerCase() === st
      );
    });
  }
  if (filters.resolved === 'open') {
    list = list.filter((entry) => !entry.resolved);
  } else if (filters.resolved === 'resolved') {
    list = list.filter((entry) => Boolean(entry.resolved));
  }
  if (filters.search && filters.search.trim()) {
    const q = filters.search.trim().toLowerCase();
    list = list.filter((entry) =>
      `${entry.providerName} ${entry.providerId} ${entry.errorCode} ${entry.errorMessage} ${entry.path || ''} ${entry.httpStatus}`
        .toLowerCase()
        .includes(q)
    );
  }
  if (filters.from && filters.from.trim()) {
    const fromMs = Date.parse(filters.from.trim());
    if (!Number.isNaN(fromMs)) {
      list = list.filter((entry) => Date.parse(entry.timestamp) >= fromMs);
    }
  }
  if (filters.to && filters.to.trim()) {
    const rawTo = filters.to.trim();
    const parsedTo = /^\d{4}-\d{2}-\d{2}$/.test(rawTo)
      ? Date.parse(`${rawTo}T23:59:59.999Z`)
      : Date.parse(rawTo);
    if (!Number.isNaN(parsedTo)) {
      list = list.filter((entry) => Date.parse(entry.timestamp) <= parsedTo);
    }
  }

  const total = list.length;
  const limit = Math.min(100, Math.max(1, Math.round(Number(filters.limit) || 25)));
  let startIndex = 0;
  if (filters.cursor && filters.cursor.trim()) {
    const cleanCursor = filters.cursor.trim();
    const idx = list.findIndex((entry) => entry.id === cleanCursor);
    if (idx >= 0) {
      startIndex = idx + 1;
    }
  }
  const page = list.slice(startIndex, startIndex + limit);
  const hasMore = startIndex + limit < total;
  const nextCursor = hasMore && page.length > 0 ? page[page.length - 1].id : null;

  return {
    items: page,
    failures: page,
    nextCursor,
    hasMore,
    total,
  };
}

export async function getProviderFailureLogs(filters: {
  providerId?: string;
  status?: string;
  resolved?: 'all' | 'open' | 'resolved';
  search?: string;
  from?: string;
  to?: string;
  limit?: number;
} = {}): Promise<ProviderFailureLogEntry[]> {
  const res = await getProviderFailureLogsPaginated({
    ...filters,
    limit: Math.min(100, Math.max(1, Math.round(filters.limit || 25))),
  });
  return res.items;
}

export async function resolveProviderFailureLogById(
  logId: string,
  resolved: boolean,
  actorEmail = 'super_admin'
): Promise<
  | { ok: true; entry: ProviderFailureLogEntry; overview: ApiManagerOverview }
  | { ok: false; error: string }
> {
  const reg = await loadRegistry();
  const list = reg.failureLogs || [];
  const idx = list.findIndex((entry) => entry.id === logId);
  if (idx === -1) {
    return { ok: false, error: 'سجل الخطأ المطلوب غير موجود.' };
  }
  const now = new Date().toISOString();
  const updated: ProviderFailureLogEntry = {
    ...list[idx],
    resolved,
    resolvedAt: resolved ? now : null,
    resolvedBy: resolved ? actorEmail : null,
  };
  list[idx] = updated;
  reg.failureLogs = list;

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر تحديث حالة سجل الخطأ.' };
  }
  return {
    ok: true,
    entry: updated,
    overview: await getApiManagerOverview(),
  };
}

export async function clearProviderFailureLogs(
  actorEmail = 'super_admin',
  options: { resolvedOnly?: boolean } = {}
): Promise<
  | { ok: true; clearedCount: number; overview: ApiManagerOverview }
  | { ok: false; error: string }
> {
  const reg = await loadRegistry();
  const currentLogs = reg.failureLogs || [];
  let clearedCount = currentLogs.length;

  // Clearing logs strictly affects reg.failureLogs only — NEVER resets provider healthStatus/lastStatus/circuitState
  if (options.resolvedOnly) {
    const remaining = currentLogs.filter((entry) => !entry.resolved);
    clearedCount = currentLogs.length - remaining.length;
    reg.failureLogs = remaining;
  } else {
    reg.failureLogs = [];
  }

  appendChangeLog(reg, {
    action: 'PROVIDER_UPDATED',
    providerId: reg.activeProviderId,
    providerName: 'Failure Logs',
    actorEmail,
    details: options.resolvedOnly
      ? `Cleared ${clearedCount} resolved provider failure logs (provider health states preserved).`
      : `Cleared ${clearedCount} structured provider failure logs (provider health states preserved).`,
    ok: true,
  });
  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر مسح سجلات الأخطاء.' };
  }
  return { ok: true, clearedCount, overview: await getApiManagerOverview() };
}

export async function runProviderDiscovery(
  input: ProviderDiscoveryRequest,
  actorEmail = 'super_admin',
  fetchImpl?: FetchLike
): Promise<ProviderDiscoveryResult> {
  const result = await discoverProviderEndpoint(input, { fetchImpl });
  try {
    const reg = await loadRegistry();
    appendChangeLog(reg, {
      action: 'PROVIDER_DISCOVERED',
      providerId: 'discovery',
      providerName: input.baseUrl,
      actorEmail,
      details: result.compatible
        ? `Discovery succeeded for ${result.endpointTested} (${result.discoveredFields.length} fields · ${result.latencyMs}ms)`
        : `Discovery rejected ${result.endpointTested}: ${result.statusLabel}`,
      httpStatus: result.httpStatus,
      latencyMs: result.latencyMs,
      ok: result.compatible,
    });
    await persistRegistry(reg);
  } catch {
    // Non-fatal if audit persistence fails
  }
  return result;
}

export async function getProviderMonitoringOverview(): Promise<{
  monitoring: ProviderMonitoringConfig;
  alerts: ProviderAlertEntry[];
}> {
  const reg = await loadRegistry();
  return {
    monitoring: {
      enabled: Boolean(reg.monitoring?.enabled),
      intervalMinutes: reg.monitoring?.intervalMinutes ?? 15,
      testUid: reg.monitoring?.testUid || '1633864660',
      lastRunAt: reg.monitoring?.lastRunAt ?? null,
      nextRunAt: reg.monitoring?.nextRunAt ?? null,
      isRunning: isMonitorTickRunning,
    },
    alerts: (reg.alerts || []).slice(0, 50),
  };
}

export async function updateProviderMonitoringConfig(
  patch: Partial<Pick<ProviderMonitoringConfig, 'enabled' | 'intervalMinutes' | 'testUid'>>,
  actorEmail = 'super_admin'
): Promise<
  { ok: true; monitoring: ProviderMonitoringConfig; overview: ApiManagerOverview } | { ok: false; error: string }
> {
  const reg = await loadRegistry();
  const prev = reg.monitoring || {
    enabled: false,
    intervalMinutes: 15,
    testUid: '1633864660',
    lastRunAt: null,
    nextRunAt: null,
  };
  const nextUid =
    typeof patch.testUid === 'string' && patch.testUid.trim()
      ? patch.testUid.trim()
      : prev.testUid;
  if (!/^\d{6,15}$/.test(nextUid)) {
    return {
      ok: false,
      error: 'أدخل معرّف UID اختباري صالح (6 إلى 15 رقماً) للمراقبة التلقائية.',
    };
  }
  const intervalMinutes = Math.min(
    180,
    Math.max(5, Math.round(Number(patch.intervalMinutes ?? prev.intervalMinutes) || 15))
  );
  const enabled = typeof patch.enabled === 'boolean' ? patch.enabled : prev.enabled;
  const nextRunAt = enabled
    ? new Date(Date.now() + intervalMinutes * 60_000).toISOString()
    : null;

  reg.monitoring = {
    enabled,
    intervalMinutes,
    testUid: nextUid,
    lastRunAt: prev.lastRunAt,
    nextRunAt,
  };

  appendChangeLog(reg, {
    action: 'PROVIDER_MONITORING_UPDATED',
    providerId: 'monitoring',
    providerName: 'Server Monitor',
    actorEmail,
    details: enabled
      ? `Enabled server monitoring every ${intervalMinutes}m (UID ${maskUidForLog(nextUid)})`
      : 'Disabled server monitoring scheduler.',
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر حفظ إعدادات المراقبة.' };
  }
  return {
    ok: true,
    monitoring: { ...reg.monitoring, isRunning: isMonitorTickRunning },
    overview: await getApiManagerOverview(),
  };
}

export async function acknowledgeProviderAlertById(
  alertId: string,
  actorEmail = 'super_admin'
): Promise<{ ok: true; overview: ApiManagerOverview } | { ok: false; error: string }> {
  const reg = await loadRegistry();
  const list = reg.alerts || [];
  const target = list.find((a) => a.id === alertId);
  if (!target) {
    return { ok: false, error: 'التنبيه غير موجود.' };
  }
  target.acknowledged = true;
  target.acknowledgedAt = new Date().toISOString();
  appendChangeLog(reg, {
    action: 'PROVIDER_ALERT_ACKED',
    providerId: target.providerId,
    providerName: target.providerName,
    actorEmail,
    details: `Acknowledged alert (${target.kind}) for ${target.providerName}.`,
    ok: true,
  });
  await persistRegistry(reg);
  return { ok: true, overview: await getApiManagerOverview() };
}

export async function runProviderMonitoringSweep(options: {
  manual?: boolean;
  actorEmail?: string;
  fetchImpl?: FetchLike;
} = {}): Promise<{
  ok: boolean;
  skipped?: boolean;
  checkedCount: number;
  results: Array<{
    providerId: string;
    providerName: string;
    ok: boolean;
    healthStatus: ProviderHealthStatus;
    latencyMs: number;
  }>;
  overview: ApiManagerOverview;
}> {
  if (isMonitorTickRunning) {
    return {
      ok: true,
      skipped: true,
      checkedCount: 0,
      results: [],
      overview: await getApiManagerOverview(),
    };
  }
  isMonitorTickRunning = true;
  const results: Array<{
    providerId: string;
    providerName: string;
    ok: boolean;
    healthStatus: ProviderHealthStatus;
    latencyMs: number;
  }> = [];

  try {
    const reg = await loadRegistry();
    const mon = reg.monitoring || {
      enabled: false,
      intervalMinutes: 15,
      testUid: '1633864660',
      lastRunAt: null,
      nextRunAt: null,
    };
    const enabledProviders = reg.providers.filter(
      (p) => p.status === 'active' && p.enabled
    );
    const nowMs = Date.now();
    const minCooldownMs = options.manual ? 0 : 60_000;

    for (const prov of enabledProviders) {
      const lastTs = lastProviderMonitorAtMap.get(prov.id) || 0;
      if (!options.manual && nowMs - lastTs < minCooldownMs) continue;
      lastProviderMonitorAtMap.set(prov.id, nowMs);

      const testOut = await testApiProviderById(prov.id, {
        testUid: prov.testUid || mon.testUid,
        region: prov.supportedRegions?.[0] || 'AUTO',
        actorEmail: options.actorEmail || 'server_monitor',
        fetchImpl: options.fetchImpl,
      });
      results.push({
        providerId: prov.id,
        providerName: prov.name,
        ok: testOut.test.ok,
        healthStatus: testOut.test.healthStatus || (testOut.test.ok ? 'healthy' : 'server_error'),
        latencyMs: testOut.test.latencyMs,
      });
    }

    const updatedReg = await loadRegistry();
    const finishedAt = new Date().toISOString();
    const interval = updatedReg.monitoring?.intervalMinutes ?? 15;
    updatedReg.monitoring = {
      enabled: Boolean(updatedReg.monitoring?.enabled),
      intervalMinutes: interval,
      testUid: updatedReg.monitoring?.testUid || '1633864660',
      lastRunAt: finishedAt,
      nextRunAt: updatedReg.monitoring?.enabled
        ? new Date(Date.now() + interval * 60_000).toISOString()
        : null,
    };
    await persistRegistry(updatedReg);
  } finally {
    isMonitorTickRunning = false;
  }

  return {
    ok: true,
    checkedCount: results.length,
    results,
    overview: await getApiManagerOverview(),
  };
}

export function startProviderMonitoringScheduler(): void {
  if (monitorIntervalHandle) return;
  monitorIntervalHandle = setInterval(() => {
    void (async () => {
      try {
        const reg = await loadRegistry();
        const mon = reg.monitoring;
        if (!mon?.enabled) return;
        const nextMs = mon.nextRunAt ? Date.parse(mon.nextRunAt) : 0;
        if (nextMs && Date.now() < nextMs) return;
        await runProviderMonitoringSweep({ manual: false, actorEmail: 'server_monitor' });
      } catch {
        // Keep server scheduler resilient without crashing process
      }
    })();
  }, 60_000);
  if (typeof monitorIntervalHandle.unref === 'function') {
    monitorIntervalHandle.unref();
  }
}

export function stopProviderMonitoringScheduler(): void {
  if (monitorIntervalHandle) {
    clearInterval(monitorIntervalHandle);
    monitorIntervalHandle = null;
  }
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
  supportedRegions?: ApiRegionCode[];
}): Promise<
  { ok: true; config: StoredApiProviderConfig } | { ok: false; error: string }
> {
  const reg = await loadRegistry();
  const active =
    reg.providers.find((p) => p.id === reg.activeProviderId) ||
    reg.providers[0];
  if (!active) {
    return { ok: false, error: 'No active API provider found.' };
  }

  // Backward-compatible legacy update for the currently active provider (allows toggling enabled for pause)
  if (patch.baseUrl !== undefined && patch.baseUrl.trim()) {
    const urlCheck = await assertSafeCustomProviderUrl(patch.baseUrl);
    if (!urlCheck.valid) {
      return { ok: false, error: urlCheck.error };
    }
  }

  const { next } = applyMutationToProvider(active, {
    ...patch,
    status:
      patch.enabled !== undefined
        ? patch.enabled
          ? 'active'
          : 'disabled'
        : active.status,
  });

  const idx = reg.providers.findIndex((p) => p.id === active.id);
  if (idx >= 0) {
    reg.providers[idx] = next;
  }

  appendChangeLog(reg, {
    action: 'PROVIDER_UPDATED',
    providerId: next.id,
    providerName: next.name,
    actorEmail: 'super_admin',
    details: `Updated active provider settings (Enabled: ${next.enabled}, Timeout: ${next.timeoutMs}ms, Cache: ${next.cacheTtlSeconds}s).`,
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر حفظ إعدادات المزود.' };
  }

  clearProviderCache(next.id);
  return { ok: true, config: next };
}

export async function resetActiveProviderConfig(): Promise<{
  ok: boolean;
  config: StoredApiProviderConfig;
  error?: string;
}> {
  if (isSupabaseConfigured()) {
    const res = await resetProviderConfigInSupabase();
    if (!res.ok) {
      return {
        ok: false,
        config: await resolveActiveProviderConfig(),
        error: res.error || 'تعذّر إعادة تعيين إعدادات المزود في Supabase.',
      };
    }
  }

  const fresh = createDefaultProvidersRegistry();
  const db = getDb();
  db.apiProvidersRegistry = fresh;
  db.apiProvider = fresh.providers[0];
  if (!isSupabaseConfigured()) {
    saveDb();
  }
  clearProviderCache();
  return { ok: true, config: fresh.providers[0] };
}

function mapErrorCodeToProviderStatus(code: LookupErrorCode): ProviderStatusType {
  switch (code) {
    case 'ACCOUNT_NOT_FOUND':
      return 'account_not_found';
    case 'REGION_UNSUPPORTED':
      return 'region_unsupported';
    case 'INVALID_UID':
      return 'invalid_uid';
    case 'TIMEOUT':
      return 'timeout';
    case 'PROVIDER_UNAVAILABLE':
    default:
      return 'unavailable';
  }
}

// Unified Provider Adapter Registry — makes adding future verified free providers straightforward
const PROVIDER_ADAPTERS: FreeFireProviderAdapter[] = [
  {
    id: 'nftoken-native',
    providerType: 'nftoken',
    matches: (cfg) => isNftokenNativeProvider(cfg),
    lookup: (uid, region, cfg, options) => lookupNftokenAccount(uid, region, cfg, options),
    testConnection: (cfg, options) => testNftokenConnection(cfg, options),
    clearCache: () => clearNftokenCache(),
  },
  {
    id: 'mobileverso',
    providerType: 'mobileverso',
    matches: (cfg) =>
      cfg.providerType === 'mobileverso' ||
      cfg.id === MOBILEVERSO_FF_PROVIDER_ID ||
      cfg.id === MOBILEVERSO_SUPPLEMENTARY_ID ||
      Boolean(cfg.baseUrl && cfg.baseUrl.includes('mobileverso.com.br')),
    lookup: async (uid, region, cfg, options) => {
      const mv = new MobileVersoProvider(
        getDefaultMobileVersoConfig({
          name: cfg.name,
          installed: true,
          enabled: cfg.enabled,
          baseUrl: cfg.baseUrl,
          playerPathTemplate: cfg.endpoint || '/en/freefire/player/{uid}',
          timeoutMs: cfg.timeoutMs || 8000,
          cacheTtlSeconds: cfg.cacheTtlSeconds || 300,
          successCount: cfg.successCount || 0,
          errorsTotal: cfg.errorsTotal || 0,
          requestsTotal: cfg.requestsTotal || 0,
          avgLatencyMs: cfg.avgLatencyMs || 0,
        }),
        { fetchImpl: options?.fetchImpl }
      );
      const endpointTested = `${cfg.baseUrl.replace(/\/+$/, '')}${(cfg.endpoint || '/en/freefire/player/{uid}').replace('{uid}', uid)}`;
      const res = await mv.lookup(uid, region, options);
      if (res.ok === false) {
        const st = res.status || 500;
        const mappedErrorCode =
          st === 504
            ? 'TIMEOUT'
            : st === 404 && res.code === 'NOT_FOUND_404'
            ? 'ACCOUNT_NOT_FOUND'
            : 'PROVIDER_UNAVAILABLE';
        return {
          ok: false,
          status: st,
          httpStatus: st,
          error: res.error || 'Failed to lookup account via MobileVerso.',
          errorCode: mappedErrorCode,
          upstreamOutage: st === 504 || st >= 500 || st === 429,
          latencyMs: res.latencyMs || 0,
          contentType: res.contentType || 'application/json',
          endpointTested,
          diagnosticDetail: res.detail,
        };
      }
      const p = res.data;
      const hasValidMvIdentity = Boolean(
        (p.nickname && p.nickname.trim()) ||
          (typeof p.level === 'number' && p.level > 0) ||
          (typeof p.likes === 'number' && p.likes > 0) ||
          p.brRank ||
          p.csRank ||
          p.guildName ||
          (p.images.equippedItems && p.images.equippedItems.length > 0)
      );
      if (!hasValidMvIdentity) {
        return {
          ok: false,
          status: 502,
          httpStatus: p.httpStatus || 502,
          error: 'أرجع مزوّد MobileVerso استجابة فارغة بدون بيانات لاعب صالحة.',
          errorCode: 'PROVIDER_UNAVAILABLE',
          upstreamOutage: true,
          latencyMs: p.latencyMs || 0,
          contentType: p.contentType || 'application/json',
          endpointTested,
          diagnosticDetail: 'EMPTY_RESPONSE: MobileVerso payload contained no verifiable player identity.',
        };
      }
      const profile: FreeFireAccountProfile = {
        uid: p.uid,
        nickname: p.nickname || '',
        level: p.level ?? null,
        likes: p.likes ?? null,
        region: (p.region || region || 'ME') as ApiRegionCode,
        banStatus: 'Unknown',
        dataSource: 'live-api',
        checkedAt: new Date().toISOString(),
        avatarUrl: p.images.avatarUrl,
        bannerUrl: p.images.bannerUrl,
        characterName: p.characterName,
        characterImageUrl: p.images.characterImageUrl,
        petName: p.petName,
        petLevel: p.petLevel,
        petImageUrl: p.images.petImageUrl,
        petSkinImageUrl: p.images.petSkinImageUrl,
        signature: p.signature,
        accountCreatedAt: p.accountCreated?.iso,
        accountCreatedDate: p.accountCreated?.date,
        accountCreatedTime: p.accountCreated?.time,
        accountCreatedTimezone: p.accountCreated?.timezone,
        lastLogin: p.lastLogin?.iso,
        lastLoginDate: p.lastLogin?.date,
        lastLoginTime: p.lastLogin?.time,
        equippedItems: p.images.equippedItems,
        brRank: p.brRank,
        csRank: p.csRank,
        guildName: p.guildName,
        guildId: p.guildId,
        guildLevel: p.guildLevel,
        guildMembers: p.guildMembers,
        guildCaptainId: p.guildCaptainId,
        guildCaptainName: p.guildCaptainName,
        titleName: p.titleName,
        providerName: cfg.name,
        providerStatus: 'ok',
        fieldSources: {
          ...(p.nickname ? { nickname: 'mobileverso' as const } : {}),
          ...(p.level !== undefined && p.level !== null ? { level: 'mobileverso' as const } : {}),
          ...(p.likes !== undefined && p.likes !== null ? { likes: 'mobileverso' as const } : {}),
        },
      };
      return {
        ok: true,
        profile,
        httpStatus: p.httpStatus || 200,
        contentType: p.contentType || 'application/json',
        latencyMs: p.latencyMs || 100,
        endpointTested,
      };
    },
    testConnection: async (cfg, options) => {
      return testMobileVersoConnection(
        getDefaultMobileVersoConfig({
          name: cfg.name,
          installed: true,
          enabled: cfg.enabled,
          baseUrl: cfg.baseUrl,
          playerPathTemplate: cfg.endpoint || '/en/freefire/player/{uid}',
          timeoutMs: cfg.timeoutMs || 8000,
          cacheTtlSeconds: cfg.cacheTtlSeconds || 300,
          successCount: cfg.successCount || 0,
          errorsTotal: cfg.errorsTotal || 0,
          requestsTotal: cfg.requestsTotal || 0,
          avgLatencyMs: cfg.avgLatencyMs || 0,
        }),
        options
      );
    },
    clearCache: () => clearMobileVersoCache(),
  },
  {
    id: 'supplementary',
    providerType: 'supplementary',
    matches: (cfg) =>
      cfg.providerType === 'supplementary' ||
      cfg.id === SUPPLEMENTARY_FF_PROVIDER_ID ||
      cfg.id === NEXFF_SUPPLEMENTARY_ID ||
      Boolean(cfg.baseUrl && cfg.baseUrl.includes('nexff.vercel.app')),
    lookup: async (uid, region, cfg, options) => {
      const endpointTested = `${cfg.baseUrl.replace(/\/+$/, '')}${cfg.endpoint || '/api/freefire/get'}?uid=${encodeURIComponent(uid)}`;
      const res = await fetchNexffSupplementaryData(
        uid,
        region,
        getDefaultNexffConfig({
          name: cfg.name,
          installed: true,
          enabled: cfg.enabled,
          baseUrl: cfg.baseUrl,
          endpoint: cfg.endpoint || '/api/freefire/get',
          bannerEndpoint: '/api/banner',
          healthEndpoint: '/api/health',
          timeoutMs: cfg.timeoutMs || 8000,
          cacheTtlSeconds: cfg.cacheTtlSeconds || 300,
          successCount: cfg.successCount || 0,
          errorsTotal: cfg.errorsTotal || 0,
          requestsTotal: cfg.requestsTotal || 0,
          avgLatencyMs: cfg.avgLatencyMs || 0,
        }),
        options
      );
      if (res.ok === false) {
        const st = res.status || 500;
        const mappedErrorCode =
          st === 504
            ? 'TIMEOUT'
            : 'PROVIDER_UNAVAILABLE';
        return {
          ok: false,
          status: st,
          httpStatus: st,
          error: res.error || 'Failed to lookup account via Supplementary Provider.',
          errorCode: mappedErrorCode,
          upstreamOutage: st === 504 || st >= 500 || st === 429,
          latencyMs: res.latencyMs || 0,
          contentType: res.contentType || 'application/json',
          endpointTested,
          diagnosticDetail: res.detail,
        };
      }
      const d = res.data;
      const resolvedNickname = (d.nickname || d.characterName || '').trim();
      const hasValidSuppIdentity = Boolean(
        resolvedNickname ||
          (typeof d.level === 'number' && d.level > 0) ||
          (typeof d.primeLevel === 'number' && d.primeLevel > 0) ||
          (typeof d.likes === 'number' && d.likes > 0) ||
          d.brRank ||
          d.csRank ||
          d.guildName ||
          (d.equippedItems && d.equippedItems.length > 0)
      );
      if (!hasValidSuppIdentity) {
        return {
          ok: false,
          status: 502,
          httpStatus: d.httpStatus || 502,
          error: 'أرجع المزوّد التكميلي استجابة فارغة بدون بيانات لاعب صالحة.',
          errorCode: 'PROVIDER_UNAVAILABLE',
          upstreamOutage: true,
          latencyMs: d.latencyMs || 0,
          contentType: d.contentType || 'application/json',
          endpointTested,
          diagnosticDetail: 'EMPTY_RESPONSE: Supplementary payload contained no verifiable player identity.',
        };
      }
      const profile: FreeFireAccountProfile = {
        uid: d.uid,
        nickname: resolvedNickname,
        level: d.level ?? d.primeLevel ?? null,
        exp: d.exp,
        likes: d.likes ?? null,
        region: (d.accountRegion || d.region || region || 'ME') as ApiRegionCode,
        accountRegion: d.accountRegion || d.region,
        banStatus: 'Unknown',
        dataSource: 'live-api',
        checkedAt: new Date().toISOString(),
        avatarUrl: d.avatarUrl,
        bannerUrl: d.bannerUrl,
        characterName: d.characterName,
        characterId: d.characterId,
        equippedSkills: d.equippedSkills,
        petName: d.petName,
        petLevel: d.petLevel,
        petId: d.petId,
        petExp: d.petExp,
        petSkinId: d.petSkinId,
        primeLevel: d.primeLevel,
        primeBannerUrl: d.primeBannerUrl,
        brRank: d.brRank,
        brMaxRank: d.brMaxRank,
        brPoints: d.brPoints,
        csRank: d.csRank,
        csMaxRank: d.csMaxRank,
        csStars: d.csStars,
        guildName: d.guildName,
        guildId: d.guildId,
        guildLevel: d.guildLevel,
        guildMembers: d.guildMembers,
        guildCapacity: d.guildCapacity,
        guildCaptainId: d.guildCaptainId,
        signature: d.signature,
        gender: d.gender,
        accountType: d.accountType,
        veteranLabel: d.veteranLabel,
        isDeleted: d.isDeleted,
        accountCreatedAt: d.createdAt,
        lastLogin: d.lastLoginAt,
        releaseVersion: d.releaseVersion,
        seasonId: d.seasonId,
        creditScore: d.creditScore,
        diamondsSpent: d.diamondsSpent,
        hasBooyahPass: d.hasBooyahPass,
        booyahPassBadges: d.booyahPassBadges,
        passes: d.passes,
        extraFields: d.extraFields,
        equippedItems: d.equippedItems,
        badges: d.badges,
        decorations: d.decorations,
        providerName: cfg.name,
        providerStatus: 'ok',
        fieldSources: {
          ...(resolvedNickname ? { nickname: 'nexff' as const } : {}),
          ...(d.level !== undefined || d.primeLevel !== undefined ? { level: 'nexff' as const } : {}),
          ...(d.likes !== undefined ? { likes: 'nexff' as const } : {}),
        },
      };
      return {
        ok: true,
        profile,
        httpStatus: d.httpStatus || 200,
        contentType: d.contentType || 'application/json',
        latencyMs: d.latencyMs || 100,
        endpointTested,
      };
    },
    testConnection: async (cfg, options) => {
      const nexffDiag = await testNexffConnection(
        getDefaultNexffConfig({
          name: cfg.name,
          installed: true,
          enabled: cfg.enabled,
          baseUrl: cfg.baseUrl,
          endpoint: cfg.endpoint || '/api/freefire/get',
          bannerEndpoint: '/api/banner',
          healthEndpoint: '/api/health',
          timeoutMs: cfg.timeoutMs || 8000,
          cacheTtlSeconds: cfg.cacheTtlSeconds || 300,
          successCount: cfg.successCount || 0,
          errorsTotal: cfg.errorsTotal || 0,
          requestsTotal: cfg.requestsTotal || 0,
          avgLatencyMs: cfg.avgLatencyMs || 0,
        }),
        options
      );
      return {
        ...nexffDiag,
        healthStatus: nexffDiag.ok ? 'healthy' : 'server_error',
      };
    },
    clearCache: () => clearNexffCache(),
  },
  {
    id: 'infoff',
    providerType: 'custom_json',
    matches: (cfg) => cfg.id === INFOFF_PROVIDER_ID,
    lookup: (uid, region, cfg, options) => lookupInfoFfAccount(uid, region, cfg, options),
    testConnection: (cfg, options) => testInfoFfConnection(cfg, options),
    clearCache: () => clearInfoFfCache(),
  },
  {
    id: 'custom-json-rest',
    providerType: 'custom_json',
    matches: () => true,
    lookup: (uid, region, cfg, options) => lookupGenericProviderAccount(uid, region, cfg, options),
    testConnection: (cfg, options) => testGenericProviderConnection(cfg, options),
    clearCache: (providerId) => clearGenericProviderCache(providerId),
  },
];

function resolveProviderAdapter(cfg: StoredApiProviderConfig): FreeFireProviderAdapter {
  return PROVIDER_ADAPTERS.find((adapter) => adapter.matches(cfg)) || PROVIDER_ADAPTERS[PROVIDER_ADAPTERS.length - 1];
}

async function executeSingleProviderLookup(
  uid: string,
  region: ApiRegionCode,
  cfg: StoredApiProviderConfig,
  options: { fetchImpl?: FetchLike; bypassCache?: boolean; timeoutMs?: number } = {}
) {
  const effectiveCfg =
    typeof options.timeoutMs === 'number' && options.timeoutMs > 0
      ? { ...cfg, timeoutMs: options.timeoutMs }
      : cfg;

  // Always preserve the exact requested UID and region across primary and fallback attempts.
  const adapter = resolveProviderAdapter(effectiveCfg);
  return adapter.lookup(uid, region, effectiveCfg, options);
}

function recordProviderTelemetryOnRegistry(
  reg: StoredApiProvidersRegistry,
  providerId: string,
  res: {
    ok: boolean;
    matched?: boolean;
    status?: number;
    httpStatus?: number;
    contentType?: string;
    latencyMs?: number;
    error?: string;
    diagnosticDetail?: string;
    upstreamOutage?: boolean;
    errorCode?: LookupErrorCode;
  }
) {
  const idx = reg.providers.findIndex((p) => p.id === providerId);
  if (idx === -1) return;
  const prov = reg.providers[idx];
  const latency = res.latencyMs ?? 1;
  const total = (prov.requestsTotal ?? 0) + 1;
  const avg = Math.round(
    ((prov.avgLatencyMs ?? 0) * (prov.requestsTotal ?? 0) + latency) / total
  );
  const now = new Date().toISOString();

  const consecutiveFailures = res.ok ? 0 : (prov.consecutiveFailures ?? 0) + 1;
  const httpSt = res.httpStatus ?? (res.ok ? 200 : res.status ?? null);

  // Never permanently disable a provider on a single timeout, 429, or transient outage!
  // Failure isolation and automatic recovery are managed by the per-provider Circuit Breaker
  // (closed -> open -> half_open). Admin retains explicit manual Enable/Disable control.
  if (!res.ok && consecutiveFailures === 3 && prov.status === 'active') {
    appendProviderAlert(reg, {
      providerId: prov.id,
      providerName: prov.name,
      severity: 'warning',
      kind: 'outage',
      message: `تم رصد أخطاء متكررة للمزود "${prov.name}" (HTTP ${httpSt ?? 'ERR'}). سيعزله قاطع الدائرة مؤقتاً ثم يعيد محاولته تلقائياً.`,
      httpStatus: httpSt,
      latencyMs: latency,
    });
  }

  if (httpSt === 504 || res.errorCode === 'TIMEOUT') {
    recordEngineTimeout();
  }

  const classified = classifyProviderHealthStatus({
    ok: res.ok,
    disabled: prov.status === 'disabled' || !prov.enabled,
    httpStatus: httpSt,
    latencyMs: latency,
    error: res.error,
    contentType: res.contentType,
  });

  const nextLastStatus = res.ok
    ? 'ok'
    : res.upstreamOutage
    ? 'error'
    : prov.lastStatus;

  reg.providers[idx] = {
    ...prov,
    status: prov.status,
    enabled: prov.enabled,
    consecutiveFailures,
    timeoutCount: (prov.timeoutCount ?? 0) + (httpSt === 504 || res.errorCode === 'TIMEOUT' ? 1 : 0),
    autoDisabledAt: res.ok ? null : prov.autoDisabledAt ?? null,
    autoDisabledReason: res.ok ? null : prov.autoDisabledReason ?? null,
    lastStatus: nextLastStatus,
    healthStatus: res.ok
      ? classified.healthStatus
      : res.upstreamOutage
      ? classified.healthStatus
      : prov.healthStatus,
    lastError: res.ok ? null : sanitizeProviderErrorText(res.error || prov.lastError),
    lastHttpStatus: httpSt,
    lastContentType: res.contentType ?? prov.lastContentType ?? null,
    lastDiagnosticDetail: res.ok
      ? null
      : sanitizeProviderErrorText(res.diagnosticDetail ?? res.error ?? null),
    requestsTotal: total,
    errorsTotal: res.ok ? prov.errorsTotal ?? 0 : (prov.errorsTotal ?? 0) + 1,
    successCount: res.ok
      ? (prov.successCount ?? 0) + 1
      : prov.successCount ?? 0,
    failedCount: res.ok
      ? prov.failedCount ?? 0
      : (prov.failedCount ?? 0) + 1,
    matchedCount:
      res.ok && res.matched
        ? (prov.matchedCount ?? 0) + 1
        : prov.matchedCount ?? 0,
    lastLatencyMs: latency,
    avgLatencyMs: avg,
    lastSuccessAt: res.ok ? now : prov.lastSuccessAt ?? null,
  };
}

async function executeProviderWithRetries(
  uid: string,
  region: ApiRegionCode,
  cfg: StoredApiProviderConfig,
  options: {
    fetchImpl?: FetchLike;
    bypassCache?: boolean;
    timeoutMs?: number;
    retryCount?: number;
  }
): Promise<{
  result: Awaited<ReturnType<typeof executeSingleProviderLookup>>;
  attempts: ProviderAttemptDiagnostic[];
}> {
  const configuredRetries =
    typeof options.retryCount === 'number'
      ? options.retryCount
      : typeof cfg.retryCount === 'number'
      ? cfg.retryCount
      : 1;
  const maxRetries = Math.min(3, Math.max(0, Math.round(configuredRetries)));
  const maxAttempts = 1 + maxRetries;
  const attempts: ProviderAttemptDiagnostic[] = [];

  let lastResult!: Awaited<ReturnType<typeof executeSingleProviderLookup>>;

  const useLiveGuards = !options.fetchImpl;
  const endpointFallback = `${(cfg.baseUrl || '').replace(/\/+$/, '')}${cfg.endpoint || ''}`;

  // Circuit breaker & per-provider rate-limit guards protect upstream providers during outages/storms.
  if (useLiveGuards) {
    const circuitGate = canAttemptProviderCircuit(cfg.id);
    if (!circuitGate.allowed) {
      const remainSec = Math.max(1, Math.ceil(circuitGate.remainingMs / 1000));
      const blockedRes = {
        ok: false as const,
        status: 503,
        httpStatus: 503,
        contentType: 'none',
        latencyMs: 0,
        endpointTested: endpointFallback,
        error: `تم تخطي المزود (${cfg.name}) مؤقتاً بسبب أعطال متكررة (إعادة المحاولة خلال ${remainSec}s).`,
        errorCode: 'PROVIDER_UNAVAILABLE' as const,
        diagnosticDetail: `Circuit breaker ${circuitGate.state} for ${cfg.id} (${remainSec}s remaining).`,
        upstreamOutage: true,
      };
      attempts.push({
        providerId: cfg.id,
        providerName: cfg.name,
        endpoint: endpointFallback,
        regionRequested: region,
        uidRequested: uid,
        attempt: 1,
        maxAttempts: 1,
        ok: false,
        httpStatus: 503,
        errorCode: 'PROVIDER_UNAVAILABLE',
        providerStatus: 'unavailable',
        latencyMs: 0,
        detail: blockedRes.diagnosticDetail,
      });
      return { result: blockedRes, attempts };
    }

    const rateGate = consumeProviderRateLimit(cfg.id, cfg.rateLimitPerMinute || 30);
    if (!rateGate.allowed) {
      const retrySec = Math.max(1, Math.ceil(rateGate.retryAfterMs / 1000));
      const limitedRes = {
        ok: false as const,
        status: 429,
        httpStatus: 429,
        contentType: 'none',
        latencyMs: 0,
        endpointTested: endpointFallback,
        error: `تم الوصول مؤقتاً إلى حد الطلبات للمزود (${cfg.name}). يرجى الانتظار ${retrySec}s.`,
        errorCode: 'PROVIDER_UNAVAILABLE' as const,
        diagnosticDetail: `Local per-provider rate limit reached (${rateGate.currentCount}/${cfg.rateLimitPerMinute}/min).`,
        upstreamOutage: true,
      };
      attempts.push({
        providerId: cfg.id,
        providerName: cfg.name,
        endpoint: endpointFallback,
        regionRequested: region,
        uidRequested: uid,
        attempt: 1,
        maxAttempts: 1,
        ok: false,
        httpStatus: 429,
        errorCode: 'PROVIDER_UNAVAILABLE',
        providerStatus: 'unavailable',
        latencyMs: 0,
        detail: limitedRes.diagnosticDetail,
      });
      return { result: limitedRes, attempts };
    }
  }

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      lastResult = await withProviderSlot(cfg.id, () =>
        executeSingleProviderLookup(uid, region, cfg, {
          fetchImpl: options.fetchImpl,
          bypassCache: options.bypassCache,
          timeoutMs: options.timeoutMs,
        })
      );
    } catch (err) {
      if (err instanceof ProviderQueueOverloadedError) {
        lastResult = {
          ok: false,
          status: 429,
          httpStatus: 429,
          contentType: 'none',
          latencyMs: 0,
          endpointTested: endpointFallback,
          error: err.message,
          errorCode: 'PROVIDER_UNAVAILABLE',
          diagnosticDetail: err.message,
          upstreamOutage: true,
        };
      } else {
        const msg = err instanceof Error ? err.message : 'Unexpected provider execution error';
        lastResult = {
          ok: false,
          status: 502,
          httpStatus: 502,
          contentType: 'none',
          latencyMs: 0,
          endpointTested: endpointFallback,
          error: msg,
          errorCode: 'PROVIDER_UNAVAILABLE',
          diagnosticDetail: msg,
          upstreamOutage: true,
        };
      }
    }

    const errCode: LookupErrorCode | undefined = lastResult.ok
      ? undefined
      : lastResult.errorCode || 'PROVIDER_UNAVAILABLE';

    attempts.push({
      providerId: cfg.id,
      providerName: cfg.name,
      endpoint: lastResult.endpointTested || endpointFallback,
      regionRequested: region,
      uidRequested: uid,
      attempt,
      maxAttempts,
      ok: lastResult.ok,
      httpStatus: lastResult.ok ? lastResult.httpStatus : lastResult.status,
      errorCode: errCode,
      providerStatus: lastResult.ok
        ? 'ok'
        : mapErrorCodeToProviderStatus(errCode || 'PROVIDER_UNAVAILABLE'),
      latencyMs: lastResult.latencyMs ?? 1,
      detail: lastResult.ok
        ? 'OK'
        : sanitizeProviderErrorText(lastResult.diagnosticDetail || lastResult.error),
    });

    if (lastResult.ok) {
      if (useLiveGuards) {
        recordProviderCircuitOutcome(cfg.id, { ok: true });
      }
      return { result: lastResult, attempts };
    }

    if (useLiveGuards) {
      recordProviderCircuitOutcome(cfg.id, {
        ok: false,
        httpStatus: lastResult.httpStatus ?? lastResult.status,
        errorCode: errCode,
        reason: lastResult.error,
        upstreamOutage: lastResult.upstreamOutage,
      });
    }

    // Never retry auth failures (401/403), invalid UID, missing account (404), or client errors (400).
    if (isNonRetryableProviderFailure(lastResult) || attempt >= maxAttempts) {
      break;
    }

    const isRetryable =
      errCode === 'PROVIDER_UNAVAILABLE' || errCode === 'TIMEOUT';
    if (!isRetryable) {
      break;
    }

    const backoffMs = options.fetchImpl ? 15 : Math.min(300, 120 * attempt);
    await new Promise((resolve) => setTimeout(resolve, backoffMs));
  }

  return { result: lastResult, attempts };
}

function buildFallbackCandidates(
  reg: StoredApiProvidersRegistry,
  activeCfg: StoredApiProviderConfig,
  region: ApiRegionCode
): StoredApiProviderConfig[] {
  const candidates: StoredApiProviderConfig[] = [];
  const seen = new Set<string>([activeCfg.id]);

  // 1. Explicitly configured fallback provider always goes first
  if (reg.fallbackProviderId) {
    const explicitFb = reg.providers.find(
      (p) =>
        p.id === reg.fallbackProviderId &&
        !seen.has(p.id) &&
        isConfigValidAndEnabled(p)
    );
    if (explicitFb) {
      seen.add(explicitFb.id);
      candidates.push(explicitFb);
    }
  }

  // 2. Remaining enabled providers (skip providers marked failed in Admin tests unless circuit cooldown elapsed)
  const others = reg.providers.filter((p) => {
    if (seen.has(p.id) || !isConfigValidAndEnabled(p)) return false;
    if (p.lastStatus === 'error') {
      const snap = getProviderCircuitSnapshot(p.id);
      return snap.circuitState === 'half_open';
    }
    return true;
  });

  // Prioritize providers that explicitly support the requested region, then admin-defined priority order, then health
  others.sort((a, b) => {
    const aSupports = a.supportedRegions?.includes(region) ? 1 : 0;
    const bSupports = b.supportedRegions?.includes(region) ? 1 : 0;
    if (aSupports !== bSupports) return bSupports - aSupports;
    const aPrio = typeof a.priority === 'number' ? a.priority : 999;
    const bPrio = typeof b.priority === 'number' ? b.priority : 999;
    if (aPrio !== bPrio) return aPrio - bPrio;
    const aHealthy = a.lastStatus === 'ok' ? 1 : 0;
    const bHealthy = b.lastStatus === 'ok' ? 1 : 0;
    return bHealthy - aHealthy;
  });

  for (const prov of others) {
    seen.add(prov.id);
    candidates.push(prov);
  }

  return candidates;
}

function isPlaceholderName(name?: string): boolean {
  if (!name) return true;
  return /^(avatar|banner|outfit|weapon|pet|badge|pin|headgear|mask|face paint|bottom|shoes|item)\s*#\d+$/i.test(
    name.trim()
  );
}

function recordMobileVersoTelemetryOnRegistry(
  reg: StoredApiProvidersRegistry,
  outcome: {
    ok: boolean;
    httpStatus?: number;
    contentType?: string;
    latencyMs?: number;
    error?: string;
    detail?: string;
    accessPolicyStatus?: MobileVersoSupplementaryConfig['accessPolicyStatus'];
  }
) {
  const cur = getDefaultMobileVersoConfig(reg.supplementaryMobileVerso);
  const latency = outcome.latencyMs ?? 1;
  const total = (cur.requestsTotal ?? 0) + 1;
  const avg = Math.round(((cur.avgLatencyMs ?? 0) * (cur.requestsTotal ?? 0) + latency) / total);
  const now = new Date().toISOString();

  reg.supplementaryMobileVerso = {
    ...cur,
    lastStatus: outcome.ok ? 'ok' : 'error',
    accessPolicyStatus: outcome.accessPolicyStatus ?? (outcome.ok ? 'allowed' : cur.accessPolicyStatus),
    lastError: outcome.ok ? null : outcome.error || cur.lastError,
    lastHttpStatus: outcome.httpStatus ?? (outcome.ok ? 200 : cur.lastHttpStatus),
    lastContentType: outcome.contentType ?? cur.lastContentType ?? null,
    lastDiagnosticDetail: outcome.ok ? null : outcome.detail ?? outcome.error ?? null,
    lastLookupOk: outcome.ok,
    lastSyncAt: outcome.ok ? now : cur.lastSyncAt,
    requestsTotal: total,
    errorsTotal: outcome.ok ? cur.errorsTotal ?? 0 : (cur.errorsTotal ?? 0) + 1,
    successCount: outcome.ok ? (cur.successCount ?? 0) + 1 : cur.successCount ?? 0,
    failedCount: outcome.ok ? cur.failedCount ?? 0 : (cur.failedCount ?? 0) + 1,
    lastLatencyMs: latency,
    avgLatencyMs: avg,
    lastSuccessAt: outcome.ok ? now : cur.lastSuccessAt ?? null,
    updatedAt: now,
  };
}

function recordNexffTelemetryOnRegistry(
  reg: StoredApiProvidersRegistry,
  outcome: {
    ok: boolean;
    httpStatus?: number;
    contentType?: string;
    latencyMs?: number;
    error?: string;
    detail?: string;
  }
) {
  const cur = getDefaultNexffConfig(reg.supplementaryNexff);
  const latency = outcome.latencyMs ?? 1;
  const total = (cur.requestsTotal ?? 0) + 1;
  const avg = Math.round(((cur.avgLatencyMs ?? 0) * (cur.requestsTotal ?? 0) + latency) / total);
  const now = new Date().toISOString();

  reg.supplementaryNexff = {
    ...cur,
    lastStatus: outcome.ok ? 'ok' : 'error',
    lookupStatus: outcome.ok ? 'ok' : outcome.httpStatus === 504 ? 'timeout' : 'error',
    cooldownUntil: getNexffCooldownUntilIso(),
    lastError: outcome.ok ? null : outcome.error || cur.lastError,
    lastHttpStatus: outcome.httpStatus ?? (outcome.ok ? 200 : cur.lastHttpStatus),
    lastContentType: outcome.contentType ?? cur.lastContentType ?? null,
    lastDiagnosticDetail: outcome.ok ? null : outcome.detail ?? outcome.error ?? null,
    lastSyncAt: outcome.ok ? now : cur.lastSyncAt ?? null,
    requestsTotal: total,
    errorsTotal: outcome.ok ? cur.errorsTotal ?? 0 : (cur.errorsTotal ?? 0) + 1,
    successCount: outcome.ok ? (cur.successCount ?? 0) + 1 : cur.successCount ?? 0,
    failedCount: outcome.ok ? cur.failedCount ?? 0 : (cur.failedCount ?? 0) + 1,
    lastLatencyMs: latency,
    avgLatencyMs: avg,
    lastSuccessAt: outcome.ok ? now : cur.lastSuccessAt ?? null,
    updatedAt: now,
  };
}

async function applySmartSupplementaryEnrichment(
  profile: FreeFireAccountProfile,
  reg: StoredApiProvidersRegistry,
  cleanUid: string,
  cleanRegion: ApiRegionCode,
  primaryLabel: 'auraffx' | 'primary' | 'fallback',
  options: {
    fetchImpl?: FetchLike;
    imageProbeImpl?: ImageProbeFn;
    skipImageLiveProbe?: boolean;
    bypassCache?: boolean;
    telemetryHooks?: Array<(target: StoredApiProvidersRegistry) => void>;
  }
): Promise<FreeFireAccountProfile> {
  const recordMv = (outcome: Parameters<typeof recordMobileVersoTelemetryOnRegistry>[1]) => {
    if (options.telemetryHooks) {
      options.telemetryHooks.push((target) => recordMobileVersoTelemetryOnRegistry(target, outcome));
    } else {
      recordMobileVersoTelemetryOnRegistry(reg, outcome);
    }
  };
  const recordNexff = (outcome: Parameters<typeof recordNexffTelemetryOnRegistry>[1]) => {
    if (options.telemetryHooks) {
      options.telemetryHooks.push((target) => recordNexffTelemetryOnRegistry(target, outcome));
    } else {
      recordNexffTelemetryOnRegistry(reg, outcome);
    }
  };
  const skipImageLiveProbe =
    options.skipImageLiveProbe ?? Boolean(options.fetchImpl && !options.imageProbeImpl);

  // Step 1 (Priority 1): Verify primary AuraFFX avatar, banner & equipped item CDN URLs
  let enriched = await enrichPrimaryProfileImages(profile, {
    imageProbeImpl: options.imageProbeImpl,
    skipImageLiveProbe,
  });

  // Step 2 (Priority 2): MobileVerso supplementary provider (independent, optional, removable)
  const mvCfg = reg.supplementaryMobileVerso;
  if (mvCfg && mvCfg.installed && mvCfg.enabled) {
    const needsMvEnrichment =
      !enriched.avatarUrl ||
      !enriched.bannerUrl ||
      !enriched.brStatistics ||
      enriched.brStatistics.length === 0 ||
      !enriched.csStatistics ||
      !enriched.emotes ||
      enriched.emotes.length === 0 ||
      !enriched.accountCreatedAt ||
      !enriched.lastLogin ||
      !enriched.guildCaptainId ||
      (enriched.equippedItems || []).some((it) => isPlaceholderName(it.name) || !it.imageUrl);

    if (needsMvEnrichment) {
      try {
        const effectiveMvCfg = options.fetchImpl
          ? mvCfg
          : { ...mvCfg, timeoutMs: Math.min(mvCfg.timeoutMs || 3000, 3000) };
        const mvProvider = new MobileVersoProvider(effectiveMvCfg, {
          fetchImpl: options.fetchImpl,
          imageProbeImpl: options.imageProbeImpl,
        });
        const mvRes = await mvProvider.lookup(cleanUid, cleanRegion, {
          bypassCache: options.bypassCache,
        });
        if (mvRes.ok) {
          recordMv({
            ok: true,
            httpStatus: mvRes.data.httpStatus,
            contentType: mvRes.data.contentType,
            latencyMs: mvRes.data.latencyMs,
            accessPolicyStatus: 'allowed',
          });
          enriched = mergeMobileVersoIntoProfile(enriched, mvRes.data, primaryLabel);
        } else {
          recordMv({
            ok: false,
            httpStatus: mvRes.status,
            contentType: mvRes.contentType,
            latencyMs: mvRes.latencyMs,
            error: mvRes.error,
            detail: mvRes.detail,
            accessPolicyStatus: mvRes.accessPolicyStatus,
          });
        }
      } catch (err) {
        recordMv({
          ok: false,
          httpStatus: 503,
          contentType: 'none',
          latencyMs: 1,
          error: err instanceof Error ? err.message : 'MobileVerso enrichment error',
          detail: err instanceof Error ? err.message : 'Unexpected MobileVerso failure',
        });
      }
    }
  }

  // Step 3 (Priority 3): NexFF optional supplementary provider (never blocks AuraFFX or MobileVerso)
  const nexffCfg = reg.supplementaryNexff;
  if (!nexffCfg || !nexffCfg.installed || !nexffCfg.enabled) {
    return enriched;
  }

  const needsNexffEnrichment =
    !enriched.avatarUrl ||
    !enriched.bannerUrl ||
    !enriched.characterName ||
    enriched.primeLevel === undefined ||
    !enriched.primeBannerUrl ||
    !(enriched.equippedItems && enriched.equippedItems.length > 0) ||
    !enriched.badges ||
    enriched.badges.length === 0 ||
    !enriched.decorations ||
    enriched.decorations.length === 0 ||
    (enriched.equippedItems || []).some(
      (it) => isPlaceholderName(it.name) || !it.imageUrl
    );

  if (!needsNexffEnrichment) {
    return enriched;
  }

  const regionResolution = resolveNexffRegion(
    cleanRegion,
    enriched.accountRegion || enriched.region
  );
  const effectiveRegion = regionResolution.region;

  try {
    const effectiveNexffCfg = options.fetchImpl
      ? nexffCfg
      : { ...nexffCfg, timeoutMs: Math.min(nexffCfg.timeoutMs || 2500, 2500) };
    const nexffRes = await fetchNexffSupplementaryData(
      cleanUid,
      effectiveRegion,
      effectiveNexffCfg,
      {
        fetchImpl: options.fetchImpl,
        imageProbeImpl: options.imageProbeImpl,
        bypassCache: options.bypassCache,
        needsMedia: !enriched.avatarUrl || !enriched.bannerUrl,
        skipImageLiveProbe,
      }
    );

    if (nexffRes.ok) {
      recordNexff({
        ok: true,
        httpStatus: nexffRes.data.httpStatus,
        contentType: nexffRes.data.contentType,
        latencyMs: nexffRes.data.latencyMs,
      });
      enriched = mergeNexffIntoProfile(enriched, nexffRes.data, primaryLabel);
    } else {
      recordNexff({
        ok: false,
        httpStatus: nexffRes.status,
        contentType: nexffRes.contentType,
        latencyMs: nexffRes.latencyMs,
        error: nexffRes.error,
        detail: nexffRes.detail,
      });
    }
  } catch (err) {
    recordNexff({
      ok: false,
      httpStatus: 503,
      contentType: 'none',
      latencyMs: 1,
      error: err instanceof Error ? err.message : 'NexFF enrichment error',
      detail: err instanceof Error ? err.message : 'Unexpected NexFF failure',
    });
  }

  return enriched;
}

function hydratePartialMediaUrls(profile: FreeFireAccountProfile): FreeFireAccountProfile {
  let bannerUrl =
    profile.bannerUrl && isSafeDisplayImageUrl(profile.bannerUrl)
      ? profile.bannerUrl
      : undefined;
  let avatarUrl =
    profile.avatarUrl && isSafeDisplayImageUrl(profile.avatarUrl)
      ? profile.avatarUrl
      : undefined;

  const pRec = profile as unknown as Record<string, unknown>;
  if (!bannerUrl) {
    const rawBnId =
      (typeof pRec.bannerId === 'string' || typeof pRec.bannerId === 'number'
        ? String(pRec.bannerId).trim()
        : '') ||
      (profile.equippedItems || []).find((it) => /banner|بانر/i.test(it.category))?.id ||
      (profile.decorations || []).find((d) => /banner|بانر/i.test(d.category))?.id ||
      '';
    if (/^\d{4,12}$/.test(rawBnId)) {
      bannerUrl = buildCandidateCdnUrlsForItemId(rawBnId, 'banner')[0];
    }
  }
  if (!avatarUrl) {
    const rawAvId =
      (typeof pRec.avatarId === 'string' || typeof pRec.avatarId === 'number'
        ? String(pRec.avatarId).trim()
        : '') ||
      (profile.equippedItems || []).find((it) => /avatar|أفاتار/i.test(it.category))?.id ||
      (profile.decorations || []).find((d) => /avatar|أفاتار/i.test(d.category))?.id ||
      '';
    if (/^\d{4,12}$/.test(rawAvId)) {
      avatarUrl = buildCandidateCdnUrlsForItemId(rawAvId, 'avatar')[0];
    }
  }

  return {
    ...profile,
    bannerUrl,
    avatarUrl,
  };
}

function hydrateProfileTimestamps(profile: FreeFireAccountProfile): FreeFireAccountProfile {
  let next = profile;
  const createdTs = profile.accountCreatedAt ? parseExactTimestamp(profile.accountCreatedAt) : undefined;
  const loginTs = profile.lastLogin ? parseExactTimestamp(profile.lastLogin) : undefined;

  if (createdTs) {
    next = {
      ...next,
      accountCreatedAt: createdTs.iso,
      accountCreatedDate: next.accountCreatedDate || createdTs.date,
      accountCreatedTime: createdTs.time ? next.accountCreatedTime || createdTs.time : undefined,
      accountCreatedTimezone: next.accountCreatedTimezone || createdTs.timezone,
      accountCreatedYear: next.accountCreatedYear ?? new Date(createdTs.iso).getUTCFullYear(),
    };
  }
  if (loginTs) {
    next = {
      ...next,
      lastLogin: loginTs.iso,
      lastLoginDate: next.lastLoginDate || loginTs.date,
      lastLoginTime: loginTs.time ? next.lastLoginTime || loginTs.time : undefined,
      lastLoginTimezone: next.lastLoginTimezone || loginTs.timezone,
    };
  }
  // Compute accountAge exclusively from accountCreatedAt — NEVER from checkedAt
  if (next.accountCreatedAt && !next.accountAge) {
    const computedAge = computeExactAccountAge(next.accountCreatedAt);
    if (computedAge) {
      next = { ...next, accountAge: computedAge };
    }
  }
  return next;
}

async function tryNexffAccountFallback(
  uid: string,
  region: ApiRegionCode,
  reg: StoredApiProvidersRegistry,
  options: {
    fetchImpl?: FetchLike;
    imageProbeImpl?: ImageProbeFn;
    bypassCache?: boolean;
    timeoutMs?: number;
  } = {}
): Promise<
  | { ok: true; profile: FreeFireAccountProfile; httpStatus: number; contentType: string; latencyMs: number }
  | { ok: false; httpStatus: number; error: string; detail: string; latencyMs: number }
  | null
> {
  const cfg = getDefaultNexffConfig(reg.supplementaryNexff);
  if (!cfg.installed || !cfg.enabled) return null;

  const started = Date.now();
  const effectiveRegion = resolveNexffRegion(
    region,
    region
  ).region;
  const result = await fetchNexffSupplementaryData(uid, effectiveRegion, {
    ...cfg,
    timeoutMs: Math.min(
      Math.max(1500, options.timeoutMs ?? cfg.timeoutMs ?? 5500),
      cfg.timeoutMs || 5500,
      8000
    ),
  }, {
    fetchImpl: options.fetchImpl,
    imageProbeImpl: options.imageProbeImpl,
    bypassCache: options.bypassCache,
    needsMedia: true,
    skipImageLiveProbe: Boolean(options.fetchImpl && !options.imageProbeImpl),
  });

  if (!result.ok) {
    const failure = {
      ok: false as const,
      httpStatus: result.status,
      error: result.error,
      detail: result.detail,
      latencyMs: result.latencyMs || Math.max(1, Date.now() - started),
    };
    recordNexffTelemetryOnRegistry(reg, {
      ok: false,
      httpStatus: failure.httpStatus,
      contentType: result.contentType,
      latencyMs: failure.latencyMs,
      error: failure.error,
      detail: failure.detail,
    });
    return failure;
  }

  const d = result.data;
  const returnedUid = String(d.uid || '').trim();
  const nickname = String(d.nickname || d.characterName || '').trim();
  const hasVerifiedIdentity = Boolean(
    returnedUid === uid &&
    (nickname ||
      (typeof d.level === 'number' && d.level > 0) ||
      (typeof d.likes === 'number' && d.likes >= 0) ||
      d.brRank || d.csRank || d.guildName ||
      (Array.isArray(d.equippedItems) && d.equippedItems.length > 0))
  );

  if (!hasVerifiedIdentity) {
    const failure = {
      ok: false as const,
      httpStatus: 502,
      error: 'NexFF لم يُرجع هوية حساب موثوقة مطابقة للـ UID المطلوب.',
      detail: 'NexFF fallback payload failed UID and identity validation.',
      latencyMs: d.latencyMs || Math.max(1, Date.now() - started),
    };
    recordNexffTelemetryOnRegistry(reg, {
      ok: false,
      httpStatus: failure.httpStatus,
      contentType: d.contentType,
      latencyMs: failure.latencyMs,
      error: failure.error,
      detail: failure.detail,
    });
    return failure;
  }

  const profile: FreeFireAccountProfile = {
    uid,
    nickname,
    level: d.level ?? d.primeLevel ?? null,
    exp: d.exp,
    likes: d.likes ?? null,
    region: (d.accountRegion || d.region || effectiveRegion) as ApiRegionCode,
    accountRegion: d.accountRegion || d.region,
    banStatus: 'Unknown',
    dataSource: 'live-api',
    checkedAt: new Date().toISOString(),
    avatarUrl: d.avatarUrl,
    bannerUrl: d.bannerUrl,
    characterName: d.characterName,
    characterId: d.characterId,
    equippedSkills: d.equippedSkills,
    petName: d.petName,
    petLevel: d.petLevel,
    petId: d.petId,
    petExp: d.petExp,
    petSkinId: d.petSkinId,
    primeLevel: d.primeLevel,
    primeBannerUrl: d.primeBannerUrl,
    brRank: d.brRank,
    brMaxRank: d.brMaxRank,
    brPoints: d.brPoints,
    csRank: d.csRank,
    csMaxRank: d.csMaxRank,
    csStars: d.csStars,
    guildName: d.guildName,
    guildId: d.guildId,
    guildLevel: d.guildLevel,
    guildMembers: d.guildMembers,
    guildCapacity: d.guildCapacity,
    guildCaptainId: d.guildCaptainId,
    signature: d.signature,
    gender: d.gender,
    accountType: d.accountType,
    veteranLabel: d.veteranLabel,
    isDeleted: d.isDeleted,
    accountCreatedAt: d.createdAt,
    lastLogin: d.lastLoginAt,
    releaseVersion: d.releaseVersion,
    seasonId: d.seasonId,
    creditScore: d.creditScore,
    diamondsSpent: d.diamondsSpent,
    hasBooyahPass: d.hasBooyahPass,
    booyahPassBadges: d.booyahPassBadges,
    passes: d.passes,
    extraFields: d.extraFields,
    equippedItems: d.equippedItems,
    badges: d.badges,
    decorations: d.decorations,
    providerName: cfg.name,
    providerStatus: 'ok',
    fieldSources: {
      ...(nickname ? { nickname: 'nexff' as const } : {}),
      ...(d.level !== undefined || d.primeLevel !== undefined ? { level: 'nexff' as const } : {}),
      ...(d.likes !== undefined ? { likes: 'nexff' as const } : {}),
    },
  };

  recordNexffTelemetryOnRegistry(reg, {
    ok: true,
    httpStatus: d.httpStatus || 200,
    contentType: d.contentType,
    latencyMs: d.latencyMs || Math.max(1, Date.now() - started),
  });

  return {
    ok: true,
    profile: hydrateProfileTimestamps(hydratePartialMediaUrls(profile)),
    httpStatus: d.httpStatus || 200,
    contentType: d.contentType || 'application/json',
    latencyMs: d.latencyMs || Math.max(1, Date.now() - started),
  };
}

export async function lookupFreeFireAccount(
  uid: string,
  region: ApiRegionCode,
  options: {
    fetchImpl?: FetchLike;
    imageProbeImpl?: ImageProbeFn;
    skipImageLiveProbe?: boolean;
    onProgress?: (
      stage:
        | 'initializing'
        | 'connecting'
        | 'fetching'
        | 'aggregating'
        | 'validating'
        | 'processing'
    ) => void;
    onPartialResult?: (event: {
      profile: FreeFireAccountProfile;
      isInitial: boolean;
      confidenceScore: number;
      confidenceLevel: 'high' | 'medium' | 'low';
    }) => void;
    timeoutMs?: number;
    windowTimeoutMs?: number;
    retryCount?: number;
    bypassCache?: boolean;
    useCache?: boolean;
    requestPath?: string;
  } = {}
): Promise<
  | {
      ok: true;
      profile: FreeFireAccountProfile;
      httpStatus?: number;
      contentType?: string;
      latencyMs?: number;
      usedFallback?: boolean;
      cached?: boolean;
      cachedAt?: string;
      providerStatus: ProviderStatusType;
      providerDiagnostics: LookupProviderDiagnostics;
    }
  | {
      ok: false;
      status: number;
      error: string;
      errorCode: LookupErrorCode;
      providerStatus: ProviderStatusType;
      providerDiagnostics: LookupProviderDiagnostics;
      httpStatus?: number;
      contentType?: string;
      diagnosticDetail?: string;
      latencyMs?: number;
    }
> {
  const cleanUid = String(uid || '').trim();
  const cleanRegion = String(region || 'AUTO').trim().toUpperCase() as ApiRegionCode;
  const reg = await loadRegistry();

  const startedAt = Date.now();
  const allAttempts: ProviderAttemptDiagnostic[] = [];
  options.onProgress?.('initializing');

  if (!/^\d{6,12}$/.test(cleanUid)) {
    const diagnostics: LookupProviderDiagnostics = {
      requestedUid: cleanUid,
      requestedRegion: cleanRegion,
      providerStatus: 'invalid_uid',
      aggregationMode: 'parallel_aggregate',
      usedFallback: false,
      errorCode: 'INVALID_UID',
      totalAttempts: 0,
      totalLatencyMs: 0,
      attempts: [],
    };
    return {
      ok: false,
      status: 400,
      httpStatus: 400,
      contentType: 'application/json',
      latencyMs: 0,
      error: 'أدخل معرف Free Fire UID صحيح (6 إلى 12 رقماً).',
      errorCode: 'INVALID_UID',
      providerStatus: 'invalid_uid',
      providerDiagnostics: diagnostics,
      diagnosticDetail: `Invalid UID format: "${cleanUid}".`,
    };
  }

  const useLiveGuards = !options.fetchImpl;
  const { eligible: eligibleProviders, skipped } = selectEligibleParallelProviders(
    reg,
    cleanRegion,
    { useLiveGuards }
  );

  if (eligibleProviders.length === 0) {
    const nexffFallback = await tryNexffAccountFallback(cleanUid, cleanRegion, reg, options);
    if (nexffFallback?.ok) {
      await persistRegistry(reg).catch(() => {});
      const diagnostics: LookupProviderDiagnostics = {
        requestedUid: cleanUid,
        requestedRegion: cleanRegion,
        providerStatus: 'ok',
        aggregationMode: 'parallel_aggregate',
        servedByProviderId: NEXFF_SUPPLEMENTARY_ID,
        servedByProviderName: getDefaultNexffConfig(reg.supplementaryNexff).name,
        providersAttempted: 1,
        providersSucceeded: [NEXFF_SUPPLEMENTARY_ID],
        providersMatched: [NEXFF_SUPPLEMENTARY_ID],
        confidenceScore: 65,
        confidenceLevel: 'medium',
        usedFallback: true,
        totalAttempts: 1,
        totalLatencyMs: nexffFallback.latencyMs,
        attempts: [],
      };
      return {
        ok: true as const,
        profile: {
          ...nexffFallback.profile,
          confidenceScore: 65,
          confidenceLevel: 'medium' as const,
          providersMatchedCount: 1,
          providerName: getDefaultNexffConfig(reg.supplementaryNexff).name,
          providerStatus: 'ok' as ProviderStatusType,
          providerDiagnostics: diagnostics,
        },
        httpStatus: nexffFallback.httpStatus,
        contentType: nexffFallback.contentType,
        latencyMs: nexffFallback.latencyMs,
        usedFallback: true,
        cached: false,
        providerStatus: 'ok',
        providerDiagnostics: diagnostics,
      };
    }
    await persistRegistry(reg).catch(() => {});
    const diagnostics: LookupProviderDiagnostics = {
      requestedUid: cleanUid,
      requestedRegion: cleanRegion,
      providerStatus: 'disabled',
      aggregationMode: 'parallel_aggregate',
      usedFallback: false,
      errorCode: 'PROVIDER_UNAVAILABLE',
      providersAttempted: nexffFallback ? 1 : 0,
      totalAttempts: nexffFallback ? 1 : 0,
      totalLatencyMs: nexffFallback?.latencyMs ?? 0,
      attempts: [],
    };
    return {
      ok: false,
      status: nexffFallback?.httpStatus || 503,
      httpStatus: nexffFallback?.httpStatus || 503,
      contentType: 'application/json',
      latencyMs: nexffFallback?.latencyMs ?? 0,
      error: nexffFallback?.error || 'خدمة فحص حسابات Free Fire غير متاحة حالياً. يرجى المحاولة لاحقاً.',
      errorCode: 'PROVIDER_UNAVAILABLE',
      providerStatus: 'disabled',
      providerDiagnostics: diagnostics,
      diagnosticDetail: nexffFallback?.detail || `No eligible Free Fire providers (${skipped.map((s) => `${s.providerId}:${s.reason}`).join(', ') || 'NONE_ENABLED'}).`,
    };
  }

  const shouldUseCache =
    options.useCache ?? (!options.fetchImpl && !options.bypassCache);

  if (shouldUseCache) {
    const cachedHit = getCachedLookupResult(cleanUid, cleanRegion);
    if (cachedHit) {
      recordEngineCacheHit();
      options.onProgress?.('connecting');
      options.onProgress?.('fetching');
      options.onProgress?.('aggregating');
      options.onProgress?.('validating');
      return cachedHit;
    }
    recordEngineCacheMiss();
  }

  const runLookupFlow = async () => {
    const telemetryHooks: Array<(target: StoredApiProvidersRegistry) => void> = [];
    const perProviderResults = new Map<
      string,
      {
        ok: boolean;
        httpStatus?: number;
        contentType?: string;
        latencyMs: number;
        error?: string;
        diagnosticDetail?: string;
        errorCode?: LookupErrorCode;
        upstreamOutage?: boolean;
      }
    >();

    options.onProgress?.('connecting');
    options.onProgress?.('fetching');

    const effectiveWindowMs =
      options.windowTimeoutMs ?? (options.fetchImpl ? 10_000 : 12_000);

    const aggResult = await aggregateFreeFireProviders({
      uid: cleanUid,
      region: cleanRegion,
      providers: eligibleProviders,
      timeoutMs: options.timeoutMs,
      windowTimeoutMs: effectiveWindowMs,
      onPartialResult: options.onPartialResult
        ? (partialProfile, meta, isInitial) => {
            const hydratedPartial = hydratePartialMediaUrls(
              hydrateProfileTimestamps({
                ...(partialProfile as FreeFireAccountProfile),
                uid: cleanUid,
                dataSource: 'live-api',
                checkedAt: new Date().toISOString(),
              })
            );
            options.onPartialResult?.({
              profile: hydratedPartial,
              isInitial,
              confidenceScore: meta.confidenceScore,
              confidenceLevel: meta.confidenceLevel,
            });
          }
        : undefined,
      executeOne: async (prov, regionToSend) => {
        const effectiveRegion = (regionToSend || 'AUTO') as ApiRegionCode;
        const exec = await executeProviderWithRetries(cleanUid, effectiveRegion, prov, {
          fetchImpl: options.fetchImpl,
          bypassCache: options.bypassCache,
          timeoutMs: options.timeoutMs,
          retryCount: options.retryCount ?? 1,
        });
        allAttempts.push(...exec.attempts);
        const r = exec.result;
        const latencyMs = r.latencyMs ?? Math.max(1, Date.now() - startedAt);
        perProviderResults.set(prov.id, {
          ok: r.ok,
          httpStatus: r.httpStatus ?? (r.ok ? 200 : r.status),
          contentType: r.contentType,
          latencyMs,
          error: r.ok ? undefined : r.error,
          diagnosticDetail: r.ok ? undefined : r.diagnosticDetail,
          errorCode: r.ok ? undefined : r.errorCode,
          upstreamOutage: r.ok ? false : r.upstreamOutage,
        });

        if (r.ok) {
          return {
            ok: true,
            data: r.profile,
            httpStatus: r.httpStatus ?? 200,
            latencyMs,
          };
        }
        return {
          ok: false,
          errorCode: r.errorCode,
          httpStatus: r.httpStatus ?? r.status,
          latencyMs,
          error: r.error,
        };
      },
    });

    options.onProgress?.('aggregating');

    const matchedIds = new Set(aggResult.meta.matchedProviderIds || []);
    const succeededIds = new Set(aggResult.meta.providersSucceeded.map((s) => s.providerId));

    // Record telemetry & matchedCount for every attempted provider
    for (const prov of eligibleProviders) {
      const outcome = perProviderResults.get(prov.id);
      if (!outcome) continue;
      const isValidAndSucceeded = succeededIds.has(prov.id);
      const isMatched = matchedIds.has(prov.id);
      telemetryHooks.push((target) =>
        recordProviderTelemetryOnRegistry(target, prov.id, {
          ok: outcome.ok && isValidAndSucceeded,
          matched: isMatched,
          httpStatus: outcome.httpStatus,
          contentType: outcome.contentType,
          latencyMs: outcome.latencyMs,
          error: outcome.error ?? (!isValidAndSucceeded && outcome.ok ? 'Response failed content validation' : undefined),
          diagnosticDetail: outcome.diagnosticDetail,
          errorCode: outcome.errorCode,
          upstreamOutage: outcome.upstreamOutage,
        })
      );
    }

    if (aggResult.ok && aggResult.profile) {
      let mergedProfile: FreeFireAccountProfile = {
        ...(aggResult.profile as FreeFireAccountProfile),
        uid: cleanUid,
        dataSource: 'live-api',
        checkedAt: new Date().toISOString(),
        confidenceScore: aggResult.meta.confidenceScore,
        confidenceLevel: aggResult.meta.confidenceLevel,
        providersMatchedCount: matchedIds.size,
      };

      // Run optional supplementary enrichment only when fields are still missing
      mergedProfile = await applySmartSupplementaryEnrichment(
        mergedProfile,
        reg,
        cleanUid,
        cleanRegion,
        'primary',
        { ...options, telemetryHooks }
      );
      options.onProgress?.('validating');
      const hydratedProfile = hydrateProfileTimestamps(mergedProfile);

      // Log failed sibling providers without penalizing the unified result
      for (const fail of aggResult.meta.providersFailed) {
        if (fail.errorCode === 'INVALID_UID' || fail.errorCode === 'ACCOUNT_NOT_FOUND' || fail.errorCode === 'REGION_UNSUPPORTED') continue;
        const prov = eligibleProviders.find((p) => p.id === fail.providerId);
        if (!prov) continue;
        const fClass = classifyProviderHealthStatus({
          ok: false,
          httpStatus: fail.httpStatus || 500,
          latencyMs: fail.latencyMs,
          error: fail.error,
        });
        telemetryHooks.push((target) =>
          appendFailureLog(target, {
            path: options.requestPath || '/api/freefire/check-account',
            endpoint: `${prov.baseUrl}${prov.endpoint || ''}`,
            providerId: prov.id,
            providerName: prov.name,
            httpStatus: fail.httpStatus || 500,
            errorCode: (fail.errorCode as LookupErrorCode) || 'PROVIDER_UNAVAILABLE',
            healthStatus: fClass.healthStatus,
            errorMessage: fail.error,
            latencyMs: fail.latencyMs,
            failureCount: Math.max(1, getProviderCircuitSnapshot(prov.id).consecutiveFailures || (prov.failedCount ?? 0) + 1),
            occurrenceCount: 1,
            usedFallback: false,
            region: cleanRegion,
            uidMasked: maskUidForLog(cleanUid),
            source: 'lookup',
          })
        );
      }

      await persistLookupTelemetryHooks(reg, telemetryHooks).catch(() => {});

      const statusVal: ProviderStatusType =
        aggResult.meta.providersFailed.length > 0 && aggResult.meta.providersSucceeded.length > 0
          ? 'ok'
          : 'ok';
      const firstWinner = aggResult.meta.providersSucceeded[0];
      const diagnostics: LookupProviderDiagnostics = {
        requestedUid: cleanUid,
        requestedRegion: cleanRegion,
        providerStatus: statusVal,
        aggregationMode: 'parallel_aggregate',
        servedByProviderId: firstWinner?.providerId,
        servedByProviderName: firstWinner?.providerName,
        providersAttempted: aggResult.meta.providersAttempted,
        providersSucceeded: aggResult.meta.providersSucceeded.map((s) => s.providerId),
        providersMatched: Array.from(matchedIds),
        confidenceScore: aggResult.meta.confidenceScore,
        confidenceLevel: aggResult.meta.confidenceLevel,
        usedFallback: false,
        totalAttempts: allAttempts.length,
        totalLatencyMs: Math.max(1, Date.now() - startedAt),
        attempts: allAttempts,
      };

      const finalPayload = {
        ok: true as const,
        httpStatus: 200,
        contentType: 'application/json',
        latencyMs: Math.max(1, Date.now() - startedAt),
        usedFallback: false,
        cached: false,
        providerStatus: statusVal,
        providerDiagnostics: diagnostics,
        profile: {
          ...hydratedProfile,
          providerName:
            aggResult.meta.providersSucceeded.length > 1
              ? `Aggregated (${aggResult.meta.providersSucceeded.length})`
              : firstWinner?.providerName || hydratedProfile.providerName,
          providerStatus: statusVal,
          providerDiagnostics: diagnostics,
        },
      };

      if (shouldUseCache) {
        const minTtl = Math.min(
          ...eligibleProviders.map((p) => Number(p.cacheTtlSeconds) || 180)
        );
        setCachedLookupResult(cleanUid, cleanRegion, finalPayload, minTtl || 180);
      }

      return finalPayload;
    }

    // NexFF is the last-resort account lookup provider when every regular provider fails.
    const nexffFallback = await tryNexffAccountFallback(cleanUid, cleanRegion, reg, options);
    if (nexffFallback?.ok) {
      await persistRegistry(reg).catch(() => {});
      const diagnostics: LookupProviderDiagnostics = {
        requestedUid: cleanUid,
        requestedRegion: cleanRegion,
        providerStatus: 'ok',
        aggregationMode: 'parallel_aggregate',
        servedByProviderId: NEXFF_SUPPLEMENTARY_ID,
        servedByProviderName: getDefaultNexffConfig(reg.supplementaryNexff).name,
        providersAttempted: aggResult.meta.providersAttempted + 1,
        providersSucceeded: [NEXFF_SUPPLEMENTARY_ID],
        providersMatched: [NEXFF_SUPPLEMENTARY_ID],
        confidenceScore: 65,
        confidenceLevel: 'medium',
        usedFallback: true,
        totalAttempts: allAttempts.length + 1,
        totalLatencyMs: Math.max(1, Date.now() - startedAt),
        attempts: allAttempts,
      };
      return {
        ok: true as const,
        profile: {
          ...nexffFallback.profile,
          confidenceScore: 65,
          confidenceLevel: 'medium' as const,
          providersMatchedCount: 1,
          providerName: getDefaultNexffConfig(reg.supplementaryNexff).name,
          providerStatus: 'ok' as ProviderStatusType,
          providerDiagnostics: diagnostics,
        },
        httpStatus: nexffFallback.httpStatus,
        contentType: nexffFallback.contentType,
        latencyMs: Math.max(1, Date.now() - startedAt),
        usedFallback: true,
        cached: false,
        providerStatus: 'ok' as ProviderStatusType,
        providerDiagnostics: diagnostics,
      };
    }
    await persistRegistry(reg).catch(() => {});

    // All parallel providers failed or returned invalid data
    for (const fail of aggResult.meta.providersFailed) {
      if (fail.errorCode === 'INVALID_UID' || fail.errorCode === 'ACCOUNT_NOT_FOUND') continue;
      const prov = eligibleProviders.find((p) => p.id === fail.providerId);
      if (!prov) continue;
      const fClass = classifyProviderHealthStatus({
        ok: false,
        httpStatus: fail.httpStatus || 503,
        latencyMs: fail.latencyMs,
        error: fail.error,
      });
      telemetryHooks.push((target) =>
        appendFailureLog(target, {
          path: options.requestPath || '/api/freefire/check-account',
          endpoint: `${prov.baseUrl}${prov.endpoint || ''}`,
          providerId: prov.id,
          providerName: prov.name,
          httpStatus: fail.httpStatus || 503,
          errorCode: (fail.errorCode as LookupErrorCode) || 'PROVIDER_UNAVAILABLE',
          healthStatus: fClass.healthStatus,
          errorMessage: fail.error,
          latencyMs: fail.latencyMs,
          failureCount: Math.max(1, getProviderCircuitSnapshot(prov.id).consecutiveFailures || (prov.failedCount ?? 0) + 1),
          occurrenceCount: 1,
          usedFallback: false,
          region: cleanRegion,
          uidMasked: maskUidForLog(cleanUid),
          source: 'lookup',
        })
      );
    }
    await persistLookupTelemetryHooks(reg, telemetryHooks).catch(() => {});

    const fails = aggResult.meta.providersFailed;
    const allNotFound =
      fails.length > 0 && fails.every((f) => f.errorCode === 'ACCOUNT_NOT_FOUND');
    const allTimeout =
      fails.length > 0 &&
      fails.every((f) => f.errorCode === 'TIMEOUT' || f.errorCode === 'REGION_UNSUPPORTED');
    const allRegionUnsupported =
      fails.length > 0 && fails.every((f) => f.errorCode === 'REGION_UNSUPPORTED');

    let finalErrorCode: LookupErrorCode = 'PROVIDER_UNAVAILABLE';
    let finalStatus = 503;
    let finalMessage = 'تعذر الحصول على بيانات الحساب حالياً، يرجى المحاولة لاحقاً.';

    if (allNotFound) {
      finalErrorCode = 'ACCOUNT_NOT_FOUND';
      finalStatus = 404;
      finalMessage = 'لم يتم العثور على حساب Free Fire مطابق لهذا المعرّف (UID).';
    } else if (allTimeout) {
      finalErrorCode = 'TIMEOUT';
      finalStatus = 504;
      finalMessage = 'انتهت مهلة الاتصال بمزودي الفحص حالياً. يرجى المحاولة لاحقاً.';
    } else if (allRegionUnsupported) {
      finalErrorCode = 'REGION_UNSUPPORTED';
      finalStatus = 400;
      finalMessage = `المنطقة (${cleanRegion}) غير مدعومة حالياً.`;
    }

    const finalProviderStatus = mapErrorCodeToProviderStatus(finalErrorCode);
    const diagnostics: LookupProviderDiagnostics = {
      requestedUid: cleanUid,
      requestedRegion: cleanRegion,
      providerStatus: finalProviderStatus,
      aggregationMode: 'parallel_aggregate',
      providersAttempted: aggResult.meta.providersAttempted,
      providersSucceeded: [],
      providersMatched: [],
      confidenceScore: 0,
      confidenceLevel: 'low',
      usedFallback: false,
      errorCode: finalErrorCode,
      totalAttempts: allAttempts.length,
      totalLatencyMs: Math.max(1, Date.now() - startedAt),
      attempts: allAttempts,
    };

    return {
      ok: false as const,
      status: finalStatus,
      httpStatus: finalStatus,
      contentType: 'application/json',
      latencyMs: Math.max(1, Date.now() - startedAt),
      error: finalMessage,
      errorCode: finalErrorCode,
      providerStatus: finalProviderStatus,
      providerDiagnostics: diagnostics,
      diagnosticDetail: sanitizeProviderErrorText(
        fails.map((f) => `${f.providerName}:${f.errorCode}`).join(', ') || aggResult.error
      ),
    };
  };

  const dedupKey = `ff-parallel:${cleanUid}:${cleanRegion}`;
  if (shouldUseCache && isLookupInFlight(dedupKey)) {
    recordEngineDedupHit();
  }

  return runDeduplicatedLookup(
    dedupKey,
    shouldUseCache && !options.onPartialResult,
    runLookupFlow
  );
}

export async function testAllApiProviders(options: {
  testUid?: string;
  region?: ApiRegionCode;
  fetchImpl?: FetchLike;
  actorEmail?: string;
} = {}): Promise<{
  ok: true;
  results: Array<{
    providerId: string;
    providerName: string;
    test: ProviderDiagnosticsResult;
  }>;
  overview: ApiManagerOverview;
}> {
  const reg = await loadRegistry();
  const candidates = reg.providers.filter((p) => p.enabled !== false && p.status === 'active');
  const settled = await Promise.allSettled(
    candidates.map(async (prov) => {
      const res = await testApiProviderById(prov.id, {
        testUid: options.testUid,
        region: options.region,
        fetchImpl: options.fetchImpl,
        actorEmail: options.actorEmail,
      });
      return {
        providerId: prov.id,
        providerName: prov.name,
        test: res.test,
      };
    })
  );

  const results = settled
    .filter(
      (s): s is PromiseFulfilledResult<{
        providerId: string;
        providerName: string;
        test: ProviderDiagnosticsResult;
      }> => s.status === 'fulfilled'
    )
    .map((s) => s.value);

  return {
    ok: true,
    results,
    overview: await getApiManagerOverview(),
  };
}

export async function fetchActiveProviderImage(params: {
  kind?: 'avatar' | 'banner';
  uid?: string;
  region?: string;
}) {
  const reg = await loadRegistry();
  const enabled = reg.providers.filter((p) => isConfigValidAndEnabled(p));
  if (enabled.length === 0) {
    return {
      ok: false as const,
      status: 503,
      error: 'خدمة صور Free Fire متوقفة حالياً.',
    };
  }
  if (!params.kind || !params.uid) {
    return {
      ok: false as const,
      status: 400,
      error: 'Missing kind or uid parameter.',
    };
  }

  const maxTimeout = Math.max(4000, ...enabled.map((p) => Number(p.timeoutMs) || 6000));
  const nftokenImg = await fetchNftokenImage(
    { kind: params.kind, uid: params.uid, region: params.region },
    maxTimeout
  );
  if (nftokenImg.ok) {
    return nftokenImg;
  }

  // Fallback: check cached lookup profile for a real verified HTTPS banner/avatar or item ID CDN
  const regionUpper = (params.region?.trim().toUpperCase() || 'AUTO') as ApiRegionCode;
  const candidateRegions: ApiRegionCode[] = Array.from(
    new Set([regionUpper, 'AUTO', 'IND', 'BD'] as ApiRegionCode[])
  );
  const candidateUrls: string[] = [];
  for (const regKey of candidateRegions) {
    const cached = getCachedLookupResult(params.uid, regKey);
    if (!cached?.profile) continue;
    const p = cached.profile;
    const directUrl = params.kind === 'banner' ? p.bannerUrl : p.avatarUrl;
    if (directUrl && /^https:\/\//i.test(directUrl) && isSafeDisplayImageUrl(directUrl)) {
      candidateUrls.push(directUrl);
    }
    const itemMatch =
      (p.equippedItems || []).find((it) =>
        params.kind === 'banner' ? /banner|بانر/i.test(it.category) : /avatar|أفاتار/i.test(it.category)
      )?.id ||
      (p.decorations || []).find((d) =>
        params.kind === 'banner' ? /banner|بانر/i.test(d.category) : /avatar|أفاتار/i.test(d.category)
      )?.id;
    if (itemMatch && /^\d{4,12}$/.test(itemMatch)) {
      candidateUrls.push(...buildCandidateCdnUrlsForItemId(itemMatch, params.kind));
    }
  }

  for (const url of Array.from(new Set(candidateUrls))) {
    try {
      const safe = await assertSafeExternalHttpsUrl(url);
      if (!safe.valid) continue;
      const upstreamRes = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(Math.min(maxTimeout, 4000)),
      });
      if (!upstreamRes.ok) continue;
      const ct = (upstreamRes.headers.get('content-type') || '').toLowerCase();
      if (!ct.startsWith('image/')) continue;
      const buf = Buffer.from(await upstreamRes.arrayBuffer());
      if (buf.byteLength === 0 || buf.byteLength > 2 * 1024 * 1024) continue;
      return {
        ok: true as const,
        buffer: buf,
        contentType: ct.split(';')[0] || 'image/png',
        cacheControl: 'public, max-age=1800',
      };
    } catch {
      continue;
    }
  }

  return nftokenImg;
}

export async function testActiveProviderConnection(
  draft?: string | ProviderDraftOverrides
) {
  const active = await resolveActiveProviderConfig();
  const normalizedDraft: ProviderDraftOverrides | undefined =
    typeof draft === 'string' ? undefined : draft;
  const res = await testApiProviderById(active.id, { draft: normalizedDraft });
  return {
    ...res.test,
    config: res.provider,
  };
}

export async function adminTestAccountLookup(params: {
  providerId?: string;
  uid: string;
  region: ApiRegionCode;
  draft?: ProviderDraftOverrides;
  fetchImpl?: FetchLike;
}) {
  const reg = await loadRegistry();
  const target = params.providerId
    ? reg.providers.find((p) => p.id === params.providerId) || reg.providers[0]
    : reg.providers.find((p) => p.id === reg.activeProviderId) || reg.providers[0];

  if (!target) {
    return {
      ok: false as const,
      status: 404,
      httpStatus: 404,
      contentType: 'none',
      error: 'مزود API المطلوب غير موجود.',
      diagnosticDetail: 'Provider not found.',
      latencyMs: 0,
    };
  }

  let effectiveCfg = target;
  if (params.draft) {
    effectiveCfg = applyMutationToProvider(target, params.draft).next;
    if (typeof params.draft.apiKey === 'string' && params.draft.apiKey.trim()) {
      effectiveCfg.apiKey = params.draft.apiKey.trim();
    }
  }

  if (!params.fetchImpl) {
    const urlCheck = await assertSafeCustomProviderUrl(effectiveCfg.baseUrl);
    if (!urlCheck.valid) {
      return {
        ok: false as const,
        status: 400,
        httpStatus: 400,
        contentType: 'none',
        error: urlCheck.error,
        diagnosticDetail: urlCheck.error,
        latencyMs: 0,
      };
    }
  }

  if (!isConfigValidAndEnabled(effectiveCfg)) {
    return {
      ok: false as const,
      status: 503,
      httpStatus: 503,
      contentType: 'none',
      error: `مزود (${effectiveCfg.name}) معطّل حالياً.`,
      diagnosticDetail: 'Provider disabled.',
      latencyMs: 0,
    };
  }

  const endpointFallback = `${(effectiveCfg.baseUrl || '').replace(/\/+$/, '')}${effectiveCfg.endpoint || ''}`;
  let singleRes: Awaited<ReturnType<typeof executeSingleProviderLookup>>;
  try {
    singleRes = await withProviderSlot(effectiveCfg.id, () =>
      executeSingleProviderLookup(params.uid, params.region, effectiveCfg, {
        bypassCache: true,
        fetchImpl: params.fetchImpl,
      })
    );
  } catch (err) {
    if (err instanceof ProviderQueueOverloadedError) {
      return {
        ok: false as const,
        status: 429,
        httpStatus: 429,
        contentType: 'none',
        endpointTested: endpointFallback,
        error: err.message,
        errorCode: 'PROVIDER_UNAVAILABLE' as const,
        diagnosticDetail: sanitizeProviderErrorText(err.message),
        latencyMs: 0,
      };
    }
    const msg = err instanceof Error ? err.message : 'Unexpected provider execution error';
    return {
      ok: false as const,
      status: 502,
      httpStatus: 502,
      contentType: 'none',
      endpointTested: endpointFallback,
      error: sanitizeProviderErrorText(msg),
      errorCode: 'PROVIDER_UNAVAILABLE' as const,
      diagnosticDetail: sanitizeProviderErrorText(msg),
      latencyMs: 0,
    };
  }

  if (singleRes.ok) {
    const validCheck = validateProviderData(singleRes.profile, params.uid);
    if (!validCheck.valid) {
      return {
        ok: false as const,
        status: 502,
        httpStatus: singleRes.httpStatus ?? 200,
        contentType: singleRes.contentType ?? 'application/json',
        endpointTested: singleRes.endpointTested,
        error: `المزوّد (${effectiveCfg.name}) أعاد استجابة HTTP 200 فارغة أو غير صالحة.`,
        errorCode: 'PROVIDER_UNAVAILABLE' as const,
        diagnosticDetail: sanitizeProviderErrorText(validCheck.reason || 'Empty/invalid HTTP 200 payload'),
        latencyMs: singleRes.latencyMs ?? 0,
      };
    }
    return {
      ...singleRes,
      profile: hydrateProfileTimestamps(singleRes.profile),
    };
  }

  return singleRes;
}

// ============================================================
// SUPER ADMIN CONTROLS FOR OPTIONAL NEXFF SUPPLEMENTARY ENGINE
// ============================================================

export interface NexffSupplementaryMutationInput {
  enabled?: boolean;
  name?: string;
  baseUrl?: string;
  endpoint?: string;
  bannerEndpoint?: string;
  healthEndpoint?: string;
  timeoutMs?: number;
  cacheTtlSeconds?: number;
}

export async function updateNexffSupplementaryConfig(
  input: NexffSupplementaryMutationInput,
  actorEmail = 'super_admin',
  options: { skipDnsCheck?: boolean } = {}
): Promise<
  | { ok: true; supplementaryNexff: NexffSupplementaryConfig; overview: ApiManagerOverview }
  | { ok: false; error: string }
> {
  const reg = await loadRegistry();
  const current = getDefaultNexffConfig(reg.supplementaryNexff);

  let nextBaseUrl = current.baseUrl;
  if (input.baseUrl !== undefined && input.baseUrl.trim()) {
    const cleanUrl = input.baseUrl.trim().replace(/\/+$/, '');
    const check = options.skipDnsCheck
      ? validateExternalHttpsUrlSyntax(cleanUrl)
      : await assertSafeExternalHttpsUrl(cleanUrl);
    if (!check.valid) {
      return { ok: false, error: check.error };
    }
    nextBaseUrl = cleanUrl;
  }

  for (const [label, val] of [
    ['Items Endpoint', input.endpoint],
    ['Banner Endpoint', input.bannerEndpoint],
    ['Health Endpoint', input.healthEndpoint],
  ] as const) {
    if (val !== undefined) {
      const ep = validateCustomProviderEndpoint(val);
      if (!ep.valid) {
        return { ok: false, error: `${label}: ${ep.error}` };
      }
    }
  }

  const next = getDefaultNexffConfig({
    ...current,
    installed: true,
    enabled: input.enabled !== undefined ? Boolean(input.enabled) : current.enabled,
    name: input.name !== undefined && input.name.trim() ? input.name.trim() : current.name,
    baseUrl: nextBaseUrl,
    endpoint: input.endpoint ?? current.endpoint ?? NEXFF_DEFAULT_ENDPOINT,
    bannerEndpoint:
      input.bannerEndpoint ?? current.bannerEndpoint ?? NEXFF_DEFAULT_BANNER_ENDPOINT,
    healthEndpoint:
      input.healthEndpoint ?? current.healthEndpoint ?? NEXFF_DEFAULT_HEALTH_ENDPOINT,
    timeoutMs:
      typeof input.timeoutMs === 'number' ? input.timeoutMs : current.timeoutMs,
    cacheTtlSeconds:
      typeof input.cacheTtlSeconds === 'number'
        ? input.cacheTtlSeconds
        : current.cacheTtlSeconds,
    updatedAt: new Date().toISOString(),
  });

  reg.supplementaryNexff = next;
  appendChangeLog(reg, {
    action: 'NEXFF_SUPPLEMENTARY_UPDATED',
    providerId: NEXFF_SUPPLEMENTARY_ID,
    providerName: next.name,
    actorEmail,
    details: `Updated NexFF Supplementary config (${next.baseUrl}${next.endpoint} · Timeout ${next.timeoutMs}ms · Enabled: ${next.enabled}).`,
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر حفظ إعدادات NexFF.' };
  }
  clearNexffCache();
  return {
    ok: true,
    supplementaryNexff: next,
    overview: await getApiManagerOverview(),
  };
}

export async function setNexffSupplementaryStatus(
  enabled: boolean,
  actorEmail = 'super_admin'
): Promise<
  | { ok: true; supplementaryNexff: NexffSupplementaryConfig; overview: ApiManagerOverview }
  | { ok: false; error: string }
> {
  const reg = await loadRegistry();
  const current = getDefaultNexffConfig(reg.supplementaryNexff);
  if (!current.installed && enabled) {
    return {
      ok: false,
      error: 'مزود NexFF تمت إزالته. استخدم Reconnect NexFF لإعادة ربطه أولاً.',
    };
  }

  const next: NexffSupplementaryConfig = {
    ...current,
    enabled: Boolean(enabled),
    updatedAt: new Date().toISOString(),
  };
  reg.supplementaryNexff = next;

  appendChangeLog(reg, {
    action: enabled ? 'NEXFF_SUPPLEMENTARY_ENABLED' : 'NEXFF_SUPPLEMENTARY_DISABLED',
    providerId: NEXFF_SUPPLEMENTARY_ID,
    providerName: next.name,
    actorEmail,
    details: enabled
      ? 'Enabled optional NexFF supplementary enrichment.'
      : 'Disabled optional NexFF supplementary enrichment (zero requests will be sent).',
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر تغيير حالة NexFF.' };
  }
  if (!enabled) clearNexffCache();
  return {
    ok: true,
    supplementaryNexff: next,
    overview: await getApiManagerOverview(),
  };
}

export async function testNexffSupplementaryConnection(
  options: {
    draft?: NexffSupplementaryMutationInput;
    testUid?: string;
    region?: ApiRegionCode;
    fetchImpl?: FetchLike;
    actorEmail?: string;
  } = {}
): Promise<{
  supplementaryNexff: NexffSupplementaryConfig;
  test: ProviderDiagnosticsResult | NexffDiagnosticsResult;
  overview: ApiManagerOverview;
}> {
  const reg = await loadRegistry();
  const current = getDefaultNexffConfig(reg.supplementaryNexff);
  const effectiveCfg = options.draft
    ? getDefaultNexffConfig({
        ...current,
        ...options.draft,
        installed: true,
      })
    : current;

  const result = await testNexffConnection(effectiveCfg, {
    testUid: options.testUid,
    region: options.region,
    fetchImpl: options.fetchImpl,
  });

  const testedAt = result.testedAt || new Date().toISOString();
  if (!options.draft) {
    reg.supplementaryNexff = {
      ...current,
      lastStatus: result.ok ? 'ok' : 'error',
      healthStatus: result.healthStatus,
      lookupStatus: result.lookupStatus === 'skipped' ? 'untested' : result.lookupStatus,
      cooldownUntil: getNexffCooldownUntilIso(),
      lastError: result.ok ? null : result.message,
      lastTestedAt: testedAt,
      lastSuccessAt: result.ok ? testedAt : current.lastSuccessAt,
      lastSyncAt: result.ok ? testedAt : current.lastSyncAt ?? null,
      lastHttpStatus: result.httpStatus,
      lastContentType: result.contentType,
      lastDiagnosticDetail: result.diagnosticDetail ?? null,
      lastLatencyMs: result.latencyMs,
      errorsTotal: result.ok ? current.errorsTotal : (current.errorsTotal ?? 0) + 1,
      updatedAt: testedAt,
    };

    appendChangeLog(reg, {
      action: 'NEXFF_SUPPLEMENTARY_TESTED',
      providerId: NEXFF_SUPPLEMENTARY_ID,
      providerName: current.name,
      actorEmail: options.actorEmail || 'super_admin',
      details: result.ok
        ? `NexFF Health+Lookup passed (HTTP ${result.httpStatus} · ${result.latencyMs}ms)`
        : `NexFF test failed (${result.statusLabel})`,
      httpStatus: result.httpStatus,
      latencyMs: result.latencyMs,
      ok: result.ok,
    });
    await persistRegistry(reg).catch(() => {});
  }

  return {
    supplementaryNexff: reg.supplementaryNexff,
    test: result,
    overview: await getApiManagerOverview(),
  };
}

export async function removeNexffSupplementaryProvider(
  actorEmail = 'super_admin'
): Promise<
  | { ok: true; supplementaryNexff: NexffSupplementaryConfig; overview: ApiManagerOverview }
  | { ok: false; error: string }
> {
  const reg = await loadRegistry();
  const current = getDefaultNexffConfig(reg.supplementaryNexff);
  const next: NexffSupplementaryConfig = {
    ...current,
    installed: false,
    enabled: false,
    lastStatus: 'untested',
    lastError: null,
    lastDiagnosticDetail: 'Removed by Super Admin (AuraFFX Primary unaffected).',
    updatedAt: new Date().toISOString(),
  };
  reg.supplementaryNexff = next;

  appendChangeLog(reg, {
    action: 'NEXFF_SUPPLEMENTARY_REMOVED',
    providerId: NEXFF_SUPPLEMENTARY_ID,
    providerName: next.name,
    actorEmail,
    details:
      'Removed optional NexFF supplementary provider completely. Zero outgoing requests will occur and all DB records remain intact.',
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر إزالة مزود NexFF.' };
  }
  clearNexffCache();
  return {
    ok: true,
    supplementaryNexff: next,
    overview: await getApiManagerOverview(),
  };
}

export async function reconnectNexffSupplementaryProvider(
  input: NexffSupplementaryMutationInput = {},
  actorEmail = 'super_admin',
  options: { skipDnsCheck?: boolean } = {}
): Promise<
  | { ok: true; supplementaryNexff: NexffSupplementaryConfig; overview: ApiManagerOverview }
  | { ok: false; error: string }
> {
  const reg = await loadRegistry();
  const current = getDefaultNexffConfig(reg.supplementaryNexff);

  let nextBaseUrl = current.baseUrl;
  if (input.baseUrl !== undefined && input.baseUrl.trim()) {
    const cleanUrl = input.baseUrl.trim().replace(/\/+$/, '');
    const check = options.skipDnsCheck
      ? validateExternalHttpsUrlSyntax(cleanUrl)
      : await assertSafeExternalHttpsUrl(cleanUrl);
    if (!check.valid) {
      return { ok: false, error: check.error };
    }
    nextBaseUrl = cleanUrl;
  }

  const next = getDefaultNexffConfig({
    ...current,
    ...input,
    baseUrl: nextBaseUrl,
    installed: true,
    enabled: input.enabled ?? true,
    lastStatus: 'untested',
    lastError: null,
    lastDiagnosticDetail: null,
    updatedAt: new Date().toISOString(),
  });

  reg.supplementaryNexff = next;
  appendChangeLog(reg, {
    action: 'NEXFF_SUPPLEMENTARY_RECONNECTED',
    providerId: NEXFF_SUPPLEMENTARY_ID,
    providerName: next.name,
    actorEmail,
    details: `Reconnected optional NexFF supplementary provider (${next.baseUrl}${next.endpoint}).`,
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر إعادة ربط NexFF.' };
  }
  clearNexffCache();
  return {
    ok: true,
    supplementaryNexff: next,
    overview: await getApiManagerOverview(),
  };
}

// ============================================================
// SUPER ADMIN CONTROLS FOR MOBILEVERSO SUPPLEMENTARY PROVIDER
// ============================================================

export interface MobileVersoSupplementaryMutationInput {
  enabled?: boolean;
  name?: string;
  baseUrl?: string;
  playerPathTemplate?: string;
  timeoutMs?: number;
  cacheTtlSeconds?: number;
}

export async function updateMobileVersoSupplementaryConfig(
  input: MobileVersoSupplementaryMutationInput,
  actorEmail = 'super_admin',
  options: { skipDnsCheck?: boolean } = {}
): Promise<
  | {
      ok: true;
      supplementaryMobileVerso: MobileVersoSupplementaryConfig;
      overview: ApiManagerOverview;
    }
  | { ok: false; error: string }
> {
  const reg = await loadRegistry();
  const current = getDefaultMobileVersoConfig(reg.supplementaryMobileVerso);

  let nextBaseUrl = current.baseUrl;
  if (input.baseUrl !== undefined && input.baseUrl.trim()) {
    const cleanUrl = input.baseUrl.trim().replace(/\/+$/, '');
    const check = options.skipDnsCheck
      ? validateExternalHttpsUrlSyntax(cleanUrl)
      : await assertSafeExternalHttpsUrl(cleanUrl);
    if (!check.valid) {
      return { ok: false, error: check.error };
    }
    nextBaseUrl = cleanUrl;
  }

  const next = getDefaultMobileVersoConfig({
    ...current,
    installed: true,
    enabled: input.enabled !== undefined ? Boolean(input.enabled) : current.enabled,
    name: input.name !== undefined && input.name.trim() ? input.name.trim() : current.name,
    baseUrl: nextBaseUrl,
    playerPathTemplate:
      input.playerPathTemplate ?? current.playerPathTemplate ?? MOBILEVERSO_DEFAULT_PLAYER_PATH,
    timeoutMs:
      typeof input.timeoutMs === 'number' ? input.timeoutMs : current.timeoutMs,
    cacheTtlSeconds:
      typeof input.cacheTtlSeconds === 'number'
        ? input.cacheTtlSeconds
        : current.cacheTtlSeconds,
    updatedAt: new Date().toISOString(),
  });

  reg.supplementaryMobileVerso = next;
  appendChangeLog(reg, {
    action: 'MOBILEVERSO_SUPPLEMENTARY_UPDATED',
    providerId: MOBILEVERSO_SUPPLEMENTARY_ID,
    providerName: next.name,
    actorEmail,
    details: `Updated MobileVerso config (${next.baseUrl}${next.playerPathTemplate} · Timeout ${next.timeoutMs}ms · Cache ${next.cacheTtlSeconds}s · Enabled: ${next.enabled}).`,
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر حفظ إعدادات MobileVerso.' };
  }
  clearMobileVersoCache();
  return {
    ok: true,
    supplementaryMobileVerso: next,
    overview: await getApiManagerOverview(),
  };
}

export async function setMobileVersoSupplementaryStatus(
  enabled: boolean,
  actorEmail = 'super_admin'
): Promise<
  | {
      ok: true;
      supplementaryMobileVerso: MobileVersoSupplementaryConfig;
      overview: ApiManagerOverview;
    }
  | { ok: false; error: string }
> {
  const reg = await loadRegistry();
  const current = getDefaultMobileVersoConfig(reg.supplementaryMobileVerso);
  if (!current.installed && enabled) {
    return {
      ok: false,
      error: 'مزود MobileVerso تمت إزالته. استخدم Reconnect لإعادة ربطه أولاً.',
    };
  }

  const next: MobileVersoSupplementaryConfig = {
    ...current,
    enabled: Boolean(enabled),
    updatedAt: new Date().toISOString(),
  };
  reg.supplementaryMobileVerso = next;

  appendChangeLog(reg, {
    action: enabled
      ? 'MOBILEVERSO_SUPPLEMENTARY_ENABLED'
      : 'MOBILEVERSO_SUPPLEMENTARY_DISABLED',
    providerId: MOBILEVERSO_SUPPLEMENTARY_ID,
    providerName: next.name,
    actorEmail,
    details: enabled
      ? 'Enabled optional MobileVerso supplementary provider.'
      : 'Disabled optional MobileVerso supplementary provider (AuraFFX unaffected).',
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر تغيير حالة MobileVerso.' };
  }
  if (!enabled) clearMobileVersoCache();
  return {
    ok: true,
    supplementaryMobileVerso: next,
    overview: await getApiManagerOverview(),
  };
}

export async function testMobileVersoSupplementaryConnection(
  options: {
    draft?: MobileVersoSupplementaryMutationInput;
    testUid?: string;
    fetchImpl?: FetchLike;
    imageProbeImpl?: ImageProbeFn;
    actorEmail?: string;
  } = {}
): Promise<{
  supplementaryMobileVerso: MobileVersoSupplementaryConfig;
  test: ProviderDiagnosticsResult;
  overview: ApiManagerOverview;
}> {
  const reg = await loadRegistry();
  const current = getDefaultMobileVersoConfig(reg.supplementaryMobileVerso);
  const effectiveCfg = options.draft
    ? getDefaultMobileVersoConfig({
        ...current,
        ...options.draft,
        installed: true,
      })
    : current;

  const result = await testMobileVersoConnection(effectiveCfg, {
    testUid: options.testUid,
    fetchImpl: options.fetchImpl,
    imageProbeImpl: options.imageProbeImpl,
  });

  const testedAt = result.testedAt || new Date().toISOString();
  if (!options.draft) {
    const isCf403 = result.httpStatus === 403;
    reg.supplementaryMobileVerso = {
      ...current,
      lastStatus: result.ok ? 'ok' : 'error',
      accessPolicyStatus: result.ok
        ? 'allowed'
        : isCf403
        ? 'blocked_cloudflare_403'
        : current.accessPolicyStatus,
      lastError: result.ok ? null : result.message,
      lastTestedAt: testedAt,
      lastSuccessAt: result.ok ? testedAt : current.lastSuccessAt,
      lastSyncAt: result.ok ? testedAt : current.lastSyncAt,
      lastHttpStatus: result.httpStatus,
      lastContentType: result.contentType,
      lastDiagnosticDetail: result.diagnosticDetail ?? null,
      lastLookupOk: result.ok,
      lastLatencyMs: result.latencyMs,
      errorsTotal: result.ok ? current.errorsTotal : (current.errorsTotal ?? 0) + 1,
      updatedAt: testedAt,
    };

    appendChangeLog(reg, {
      action: 'MOBILEVERSO_SUPPLEMENTARY_TESTED',
      providerId: MOBILEVERSO_SUPPLEMENTARY_ID,
      providerName: current.name,
      actorEmail: options.actorEmail || 'super_admin',
      details: result.ok
        ? `MobileVerso Lookup test passed (HTTP ${result.httpStatus} · ${result.latencyMs}ms)`
        : `MobileVerso Lookup test failed (${result.statusLabel})`,
      httpStatus: result.httpStatus,
      latencyMs: result.latencyMs,
      ok: result.ok,
    });
    await persistRegistry(reg).catch(() => {});
  }

  return {
    supplementaryMobileVerso: reg.supplementaryMobileVerso,
    test: result,
    overview: await getApiManagerOverview(),
  };
}

export async function testMobileVersoSupplementaryImages(
  options: {
    testUid?: string;
    fetchImpl?: FetchLike;
    imageProbeImpl?: ImageProbeFn;
    actorEmail?: string;
  } = {}
) {
  const reg = await loadRegistry();
  const current = getDefaultMobileVersoConfig(reg.supplementaryMobileVerso);
  const provider = new MobileVersoProvider(current, {
    fetchImpl: options.fetchImpl,
    imageProbeImpl: options.imageProbeImpl,
  });
  const imgResult = await provider.testImageAccess(
    options.testUid && /^\d{6,12}$/.test(options.testUid.trim())
      ? options.testUid.trim()
      : '3969086595'
  );

  const testedAt = imgResult.testedAt;
  reg.supplementaryMobileVerso = {
    ...current,
    lastImageOk: imgResult.ok,
    lastTestedAt: testedAt,
    lastError: imgResult.ok ? current.lastError : imgResult.message,
    accessPolicyStatus:
      imgResult.httpStatus === 403 ? 'blocked_cloudflare_403' : current.accessPolicyStatus,
    updatedAt: testedAt,
  };
  appendChangeLog(reg, {
    action: 'MOBILEVERSO_SUPPLEMENTARY_IMAGE_TESTED',
    providerId: MOBILEVERSO_SUPPLEMENTARY_ID,
    providerName: current.name,
    actorEmail: options.actorEmail || 'super_admin',
    details: imgResult.message,
    httpStatus: imgResult.httpStatus,
    latencyMs: imgResult.latencyMs,
    ok: imgResult.ok,
  });
  await persistRegistry(reg).catch(() => {});

  return {
    supplementaryMobileVerso: reg.supplementaryMobileVerso,
    imageTest: imgResult,
    overview: await getApiManagerOverview(),
  };
}

export async function removeMobileVersoSupplementaryProvider(
  actorEmail = 'super_admin'
): Promise<
  | {
      ok: true;
      supplementaryMobileVerso: MobileVersoSupplementaryConfig;
      overview: ApiManagerOverview;
    }
  | { ok: false; error: string }
> {
  const reg = await loadRegistry();
  const current = getDefaultMobileVersoConfig(reg.supplementaryMobileVerso);
  const next: MobileVersoSupplementaryConfig = {
    ...current,
    installed: false,
    enabled: false,
    lastStatus: 'untested',
    lastError: null,
    lastDiagnosticDetail: 'Removed by Super Admin (AuraFFX Primary & DB unaffected).',
    updatedAt: new Date().toISOString(),
  };
  reg.supplementaryMobileVerso = next;

  appendChangeLog(reg, {
    action: 'MOBILEVERSO_SUPPLEMENTARY_REMOVED',
    providerId: MOBILEVERSO_SUPPLEMENTARY_ID,
    providerName: next.name,
    actorEmail,
    details: 'Removed optional MobileVerso supplementary provider without affecting AuraFFX or DB.',
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر إزالة مزود MobileVerso.' };
  }
  clearMobileVersoCache();
  return {
    ok: true,
    supplementaryMobileVerso: next,
    overview: await getApiManagerOverview(),
  };
}

export async function reconnectMobileVersoSupplementaryProvider(
  input: MobileVersoSupplementaryMutationInput = {},
  actorEmail = 'super_admin',
  options: { skipDnsCheck?: boolean } = {}
): Promise<
  | {
      ok: true;
      supplementaryMobileVerso: MobileVersoSupplementaryConfig;
      overview: ApiManagerOverview;
    }
  | { ok: false; error: string }
> {
  const reg = await loadRegistry();
  const current = getDefaultMobileVersoConfig(reg.supplementaryMobileVerso);

  let nextBaseUrl = current.baseUrl;
  if (input.baseUrl !== undefined && input.baseUrl.trim()) {
    const cleanUrl = input.baseUrl.trim().replace(/\/+$/, '');
    const check = options.skipDnsCheck
      ? validateExternalHttpsUrlSyntax(cleanUrl)
      : await assertSafeExternalHttpsUrl(cleanUrl);
    if (!check.valid) {
      return { ok: false, error: check.error };
    }
    nextBaseUrl = cleanUrl;
  }

  const next = getDefaultMobileVersoConfig({
    ...current,
    ...input,
    baseUrl: nextBaseUrl,
    installed: true,
    enabled: input.enabled ?? true,
    lastStatus: 'untested',
    lastError: null,
    lastDiagnosticDetail: null,
    updatedAt: new Date().toISOString(),
  });

  reg.supplementaryMobileVerso = next;
  appendChangeLog(reg, {
    action: 'MOBILEVERSO_SUPPLEMENTARY_RECONNECTED',
    providerId: MOBILEVERSO_SUPPLEMENTARY_ID,
    providerName: next.name,
    actorEmail,
    details: `Reconnected optional MobileVerso supplementary provider (${next.baseUrl}${next.playerPathTemplate}).`,
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر إعادة ربط MobileVerso.' };
  }
  clearMobileVersoCache();
  return {
    ok: true,
    supplementaryMobileVerso: next,
    overview: await getApiManagerOverview(),
  };
}

export async function duplicateApiProviderById(
  id: string,
  actorEmail = 'super_admin'
): Promise<
  | { ok: true; provider: ApiProviderPublicConfig; overview: ApiManagerOverview }
  | { ok: false; notFound?: boolean; error: string }
> {
  const reg = await loadRegistry();
  const source = reg.providers.find((p) => p.id === id);
  if (!source) {
    return { ok: false, notFound: true, error: 'Provider not found.' };
  }

  const now = new Date().toISOString();
  const clone: StoredApiProviderConfig = {
    ...source,
    id: `custom-${crypto.randomUUID().slice(0, 8)}`,
    name: `${source.name} (Copy)`,
    isDefault: false,
    apiKey: null,
    encryptedApiKey: null,
    apiKeyLast4: null,
    hasApiKey: Boolean(source.apiKeyEnvVar && process.env[source.apiKeyEnvVar]),
    envKeyConfigured: Boolean(source.apiKeyEnvVar && process.env[source.apiKeyEnvVar]),
    apiKeySource: source.apiKeyEnvVar && process.env[source.apiKeyEnvVar] ? 'env' : 'none',
    status: 'disabled',
    enabled: false,
    lastStatus: 'untested',
    lastError: null,
    lastDiagnosticDetail: null,
    lastTestedAt: null,
    lastSuccessAt: null,
    lastHttpStatus: null,
    lastContentType: null,
    requestsTotal: 0,
    errorsTotal: 0,
    priority: reg.providers.length + 1,
    createdAt: now,
    updatedAt: now,
  };

  reg.providers.push(clone);
  appendChangeLog(reg, {
    action: 'PROVIDER_DUPLICATED',
    providerId: clone.id,
    providerName: clone.name,
    actorEmail,
    details: `Duplicated configuration from ${source.name} (${source.id}). Secrets were not copied.`,
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'Failed to duplicate provider.' };
  }
  return {
    ok: true,
    provider: toPublicProviderConfig(clone),
    overview: await getApiManagerOverview(),
  };
}

export async function reorderApiProviders(
  providerId: string,
  direction: 'up' | 'down',
  actorEmail = 'super_admin'
): Promise<
  | { ok: true; overview: ApiManagerOverview }
  | { ok: false; notFound?: boolean; error: string }
> {
  const reg = await loadRegistry();
  const idx = reg.providers.findIndex((p) => p.id === providerId);
  if (idx === -1) {
    return { ok: false, notFound: true, error: 'Provider not found.' };
  }
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= reg.providers.length) {
    return { ok: true, overview: await getApiManagerOverview() };
  }

  const next = [...reg.providers];
  const [moved] = next.splice(idx, 1);
  next.splice(targetIdx, 0, moved);
  reg.providers = next.map((p, i) => ({
    ...p,
    priority: i + 1,
  }));

  appendChangeLog(reg, {
    action: 'PROVIDER_REORDERED',
    providerId: moved.id,
    providerName: moved.name,
    actorEmail,
    details: `Moved ${moved.name} ${direction} to display position #${targetIdx + 1}.`,
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'Failed to reorder providers.' };
  }
  return { ok: true, overview: await getApiManagerOverview() };
}

/**
 * Multi-Provider parallel aggregation lookup:
 * queries ALL enabled, region-compatible providers concurrently via Promise.allSettled
 * and merges validated responses into one unified FreeFireAccountProfile without PRIMARY reliance.
 */
export async function aggregateLookupFreeFireAccount(
  uid: string,
  region: ApiRegionCode,
  options: {
    fetchImpl?: FetchLike;
    bypassCache?: boolean;
    timeoutMs?: number;
    retryCount?: number;
  } = {}
): Promise<{
  ok: boolean;
  profile: Partial<FreeFireAccountProfile> | null;
  meta: AggregatedLookupMeta;
  error?: string;
}> {
  const cleanUid = String(uid || '').trim();
  const cleanRegion = String(region || 'AUTO').trim().toUpperCase() as ApiRegionCode;
  const reg = await loadRegistry();

  return aggregateFreeFireProviders({
    uid: cleanUid,
    region: cleanRegion,
    providers: reg.providers,
    executeOne: async (prov, regionToSend) => {
      const effectiveRegion = (regionToSend || 'AUTO') as ApiRegionCode;
      const exec = await executeProviderWithRetries(cleanUid, effectiveRegion, prov, {
        fetchImpl: options.fetchImpl,
        bypassCache: options.bypassCache,
        timeoutMs: options.timeoutMs,
        retryCount: options.retryCount ?? 1,
      });
      const r = exec.result;
      if (r.ok) {
        return {
          ok: true,
          data: r.profile,
          httpStatus: r.httpStatus,
          latencyMs: r.latencyMs,
        };
      }
      return {
        ok: false,
        errorCode: r.errorCode,
        httpStatus: r.httpStatus,
        latencyMs: r.latencyMs,
        error: r.error,
      };
    },
  });
}

