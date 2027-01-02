import type {
  ApiRegionCode,
  FreeFireAccountProfile,
  LookupErrorCode,
  ProviderDiagnosticsResult,
} from '../../src/types/krypton.ts';
import type { StoredApiProviderConfig } from '../store.ts';
import {
  assertSafeExternalHttpsUrl,
  validateExternalHttpsUrlSyntax,
} from '../security.ts';
import type { FetchLike } from './nftoken-provider.ts';

/**
 * InfoFF Provider Adapter (Candidate integration for https://github.com/RamonMods/InfoFF)
 *
 * AUDIT NOTES (honest availability verification):
 * - As of audit date, https://github.com/RamonMods/InfoFF is NOT publicly indexed on GitHub
 *   and no verified live production endpoint or official response schema could be confirmed.
 * - Therefore, this adapter is strictly DISABLED by default (`enabled: false`, `status: 'disabled'`)
 *   and NEVER invents mock/fallback player data.
 * - An administrator may supply a verified HTTPS baseUrl and endpoint (via env vars
 *   INFOFF_API_BASE_URL / INFOFF_API_ENDPOINT or the Admin API Manager), test live connectivity,
 *   and enable it as an equal peer inside ProviderAggregationService.
 *
 * SEPARATE REFERENCE (NOT integrated / NOT executed):
 * - https://github.com/itsgoharrehman/freefire-like-api is tracked strictly as a separate
 *   reference. Automated likes endpoints are intentionally NOT integrated or executed here.
 */

export const INFOFF_PROVIDER_ID = 'infoff-provider';

const CACHE_MAX_ENTRIES = 200;
const infoffCache = new Map<string, { expiresAt: number; profile: FreeFireAccountProfile }>();

export function clearInfoFfCache(): void {
  infoffCache.clear();
}

function getCachedInfoFf(key: string): FreeFireAccountProfile | null {
  const hit = infoffCache.get(key);
  if (!hit) return null;
  if (Date.now() >= hit.expiresAt) {
    infoffCache.delete(key);
    return null;
  }
  return hit.profile;
}

function setCachedInfoFf(key: string, profile: FreeFireAccountProfile, ttlSeconds: number): void {
  const ttlMs = Math.max(30, Math.min(3600, ttlSeconds || 300)) * 1000;
  if (infoffCache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = infoffCache.keys().next().value;
    if (oldestKey) infoffCache.delete(oldestKey);
  }
  infoffCache.set(key, { expiresAt: Date.now() + ttlMs, profile });
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function pickString(obj: Record<string, unknown> | null, keys: string[]): string | undefined {
  if (!obj) return undefined;
  for (const key of keys) {
    const v = obj[key];
    if (typeof v === 'string') {
      const trimmed = v.trim();
      if (trimmed && trimmed.toLowerCase() !== 'none' && trimmed.toLowerCase() !== 'null') {
        return trimmed;
      }
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      return String(v);
    }
  }
  return undefined;
}

function pickNumber(obj: Record<string, unknown> | null, keys: string[]): number | undefined {
  if (!obj) return undefined;
  for (const key of keys) {
    const v = obj[key];
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (typeof v === 'string' && v.trim() !== '') {
      const parsed = Number(v.trim());
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return undefined;
}

function buildInfoFfUrl(
  baseUrl: string,
  endpoint: string,
  uid: string,
  region: ApiRegionCode,
  cfg?: Partial<StoredApiProviderConfig>
): string {
  const cleanBase = baseUrl.trim().replace(/\/+$/, '');
  const rawEndpoint = (endpoint || '/api/info').trim();
  const resolvedEndpoint = rawEndpoint
    .replace(/\{\{uid\}\}|\{uid\}/gi, encodeURIComponent(uid))
    .replace(/\{\{region\}\}|\{region\}/gi, region === 'AUTO' ? '' : encodeURIComponent(region));

  const path = resolvedEndpoint.startsWith('/') ? resolvedEndpoint : `/${resolvedEndpoint}`;
  const url = new URL(`${cleanBase}${path}`);
  const uidParam = cfg?.requestParams?.uidParam?.trim() || 'uid';
  const regionParam = cfg?.requestParams?.regionParam?.trim() ?? 'region';

  const uidAlreadyInPath = /\{\{uid\}\}|\{uid\}/i.test(rawEndpoint);
  if (!uidAlreadyInPath && uidParam && !url.searchParams.has(uidParam)) {
    url.searchParams.set(uidParam, uid);
  }
  // Never assume ME for AUTO; only send region param when caller provides a concrete region.
  const regionAlreadyInPath = /\{\{region\}\}|\{region\}/i.test(rawEndpoint);
  if (
    !regionAlreadyInPath &&
    regionParam &&
    region &&
    region !== 'AUTO' &&
    !url.searchParams.has(regionParam)
  ) {
    url.searchParams.set(regionParam, region);
  }
  return url.toString();
}

function extractRootCandidate(payload: unknown): {
  root: Record<string, unknown> | null;
  basic: Record<string, unknown> | null;
  clan: Record<string, unknown> | null;
  social: Record<string, unknown> | null;
} {
  const top = asRecord(payload);
  if (!top) return { root: null, basic: null, clan: null, social: null };

  const wrapped =
    asRecord(top.data) ||
    asRecord(top.profile) ||
    asRecord(top.player) ||
    asRecord(top.player_info) ||
    asRecord(top.result) ||
    asRecord(top.accountInfo) ||
    top;

  const basic =
    asRecord(wrapped.basicInfo) ||
    asRecord(wrapped.basic_info) ||
    asRecord(wrapped.player) ||
    asRecord(wrapped.account) ||
    asRecord(wrapped.profile) ||
    wrapped;

  const clan =
    asRecord(wrapped.clanBasicInfo) ||
    asRecord(wrapped.clan_info) ||
    asRecord(wrapped.guild) ||
    asRecord(basic.guild) ||
    null;

  const social =
    asRecord(wrapped.socialInfo) ||
    asRecord(wrapped.social_info) ||
    asRecord(wrapped.profileInfo) ||
    null;

  return { root: wrapped, basic, clan, social };
}

/**
 * Pure non-destructive mapper for InfoFF JSON responses into FreeFireAccountProfile.
 * Missing fields remain undefined/null — NEVER fabricated.
 */
export function normalizeInfoFfResponse(
  payload: unknown,
  expectedUid: string,
  requestedRegion: ApiRegionCode,
  providerName = 'InfoFF'
): { ok: true; profile: FreeFireAccountProfile } | { ok: false; reason: string } {
  const { root, basic, clan, social } = extractRootCandidate(payload);
  if (!root || !basic) {
    return { ok: false, reason: 'EMPTY_OR_INVALID_OBJECT' };
  }

  const uid =
    pickString(basic, ['uid', 'accountId', 'account_id', 'player_id', 'id']) ||
    pickString(root, ['uid', 'accountId', 'account_id', 'id']) ||
    expectedUid;

  const nickname =
    pickString(basic, ['nickname', 'nick', 'name', 'player_name', 'username']) ||
    pickString(root, ['nickname', 'nick', 'name', 'player_name']);

  const level =
    pickNumber(basic, ['level', 'lvl', 'accountLevel', 'account_level']) ??
    pickNumber(root, ['level', 'lvl']);

  const likes =
    pickNumber(basic, ['likes', 'liked', 'like', 'totalLikes', 'total_likes']) ??
    pickNumber(root, ['likes', 'liked', 'like']);

  const rawRegion =
    pickString(basic, ['region', 'server', 'accountRegion', 'account_region']) ||
    pickString(root, ['region', 'server', 'accountRegion']);
  const normalizedRegion = rawRegion ? rawRegion.trim().toUpperCase() : undefined;

  const brRank =
    pickString(basic, ['br_rank', 'brRank', 'rank']) || pickString(root, ['br_rank', 'brRank', 'rank']);
  const csRank =
    pickString(basic, ['cs_rank', 'csRank']) || pickString(root, ['cs_rank', 'csRank']);
  const guildName =
    pickString(clan, ['clanName', 'guild_name', 'guildName', 'name']) ||
    pickString(basic, ['guild_name', 'guildName', 'clanName']) ||
    pickString(root, ['guild_name', 'guildName', 'clanName']);
  const guildId =
    pickString(clan, ['clanId', 'guild_id', 'guildId', 'id']) ||
    pickString(basic, ['guild_id', 'guildId', 'clanId']);
  const guildLevel =
    pickNumber(clan, ['clanLevel', 'guild_level', 'guildLevel', 'level']) ??
    pickNumber(basic, ['guild_level', 'guildLevel']);
  const guildMembers =
    pickNumber(clan, ['memberNum', 'guild_members', 'guildMembers', 'members']) ??
    pickNumber(basic, ['guild_members', 'guildMembers']);
  const signature =
    pickString(social, ['signature', 'bio']) ||
    pickString(basic, ['signature', 'bio']) ||
    pickString(root, ['signature', 'bio']);
  const avatarUrl =
    pickString(basic, ['avatarUrl', 'avatar_url', 'avatar']) ||
    pickString(root, ['avatarUrl', 'avatar_url']);
  const bannerUrl =
    pickString(basic, ['bannerUrl', 'banner_url', 'banner']) ||
    pickString(root, ['bannerUrl', 'banner_url']);
  const accountCreatedAt =
    pickString(basic, ['createdAt', 'created_at', 'createAt', 'accountCreatedAt']) ||
    pickString(root, ['createdAt', 'created_at']);
  const lastLogin =
    pickString(basic, ['lastLogin', 'last_login', 'lastLoginAt', 'last_login_at']) ||
    pickString(root, ['lastLogin', 'last_login']);

  const hasVerifiedIdentity = Boolean(
    nickname ||
      (typeof level === 'number' && level > 0) ||
      (typeof likes === 'number' && likes > 0) ||
      guildName ||
      brRank ||
      csRank
  );
  if (!hasVerifiedIdentity) {
    return {
      ok: false,
      reason: 'EMPTY_PLAYER_DATA: Response contained no verifiable player identity fields.',
    };
  }

  const profile: FreeFireAccountProfile = {
    uid: /^\d{6,12}$/.test(uid) ? uid : expectedUid,
    nickname: nickname || '',
    level: typeof level === 'number' && level >= 0 ? level : null,
    likes: typeof likes === 'number' && likes >= 0 ? likes : null,
    region: (normalizedRegion || (requestedRegion !== 'AUTO' ? requestedRegion : 'AUTO')) as ApiRegionCode,
    ...(normalizedRegion && normalizedRegion !== 'AUTO' ? { accountRegion: normalizedRegion } : {}),
    ...(brRank ? { brRank } : {}),
    ...(csRank ? { csRank } : {}),
    ...(guildName ? { guildName } : {}),
    ...(guildId ? { guildId } : {}),
    ...(guildLevel !== undefined ? { guildLevel } : {}),
    ...(guildMembers !== undefined ? { guildMembers } : {}),
    ...(signature ? { signature } : {}),
    ...(avatarUrl && /^https:\/\//i.test(avatarUrl) ? { avatarUrl } : {}),
    ...(bannerUrl && /^https:\/\//i.test(bannerUrl) ? { bannerUrl } : {}),
    ...(accountCreatedAt ? { accountCreatedAt } : {}),
    ...(lastLogin ? { lastLogin } : {}),
    banStatus: 'Unknown',
    dataSource: 'live-api',
    checkedAt: new Date().toISOString(),
    providerName,
    providerStatus: 'ok',
  };

  return { ok: true, profile };
}

function mapHttpStatusToErrorCode(status: number): LookupErrorCode {
  if (status === 404) return 'ACCOUNT_NOT_FOUND';
  if (status === 504) return 'TIMEOUT';
  return 'PROVIDER_UNAVAILABLE';
}

export async function lookupInfoFfAccount(
  uid: string,
  region: ApiRegionCode,
  cfg: StoredApiProviderConfig,
  options: {
    fetchImpl?: FetchLike;
    bypassCache?: boolean;
    timeoutMs?: number;
  } = {}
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
      error: string;
      errorCode: LookupErrorCode;
      upstreamOutage: boolean;
      latencyMs: number;
      contentType: string;
      endpointTested: string;
      diagnosticDetail: string;
    }
> {
  const cleanUid = String(uid || '').trim();
  const cleanRegion = String(region || 'AUTO').trim().toUpperCase() as ApiRegionCode;
  const startedAt = Date.now();
  const baseUrl = (cfg.baseUrl || '').trim();
  const endpoint = (cfg.endpoint || '/api/info').trim();

  if (!baseUrl) {
    return {
      ok: false,
      status: 503,
      httpStatus: 0,
      error: 'لم يتم ضبط عنوان مزوّد InfoFF بعد.',
      errorCode: 'PROVIDER_UNAVAILABLE',
      upstreamOutage: false,
      latencyMs: 0,
      contentType: 'none',
      endpointTested: endpoint,
      diagnosticDetail: 'INFOFF_UNCONFIGURED: Base URL is empty.',
    };
  }

  let endpointTested: string;
  try {
    endpointTested = buildInfoFfUrl(baseUrl, endpoint, cleanUid, cleanRegion, cfg);
  } catch (err) {
    return {
      ok: false,
      status: 400,
      httpStatus: 0,
      error: 'رابط مزوّد InfoFF غير صالح.',
      errorCode: 'PROVIDER_UNAVAILABLE',
      upstreamOutage: false,
      latencyMs: 0,
      contentType: 'none',
      endpointTested: `${baseUrl}${endpoint}`,
      diagnosticDetail: err instanceof Error ? err.message : 'INVALID_URL',
    };
  }

  const syntaxCheck = validateExternalHttpsUrlSyntax(endpointTested);
  if (!syntaxCheck.valid) {
    return {
      ok: false,
      status: 400,
      httpStatus: 0,
      error: 'رابط مزوّد InfoFF مرفوض لأسباب أمنية (HTTPS مطلوب).',
      errorCode: 'PROVIDER_UNAVAILABLE',
      upstreamOutage: false,
      latencyMs: 0,
      contentType: 'none',
      endpointTested,
      diagnosticDetail: `URL_POLICY_REJECTED: ${syntaxCheck.error}`,
    };
  }

  if (!options.fetchImpl) {
    const ssrf = await assertSafeExternalHttpsUrl(endpointTested);
    if (!ssrf.valid) {
      return {
        ok: false,
        status: 400,
        httpStatus: 0,
        error: 'تم رفض عنوان مزوّد InfoFF بواسطة حماية SSRF.',
        errorCode: 'PROVIDER_UNAVAILABLE',
        upstreamOutage: false,
        latencyMs: Math.max(1, Date.now() - startedAt),
        contentType: 'none',
        endpointTested,
        diagnosticDetail: `SSRF_BLOCKED: ${ssrf.error || 'Blocked host'}`,
      };
    }
  }

  const cacheKey = `${cleanUid}:${cleanRegion}:${endpointTested}`;
  if (!options.bypassCache && !options.fetchImpl) {
    const cached = getCachedInfoFf(cacheKey);
    if (cached) {
      return {
        ok: true,
        profile: cached,
        httpStatus: 200,
        contentType: 'application/json',
        latencyMs: Math.max(1, Date.now() - startedAt),
        endpointTested,
      };
    }
  }

  const fetchFn: FetchLike = options.fetchImpl ?? (globalThis.fetch as FetchLike);
  const timeoutMs = Math.max(1000, Math.min(20000, options.timeoutMs || cfg.timeoutMs || 8000));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchFn(endpointTested, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        ...(cfg.headers || {}),
      },
      signal: controller.signal,
    });
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const contentType = (response.headers.get('content-type') || '').toLowerCase();

    if (!response.ok) {
      const status = response.status;
      return {
        ok: false,
        status,
        httpStatus: status,
        error:
          status === 404
            ? 'لم يتم العثور على الحساب عبر مزوّد InfoFF.'
            : `أرجع مزوّد InfoFF حالة HTTP ${status}.`,
        errorCode: mapHttpStatusToErrorCode(status),
        upstreamOutage: status === 429 || status >= 500 || status === 401 || status === 403,
        latencyMs,
        contentType: contentType || 'unknown',
        endpointTested,
        diagnosticDetail: `HTTP_${status}`,
      };
    }

    const rawText = await response.text();
    if (!rawText || !rawText.trim()) {
      return {
        ok: false,
        status: 502,
        httpStatus: response.status,
        error: 'أرجع مزوّد InfoFF استجابة فارغة.',
        errorCode: 'PROVIDER_UNAVAILABLE',
        upstreamOutage: true,
        latencyMs,
        contentType: contentType || 'empty',
        endpointTested,
        diagnosticDetail: 'EMPTY_BODY',
      };
    }

    if (
      contentType.includes('text/html') ||
      rawText.trimStart().startsWith('<!doctype') ||
      rawText.trimStart().startsWith('<html')
    ) {
      return {
        ok: false,
        status: 502,
        httpStatus: response.status,
        error: 'أرجع مزوّد InfoFF صفحة HTML بدلاً من JSON.',
        errorCode: 'PROVIDER_UNAVAILABLE',
        upstreamOutage: true,
        latencyMs,
        contentType: contentType || 'text/html',
        endpointTested,
        diagnosticDetail: 'HTML_INSTEAD_OF_JSON',
      };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return {
        ok: false,
        status: 502,
        httpStatus: response.status,
        error: 'استجابة JSON غير صالحة من مزوّد InfoFF.',
        errorCode: 'PROVIDER_UNAVAILABLE',
        upstreamOutage: true,
        latencyMs,
        contentType: contentType || 'invalid-json',
        endpointTested,
        diagnosticDetail: 'INVALID_JSON',
      };
    }

    const mapped = normalizeInfoFfResponse(parsed, cleanUid, cleanRegion, cfg.name || 'InfoFF');
    if (mapped.ok === false) {
      return {
        ok: false,
        status: 422,
        httpStatus: response.status,
        error: 'استجابة مزوّد InfoFF لا تحتوي على بيانات لاعب صالحة.',
        errorCode: 'PROVIDER_UNAVAILABLE',
        upstreamOutage: true,
        latencyMs,
        contentType: contentType || 'application/json',
        endpointTested,
        diagnosticDetail: mapped.reason,
      };
    }

    if (!options.bypassCache && !options.fetchImpl) {
      setCachedInfoFf(cacheKey, mapped.profile, cfg.cacheTtlSeconds || 300);
    }

    return {
      ok: true,
      profile: mapped.profile,
      httpStatus: response.status,
      contentType: contentType || 'application/json',
      latencyMs,
      endpointTested,
    };
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const isTimeout =
      (err as { name?: string })?.name === 'AbortError' ||
      (err as { name?: string })?.name === 'TimeoutError';
    return {
      ok: false,
      status: isTimeout ? 504 : 503,
      httpStatus: isTimeout ? 504 : 0,
      error: isTimeout
        ? 'انتهت مهلة الاتصال بمزوّد InfoFF (Timeout).'
        : 'تعذر الاتصال بمزوّد InfoFF.',
      errorCode: isTimeout ? 'TIMEOUT' : 'PROVIDER_UNAVAILABLE',
      upstreamOutage: true,
      latencyMs,
      contentType: 'none',
      endpointTested,
      diagnosticDetail: err instanceof Error ? err.message : 'NETWORK_ERROR',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function testInfoFfConnection(
  cfg: StoredApiProviderConfig,
  options: { fetchImpl?: FetchLike; testUid?: string; region?: ApiRegionCode } = {}
): Promise<ProviderDiagnosticsResult> {
  const uid = (options.testUid || cfg.testUid || '1633864660').trim();
  const region = (options.region || 'AUTO') as ApiRegionCode;
  const res = await lookupInfoFfAccount(uid, region, cfg, {
    fetchImpl: options.fetchImpl,
    bypassCache: true,
    timeoutMs: cfg.timeoutMs || 8000,
  });

  const emptyExtraction = {
    uid: { extracted: false, value: null, path: 'uid' },
    nickname: { extracted: false, value: null, path: 'nickname' },
    region: { extracted: false, value: null, path: 'region' },
    level: { extracted: false, value: null, path: 'level' },
    likes: { extracted: false, value: null, path: 'likes' },
  };

  if (res.ok) {
    const p = res.profile;
    const extractionStatus = {
      uid: { extracted: Boolean(p.uid), value: p.uid || null, path: 'uid' },
      nickname: { extracted: Boolean(p.nickname), value: p.nickname || null, path: 'nickname' },
      region: {
        extracted: Boolean(p.accountRegion || (p.region && p.region !== 'AUTO')),
        value: p.accountRegion || (p.region && p.region !== 'AUTO' ? p.region : null),
        path: 'region',
      },
      level: {
        extracted: p.level !== null && p.level !== undefined,
        value: p.level ?? null,
        path: 'level',
      },
      likes: {
        extracted: p.likes !== null && p.likes !== undefined,
        value: p.likes ?? null,
        path: 'likes',
      },
    };
    const validatedFields = Object.entries(extractionStatus)
      .filter(([, item]) => item.extracted)
      .map(([k]) => k);
    const missingFields = Object.entries(extractionStatus)
      .filter(([, item]) => !item.extracted)
      .map(([k]) => k);

    return {
      ok: true,
      status: missingFields.length === 0 ? 'ok' : 'degraded',
      statusLabel: missingFields.length === 0 ? 'OK' : 'Partial',
      httpStatus: res.httpStatus,
      contentType: res.contentType,
      latencyMs: res.latencyMs,
      endpointTested: res.endpointTested,
      message:
        missingFields.length === 0
          ? 'InfoFF responded with valid player data.'
          : `InfoFF responded with partial player data (missing: ${missingFields.join(', ')}).`,
      connectionStatus: 'connected',
      authStatus: 'not_required',
      jsonParsingOk: true,
      extractionStatus,
      missingFields,
      validatedFields,
      sampleMappedFields: {
        uid: p.uid || null,
        nickname: p.nickname || null,
        region: p.accountRegion || (p.region !== 'AUTO' ? p.region : null),
        level: p.level ?? null,
        likes: p.likes ?? null,
      },
      healthStatus: missingFields.length === 0 ? 'healthy' : 'connected',
      testedAt: new Date().toISOString(),
    };
  }

  return {
    ok: false,
    status: 'error',
    statusLabel: res.errorCode === 'TIMEOUT' ? 'Timeout' : `Error (${res.httpStatus || 0})`,
    httpStatus: res.httpStatus,
    contentType: res.contentType,
    latencyMs: res.latencyMs,
    endpointTested: res.endpointTested,
    message: res.error,
    diagnosticDetail: res.diagnosticDetail,
    errorCode: res.errorCode,
    connectionStatus:
      res.errorCode === 'TIMEOUT'
        ? 'timeout'
        : res.httpStatus > 0
        ? 'connected'
        : 'failed',
    authStatus:
      res.httpStatus === 401 || res.httpStatus === 403 ? 'failed' : 'not_required',
    jsonParsingOk:
      res.diagnosticDetail !== 'INVALID_JSON' &&
      res.diagnosticDetail !== 'HTML_INSTEAD_OF_JSON',
    extractionStatus: emptyExtraction,
    missingFields: ['uid', 'nickname', 'region', 'level', 'likes'],
    healthStatus:
      res.errorCode === 'TIMEOUT'
        ? 'timeout'
        : res.httpStatus === 401 || res.httpStatus === 403
        ? 'auth_failed'
        : res.diagnosticDetail === 'INVALID_JSON' ||
          res.diagnosticDetail === 'HTML_INSTEAD_OF_JSON'
        ? 'invalid_response'
        : 'server_error',
    testedAt: new Date().toISOString(),
  };
}
