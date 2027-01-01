import type {
  ApiRegionCode,
  FreeFireAccountProfile,
  LookupErrorCode,
  LookupEngineMetrics,
  LookupProviderDiagnostics,
  ProviderCircuitState,
  ProviderHealthStatus,
  ProviderStatusType,
  SemanticProviderStatus,
} from '../../src/types/krypton.ts';
import type {
  StoredApiProviderConfig,
  StoredApiProvidersRegistry,
} from '../store.ts';
import { getProviderCircuitSnapshot } from './adapter.ts';
import { validateCustomProviderBaseUrl } from './generic-provider.ts';

export interface CachedLookupSuccessPayload {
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

interface CacheEntry {
  payload: CachedLookupSuccessPayload;
  cachedAt: string;
  expiresAt: number;
}

const DEFAULT_ENGINE_CACHE_TTL_SECONDS = 180;
const MAX_CACHE_ENTRIES = 500;
const MAX_CONCURRENT_PER_PROVIDER = 6;
const MAX_QUEUE_PER_PROVIDER = 40;
const QUEUE_WAIT_TIMEOUT_MS = 3500;

const unifiedResultCache = new Map<string, CacheEntry>();

interface ProviderQueueState {
  active: number;
  waiters: Array<{
    resolve: () => void;
    reject: (err: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  }>;
}

const providerQueues = new Map<string, ProviderQueueState>();

let engineCacheTtlSeconds = DEFAULT_ENGINE_CACHE_TTL_SECONDS;

const engineMetricsState = {
  cacheHits: 0,
  cacheMisses: 0,
  dedupHits: 0,
  failoversTriggered: 0,
  queueRejections: 0,
  peakConcurrency: 0,
  timeoutCount: 0,
};

function getOrCreateQueue(providerId: string): ProviderQueueState {
  let state = providerQueues.get(providerId);
  if (!state) {
    state = { active: 0, waiters: [] };
    providerQueues.set(providerId, state);
  }
  return state;
}

function getTotalActiveRequests(): number {
  let total = 0;
  for (const q of providerQueues.values()) total += q.active;
  return total;
}

function getTotalQueuedRequests(): number {
  let total = 0;
  for (const q of providerQueues.values()) total += q.waiters.length;
  return total;
}

export function clearIntelligentEngineCache(uidOrAll?: string): void {
  if (!uidOrAll) {
    unifiedResultCache.clear();
    return;
  }
  const clean = uidOrAll.trim();
  for (const key of Array.from(unifiedResultCache.keys())) {
    if (key.startsWith(`${clean}:`)) {
      unifiedResultCache.delete(key);
    }
  }
}

export function resetIntelligentEngineMetrics(): void {
  engineMetricsState.cacheHits = 0;
  engineMetricsState.cacheMisses = 0;
  engineMetricsState.dedupHits = 0;
  engineMetricsState.failoversTriggered = 0;
  engineMetricsState.queueRejections = 0;
  engineMetricsState.peakConcurrency = 0;
  engineMetricsState.timeoutCount = 0;
}

export function setEngineCacheTtlSeconds(seconds: number): void {
  engineCacheTtlSeconds = Math.min(3600, Math.max(0, Math.round(seconds)));
}

export function getEngineCacheTtlSeconds(): number {
  return engineCacheTtlSeconds;
}

export function recordEngineCacheHit(): void {
  engineMetricsState.cacheHits += 1;
}

export function recordEngineCacheMiss(): void {
  engineMetricsState.cacheMisses += 1;
}

export function recordEngineDedupHit(): void {
  engineMetricsState.dedupHits += 1;
}

export function recordEngineFailover(): void {
  engineMetricsState.failoversTriggered += 1;
}

export function recordEngineTimeout(): void {
  engineMetricsState.timeoutCount += 1;
}

export function getCachedLookupResult(
  uid: string,
  region: ApiRegionCode,
  nowMs = Date.now()
): CachedLookupSuccessPayload | null {
  const key = `${uid}:${region}`;
  const entry = unifiedResultCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= nowMs) {
    unifiedResultCache.delete(key);
    return null;
  }
  return {
    ...entry.payload,
    cached: true,
    cachedAt: entry.cachedAt,
    profile: {
      ...entry.payload.profile,
      cached: true,
      cachedAt: entry.cachedAt,
    },
  };
}

export function setCachedLookupResult(
  uid: string,
  region: ApiRegionCode,
  payload: CachedLookupSuccessPayload,
  ttlSeconds = engineCacheTtlSeconds
): void {
  const effectiveTtl = Math.min(3600, Math.max(0, Math.round(ttlSeconds)));
  if (effectiveTtl <= 0) return;

  if (unifiedResultCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = unifiedResultCache.keys().next().value;
    if (oldestKey) unifiedResultCache.delete(oldestKey);
  }

  const cachedAt = new Date().toISOString();
  const key = `${uid}:${region}`;
  unifiedResultCache.set(key, {
    payload: {
      ...payload,
      profile: {
        ...payload.profile,
      },
    },
    cachedAt,
    expiresAt: Date.now() + effectiveTtl * 1000,
  });
}

export class ProviderQueueOverloadedError extends Error {
  readonly status = 429;
  readonly errorCode: LookupErrorCode = 'PROVIDER_UNAVAILABLE';
  constructor(message: string) {
    super(message);
    this.name = 'ProviderQueueOverloadedError';
  }
}

export async function withProviderSlot<T>(
  providerId: string,
  fn: () => Promise<T>,
  options: {
    maxConcurrent?: number;
    maxQueue?: number;
    queueTimeoutMs?: number;
  } = {}
): Promise<T> {
  const maxConcurrent = Math.max(1, options.maxConcurrent ?? MAX_CONCURRENT_PER_PROVIDER);
  const maxQueue = Math.max(0, options.maxQueue ?? MAX_QUEUE_PER_PROVIDER);
  const queueTimeoutMs = Math.max(100, options.queueTimeoutMs ?? QUEUE_WAIT_TIMEOUT_MS);

  const q = getOrCreateQueue(providerId);

  if (q.active >= maxConcurrent) {
    if (q.waiters.length >= maxQueue) {
      engineMetricsState.queueRejections += 1;
      throw new ProviderQueueOverloadedError(
        `طابور الطلبات للمزوّد (${providerId}) ممتلئ مؤقتاً. يرجى المحاولة بعد لحظات.`
      );
    }

    await new Promise<void>((resolve, reject) => {
      const waiter: ProviderQueueState['waiters'][number] = {
        resolve: () => {
          clearTimeout(waiter.timer);
          resolve();
        },
        reject: (err: Error) => {
          clearTimeout(waiter.timer);
          reject(err);
        },
        timer: setTimeout(() => {
          const idx = q.waiters.indexOf(waiter);
          if (idx >= 0) q.waiters.splice(idx, 1);
          engineMetricsState.queueRejections += 1;
          reject(
            new ProviderQueueOverloadedError(
              `انتهت مهلة انتظار الدور في طابور المزوّد (${providerId}).`
            )
          );
        }, queueTimeoutMs),
      };
      q.waiters.push(waiter);
    });
  }

  q.active += 1;
  const totalActive = getTotalActiveRequests();
  if (totalActive > engineMetricsState.peakConcurrency) {
    engineMetricsState.peakConcurrency = totalActive;
  }

  try {
    return await fn();
  } finally {
    q.active = Math.max(0, q.active - 1);
    const nextWaiter = q.waiters.shift();
    if (nextWaiter) {
      nextWaiter.resolve();
    }
  }
}

export function getLookupEngineMetrics(): LookupEngineMetrics {
  return {
    cacheEntries: unifiedResultCache.size,
    cacheHits: engineMetricsState.cacheHits,
    cacheMisses: engineMetricsState.cacheMisses,
    dedupHits: engineMetricsState.dedupHits,
    failoversTriggered: engineMetricsState.failoversTriggered,
    activeRequests: getTotalActiveRequests(),
    queuedRequests: getTotalQueuedRequests(),
    queueRejections: engineMetricsState.queueRejections,
    peakConcurrency: engineMetricsState.peakConcurrency,
    rejectedQueueOverflow: engineMetricsState.queueRejections,
    timeoutCount: engineMetricsState.timeoutCount,
    maxConcurrentPerProvider: MAX_CONCURRENT_PER_PROVIDER,
    maxQueuePerProvider: MAX_QUEUE_PER_PROVIDER,
  };
}

export function computeProviderSuccessRate(cfg: {
  successCount?: number;
  failedCount?: number;
  errorsTotal?: number;
}): number {
  const ok = Math.max(0, cfg.successCount ?? 0);
  const fail = Math.max(0, cfg.failedCount ?? cfg.errorsTotal ?? 0);
  const total = ok + fail;
  if (total === 0) return 0;
  return Math.round((ok / total) * 100);
}

export function mapProviderSemanticStatus(
  cfg: Pick<
    StoredApiProviderConfig,
    | 'baseUrl'
    | 'authType'
    | 'encryptedApiKey'
    | 'hasApiKey'
    | 'apiKeyEnvVar'
    | 'status'
    | 'enabled'
    | 'lastStatus'
    | 'healthStatus'
    | 'lastHttpStatus'
    | 'successCount'
    | 'failedCount'
    | 'errorsTotal'
  >,
  circuitState: ProviderCircuitState = 'closed'
): SemanticProviderStatus {
  if (!cfg.baseUrl || !validateCustomProviderBaseUrl(cfg.baseUrl).valid) {
    return 'NOT_CONFIGURED';
  }
  const hasAuthSecret = Boolean(cfg.encryptedApiKey || cfg.hasApiKey || cfg.apiKeyEnvVar);
  if (cfg.authType && cfg.authType !== 'none' && !hasAuthSecret) {
    return 'NOT_CONFIGURED';
  }
  if (cfg.status === 'disabled' || !cfg.enabled) {
    return 'DEGRADED';
  }
  if (circuitState === 'open') {
    return 'DOWN';
  }
  if (cfg.lastStatus === 'untested') {
    return 'NOT_VERIFIED';
  }

  const h: ProviderHealthStatus | undefined = cfg.healthStatus;
  if (
    cfg.lastStatus === 'error' ||
    h === 'server_error' ||
    h === 'auth_failed' ||
    h === 'invalid_response' ||
    h === 'timeout'
  ) {
    if (circuitState === 'half_open') return 'DEGRADED';
    return 'DOWN';
  }

  const rate = computeProviderSuccessRate(cfg);
  const totalChecks =
    (cfg.successCount ?? 0) + (cfg.failedCount ?? cfg.errorsTotal ?? 0);
  if (
    circuitState === 'half_open' ||
    cfg.lastStatus === 'degraded' ||
    h === 'slow' ||
    (totalChecks >= 4 && rate < 75)
  ) {
    return 'DEGRADED';
  }

  if (cfg.lastStatus === 'ok') {
    return 'WORKING';
  }

  return 'NOT_VERIFIED';
}

export function isProviderUrlValidAndEnabled(cfg: StoredApiProviderConfig): boolean {
  if (cfg.status === 'disabled' || !cfg.enabled || !cfg.baseUrl) return false;
  if (!validateCustomProviderBaseUrl(cfg.baseUrl).valid) return false;
  if (cfg.authType && cfg.authType !== 'none' && !cfg.encryptedApiKey && !cfg.hasApiKey && !cfg.apiKeyEnvVar) {
    return false;
  }
  return true;
}

export function computeProviderDispatchScore(
  cfg: StoredApiProviderConfig,
  region: ApiRegionCode,
  options: { useLiveGuards?: boolean } = {}
): number {
  const circuit = getProviderCircuitSnapshot(cfg.id);
  let score = 0;

  if (options.useLiveGuards) {
    if (circuit.circuitState === 'closed') score += 500;
    else if (circuit.circuitState === 'half_open') score += 200;
    else score -= 400;
  } else {
    score += 500;
  }

  if (cfg.lastStatus === 'ok') score += 300;
  else if (cfg.lastStatus === 'degraded') score += 160;
  else if (cfg.lastStatus === 'untested') score += 110;
  else score -= 120;

  if (cfg.healthStatus === 'slow') score -= 40;
  if (cfg.healthStatus === 'auth_failed' || cfg.healthStatus === 'invalid_response') score -= 80;

  const regions = cfg.supportedRegions || ['AUTO'];
  if (regions.includes(region)) score += 140;
  else if (regions.includes('AUTO')) score += 60;
  else score -= 220;

  const rate = computeProviderSuccessRate(cfg);
  const total = (cfg.successCount ?? 0) + (cfg.failedCount ?? 0);
  if (total > 0) {
    score += Math.round(rate * 0.8);
  }

  if (cfg.avgLatencyMs && cfg.avgLatencyMs > 0) {
    score += Math.max(0, 45 - Math.round(cfg.avgLatencyMs / 100));
  }

  // Equal-peer policy: ZERO bonus for Primary/Fallback/priority order.
  return score;
}

/**
 * Selects ALL enabled, valid, circuit-eligible providers as EQUAL PEERS for parallel aggregation.
 * ZERO Primary / Backup / Fallback / priority slot assignment.
 */
export function selectEligibleParallelProviders(
  reg: StoredApiProvidersRegistry,
  region: ApiRegionCode,
  options: { useLiveGuards?: boolean } = {}
): {
  eligible: StoredApiProviderConfig[];
  skipped: Array<{ providerId: string; providerName: string; reason: string }>;
} {
  const useLiveGuards = options.useLiveGuards ?? true;
  const eligible: StoredApiProviderConfig[] = [];
  const skipped: Array<{ providerId: string; providerName: string; reason: string }> = [];

  for (const prov of reg.providers) {
    if (prov.status === 'disabled' || !prov.enabled) {
      skipped.push({ providerId: prov.id, providerName: prov.name, reason: 'DISABLED' });
      continue;
    }
    if (!isProviderUrlValidAndEnabled(prov)) {
      skipped.push({ providerId: prov.id, providerName: prov.name, reason: 'INVALID_OR_UNCONFIGURED' });
      continue;
    }
    if (useLiveGuards) {
      const snap = getProviderCircuitSnapshot(prov.id);
      if (snap.circuitState === 'open') {
        skipped.push({ providerId: prov.id, providerName: prov.name, reason: 'CIRCUIT_OPEN' });
        continue;
      }
    }
    eligible.push(prov);
  }

  // Check region compatibility neutrally (never drop AUTO providers)
  const regionCompatible = eligible.filter((p) => {
    const regions = p.supportedRegions || ['AUTO'];
    return region === 'AUTO' || regions.includes('AUTO') || regions.includes(region);
  });

  if (regionCompatible.length > 0) {
    const incompatibleIds = new Set(eligible.map((p) => p.id));
    for (const c of regionCompatible) incompatibleIds.delete(c.id);
    for (const p of eligible) {
      if (incompatibleIds.has(p.id)) {
        skipped.push({ providerId: p.id, providerName: p.name, reason: 'REGION_UNSUPPORTED' });
      }
    }
    return { eligible: regionCompatible, skipped };
  }

  return { eligible, skipped };
}

/**
 * Equal-peer wrapper retained for compatibility with diagnostics/tests.
 * Returns all eligible providers sorted strictly by live runtime health & latency — NEVER Primary/Fallback.
 */
export function selectOrderedProviders(
  reg: StoredApiProvidersRegistry,
  region: ApiRegionCode,
  options: { useLiveGuards?: boolean } = {}
): {
  ordered: StoredApiProviderConfig[];
  activeSkippedReason?: string;
} {
  const { eligible, skipped } = selectEligibleParallelProviders(reg, region, options);
  if (eligible.length === 0) {
    return { ordered: [], activeSkippedReason: skipped.length > 0 ? skipped[0].reason : 'ALL_DISABLED' };
  }

  const ordered = [...eligible]
    .map((p) => ({
      provider: p,
      score: computeProviderDispatchScore(p, region, { useLiveGuards: options.useLiveGuards ?? true }),
    }))
    .sort((a, b) => b.score - a.score)
    .map((item) => item.provider);

  return { ordered };
}
