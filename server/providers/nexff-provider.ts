import type {
  ApiRegionCode,
  BanCheckStatus,
  FreeFireAccountProfile,
  FreeFireEquippedItem,
  ProviderDiagnosticsResult,
} from '../../src/types/krypton.ts';
import type { StoredApiProviderConfig } from '../store.ts';

export const NEXFF_PROVIDER_NAME = 'NexFF API';
export const NEXFF_BASE_URL = 'https://nexff.vercel.app';
export const NEXFF_ALLOWED_HOST = 'nexff.vercel.app';
export const NEXFF_PLAYER_ENDPOINT = '/api/freefire/get';
export const NEXFF_BANNER_ENDPOINT = '/api/banner';
export const NEXFF_DEFAULT_CACHE_TTL_SECONDS = 300;
export const NEXFF_DEFAULT_TIMEOUT_MS = 9000;

export const NEXFF_SUPPORTED_REGIONS: ApiRegionCode[] = [
  'AUTO',
  'ME',
  'BR',
  'EU',
  'IND',
  'BD',
  'SG',
  'ID',
  'TH',
];

export type FetchLike = typeof fetch;

interface CachedProfileEntry {
  profile: FreeFireAccountProfile;
  expiresAt: number;
}

const nexffCache = new Map<string, CachedProfileEntry>();

export function clearNexffCache(): void {
  nexffCache.clear();
}

/**
 * Maps Free Fire numerical rank tier codes to standard esports rank names.
 */
function formatRankTier(rankCode?: number | null, points?: number | null): string {
  if (typeof rankCode !== 'number' || rankCode <= 0) {
    return 'Unranked';
  }
  const tier = Math.floor(rankCode / 100);
  const sub = rankCode % 100;
  const roman = ['I', 'II', 'III', 'IV', 'V'][sub - 1] || (sub > 0 ? String(sub) : '');

  let tierName = 'Unranked';
  switch (tier) {
    case 1:
      tierName = 'Bronze';
      break;
    case 2:
      tierName = 'Silver';
      break;
    case 3:
      tierName = 'Gold';
      break;
    case 4:
      tierName = 'Platinum';
      break;
    case 5:
      tierName = 'Diamond';
      break;
    case 6:
      tierName = 'Master';
      break;
    case 7:
      tierName = 'Grandmaster';
      break;
    default:
      tierName = `Rank ${rankCode}`;
      break;
  }

  const base = roman ? `${tierName} ${roman}` : tierName;
  return points !== undefined && points !== null && points > 0 ? `${base} (${points} pts)` : base;
}

export function buildNexffAvatarUrl(avatarId?: number | string | null): string {
  const id = Number(avatarId);
  if (!id || Number.isNaN(id)) {
    return 'https://cdn.jsdelivr.net/gh/TSun-FreeFire/TSun-FF-Avatar-And-Banners@main/icons/102000004.png';
  }
  return `https://cdn.jsdelivr.net/gh/TSun-FreeFire/TSun-FF-Avatar-And-Banners@main/icons/${id}.png`;
}

export function buildNexffBannerUrl(bannerId?: number | string | null): string {
  const id = Number(bannerId);
  if (!id || Number.isNaN(id)) {
    return 'https://cdn.jsdelivr.net/gh/90xExe/FreeFireAllIconBy90x@main/BANNERS/901000330.png';
  }
  return `https://cdn.jsdelivr.net/gh/90xExe/FreeFireAllIconBy90x@main/BANNERS/${id}.png`;
}

export function buildNexffItemImageUrl(itemId: number | string): string {
  return `https://cdn.jsdelivr.net/gh/AfnanTawsif/ff-catalog@main/Item-icons/${itemId}.webp`;
}

export async function lookupNexffAccount(
  uid: string,
  region: ApiRegionCode,
  cfg: StoredApiProviderConfig,
  options: { fetchImpl?: FetchLike; bypassCache?: boolean } = {}
): Promise<
  | {
      ok: true;
      profile: FreeFireAccountProfile;
      httpStatus: number;
      contentType: string;
      latencyMs: number;
      cached: boolean;
    }
  | {
      ok: false;
      status: number;
      httpStatus: number;
      contentType: string;
      latencyMs: number;
      error: string;
      code?: string;
      diagnosticDetail?: string;
      upstreamOutage?: boolean;
    }
> {
  const cleanUid = uid.trim();
  if (!/^\d{6,12}$/.test(cleanUid)) {
    return {
      ok: false,
      status: 400,
      httpStatus: 400,
      contentType: 'application/json',
      latencyMs: 0,
      error: 'Invalid Free Fire UID format. Expected 6-12 digits.',
      code: 'invalid_uid',
    };
  }

  const cacheKey = `${cleanUid}:${region || 'ME'}`;
  const now = Date.now();

  if (!options.bypassCache) {
    const cached = nexffCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return {
        ok: true,
        profile: { ...cached.profile, cached: true },
        httpStatus: 200,
        contentType: 'application/json',
        cached: true,
        latencyMs: 1,
      };
    }
  }

  const baseUrl = (cfg.baseUrl || NEXFF_BASE_URL).replace(/\/+$/, '');
  const endpoint = (cfg.endpoint || NEXFF_PLAYER_ENDPOINT).startsWith('/')
    ? cfg.endpoint || NEXFF_PLAYER_ENDPOINT
    : `/${cfg.endpoint || NEXFF_PLAYER_ENDPOINT}`;

  const queryParams = new URLSearchParams();
  queryParams.set('uid', cleanUid);
  queryParams.set('region', region === 'AUTO' ? 'ME' : region || 'ME');
  queryParams.set('_t', String(now));

  const targetUrl = `${baseUrl}${endpoint}?${queryParams.toString()}`;
  const timeoutMs = cfg.timeoutMs || NEXFF_DEFAULT_TIMEOUT_MS;
  const fetchFn = options.fetchImpl || fetch;

  const startTime = Date.now();
  let response: Response;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    response = await fetchFn(targetUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': cfg.userAgent || 'KRYPTON-FF-Client/1.0 (+https://krypton-ff.dz)',
      },
      signal: controller.signal,
    });
    clearTimeout(timer);
  } catch (err: unknown) {
    const latencyMs = Date.now() - startTime;
    const isAbort =
      err instanceof Error &&
      (err.name === 'AbortError' || err.message.toLowerCase().includes('aborted'));
    return {
      ok: false,
      status: isAbort ? 504 : 502,
      httpStatus: isAbort ? 504 : 502,
      contentType: 'application/json',
      latencyMs,
      error: isAbort
        ? `انتهت مهلة الاتصال بخدمة NexFF (${timeoutMs}ms). يرجى إعادة المحاولة.`
        : `تعذّر الاتصال بخادم NexFF: ${err instanceof Error ? err.message : String(err)}`,
      diagnosticDetail: `Fetch error against ${targetUrl} after ${latencyMs}ms: ${err instanceof Error ? err.message : String(err)}`,
      upstreamOutage: true,
    };
  }

  const latencyMs = Date.now() - startTime;
  const contentType = response.headers.get('content-type') || 'application/json';

  if (!response.ok) {
    let errBody: Record<string, unknown> | null = null;
    try {
      if (contentType.includes('application/json')) {
        errBody = (await response.json()) as Record<string, unknown>;
      }
    } catch {
      // Ignore parse failure on error body
    }

    if (response.status === 404) {
      const customMsg =
        typeof errBody?.error === 'string' && errBody.error.trim()
          ? errBody.error.trim()
          : `لم يتم العثور على حساب Free Fire بالرقم ${cleanUid} في منطقة (${region}).`;
      return {
        ok: false,
        status: 404,
        httpStatus: 404,
        contentType,
        latencyMs,
        error: customMsg,
        code: 'not_found',
        diagnosticDetail: `NexFF returned 404 for UID ${cleanUid} in region ${region}.`,
      };
    }

    if (response.status === 429) {
      return {
        ok: false,
        status: 429,
        httpStatus: 429,
        contentType,
        latencyMs,
        error: 'تم تجاوز معدل الطلبات المسموح به في خدمة NexFF. يرجى الانتظار دقيقة والمحاولة ثانية.',
        code: 'rate_limited',
        diagnosticDetail: `NexFF returned 429 Rate Limited.`,
      };
    }

    return {
      ok: false,
      status: response.status,
      httpStatus: response.status,
      contentType,
      latencyMs,
      error:
        typeof errBody?.error === 'string'
          ? errBody.error
          : `خطأ من مزود NexFF (${response.status}).`,
      diagnosticDetail: `NexFF HTTP ${response.status} from ${targetUrl}`,
      upstreamOutage: response.status >= 500,
    };
  }

  let payload: Record<string, unknown>;
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch (parseErr) {
    return {
      ok: false,
      status: 502,
      httpStatus: 502,
      contentType,
      latencyMs,
      error: 'استجابة غير صالحة (JSON Parsing Error) من خادم NexFF.',
      diagnosticDetail: `JSON parse error: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`,
      upstreamOutage: true,
    };
  }

  const dataBlock = (payload.data as Record<string, unknown>) || payload;
  const player = (dataBlock.player as Record<string, unknown>) || null;

  if (!player || typeof player !== 'object') {
    return {
      ok: false,
      status: 404,
      httpStatus: 404,
      contentType,
      latencyMs,
      error: `لم يتم العثور على بيانات اللاعب في استجابة NexFF (UID: ${cleanUid}).`,
      code: 'missing_player_data',
      diagnosticDetail: 'Response JSON missing "player" field.',
    };
  }

  const itemsMap = (dataBlock.items as Record<string, Record<string, unknown>>) || {};
  const appearance = (player.appearance as Record<string, unknown>) || {};
  const ranks = (player.ranks as Record<string, Record<string, unknown>>) || {};
  const guild = (player.guild as Record<string, unknown>) || {};
  const pet = (player.pet as Record<string, unknown>) || {};
  const honor = (player.honor as Record<string, unknown>) || {};
  const social = (player.social as Record<string, unknown>) || {};

  const nickname = String(player.nickname || `FF_${cleanUid}`).trim();
  const level = typeof player.level === 'number' ? player.level : null;
  const exp = typeof player.exp === 'number' ? player.exp : undefined;
  const likes = typeof player.likes === 'number' ? player.likes : null;
  const resolvedRegion = String(player.region || payload.region || region || 'ME');

  const avatarId = appearance.avatarId ? Number(appearance.avatarId) : 0;
  const bannerId = appearance.bannerId ? Number(appearance.bannerId) : 0;

  const avatarUrl = buildNexffAvatarUrl(avatarId);
  const bannerUrl = buildNexffBannerUrl(bannerId);

  // Character Name from appearance avatar/character or items catalog
  let characterName: string | undefined;
  if (avatarId && itemsMap[String(avatarId)]?.name) {
    characterName = String(itemsMap[String(avatarId)].name);
  }

  // Equipped clothes & items
  const clothesRaw = Array.isArray(appearance.clothes) ? appearance.clothes : [];
  const equippedItems: FreeFireEquippedItem[] = clothesRaw.map((rawId) => {
    const idStr = String(rawId);
    const meta = itemsMap[idStr];
    return {
      id: idStr,
      category: typeof meta?.type === 'string' ? meta.type : 'زي / Outfit',
      imageUrl: buildNexffItemImageUrl(idStr),
      name: typeof meta?.name === 'string' ? meta.name : `Item #${idStr}`,
      rarity: typeof meta?.rarity === 'string' ? meta.rarity : 'عادي',
    };
  });

  // Ranks
  const brData = ranks.br || {};
  const csData = ranks.cs || {};
  const brRank = formatRankTier(
    typeof brData.rank === 'number' ? brData.rank : null,
    typeof brData.points === 'number' ? brData.points : null
  );
  const csRank = formatRankTier(
    typeof csData.rank === 'number' ? csData.rank : null,
    typeof csData.points === 'number' ? csData.points : null
  );

  // Timestamps
  let accountCreatedAt: string | undefined;
  if (typeof player.createdAt === 'number' && player.createdAt > 0) {
    accountCreatedAt = new Date(player.createdAt * 1000).toISOString();
  }
  let lastLogin: string | undefined;
  if (typeof player.lastLoginAt === 'number' && player.lastLoginAt > 0) {
    lastLogin = new Date(player.lastLoginAt * 1000).toISOString();
  }

  // Ban Status
  const isBanned = Boolean(ranks.isCsBanned || player.isDeleted);
  const banStatus: BanCheckStatus = isBanned ? 'Banned' : 'Clean';

  // Credit Score / Honor
  const creditScore = typeof honor.creditScore === 'number' ? honor.creditScore : 100;

  // Guild
  const hasGuild = Boolean(guild.hasGuild && guild.name && guild.name !== 'بدون كلان');
  const guildName = hasGuild ? String(guild.name) : undefined;
  const guildLevel = hasGuild && typeof guild.level === 'number' ? guild.level : undefined;
  const guildMembers = hasGuild && typeof guild.members === 'number' ? guild.members : undefined;
  const guildCapacity = hasGuild && typeof guild.capacity === 'number' ? guild.capacity : undefined;
  const guildId = hasGuild && guild.id ? String(guild.id) : undefined;

  // Pet
  const hasPet = Boolean(pet.hasPet && pet.name && pet.name !== 'بدون حيوان أليف');
  const petName = hasPet ? String(pet.name) : undefined;
  const petLevel = hasPet && typeof pet.level === 'number' ? pet.level : undefined;
  const petExp = hasPet && typeof pet.exp === 'number' ? pet.exp : undefined;

  const profile: FreeFireAccountProfile = {
    uid: cleanUid,
    nickname,
    level,
    exp,
    likes,
    region: (resolvedRegion as ApiRegionCode) || 'ME',
    accountRegion: resolvedRegion,
    seasonId: typeof player.seasonId === 'number' ? player.seasonId : undefined,
    brRank,
    brPoints: typeof brData.points === 'number' ? brData.points : undefined,
    csRank,
    csStars: typeof csData.points === 'number' ? csData.points : undefined,
    guildName,
    guildId,
    guildLevel,
    guildMembers,
    guildCapacity,
    creditScore,
    accountCreatedAt,
    lastLogin,
    signature: typeof social.signature === 'string' ? social.signature : undefined,
    characterName,
    petName,
    petLevel,
    petExp,
    avatarUrl,
    bannerUrl,
    equippedItems,
    banStatus,
    banNote: isBanned ? 'الحساب مؤشر عليه كمحظور أو محذوف في قاعدة بيانات اللعبة.' : undefined,
    providerName: NEXFF_PROVIDER_NAME,
    dataSource: 'live-api',
    checkedAt: new Date().toISOString(),
  };

  const ttlSeconds = cfg.cacheTtlSeconds ?? NEXFF_DEFAULT_CACHE_TTL_SECONDS;
  if (ttlSeconds > 0) {
    nexffCache.set(cacheKey, {
      profile,
      expiresAt: now + ttlSeconds * 1000,
    });
  }

  return {
    ok: true,
    profile,
    httpStatus: 200,
    contentType,
    cached: false,
    latencyMs,
  };
}

export async function testNexffConnection(
  cfg: StoredApiProviderConfig,
  options: {
    testUid?: string;
    region?: ApiRegionCode;
    fetchImpl?: FetchLike;
  } = {}
): Promise<ProviderDiagnosticsResult> {
  const testUid = options.testUid || cfg.testUid || '123456789';
  const region = options.region || 'ME';
  const testedAt = new Date().toISOString();

  const res = await lookupNexffAccount(testUid, region, cfg, {
    fetchImpl: options.fetchImpl,
    bypassCache: true,
  });

  if (res.ok) {
    return {
      ok: true,
      status: 'ok',
      statusLabel: 'Online & Verified (200)',
      httpStatus: 200,
      contentType: 'application/json',
      latencyMs: res.latencyMs,
      endpointTested: `${cfg.baseUrl || NEXFF_BASE_URL}${cfg.endpoint || NEXFF_PLAYER_ENDPOINT}`,
      message: `الاتصال بـ NexFF API ناجح تماماً! تم استرجاع الحساب التجريبي (${res.profile.nickname} · Lv.${res.profile.level || '?'}) وتضمين صور البنر والأزياء الحقيقية بنجاح.`,
      diagnosticDetail: `NexFF live response parsed with player ${res.profile.nickname}, avatar: ${res.profile.avatarUrl ? 'available' : 'none'}, equipped items: ${res.profile.equippedItems?.length || 0}.`,
      capabilities: [
        'playerInfo',
        'realBanners',
        'realAvatars',
        'equippedOutfits',
        'liveCatalog',
        'keyless',
      ],
      testedAt,
    };
  }

  return {
    ok: false,
    status: res.upstreamOutage ? 'error' : 'degraded',
    statusLabel: `Error (${res.status})`,
    httpStatus: res.status,
    contentType: 'application/json',
    latencyMs: 0,
    endpointTested: `${cfg.baseUrl || NEXFF_BASE_URL}${cfg.endpoint || NEXFF_PLAYER_ENDPOINT}`,
    message: res.error,
    diagnosticDetail: res.diagnosticDetail || res.error,
    capabilities: [],
    testedAt,
  };
}
