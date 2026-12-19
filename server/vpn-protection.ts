import crypto from 'crypto';
import type { Request } from 'express';
import net from 'net';
import type {
  VpnCheckResult,
  VpnDetectionLogEntry,
  VpnDetectionProvider,
  VpnManualBlockEntry,
  VpnProtectionOverview,
  VpnProtectionPublicConfig,
  VpnProtectionStats,
  VpnReasonCode,
} from '../src/types/krypton.ts';
import { decryptSecret, encryptSecret, extractApiKeyLast4 } from './crypto.ts';
import {
  isPrivateOrReservedIp,
  maskIpAddress,
  normalizeIp,
} from './security.ts';
import { getDb, saveDb } from './store.ts';
import {
  getAppSettingFromSupabase,
  isSupabaseConfigured,
  persistAppSettingToSupabase,
} from './supabase.ts';

const SUPABASE_SETTINGS_KEY = 'vpn_protection_state';
const MAX_CACHE_ENTRIES = 20_000;
const MAX_LOG_ENTRIES = 250;

export const ALLOWED_VPN_PROVIDERS: readonly VpnDetectionProvider[] = [
  'proxycheck',
  'vpnapi',
  'iphub',
  'ipinfo',
  'ipapi_is',
] as const;

export interface StoredVpnProtectionConfig {
  enabled: boolean;
  blockVpn: boolean;
  blockProxy: boolean;
  blockTor: boolean;
  blockDatacenter: boolean;
  blockAnonymizer: boolean;
  provider: VpnDetectionProvider;
  encryptedApiKey: string | null;
  apiKeyLast4: string | null;
  timeoutMs: number;
  cacheTtlSeconds: number;
  whitelistedIps: string[];
  manualBlockedIps: VpnManualBlockEntry[];
  updatedAt: string;
}

export interface StoredVpnProtectionState {
  config: StoredVpnProtectionConfig;
  stats: VpnProtectionStats;
  recentLogs: VpnDetectionLogEntry[];
}

export interface IpIntelligenceVerdict {
  isVpn: boolean;
  isProxy: boolean;
  isTor: boolean;
  isDatacenter: boolean;
  isAnonymizer: boolean;
  provider: string;
  country?: string | null;
  asn?: string | null;
  org?: string | null;
  detail?: string;
}

interface CacheEntry {
  verdict: IpIntelligenceVerdict;
  expiresAt: number;
}

const ipCache = new Map<string, CacheEntry>();
let stateCache: { state: StoredVpnProtectionState; loadedAt: number } | null = null;
const STATE_CACHE_TTL_MS = 10_000;

export function resolveTrustedProxyHops(): number {
  const raw = Number.parseInt(process.env.TRUSTED_PROXY_HOPS || '1', 10);
  if (!Number.isFinite(raw) || raw < 0) return 1;
  return Math.min(raw, 5);
}

function getEnvApiKey(): string | null {
  const v =
    process.env.VPN_DETECTION_API_KEY?.trim() ||
    process.env.IP_INTELLIGENCE_API_KEY?.trim() ||
    '';
  return v || null;
}

function getEnvProvider(): VpnDetectionProvider {
  const raw = String(process.env.VPN_DETECTION_PROVIDER || '').trim().toLowerCase();
  if ((ALLOWED_VPN_PROVIDERS as readonly string[]).includes(raw)) {
    return raw as VpnDetectionProvider;
  }
  return 'proxycheck';
}

export function createDefaultVpnStats(): VpnProtectionStats {
  return {
    totalChecks: 0,
    totalBlocked: 0,
    vpnBlocked: 0,
    proxyBlocked: 0,
    torBlocked: 0,
    datacenterBlocked: 0,
    anonymizerBlocked: 0,
    manualBlocked: 0,
    allowedCount: 0,
    whitelistedCount: 0,
    cacheHits: 0,
    apiErrors: 0,
  };
}

export function createDefaultVpnConfig(): StoredVpnProtectionConfig {
  return {
    enabled: false,
    blockVpn: true,
    blockProxy: true,
    blockTor: true,
    blockDatacenter: true,
    blockAnonymizer: true,
    provider: getEnvProvider(),
    encryptedApiKey: null,
    apiKeyLast4: null,
    timeoutMs: 3500,
    cacheTtlSeconds: 1800,
    whitelistedIps: [],
    manualBlockedIps: [],
    updatedAt: new Date().toISOString(),
  };
}

export function normalizeState(raw: unknown): StoredVpnProtectionState {
  const defCfg = createDefaultVpnConfig();
  const defStats = createDefaultVpnStats();
  if (!raw || typeof raw !== 'object') {
    return { config: defCfg, stats: defStats, recentLogs: [] };
  }
  const obj = raw as Partial<StoredVpnProtectionState>;
  const c = (obj.config || {}) as Partial<StoredVpnProtectionConfig>;
  const provider =
    typeof c.provider === 'string' &&
    (ALLOWED_VPN_PROVIDERS as readonly string[]).includes(c.provider)
      ? (c.provider as VpnDetectionProvider)
      : defCfg.provider;

  const whitelistedIps = Array.isArray(c.whitelistedIps)
    ? Array.from(
        new Set(
          c.whitelistedIps
            .map((ip) => normalizeIp(String(ip || '')))
            .filter((ip) => net.isIP(ip) !== 0)
        )
      )
    : [];

  const manualBlockedIps: VpnManualBlockEntry[] = Array.isArray(c.manualBlockedIps)
    ? c.manualBlockedIps
        .filter((e) => e && typeof e === 'object' && net.isIP(normalizeIp(e.ip)) !== 0)
        .map((e) => ({
          ip: normalizeIp(e.ip),
          reason: String(e.reason || 'Manually blocked by administrator').slice(0, 200),
          addedBy: e.addedBy ? String(e.addedBy).slice(0, 120) : undefined,
          createdAt: e.createdAt || new Date().toISOString(),
        }))
    : [];

  const s = (obj.stats || {}) as Partial<VpnProtectionStats>;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

  return {
    config: {
      enabled: Boolean(c.enabled),
      blockVpn: c.blockVpn !== false,
      blockProxy: c.blockProxy !== false,
      blockTor: c.blockTor !== false,
      blockDatacenter: c.blockDatacenter !== false,
      blockAnonymizer: c.blockAnonymizer !== false,
      provider,
      encryptedApiKey: typeof c.encryptedApiKey === 'string' && c.encryptedApiKey.trim() ? c.encryptedApiKey.trim() : null,
      apiKeyLast4: typeof c.apiKeyLast4 === 'string' && c.apiKeyLast4.trim() ? c.apiKeyLast4.trim() : null,
      timeoutMs: Math.min(Math.max(Number(c.timeoutMs) || 3500, 1500), 6000),
      cacheTtlSeconds: Math.min(Math.max(Number(c.cacheTtlSeconds) || 1800, 60), 86400),
      whitelistedIps,
      manualBlockedIps,
      updatedAt: typeof c.updatedAt === 'string' ? c.updatedAt : defCfg.updatedAt,
    },
    stats: {
      totalChecks: num(s.totalChecks),
      totalBlocked: num(s.totalBlocked),
      vpnBlocked: num(s.vpnBlocked),
      proxyBlocked: num(s.proxyBlocked),
      torBlocked: num(s.torBlocked),
      datacenterBlocked: num(s.datacenterBlocked),
      anonymizerBlocked: num(s.anonymizerBlocked),
      manualBlocked: num(s.manualBlocked),
      allowedCount: num(s.allowedCount),
      whitelistedCount: num(s.whitelistedCount),
      cacheHits: num(s.cacheHits),
      apiErrors: num(s.apiErrors),
    },
    recentLogs: Array.isArray(obj.recentLogs) ? obj.recentLogs.slice(0, MAX_LOG_ENTRIES) : [],
  };
}

export async function getVpnProtectionState(
  options?: { bypassCache?: boolean }
): Promise<StoredVpnProtectionState> {
  const now = Date.now();
  if (!options?.bypassCache && stateCache && now - stateCache.loadedAt < STATE_CACHE_TTL_MS) {
    return stateCache.state;
  }

  let raw: unknown = null;
  if (isSupabaseConfigured()) {
    raw = await getAppSettingFromSupabase<unknown>(SUPABASE_SETTINGS_KEY, null).catch(() => null);
  }
  if (!raw) {
    const db = getDb() as unknown as { vpnProtection?: StoredVpnProtectionState };
    raw = db.vpnProtection || null;
  }
  const state = normalizeState(raw);
  stateCache = { state, loadedAt: now };
  return state;
}

export async function saveVpnProtectionState(
  state: StoredVpnProtectionState
): Promise<StoredVpnProtectionState> {
  const normalized = normalizeState(state);
  normalized.config.updatedAt = new Date().toISOString();
  stateCache = { state: normalized, loadedAt: Date.now() };

  const db = getDb() as unknown as { vpnProtection?: StoredVpnProtectionState };
  db.vpnProtection = normalized;

  if (isSupabaseConfigured()) {
    const saved = await persistAppSettingToSupabase(SUPABASE_SETTINGS_KEY, normalized);
    if (!saved.ok) {
      throw new Error(saved.error || 'تعذّر حفظ إعدادات حماية VPN في قاعدة البيانات.');
    }
  } else {
    saveDb();
  }
  return normalized;
}

export function clearVpnIpCache(): number {
  const count = ipCache.size;
  ipCache.clear();
  return count;
}

export function clearVpnStateCache(): void {
  stateCache = null;
}

export function resolveEffectiveApiKey(cfg: StoredVpnProtectionConfig): {
  key: string | null;
  source: 'encrypted_db' | 'env' | 'none';
} {
  if (cfg.encryptedApiKey) {
    const decrypted = decryptSecret(cfg.encryptedApiKey);
    if (decrypted) return { key: decrypted, source: 'encrypted_db' };
  }
  const envKey = getEnvApiKey();
  if (envKey) return { key: envKey, source: 'env' };
  return { key: null, source: 'none' };
}

export function toPublicVpnConfig(cfg: StoredVpnProtectionConfig): VpnProtectionPublicConfig {
  const eff = resolveEffectiveApiKey(cfg);
  return {
    enabled: cfg.enabled,
    blockVpn: cfg.blockVpn,
    blockProxy: cfg.blockProxy,
    blockTor: cfg.blockTor,
    blockDatacenter: cfg.blockDatacenter,
    blockAnonymizer: cfg.blockAnonymizer,
    provider: cfg.provider,
    hasApiKey: Boolean(eff.key),
    apiKeyLast4:
      eff.source === 'encrypted_db'
        ? cfg.apiKeyLast4 || extractApiKeyLast4(eff.key)
        : eff.source === 'env'
        ? extractApiKeyLast4(eff.key)
        : null,
    apiKeySource: eff.source,
    timeoutMs: cfg.timeoutMs,
    cacheTtlSeconds: cfg.cacheTtlSeconds,
    whitelistedIps: [...cfg.whitelistedIps],
    manualBlockedIps: [...cfg.manualBlockedIps],
    updatedAt: cfg.updatedAt,
  };
}

export async function getVpnProtectionOverview(
  options?: { bypassCache?: boolean }
): Promise<VpnProtectionOverview> {
  const state = await getVpnProtectionState(options);
  return {
    config: toPublicVpnConfig(state.config),
    stats: { ...state.stats },
    recentLogs: state.recentLogs.slice(0, 100),
    cacheSize: ipCache.size,
    envApiKeyConfigured: Boolean(getEnvApiKey()),
    trustedProxyHops: resolveTrustedProxyHops(),
  };
}

/**
 * Resolves the real client IP safely behind trusted reverse proxies.
 * NEVER blindly trusts the leftmost X-Forwarded-For value supplied by untrusted clients.
 */
export function resolveTrustedClientIp(
  req: Pick<Request, 'ip' | 'headers' | 'socket'> & {
    socket?: { remoteAddress?: string | undefined };
  },
  trustedProxyHops = resolveTrustedProxyHops()
): string {
  const socketIp = normalizeIp(req.socket?.remoteAddress || '');

  // Prefer Express's computed req.ip when Express trust proxy is configured
  if (req.ip) {
    const candidate = normalizeIp(req.ip);
    if (net.isIP(candidate) !== 0) {
      return candidate;
    }
  }

  // Fallback for raw requests without req.ip: ONLY inspect X-Forwarded-For
  // if the immediate peer is a trusted loopback/private proxy, and walk from the RIGHT.
  const xffRaw = req.headers?.['x-forwarded-for'];
  if (
    trustedProxyHops > 0 &&
    socketIp &&
    net.isIP(socketIp) !== 0 &&
    isPrivateOrReservedIp(socketIp) &&
    xffRaw
  ) {
    const list = (Array.isArray(xffRaw) ? xffRaw.join(',') : String(xffRaw))
      .split(',')
      .map((item) => normalizeIp(item))
      .filter((item) => net.isIP(item) !== 0);

    if (list.length > 0) {
      const idx = Math.max(0, list.length - trustedProxyHops);
      return list[idx];
    }
  }

  return net.isIP(socketIp) !== 0 ? socketIp : 'unknown';
}

function classifyVerdict(
  verdict: IpIntelligenceVerdict,
  cfg: StoredVpnProtectionConfig
): { blocked: boolean; reason: VpnReasonCode; detail: string } {
  if (verdict.isTor && cfg.blockTor) {
    return {
      blocked: true,
      reason: 'TOR',
      detail: verdict.detail || 'Tor exit node detected',
    };
  }
  if (verdict.isVpn && cfg.blockVpn) {
    return {
      blocked: true,
      reason: 'VPN',
      detail: verdict.detail || 'Commercial VPN connection detected',
    };
  }
  if (verdict.isProxy && cfg.blockProxy) {
    return {
      blocked: true,
      reason: 'PROXY',
      detail: verdict.detail || 'HTTP/SOCKS proxy detected',
    };
  }
  if (verdict.isDatacenter && cfg.blockDatacenter) {
    return {
      blocked: true,
      reason: 'DATACENTER',
      detail: verdict.detail || 'Datacenter or hosting-provider IP detected',
    };
  }
  if (verdict.isAnonymizer && cfg.blockAnonymizer) {
    return {
      blocked: true,
      reason: 'ANONYMIZER',
      detail: verdict.detail || 'Anonymized network service detected',
    };
  }
  return {
    blocked: false,
    reason: 'ALLOWED',
    detail: 'Clean residential/mobile IP address',
  };
}

export async function queryIpIntelligenceProvider(params: {
  ip: string;
  provider: VpnDetectionProvider;
  apiKey: string;
  timeoutMs: number;
  fetchFn?: typeof fetch;
}): Promise<IpIntelligenceVerdict> {
  const { ip, provider, apiKey, timeoutMs, fetchFn = fetch } = params;
  const encIp = encodeURIComponent(ip);
  const encKey = encodeURIComponent(apiKey);

  let url = '';
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'KRYPTON-FF-Security/1.0',
  };

  if (provider === 'proxycheck') {
    url = `https://proxycheck.io/v2/${encIp}?key=${encKey}&vpn=1&asn=1&risk=1`;
  } else if (provider === 'vpnapi') {
    url = `https://vpnapi.io/api/${encIp}?key=${encKey}`;
  } else if (provider === 'iphub') {
    url = `https://v2.api.iphub.info/ip/${encIp}`;
    headers['X-Key'] = apiKey;
  } else if (provider === 'ipinfo') {
    url = `https://ipinfo.io/${encIp}/json?token=${encKey}`;
  } else {
    url = `https://api.ipapi.is/?q=${encIp}&key=${encKey}`;
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchFn(url, { method: 'GET', headers, signal: ctrl.signal });
    if (!res.ok) {
      throw new Error(`IP intelligence HTTP ${res.status}`);
    }
    const data = (await res.json()) as Record<string, unknown>;

    if (provider === 'proxycheck') {
      const node = (data[ip] || {}) as Record<string, unknown>;
      const typeStr = String(node.type || '').toLowerCase();
      const isProxyFlag = String(node.proxy || '').toLowerCase() === 'yes';
      return {
        isVpn: typeStr.includes('vpn'),
        isProxy: isProxyFlag && !typeStr.includes('vpn') && !typeStr.includes('tor'),
        isTor: typeStr.includes('tor'),
        isDatacenter: typeStr.includes('hosting') || typeStr.includes('datacenter') || typeStr.includes('server'),
        isAnonymizer: isProxyFlag && (typeStr.includes('compromised') || typeStr.includes('anonymizer')),
        provider,
        country: node.isocode ? String(node.isocode) : node.country ? String(node.country) : null,
        asn: node.asn ? String(node.asn) : null,
        org: node.provider ? String(node.provider) : node.organisation ? String(node.organisation) : null,
        detail: isProxyFlag ? `ProxyCheck classified IP as ${node.type || 'proxy'}` : undefined,
      };
    }

    if (provider === 'vpnapi') {
      const sec = (data.security || {}) as Record<string, unknown>;
      const loc = (data.location || {}) as Record<string, unknown>;
      const netInfo = (data.network || {}) as Record<string, unknown>;
      return {
        isVpn: Boolean(sec.vpn),
        isProxy: Boolean(sec.proxy),
        isTor: Boolean(sec.tor),
        isDatacenter: /hosting|cloud|datacenter|digitalocean|amazon|google|azure|ovh|hetzner|linode|vultr/i.test(
          String(netInfo.autonomous_system_organization || '')
        ),
        isAnonymizer: Boolean(sec.relay),
        provider,
        country: loc.country_code ? String(loc.country_code) : null,
        asn: netInfo.autonomous_system_number ? String(netInfo.autonomous_system_number) : null,
        org: netInfo.autonomous_system_organization ? String(netInfo.autonomous_system_organization) : null,
      };
    }

    if (provider === 'iphub') {
      const block = Number(data.block || 0);
      return {
        isVpn: block === 1,
        isProxy: block === 2,
        isTor: false,
        isDatacenter: block === 1,
        isAnonymizer: block === 1 || block === 2,
        provider,
        country: data.countryCode ? String(data.countryCode) : null,
        asn: data.asn ? `AS${data.asn}` : null,
        org: data.isp ? String(data.isp) : null,
        detail: block > 0 ? `IPHub block level ${block}` : undefined,
      };
    }

    if (provider === 'ipinfo') {
      const privacy = (data.privacy || {}) as Record<string, unknown>;
      const orgStr = String(data.org || '');
      const isHosting =
        Boolean(privacy.hosting) ||
        /hosting|cloud|datacenter|amazon|aws|google cloud|digitalocean|ovh|hetzner|linode|vultr|microsoft/i.test(
          orgStr
        );
      return {
        isVpn: Boolean(privacy.vpn),
        isProxy: Boolean(privacy.proxy),
        isTor: Boolean(privacy.tor),
        isDatacenter: isHosting,
        isAnonymizer: Boolean(privacy.relay),
        provider,
        country: data.country ? String(data.country) : null,
        asn: orgStr.split(' ')[0] || null,
        org: orgStr || null,
      };
    }

    // ipapi_is
    const asnObj = (data.asn || {}) as Record<string, unknown>;
    const locObj = (data.location || {}) as Record<string, unknown>;
    return {
      isVpn: Boolean(data.is_vpn),
      isProxy: Boolean(data.is_proxy),
      isTor: Boolean(data.is_tor),
      isDatacenter: Boolean(data.is_datacenter),
      isAnonymizer: Boolean(data.is_abuser),
      provider,
      country: locObj.country_code ? String(locObj.country_code) : null,
      asn: asnObj.asn ? `AS${asnObj.asn}` : null,
      org: asnObj.org ? String(asnObj.org) : null,
    };
  } finally {
    clearTimeout(timer);
  }
}

function appendLog(
  state: StoredVpnProtectionState,
  entry: Omit<VpnDetectionLogEntry, 'id' | 'ipMasked' | 'createdAt'>,
  persist: boolean
): void {
  const full: VpnDetectionLogEntry = {
    id: `vpn_${crypto.randomBytes(6).toString('hex')}`,
    ipMasked: maskIpAddress(entry.ip),
    createdAt: new Date().toISOString(),
    ...entry,
  };
  state.recentLogs.unshift(full);
  if (state.recentLogs.length > MAX_LOG_ENTRIES) {
    state.recentLogs.length = MAX_LOG_ENTRIES;
  }
  if (persist) {
    void saveVpnProtectionState(state).catch(() => {});
  }
}

function bumpStat(
  state: StoredVpnProtectionState,
  reason: VpnReasonCode,
  cached: boolean
): void {
  state.stats.totalChecks += 1;
  if (cached) state.stats.cacheHits += 1;
  switch (reason) {
    case 'VPN':
      state.stats.totalBlocked += 1;
      state.stats.vpnBlocked += 1;
      break;
    case 'PROXY':
      state.stats.totalBlocked += 1;
      state.stats.proxyBlocked += 1;
      break;
    case 'TOR':
      state.stats.totalBlocked += 1;
      state.stats.torBlocked += 1;
      break;
    case 'DATACENTER':
      state.stats.totalBlocked += 1;
      state.stats.datacenterBlocked += 1;
      break;
    case 'ANONYMIZER':
      state.stats.totalBlocked += 1;
      state.stats.anonymizerBlocked += 1;
      break;
    case 'MANUAL_BLOCK':
      state.stats.totalBlocked += 1;
      state.stats.manualBlocked += 1;
      break;
    case 'WHITELISTED':
      state.stats.whitelistedCount += 1;
      state.stats.allowedCount += 1;
      break;
    case 'ERROR_FAIL_OPEN':
      state.stats.apiErrors += 1;
      state.stats.allowedCount += 1;
      break;
    case 'PRIVATE_IP':
    case 'ALLOWED':
    default:
      state.stats.allowedCount += 1;
      break;
  }
}

export async function evaluateIpAccess(params: {
  ip: string;
  path?: string;
  method?: string;
  stateOverride?: StoredVpnProtectionState;
  bypassCache?: boolean;
  dryRun?: boolean;
  fetchFn?: typeof fetch;
}): Promise<VpnCheckResult> {
  const cleanIp = normalizeIp(params.ip);
  const nowIso = new Date().toISOString();
  const state = params.stateOverride || (await getVpnProtectionState());
  const cfg = state.config;

  // 1. Whitelist always takes top priority
  if (cleanIp && net.isIP(cleanIp) !== 0 && cfg.whitelistedIps.includes(cleanIp)) {
    if (!params.dryRun) bumpStat(state, 'WHITELISTED', false);
    return {
      ip: cleanIp,
      blocked: false,
      reason: 'WHITELISTED',
      detail: 'IP is in trusted whitelist',
      provider: 'whitelist',
      cached: false,
      checkedAt: nowIso,
    };
  }

  // 2. Manual blocklist enforces HTTP 403 immediately regardless of external API status
  const manual = cfg.manualBlockedIps.find((e) => e.ip === cleanIp);
  if (manual) {
    if (!params.dryRun) {
      bumpStat(state, 'MANUAL_BLOCK', false);
      appendLog(
        state,
        {
          ip: cleanIp,
          blocked: true,
          reason: 'MANUAL_BLOCK',
          detail: manual.reason,
          provider: 'manual',
          path: params.path,
          method: params.method,
        },
        !params.stateOverride
      );
    }
    return {
      ip: cleanIp,
      blocked: true,
      reason: 'MANUAL_BLOCK',
      detail: manual.reason,
      provider: 'manual',
      cached: false,
      checkedAt: nowIso,
    };
  }

  // 3. Master toggle off -> allow all non-manually-blocked IPs
  if (!cfg.enabled && !params.dryRun) {
    return {
      ip: cleanIp,
      blocked: false,
      reason: 'ALLOWED',
      detail: 'VPN protection disabled',
      provider: 'disabled',
      cached: false,
      checkedAt: nowIso,
    };
  }

  // 4. Never block loopback / private / invalid container IPs
  if (!cleanIp || net.isIP(cleanIp) === 0 || isPrivateOrReservedIp(cleanIp)) {
    return {
      ip: cleanIp,
      blocked: false,
      reason: 'PRIVATE_IP',
      detail: 'Local/private/reserved network IP',
      provider: 'local',
      cached: false,
      checkedAt: nowIso,
    };
  }

  // 5. Cache check
  const nowMs = Date.now();
  const cached = !params.bypassCache ? ipCache.get(cleanIp) : undefined;
  if (cached && cached.expiresAt > nowMs) {
    const cls = classifyVerdict(cached.verdict, cfg);
    if (!params.dryRun) {
      bumpStat(state, cls.reason, true);
      if (cls.blocked) {
        appendLog(
          state,
          {
            ip: cleanIp,
            blocked: true,
            reason: cls.reason,
            detail: cls.detail,
            provider: cached.verdict.provider,
            country: cached.verdict.country,
            asn: cached.verdict.asn,
            org: cached.verdict.org,
            path: params.path,
            method: params.method,
            cached: true,
          },
          !params.stateOverride
        );
      }
    }
    return {
      ip: cleanIp,
      blocked: cls.blocked,
      reason: cls.reason,
      detail: cls.detail,
      provider: cached.verdict.provider,
      country: cached.verdict.country,
      asn: cached.verdict.asn,
      org: cached.verdict.org,
      cached: true,
      checkedAt: nowIso,
    };
  }

  // 6. Query configured IP intelligence provider (fail-open if unconfigured or unreachable)
  const { key } = resolveEffectiveApiKey(cfg);
  if (!key) {
    return {
      ip: cleanIp,
      blocked: false,
      reason: 'ERROR_FAIL_OPEN',
      detail: 'No IP intelligence API key configured (fail-open to protect legitimate users)',
      provider: cfg.provider,
      cached: false,
      failOpen: true,
      checkedAt: nowIso,
    };
  }

  try {
    const verdict = await queryIpIntelligenceProvider({
      ip: cleanIp,
      provider: cfg.provider,
      apiKey: key,
      timeoutMs: cfg.timeoutMs,
      fetchFn: params.fetchFn,
    });

    // Save in bounded cache
    if (ipCache.size >= MAX_CACHE_ENTRIES) {
      for (const [k, v] of ipCache.entries()) {
        if (v.expiresAt <= nowMs) ipCache.delete(k);
      }
      if (ipCache.size >= MAX_CACHE_ENTRIES) {
        ipCache.clear();
      }
    }
    ipCache.set(cleanIp, {
      verdict,
      expiresAt: nowMs + cfg.cacheTtlSeconds * 1000,
    });

    const cls = classifyVerdict(verdict, cfg);
    if (!params.dryRun) {
      bumpStat(state, cls.reason, false);
      if (cls.blocked) {
        appendLog(
          state,
          {
            ip: cleanIp,
            blocked: true,
            reason: cls.reason,
            detail: cls.detail,
            provider: verdict.provider,
            country: verdict.country,
            asn: verdict.asn,
            org: verdict.org,
            path: params.path,
            method: params.method,
            cached: false,
          },
          !params.stateOverride
        );
      }
    }

    return {
      ip: cleanIp,
      blocked: cls.blocked,
      reason: cls.reason,
      detail: cls.detail,
      provider: verdict.provider,
      country: verdict.country,
      asn: verdict.asn,
      org: verdict.org,
      cached: false,
      checkedAt: nowIso,
    };
  } catch (err) {
    if (!params.dryRun) {
      bumpStat(state, 'ERROR_FAIL_OPEN', false);
    }
    const msg =
      err instanceof Error && (err.name === 'AbortError' || /abort|timeout/i.test(err.message))
        ? `IP intelligence request timed out after ${cfg.timeoutMs}ms`
        : err instanceof Error
        ? err.message.slice(0, 140)
        : 'Temporary IP intelligence error';
    return {
      ip: cleanIp,
      blocked: false,
      reason: 'ERROR_FAIL_OPEN',
      detail: `${msg} (fail-open)`,
      provider: cfg.provider,
      cached: false,
      failOpen: true,
      checkedAt: nowIso,
    };
  }
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderVpnBlockedHtml(result: VpnCheckResult): string {
  const safeReason = escapeHtml(result.reason);
  const safeDetail = escapeHtml(result.detail || 'Prohibited network connection detected');
  const safeIp = escapeHtml(maskIpAddress(result.ip));

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>ACCESS DENIED — KRYPTON FF</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100dvh;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background:
        radial-gradient(ellipse at 20% 18%, rgba(147,51,234,0.34), transparent 52%),
        radial-gradient(ellipse at 82% 22%, rgba(0,229,255,0.28), transparent 50%),
        radial-gradient(ellipse at 70% 85%, rgba(255,61,154,0.24), transparent 48%),
        radial-gradient(ellipse at 25% 88%, rgba(0,255,135,0.16), transparent 52%),
        #080B16;
      color: #F8FAFC;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .card {
      width: 100%;
      max-width: 560px;
      border-radius: 24px;
      padding: 40px 32px;
      text-align: center;
      background: linear-gradient(155deg, rgba(19,26,53,0.92), rgba(8,11,22,0.96));
      border: 1px solid rgba(255,61,154,0.45);
      box-shadow:
        0 24px 64px -18px rgba(0,0,0,0.85),
        0 0 42px -14px rgba(147,51,234,0.55),
        0 0 32px -16px rgba(0,229,255,0.45);
    }
    .shield {
      width: 82px;
      height: 82px;
      margin: 0 auto 20px;
      border-radius: 22px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: linear-gradient(135deg, rgba(255,61,154,0.22), rgba(147,51,234,0.28));
      border: 1.5px solid rgba(255,61,154,0.65);
      box-shadow: 0 0 28px rgba(255,61,154,0.42);
    }
    .brand {
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.24em;
      color: #00E5FF;
      text-transform: uppercase;
      margin-bottom: 10px;
    }
    h1 {
      font-size: clamp(2rem, 6vw, 2.85rem);
      font-weight: 900;
      letter-spacing: -0.02em;
      background: linear-gradient(95deg, #FF3D9A 0%, #9333EA 48%, #00E5FF 100%);
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
      margin-bottom: 10px;
    }
    h2 {
      font-size: 1.15rem;
      font-weight: 800;
      letter-spacing: 0.08em;
      color: #F8FAFC;
      margin-bottom: 14px;
    }
    p {
      font-size: 0.96rem;
      line-height: 1.65;
      color: #CBD5E1;
      margin-bottom: 24px;
    }
    .meta {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      justify-content: center;
      margin-bottom: 26px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
    }
    .chip {
      padding: 6px 12px;
      border-radius: 10px;
      background: rgba(8,11,22,0.85);
      border: 1px solid rgba(0,229,255,0.35);
      color: #00E5FF;
    }
    .chip-pink {
      border-color: rgba(255,61,154,0.45);
      color: #FF3D9A;
    }
    .detail {
      font-size: 12px;
      color: #94A3B8;
      margin-bottom: 24px;
    }
    button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      min-height: 50px;
      padding: 0 32px;
      border: 0;
      border-radius: 14px;
      font-size: 14px;
      font-weight: 800;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      color: #080B16;
      background: linear-gradient(95deg, #00FF87 0%, #00E5FF 42%, #2563EB 100%);
      box-shadow: 0 12px 28px -8px rgba(0,229,255,0.58);
      cursor: pointer;
      transition: transform 0.15s ease, filter 0.15s ease;
    }
    button:hover { filter: brightness(1.08); transform: translateY(-1px); }
    button:active { transform: scale(0.98); }
  </style>
</head>
<body>
  <main class="card" role="alert">
    <div class="shield" aria-hidden="true">
      <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="#FF3D9A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
        <line x1="9" y1="9" x2="15" y2="15"/>
        <line x1="15" y1="9" x2="9" y2="15"/>
      </svg>
    </div>
    <div class="brand">KRYPTON FF SECURITY SHIELD</div>
    <h1>ACCESS DENIED</h1>
    <h2>يرجى إيقاف VPN للمتابعة</h2>
    <p>يرجى إيقاف VPN للمتابعة. Please disable your VPN or Proxy connection to access KRYPTON FF.</p>
    <div class="meta">
      <span class="chip chip-pink">REASON: ${safeReason}</span>
      <span class="chip">IP: ${safeIp}</span>
      <span class="chip">HTTP 403</span>
    </div>
    <div class="detail">${safeDetail}</div>
    <button type="button" onclick="window.location.reload()">
      إعادة المحاولة / Retry &amp; Recheck IP
    </button>
  </main>
</body>
</html>`;
}

export async function updateVpnProtectionConfig(patch: {
  enabled?: boolean;
  blockVpn?: boolean;
  blockProxy?: boolean;
  blockTor?: boolean;
  blockDatacenter?: boolean;
  blockAnonymizer?: boolean;
  provider?: VpnDetectionProvider;
  apiKey?: string;
  clearApiKey?: boolean;
  timeoutMs?: number;
  cacheTtlSeconds?: number;
}): Promise<VpnProtectionPublicConfig> {
  const state = await getVpnProtectionState({ bypassCache: true });
  const c = state.config;

  if (typeof patch.enabled === 'boolean') c.enabled = patch.enabled;
  if (typeof patch.blockVpn === 'boolean') c.blockVpn = patch.blockVpn;
  if (typeof patch.blockProxy === 'boolean') c.blockProxy = patch.blockProxy;
  if (typeof patch.blockTor === 'boolean') c.blockTor = patch.blockTor;
  if (typeof patch.blockDatacenter === 'boolean') c.blockDatacenter = patch.blockDatacenter;
  if (typeof patch.blockAnonymizer === 'boolean') c.blockAnonymizer = patch.blockAnonymizer;
  if (patch.provider && (ALLOWED_VPN_PROVIDERS as readonly string[]).includes(patch.provider)) {
    c.provider = patch.provider;
    clearVpnIpCache();
  }
  if (typeof patch.timeoutMs === 'number' && Number.isFinite(patch.timeoutMs)) {
    c.timeoutMs = Math.min(Math.max(Math.floor(patch.timeoutMs), 1500), 6000);
  }
  if (typeof patch.cacheTtlSeconds === 'number' && Number.isFinite(patch.cacheTtlSeconds)) {
    c.cacheTtlSeconds = Math.min(Math.max(Math.floor(patch.cacheTtlSeconds), 60), 86400);
  }
  if (patch.clearApiKey) {
    c.encryptedApiKey = null;
    c.apiKeyLast4 = null;
    clearVpnIpCache();
  } else if (typeof patch.apiKey === 'string' && patch.apiKey.trim()) {
    const clean = patch.apiKey.trim();
    c.encryptedApiKey = encryptSecret(clean);
    c.apiKeyLast4 = extractApiKeyLast4(clean);
    clearVpnIpCache();
  }

  const saved = await saveVpnProtectionState(state);
  return toPublicVpnConfig(saved.config);
}
