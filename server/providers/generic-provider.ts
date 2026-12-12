import type {
  ApiRegionCode,
  BanCheckStatus,
  FreeFireAccountProfile,
  ProviderDiagnosticsResult,
} from '../../src/types/krypton.ts';
import { decryptSecret } from '../crypto.ts';
import {
  assertSafeExternalHttpsUrl,
  validateExternalHttpsUrlSyntax,
} from '../security.ts';
import type { StoredApiProviderConfig } from '../store.ts';
import { normalizeBanStatus, type FetchLike } from './nftoken-provider.ts';

interface CachedGenericEntry {
  profile: FreeFireAccountProfile;
  expiresAt: number;
}

const genericProfileCache = new Map<string, CachedGenericEntry>();

export function clearGenericProviderCache(providerId?: string): void {
  if (!providerId) {
    genericProfileCache.clear();
    return;
  }
  const prefix = `${providerId}:`;
  for (const key of genericProfileCache.keys()) {
    if (key.startsWith(prefix)) {
      genericProfileCache.delete(key);
    }
  }
}

export function validateCustomProviderBaseUrl(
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

export async function assertSafeCustomProviderUrl(
  rawUrl: string
): Promise<{ valid: true; normalizedBase: string } | { valid: false; error: string }> {
  const check = await assertSafeExternalHttpsUrl(rawUrl);
  if (!check.valid) return check;
  return {
    valid: true,
    normalizedBase: check.normalizedBase,
  };
}

export function validateCustomProviderEndpoint(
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
      error: 'API Endpoint must be a relative path (e.g. /player-info).',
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

export function extractJsonByPath(obj: unknown, dotPath?: string | null): unknown {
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
  const n = Number(val);
  return Number.isFinite(n) ? n : undefined;
}

function parseTimestampIso(val: unknown): string | undefined {
  if (typeof val === 'string' && val.trim()) {
    const trimmed = val.trim();
    if (/^\d{9,13}$/.test(trimmed)) {
      const num = Number(trimmed);
      const ms = trimmed.length >= 12 ? num : num * 1000;
      const d = new Date(ms);
      return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
    }
    const d = new Date(trimmed);
    return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
  }
  if (typeof val === 'number' && Number.isFinite(val) && val > 1_000_000_000) {
    const ms = val > 10_000_000_000 ? val : val * 1000;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
  }
  return undefined;
}

function resolveProviderSecret(config: StoredApiProviderConfig): string | null {
  if (typeof config.apiKey === 'string' && config.apiKey.trim()) {
    return config.apiKey.trim();
  }
  if (typeof config.encryptedApiKey === 'string' && config.encryptedApiKey.trim()) {
    return decryptSecret(config.encryptedApiKey);
  }
  return null;
}

function buildOutgoingRequest(
  config: StoredApiProviderConfig,
  uid: string,
  region: ApiRegionCode
): {
  url: string;
  method: 'GET' | 'POST';
  headers: Record<string, string>;
  body?: string;
  secretUsed: string | null;
} {
  const baseNormalized = config.baseUrl.trim().replace(/\/+$/, '');
  const epCheck = validateCustomProviderEndpoint(config.endpoint || '/');
  const epPath = epCheck.valid ? epCheck.normalizedEndpoint : '/';
  const targetUrl = new URL(`${baseNormalized}${epPath}`);

  const uidParamName = config.requestParams?.uidParam?.trim() || 'uid';
  const regionParamName = config.requestParams?.regionParam?.trim() || '';
  const extraParams = config.requestParams?.extraParams || {};

  const method: 'GET' | 'POST' = config.httpMethod === 'POST' ? 'POST' : 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': config.userAgent || 'KRYPTON-FF-Client/1.0',
    ...(config.headers || {}),
  };

  const secret = resolveProviderSecret(config);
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

async function fetchJsonWithGuard(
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
      upstreamOutage: boolean;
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
            upstreamOutage: false,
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
            error: 'تم حظر إعادة التوجيه المتكررة من مزود API.',
            diagnosticDetail: 'Excessive HTTP redirects from API provider.',
            upstreamOutage: true,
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
              upstreamOutage: false,
            };
          }
        }
        currentUrl = nextUrl.toString();
        continue;
      }

      const latencyMs = Math.max(1, Date.now() - startedAt);
      const rawCt = response.headers.get('content-type') || '';
      const contentType = rawCt.split(';')[0].trim().toLowerCase() || 'unknown';

      const clHeader = response.headers.get('content-length');
      if (clHeader && Number(clHeader) > maxBytes) {
        return {
          ok: false,
          status: 502,
          contentType,
          latencyMs,
          endpointTested: safeEndpoint,
          error: 'تجاوزت استجابة مزود API الحجم الأقصى المسموح به.',
          diagnosticDetail: 'Provider response exceeded 1MB size limit.',
          upstreamOutage: true,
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
          error: 'تجاوزت استجابة مزود API الحجم الأقصى المسموح به.',
          diagnosticDetail: 'Provider response exceeded 1MB size limit.',
          upstreamOutage: true,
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
          error: `أعاد مزود API صفحة HTML بدلاً من JSON (HTTP ${response.status}).`,
          diagnosticDetail: `Expected JSON from ${safeEndpoint}, received HTML (${contentType}, HTTP ${response.status}).`,
          upstreamOutage: true,
        };
      }

      const isJsonCt =
        contentType === 'application/json' ||
        contentType.endsWith('+json') ||
        contentType === 'unknown';

      if (!isJsonCt) {
        const statusOut = response.status >= 400 ? response.status : 502;
        return {
          ok: false,
          status: statusOut,
          contentType,
          latencyMs,
          endpointTested: safeEndpoint,
          error: `نوع المحتوى المُرجع من المزود ليس JSON (${contentType}).`,
          diagnosticDetail: `Expected JSON, got Content-Type "${contentType}" [HTTP ${response.status}].`,
          upstreamOutage: true,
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
          error: `أعاد مزود API استجابة فارغة (HTTP ${response.status}).`,
          diagnosticDetail: `Empty response body [HTTP ${response.status}].`,
          upstreamOutage: true,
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
          error: `أعاد مزود API استجابة JSON غير صالحة (HTTP ${response.status}).`,
          diagnosticDetail: `Invalid JSON syntax [HTTP ${response.status}].`,
          upstreamOutage: true,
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
          error: `هيكل JSON المرجع من المزود غير متوافق (HTTP ${response.status}).`,
          diagnosticDetail: `Expected JSON object [HTTP ${response.status}].`,
          upstreamOutage: true,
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
            ? `فشل التحقق من مفتاح API للمزود (HTTP ${response.status}): ${upstreamMsg}`
            : isNotFound
            ? `الحساب غير موجود لدى المزود (HTTP 404): ${upstreamMsg}`
            : `خطأ من مزود API (HTTP ${response.status}): ${upstreamMsg}`,
          diagnosticDetail: `HTTP ${response.status} from ${safeEndpoint}: ${upstreamMsg}`,
          upstreamOutage: response.status >= 500 || response.status === 429 || isAuthFail,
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
      error: 'حلقة إعادة توجيه غير منتهية من المزود.',
      diagnosticDetail: 'Redirect loop blocked.',
      upstreamOutage: true,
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
        ? `انتهت مهلة الاتصال بمزود API (${effectiveTimeout}ms Timeout).`
        : `تعذّر الاتصال بمزود API: ${detail}`,
      diagnosticDetail: detail,
      upstreamOutage: true,
    };
  }
}

function mapJsonToProfile(
  rawJson: unknown,
  uid: string,
  region: ApiRegionCode,
  config: StoredApiProviderConfig
):
  | {
      ok: true;
      profile: FreeFireAccountProfile;
      validatedFields: string[];
      sampleMappedFields: Record<string, string | number | null>;
    }
  | { ok: false; error: string; diagnosticDetail: string } {
  const mapping = config.responseMapping;
  const rootObj =
    mapping.rootDataPath && mapping.rootDataPath.trim()
      ? extractJsonByPath(rawJson, mapping.rootDataPath)
      : rawJson;

  if (!rootObj || typeof rootObj !== 'object') {
    return {
      ok: false,
      error: `مسار البيانات الأساسي (Root Data Path: "${mapping.rootDataPath}") غير موجود في استجابة JSON.`,
      diagnosticDetail: `rootDataPath "${mapping.rootDataPath}" resolved to ${typeof rootObj}.`,
    };
  }

  const nicknameRaw = extractJsonByPath(rootObj, mapping.nicknamePath);
  const nickname = asNonEmptyString(nicknameRaw);

  if (!nickname) {
    const topKeys =
      rootObj && typeof rootObj === 'object' && !Array.isArray(rootObj)
        ? Object.keys(rootObj as Record<string, unknown>).slice(0, 10).join(', ')
        : 'none';
    return {
      ok: false,
      error: `الحقل المطلوب (Nickname Path: "${mapping.nicknamePath}") غير موجود أو فارغ في استجابة المزود.`,
      diagnosticDetail: `Required mapping "${mapping.nicknamePath}" missing/empty. Available top keys: [${topKeys}].`,
    };
  }

  const resolvedUid =
    asNonEmptyString(extractJsonByPath(rootObj, mapping.uidPath)) || uid;
  const levelNum = asNumberOrUndefined(
    extractJsonByPath(rootObj, mapping.levelPath)
  );
  const likesNum = asNumberOrUndefined(
    extractJsonByPath(rootObj, mapping.likesPath)
  );
  const accountRegion = asNonEmptyString(
    extractJsonByPath(rootObj, mapping.regionPath)
  )?.toUpperCase();
  const brRank = asNonEmptyString(extractJsonByPath(rootObj, mapping.rankPath));
  const brMaxRank = asNonEmptyString(
    extractJsonByPath(rootObj, mapping.maxRankPath)
  );
  const brPoints = asNumberOrUndefined(
    extractJsonByPath(rootObj, mapping.rankingPointsPath)
  );
  const csRank = asNonEmptyString(extractJsonByPath(rootObj, mapping.csRankPath));
  const csMaxRank = asNonEmptyString(
    extractJsonByPath(rootObj, mapping.csMaxRankPath)
  );
  const csStars = asNumberOrUndefined(
    extractJsonByPath(rootObj, mapping.csPointsPath)
  );
  const guildName = asNonEmptyString(
    extractJsonByPath(rootObj, mapping.guildNamePath)
  );
  const guildId = asNonEmptyString(
    extractJsonByPath(rootObj, mapping.guildIdPath)
  );
  const guildLevel = asNumberOrUndefined(
    extractJsonByPath(rootObj, mapping.guildLevelPath)
  );
  const guildMembers = asNumberOrUndefined(
    extractJsonByPath(rootObj, mapping.guildMembersPath)
  );
  const rawBan = extractJsonByPath(rootObj, mapping.banStatusPath);
  const banStatus: BanCheckStatus = normalizeBanStatus(rawBan);
  const avatarUrl = asNonEmptyString(
    extractJsonByPath(rootObj, mapping.avatarUrlPath)
  );
  const bannerUrl = asNonEmptyString(
    extractJsonByPath(rootObj, mapping.bannerUrlPath)
  );
  const signature = asNonEmptyString(
    extractJsonByPath(rootObj, mapping.signaturePath)
  );
  const accountCreatedAt = parseTimestampIso(
    extractJsonByPath(rootObj, mapping.createdAtPath)
  );
  const lastLogin = parseTimestampIso(
    extractJsonByPath(rootObj, mapping.lastLoginAtPath)
  );
  const creditScore = asNumberOrUndefined(
    extractJsonByPath(rootObj, mapping.creditScorePath)
  );

  // Validate any mapped avatar/banner URLs so only safe HTTPS or local relative URLs are passed to UI
  const safeAvatarUrl =
    avatarUrl &&
    (avatarUrl.startsWith('/') || validateExternalHttpsUrlSyntax(avatarUrl).valid)
      ? avatarUrl
      : undefined;
  const safeBannerUrl =
    bannerUrl &&
    (bannerUrl.startsWith('/') || validateExternalHttpsUrlSyntax(bannerUrl).valid)
      ? bannerUrl
      : undefined;

  const validatedFields: string[] = ['nickname'];
  if (levelNum !== undefined) validatedFields.push('level');
  if (likesNum !== undefined) validatedFields.push('likes');
  if (accountRegion) validatedFields.push('region');
  if (brRank) validatedFields.push('rank');
  if (csRank) validatedFields.push('csRank');
  if (guildName) validatedFields.push('guildName');
  if (banStatus !== 'Unknown') validatedFields.push('banStatus');

  const profile: FreeFireAccountProfile = {
    uid: resolvedUid,
    region,
    accountRegion,
    nickname,
    level: levelNum !== undefined && levelNum > 0 ? Math.trunc(levelNum) : null,
    likes: likesNum !== undefined && likesNum >= 0 ? Math.trunc(likesNum) : null,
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
    signature,
    accountCreatedAt,
    accountCreatedYear: accountCreatedAt
      ? new Date(accountCreatedAt).getUTCFullYear()
      : undefined,
    lastLogin,
    creditScore,
    avatarUrl: safeAvatarUrl,
    bannerUrl: safeBannerUrl,
    banStatus,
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
      likes: profile.likes ?? null,
      region: accountRegion ?? null,
      guild: guildName ?? null,
    },
  };
}

export async function lookupGenericProviderAccount(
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
    }
  | {
      ok: false;
      status: number;
      httpStatus: number;
      contentType: string;
      latencyMs: number;
      error: string;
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
      upstreamOutage: false,
      error: 'أدخل معرف Free Fire UID صحيح (6 إلى 12 رقماً).',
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
      upstreamOutage: false,
      error: `المنطقة (${region}) غير مدعومة من مزود ${config.name}. المناطق المدعومة: ${config.supportedRegions.join('، ')}.`,
    };
  }

  const cacheTtlSeconds =
    typeof config.cacheTtlSeconds === 'number' && config.cacheTtlSeconds >= 0
      ? config.cacheTtlSeconds
      : 300;
  const cacheKey = `${config.id}:${cleanUid}:${region}`;

  if (!options.bypassCache && cacheTtlSeconds > 0) {
    const cached = genericProfileCache.get(cacheKey);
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
      genericProfileCache.delete(cacheKey);
    }
  }

  if (!options.fetchImpl) {
    const baseCheck = validateCustomProviderBaseUrl(config.baseUrl);
    if (!baseCheck.valid) {
      return {
        ok: false,
        status: 400,
        httpStatus: 400,
        contentType: 'none',
        latencyMs: 0,
        upstreamOutage: false,
        error: baseCheck.error,
        diagnosticDetail: baseCheck.error,
      };
    }
  }

  const reqSpec = buildOutgoingRequest(config, cleanUid, region);
  const fetchRes = await fetchJsonWithGuard(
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
      upstreamOutage: fetchRes.upstreamOutage,
    };
  }

  const mapped = mapJsonToProfile(fetchRes.json, cleanUid, region, config);
  if (!mapped.ok) {
    return {
      ok: false,
      status: 502,
      httpStatus: fetchRes.status,
      contentType: fetchRes.contentType,
      latencyMs: fetchRes.latencyMs,
      error: mapped.error,
      diagnosticDetail: mapped.diagnosticDetail,
      upstreamOutage: true,
    };
  }

  if (!options.bypassCache && cacheTtlSeconds > 0) {
    if (genericProfileCache.size > 500) {
      genericProfileCache.clear();
    }
    genericProfileCache.set(cacheKey, {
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

export async function testGenericProviderConnection(
  config: StoredApiProviderConfig,
  options: { testUid?: string; region?: ApiRegionCode; fetchImpl?: FetchLike } = {}
): Promise<ProviderDiagnosticsResult> {
  const testedAt = new Date().toISOString();

  if (!options.fetchImpl) {
    const baseCheck = await assertSafeCustomProviderUrl(config.baseUrl);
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
        capabilities: [],
        testedAt,
      };
    }
  }

  const epCheck = validateCustomProviderEndpoint(config.endpoint || '/');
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
      capabilities: [],
      testedAt,
    };
  }

  if (config.authType && config.authType !== 'none') {
    const secret = resolveProviderSecret(config);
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
        diagnosticDetail: `authType="${config.authType}" selected but no API Key is configured.`,
        capabilities: [],
        testedAt,
      };
    }
  }

  const testUid =
    options.testUid && /^\d{6,12}$/.test(options.testUid.trim())
      ? options.testUid.trim()
      : config.testUid || '338277714';
  const region: ApiRegionCode =
    options.region ||
    (Array.isArray(config.supportedRegions) && config.supportedRegions[0]) ||
    'AUTO';

  const reqSpec = buildOutgoingRequest(config, testUid, region);
  const fetchRes = await fetchJsonWithGuard(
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
      capabilities: [],
      testedAt,
    };
  }

  const mapped = mapJsonToProfile(fetchRes.json, testUid, region, config);
  if (!mapped.ok) {
    return {
      ok: false,
      status: 'error',
      statusLabel: 'JSON Schema Mismatch',
      httpStatus: 502,
      contentType: fetchRes.contentType,
      latencyMs: fetchRes.latencyMs,
      endpointTested: fetchRes.endpointTested,
      message: mapped.error,
      diagnosticDetail: mapped.diagnosticDetail,
      capabilities: [],
      testedAt,
    };
  }

  const capabilities = ['playerInfo', 'customJson'];
  if (config.authType && config.authType !== 'none') {
    capabilities.push(`auth:${config.authType}`);
  } else {
    capabilities.push('keyless');
  }
  if (mapped.profile.banStatus !== 'Unknown') capabilities.push('banCheck');

  return {
    ok: true,
    status: 'ok',
    statusLabel: 'Online (Connected)',
    httpStatus: fetchRes.status,
    contentType: fetchRes.contentType,
    latencyMs: fetchRes.latencyMs,
    endpointTested: fetchRes.endpointTested,
    message: `تم الاتصال بنجاح بمزود ${config.name} والتحقق من صحة JSON (${fetchRes.latencyMs}ms).`,
    diagnosticDetail: `Verified fields: ${mapped.validatedFields.join(', ')} · Nickname: ${mapped.profile.nickname}`,
    capabilities,
    validatedFields: mapped.validatedFields,
    sampleMappedFields: mapped.sampleMappedFields,
    testedAt,
  };
}
