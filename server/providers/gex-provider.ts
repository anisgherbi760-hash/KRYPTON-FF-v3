import dns from 'dns/promises';
import net from 'net';
import type {
  BanCheckStatus,
  FreeFireAccountProfile,
  FreeFireEquippedItem,
  FreeFireModeStats,
  ServerRegion,
} from '../../src/types/krypton.ts';
import type { StoredApiProviderConfig } from '../store.ts';

interface CachedProfileEntry {
  profile: FreeFireAccountProfile;
  expiresAt: number;
}

interface CachedStatusEntry {
  capabilities: string[];
  banEnabled: boolean;
  statsEnabled: boolean;
  expiresAt: number;
}

const profileCache = new Map<string, CachedProfileEntry>();
const statusCache = new Map<string, CachedStatusEntry>();

const GEX_REGION_MAP: Record<ServerRegion, 'sg' | 'ind' | 'br'> = {
  ME: 'sg',
  EU: 'sg',
  SG: 'sg',
  ID: 'sg',
  TH: 'sg',
  IND: 'ind',
  BR: 'br',
};

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // Multicast & Reserved
  return false;
}

function isPrivateIpAddress(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const version = net.isIP(ip);
  if (version === 4) {
    return isPrivateOrReservedIpv4(ip);
  }
  if (version === 6) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // Unique local
    if (ip.startsWith('fe8') || ip.startsWith('fe9') || ip.startsWith('fea') || ip.startsWith('feb')) return true; // Link-local
    if (ip.startsWith('ff')) return true; // Multicast
    if (ip.startsWith('::ffff:')) {
      const mappedV4 = ip.slice(7);
      if (net.isIPv4(mappedV4)) {
        return isPrivateOrReservedIpv4(mappedV4);
      }
    }
    return false;
  }
  return true;
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === 'metadata.google.internal' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  if (net.isIP(host)) {
    return isPrivateIpAddress(host);
  }
  return false;
}

export function validateProviderBaseUrl(
  rawUrl: string,
  options: { allowTemplate?: boolean } = {}
): { valid: true; normalizedUrl: string; origin: string } | { valid: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'Provider base URL is required.' };
  }
  const inspectStr = options.allowTemplate
    ? trimmed.replace(/\{uid\}/g, '12345678').replace(/\{region\}/g, 'ME')
    : trimmed;

  let parsed: URL;
  try {
    parsed = new URL(inspectStr);
  } catch {
    return { valid: false, error: 'Invalid provider URL format.' };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      error: 'Only HTTPS provider URLs are allowed for security (SSRF protection).',
    };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Provider URL must not contain embedded credentials.' };
  }

  if (isPrivateOrLocalHostname(parsed.hostname)) {
    return {
      valid: false,
      error: 'Private, loopback, and internal network hosts are blocked (SSRF protection).',
    };
  }

  return {
    valid: true,
    normalizedUrl: trimmed.replace(/\/+$/, ''),
    origin: parsed.origin,
  };
}

async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  const check = validateProviderBaseUrl(rawUrl);
  if (!check.valid) {
    throw new Error(check.error);
  }
  const parsed = new URL(rawUrl);
  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) {
    if (isPrivateIpAddress(host)) {
      throw new Error('Blocked private IP target (SSRF protection).');
    }
    return parsed;
  }
  const resolved = await dns.lookup(host, { all: true });
  if (!resolved || resolved.length === 0) {
    throw new Error('Could not resolve external API hostname.');
  }
  for (const entry of resolved) {
    if (isPrivateIpAddress(entry.address)) {
      throw new Error('Resolved IP address belongs to a private or reserved network (SSRF protection).');
    }
  }
  return parsed;
}

async function fetchWithSsrfGuard(
  targetUrl: string,
  headers: Record<string, string>,
  timeoutMs: number,
  maxBytes = 2 * 1024 * 1024
): Promise<{ response: Response; bodyBuffer: Buffer }> {
  const effectiveTimeout = Math.min(Math.max(timeoutMs || 8000, 1500), 8000);
  let currentUrl = targetUrl;

  for (let hop = 0; hop <= 2; hop += 1) {
    await assertSafeExternalUrl(currentUrl);
    const response = await fetch(currentUrl, {
      method: 'GET',
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(effectiveTimeout),
    });

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const loc = response.headers.get('location');
      if (!loc || hop === 2) {
        throw new Error('Blocked excessive or invalid redirect from external API.');
      }
      currentUrl = new URL(loc, currentUrl).toString();
      continue;
    }

    const clHeader = response.headers.get('content-length');
    if (clHeader && Number(clHeader) > maxBytes) {
      throw new Error('External Free Fire API response exceeded maximum allowed size.');
    }

    const reader = response.body?.getReader();
    if (!reader) {
      const buf = Buffer.from(await response.arrayBuffer());
      if (buf.byteLength > maxBytes) {
        throw new Error('External Free Fire API response exceeded maximum allowed size.');
      }
      return { response, bodyBuffer: buf };
    }

    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => {});
          throw new Error('External Free Fire API response exceeded maximum allowed size.');
        }
        chunks.push(value);
      }
    }
    return { response, bodyBuffer: Buffer.concat(chunks) };
  }

  throw new Error('Blocked redirect loop from external API.');
}

function resolveEffectiveApiKey(config: StoredApiProviderConfig): string | null {
  if (config.apiKey?.trim()) return config.apiKey.trim();
  if (config.useEnvApiKeyFallback === false) return null;
  return process.env.FREE_FIRE_API_KEY?.trim() || null;
}

function buildProviderHeaders(
  config: StoredApiProviderConfig,
  accept = 'application/json'
): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: accept,
    'User-Agent': config.userAgent?.trim() || 'KRYPTON-FF/1.0',
  };
  const apiKey = resolveEffectiveApiKey(config);
  if (apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`;
    headers['x-api-key'] = apiKey;
  }
  return headers;
}

function parseUnixTimestampToIso(value: unknown): string | undefined {
  const num =
    typeof value === 'string' && /^\d{9,12}$/.test(value.trim())
      ? Number(value.trim())
      : typeof value === 'number'
      ? value
      : NaN;
  if (!Number.isFinite(num) || num < 1_300_000_000 || num > 4_000_000_000) {
    return undefined;
  }
  return new Date(num * 1000).toISOString();
}

function parsePositiveId(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return String(Math.trunc(value));
  }
  if (typeof value === 'string' && /^\d{1,15}$/.test(value.trim()) && Number(value.trim()) > 0) {
    return value.trim();
  }
  return null;
}

function sanitizeDirectImageUrl(val: unknown): string | undefined {
  if (typeof val !== 'string' || !val.trim()) return undefined;
  try {
    const parsed = new URL(val.trim());
    if (parsed.protocol === 'https:' && !isPrivateOrLocalHostname(parsed.hostname)) {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function normalizeBanStatus(raw: unknown): BanCheckStatus {
  if (raw === 1 || raw === true) return 'Banned';
  if (raw === 0 || raw === false) return 'Clean';
  if (typeof raw === 'string') {
    const norm = raw.trim().toLowerCase();
    if (['1', 'true', 'banned', 'ban', 'suspended'].includes(norm)) return 'Banned';
    if (['0', 'false', 'clean', 'not_banned', 'ok', 'safe', 'active'].includes(norm)) {
      return 'Clean';
    }
  }
  return 'Unknown';
}

function parseModeStats(
  mode: 'solo' | 'duo' | 'squad',
  rawObj: unknown
): FreeFireModeStats | null {
  if (!rawObj || typeof rawObj !== 'object') return null;
  const obj = rawObj as Record<string, unknown>;
  const matches = Number(obj.gamesPlayed ?? obj.matches ?? obj.played ?? obj.games);
  const wins = Number(obj.wins ?? obj.booyah ?? obj.booyahs);
  const kills = Number(obj.kills ?? obj.eliminations);
  const detailed = (obj.detailedStats as Record<string, unknown>) || obj;
  const top10 = Number(detailed.top10 ?? detailed.topTen ?? obj.top10);
  const headshots = Number(detailed.headshots ?? detailed.headShotCount ?? obj.headshots);
  const damage = Number(detailed.damage ?? detailed.totalDamage ?? obj.damage);

  const hasAny =
    Number.isFinite(matches) || Number.isFinite(wins) || Number.isFinite(kills);
  if (!hasAny) return null;

  const deaths = Number.isFinite(matches) && Number.isFinite(wins) ? Math.max(1, matches - wins) : NaN;
  const kd =
    Number.isFinite(kills) && Number.isFinite(deaths)
      ? Number((kills / deaths).toFixed(2))
      : undefined;
  const winRate =
    Number.isFinite(wins) && Number.isFinite(matches) && matches > 0
      ? Number(((wins / matches) * 100).toFixed(1))
      : undefined;

  return {
    mode,
    matches: Number.isFinite(matches) ? matches : undefined,
    wins: Number.isFinite(wins) ? wins : undefined,
    kills: Number.isFinite(kills) ? kills : undefined,
    top10: Number.isFinite(top10) ? top10 : undefined,
    headshots: Number.isFinite(headshots) ? headshots : undefined,
    damage: Number.isFinite(damage) ? damage : undefined,
    kd,
    winRate,
  };
}

async function fetchJsonSafe(
  url: string,
  headers: Record<string, string>,
  timeoutMs: number
): Promise<
  | { ok: true; status: number; json: Record<string, unknown> }
  | { ok: false; status: number; error: string; code?: string }
> {
  try {
    const { response, bodyBuffer } = await fetchWithSsrfGuard(
      url,
      headers,
      timeoutMs,
      1024 * 1024 // 1 MB JSON response limit
    );

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    const bodyText = bodyBuffer.toString('utf8');

    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(bodyText) as Record<string, unknown>;
    } catch {
      parsed = null;
    }

    if (!parsed) {
      if (contentType.includes('text/html') || bodyText.trim().startsWith('<')) {
        return {
          ok: false,
          status: response.status >= 400 ? response.status : 502,
          error:
            'External Free Fire API returned an HTML page instead of JSON. Check the provider base URL configuration.',
        };
      }
      return {
        ok: false,
        status: response.status >= 400 ? response.status : 502,
        error: `External Free Fire API returned invalid non-JSON payload (HTTP ${response.status}).`,
      };
    }

    if (!response.ok) {
      const errObj = (parsed.error as Record<string, unknown>) || {};
      const errMsg =
        (typeof errObj.message === 'string' && errObj.message) ||
        (typeof parsed.message === 'string' && parsed.message) ||
        (typeof parsed.error === 'string' && parsed.error) ||
        `External Free Fire API returned HTTP ${response.status}.`;
      const errCode = typeof errObj.code === 'string' ? errObj.code : undefined;

      if (response.status === 401) {
        return { ok: false, status: 401, error: `Invalid API Key (HTTP 401 Unauthorized): ${errMsg}`, code: errCode };
      }
      if (response.status === 402) {
        return { ok: false, status: 402, error: `Payment Required (HTTP 402): ${errMsg}`, code: errCode };
      }
      if (response.status === 429 || errCode === 'RATE_LIMITED') {
        return { ok: false, status: 429, error: `Rate Limited (HTTP 429): ${errMsg}`, code: errCode };
      }
      if (response.status === 404 || errCode === 'NOT_FOUND') {
        return { ok: false, status: 404, error: errMsg, code: errCode };
      }
      if (response.status >= 500) {
        return { ok: false, status: response.status, error: `Server Error (HTTP ${response.status}): ${errMsg}`, code: errCode };
      }
      return {
        ok: false,
        status: response.status,
        error: errMsg,
        code: errCode,
      };
    }

    return { ok: true, status: response.status, json: parsed };
  } catch (err) {
    const isTimeout =
      err instanceof Error &&
      (err.name === 'TimeoutError' || err.name === 'AbortError');
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      error: isTimeout
        ? 'External Free Fire API request timed out.'
        : err instanceof Error
        ? `External Free Fire API network error: ${err.message}`
        : 'Failed to reach external Free Fire API provider.',
    };
  }
}

export type ProviderConnectionClassification =
  | 'Connected'
  | 'Invalid API Key (401)'
  | 'Forbidden (403)'
  | 'Rate Limited (429)'
  | 'Timeout'
  | 'Provider Unavailable';

export function classifyProviderHttpFailure(
  httpStatus: number,
  message?: string
): { statusLabel: ProviderConnectionClassification; userMessage: string } {
  if (httpStatus === 401) {
    return {
      statusLabel: 'Invalid API Key (401)',
      userMessage: 'مفتاح API غير صالح أو منتهي (HTTP 401 Unauthorized).',
    };
  }
  if (httpStatus === 403) {
    return {
      statusLabel: 'Forbidden (403)',
      userMessage: 'تم رفض الوصول من المزود الخارجي (HTTP 403 Forbidden).',
    };
  }
  if (httpStatus === 429) {
    return {
      statusLabel: 'Rate Limited (429)',
      userMessage: 'تم تجاوز حد الطلبات المسموح به للمزود (HTTP 429 Rate Limited).',
    };
  }
  if (httpStatus === 504) {
    return {
      statusLabel: 'Timeout',
      userMessage: 'انتهت مهلة الاتصال بمزود Free Fire API (Timeout).',
    };
  }
  return {
    statusLabel: 'Provider Unavailable',
    userMessage: message || 'مزود Free Fire API غير متاح حالياً.',
  };
}

async function getGexCapabilities(
  origin: string,
  config: StoredApiProviderConfig
): Promise<CachedStatusEntry> {
  const cached = statusCache.get(origin);
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }

  const res = await fetchJsonSafe(
    `${origin}/api/freefire/status`,
    buildProviderHeaders(config),
    Math.min(config.timeoutMs, 5000)
  );

  if (!res.ok || res.json.ok === false) {
    return {
      capabilities: ['playerInfo'],
      banEnabled: false,
      statsEnabled: false,
      expiresAt: Date.now() + 15_000,
    };
  }

  const data = (res.json.data as Record<string, unknown>) || {};
  const providers = Array.isArray(data.providers)
    ? (data.providers as Array<Record<string, unknown>>)
    : [];

  const capSet = new Set<string>();
  let banEnabled = false;
  let statsEnabled = false;

  for (const p of providers) {
    if (p.state === 'ready' && Array.isArray(p.capabilities)) {
      for (const c of p.capabilities) {
        if (typeof c === 'string') {
          capSet.add(c);
          if (c === 'banStatus') banEnabled = true;
          if (c === 'stats') statsEnabled = true;
        }
      }
    }
  }

  const entry: CachedStatusEntry = {
    capabilities: Array.from(capSet),
    banEnabled,
    statsEnabled,
    expiresAt: Date.now() + 60_000,
  };
  statusCache.set(origin, entry);
  return entry;
}

export async function testProviderConnection(
  config: StoredApiProviderConfig
): Promise<{
  ok: boolean;
  status: 'ok' | 'degraded' | 'error';
  statusLabel: ProviderConnectionClassification;
  httpStatus: number;
  message: string;
  capabilities: string[];
  latencyMs: number;
}> {
  const started = Date.now();
  if (!config.enabled) {
    return {
      ok: false,
      status: 'error',
      statusLabel: 'Provider Unavailable',
      httpStatus: 503,
      message: 'Provider is currently disabled in Admin configuration.',
      capabilities: [],
      latencyMs: 0,
    };
  }

  const urlCheck = validateProviderBaseUrl(config.baseUrl, {
    allowTemplate: config.providerType === 'custom',
  });
  if (!urlCheck.valid) {
    return {
      ok: false,
      status: 'error',
      statusLabel: 'Provider Unavailable',
      httpStatus: 400,
      message: urlCheck.error,
      capabilities: [],
      latencyMs: Date.now() - started,
    };
  }

  if (config.providerType === 'gex') {
    const statusRes = await fetchJsonSafe(
      `${urlCheck.origin}/api/freefire/status`,
      buildProviderHeaders(config),
      config.timeoutMs
    );
    const latencyMs = Math.max(1, Date.now() - started);
    if (!statusRes.ok || statusRes.json.ok === false) {
      const httpCode = statusRes.ok ? 502 : statusRes.status;
      const rawErr = statusRes.ok
        ? String(
            ((statusRes.json.error as Record<string, unknown>) || {}).message ||
              'GEX status endpoint reported an error.'
          )
        : statusRes.error;
      const classified = classifyProviderHttpFailure(httpCode, rawErr);
      return {
        ok: false,
        status: 'error',
        statusLabel: classified.statusLabel,
        httpStatus: httpCode,
        message: `${classified.statusLabel} — ${classified.userMessage}`,
        capabilities: [],
        latencyMs,
      };
    }

    const data = (statusRes.json.data as Record<string, unknown>) || {};
    const providers = Array.isArray(data.providers)
      ? (data.providers as Array<Record<string, unknown>>)
      : [];

    const readyCaps: string[] = [];
    const disabledNotes: string[] = [];
    for (const p of providers) {
      const pname = String(p.name || p.id || 'Provider');
      if (p.state === 'ready' && Array.isArray(p.capabilities)) {
        for (const c of p.capabilities) {
          if (typeof c === 'string' && !readyCaps.includes(c)) readyCaps.push(c);
        }
      } else if (p.state === 'disabled') {
        disabledNotes.push(`${pname}: disabled (${String(p.code || 'CONFIG_MISSING')})`);
      }
    }

    const hasPlayerInfo = readyCaps.includes('playerInfo');
    return {
      ok: hasPlayerInfo,
      status: hasPlayerInfo ? (disabledNotes.length > 0 ? 'degraded' : 'ok') : 'error',
      statusLabel: hasPlayerInfo ? 'Connected' : 'Provider Unavailable',
      httpStatus: hasPlayerInfo ? statusRes.status : 503,
      message: hasPlayerInfo
        ? `Connected to ${urlCheck.origin}. Active capabilities: ${readyCaps.join(', ')}.${
            disabledNotes.length > 0 ? ` Optional disabled: ${disabledNotes.join('; ')}.` : ''
          }`
        : 'Connected to GEX, but playerInfo provider is not ready.',
      capabilities: readyCaps,
      latencyMs,
    };
  }

  // Custom generic JSON endpoint test using a harmless probe
  const customRes = await lookupFreeFireAccountWithConfig('338277714', 'ME', {
    ...config,
    cacheTtlSeconds: 0,
  });
  const latencyMs = Math.max(1, Date.now() - started);
  if (!customRes.ok) {
    const classified = classifyProviderHttpFailure(customRes.status, customRes.error);
    return {
      ok: false,
      status: 'error',
      statusLabel: classified.statusLabel,
      httpStatus: customRes.status,
      message: `${classified.statusLabel} — ${classified.userMessage}`,
      capabilities: [],
      latencyMs,
    };
  }
  return {
    ok: true,
    status: 'ok',
    statusLabel: 'Connected',
    httpStatus: 200,
    message: `Connected to ${urlCheck.origin} (verified player lookup for probe UID).`,
    capabilities: ['playerInfo'],
    latencyMs,
  };
}

function parseGamesKinboOrCustomProfile(
  raw: Record<string, unknown>,
  uid: string,
  region: ServerRegion,
  providerName: string
): { ok: true; profile: FreeFireAccountProfile } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return {
      ok: false,
      error: 'Custom Free Fire API returned an empty or unrecognized payload.',
    };
  }

  const accountInfo = (raw.AccountInfo || raw.accountInfo || raw.data || raw.player || raw) as Record<string, unknown>;
  const profileInfo = (raw.AccountProfileInfo || raw.accountProfileInfo || raw.profileInfo || accountInfo.profileInfo || {}) as Record<string, unknown>;
  const clanInfo = (raw.ClanInfo || raw.clanInfo || accountInfo.clanInfo || raw.guildInfo || {}) as Record<string, unknown>;
  const socialInfo = (raw.SocialInfo || raw.socialInfo || accountInfo.socialInfo || {}) as Record<string, unknown>;

  const combined = { ...raw, ...accountInfo, ...profileInfo };

  const nickname = String(
    combined.NickName ??
    combined.nickname ??
    combined.Nick_Name ??
    combined.name ??
    combined.UserName ??
    combined.username ??
    ''
  ).trim();

  if (!nickname) {
    return {
      ok: false,
      error: 'Custom Free Fire API returned an empty or unrecognized payload.',
    };
  }

  const levelNum = Number(combined.Level ?? combined.level ?? combined.lvl);
  if (!Number.isFinite(levelNum) || levelNum <= 0) {
    return {
      ok: false,
      error: 'Custom Free Fire API returned an empty or unrecognized payload.',
    };
  }

  const expNum = Number(combined.Exp ?? combined.exp);
  const likesNum = Number(combined.Liked ?? combined.likes ?? combined.likedCount);
  const brRank = String(combined.Rank ?? combined.brRank ?? combined.br_rank ?? combined.rankingGrade ?? '');
  const csRank = String(combined.CsRank ?? combined.csRank ?? combined.cs_rank ?? '');
  const guildName = String(
    clanInfo.ClanName ??
    clanInfo.clanName ??
    clanInfo.name ??
    combined.guildName ??
    combined.clanName ??
    ''
  ).trim();

  const signature = String(
    socialInfo.Signature ??
    socialInfo.signature ??
    combined.signature ??
    ''
  ).trim();

  const avatarId = parsePositiveId(
    profileInfo.AvatarId ??
    profileInfo.avatarId ??
    combined.AvatarId ??
    combined.avatarId ??
    combined.headPic
  );
  const bannerId = parsePositiveId(
    profileInfo.BannerId ??
    profileInfo.bannerId ??
    combined.BannerId ??
    combined.bannerId
  );

  const banStatus = normalizeBanStatus(
    combined.IsBanned ??
    combined.is_banned ??
    combined.banStatus ??
    combined.isBanned ??
    combined.banned
  );

  const equippedItems: FreeFireEquippedItem[] = [];
  if (avatarId) {
    equippedItems.push({ id: avatarId, category: 'Avatar', imageUrl: `/api/freefire/image?itemID=${encodeURIComponent(avatarId)}` });
  }
  if (bannerId) {
    equippedItems.push({ id: bannerId, category: 'Banner', imageUrl: `/api/freefire/image?itemID=${encodeURIComponent(bannerId)}` });
  }

  const profile: FreeFireAccountProfile = {
    uid: String(combined.AccountID ?? combined.accountId ?? combined.account_id ?? uid),
    region,
    nickname,
    level: levelNum,
    exp: Number.isFinite(expNum) ? expNum : undefined,
    likes: Number.isFinite(likesNum) ? likesNum : undefined,
    brRank: brRank || undefined,
    csRank: csRank || undefined,
    guildName: guildName || undefined,
    signature: signature || undefined,
    avatarUrl: avatarId ? `/api/freefire/image?kind=avatar&uid=${encodeURIComponent(uid)}` : undefined,
    bannerUrl: bannerId ? `/api/freefire/image?kind=banner&uid=${encodeURIComponent(uid)}` : undefined,
    equippedItems: equippedItems.length > 0 ? equippedItems : undefined,
    banStatus,
    providerName,
    dataSource: 'live-api',
    checkedAt: new Date().toISOString(),
  };

  return { ok: true, profile };
}

export async function lookupFreeFireAccountWithConfig(
  uid: string,
  region: ServerRegion,
  config: StoredApiProviderConfig
): Promise<
  | { ok: true; profile: FreeFireAccountProfile }
  | { ok: false; status: number; error: string }
> {
  if (!config.enabled) {
    return {
      ok: false,
      status: 503,
      error: 'External Free Fire API provider is disabled by the administrator.',
    };
  }

  if (!/^\d{6,12}$/.test(uid)) {
    return {
      ok: false,
      status: 400,
      error: 'معرف Free Fire UID يجب أن يتكون من 6 إلى 12 رقماً.',
    };
  }

  if (
    Array.isArray(config.supportedRegions) &&
    config.supportedRegions.length > 0 &&
    !config.supportedRegions.includes(region)
  ) {
    return {
      ok: false,
      status: 400,
      error: `Region ${region} is disabled in the active Free Fire API provider settings.`,
    };
  }

  const urlCheck = validateProviderBaseUrl(config.baseUrl, {
    allowTemplate: config.providerType === 'custom',
  });
  if (!urlCheck.valid) {
    return {
      ok: false,
      status: 503,
      error: `Invalid Free Fire API provider configuration: ${urlCheck.error}`,
    };
  }

  const cacheKey = `${config.providerType}:${urlCheck.origin}:${uid}:${region}`;
  if (config.cacheTtlSeconds > 0) {
    const cached = profileCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return {
        ok: true,
        profile: { ...cached.profile, cached: true },
      };
    }
  }

  if (config.providerType === 'gex') {
    const gexRegion = GEX_REGION_MAP[region];
    const headers = buildProviderHeaders(config);
    const caps = await getGexCapabilities(urlCheck.origin, config);

    const infoUrl = `${urlCheck.origin}/api/freefire/info?${new URLSearchParams({
      uid,
      region: gexRegion,
    }).toString()}`;

    const infoPromise = fetchJsonSafe(infoUrl, headers, config.timeoutMs);

    const statsPromise = caps.statsEnabled
      ? fetchJsonSafe(
          `${urlCheck.origin}/api/freefire/stats?${new URLSearchParams({
            uid,
            region: gexRegion,
          }).toString()}`,
          headers,
          config.timeoutMs
        )
      : Promise.resolve(null);

    const banPromise = caps.banEnabled
      ? fetchJsonSafe(
          `${urlCheck.origin}/api/freefire/bancheck?${new URLSearchParams({
            uid,
            lang: 'en',
          }).toString()}`,
          headers,
          config.timeoutMs
        )
      : Promise.resolve(null);

    const [infoRes, statsRes, banRes] = await Promise.all([
      infoPromise,
      statsPromise,
      banPromise,
    ]);

    if (!infoRes.ok) {
      return {
        ok: false,
        status: infoRes.status,
        error: infoRes.error,
      };
    }

    if (infoRes.json.ok === false) {
      const errObj = (infoRes.json.error as Record<string, unknown>) || {};
      return {
        ok: false,
        status: Number(errObj.status) || 404,
        error: String(errObj.message || 'GEX Free Fire lookup returned an error.'),
      };
    }

    const root =
      infoRes.json.data && typeof infoRes.json.data === 'object'
        ? (infoRes.json.data as Record<string, unknown>)
        : infoRes.json;
    const basic = (root.basicInfo as Record<string, unknown>) || root;
    const clan = (root.clanBasicInfo as Record<string, unknown>) || {};
    const social = (root.socialInfo as Record<string, unknown>) || {};
    const pet = (root.petInfo as Record<string, unknown>) || {};
    const profileInfo = (root.profileInfo as Record<string, unknown>) || {};
    const creditInfo = (root.creditScoreInfo as Record<string, unknown>) || {};
    const diamondCostObj = (root.diamondCostRes as Record<string, unknown>) || {};
    const meta = (infoRes.json.meta as Record<string, unknown>) || {};

    const nickname =
      typeof basic.nickname === 'string' && basic.nickname.trim()
        ? basic.nickname.trim()
        : '';

    if (!nickname) {
      return {
        ok: false,
        status: 404,
        error: `No Free Fire player nickname returned for UID ${uid} in region ${region}.`,
      };
    }

    const levelNum = Number(basic.level);
    if (!Number.isFinite(levelNum) || levelNum <= 0) {
      return {
        ok: false,
        status: 502,
        error: 'GEX Free Fire API returned incomplete player level data.',
      };
    }

    const createdIso = parseUnixTimestampToIso(basic.createAt);
    const lastLoginIso = parseUnixTimestampToIso(basic.lastLoginAt);

    const avatarItemId =
      parsePositiveId(profileInfo.avatarId) || parsePositiveId(basic.headPic);
    const bannerItemId = parsePositiveId(basic.bannerId);
    const badgeItemId = parsePositiveId(basic.badgeId);
    const pinItemId = parsePositiveId(basic.pinId);
    const petItemId = parsePositiveId(pet.id);
    const petSkinId = parsePositiveId(pet.skinId);

    const equippedItems: FreeFireEquippedItem[] = [];
    const seenIds = new Set<string>();
    const pushItem = (id: string | null, category: string) => {
      if (!id || seenIds.has(id)) return;
      seenIds.add(id);
      equippedItems.push({
        id,
        category,
        imageUrl: `/api/freefire/image?itemID=${encodeURIComponent(id)}`,
      });
    };

    pushItem(avatarItemId, 'Avatar');
    pushItem(bannerItemId, 'Banner');
    pushItem(badgeItemId, 'Badge');
    pushItem(pinItemId, 'Pin');
    pushItem(petItemId, 'Pet');
    pushItem(petSkinId, 'Pet Skin');

    if (Array.isArray(basic.weaponSkinShows)) {
      for (const w of basic.weaponSkinShows) {
        pushItem(parsePositiveId(w), 'Weapon');
      }
    }
    if (Array.isArray(profileInfo.clothes)) {
      for (const c of profileInfo.clothes.slice(0, 6)) {
        pushItem(parsePositiveId(c), 'Outfit');
      }
    }

    // Strict ban normalization: only Banned / Clean when bancheck explicitly confirms
    let banStatus: BanCheckStatus = 'Unknown';
    let banPeriodDays: number | undefined;
    let banNote: string | undefined;

    if (!caps.banEnabled) {
      banNote =
        'Ban status unavailable: upstream GEX bancheck endpoint requires paid provider key (currently disabled on GEX).';
    } else if (banRes && banRes.ok && banRes.json.ok !== false) {
      const bRoot = (banRes.json.data as Record<string, unknown>) || {};
      const bInner = (bRoot.data as Record<string, unknown>) || bRoot;
      banStatus = normalizeBanStatus(
        bInner.is_banned ?? bInner.banStatus ?? bInner.isBanned
      );
      const period = Number(bInner.period);
      if (Number.isFinite(period) && period > 0) {
        banPeriodDays = period;
      }
      if (banStatus === 'Unknown') {
        banNote = 'Upstream bancheck returned an inconclusive status.';
      }
    } else {
      banStatus = 'Unknown';
      banNote = banRes && !banRes.ok ? banRes.error : 'Ban check unavailable.';
    }

    // Optional BR/CS statistics if GEX stats endpoint is enabled
    let brStats: FreeFireModeStats[] | undefined;
    let statsNote: string | undefined;
    if (!caps.statsEnabled) {
      statsNote =
        'Detailed BR/CS career stats are disabled on GEX right now (Free Fire Community key not configured upstream).';
    } else if (statsRes && statsRes.ok && statsRes.json.ok !== false) {
      const sData = (statsRes.json.data as Record<string, unknown>) || {};
      const parsedModes = [
        parseModeStats('solo', sData.brCareer_solo ?? sData.solo),
        parseModeStats('duo', sData.brCareer_duo ?? sData.duo),
        parseModeStats('squad', sData.brCareer_squad ?? sData.squad),
      ].filter((m): m is FreeFireModeStats => Boolean(m));
      if (parsedModes.length > 0) {
        brStats = parsedModes;
      }
    } else if (statsRes && !statsRes.ok) {
      statsNote = statsRes.error;
    }

    const expNum = Number(basic.exp);
    const likesNum = Number(basic.liked);
    const brPointsNum = Number(basic.rankingPoints);
    const csStarsNum = Number(basic.csRankingPoints);
    const creditScoreNum = Number(creditInfo.creditScore);
    const diamondCostNum = Number(diamondCostObj.diamondCost);
    const seasonIdNum = Number(basic.seasonId);

    const profile: FreeFireAccountProfile = {
      uid: String(basic.accountId || uid),
      region,
      accountRegion:
        typeof basic.region === 'string' ? basic.region : undefined,
      seasonId: Number.isFinite(seasonIdNum) ? seasonIdNum : undefined,
      nickname,
      level: levelNum,
      exp: Number.isFinite(expNum) ? expNum : undefined,
      likes: Number.isFinite(likesNum) ? likesNum : undefined,
      brRank:
        basic.rank !== undefined && basic.rank !== null
          ? String(basic.rank)
          : undefined,
      brMaxRank:
        basic.maxRank !== undefined && basic.maxRank !== null
          ? String(basic.maxRank)
          : undefined,
      brPoints: Number.isFinite(brPointsNum) ? brPointsNum : undefined,
      csRank:
        basic.csRank !== undefined && basic.csRank !== null
          ? String(basic.csRank)
          : undefined,
      csMaxRank:
        basic.csMaxRank !== undefined && basic.csMaxRank !== null
          ? String(basic.csMaxRank)
          : undefined,
      csStars: Number.isFinite(csStarsNum) ? csStarsNum : undefined,
      guildName:
        typeof clan.clanName === 'string' && clan.clanName.trim()
          ? clan.clanName.trim()
          : undefined,
      guildLevel: Number.isFinite(Number(clan.clanLevel))
        ? Number(clan.clanLevel)
        : undefined,
      guildMembers: Number.isFinite(Number(clan.memberNum))
        ? Number(clan.memberNum)
        : undefined,
      guildCapacity: Number.isFinite(Number(clan.capacity))
        ? Number(clan.capacity)
        : undefined,
      booyahPassBadges: Number.isFinite(Number(basic.badgeCnt))
        ? Number(basic.badgeCnt)
        : undefined,
      hasBooyahPass:
        typeof basic.hasElitePass === 'boolean'
          ? basic.hasElitePass
          : undefined,
      creditScore: Number.isFinite(creditScoreNum) ? creditScoreNum : undefined,
      diamondCost: Number.isFinite(diamondCostNum) ? diamondCostNum : undefined,
      accountCreatedAt: createdIso,
      accountCreatedYear: createdIso
        ? new Date(createdIso).getUTCFullYear()
        : undefined,
      lastLogin: lastLoginIso,
      signature:
        typeof social.signature === 'string' && social.signature.trim()
          ? social.signature.trim()
          : undefined,
      petName:
        typeof pet.name === 'string' && pet.name.trim()
          ? pet.name.trim()
          : undefined,
      petLevel: Number.isFinite(Number(pet.level))
        ? Number(pet.level)
        : undefined,
      petExp: Number.isFinite(Number(pet.exp)) ? Number(pet.exp) : undefined,
      petId: petItemId || undefined,
      avatarUrl: avatarItemId
        ? `/api/freefire/image?kind=avatar&uid=${encodeURIComponent(
            String(basic.accountId || uid)
          )}`
        : undefined,
      bannerUrl: bannerItemId
        ? `/api/freefire/image?kind=banner&uid=${encodeURIComponent(
            String(basic.accountId || uid)
          )}`
        : undefined,
      equippedItems: equippedItems.length > 0 ? equippedItems : undefined,
      brStats,
      banStatus,
      banPeriodDays,
      banNote,
      statsNote,
      providerName: `${config.name}${
        typeof meta.provider === 'string' ? ` (${meta.provider})` : ''
      }`,
      cached: Boolean(meta.cached),
      dataSource: 'live-api',
      checkedAt:
        typeof meta.fetchedAt === 'string'
          ? meta.fetchedAt
          : new Date().toISOString(),
    };

    if (config.cacheTtlSeconds > 0) {
      if (profileCache.size > 500) {
        profileCache.clear();
      }
      profileCache.set(cacheKey, {
        profile,
        expiresAt: Date.now() + config.cacheTtlSeconds * 1000,
      });
    }

    return { ok: true, profile };
  }

  // Custom generic JSON endpoint provider (GamesKinbo & Custom APIs)
  let resolvedUrl = urlCheck.normalizedUrl;
  if (resolvedUrl.includes('gameskinbo.com') && !resolvedUrl.includes('/ff-info/get')) {
    resolvedUrl = `${resolvedUrl.replace(/\/+$/, '')}/ff-info/get`;
  }
  const hasUidTpl = resolvedUrl.includes('{uid}');
  const hasRegionTpl = resolvedUrl.includes('{region}');
  if (hasUidTpl) {
    resolvedUrl = resolvedUrl.replace(/\{uid\}/g, encodeURIComponent(uid));
  }
  if (hasRegionTpl) {
    resolvedUrl = resolvedUrl.replace(/\{region\}/g, encodeURIComponent(region));
  }
  const targetUrl = new URL(resolvedUrl);
  if (!hasUidTpl && !targetUrl.searchParams.has('uid')) {
    targetUrl.searchParams.set('uid', uid);
  }
  if (!hasRegionTpl && !targetUrl.searchParams.has('region') && !resolvedUrl.includes('gameskinbo.com')) {
    targetUrl.searchParams.set('region', region);
  }

  const customRes = await fetchJsonSafe(
    targetUrl.toString(),
    buildProviderHeaders(config),
    config.timeoutMs
  );
  if (!customRes.ok) {
    return { ok: false, status: customRes.status, error: customRes.error };
  }

  const raw = customRes.json;
  const parsedCustom = parseGamesKinboOrCustomProfile(raw, uid, region, config.name);
  if (!parsedCustom.ok) {
    return {
      ok: false,
      status: 404,
      error: parsedCustom.error,
    };
  }

  const profile = parsedCustom.profile;

  if (config.cacheTtlSeconds > 0) {
    profileCache.set(cacheKey, {
      profile,
      expiresAt: Date.now() + config.cacheTtlSeconds * 1000,
    });
  }

  return { ok: true, profile };
}

export async function fetchGexImage(
  config: StoredApiProviderConfig,
  params: { kind?: 'avatar' | 'banner'; uid?: string; itemID?: string }
): Promise<
  | { ok: true; buffer: Buffer; contentType: string; cacheControl: string }
  | { ok: false; status: number; error: string }
> {
  if (!config.enabled || config.providerType !== 'gex') {
    return {
      ok: false,
      status: 404,
      error: 'GEX image endpoint is unavailable for the current provider.',
    };
  }
  const urlCheck = validateProviderBaseUrl(config.baseUrl);
  if (!urlCheck.valid) {
    return { ok: false, status: 503, error: urlCheck.error };
  }

  const search = new URLSearchParams();
  if (params.itemID) {
    if (!/^\d{1,15}$/.test(params.itemID)) {
      return { ok: false, status: 400, error: 'Invalid itemID.' };
    }
    search.set('itemID', params.itemID);
  } else if (params.kind && params.uid) {
    if (!['avatar', 'banner'].includes(params.kind) || !/^\d{5,15}$/.test(params.uid)) {
      return { ok: false, status: 400, error: 'Invalid image parameters.' };
    }
    search.set('kind', params.kind);
    search.set('uid', params.uid);
  } else {
    return { ok: false, status: 400, error: 'Missing image query parameters.' };
  }

  try {
    const { response: res, bodyBuffer } = await fetchWithSsrfGuard(
      `${urlCheck.origin}/api/freefire/image?${search.toString()}`,
      buildProviderHeaders(config, 'image/webp,image/png,image/*'),
      Math.min(config.timeoutMs || 8000, 8000),
      2 * 1024 * 1024
    );
    if (!res.ok) {
      return {
        ok: false,
        status: res.status === 404 ? 404 : 502,
        error: `Image endpoint returned HTTP ${res.status}.`,
      };
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.startsWith('image/')) {
      return {
        ok: false,
        status: 502,
        error: 'Upstream image endpoint returned a non-image content type.',
      };
    }
    if (bodyBuffer.byteLength === 0 || bodyBuffer.byteLength > 2 * 1024 * 1024) {
      return {
        ok: false,
        status: 502,
        error: 'Upstream image exceeded size limit or was empty.',
      };
    }
    return {
      ok: true,
      buffer: bodyBuffer,
      contentType: contentType.split(';')[0] || 'image/webp',
      cacheControl: params.itemID
        ? 'public, max-age=86400'
        : 'public, max-age=900',
    };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error:
        err instanceof Error ? err.message : 'Failed to fetch upstream image.',
    };
  }
}

export function clearProviderCache(): void {
  profileCache.clear();
  statusCache.clear();
}
