import type {
  ApiRegionCode,
  FreeFireAccountProfile,
  LookupErrorCode,
  ProviderCircuitState,
  ProviderDiagnosticsResult,
  ProviderHealthStatus,
} from '../../src/types/krypton.ts';
import type { StoredApiProviderConfig } from '../store.ts';
import type { FetchLike } from './nftoken-provider.ts';

export type ProviderLookupSuccess = {
  ok: true;
  profile: FreeFireAccountProfile;
  httpStatus: number;
  contentType: string;
  latencyMs: number;
  endpointTested: string;
};

export type ProviderLookupFailure = {
  ok: false;
  status: number;
  httpStatus: number;
  contentType: string;
  latencyMs: number;
  endpointTested: string;
  error: string;
  errorCode: LookupErrorCode;
  diagnosticDetail?: string;
  upstreamOutage?: boolean;
};

export type ProviderLookupResult = ProviderLookupSuccess | ProviderLookupFailure;

export interface FreeFireProviderAdapter {
  readonly id: string;
  readonly providerType: StoredApiProviderConfig['providerType'];
  matches(config: StoredApiProviderConfig): boolean;
  lookup(
    uid: string,
    region: ApiRegionCode,
    config: StoredApiProviderConfig,
    options?: { fetchImpl?: FetchLike; bypassCache?: boolean }
  ): Promise<ProviderLookupResult>;
  testConnection(
    config: StoredApiProviderConfig,
    options?: { testUid?: string; region?: ApiRegionCode; fetchImpl?: FetchLike }
  ): Promise<ProviderDiagnosticsResult>;
  clearCache(providerId?: string): void;
}

export const SLOW_LATENCY_THRESHOLD_MS = 2500;
export const DEFAULT_CIRCUIT_FAILURE_THRESHOLD = 3;
export const DEFAULT_CIRCUIT_BASE_COOLDOWN_MS = 30_000;
export const DEFAULT_CIRCUIT_MAX_COOLDOWN_MS = 5 * 60_000;

/**
 * Redacts API keys, bearer tokens, secret headers, and sensitive query parameters
 * from any string destined for logs, diagnostics, or API responses.
 */
export function sanitizeProviderErrorText(
  raw: string | null | undefined,
  secret?: string | null
): string {
  let clean = String(raw ?? '').trim();
  if (!clean) return '';
  if (secret && secret.trim().length >= 4) {
    clean = clean.split(secret.trim()).join('[REDACTED]');
  }
  return clean
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
    .replace(
      /((?:x-api-key|api[_-]?key|authorization|token|secret|auth)["']?\s*[:=]\s*["']?)[^\s&"',;}]+/gi,
      '$1[REDACTED]'
    )
    .replace(
      /([?&](?:api[_-]?key|token|key|secret|auth|password|sig)=)[^&\s]+/gi,
      '$1[REDACTED]'
    )
    .slice(0, 600);
}

/**
 * Masks player UID for failure logs (keeps first 2 and last 2 digits when long enough).
 */
export function maskUidForLog(uid: string): string {
  const clean = String(uid || '').trim();
  if (clean.length <= 4) return clean || 'unknown';
  return `${clean.slice(0, 2)}${'*'.repeat(Math.max(2, clean.length - 4))}${clean.slice(-2)}`;
}

/**
 * Classifies an honest, user-visible health status from a real HTTP/lookup result.
 * Never reports "connected" or "healthy" unless the request actually succeeded with valid data.
 */
export function classifyProviderHealthStatus(params: {
  ok: boolean;
  disabled?: boolean;
  httpStatus?: number | null;
  latencyMs?: number | null;
  errorCode?: LookupErrorCode;
  statusLabel?: string | null;
  error?: string | null;
  contentType?: string | null;
}): {
  healthStatus: ProviderHealthStatus;
  statusLabel: string;
} {
  if (params.disabled) {
    return { healthStatus: 'disabled', statusLabel: 'Disabled' };
  }

  const http = params.httpStatus ?? 0;
  const latency = params.latencyMs ?? 0;
  const text = `${params.statusLabel || ''} ${params.error || ''}`.toLowerCase();
  const ct = String(params.contentType || '').toLowerCase();

  if (params.ok) {
    if (latency >= SLOW_LATENCY_THRESHOLD_MS) {
      return { healthStatus: 'slow', statusLabel: 'Slow' };
    }
    return { healthStatus: 'healthy', statusLabel: 'Healthy' };
  }

  if (
    params.errorCode === 'TIMEOUT' ||
    http === 504 ||
    http === 408 ||
    /timeout|etimedout|aborted|مهلة/i.test(text)
  ) {
    return { healthStatus: 'timeout', statusLabel: 'Timeout' };
  }

  if (
    http === 401 ||
    http === 403 ||
    /auth failed|missing api key|unauthorized|forbidden|مفتاح api|المصادقة/i.test(text)
  ) {
    return { healthStatus: 'auth_failed', statusLabel: 'Authentication Failed' };
  }

  if (
    params.errorCode === 'MAPPING_ERROR' ||
    ct.includes('text/html') ||
    /invalid json|json schema mismatch|empty response|html|missing player name|nickname path|basicinfo|non-json|mapping error|غير صالحة|استجابة فارغة|ليس json/i.test(
      text
    )
  ) {
    return { healthStatus: 'invalid_response', statusLabel: 'Invalid Response' };
  }

  if (http === 429 || http === 404 || http >= 500 || http === 0) {
    return { healthStatus: 'server_error', statusLabel: 'Server Error' };
  }

  return { healthStatus: 'server_error', statusLabel: 'Server Error' };
}

// =========================================================================
// Circuit Breaker (Per-Provider, Exponential Cooldown, Half-Open Recovery)
// =========================================================================

interface CircuitEntry {
  state: ProviderCircuitState;
  consecutiveFailures: number;
  openedAtMs: number | null;
  cooldownUntilMs: number | null;
  halfOpenInFlight: boolean;
  lastFailureReason: string | null;
}

const circuitMap = new Map<string, CircuitEntry>();

function getOrCreateCircuit(providerId: string): CircuitEntry {
  let entry = circuitMap.get(providerId);
  if (!entry) {
    entry = {
      state: 'closed',
      consecutiveFailures: 0,
      openedAtMs: null,
      cooldownUntilMs: null,
      halfOpenInFlight: false,
      lastFailureReason: null,
    };
    circuitMap.set(providerId, entry);
  }
  return entry;
}

export interface CircuitSnapshot {
  circuitState: ProviderCircuitState;
  consecutiveFailures: number;
  cooldownUntil: string | null;
}

export interface CircuitTransitionEvent {
  providerId: string;
  fromState: ProviderCircuitState;
  toState: ProviderCircuitState;
  statusCategory: 'Healthy' | 'Degraded' | 'Unavailable';
  reason: string;
  httpStatus?: number | null;
  consecutiveFailures: number;
  cooldownUntil: string | null;
  timestamp: string;
}

const transitionListeners = new Set<(event: CircuitTransitionEvent) => void>();

export function onProviderCircuitTransition(
  listener: (event: CircuitTransitionEvent) => void
): () => void {
  transitionListeners.add(listener);
  return () => {
    transitionListeners.delete(listener);
  };
}

function mapCircuitToStatusCategory(
  state: ProviderCircuitState
): 'Healthy' | 'Degraded' | 'Unavailable' {
  if (state === 'closed') return 'Healthy';
  if (state === 'half_open') return 'Degraded';
  return 'Unavailable';
}

function emitCircuitTransition(
  providerId: string,
  fromState: ProviderCircuitState,
  entry: CircuitEntry,
  reason: string,
  nowMs: number,
  httpStatus?: number | null
): void {
  if (fromState === entry.state) return;
  const event: CircuitTransitionEvent = {
    providerId,
    fromState,
    toState: entry.state,
    statusCategory: mapCircuitToStatusCategory(entry.state),
    reason: sanitizeProviderErrorText(reason),
    httpStatus: httpStatus ?? null,
    consecutiveFailures: entry.consecutiveFailures,
    cooldownUntil:
      entry.state === 'open' && entry.cooldownUntilMs
        ? new Date(entry.cooldownUntilMs).toISOString()
        : null,
    timestamp: new Date(nowMs).toISOString(),
  };
  for (const listener of transitionListeners) {
    try {
      listener(event);
    } catch {
      // Never let telemetry listeners break provider dispatch
    }
  }
}

export function getProviderCircuitSnapshot(providerId: string, nowMs = Date.now()): CircuitSnapshot {
  const entry = circuitMap.get(providerId);
  if (!entry) {
    return { circuitState: 'closed', consecutiveFailures: 0, cooldownUntil: null };
  }
  if (entry.state === 'open' && entry.cooldownUntilMs && nowMs >= entry.cooldownUntilMs) {
    return {
      circuitState: 'half_open',
      consecutiveFailures: entry.consecutiveFailures,
      cooldownUntil: null,
    };
  }
  return {
    circuitState: entry.state,
    consecutiveFailures: entry.consecutiveFailures,
    cooldownUntil:
      entry.state === 'open' && entry.cooldownUntilMs
        ? new Date(entry.cooldownUntilMs).toISOString()
        : null,
  };
}

export function canAttemptProviderCircuit(
  providerId: string,
  nowMs = Date.now()
): { allowed: boolean; isProbe: boolean; state: ProviderCircuitState; remainingMs: number } {
  const entry = getOrCreateCircuit(providerId);
  if (entry.state === 'closed') {
    return { allowed: true, isProbe: false, state: 'closed', remainingMs: 0 };
  }

  if (entry.state === 'open') {
    if (entry.cooldownUntilMs && nowMs >= entry.cooldownUntilMs) {
      const prevState = entry.state;
      entry.state = 'half_open';
      entry.halfOpenInFlight = true;
      emitCircuitTransition(
        providerId,
        prevState,
        entry,
        'Cooldown expired; entering half-open recovery probe.',
        nowMs
      );
      return { allowed: true, isProbe: true, state: 'half_open', remainingMs: 0 };
    }
    const remainingMs = entry.cooldownUntilMs ? Math.max(0, entry.cooldownUntilMs - nowMs) : 0;
    return { allowed: false, isProbe: false, state: 'open', remainingMs };
  }

  // half_open: allow one single recovery probe at a time
  if (!entry.halfOpenInFlight) {
    entry.halfOpenInFlight = true;
    return { allowed: true, isProbe: true, state: 'half_open', remainingMs: 0 };
  }

  return { allowed: false, isProbe: false, state: 'half_open', remainingMs: 5000 };
}

export function recordProviderCircuitOutcome(
  providerId: string,
  outcome: {
    ok: boolean;
    httpStatus?: number | null;
    errorCode?: LookupErrorCode;
    reason?: string | null;
    upstreamOutage?: boolean;
  },
  options: {
    failureThreshold?: number;
    baseCooldownMs?: number;
    maxCooldownMs?: number;
    nowMs?: number;
  } = {}
): CircuitSnapshot {
  const nowMs = options.nowMs ?? Date.now();
  const entry = getOrCreateCircuit(providerId);
  const prevState = entry.state;

  if (outcome.ok) {
    entry.state = 'closed';
    entry.consecutiveFailures = 0;
    entry.openedAtMs = null;
    entry.cooldownUntilMs = null;
    entry.halfOpenInFlight = false;
    entry.lastFailureReason = null;
    emitCircuitTransition(
      providerId,
      prevState,
      entry,
      'Provider recovered and passed health verification.',
      nowMs,
      outcome.httpStatus
    );
    return getProviderCircuitSnapshot(providerId, nowMs);
  }

  // User/data errors (invalid UID, verified account not found, unsupported region) must never trip the circuit breaker.
  const nonTripError =
    outcome.errorCode === 'INVALID_UID' ||
    outcome.errorCode === 'ACCOUNT_NOT_FOUND' ||
    outcome.errorCode === 'REGION_UNSUPPORTED' ||
    outcome.errorCode === 'MAPPING_ERROR';
  if (nonTripError && outcome.httpStatus !== 401 && outcome.httpStatus !== 403 && outcome.httpStatus !== 429) {
    entry.halfOpenInFlight = false;
    return getProviderCircuitSnapshot(providerId, nowMs);
  }

  const threshold = options.failureThreshold ?? DEFAULT_CIRCUIT_FAILURE_THRESHOLD;
  const baseCooldownMs = options.baseCooldownMs ?? DEFAULT_CIRCUIT_BASE_COOLDOWN_MS;
  const maxCooldownMs = options.maxCooldownMs ?? DEFAULT_CIRCUIT_MAX_COOLDOWN_MS;

  entry.consecutiveFailures += 1;
  entry.halfOpenInFlight = false;
  entry.lastFailureReason = sanitizeProviderErrorText(outcome.reason || `HTTP ${outcome.httpStatus ?? 0}`);

  const isAuthFailure = outcome.httpStatus === 401 || outcome.httpStatus === 403;
  const isRateLimited = outcome.httpStatus === 429;
  const shouldOpenImmediately =
    entry.state === 'half_open' || isAuthFailure || isRateLimited;

  if (shouldOpenImmediately || entry.consecutiveFailures >= threshold) {
    const exponent = Math.max(0, entry.consecutiveFailures - (shouldOpenImmediately ? 1 : threshold));
    const cooldownMs = isAuthFailure
      ? Math.min(maxCooldownMs, Math.max(baseCooldownMs * 2, 60_000))
      : Math.min(maxCooldownMs, baseCooldownMs * Math.pow(2, Math.min(exponent, 4)));
    entry.state = 'open';
    entry.openedAtMs = nowMs;
    entry.cooldownUntilMs = nowMs + cooldownMs;
    emitCircuitTransition(
      providerId,
      prevState,
      entry,
      entry.lastFailureReason || `HTTP ${outcome.httpStatus ?? 0}`,
      nowMs,
      outcome.httpStatus
    );
  }

  return getProviderCircuitSnapshot(providerId, nowMs);
}

export function resetProviderCircuit(providerId?: string): void {
  if (!providerId) {
    circuitMap.clear();
    return;
  }
  const existing = circuitMap.get(providerId);
  if (existing && existing.state !== 'closed') {
    const prevState = existing.state;
    circuitMap.delete(providerId);
    const closedEntry: CircuitEntry = {
      state: 'closed',
      consecutiveFailures: 0,
      openedAtMs: null,
      cooldownUntilMs: null,
      halfOpenInFlight: false,
      lastFailureReason: null,
    };
    emitCircuitTransition(
      providerId,
      prevState,
      closedEntry,
      'Circuit breaker manually reset to Healthy.',
      Date.now()
    );
    return;
  }
  circuitMap.delete(providerId);
}

// =========================================================================
// Per-Provider Sliding-Window Rate Limiter
// =========================================================================

const rateWindowMap = new Map<string, number[]>();

export function consumeProviderRateLimit(
  providerId: string,
  maxPerMinute: number,
  nowMs = Date.now()
): { allowed: boolean; retryAfterMs: number; currentCount: number } {
  const limit = Math.max(1, Math.min(300, Math.round(maxPerMinute || 30)));
  const windowMs = 60_000;
  const cutoff = nowMs - windowMs;
  const existing = (rateWindowMap.get(providerId) || []).filter((ts) => ts > cutoff);

  if (existing.length >= limit) {
    const oldest = existing[0];
    const retryAfterMs = Math.max(250, oldest + windowMs - nowMs);
    rateWindowMap.set(providerId, existing);
    return { allowed: false, retryAfterMs, currentCount: existing.length };
  }

  existing.push(nowMs);
  rateWindowMap.set(providerId, existing);
  return { allowed: true, retryAfterMs: 0, currentCount: existing.length };
}

export function resetProviderRateLimits(providerId?: string): void {
  if (!providerId) {
    rateWindowMap.clear();
    return;
  }
  rateWindowMap.delete(providerId);
}

// =========================================================================
// In-Flight Request Deduplication
// =========================================================================

const inFlightLookups = new Map<string, Promise<unknown>>();

export function runDeduplicatedLookup<T>(
  key: string,
  enabled: boolean,
  factory: () => Promise<T>
): Promise<T> {
  if (!enabled) {
    return factory();
  }
  const existing = inFlightLookups.get(key) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }
  const promise = factory().finally(() => {
    if (inFlightLookups.get(key) === promise) {
      inFlightLookups.delete(key);
    }
  });
  inFlightLookups.set(key, promise);
  return promise;
}

export function isLookupInFlight(key: string): boolean {
  return inFlightLookups.has(key);
}

export function clearInFlightLookups(): void {
  inFlightLookups.clear();
}

export function isNonRetryableProviderFailure(res: ProviderLookupFailure): boolean {
  if (
    res.errorCode === 'INVALID_UID' ||
    res.errorCode === 'ACCOUNT_NOT_FOUND' ||
    res.errorCode === 'REGION_UNSUPPORTED' ||
    res.errorCode === 'MAPPING_ERROR'
  ) {
    return true;
  }
  // Never retry auth failures (401/403), missing endpoint (404), or client validation errors (400).
  if (
    res.httpStatus === 401 ||
    res.httpStatus === 403 ||
    res.httpStatus === 404 ||
    res.httpStatus === 400
  ) {
    return true;
  }
  return false;
}

export function isFailoverEligibleFailure(res: ProviderLookupFailure): boolean {
  // Never fail over for invalid user input or verified non-existent player account.
  if (res.errorCode === 'INVALID_UID' || res.errorCode === 'ACCOUNT_NOT_FOUND') {
    return false;
  }
  return (
    res.errorCode === 'PROVIDER_UNAVAILABLE' ||
    res.errorCode === 'TIMEOUT' ||
    res.errorCode === 'REGION_UNSUPPORTED' ||
    res.errorCode === 'MAPPING_ERROR' ||
    res.httpStatus === 401 ||
    res.httpStatus === 403 ||
    res.httpStatus === 429 ||
    res.httpStatus >= 500
  );
}
