import type {
  AdminSystemStatusReport,
  ApiManagerOverview,
  ApiProviderPublicConfig,
  MobileVersoSupplementaryConfig,
  NexffSupplementaryConfig,
  PubgApiProviderPublicConfig,
  ServiceLiveState,
  ServiceStatusNode,
} from '../src/types/krypton.ts';

const STATUS_CACHE_TTL_MS = 30_000;
const PROBE_TIMEOUT_MS = 5_000;
const PROBE_UID = '608823917';
const RECENT_SUCCESS_WINDOW_MS = 15 * 60_000;

interface ProbeOutcome {
  ok: boolean;
  httpStatus: number | null;
  latencyMs: number | null;
  reason: string | null;
}

export interface SystemStatusDeps {
  getApiManagerOverview: () => Promise<ApiManagerOverview>;
  getActivePubgProvider: () => Promise<PubgApiProviderPublicConfig | null>;
  isFreeFireConfigured: () => Promise<boolean>;
  isPubgConfigured: () => Promise<boolean>;
  isSupabaseConfigured: () => boolean;
  checkDatabase: () => Promise<{
    connected: boolean;
    latencyMs: number | null;
    reason: string | null;
    label: string;
  }>;
  probeHttp: (
    url: string,
    opts?: { timeoutMs?: number; headers?: Record<string, string>; expectJson?: boolean }
  ) => Promise<ProbeOutcome>;
  nowMs?: () => number;
  getUptimeSeconds?: () => number;
  lastSuccessfulAuraCheckAt?: string | null;
}

let cachedReport: { report: AdminSystemStatusReport; expiresAt: number } | null = null;
const lastConnectedMap = new Map<string, string>();

export function clearSystemStatusCache(): void {
  cachedReport = null;
  lastConnectedMap.clear();
}

function rememberConnected(id: string, iso: string | null | undefined): string | null {
  if (iso) {
    const prev = lastConnectedMap.get(id);
    if (!prev || iso > prev) {
      lastConnectedMap.set(id, iso);
    }
  }
  return lastConnectedMap.get(id) ?? null;
}

function safeHostLabel(rawUrl: string | undefined | null): string {
  if (!rawUrl) return 'unconfigured';
  try {
    const parsed = new URL(rawUrl);
    return parsed.host;
  } catch {
    return rawUrl.replace(/^https?:\/\//i, '').split('/')[0] || 'unknown';
  }
}

export async function defaultProbeHttp(
  url: string,
  opts?: { timeoutMs?: number; headers?: Record<string, string>; expectJson?: boolean }
): Promise<ProbeOutcome> {
  const timeoutMs = Math.min(Math.max(opts?.timeoutMs ?? PROBE_TIMEOUT_MS, 1000), 8000);
  const start = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: ctrl.signal,
      headers: {
        Accept: opts?.expectJson
          ? 'application/json'
          : 'application/json,text/html;q=0.8,*/*;q=0.5',
        'User-Agent': 'KRYPTON-FF-AdminStatus/1.0',
        ...(opts?.headers || {}),
      },
    });
    const latencyMs = Date.now() - start;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (res.ok) {
      if (opts?.expectJson && !contentType.includes('json')) {
        await res.body?.cancel().catch(() => {});
        return {
          ok: false,
          httpStatus: res.status,
          latencyMs,
          reason: `Endpoint returned non-JSON response (${contentType.split(';')[0] || 'unknown'})`,
        };
      }
      if (opts?.expectJson) {
        const text = await res.text().catch(() => '');
        try {
          const parsed = JSON.parse(text) as Record<string, unknown> | null;
          if (!parsed || typeof parsed !== 'object') {
            return {
              ok: false,
              httpStatus: res.status,
              latencyMs,
              reason: 'API returned empty or non-object JSON payload',
            };
          }
        } catch {
          return {
            ok: false,
            httpStatus: res.status,
            latencyMs,
            reason: 'API returned malformed JSON body',
          };
        }
      } else {
        await res.body?.cancel().catch(() => {});
      }
      return { ok: true, httpStatus: res.status, latencyMs, reason: null };
    }
    // Drain minimally without buffering huge payloads
    await res.body?.cancel().catch(() => {});
    return {
      ok: false,
      httpStatus: res.status,
      latencyMs,
      reason:
        res.status === 403
          ? 'Blocked by remote protection (HTTP 403)'
          : res.status === 429
          ? 'Rate limited (HTTP 429)'
          : res.status === 504
          ? 'Gateway timeout (HTTP 504)'
          : `HTTP ${res.status}`,
    };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const isAbort =
      err instanceof Error && (err.name === 'AbortError' || /abort|timeout/i.test(err.message));
    return {
      ok: false,
      httpStatus: isAbort ? 504 : null,
      latencyMs,
      reason: isAbort
        ? `Timed out after ${timeoutMs}ms`
        : err instanceof Error
        ? err.message.slice(0, 120)
        : 'Network error',
    };
  } finally {
    clearTimeout(timer);
  }
}

function deriveAuraUrl(provider: ApiProviderPublicConfig | undefined): string | null {
  if (!provider?.baseUrl) return null;
  const base = provider.baseUrl.replace(/\/+$/, '');
  const endpoint = (provider.endpoint || '/api/player').startsWith('/')
    ? provider.endpoint || '/api/player'
    : `/${provider.endpoint}`;
  const uidParam = provider.requestParams?.uidParam || 'uid';
  const regionParam = provider.requestParams?.regionParam;
  const url = new URL(`${base}${endpoint}`);
  url.searchParams.set(uidParam, provider.testUid || PROBE_UID);
  if (regionParam) {
    url.searchParams.set(regionParam, 'ME');
  }
  return url.toString();
}

export function evaluatePrimaryStatus(params: {
  provider: ApiProviderPublicConfig | undefined;
  configured: boolean;
  nowIso: string;
  nowMs: number;
  probe: ProbeOutcome | null;
  lastSuccessfulCheckAt?: string | null;
}): ServiceStatusNode {
  const { provider, configured, nowIso, nowMs, probe, lastSuccessfulCheckAt } = params;
  const name = provider?.name || 'AuraFFX (Primary Provider)';
  const endpointLabel = safeHostLabel(provider?.baseUrl);

  const knownLastConnected = rememberConnected(
    'auraffx',
    [
      probe?.ok ? nowIso : null,
      provider?.lastSuccessAt || null,
      lastSuccessfulCheckAt || null,
    ]
      .filter((v): v is string => Boolean(v))
      .sort()
      .pop() ?? null
  );

  if (!configured || !provider || !provider.enabled) {
    return {
      id: 'auraffx',
      name,
      role: 'primary',
      status: 'OFFLINE',
      enabled: Boolean(provider?.enabled),
      configured,
      endpointLabel,
      latencyMs: null,
      httpStatus: null,
      lookupStatus: 'untested',
      lastCheckedAt: nowIso,
      lastConnectedAt: knownLastConnected,
      reason: !configured
        ? 'Primary provider is not configured'
        : 'Primary provider is disabled',
    };
  }

  if (probe) {
    if (probe.ok) {
      return {
        id: 'auraffx',
        name,
        role: 'primary',
        status: 'ONLINE',
        enabled: true,
        configured: true,
        endpointLabel,
        latencyMs: probe.latencyMs,
        httpStatus: probe.httpStatus,
        lookupStatus: 'ok',
        lastCheckedAt: nowIso,
        lastConnectedAt: rememberConnected('auraffx', nowIso),
        reason: null,
      };
    }
    const isTransient =
      probe.httpStatus === 429 ||
      probe.httpStatus === 502 ||
      probe.httpStatus === 503 ||
      probe.httpStatus === 504;
    return {
      id: 'auraffx',
      name,
      role: 'primary',
      status: isTransient ? 'DEGRADED' : 'OFFLINE',
      enabled: true,
      configured: true,
      endpointLabel,
      latencyMs: probe.latencyMs,
      httpStatus: probe.httpStatus,
      lookupStatus: probe.httpStatus === 504 ? 'timeout' : 'error',
      lastCheckedAt: nowIso,
      lastConnectedAt: knownLastConnected,
      reason: probe.reason || 'Live probe failed',
    };
  }

  // No live probe requested — derive honestly from telemetry & recent real checks (never falsely OFFLINE on 'untested')
  const recentSuccessMs = knownLastConnected ? Date.parse(knownLastConnected) : 0;
  const hasRecentSuccess =
    Number.isFinite(recentSuccessMs) && nowMs - recentSuccessMs <= RECENT_SUCCESS_WINDOW_MS;

  if (provider.lastStatus === 'ok' || hasRecentSuccess) {
    return {
      id: 'auraffx',
      name,
      role: 'primary',
      status: 'ONLINE',
      enabled: true,
      configured: true,
      endpointLabel,
      latencyMs: provider.lastLatencyMs ?? null,
      httpStatus: provider.lastHttpStatus ?? 200,
      lookupStatus: 'ok',
      lastCheckedAt: provider.lastTestedAt || knownLastConnected || nowIso,
      lastConnectedAt: knownLastConnected,
      reason: null,
    };
  }

  if (provider.lastStatus === 'degraded') {
    return {
      id: 'auraffx',
      name,
      role: 'primary',
      status: 'DEGRADED',
      enabled: true,
      configured: true,
      endpointLabel,
      latencyMs: provider.lastLatencyMs ?? null,
      httpStatus: provider.lastHttpStatus ?? null,
      lookupStatus: 'error',
      lastCheckedAt: provider.lastTestedAt || nowIso,
      lastConnectedAt: knownLastConnected,
      reason: provider.lastError || 'Degraded response reported',
    };
  }

  if (provider.lastStatus === 'error') {
    return {
      id: 'auraffx',
      name,
      role: 'primary',
      status: 'OFFLINE',
      enabled: true,
      configured: true,
      endpointLabel,
      latencyMs: provider.lastLatencyMs ?? null,
      httpStatus: provider.lastHttpStatus ?? null,
      lookupStatus: provider.lastHttpStatus === 504 ? 'timeout' : 'error',
      lastCheckedAt: provider.lastTestedAt || nowIso,
      lastConnectedAt: knownLastConnected,
      reason: provider.lastError || 'Last check failed',
    };
  }

  return {
    id: 'auraffx',
    name,
    role: 'primary',
    status: 'CHECKING',
    enabled: true,
    configured: true,
    endpointLabel,
    latencyMs: null,
    httpStatus: null,
    lookupStatus: 'untested',
    lastCheckedAt: nowIso,
    lastConnectedAt: knownLastConnected,
    reason: 'Awaiting live check',
  };
}

export function evaluateMobileVersoStatus(params: {
  cfg: MobileVersoSupplementaryConfig;
  nowIso: string;
  probe: ProbeOutcome | null;
}): ServiceStatusNode {
  const { cfg, nowIso, probe } = params;
  const endpointLabel = safeHostLabel(cfg.baseUrl);
  const lastConnected = rememberConnected(
    'mobileverso',
    probe?.ok ? nowIso : cfg.lastSuccessAt || null
  );

  if (!cfg.installed || !cfg.enabled) {
    return {
      id: 'mobileverso',
      name: cfg.name || 'MobileVerso (Supplementary)',
      role: 'supplementary',
      status: 'OFFLINE',
      enabled: cfg.enabled,
      configured: cfg.installed,
      endpointLabel,
      latencyMs: null,
      httpStatus: null,
      lookupStatus: 'untested',
      lastCheckedAt: cfg.lastTestedAt || nowIso,
      lastConnectedAt: lastConnected,
      reason: !cfg.installed ? 'Not installed' : 'Disabled in API Manager',
    };
  }

  const httpStatus = probe?.httpStatus ?? cfg.lastHttpStatus ?? null;
  const latencyMs = probe?.latencyMs ?? cfg.lastLatencyMs ?? null;

  if (probe?.ok) {
    return {
      id: 'mobileverso',
      name: cfg.name || 'MobileVerso (Supplementary)',
      role: 'supplementary',
      status: 'ONLINE',
      enabled: true,
      configured: true,
      endpointLabel,
      latencyMs,
      httpStatus,
      lookupStatus: 'ok',
      lastCheckedAt: nowIso,
      lastConnectedAt: lastConnected,
      reason: null,
    };
  }

  if (httpStatus === 403 || cfg.accessPolicyStatus === 'blocked_cloudflare_403') {
    return {
      id: 'mobileverso',
      name: cfg.name || 'MobileVerso (Supplementary)',
      role: 'supplementary',
      status: 'OFFLINE',
      enabled: true,
      configured: true,
      endpointLabel,
      latencyMs,
      httpStatus: 403,
      lookupStatus: 'blocked',
      lastCheckedAt: probe ? nowIso : cfg.lastTestedAt || nowIso,
      lastConnectedAt: lastConnected,
      reason: 'Blocked by Cloudflare (HTTP 403 Forbidden)',
    };
  }

  if (cfg.lastStatus === 'ok' && !probe) {
    return {
      id: 'mobileverso',
      name: cfg.name || 'MobileVerso (Supplementary)',
      role: 'supplementary',
      status: 'ONLINE',
      enabled: true,
      configured: true,
      endpointLabel,
      latencyMs,
      httpStatus,
      lookupStatus: 'ok',
      lastCheckedAt: cfg.lastTestedAt || nowIso,
      lastConnectedAt: lastConnected,
      reason: null,
    };
  }

  if (probe && !probe.ok) {
    return {
      id: 'mobileverso',
      name: cfg.name || 'MobileVerso (Supplementary)',
      role: 'supplementary',
      status: httpStatus === 429 || httpStatus === 503 || httpStatus === 504 ? 'DEGRADED' : 'OFFLINE',
      enabled: true,
      configured: true,
      endpointLabel,
      latencyMs,
      httpStatus,
      lookupStatus: httpStatus === 504 ? 'timeout' : 'error',
      lastCheckedAt: nowIso,
      lastConnectedAt: lastConnected,
      reason: probe.reason || 'Supplementary probe failed',
    };
  }

  if (cfg.lastStatus === 'degraded') {
    return {
      id: 'mobileverso',
      name: cfg.name || 'MobileVerso (Supplementary)',
      role: 'supplementary',
      status: 'DEGRADED',
      enabled: true,
      configured: true,
      endpointLabel,
      latencyMs,
      httpStatus,
      lookupStatus: 'error',
      lastCheckedAt: cfg.lastTestedAt || nowIso,
      lastConnectedAt: lastConnected,
      reason: cfg.lastError || 'Degraded supplementary response',
    };
  }

  return {
    id: 'mobileverso',
    name: cfg.name || 'MobileVerso (Supplementary)',
    role: 'supplementary',
    status: cfg.lastStatus === 'error' ? 'OFFLINE' : 'DEGRADED',
    enabled: true,
    configured: true,
    endpointLabel,
    latencyMs,
    httpStatus,
    lookupStatus: cfg.lastStatus === 'error' ? 'error' : 'untested',
    lastCheckedAt: cfg.lastTestedAt || nowIso,
    lastConnectedAt: lastConnected,
    reason: cfg.lastError || 'Not yet verified via live check',
  };
}

export function evaluateNexffStatus(params: {
  cfg: NexffSupplementaryConfig;
  nowIso: string;
  healthProbe: ProbeOutcome | null;
  lookupProbe: ProbeOutcome | null;
}): ServiceStatusNode {
  const { cfg, nowIso, healthProbe, lookupProbe } = params;
  const endpointLabel = safeHostLabel(cfg.baseUrl);
  const lastConnected = rememberConnected(
    'nexff',
    lookupProbe?.ok ? nowIso : cfg.lastSuccessAt || null
  );

  if (!cfg.installed || !cfg.enabled) {
    return {
      id: 'nexff',
      name: cfg.name || 'NexFF (Supplementary)',
      role: 'supplementary',
      status: 'OFFLINE',
      enabled: cfg.enabled,
      configured: cfg.installed,
      endpointLabel,
      latencyMs: null,
      httpStatus: null,
      healthStatus: cfg.healthStatus || 'untested',
      lookupStatus: cfg.lookupStatus || 'untested',
      cooldownUntil: cfg.cooldownUntil || null,
      lastCheckedAt: cfg.lastTestedAt || nowIso,
      lastConnectedAt: lastConnected,
      reason: !cfg.installed ? 'Not installed' : 'Disabled in API Manager',
    };
  }

  const healthOk = healthProbe ? healthProbe.ok : cfg.healthStatus === 'ok';
  const healthHttp = healthProbe?.httpStatus ?? null;
  const lookupHttp = lookupProbe?.httpStatus ?? cfg.lastHttpStatus ?? null;
  const lookupLatency = lookupProbe?.latencyMs ?? cfg.lastLatencyMs ?? null;

  // Never declare NexFF ONLINE solely from /api/health 200 OK
  if (lookupProbe?.ok) {
    return {
      id: 'nexff',
      name: cfg.name || 'NexFF (Supplementary)',
      role: 'supplementary',
      status: 'ONLINE',
      enabled: true,
      configured: true,
      endpointLabel,
      latencyMs: lookupLatency,
      httpStatus: lookupHttp,
      healthHttpStatus: healthHttp,
      healthStatus: healthOk ? 'ok' : healthProbe ? 'error' : cfg.healthStatus || 'untested',
      lookupStatus: 'ok',
      cooldownUntil: null,
      lastCheckedAt: nowIso,
      lastConnectedAt: lastConnected,
      reason: null,
    };
  }

  const isTimeout =
    lookupHttp === 504 ||
    cfg.lookupStatus === 'timeout' ||
    Boolean(lookupProbe?.reason && /timed out|timeout/i.test(lookupProbe.reason));

  if (isTimeout || (cfg.cooldownUntil && Date.parse(cfg.cooldownUntil) > Date.now())) {
    return {
      id: 'nexff',
      name: cfg.name || 'NexFF (Supplementary)',
      role: 'supplementary',
      status: healthOk ? 'DEGRADED' : 'OFFLINE',
      enabled: true,
      configured: true,
      endpointLabel,
      latencyMs: lookupLatency,
      httpStatus: lookupHttp ?? 504,
      healthHttpStatus: healthHttp,
      healthStatus: healthOk ? 'ok' : healthProbe ? 'error' : cfg.healthStatus || 'untested',
      lookupStatus: 'timeout',
      cooldownUntil: cfg.cooldownUntil || null,
      lastCheckedAt: lookupProbe || healthProbe ? nowIso : cfg.lastTestedAt || nowIso,
      lastConnectedAt: lastConnected,
      reason: healthOk
        ? 'Health endpoint responds 200 OK, but Account Lookup timed out (504)'
        : lookupProbe?.reason || cfg.lastError || 'Lookup gateway timeout (504)',
    };
  }

  if (cfg.lookupStatus === 'ok' && !lookupProbe) {
    return {
      id: 'nexff',
      name: cfg.name || 'NexFF (Supplementary)',
      role: 'supplementary',
      status: 'ONLINE',
      enabled: true,
      configured: true,
      endpointLabel,
      latencyMs: lookupLatency,
      httpStatus: lookupHttp,
      healthHttpStatus: healthHttp,
      healthStatus: healthOk ? 'ok' : cfg.healthStatus || 'untested',
      lookupStatus: 'ok',
      cooldownUntil: cfg.cooldownUntil || null,
      lastCheckedAt: cfg.lastTestedAt || nowIso,
      lastConnectedAt: lastConnected,
      reason: null,
    };
  }

  if (healthOk) {
    return {
      id: 'nexff',
      name: cfg.name || 'NexFF (Supplementary)',
      role: 'supplementary',
      status: 'DEGRADED',
      enabled: true,
      configured: true,
      endpointLabel,
      latencyMs: lookupLatency,
      httpStatus: lookupHttp,
      healthHttpStatus: healthHttp,
      healthStatus: 'ok',
      lookupStatus: lookupProbe ? 'error' : cfg.lookupStatus || 'untested',
      cooldownUntil: cfg.cooldownUntil || null,
      lastCheckedAt: lookupProbe || healthProbe ? nowIso : cfg.lastTestedAt || nowIso,
      lastConnectedAt: lastConnected,
      reason:
        lookupProbe?.reason ||
        cfg.lastError ||
        'Health OK, but Lookup endpoint has not succeeded',
    };
  }

  return {
    id: 'nexff',
    name: cfg.name || 'NexFF (Supplementary)',
    role: 'supplementary',
    status: 'OFFLINE',
    enabled: true,
    configured: true,
    endpointLabel,
    latencyMs: lookupLatency,
    httpStatus: lookupHttp,
    healthHttpStatus: healthHttp,
    healthStatus: healthProbe ? 'error' : cfg.healthStatus || 'untested',
    lookupStatus: lookupProbe ? 'error' : cfg.lookupStatus || 'untested',
    cooldownUntil: cfg.cooldownUntil || null,
    lastCheckedAt: lookupProbe || healthProbe ? nowIso : cfg.lastTestedAt || nowIso,
    lastConnectedAt: lastConnected,
    reason: lookupProbe?.reason || healthProbe?.reason || cfg.lastError || 'Unavailable',
  };
}

export async function buildAdminSystemStatusReport(
  deps: SystemStatusDeps,
  options?: { live?: boolean; bypassCache?: boolean }
): Promise<AdminSystemStatusReport> {
  const nowMs = (deps.nowMs || Date.now)();
  const nowIso = new Date(nowMs).toISOString();

  if (
    !options?.bypassCache &&
    !options?.live &&
    cachedReport &&
    cachedReport.expiresAt > nowMs
  ) {
    return {
      ...cachedReport.report,
      cacheHit: true,
    };
  }

  // If live=true is requested within 5s of a previous check, reuse cache slightly to protect external hosts
  if (
    !options?.bypassCache &&
    options?.live &&
    cachedReport &&
    cachedReport.expiresAt - STATUS_CACHE_TTL_MS + 5_000 > nowMs
  ) {
    return {
      ...cachedReport.report,
      cacheHit: true,
    };
  }

  const [apiManager, pubgCfg, ffConfigured, pubgConfigured, dbCheck] =
    await Promise.all([
      deps.getApiManagerOverview(),
      deps.getActivePubgProvider(),
      deps.isFreeFireConfigured(),
      deps.isPubgConfigured(),
      deps.checkDatabase(),
    ]);

  const activeProvider =
    apiManager.providers.find((p) => p.id === apiManager.activeProviderId) ||
    apiManager.providers[0];

  const shouldLiveProbe = Boolean(options?.live);

  // Run independent external probes in parallel so one slow/failing supplementary provider never blocks AuraFFX
  const [auraProbe, mobileVersoProbe, nexffHealthProbe, nexffLookupProbe] =
    shouldLiveProbe
      ? await Promise.all([
          ffConfigured && activeProvider?.enabled
            ? (() => {
                const url = deriveAuraUrl(activeProvider);
                return url
                  ? deps.probeHttp(url, { timeoutMs: PROBE_TIMEOUT_MS, expectJson: true })
                  : Promise.resolve(null);
              })()
            : Promise.resolve(null),
          apiManager.supplementaryMobileVerso.installed &&
          apiManager.supplementaryMobileVerso.enabled
            ? deps.probeHttp(
                `${apiManager.supplementaryMobileVerso.baseUrl.replace(/\/+$/, '')}${apiManager.supplementaryMobileVerso.playerPathTemplate.replace(
                  '{uid}',
                  PROBE_UID
                )}`,
                { timeoutMs: 4000 }
              )
            : Promise.resolve(null),
          apiManager.supplementaryNexff.installed &&
          apiManager.supplementaryNexff.enabled
            ? deps.probeHttp(
                `${apiManager.supplementaryNexff.baseUrl.replace(/\/+$/, '')}${
                  apiManager.supplementaryNexff.healthEndpoint || '/api/health'
                }`,
                { timeoutMs: 3500 }
              )
            : Promise.resolve(null),
          apiManager.supplementaryNexff.installed &&
          apiManager.supplementaryNexff.enabled
            ? deps.probeHttp(
                `${apiManager.supplementaryNexff.baseUrl.replace(/\/+$/, '')}${
                  apiManager.supplementaryNexff.endpoint || '/api/freefire/get'
                }?uid=${PROBE_UID}&region=ME`,
                { timeoutMs: 4500, expectJson: true }
              )
            : Promise.resolve(null),
        ])
      : [null, null, null, null];

  const backendNode: ServiceStatusNode = {
    id: 'backend',
    name: 'KRYPTON FF Backend API',
    role: 'core',
    status: 'ONLINE',
    enabled: true,
    configured: true,
    endpointLabel: '/api/health',
    latencyMs: 0,
    httpStatus: 200,
    lastCheckedAt: nowIso,
    lastConnectedAt: rememberConnected('backend', nowIso),
    reason: null,
  };

  const databaseNode: ServiceStatusNode = {
    id: 'database',
    name: deps.isSupabaseConfigured() ? 'Supabase PostgreSQL' : 'Local JSON Store',
    role: 'core',
    status: dbCheck.connected ? 'ONLINE' : 'OFFLINE',
    enabled: true,
    configured: true,
    endpointLabel: dbCheck.label,
    latencyMs: dbCheck.latencyMs,
    httpStatus: dbCheck.connected ? 200 : 503,
    lastCheckedAt: nowIso,
    lastConnectedAt: rememberConnected('database', dbCheck.connected ? nowIso : null),
    reason: dbCheck.connected ? null : dbCheck.reason || 'Database unreachable',
  };

  const primaryNode = evaluatePrimaryStatus({
    provider: activeProvider,
    configured: ffConfigured,
    nowIso,
    nowMs,
    probe: auraProbe,
    lastSuccessfulCheckAt: deps.lastSuccessfulAuraCheckAt,
  });

  const mobileVersoNode = evaluateMobileVersoStatus({
    cfg: apiManager.supplementaryMobileVerso,
    nowIso,
    probe: mobileVersoProbe,
  });

  const nexffNode = evaluateNexffStatus({
    cfg: apiManager.supplementaryNexff,
    nowIso,
    healthProbe: nexffHealthProbe,
    lookupProbe: nexffLookupProbe,
  });

  const pubgLastConnected = rememberConnected('pubg', pubgCfg?.lastSuccessAt || null);
  const pubgState: ServiceLiveState =
    !pubgConfigured || !pubgCfg || !pubgCfg.enabled
      ? 'OFFLINE'
      : pubgCfg.lastStatus === 'ok'
      ? 'ONLINE'
      : pubgCfg.lastStatus === 'degraded'
      ? 'DEGRADED'
      : pubgCfg.lastStatus === 'error'
      ? 'OFFLINE'
      : 'CHECKING';

  const pubgNode: ServiceStatusNode = {
    id: 'pubg',
    name: pubgCfg?.name || 'PUBG Provider',
    role: 'supplementary',
    status: pubgState,
    enabled: Boolean(pubgCfg?.enabled),
    configured: pubgConfigured,
    endpointLabel: safeHostLabel(pubgCfg?.baseUrl),
    latencyMs: pubgCfg?.lastLatencyMs ?? null,
    httpStatus: pubgCfg?.lastHttpStatus ?? null,
    lastCheckedAt: pubgCfg?.lastTestedAt || nowIso,
    lastConnectedAt: pubgLastConnected,
    reason:
      !pubgConfigured || !pubgCfg
        ? 'No active PUBG provider configured'
        : !pubgCfg.enabled
        ? 'PUBG provider disabled'
        : pubgCfg.lastError || (pubgState === 'CHECKING' ? 'Awaiting live check' : null),
  };

  const report: AdminSystemStatusReport = {
    checkedAt: nowIso,
    cacheHit: false,
    uptimeSeconds: Math.floor((deps.getUptimeSeconds || process.uptime)()),
    // AuraFFX status strictly reflects ONLY the primary provider (never downgraded by supplementary providers)
    overallPrimaryState: primaryNode.status,
    backend: backendNode,
    database: databaseNode,
    primaryProvider: primaryNode,
    supplementaryProviders: [mobileVersoNode, nexffNode],
    pubgProvider: pubgNode,
  };

  cachedReport = {
    report,
    expiresAt: nowMs + STATUS_CACHE_TTL_MS,
  };

  return report;
}
