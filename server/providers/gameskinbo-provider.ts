import type {
  ApiRegionCode,
  FreeFireAccountProfile,
  FreeFireEquippedItem,
  LookupErrorCode,
  ProviderDiagnosticsResult,
} from '../../src/types/krypton.ts';
import {
  assertSafeExternalHttpsUrl,
  validateExternalHttpsUrlSyntax,
} from '../security.ts';
import type { StoredApiProviderConfig } from '../store.ts';
import type { FetchLike } from './nftoken-provider.ts';
import {
  classifyProviderHealthStatus,
  runDeduplicatedLookup,
  sanitizeProviderErrorText,
  type ProviderLookupResult,
} from './adapter.ts';

export const GAMESKINBO_DEFAULT_BASE_URL = 'https://gameskinbo.com';
export const GAMESKINBO_REFERER_PATH = '/free_fire_id_checker';
export const GAMESKINBO_CSRF_ENDPOINT = '/api/csrf-token';
export const GAMESKINBO_SESSION_ENDPOINT = '/api/ff_id_checker/session';
export const GAMESKINBO_CHECKER_ENDPOINT = '/api/ff_id_checker';

interface CachedGameskinboEntry {
  profile: FreeFireAccountProfile;
  expiresAt: number;
}

const gameskinboProfileCache = new Map<string, CachedGameskinboEntry>();

export function clearGameskinboProviderCache(): void {
  gameskinboProfileCache.clear();
}

function resolveBaseUrl(config?: StoredApiProviderConfig): string {
  const envBase = process.env.GAMESKINBO_FF_API_BASE_URL?.trim();
  const raw =
    (config?.baseUrl && config.baseUrl.trim()) ||
    (envBase && /^https:\/\//i.test(envBase) ? envBase : '') ||
    GAMESKINBO_DEFAULT_BASE_URL;
  return raw.replace(/\/+$/, '');
}

function asCleanOptionalString(val: unknown): string | undefined {
  if (val === null || val === undefined) return undefined;
  const str = String(val).trim();
  if (
    !str ||
    /^(none|null|undefined|n\/a|no signature set)$/i.test(str)
  ) {
    return undefined;
  }
  return str;
}

function asNumberOrUndefined(val: unknown): number | undefined {
  if (val === null || val === undefined) return undefined;
  const str = String(val).trim();
  if (!str || /^(none|null|undefined|n\/a)$/i.test(str)) return undefined;
  const num = Number(str);
  return Number.isFinite(num) ? num : undefined;
}

function parseDateIso(val: unknown): string | undefined {
  const str = asCleanOptionalString(val);
  if (!str) return undefined;
  if (/^\d{9,13}$/.test(str)) {
    const num = Number(str);
    const ms = str.length >= 12 ? num : num * 1000;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
  }
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

function parseIdArray(val: unknown): number[] {
  if (Array.isArray(val)) {
    return val
      .map((v) => Number(v))
      .filter((n) => Number.isInteger(n) && n > 0);
  }
  if (typeof val === 'string' && val.trim()) {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) {
        return parsed
          .map((v) => Number(v))
          .filter((n) => Number.isInteger(n) && n > 0);
      }
    } catch {
      return [];
    }
  }
  return [];
}

function extractCookies(response: Response): string {
  const headersObj = response.headers as unknown as {
    getSetCookie?: () => string[];
  };
  const list =
    typeof headersObj.getSetCookie === 'function'
      ? headersObj.getSetCookie()
      : [response.headers.get('set-cookie') || ''];
  return list
    .map((entry) => String(entry || '').split(';')[0].trim())
    .filter(Boolean)
    .join('; ');
}

function isOutageMessage(msg: string): boolean {
  return /busy|rate.?limit|try again|unavailable|timeout|overloaded|too many|maintenance|failed to fetch player info/i.test(
    msg
  );
}

async function safeReadJsonResponse(
  response: Response,
  endpointTested: string
): Promise<
  | { ok: true; status: number; contentType: string; json: Record<string, unknown> }
  | {
      ok: false;
      status: number;
      contentType: string;
      error: string;
      errorCode: LookupErrorCode;
      diagnosticDetail: string;
      upstreamOutage: boolean;
    }
> {
  const rawCt = response.headers.get('content-type') || '';
  const contentType = rawCt.split(';')[0].trim().toLowerCase() || 'unknown';
  const maxBytes = 1024 * 1024;
  const buf = Buffer.from(await response.arrayBuffer());
  if (buf.byteLength > maxBytes) {
    return {
      ok: false,
      status: 502,
      contentType,
      error: 'تجاوزت استجابة GameSkinbo الحجم الأقصى المسموح به.',
      errorCode: 'PROVIDER_UNAVAILABLE',
      diagnosticDetail: 'GameSkinbo response exceeded 1MB.',
      upstreamOutage: true,
    };
  }

  const text = buf.toString('utf8').trim();
  const looksHtml =
    contentType.includes('text/html') ||
    /^<!doctype\s+html/i.test(text) ||
    /^<(html|head|body|title|h1|div)/i.test(text);

  if (looksHtml) {
    const statusOut = response.status >= 400 ? response.status : 502;
    return {
      ok: false,
      status: statusOut,
      contentType,
      error: `أعاد مزود GameSkinbo صفحة HTML بدلاً من JSON (HTTP ${response.status}).`,
      errorCode: statusOut === 504 ? 'TIMEOUT' : 'PROVIDER_UNAVAILABLE',
      diagnosticDetail: `Expected JSON from ${endpointTested}, received HTML (HTTP ${response.status}).`,
      upstreamOutage: true,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    const statusOut = response.status >= 400 ? response.status : 502;
    return {
      ok: false,
      status: statusOut,
      contentType,
      error: `استجابة JSON غير صالحة من GameSkinbo (HTTP ${response.status}).`,
      errorCode: statusOut === 504 ? 'TIMEOUT' : 'PROVIDER_UNAVAILABLE',
      diagnosticDetail: `Invalid JSON syntax from ${endpointTested} [HTTP ${response.status}].`,
      upstreamOutage: true,
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      status: 502,
      contentType,
      error: 'بنية JSON المرجعة من GameSkinbo غير صالحة.',
      errorCode: 'PROVIDER_UNAVAILABLE',
      diagnosticDetail: `Expected JSON object from ${endpointTested}.`,
      upstreamOutage: true,
    };
  }

  const obj = parsed as Record<string, unknown>;
  const errStr =
    asCleanOptionalString(obj.error) ||
    (obj.success === false ? asCleanOptionalString(obj.message) : undefined);

  if (!response.ok || errStr) {
    const msg = sanitizeProviderErrorText(errStr || `HTTP ${response.status}`);
    const statusOut = response.ok ? (isOutageMessage(msg) ? 503 : 400) : response.status;
    let errorCode: LookupErrorCode = 'PROVIDER_UNAVAILABLE';

    const isAuthFail = statusOut === 401 || statusOut === 403;
    if (statusOut === 504) {
      errorCode = 'TIMEOUT';
    } else if (isAuthFail || statusOut === 429 || isOutageMessage(msg) || statusOut >= 500) {
      errorCode = 'PROVIDER_UNAVAILABLE';
    } else if (statusOut === 404 && /not found/i.test(msg)) {
      errorCode = 'ACCOUNT_NOT_FOUND';
    } else if (statusOut === 400 && /invalid uid/i.test(msg)) {
      errorCode = 'INVALID_UID';
    }

    return {
      ok: false,
      status: statusOut === 429 ? 503 : statusOut,
      contentType,
      error: isAuthFail
        ? `فشل التحقق أو المصادقة لدى GameSkinbo (HTTP ${statusOut}): ${msg}`
        : errorCode === 'ACCOUNT_NOT_FOUND'
        ? `الحساب غير موجود لدى GameSkinbo (HTTP 404): ${msg}`
        : errorCode === 'INVALID_UID'
        ? 'أدخل معرف Free Fire UID صحيح (8 إلى 15 رقماً).'
        : `مزود GameSkinbo غير متاح حالياً أو تحت ضغط (HTTP ${statusOut}): ${msg}`,
      errorCode,
      diagnosticDetail: `HTTP ${statusOut} from ${endpointTested} [${errorCode}]: ${msg}`,
      upstreamOutage:
        errorCode === 'PROVIDER_UNAVAILABLE' || errorCode === 'TIMEOUT',
    };
  }

  return {
    ok: true,
    status: response.status,
    contentType,
    json: obj,
  };
}

function mapGameskinboPayloadToProfile(
  obj: Record<string, unknown>,
  cleanUid: string,
  region: ApiRegionCode,
  providerName: string
): FreeFireAccountProfile | null {
  const nickname = asCleanOptionalString(obj.name);
  if (!nickname) return null;

  const resolvedUid = asCleanOptionalString(obj.uid) || cleanUid;
  const level = asNumberOrUndefined(obj.level);
  const likes = asNumberOrUndefined(obj.likes);
  const exp = asNumberOrUndefined(obj.exp);
  const accountRegion = asCleanOptionalString(obj.region)?.toUpperCase();
  const brRank = asCleanOptionalString(obj.br_rank);
  const brMaxRank = asCleanOptionalString(obj.br_max_rank);
  const brPoints = asNumberOrUndefined(obj.br_rank_point);
  const csRank = asCleanOptionalString(obj.cs_rank);
  const csMaxRank = asCleanOptionalString(obj.cs_max_rank);
  const csStars =
    asNumberOrUndefined(obj.cs_points) ??
    asNumberOrUndefined(obj.cs_rank_point);
  const guildName = asCleanOptionalString(obj.guild_name);
  const guildId = asCleanOptionalString(obj.guild_id);
  const guildLevel = asNumberOrUndefined(obj.guild_level);
  const guildMembers = asNumberOrUndefined(obj.guild_members);
  const guildCapacity = asNumberOrUndefined(obj.guild_capacity);
  const signature = asCleanOptionalString(obj.signature);
  const accountCreatedAt = parseDateIso(obj.created_at);
  const lastLogin = parseDateIso(obj.last_login);
  const creditScore =
    asNumberOrUndefined(obj.credit_score) ??
    asNumberOrUndefined(obj.honor_score);
  const petLevel = asNumberOrUndefined(obj.pet_level);
  const petExp = asNumberOrUndefined(obj.pet_exp);
  const petIdNum = asNumberOrUndefined(obj.pet_id);
  const petName = asCleanOptionalString(obj.pet_name);

  const equippedItems: FreeFireEquippedItem[] = [];
  const avatarId = asNumberOrUndefined(obj.equipped_avatar_id) ?? asNumberOrUndefined(obj.avatar_id);
  const bannerId = asNumberOrUndefined(obj.equipped_banner_id) ?? asNumberOrUndefined(obj.banner_id);
  if (avatarId) {
    equippedItems.push({ id: String(avatarId), category: 'Avatar', name: `Avatar #${avatarId}`, imageUrl: '' });
  }
  if (bannerId) {
    equippedItems.push({ id: String(bannerId), category: 'Banner', name: `Banner #${bannerId}`, imageUrl: '' });
  }
  for (const wId of parseIdArray(obj.equipped_weapon)) {
    equippedItems.push({ id: String(wId), category: 'Weapon Skin', name: `Weapon #${wId}`, imageUrl: '' });
  }
  for (const oId of parseIdArray(obj.equipped_outfit)) {
    equippedItems.push({ id: String(oId), category: 'Outfit', name: `Outfit #${oId}`, imageUrl: '' });
  }

  return {
    uid: resolvedUid,
    region,
    accountRegion,
    nickname,
    level: level !== undefined && level > 0 ? Math.trunc(level) : null,
    exp: exp !== undefined && exp >= 0 ? Math.trunc(exp) : undefined,
    likes: likes !== undefined && likes >= 0 ? Math.trunc(likes) : null,
    brRank,
    brMaxRank,
    brPoints,
    csRank,
    csMaxRank,
    csStars,
    guildName,
    guildId,
    guildLevel,
    guildMembers,
    guildCapacity,
    creditScore,
    accountCreatedAt,
    accountCreatedYear: accountCreatedAt
      ? new Date(accountCreatedAt).getUTCFullYear()
      : undefined,
    lastLogin,
    signature,
    petName,
    petLevel,
    petExp,
    petId: petIdNum ? String(petIdNum) : undefined,
    equippedItems: equippedItems.length > 0 ? equippedItems : undefined,
    banStatus: 'Unknown',
    banNote: 'حالة الحظر غير مشمولة في استجابة GameSkinbo المباشرة.',
    providerName,
    cached: false,
    dataSource: 'live-api',
    checkedAt: new Date().toISOString(),
  };
}

export async function lookupGameskinboAccount(
  uid: string,
  region: ApiRegionCode,
  config: StoredApiProviderConfig,
  options: { fetchImpl?: FetchLike; bypassCache?: boolean } = {}
): Promise<
  | {
      ok: true;
      profile: FreeFireAccountProfile;
      httpStatus: number;
      contentType: string;
      latencyMs: number;
      endpointTested: string;
    }
  | {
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
    }
> {
  const baseUrl = resolveBaseUrl(config);
  const endpointTested = `${baseUrl}${GAMESKINBO_CHECKER_ENDPOINT}`;
  const cleanUid = uid.trim();

  if (!/^\d{6,15}$/.test(cleanUid)) {
    return {
      ok: false,
      status: 400,
      httpStatus: 400,
      contentType: 'application/json',
      latencyMs: 0,
      endpointTested,
      errorCode: 'INVALID_UID',
      upstreamOutage: false,
      error: 'أدخل معرف Free Fire UID صحيح (6 إلى 12 رقماً).',
      diagnosticDetail: `Invalid UID format: "${cleanUid}".`,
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
      httpStatus: 400,
      contentType: 'application/json',
      latencyMs: 0,
      endpointTested,
      errorCode: 'REGION_UNSUPPORTED',
      upstreamOutage: false,
      error: `المنطقة (${region}) غير مدعومة من مزود ${config.name}.`,
      diagnosticDetail: `Requested region "${region}" not in ${config.name} supportedRegions.`,
    };
  }

  const cacheTtlSeconds =
    typeof config.cacheTtlSeconds === 'number' && config.cacheTtlSeconds >= 0
      ? config.cacheTtlSeconds
      : 300;
  const cacheKey = `${cleanUid}:${region}`;
  if (!options.bypassCache && cacheTtlSeconds > 0) {
    const cached = gameskinboProfileCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return {
        ok: true,
        httpStatus: 200,
        contentType: 'application/json (cached)',
        latencyMs: 1,
        endpointTested,
        profile: { ...cached.profile, cached: true },
      };
    }
    if (cached) gameskinboProfileCache.delete(cacheKey);
  }

  if (!options.fetchImpl) {
    const urlCheck = validateExternalHttpsUrlSyntax(baseUrl);
    if (!urlCheck.valid) {
      return {
        ok: false,
        status: 400,
        httpStatus: 400,
        contentType: 'none',
        latencyMs: 0,
        endpointTested,
        errorCode: 'PROVIDER_UNAVAILABLE',
        upstreamOutage: false,
        error: urlCheck.error,
        diagnosticDetail: urlCheck.error,
      };
    }
    const ssrf = await assertSafeExternalHttpsUrl(baseUrl);
    if (!ssrf.valid) {
      return {
        ok: false,
        status: 400,
        httpStatus: 400,
        contentType: 'none',
        latencyMs: 0,
        endpointTested,
        errorCode: 'PROVIDER_UNAVAILABLE',
        upstreamOutage: false,
        error: ssrf.error,
        diagnosticDetail: ssrf.error,
      };
    }
  }

  const startedAt = Date.now();
  const timeoutMs = Math.min(Math.max(config.timeoutMs || 10_000, 500), 30_000);
  const doFetch = options.fetchImpl ?? globalThis.fetch;
  const baseHeaders: Record<string, string> = {
    'User-Agent':
      config.userAgent ||
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    Referer: `${baseUrl}${GAMESKINBO_REFERER_PATH}`,
    Origin: baseUrl,
    'x-api-client': 'gameskinbo-web',
    Accept: 'application/json',
  };

  const executeHandshake = async (): Promise<ProviderLookupResult> => {
  try {
    // Step 1: Fetch CSRF token & cookie
    const csrfResp = await doFetch(`${baseUrl}${GAMESKINBO_CSRF_ENDPOINT}`, {
      method: 'GET',
      headers: baseHeaders,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    const csrfCheck = await safeReadJsonResponse(
      csrfResp,
      `${baseUrl}${GAMESKINBO_CSRF_ENDPOINT}`
    );
    if (!csrfCheck.ok) {
      return {
        ...csrfCheck,
        httpStatus: csrfCheck.status,
        latencyMs: Math.max(1, Date.now() - startedAt),
        endpointTested,
      };
    }
    const csrfToken = asCleanOptionalString(csrfCheck.json.csrfToken) || '';
    const cookieHeader = extractCookies(csrfResp);

    // Step 2: Acquire short-lived checker session token
    const sessionResp = await doFetch(`${baseUrl}${GAMESKINBO_SESSION_ENDPOINT}`, {
      method: 'POST',
      headers: {
        ...baseHeaders,
        'Content-Type': 'application/json',
        'x-csrf-token': csrfToken,
        ...(cookieHeader ? { cookie: cookieHeader } : {}),
      },
      body: JSON.stringify({ uid: cleanUid }),
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    const sessionCheck = await safeReadJsonResponse(
      sessionResp,
      `${baseUrl}${GAMESKINBO_SESSION_ENDPOINT}`
    );
    if (!sessionCheck.ok) {
      return {
        ...sessionCheck,
        httpStatus: sessionCheck.status,
        latencyMs: Math.max(1, Date.now() - startedAt),
        endpointTested,
      };
    }
    const checkerToken = asCleanOptionalString(sessionCheck.json.token);
    if (!checkerToken) {
      return {
        ok: false,
        status: 503,
        httpStatus: sessionResp.status,
        contentType: sessionCheck.contentType,
        latencyMs: Math.max(1, Date.now() - startedAt),
        endpointTested,
        error: 'فشل الحصول على رمز جلسة التحقق من GameSkinbo.',
        errorCode: 'PROVIDER_UNAVAILABLE',
        diagnosticDetail: 'Missing session token from /api/ff_id_checker/session.',
        upstreamOutage: true,
      };
    }

    // Step 3: Fetch real player profile
    const playerResp = await doFetch(endpointTested, {
      method: 'POST',
      headers: {
        ...baseHeaders,
        'Content-Type': 'application/json',
        'x-csrf-token': csrfToken,
        'x-ff-id-checker-token': checkerToken,
        ...(cookieHeader ? { cookie: cookieHeader } : {}),
      },
      body: JSON.stringify({ uid: cleanUid }),
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const playerCheck = await safeReadJsonResponse(playerResp, endpointTested);
    if (!playerCheck.ok) {
      return {
        ...playerCheck,
        httpStatus: playerCheck.status,
        latencyMs,
        endpointTested,
      };
    }

    const profile = mapGameskinboPayloadToProfile(
      playerCheck.json,
      cleanUid,
      region,
      config.name || 'GameSkinbo Web API'
    );
    if (!profile) {
      return {
        ok: false,
        status: 502,
        httpStatus: playerCheck.status,
        contentType: playerCheck.contentType,
        latencyMs,
        endpointTested,
        error: 'استجابة GameSkinbo لا تحتوي على اسم لاعب صالح.',
        errorCode: 'PROVIDER_UNAVAILABLE',
        diagnosticDetail: 'Missing player name in GameSkinbo HTTP 200 JSON payload.',
        upstreamOutage: true,
      };
    }

    if (!options.bypassCache && cacheTtlSeconds > 0) {
      if (gameskinboProfileCache.size > 500) {
        gameskinboProfileCache.clear();
      }
      gameskinboProfileCache.set(cacheKey, {
        profile,
        expiresAt: Date.now() + cacheTtlSeconds * 1000,
      });
    }

    return {
      ok: true,
      profile,
      httpStatus: playerCheck.status,
      contentType: playerCheck.contentType,
      latencyMs,
      endpointTested,
    };
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const errWithCode = err as { code?: string; cause?: { code?: string } };
    const isTimeout =
      err instanceof Error &&
      (err.name === 'TimeoutError' ||
        err.name === 'AbortError' ||
        errWithCode?.code === 'ETIMEDOUT' ||
        errWithCode?.cause?.code === 'ETIMEDOUT' ||
        errWithCode?.cause?.code === 'UND_ERR_CONNECT_TIMEOUT');
    const detail = sanitizeProviderErrorText(
      err instanceof Error ? err.message : 'Network error reaching GameSkinbo'
    );
    return {
      ok: false,
      status: isTimeout ? 504 : 503,
      httpStatus: isTimeout ? 504 : 503,
      contentType: 'none',
      latencyMs,
      endpointTested,
      error: isTimeout
        ? `انتهت مهلة الاتصال بمزود GameSkinbo (${timeoutMs}ms Timeout).`
        : `تعذّر الاتصال بمزود GameSkinbo: ${detail}`,
      errorCode: isTimeout ? 'TIMEOUT' : 'PROVIDER_UNAVAILABLE',
      diagnosticDetail: detail,
      upstreamOutage: true,
    };
  }
  };

  return runDeduplicatedLookup(
    `gameskinbo:${baseUrl}:${cleanUid}:${region}`,
    !options.fetchImpl && !options.bypassCache,
    executeHandshake
  );
}

export async function testGameskinboConnection(
  config: StoredApiProviderConfig,
  options: { testUid?: string; region?: ApiRegionCode; fetchImpl?: FetchLike } = {}
): Promise<ProviderDiagnosticsResult> {
  const testedAt = new Date().toISOString();
  const uid =
    options.testUid && /^\d{6,15}$/.test(options.testUid.trim())
      ? options.testUid.trim()
      : config.testUid || '1633864660';
  const region: ApiRegionCode =
    options.region ||
    (Array.isArray(config.supportedRegions) && config.supportedRegions[0]) ||
    'AUTO';

  const res = await lookupGameskinboAccount(uid, region, config, {
    fetchImpl: options.fetchImpl,
    bypassCache: true,
  });

  if (!res.ok) {
    const classified = classifyProviderHealthStatus({
      ok: false,
      httpStatus: res.httpStatus,
      latencyMs: res.latencyMs,
      errorCode: res.errorCode,
      error: res.error,
      contentType: res.contentType,
    });
    return {
      ok: false,
      status: 'error',
      healthStatus: classified.healthStatus,
      statusLabel:
        classified.healthStatus === 'timeout'
          ? 'Timeout'
          : classified.healthStatus === 'auth_failed'
          ? `Authentication Failed (${res.status})`
          : classified.healthStatus === 'invalid_response'
          ? 'Invalid Response'
          : `Server Error (${res.status})`,
      httpStatus: res.httpStatus,
      contentType: res.contentType,
      latencyMs: res.latencyMs,
      endpointTested: res.endpointTested,
      message: res.error,
      diagnosticDetail: res.diagnosticDetail,
      capabilities: [],
      testedAt,
    };
  }

  const okClass = classifyProviderHealthStatus({
    ok: true,
    httpStatus: res.httpStatus,
    latencyMs: res.latencyMs,
  });

  return {
    ok: true,
    status: 'ok',
    healthStatus: okClass.healthStatus,
    statusLabel: okClass.statusLabel,
    httpStatus: res.httpStatus,
    contentType: res.contentType,
    latencyMs: res.latencyMs,
    endpointTested: res.endpointTested,
    message: `تم الاتصال بنجاح بمزود ${config.name} والتحقق من بيانات اللاعب الحقيقية (${res.latencyMs}ms).`,
    diagnosticDetail: `Verified live player: ${res.profile.nickname} (${res.profile.accountRegion || region})`,
    capabilities: ['playerInfo', 'multiRegion', 'keyless'],
    validatedFields: ['nickname', 'level', 'likes', 'region'],
    sampleMappedFields: {
      uid: res.profile.uid,
      nickname: res.profile.nickname,
      level: res.profile.level ?? null,
      likes: res.profile.likes ?? null,
      region: res.profile.accountRegion ?? null,
      guild: res.profile.guildName ?? null,
    },
    testedAt,
  };
}
