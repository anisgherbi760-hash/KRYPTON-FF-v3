import type {
  PubgAccountProfile,
  PubgClanInfo,
  PubgProviderDiagnosticsResult,
  PubgRegionCode,
  PubgStatistics,
} from '../../src/types/krypton.ts';
import { decryptSecret } from '../crypto.ts';
import {
  assertSafeExternalHttpsUrl,
  validateExternalHttpsUrlSyntax,
} from '../security.ts';
import type { StoredPubgProviderConfig } from '../store.ts';
import type { FetchLike } from './nftoken-provider.ts';

interface CachedPubgEntry {
  profile: PubgAccountProfile;
  expiresAt: number;
}

const pubgProfileCache = new Map<string, CachedPubgEntry>();
const pubgProviderRateBuckets = new Map<string, number[]>();

export function clearPubgProviderCache(providerId?: string): void {
  if (!providerId) {
    pubgProfileCache.clear();
    return;
  }
  const prefix = `${providerId}:`;
  for (const key of pubgProfileCache.keys()) {
    if (key.startsWith(prefix)) {
      pubgProfileCache.delete(key);
    }
  }
}

export function resetPubgRateLimiterForTests(): void {
  pubgProviderRateBuckets.clear();
}

function checkPerProviderRateLimit(
  providerId: string,
  limitPerMinute: number
): boolean {
  const max = Math.max(1, Math.min(300, limitPerMinute || 30));
  const now = Date.now();
  const windowStart = now - 60_000;
  const timestamps = (pubgProviderRateBuckets.get(providerId) || []).filter(
    (t) => t > windowStart
  );
  if (timestamps.length >= max) {
    pubgProviderRateBuckets.set(providerId, timestamps);
    return false;
  }
  timestamps.push(now);
  pubgProviderRateBuckets.set(providerId, timestamps);
  return true;
}

export function validatePubgProviderBaseUrl(
  rawUrl: string
): { valid: true; normalizedUrl: string; origin: string } | { valid: false; error: string } {
  const check = validateExternalHttpsUrlSyntax(rawUrl);
  if (!check.valid) return check;
  return {
    valid: true,
    normalizedUrl: check.normalizedBase,
    origin: check.url.origin,
  };
}

export async function assertSafePubgProviderUrl(
  rawUrl: string
): Promise<{ valid: true; normalizedBase: string } | { valid: false; error: string }> {
  const check = await assertSafeExternalHttpsUrl(rawUrl);
  if (!check.valid) return check;
  return {
    valid: true,
    normalizedBase: check.normalizedBase,
  };
}

export function validatePubgProviderEndpoint(
  rawEndpoint: string
): { valid: true; normalizedEndpoint: string } | { valid: false; error: string } {
  const trimmed = String(rawEndpoint || '').trim();
  if (!trimmed) {
    return { valid: true, normalizedEndpoint: '/' };
  }
  if (/[\r\n\0]/.test(trimmed)) {
    return {
      valid: false,
      error: 'API Endpoint contains invalid control characters.',
    };
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) || trimmed.startsWith('//')) {
    return {
      valid: false,
      error: 'API Endpoint must be a relative path (e.g. /pubg/player).',
    };
  }
  if (trimmed.includes('..')) {
    return {
      valid: false,
      error: 'API Endpoint must not contain path traversal (..).',
    };
  }
  return {
    valid: true,
    normalizedEndpoint: trimmed.startsWith('/') ? trimmed : `/${trimmed}`,
  };
}

function sanitizeEndpointForDisplay(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return 'invalid-endpoint';
  }
}

function redactSecretStrings(text: string, secret?: string | null): string {
  let clean = text;
  if (secret && secret.length >= 4) {
    clean = clean.split(secret).join('[REDACTED]');
  }
  return clean
    .replace(/Bearer\s+\S+/gi, 'Bearer [REDACTED]')
    .replace(/([?&](?:api[_-]?key|token|key|secret|auth)=)[^&\s]+/gi, '$1[REDACTED]');
}

const FORBIDDEN_PATH_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);

export function extractPubgJsonByPath(obj: unknown, dotPath?: string | null): unknown {
  if (!dotPath || !dotPath.trim()) return obj;
  const segments = dotPath
    .trim()
    .split('.')
    .map((s) => s.trim())
    .filter(Boolean);
  let cur: unknown = obj;
  for (const seg of segments) {
    if (FORBIDDEN_PATH_SEGMENTS.has(seg)) return undefined;
    if (cur === null || cur === undefined) return undefined;
    if (Array.isArray(cur)) {
      const idx = Number(seg);
      if (!Number.isInteger(idx) || idx < 0 || idx >= cur.length) return undefined;
      cur = cur[idx];
      continue;
    }
    if (typeof cur === 'object') {
      cur = (cur as Record<string, unknown>)[seg];
      continue;
    }
    return undefined;
  }
  return cur;
}

function asNonEmptyString(val: unknown): string | undefined {
  if (typeof val === 'string') {
    const t = val.trim();
    return t || undefined;
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    return String(val);
  }
  return undefined;
}

function asNumberOrUndefined(val: unknown): number | undefined {
  if (val === null || val === undefined || String(val).trim() === '') return undefined;
  const normalized = typeof val === 'string' ? val.replace(/%/g, '').trim() : val;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : undefined;
}

function resolvePubgProviderSecret(config: StoredPubgProviderConfig): string | null {
  if (typeof config.apiKey === 'string' && config.apiKey.trim()) {
    return config.apiKey.trim();
  }
  if (typeof config.encryptedApiKey === 'string' && config.encryptedApiKey.trim()) {
    return decryptSecret(config.encryptedApiKey);
  }
  return null;
}

function buildOutgoingPubgRequest(
  config: StoredPubgProviderConfig,
  uid: string,
  region: PubgRegionCode
): {
  url: string;
  method: 'GET' | 'POST';
  headers: Record<string, string>;
  body?: string;
  secretUsed: string | null;
} {
  const baseNormalized = config.baseUrl.trim().replace(/\/+$/, '');
  const epCheck = validatePubgProviderEndpoint(config.endpoint || '/');
  const epPath = epCheck.valid ? epCheck.normalizedEndpoint : '/';
  const targetUrl = new URL(`${baseNormalized}${epPath}`);

  const uidParamName = config.requestParams?.uidParam?.trim() || 'uid';
  const regionParamName = config.requestParams?.regionParam?.trim() || '';
  const extraParams = config.requestParams?.extraParams || {};

  const method: 'GET' | 'POST' = config.httpMethod === 'POST' ? 'POST' : 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'KRYPTON-PUBG-Checker/1.0',
    ...(config.headers || {}),
  };

  const secret = resolvePubgProviderSecret(config);
  const authType = config.authType || 'none';
  const authParamName = (config.authParamName || '').trim();

  if (authType === 'bearer' && secret) {
    headers.Authorization = `Bearer ${secret}`;
  } else if (authType === 'header' && secret) {
    const headerName = authParamName || 'X-API-Key';
    if (!/[\r\n\0]/.test(headerName)) {
      headers[headerName] = secret;
    }
  } else if (authType === 'query' && secret) {
    const qName = authParamName || 'apikey';
    targetUrl.searchParams.set(qName, secret);
  }

  let body: string | undefined;
  if (method === 'POST') {
    headers['Content-Type'] = 'application/json';
    const payload: Record<string, string> = {
      ...extraParams,
      [uidParamName]: uid,
    };
    if (regionParamName && region !== 'AUTO') {
      payload[regionParamName] = region;
    }
    body = JSON.stringify(payload);
  } else {
    for (const [k, v] of Object.entries(extraParams)) {
      targetUrl.searchParams.set(k, v);
    }
    targetUrl.searchParams.set(uidParamName, uid);
    if (regionParamName && region !== 'AUTO') {
      targetUrl.searchParams.set(regionParamName, region);
    }
  }

  return {
    url: targetUrl.toString(),
    method,
    headers,
    body,
    secretUsed: secret,
  };
}

async function fetchPubgJsonWithGuard(
  reqSpec: {
    url: string;
    method: 'GET' | 'POST';
    headers: Record<string, string>;
    body?: string;
    secretUsed: string | null;
  },
  timeoutMs: number,
  fetchImpl?: FetchLike
): Promise<
  | {
      ok: true;
      status: number;
      contentType: string;
      latencyMs: number;
      endpointTested: string;
      json: unknown;
    }
  | {
      ok: false;
      status: number;
      contentType: string;
      latencyMs: number;
      endpointTested: string;
      error: string;
      diagnosticDetail: string;
    }
> {
  const startedAt = Date.now();
  const safeEndpoint = sanitizeEndpointForDisplay(reqSpec.url);
  const effectiveTimeout = Math.min(Math.max(timeoutMs || 8000, 300), 30_000);
  const doFetch = fetchImpl ?? globalThis.fetch;

  let currentUrl = reqSpec.url;
  const maxBytes = 1024 * 1024;

  try {
    for (let hop = 0; hop <= 2; hop += 1) {
      if (!fetchImpl) {
        const ssrf = await assertSafeExternalHttpsUrl(currentUrl);
        if (!ssrf.valid) {
          return {
            ok: false,
            status: 400,
            contentType: 'none',
            latencyMs: Math.max(1, Date.now() - startedAt),
            endpointTested: safeEndpoint,
            error: ssrf.error,
            diagnosticDetail: ssrf.error,
          };
        }
      }

      const response = await doFetch(currentUrl, {
        method: reqSpec.method,
        headers: reqSpec.headers,
        body: reqSpec.method === 'POST' ? reqSpec.body : undefined,
        redirect: 'manual',
        signal: AbortSignal.timeout(effectiveTimeout),
      });

      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const loc = response.headers.get('location');
        if (!loc || hop === 2) {
          return {
            ok: false,
            status: 502,
            contentType: 'none',
            latencyMs: Math.max(1, Date.now() - startedAt),
            endpointTested: safeEndpoint,
            error: 'تم حظر إعادة التوجيه المتكررة من مزود PUBG API.',
            diagnosticDetail: 'Excessive HTTP redirects from PUBG API provider.',
          };
        }
        const nextUrl = new URL(loc, currentUrl);
        if (!fetchImpl) {
          const hopCheck = await assertSafeExternalHttpsUrl(nextUrl.toString());
          if (!hopCheck.valid) {
            return {
              ok: false,
              status: 403,
              contentType: 'none',
              latencyMs: Math.max(1, Date.now() - startedAt),
              endpointTested: safeEndpoint,
              error: hopCheck.error,
              diagnosticDetail: `Redirect SSRF block: ${hopCheck.error}`,
            };
          }
        }
        currentUrl = nextUrl.toString();
        continue;
      }

      const latencyMs = Math.max(1, Date.now() - startedAt);
      const rawCt = response.headers.get('content-type') || '';
      const contentType = rawCt.split(';')[0].trim().toLowerCase() || 'missing';

      const clHeader = response.headers.get('content-length');
      if (clHeader && Number(clHeader) > maxBytes) {
        return {
          ok: false,
          status: 502,
          contentType,
          latencyMs,
          endpointTested: safeEndpoint,
          error: 'تجاوزت استجابة PUBG API الحجم الأقصى المسموح به.',
          diagnosticDetail: 'PUBG API response exceeded 1MB limit.',
        };
      }

      const bodyBuffer = Buffer.from(await response.arrayBuffer());
      if (bodyBuffer.byteLength > maxBytes) {
        return {
          ok: false,
          status: 502,
          contentType,
          latencyMs,
          endpointTested: safeEndpoint,
          error: 'تجاوزت استجابة PUBG API الحجم الأقصى المسموح به.',
          diagnosticDetail: 'PUBG API response exceeded 1MB limit.',
        };
      }

      const bodyText = bodyBuffer.toString('utf8').trim();
      const looksLikeHtml =
        contentType.includes('text/html') ||
        contentType.includes('application/xhtml') ||
        /^<!doctype\s+html/i.test(bodyText) ||
        /^<(html|head|body|title|h1|div|!--)/i.test(bodyText);

      if (looksLikeHtml) {
        const statusOut = response.status >= 400 ? response.status : 502;
        return {
          ok: false,
          status: statusOut,
          contentType,
          latencyMs,
          endpointTested: safeEndpoint,
          error: `أعاد مزود PUBG API صفحة HTML بدلاً من JSON (HTTP ${response.status}).`,
          diagnosticDetail: `Expected application/json from ${safeEndpoint}, received HTML (${contentType}).`,
        };
      }

      // Strictly require JSON Content-Type header (application/json or *+json)
      const isStrictJsonCt =
        contentType === 'application/json' || contentType.endsWith('+json');

      if (!isStrictJsonCt) {
        const statusOut = response.status >= 400 ? response.status : 502;
        return {
          ok: false,
          status: statusOut,
          contentType,
          latencyMs,
          endpointTested: safeEndpoint,
          error: `نوع المحتوى المُرجع من PUBG API ليس JSON (${contentType}).`,
          diagnosticDetail: `Strict JSON check failed: got Content-Type "${contentType}" [HTTP ${response.status}].`,
        };
      }

      if (!bodyText) {
        const statusOut = response.status >= 400 ? response.status : 502;
        return {
          ok: false,
          status: statusOut,
          contentType,
          latencyMs,
          endpointTested: safeEndpoint,
          error: `أعاد مزود PUBG API استجابة فارغة (HTTP ${response.status}).`,
          diagnosticDetail: `Empty JSON body [HTTP ${response.status}].`,
        };
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(bodyText);
      } catch {
        const statusOut = response.status >= 400 ? response.status : 502;
        return {
          ok: false,
          status: statusOut,
          contentType,
          latencyMs,
          endpointTested: safeEndpoint,
          error: `أعاد مزود PUBG API بيانات JSON غير صالحة (HTTP ${response.status}).`,
          diagnosticDetail: `Invalid JSON payload [HTTP ${response.status}].`,
        };
      }

      if (!parsed || typeof parsed !== 'object') {
        const statusOut = response.status >= 400 ? response.status : 502;
        return {
          ok: false,
          status: statusOut,
          contentType,
          latencyMs,
          endpointTested: safeEndpoint,
          error: `هيكل JSON المرجع من PUBG API غير متوافق (HTTP ${response.status}).`,
          diagnosticDetail: `Expected JSON object [HTTP ${response.status}].`,
        };
      }

      if (!response.ok) {
        const obj = parsed as Record<string, unknown>;
        const upstreamMsg = redactSecretStrings(
          asNonEmptyString(obj.error) ||
            asNonEmptyString(obj.message) ||
            asNonEmptyString(obj.detail) ||
            `HTTP ${response.status}`,
          reqSpec.secretUsed
        );
        const isNotFound = response.status === 404;
        const isAuthFail = response.status === 401 || response.status === 403;
        return {
          ok: false,
          status: response.status,
          contentType,
          latencyMs,
          endpointTested: safeEndpoint,
          error: isAuthFail
            ? `فشل التحقق من مفتاح PUBG API للمزود (HTTP ${response.status}): ${upstreamMsg}`
            : isNotFound
            ? `لم يتم العثور على حساب PUBG لهذا المعرّف (404): ${upstreamMsg}`
            : `خطأ من مزود PUBG API (HTTP ${response.status}): ${upstreamMsg}`,
          diagnosticDetail: `HTTP ${response.status} from ${safeEndpoint}: ${upstreamMsg}`,
        };
      }

      return {
        ok: true,
        status: response.status,
        contentType,
        latencyMs,
        endpointTested: safeEndpoint,
        json: parsed,
      };
    }

    return {
      ok: false,
      status: 502,
      contentType: 'none',
      latencyMs: Math.max(1, Date.now() - startedAt),
      endpointTested: safeEndpoint,
      error: 'حلقة إعادة توجيه غير منتهية من مزود PUBG API.',
      diagnosticDetail: 'Redirect loop blocked.',
    };
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const isTimeout =
      err instanceof Error &&
      (err.name === 'TimeoutError' || err.name === 'AbortError');
    const detail = redactSecretStrings(
      err instanceof Error ? err.message : 'Network error',
      reqSpec.secretUsed
    );
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      contentType: 'none',
      latencyMs,
      endpointTested: safeEndpoint,
      error: isTimeout
        ? `انتهت مهلة الاتصال بمزود PUBG API (${effectiveTimeout}ms).`
        : `تعذّر الاتصال بمزود PUBG API: ${detail}`,
      diagnosticDetail: detail,
    };
  }
}

function mapPubgJsonToProfile(
  rawJson: unknown,
  uid: string,
  requestedRegion: PubgRegionCode,
  config: StoredPubgProviderConfig
):
  | {
      ok: true;
      profile: PubgAccountProfile;
      validatedFields: string[];
      sampleMappedFields: Record<string, string | number | null>;
    }
  | { ok: false; error: string; diagnosticDetail: string } {
  const mapping = config.responseMapping;
  const rootObj =
    mapping.rootDataPath && mapping.rootDataPath.trim()
      ? extractPubgJsonByPath(rawJson, mapping.rootDataPath)
      : rawJson;

  if (!rootObj || typeof rootObj !== 'object') {
    return {
      ok: false,
      error: `مسار البيانات الأساسي (Root Data Path: "${mapping.rootDataPath}") غير موجود في استجابة PUBG API.`,
      diagnosticDetail: `rootDataPath "${mapping.rootDataPath}" resolved to ${typeof rootObj}.`,
    };
  }

  const nickname = asNonEmptyString(extractPubgJsonByPath(rootObj, mapping.nicknamePath));
  const resolvedUid = asNonEmptyString(extractPubgJsonByPath(rootObj, mapping.uidPath)) || uid;
  const levelNum = asNumberOrUndefined(extractPubgJsonByPath(rootObj, mapping.levelPath));
  const rank = asNonEmptyString(extractPubgJsonByPath(rootObj, mapping.rankPath));
  const rankingPoints = asNumberOrUndefined(
    extractPubgJsonByPath(rootObj, mapping.rankingPointsPath)
  );
  const apiRegion = asNonEmptyString(extractPubgJsonByPath(rootObj, mapping.regionPath));

  const clanName = asNonEmptyString(extractPubgJsonByPath(rootObj, mapping.clanNamePath));
  const clanTag = asNonEmptyString(extractPubgJsonByPath(rootObj, mapping.clanTagPath));
  const clanLevel = asNumberOrUndefined(extractPubgJsonByPath(rootObj, mapping.clanLevelPath));

  const matches = asNumberOrUndefined(extractPubgJsonByPath(rootObj, mapping.matchesPath));
  const wins = asNumberOrUndefined(extractPubgJsonByPath(rootObj, mapping.winsPath));
  const kills = asNumberOrUndefined(extractPubgJsonByPath(rootObj, mapping.killsPath));
  const kd = asNumberOrUndefined(extractPubgJsonByPath(rootObj, mapping.kdPath));
  const winRate = asNumberOrUndefined(extractPubgJsonByPath(rootObj, mapping.winRatePath));
  const headshotRate = asNumberOrUndefined(
    extractPubgJsonByPath(rootObj, mapping.headshotRatePath)
  );
  const top10 = asNumberOrUndefined(extractPubgJsonByPath(rootObj, mapping.top10Path));
  const damageAvg = asNumberOrUndefined(extractPubgJsonByPath(rootObj, mapping.damageAvgPath));

  const avatarRaw = asNonEmptyString(extractPubgJsonByPath(rootObj, mapping.avatarUrlPath));
  const safeAvatarUrl =
    avatarRaw &&
    !/\.svg(?:[?#]|$)/i.test(avatarRaw) &&
    (avatarRaw.startsWith('/') || validateExternalHttpsUrlSyntax(avatarRaw).valid)
      ? avatarRaw
      : undefined;

  if (!nickname) {
    const topKeys =
      rootObj && typeof rootObj === 'object' && !Array.isArray(rootObj)
        ? Object.keys(rootObj as Record<string, unknown>).slice(0, 10).join(', ')
        : 'none';
    return {
      ok: false,
      error: `الحقل المطلوب (Nickname Path: "${mapping.nicknamePath}") غير موجود في استجابة PUBG API.`,
      diagnosticDetail: `Required mapping "${mapping.nicknamePath}" missing. Available keys: [${topKeys}].`,
    };
  }

  const clan: PubgClanInfo | undefined =
    clanName || clanTag || clanLevel !== undefined
      ? {
          ...(clanName ? { name: clanName } : {}),
          ...(clanTag ? { tag: clanTag } : {}),
          ...(clanLevel !== undefined ? { level: Math.trunc(clanLevel) } : {}),
        }
      : undefined;

  const statistics: PubgStatistics | undefined =
    matches !== undefined ||
    wins !== undefined ||
    kills !== undefined ||
    kd !== undefined ||
    winRate !== undefined ||
    headshotRate !== undefined ||
    top10 !== undefined ||
    damageAvg !== undefined
      ? {
          ...(matches !== undefined ? { matches: Math.trunc(matches) } : {}),
          ...(wins !== undefined ? { wins: Math.trunc(wins) } : {}),
          ...(kills !== undefined ? { kills: Math.trunc(kills) } : {}),
          ...(kd !== undefined ? { kd } : {}),
          ...(winRate !== undefined ? { winRate } : {}),
          ...(headshotRate !== undefined ? { headshotRate } : {}),
          ...(top10 !== undefined ? { top10: Math.trunc(top10) } : {}),
          ...(damageAvg !== undefined ? { damageAvg } : {}),
        }
      : undefined;

  const validatedFields: string[] = ['nickname'];
  if (levelNum !== undefined) validatedFields.push('level');
  if (rank) validatedFields.push('rank');
  if (rankingPoints !== undefined) validatedFields.push('rankingPoints');
  if (apiRegion) validatedFields.push('region');
  if (clan) validatedFields.push('clan');
  if (statistics) validatedFields.push('statistics');
  if (safeAvatarUrl) validatedFields.push('avatarUrl');

  const profile: PubgAccountProfile = {
    game: 'pubg',
    uid: resolvedUid,
    nickname,
    ...(levelNum !== undefined && levelNum >= 0 ? { level: Math.trunc(levelNum) } : {}),
    ...(rank ? { rank } : {}),
    ...(rankingPoints !== undefined ? { rankingPoints } : {}),
    ...(apiRegion
      ? { region: apiRegion }
      : requestedRegion !== 'AUTO'
      ? { region: requestedRegion }
      : {}),
    ...(clan ? { clan } : {}),
    ...(statistics ? { statistics } : {}),
    ...(safeAvatarUrl ? { avatarUrl: safeAvatarUrl } : {}),
    providerName: config.name,
    cached: false,
    dataSource: 'live-api',
    checkedAt: new Date().toISOString(),
  };

  return {
    ok: true,
    profile,
    validatedFields,
    sampleMappedFields: {
      uid: resolvedUid,
      nickname,
      level: profile.level ?? null,
      rank: profile.rank ?? null,
      rankingPoints: profile.rankingPoints ?? null,
      region: profile.region ?? null,
      clan: clan?.name ?? null,
    },
  };
}

export async function lookupPubgProviderAccount(
  uid: string,
  region: PubgRegionCode,
  config: StoredPubgProviderConfig,
  options: { fetchImpl?: FetchLike; bypassCache?: boolean } = {}
): Promise<
  | {
      ok: true;
      profile: PubgAccountProfile;
      httpStatus: number;
      contentType: string;
      latencyMs: number;
    }
  | {
      ok: false;
      status: number;
      httpStatus: number;
      contentType: string;
      latencyMs: number;
      error: string;
      diagnosticDetail?: string;
    }
> {
  const cleanUid = uid.trim();
  if (!/^\d{5,15}$/.test(cleanUid)) {
    return {
      ok: false,
      status: 400,
      httpStatus: 400,
      contentType: 'application/json',
      latencyMs: 0,
      error: 'معرّف لاعب PUBG Mobile غير صالح (يجب أن يتكون من 5 إلى 15 رقماً).',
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
      error: `السيرفر/المنطقة (${region}) غير مدعومة من مزود ${config.name}. المناطق المتاحة: ${config.supportedRegions.join('، ')}.`,
    };
  }

  const cacheTtlSeconds =
    typeof config.cacheTtlSeconds === 'number' && config.cacheTtlSeconds >= 0
      ? config.cacheTtlSeconds
      : 300;
  const cacheKey = `${config.id}:${cleanUid}:${region}`;

  if (!options.bypassCache && cacheTtlSeconds > 0) {
    const cached = pubgProfileCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return {
        ok: true,
        httpStatus: 200,
        contentType: 'application/json (cached)',
        latencyMs: 1,
        profile: {
          ...cached.profile,
          cached: true,
        },
      };
    }
    if (cached) {
      pubgProfileCache.delete(cacheKey);
    }
  }

  if (!options.bypassCache) {
    const withinLimit = checkPerProviderRateLimit(
      config.id,
      config.rateLimitPerMinute || 30
    );
    if (!withinLimit) {
      return {
        ok: false,
        status: 429,
        httpStatus: 429,
        contentType: 'application/json',
        latencyMs: 0,
        error: `تم تجاوز حد الطلبات المسموح به لمزود ${config.name}. يرجى الانتظار دقيقة واحدة.`,
        diagnosticDetail: `Per-provider rate limit (${config.rateLimitPerMinute}/min) reached.`,
      };
    }
  }

  if (!options.fetchImpl) {
    const baseCheck = validatePubgProviderBaseUrl(config.baseUrl);
    if (!baseCheck.valid) {
      return {
        ok: false,
        status: 400,
        httpStatus: 400,
        contentType: 'none',
        latencyMs: 0,
        error: baseCheck.error,
        diagnosticDetail: baseCheck.error,
      };
    }
  }

  const reqSpec = buildOutgoingPubgRequest(config, cleanUid, region);
  const fetchRes = await fetchPubgJsonWithGuard(
    reqSpec,
    config.timeoutMs || 8000,
    options.fetchImpl
  );

  if (!fetchRes.ok) {
    return {
      ok: false,
      status: fetchRes.status,
      httpStatus: fetchRes.status,
      contentType: fetchRes.contentType,
      latencyMs: fetchRes.latencyMs,
      error: fetchRes.error,
      diagnosticDetail: fetchRes.diagnosticDetail,
    };
  }

  const mapped = mapPubgJsonToProfile(fetchRes.json, cleanUid, region, config);
  if (!mapped.ok) {
    return {
      ok: false,
      status: 502,
      httpStatus: fetchRes.status,
      contentType: fetchRes.contentType,
      latencyMs: fetchRes.latencyMs,
      error: mapped.error,
      diagnosticDetail: mapped.diagnosticDetail,
    };
  }

  if (!options.bypassCache && cacheTtlSeconds > 0) {
    if (pubgProfileCache.size > 500) {
      pubgProfileCache.clear();
    }
    pubgProfileCache.set(cacheKey, {
      profile: mapped.profile,
      expiresAt: Date.now() + cacheTtlSeconds * 1000,
    });
  }

  return {
    ok: true,
    profile: mapped.profile,
    httpStatus: fetchRes.status,
    contentType: fetchRes.contentType,
    latencyMs: fetchRes.latencyMs,
  };
}

export async function testPubgProviderConnection(
  config: StoredPubgProviderConfig,
  options: { testUid?: string; region?: PubgRegionCode; fetchImpl?: FetchLike } = {}
): Promise<PubgProviderDiagnosticsResult> {
  const testedAt = new Date().toISOString();

  if (!options.fetchImpl) {
    const baseCheck = await assertSafePubgProviderUrl(config.baseUrl);
    if (!baseCheck.valid) {
      return {
        ok: false,
        status: 'error',
        statusLabel: 'Blocked Provider URL',
        httpStatus: 400,
        contentType: 'none',
        latencyMs: 0,
        endpointTested: sanitizeEndpointForDisplay(config.baseUrl),
        message: baseCheck.error,
        diagnosticDetail: baseCheck.error,
        testedAt,
      };
    }
  }

  const epCheck = validatePubgProviderEndpoint(config.endpoint || '/');
  if (!epCheck.valid) {
    return {
      ok: false,
      status: 'error',
      statusLabel: 'Invalid Endpoint',
      httpStatus: 400,
      contentType: 'none',
      latencyMs: 0,
      endpointTested: config.endpoint || '/',
      message: epCheck.error,
      diagnosticDetail: epCheck.error,
      testedAt,
    };
  }

  if (config.authType && config.authType !== 'none') {
    const secret = resolvePubgProviderSecret(config);
    if (!secret) {
      return {
        ok: false,
        status: 'error',
        statusLabel: 'Missing API Key',
        httpStatus: 400,
        contentType: 'none',
        latencyMs: 0,
        endpointTested: `${config.baseUrl}${epCheck.normalizedEndpoint}`,
        message: `نوع المصادقة (${config.authType}) يتطلب إدخال API Key قبل اختبار الاتصال.`,
        diagnosticDetail: `authType="${config.authType}" selected without an API key.`,
        testedAt,
      };
    }
  }

  const testUid =
    options.testUid && /^\d{5,15}$/.test(options.testUid.trim())
      ? options.testUid.trim()
      : config.testUid || '5123456789';
  const region: PubgRegionCode =
    options.region ||
    (Array.isArray(config.supportedRegions) && config.supportedRegions[0]) ||
    'AUTO';

  const reqSpec = buildOutgoingPubgRequest(config, testUid, region);
  const fetchRes = await fetchPubgJsonWithGuard(
    reqSpec,
    config.timeoutMs || 8000,
    options.fetchImpl
  );

  if (!fetchRes.ok) {
    const statusLabel =
      fetchRes.status === 504
        ? 'Timeout (504)'
        : fetchRes.status === 401 || fetchRes.status === 403
        ? `Auth Failed (${fetchRes.status})`
        : fetchRes.status === 429
        ? 'Rate Limited (429)'
        : fetchRes.status === 404
        ? 'Not Found (404)'
        : `HTTP Error (${fetchRes.status})`;

    return {
      ok: false,
      status: 'error',
      statusLabel,
      httpStatus: fetchRes.status,
      contentType: fetchRes.contentType,
      latencyMs: fetchRes.latencyMs,
      endpointTested: fetchRes.endpointTested,
      message: fetchRes.error,
      diagnosticDetail: fetchRes.diagnosticDetail,
      testedAt,
    };
  }

  const mapped = mapPubgJsonToProfile(fetchRes.json, testUid, region, config);
  if (!mapped.ok) {
    return {
      ok: false,
      status: 'error',
      statusLabel: 'JSON Mapping Mismatch',
      httpStatus: 502,
      contentType: fetchRes.contentType,
      latencyMs: fetchRes.latencyMs,
      endpointTested: fetchRes.endpointTested,
      message: mapped.error,
      diagnosticDetail: mapped.diagnosticDetail,
      testedAt,
    };
  }

  return {
    ok: true,
    status: 'ok',
    statusLabel: 'Online (Connected)',
    httpStatus: fetchRes.status,
    contentType: fetchRes.contentType,
    latencyMs: fetchRes.latencyMs,
    endpointTested: fetchRes.endpointTested,
    message: `تم الاتصال بنجاح بمزود PUBG (${config.name}) والتحقق من استجابة JSON (${fetchRes.latencyMs}ms).`,
    diagnosticDetail: `Verified fields: ${mapped.validatedFields.join(', ')} · Player: ${mapped.profile.nickname}`,
    validatedFields: mapped.validatedFields,
    sampleMappedFields: mapped.sampleMappedFields,
    testedAt,
  };
}
