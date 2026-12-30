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
import { resolveClientIpInfo } from './clientTelemetry.ts';
import { getDb, saveDb } from './store.ts';
import {
  getAppSettingFromSupabase,
  isSupabaseConfigured,
  persistAppSettingToSupabase,
  updateAppSettingAtomicallyInSupabaseUnlocked,
  withAppSettingLock,
} from './supabase.ts';
import { getAccountVpnSummaryCounts } from './vpn-account-bans.ts';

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
  maxVpnStrikes: number;
  strikeCooldownMinutes: number;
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
  uncertain?: boolean;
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

interface StaleBlockedEntry {
  verdict: IpIntelligenceVerdict;
  recordedAt: number;
}

const ipCache = new Map<string, CacheEntry>();
const staleBlockedVerdicts = new Map<string, StaleBlockedEntry>();
const STALE_BLOCK_RETENTION_MS = 2 * 60 * 60 * 1000;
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

function getFallbackEnvApiKey(): string | null {
  const v = process.env.VPN_DETECTION_FALLBACK_API_KEY?.trim() || '';
  return v || null;
}

function getFallbackEnvProvider(): VpnDetectionProvider | null {
  const raw = String(process.env.VPN_DETECTION_FALLBACK_PROVIDER || '').trim().toLowerCase();
  if ((ALLOWED_VPN_PROVIDERS as readonly string[]).includes(raw)) {
    return raw as VpnDetectionProvider;
  }
  return null;
}

function resolveDefaultEnabled(): boolean {
  const explicit = String(process.env.VPN_PROTECTION_ENABLED || '').trim().toLowerCase();
  if (explicit === 'false' || explicit === '0' || explicit === 'off') return false;
  if (explicit === 'true' || explicit === '1' || explicit === 'on') return true;
  return Boolean(getEnvApiKey());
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
    enabled: resolveDefaultEnabled(),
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
    maxVpnStrikes: 3,
    strikeCooldownMinutes: 15,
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
      maxVpnStrikes: Math.min(Math.max(Math.floor(Number(c.maxVpnStrikes) || 3), 2), 10),
      strikeCooldownMinutes: Math.min(Math.max(Math.floor(Number(c.strikeCooldownMinutes) || 15), 1), 120),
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
    raw = await getAppSettingFromSupabase<unknown>(SUPABASE_SETTINGS_KEY, null, {
      bypassCache: options?.bypassCache,
    }).catch(() => null);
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
  return withAppSettingLock(SUPABASE_SETTINGS_KEY, async () => {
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
  });
}

export async function updateVpnProtectionStateAtomically(
  mutator: (current: StoredVpnProtectionState) => StoredVpnProtectionState
): Promise<StoredVpnProtectionState> {
  return withAppSettingLock(SUPABASE_SETTINGS_KEY, async () => {
    if (isSupabaseConfigured()) {
      const fallback = normalizeState(null);
      const res = await updateAppSettingAtomicallyInSupabaseUnlocked<StoredVpnProtectionState>(
        SUPABASE_SETTINGS_KEY,
        fallback,
        (raw) => {
          const current = normalizeState(raw);
          const next = normalizeState(mutator(current));
          next.config.updatedAt = new Date().toISOString();
          return next;
        }
      );
      if (!res.ok) {
        throw new Error(res.error || 'تعذّر حفظ إعدادات حماية VPN في قاعدة البيانات.');
      }
      const normalized = normalizeState(res.value);
      stateCache = { state: normalized, loadedAt: Date.now() };
      const db = getDb() as unknown as { vpnProtection?: StoredVpnProtectionState };
      db.vpnProtection = normalized;
      return normalized;
    }

    const current = await getVpnProtectionState({ bypassCache: true });
    const next = normalizeState(mutator(current));
    next.config.updatedAt = new Date().toISOString();
    stateCache = { state: next, loadedAt: Date.now() };
    const db = getDb() as unknown as { vpnProtection?: StoredVpnProtectionState };
    db.vpnProtection = next;
    saveDb();
    return next;
  });
}

export function clearVpnIpCache(): number {
  const count = ipCache.size + staleBlockedVerdicts.size;
  ipCache.clear();
  staleBlockedVerdicts.clear();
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
    maxVpnStrikes: cfg.maxVpnStrikes,
    strikeCooldownMinutes: cfg.strikeCooldownMinutes,
    whitelistedIps: [...cfg.whitelistedIps],
    manualBlockedIps: [...cfg.manualBlockedIps],
    updatedAt: cfg.updatedAt,
  };
}

export async function getVpnProtectionOverview(
  options?: { bypassCache?: boolean }
): Promise<VpnProtectionOverview> {
  const [state, counts] = await Promise.all([
    getVpnProtectionState(options),
    getAccountVpnSummaryCounts(),
  ]);
  return {
    config: toPublicVpnConfig(state.config),
    stats: { ...state.stats },
    recentLogs: state.recentLogs.slice(0, 100),
    cacheSize: ipCache.size,
    envApiKeyConfigured: Boolean(getEnvApiKey()),
    trustedProxyHops: resolveTrustedProxyHops(),
    bannedUsersCount: counts.bannedUsersCount,
    flaggedUsersCount: counts.flaggedUsersCount,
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
  return resolveClientIpInfo(req, trustedProxyHops).ipNormalized;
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
      const pcStatus = String(data.status || '').toLowerCase();
      if (pcStatus === 'error' || pcStatus === 'denied') {
        throw new Error(String(data.message || `ProxyCheck returned ${pcStatus}`));
      }
      const node = data[ip] as Record<string, unknown> | undefined;
      if (!node || typeof node !== 'object') {
        throw new Error('ProxyCheck response missing IP intelligence record');
      }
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
      if (!data.security || typeof data.security !== 'object') {
        throw new Error(String(data.message || 'VPNAPI response missing security intelligence'));
      }
      const sec = data.security as Record<string, unknown>;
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
      if (data.error) {
        throw new Error(String(data.error));
      }
      const block = Number(data.block);
      if (!Number.isFinite(block)) {
        throw new Error('IPHub response missing block classification');
      }
      // block === 1: confirmed non-residential (VPN/Proxy/Hosting); block === 2: uncertain ISP/proxy warning (do not falsely block)
      return {
        isVpn: block === 1,
        isProxy: false,
        isTor: false,
        isDatacenter: block === 1,
        isAnonymizer: block === 1,
        uncertain: block === 2,
        provider,
        country: data.countryCode ? String(data.countryCode) : null,
        asn: data.asn ? `AS${data.asn}` : null,
        org: data.isp ? String(data.isp) : null,
        detail:
          block === 1
            ? 'IPHub confirmed non-residential VPN/hosting network'
            : block === 2
            ? 'IPHub returned uncertain ISP/proxy warning (not blocking unconfirmed IP)'
            : undefined,
      };
    }

    if (provider === 'ipinfo') {
      if (data.error) {
        throw new Error(
          typeof data.error === 'object' && data.error && 'message' in data.error
            ? String((data.error as { message?: unknown }).message)
            : String(data.error)
        );
      }
      const privacy = data.privacy as Record<string, unknown> | undefined;
      if (!privacy || typeof privacy !== 'object') {
        throw new Error('IPInfo response missing privacy intelligence fields');
      }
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
    if (data.error) {
      throw new Error(String(data.error));
    }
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
    if (isSupabaseConfigured()) {
      void updateVpnProtectionStateAtomically((latest) => {
        const logs = [full, ...latest.recentLogs.filter((l) => l.id !== full.id)].slice(
          0,
          MAX_LOG_ENTRIES
        );
        return {
          ...latest,
          stats: { ...state.stats },
          recentLogs: logs,
        };
      }).catch(() => {});
    } else {
      void saveVpnProtectionState(state).catch(() => {});
    }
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
      verified: true,
      trustLevel: 'verified',
      recheckAfterMs: 300_000,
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
      verified: true,
      trustLevel: 'blocked',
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
      verified: false,
      trustLevel: 'unconfirmed',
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
      verified: true,
      trustLevel: 'verified',
      recheckAfterMs: 300_000,
      checkedAt: nowIso,
    };
  }

  // 5. Cache check
  const nowMs = Date.now();
  const cached = !params.bypassCache ? ipCache.get(cleanIp) : undefined;
  if (cached && cached.expiresAt > nowMs) {
    const cls = classifyVerdict(cached.verdict, cfg);
    const isUncertain = Boolean(cached.verdict.uncertain);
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
      detail: isUncertain ? cached.verdict.detail || cls.detail : cls.detail,
      provider: cached.verdict.provider,
      country: cached.verdict.country,
      asn: cached.verdict.asn,
      org: cached.verdict.org,
      cached: true,
      verified: !isUncertain,
      uncertain: isUncertain,
      trustLevel: cls.blocked ? 'blocked' : isUncertain ? 'unconfirmed' : 'verified',
      recheckAfterMs: isUncertain ? 60_000 : 300_000,
      checkedAt: nowIso,
    };
  }

  // 6. Query configured IP intelligence provider (with optional secondary fallback; never block unconfirmed IPs)
  const { key } = resolveEffectiveApiKey(cfg);
  const fallbackProvider = getFallbackEnvProvider();
  const fallbackApiKey = getFallbackEnvApiKey();

  const tryProviders: Array<{ provider: VpnDetectionProvider; apiKey: string }> = [];
  if (key) {
    tryProviders.push({ provider: cfg.provider, apiKey: key });
  }
  if (fallbackProvider && fallbackApiKey && fallbackProvider !== cfg.provider) {
    tryProviders.push({ provider: fallbackProvider, apiKey: fallbackApiKey });
  }

  if (tryProviders.length === 0) {
    const stale = staleBlockedVerdicts.get(cleanIp);
    if (stale && nowMs - stale.recordedAt < STALE_BLOCK_RETENTION_MS) {
      const staleCls = classifyVerdict(stale.verdict, cfg);
      if (staleCls.blocked) {
        return {
          ip: cleanIp,
          blocked: true,
          reason: staleCls.reason,
          detail: `${staleCls.detail} (retained confirmed verdict)`,
          provider: stale.verdict.provider,
          country: stale.verdict.country,
          asn: stale.verdict.asn,
          org: stale.verdict.org,
          cached: true,
          verified: true,
          trustLevel: 'blocked',
          checkedAt: nowIso,
        };
      }
    }
    return {
      ip: cleanIp,
      blocked: false,
      reason: 'ERROR_FAIL_OPEN',
      detail: 'No IP intelligence API key configured (unconfirmed — re-verification pending)',
      provider: cfg.provider,
      cached: false,
      failOpen: true,
      verified: false,
      uncertain: true,
      trustLevel: 'unconfirmed',
      recheckAfterMs: 15_000,
      checkedAt: nowIso,
    };
  }

  let lastErr: unknown = null;
  for (const target of tryProviders) {
    try {
      const verdict = await queryIpIntelligenceProvider({
        ip: cleanIp,
        provider: target.provider,
        apiKey: target.apiKey,
        timeoutMs: cfg.timeoutMs,
        fetchFn: params.fetchFn,
      });

      const cls = classifyVerdict(verdict, cfg);
      const isUncertain = Boolean(verdict.uncertain) && !cls.blocked;

      // Save in bounded cache (uncertain results use a short 60s TTL instead of full verified TTL)
      if (ipCache.size >= MAX_CACHE_ENTRIES) {
        for (const [k, v] of ipCache.entries()) {
          if (v.expiresAt <= nowMs) ipCache.delete(k);
        }
        if (ipCache.size >= MAX_CACHE_ENTRIES) {
          ipCache.clear();
        }
      }
      const cacheDurationMs = isUncertain ? Math.min(cfg.cacheTtlSeconds, 60) * 1000 : cfg.cacheTtlSeconds * 1000;
      ipCache.set(cleanIp, {
        verdict,
        expiresAt: nowMs + cacheDurationMs,
      });

      if (cls.blocked) {
        if (staleBlockedVerdicts.size >= MAX_CACHE_ENTRIES) {
          staleBlockedVerdicts.clear();
        }
        staleBlockedVerdicts.set(cleanIp, { verdict, recordedAt: nowMs });
      } else {
        staleBlockedVerdicts.delete(cleanIp);
      }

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
        detail: isUncertain ? verdict.detail || cls.detail : cls.detail,
        provider: verdict.provider,
        country: verdict.country,
        asn: verdict.asn,
        org: verdict.org,
        cached: false,
        verified: !isUncertain,
        uncertain: isUncertain,
        trustLevel: cls.blocked ? 'blocked' : isUncertain ? 'unconfirmed' : 'verified',
        recheckAfterMs: isUncertain ? 60_000 : 300_000,
        checkedAt: nowIso,
      };
    } catch (err) {
      lastErr = err;
    }
  }

  // All providers failed: keep blocking previously-confirmed VPN IPs during outage,
  // and mark unknown IPs as unconfirmed (NEVER cache them as clean)
  const stale = staleBlockedVerdicts.get(cleanIp);
  if (stale && nowMs - stale.recordedAt < STALE_BLOCK_RETENTION_MS) {
    const staleCls = classifyVerdict(stale.verdict, cfg);
    if (staleCls.blocked) {
      if (!params.dryRun) {
        bumpStat(state, staleCls.reason, true);
      }
      return {
        ip: cleanIp,
        blocked: true,
        reason: staleCls.reason,
        detail: `${staleCls.detail} (confirmed prior block retained during upstream outage)`,
        provider: stale.verdict.provider,
        country: stale.verdict.country,
        asn: stale.verdict.asn,
        org: stale.verdict.org,
        cached: true,
        verified: true,
        trustLevel: 'blocked',
        checkedAt: nowIso,
      };
    }
  }

  if (!params.dryRun) {
    bumpStat(state, 'ERROR_FAIL_OPEN', false);
  }
  const msg =
    lastErr instanceof Error && (lastErr.name === 'AbortError' || /abort|timeout/i.test(lastErr.message))
      ? `IP intelligence request timed out after ${cfg.timeoutMs}ms`
      : lastErr instanceof Error
      ? lastErr.message.slice(0, 140)
      : 'Temporary IP intelligence error';
  return {
    ip: cleanIp,
    blocked: false,
    reason: 'ERROR_FAIL_OPEN',
    detail: `${msg} (unconfirmed — will re-verify)`,
    provider: cfg.provider,
    cached: false,
    failOpen: true,
    verified: false,
    uncertain: true,
    trustLevel: 'unconfirmed',
    recheckAfterMs: 15_000,
    checkedAt: nowIso,
  };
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
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>VPN DETECTED — KRYPTON FF</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100dvh;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background:
        radial-gradient(ellipse at 18% 18%, rgba(147,51,234,0.34), transparent 52%),
        radial-gradient(ellipse at 82% 20%, rgba(0,229,255,0.28), transparent 50%),
        radial-gradient(ellipse at 70% 85%, rgba(255,61,154,0.22), transparent 48%),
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
      max-width: 540px;
      border-radius: 24px;
      padding: 36px 26px;
      text-align: center;
      background: linear-gradient(155deg, rgba(14,19,38,0.95), rgba(8,11,22,0.98));
      border: 1px solid rgba(255,61,154,0.45);
      box-shadow:
        0 24px 64px -18px rgba(0,0,0,0.88),
        0 0 42px -14px rgba(147,51,234,0.52),
        0 0 32px -16px rgba(0,229,255,0.42);
    }
    .shield {
      width: 82px;
      height: 82px;
      margin: 0 auto 18px;
      border-radius: 22px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: linear-gradient(135deg, rgba(255,61,154,0.2), rgba(147,51,234,0.28));
      border: 1.5px solid rgba(255,61,154,0.65);
      box-shadow: 0 0 28px rgba(255,61,154,0.4);
    }
    .brand {
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.22em;
      color: #00E5FF;
      text-transform: uppercase;
      margin-bottom: 10px;
    }
    h1 {
      font-size: clamp(1.9rem, 6vw, 2.75rem);
      font-weight: 900;
      letter-spacing: 0.04em;
      background: linear-gradient(95deg, #FF3D9A 0%, #9333EA 48%, #00E5FF 100%);
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
      margin-bottom: 12px;
    }
    .ar-msg {
      font-size: clamp(1.05rem, 3.6vw, 1.25rem);
      font-weight: 800;
      color: #F8FAFC;
      line-height: 1.7;
      margin-bottom: 10px;
    }
    .en-msg {
      font-size: 0.9rem;
      line-height: 1.6;
      color: #CBD5E1;
      margin-bottom: 22px;
      direction: ltr;
    }
    .meta {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      justify-content: center;
      margin-bottom: 18px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      direction: ltr;
    }
    .chip {
      padding: 6px 12px;
      border-radius: 10px;
      background: rgba(8,11,22,0.88);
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
      margin-bottom: 22px;
      direction: ltr;
      word-break: break-word;
    }
    .status {
      min-height: 20px;
      font-size: 12px;
      color: #FF7AB8;
      margin-bottom: 14px;
    }
    button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      width: 100%;
      max-width: 300px;
      min-height: 50px;
      padding: 0 28px;
      border: 0;
      border-radius: 14px;
      font-size: 14px;
      font-weight: 800;
      color: #080B16;
      background: linear-gradient(95deg, #00FF87 0%, #00E5FF 48%, #2563EB 100%);
      box-shadow: 0 12px 28px -8px rgba(0,229,255,0.55);
      cursor: pointer;
      transition: transform 0.15s ease, filter 0.15s ease, opacity 0.15s ease;
    }
    button:hover { filter: brightness(1.08); transform: translateY(-1px); }
    button:active { transform: scale(0.98); }
    button:disabled { opacity: 0.7; cursor: wait; }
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
    <h1>VPN DETECTED</h1>
    <p class="ar-msg">يرجى إيقاف تشغيل VPN للتمكن من الدخول إلى KRYPTON FF.</p>
    <p class="en-msg">Please disable your VPN, Proxy, or Tor connection and try again.</p>
    <div class="meta">
      <span class="chip chip-pink">REASON: ${safeReason}</span>
      <span class="chip">IP: ${safeIp}</span>
      <span class="chip">HTTP 403</span>
    </div>
    <div class="detail">${safeDetail}</div>
    <div id="retry-status" class="status" aria-live="polite"></div>
    <button id="retry-btn" type="button" data-action="retry-access-check">
      إعادة المحاولة · Retry
    </button>
  </main>
  <script src="/api/security/client/guard-actions.js" defer></script>
</body>
</html>`;
}

export function renderAccountBannedHtml(): string {
  return `<!doctype html>
<html lang="en" dir="ltr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>YOU ARE BANNED — KRYPTON FF</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      min-height: 100dvh;
      width: 100%;
      background: #000000;
      color: #EF4444;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 24px;
      user-select: none;
    }
    h1 {
      font-size: clamp(2.2rem, 8.5vw, 4.8rem);
      font-weight: 900;
      letter-spacing: 0.08em;
      text-align: center;
      line-height: 1.1;
      color: #EF4444;
      animation: fadeBan 0.45s ease-out both;
    }
    p {
      margin-top: 14px;
      font-size: 0.9rem;
      font-weight: 500;
      letter-spacing: 0.04em;
      color: rgba(239, 68, 68, 0.72);
      text-align: center;
    }
    button {
      position: fixed;
      bottom: 24px;
      background: transparent;
      border: 0;
      color: #525252;
      font-size: 12px;
      cursor: pointer;
      padding: 6px 12px;
    }
    button:hover { color: #A3A3A3; }
    @keyframes fadeBan {
      from { opacity: 0; transform: translateY(8px); }
      to { opacity: 1; transform: translateY(0); }
    }
  </style>
</head>
<body>
  <main role="alert" aria-live="assertive">
    <h1>YOU ARE BANNED</h1>
    <p>This account has been suspended for repeated VPN/Proxy violations.</p>
  </main>
  <button id="signout-banned-btn" type="button" data-action="signout-banned">Sign out</button>
  <script src="/api/security/client/guard-actions.js" defer></script>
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
  maxVpnStrikes?: number;
  strikeCooldownMinutes?: number;
}): Promise<VpnProtectionPublicConfig> {
  const saved = await updateVpnProtectionStateAtomically((currentState) => {
    const nextState: StoredVpnProtectionState = {
      config: { ...currentState.config, whitelistedIps: [...currentState.config.whitelistedIps], manualBlockedIps: [...currentState.config.manualBlockedIps] },
      stats: { ...currentState.stats },
      recentLogs: [...currentState.recentLogs],
    };
    const c = nextState.config;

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
    if (typeof patch.maxVpnStrikes === 'number' && Number.isFinite(patch.maxVpnStrikes)) {
      c.maxVpnStrikes = Math.min(Math.max(Math.floor(patch.maxVpnStrikes), 2), 10);
    }
    if (typeof patch.strikeCooldownMinutes === 'number' && Number.isFinite(patch.strikeCooldownMinutes)) {
      c.strikeCooldownMinutes = Math.min(Math.max(Math.floor(patch.strikeCooldownMinutes), 1), 120);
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

    return nextState;
  });
  return toPublicVpnConfig(saved.config);
}
