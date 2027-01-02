import type {
  ApiRegionCode,
  BanCheckStatus,
  FreeFireAccountProfile,
  FreeFireBadgeItem,
  FreeFireDataSourceTag,
  FreeFireDecorationItem,
  FreeFireEquippedItem,
  LookupErrorCode,
  ProviderDiagnosticsResult,
} from '../../src/types/krypton.ts';
import { decryptSecret } from '../crypto.ts';
import { normalizeTimestampToUtcIso } from '../dateTime.ts';
import {
  assertSafeExternalHttpsUrl,
  validateExternalHttpsUrlSyntax,
} from '../security.ts';
import type { StoredApiProviderConfig } from '../store.ts';
import { isSafeDisplayImageUrl } from './image-validator.ts';
import {
  computeExactAccountAge,
  parseExactTimestamp,
} from './mobileverso-provider.ts';
import { normalizeBanStatus, type FetchLike } from './nftoken-provider.ts';
import {
  computeJsonSchemaFingerprint,
  redactJsonForPreview,
} from './discovery.ts';
import {
  classifyProviderHealthStatus,
  sanitizeProviderErrorText,
} from './adapter.ts';

interface CachedGenericEntry {
  profile: FreeFireAccountProfile;
  expiresAt: number;
}

const genericProfileCache = new Map<string, CachedGenericEntry>();
const inFlightGenericLookups = new Map<
  string,
  Promise<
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
  >
>();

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
  return sanitizeProviderErrorText(text, secret);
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

function asCleanOptionalField(val: unknown): string | undefined {
  const s = asNonEmptyString(val);
  if (!s) return undefined;
  if (/^(none|null|undefined|n\/a|no signature set)$/i.test(s)) {
    return undefined;
  }
  return s;
}

function asNumberOrUndefined(val: unknown): number | undefined {
  if (val === null || val === undefined || String(val).trim() === '') return undefined;
  const n = Number(val);
  return Number.isFinite(n) ? n : undefined;
}

function parseTimestampIso(val: unknown): string | undefined {
  return normalizeTimestampToUtcIso(val);
}

function resolveProviderSecret(config: StoredApiProviderConfig): string | null {
  const envVarName =
    typeof config.apiKeyEnvVar === 'string' ? config.apiKeyEnvVar.trim() : '';
  if (envVarName && /^[A-Z][A-Z0-9_]{1,63}$/.test(envVarName)) {
    const dynamicEnvKey = process.env[envVarName]?.trim();
    if (dynamicEnvKey) return dynamicEnvKey;
  }
  if (typeof config.apiKey === 'string' && config.apiKey.trim()) {
    return config.apiKey.trim();
  }
  if (typeof config.encryptedApiKey === 'string' && config.encryptedApiKey.trim()) {
    return decryptSecret(config.encryptedApiKey);
  }
  return null;
}

/**
 * Join a provider base URL and endpoint without duplicating an endpoint path
 * that is already present in the base URL.
 */
function joinProviderEndpoint(baseUrl: string, endpoint: string): URL {
  const base = new URL(baseUrl);
  const endpointUrl = new URL(endpoint || '/', 'https://provider-endpoint.invalid');
  const basePath = base.pathname.replace(/\/+$/, '') || '';
  const endpointPath = endpointUrl.pathname.replace(/^\/+/, '');
  const baseSegments = basePath.split('/').filter(Boolean);
  const endpointSegments = endpointPath.split('/').filter(Boolean);
  let overlap = Math.min(baseSegments.length, endpointSegments.length);
  while (overlap > 0) {
    if (baseSegments.slice(-overlap).join('/') === endpointSegments.slice(0, overlap).join('/')) break;
    overlap -= 1;
  }
  const suffix = endpointSegments.slice(overlap).join('/');
  const joinedPath = [basePath, suffix].filter(Boolean).join('/');
  base.pathname = joinedPath ? (joinedPath.startsWith('/') ? joinedPath : `/${joinedPath}`) : '/';
  for (const [key, value] of endpointUrl.searchParams) base.searchParams.append(key, value);
  return base;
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
  const epCheck = validateCustomProviderEndpoint(config.endpoint || '/');
  const epPath = epCheck.valid ? epCheck.normalizedEndpoint : '/';
  const targetUrl = joinProviderEndpoint(config.baseUrl.trim(), epPath);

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
      const normalizedRegion = targetUrl.hostname.includes('freefirecommunity.com')
        ? region.toLowerCase()
        : region;
      targetUrl.searchParams.set(regionParamName, normalizedRegion);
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
      errorCode: LookupErrorCode;
      diagnosticDetail: string;
      upstreamOutage: boolean;
    }
> {
  const startedAt = Date.now();
  const safeEndpoint = sanitizeEndpointForDisplay(reqSpec.url);
  const effectiveTimeout = Math.min(Math.max(timeoutMs || 8000, 300), 8000);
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
            errorCode: 'PROVIDER_UNAVAILABLE',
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
            errorCode: 'PROVIDER_UNAVAILABLE',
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
              errorCode: 'PROVIDER_UNAVAILABLE',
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
      const isRenderNoServer = Boolean(
        response.headers.get('x-render-routing')?.toLowerCase().includes('no-server')
      );

      const clHeader = response.headers.get('content-length');
      if (clHeader && Number(clHeader) > maxBytes) {
        return {
          ok: false,
          status: 502,
          contentType,
          latencyMs,
          endpointTested: safeEndpoint,
          error: 'تجاوزت استجابة مزود API الحجم الأقصى المسموح به.',
          errorCode: 'PROVIDER_UNAVAILABLE',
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
          errorCode: 'PROVIDER_UNAVAILABLE',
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
          errorCode: statusOut === 504 ? 'TIMEOUT' : 'PROVIDER_UNAVAILABLE',
          diagnosticDetail: `Expected JSON from ${safeEndpoint}, received HTML (${contentType}, HTTP ${response.status}).`,
          upstreamOutage: true,
        };
      }

      const isJsonCt =
        contentType === 'application/json' ||
        contentType.endsWith('+json') ||
        contentType === 'unknown';

      if (!isJsonCt || isRenderNoServer) {
        const statusOut =
          isRenderNoServer || response.status === 404
            ? 503
            : response.status >= 400
            ? response.status
            : 502;
        return {
          ok: false,
          status: statusOut,
          contentType,
          latencyMs,
          endpointTested: safeEndpoint,
          error: isRenderNoServer
            ? 'خدمة مزود API متوقفة أو غير منشورة حالياً على الخادم المستضيف (503).'
            : `نوع المحتوى المُرجع من المزود ليس JSON (${contentType}).`,
          errorCode: statusOut === 504 ? 'TIMEOUT' : 'PROVIDER_UNAVAILABLE',
          diagnosticDetail: isRenderNoServer
            ? `Host returned Render no-server routing (${response.status}) at ${safeEndpoint}.`
            : `Expected JSON, got Content-Type "${contentType}" [HTTP ${response.status}].`,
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
          errorCode: statusOut === 504 ? 'TIMEOUT' : 'PROVIDER_UNAVAILABLE',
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
          errorCode: statusOut === 504 ? 'TIMEOUT' : 'PROVIDER_UNAVAILABLE',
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
          errorCode: statusOut === 504 ? 'TIMEOUT' : 'PROVIDER_UNAVAILABLE',
          diagnosticDetail: `Expected JSON object [HTTP ${response.status}].`,
          upstreamOutage: true,
        };
      }

      const obj = parsed as Record<string, unknown>;
      const hasJsonErrorStatus =
        obj.status === 'error' ||
        typeof obj.error === 'string';

      if (!response.ok || hasJsonErrorStatus) {
        const upstreamCode = asNonEmptyString(obj.code) || '';
        const rawUpstreamMsg =
          upstreamCode === 'AUTH_001'
            ? 'API key is missing (AUTH_001). Configure x-api-key (ffc_...) in Admin Panel.'
            : upstreamCode === 'AUTH_002'
            ? 'API key is invalid or expired (AUTH_002). Update x-api-key (ffc_...) in Admin Panel.'
            : asNonEmptyString(obj.error) ||
              asNonEmptyString(obj.message) ||
              asNonEmptyString(obj.detail) ||
              `HTTP ${response.status}`;
        const upstreamMsg = redactSecretStrings(rawUpstreamMsg, reqSpec.secretUsed);
        const isBusyOrOutageMsg =
          /busy|rate.?limit|try again|unavailable|timeout|overloaded|too many|maintenance|failed to fetch/i.test(
            upstreamMsg
          );
        const statusOut = response.ok
          ? isBusyOrOutageMsg
            ? 503
            : /not found/i.test(upstreamMsg)
            ? 404
            : /region|server/i.test(upstreamMsg)
            ? 400
            : /uid/i.test(upstreamMsg)
            ? 400
            : 503
          : isBusyOrOutageMsg && response.status === 400
          ? 503
          : response.status;

        const isNotFound =
          !isBusyOrOutageMsg &&
          (statusOut === 404 || (statusOut === 400 && /not found/i.test(upstreamMsg))) &&
          !isRenderNoServer;
        const isAuthFail = statusOut === 401 || statusOut === 403;
        const isRegionUnsupported =
          !isBusyOrOutageMsg &&
          !isNotFound &&
          statusOut === 400 &&
          /region|server/i.test(upstreamMsg);
        const isInvalidUid =
          !isBusyOrOutageMsg &&
          !isNotFound &&
          statusOut === 400 &&
          !isRegionUnsupported;
        const isTimeout = statusOut === 504;

        const errorCode: LookupErrorCode = isBusyOrOutageMsg
          ? 'PROVIDER_UNAVAILABLE'
          : isNotFound
          ? 'ACCOUNT_NOT_FOUND'
          : isRegionUnsupported
          ? 'REGION_UNSUPPORTED'
          : isInvalidUid
          ? 'INVALID_UID'
          : isTimeout
          ? 'TIMEOUT'
          : 'PROVIDER_UNAVAILABLE';

        return {
          ok: false,
          status: isNotFound ? 404 : statusOut,
          contentType,
          latencyMs,
          endpointTested: safeEndpoint,
          error: isAuthFail
            ? `فشل التحقق من مفتاح API للمزود (HTTP ${statusOut}): ${upstreamMsg}`
            : isNotFound
            ? `الحساب غير موجود لدى المزود (HTTP 404): ${upstreamMsg}`
            : isRegionUnsupported
            ? `المنطقة المختارة غير مدعومة لدى المزود (HTTP 400): ${upstreamMsg}`
            : isTimeout
            ? `انتهت مهلة الاتصال بمزود API (HTTP 504 Timeout): ${upstreamMsg}`
            : `تعذّر تلبية الطلب من مزود API (HTTP ${statusOut}): ${upstreamMsg}`,
          errorCode,
          diagnosticDetail: `HTTP ${statusOut} from ${safeEndpoint} [${errorCode}]: ${upstreamMsg}`,
          upstreamOutage:
            errorCode === 'PROVIDER_UNAVAILABLE' || errorCode === 'TIMEOUT',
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
      errorCode: 'PROVIDER_UNAVAILABLE',
      diagnosticDetail: 'Redirect loop blocked.',
      upstreamOutage: true,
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
    const detail = redactSecretStrings(
      err instanceof Error ? err.message : 'Network error',
      reqSpec.secretUsed
    );
    return {
      ok: false,
      status: isTimeout ? 504 : 503,
      contentType: 'none',
      latencyMs,
      endpointTested: safeEndpoint,
      error: isTimeout
        ? `انتهت مهلة الاتصال بمزود API (${effectiveTimeout}ms Timeout).`
        : `تعذّر الاتصال بمزود API: ${detail}`,
      errorCode: isTimeout ? 'TIMEOUT' : 'PROVIDER_UNAVAILABLE',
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
  const explicitRootPath = mapping.rootDataPath?.trim() || '';
  let resolvedRootPath = explicitRootPath || '$';
  let rootObj: unknown = explicitRootPath
    ? extractJsonByPath(rawJson, explicitRootPath)
    : rawJson;

  if (!rootObj || typeof rootObj !== 'object' || Array.isArray(rootObj)) {
    const rawKeys =
      rawJson && typeof rawJson === 'object' && !Array.isArray(rawJson)
        ? Object.keys(rawJson as Record<string, unknown>).slice(0, 20).join(', ')
        : 'none';
    return {
      ok: false,
      error: 'مسار البيانات الأساسي (Root Data Path: "' + explicitRootPath + '") غير موجود أو ليس كائناً في استجابة JSON.',
      diagnosticDetail: 'MAPPING_ERROR: rootDataPath "' + explicitRootPath + '" resolved to ' + (Array.isArray(rootObj) ? 'array' : typeof rootObj) + '. Available response keys: [' + rawKeys + '].',
    };
  }

  // Providers may wrap player fields in an envelope such as { data: { basicInfo: { nickname } } }.
  // An explicit rootDataPath remains authoritative. Otherwise, unwrap only when the configured nickname path resolves.
  let nickname = asNonEmptyString(extractJsonByPath(rootObj, mapping.nicknamePath));
  if (!explicitRootPath && !nickname) {
    for (const envelopeKey of ['data', 'result', 'response', 'payload']) {
      const candidate = extractJsonByPath(rawJson, envelopeKey);
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) continue;
      const candidateNickname = asNonEmptyString(extractJsonByPath(candidate, mapping.nicknamePath));
      if (candidateNickname) {
        rootObj = candidate;
        resolvedRootPath = envelopeKey;
        nickname = candidateNickname;
        break;
      }
    }
  }

  if (!nickname) {
    const listKeys = (value: unknown): string => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return 'none';
      return Object.keys(value as Record<string, unknown>).slice(0, 20).join(', ') || 'none';
    };
    const rawKeys = listKeys(rawJson);
    const rootKeys = listKeys(rootObj);
    const dataKeys = listKeys(extractJsonByPath(rawJson, 'data'));
    const configuredPath = mapping.nicknamePath?.trim() || '(empty)';
    const candidatePaths = [
      configuredPath,
      'data.' + configuredPath,
      'result.' + configuredPath,
      'response.' + configuredPath,
      'payload.' + configuredPath,
    ].filter((path, index, all) => Boolean(path) && all.indexOf(path) === index);
    const candidateSummary = candidatePaths.map((path) => {
      const value = extractJsonByPath(rawJson, path);
      const kind = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
      const state = asNonEmptyString(value) ? 'non-empty' : 'missing/empty';
      return path + '=' + kind + ' (' + state + ')';
    }).join('; ');
    return {
      ok: false,
      error: 'Mapping Error: تعذر استخراج Nickname من المسار "' + configuredPath + '" بعد استجابة HTTP صالحة.',
      diagnosticDetail: 'MAPPING_ERROR: configured nicknamePath="' + configuredPath + '", rootDataPath="' + (explicitRootPath || '(auto)') + '", resolvedRoot="' + resolvedRootPath + '". Available top-level keys: [' + rawKeys + ']. Resolved-root keys: [' + rootKeys + ']. data keys: [' + dataKeys + ']. Candidate paths: ' + candidateSummary + '.',
    };
  }

  const nicknameValue = nickname;
  const resolvedUid =
    asNonEmptyString(extractJsonByPath(rootObj, mapping.uidPath)) || uid;
  const levelNum = asNumberOrUndefined(
    extractJsonByPath(rootObj, mapping.levelPath)
  );
  const likesNum = asNumberOrUndefined(
    extractJsonByPath(rootObj, mapping.likesPath)
  );
  const accountRegion = asCleanOptionalField(
    extractJsonByPath(rootObj, mapping.regionPath)
  )?.toUpperCase();
  const brRank = asCleanOptionalField(extractJsonByPath(rootObj, mapping.rankPath));
  const brMaxRank = asCleanOptionalField(
    extractJsonByPath(rootObj, mapping.maxRankPath)
  );
  const brPoints = asNumberOrUndefined(
    extractJsonByPath(rootObj, mapping.rankingPointsPath)
  );
  const csRank = asCleanOptionalField(extractJsonByPath(rootObj, mapping.csRankPath));
  const csMaxRank = asCleanOptionalField(
    extractJsonByPath(rootObj, mapping.csMaxRankPath)
  );
  const csStars = asNumberOrUndefined(
    extractJsonByPath(rootObj, mapping.csPointsPath)
  );
  const guildName = asCleanOptionalField(
    extractJsonByPath(rootObj, mapping.guildNamePath)
  );
  const guildId = asCleanOptionalField(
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
  const avatarUrl = asCleanOptionalField(
    extractJsonByPath(rootObj, mapping.avatarUrlPath)
  );
  const bannerUrl = asCleanOptionalField(
    extractJsonByPath(rootObj, mapping.bannerUrlPath)
  );
  const signature = asCleanOptionalField(
    extractJsonByPath(rootObj, mapping.signaturePath)
  );
  const rawCreated = extractJsonByPath(rootObj, mapping.createdAtPath);
  const rawLastLogin = extractJsonByPath(rootObj, mapping.lastLoginAtPath);
  const rootForTs = rootObj as Record<string, unknown>;
  const allFieldsList = Array.isArray(rootForTs.all_fields)
    ? (rootForTs.all_fields as Array<{ key?: unknown; value?: unknown }>)
    : [];
  const findAllFieldValue = (keyName: string): unknown => {
    const match = allFieldsList.find(
      (f) => f && typeof f.key === 'string' && f.key.toLowerCase() === keyName.toLowerCase()
    );
    return match?.value;
  };
  const createdTs = parseExactTimestamp(
    findAllFieldValue('created_at') ??
      rawCreated ??
      rootForTs.created_at ??
      rootForTs.AccountCreateTime
  );
  const lastLoginTs = parseExactTimestamp(
    findAllFieldValue('last_login') ??
      rawLastLogin ??
      rootForTs.last_login ??
      rootForTs.AccountLastLogin
  );
  const accountCreatedAt = createdTs?.iso ?? parseTimestampIso(rawCreated);
  const lastLogin = lastLoginTs?.iso ?? parseTimestampIso(rawLastLogin);
  const creditScore = asNumberOrUndefined(
    extractJsonByPath(rootObj, mapping.creditScorePath)
  );

  const parseIdList = (val: unknown): string[] => {
    if (Array.isArray(val)) {
      return val
        .map((v) => asNonEmptyString(v))
        .filter((s): s is string => Boolean(s && /^\d+$/.test(s) && Number(s) > 0));
    }
    if (typeof val === 'string' && val.trim().startsWith('[')) {
      try {
        const parsed = JSON.parse(val);
        if (Array.isArray(parsed)) {
          return parsed
            .map((v) => asNonEmptyString(v))
            .filter((s): s is string => Boolean(s && /^\d+$/.test(s) && Number(s) > 0));
        }
      } catch {
        return [];
      }
    }
    return [];
  };

  // Extract optional AuraFFX-compatible extended profile, pet, skills, badges & equipment metadata
  const rootRecord = rootObj as Record<string, unknown>;
  let rawDataParsed: Record<string, unknown> | null = null;
  if (typeof rootRecord.raw_data === 'string' && rootRecord.raw_data.trim().startsWith('{')) {
    try {
      rawDataParsed = JSON.parse(rootRecord.raw_data) as Record<string, unknown>;
    } catch {
      rawDataParsed = null;
    }
  }
  const eqRawInfo =
    rawDataParsed?.EquippedItemsInfo && typeof rawDataParsed.EquippedItemsInfo === 'object'
      ? (rawDataParsed.EquippedItemsInfo as Record<string, unknown>)
      : null;

  const expNum = asNumberOrUndefined(rootRecord.exp);
  const seasonId = asNumberOrUndefined(rootRecord.season_id ?? rawDataParsed?.SeasonId);
  const releaseVersion = asCleanOptionalField(rootRecord.release_version ?? rawDataParsed?.ReleaseVersion);
  const regionName = asCleanOptionalField(rootRecord.region_name);
  const regionFlag = asCleanOptionalField(rootRecord.region_flag);
  const booyahPassBadges = asNumberOrUndefined(
    rootRecord.bp_badges ?? rootRecord.equipped_bp_badges ?? eqRawInfo?.EquippedBPBadges
  );
  const hasBooyahPass =
    rootRecord.has_elite_pass === true ||
    rootRecord.fire_pass === true ||
    /active|true|yes/i.test(String(rootRecord.booyah_pass || ''))
      ? true
      : rootRecord.has_elite_pass === false && rootRecord.booyah_pass === 'None'
      ? false
      : undefined;
  const primeLevel = asNumberOrUndefined(rootRecord.prime_level);
  const rawPrimeBanner = asCleanOptionalField(
    rootRecord.prime_banner ??
      rootRecord.prime_banner_url ??
      rootRecord.primeBannerUrl ??
      rootRecord.primeBanner ??
      rawDataParsed?.PrimeBanner ??
      rawDataParsed?.prime_banner ??
      rawDataParsed?.prime_banner_url ??
      findAllFieldValue('prime_banner') ??
      findAllFieldValue('prime_banner_url')
  );
  const titleId = asCleanOptionalField(rootRecord.title);
  const diamondCost = asNumberOrUndefined(rootRecord.diamond_cost);
  const guildCapacity = asNumberOrUndefined(rootRecord.guild_capacity);
  const guildInfoRaw =
    rawDataParsed?.GuildInfo && typeof rawDataParsed.GuildInfo === 'object'
      ? (rawDataParsed.GuildInfo as Record<string, unknown>)
      : null;
  const guildOwnerRaw =
    rawDataParsed?.GuildOwnerInfo && typeof rawDataParsed.GuildOwnerInfo === 'object'
      ? (rawDataParsed.GuildOwnerInfo as Record<string, unknown>)
      : null;
  const guildCaptainId = asCleanOptionalField(
    rootRecord.guild_owner_id ??
      rootRecord.guild_leader_uid ??
      guildInfoRaw?.GuildOwner ??
      guildOwnerRaw?.accountId
  );
  const guildCaptainName = asCleanOptionalField(
    rootRecord.guild_leader_name ?? guildOwnerRaw?.nickname
  );
  const guildCaptainLevel = asNumberOrUndefined(
    rootRecord.guild_leader_level ?? guildOwnerRaw?.level
  );
  const gender = asCleanOptionalField(rootRecord.gender);
  const characterId = asCleanOptionalField(
    rootRecord.avatar_id ?? rootRecord.character_id
  );
  const characterName = asCleanOptionalField(rootRecord.character_name);

  const equippedSkillsRaw = parseIdList(
    rootRecord.equipped_skills ?? eqRawInfo?.EquippedSkills
  );
  const equippedSkills =
    equippedSkillsRaw.length > 0 ? Array.from(new Set(equippedSkillsRaw)) : undefined;

  const valObj =
    rootRecord.valuation && typeof rootRecord.valuation === 'object'
      ? (rootRecord.valuation as Record<string, unknown>)
      : null;
  const valuation =
    valObj && (valObj.usd || valObj.bdt || valObj.rarity_tier)
      ? {
          usd: asCleanOptionalField(valObj.usd),
          bdt: asCleanOptionalField(valObj.bdt),
          rarityTier: asCleanOptionalField(valObj.rarity_tier),
        }
      : undefined;

  const petObj =
    rootRecord.pet && typeof rootRecord.pet === 'object'
      ? (rootRecord.pet as Record<string, unknown>)
      : null;
  const petName = asCleanOptionalField(petObj?.name ?? rootRecord.pet_name);
  const petLevel = asNumberOrUndefined(petObj?.level ?? rootRecord.pet_level);
  const petExp = asNumberOrUndefined(petObj?.exp ?? rootRecord.pet_exp);
  const petId = asCleanOptionalField(petObj?.id ?? rootRecord.pet_id);
  const petSkinId = asCleanOptionalField(petObj?.skin_id ?? rootRecord.pet_skin_id);
  const petSkillId = asCleanOptionalField(petObj?.skill_id ?? rootRecord.pet_selected_skill_id);

  const eqObj =
    rootRecord.equipment && typeof rootRecord.equipment === 'object'
      ? (rootRecord.equipment as Record<string, unknown>)
      : null;

  const itemMap = new Map<string, FreeFireEquippedItem>();
  const decoMap = new Map<string, FreeFireDecorationItem>();
  const badgeMap = new Map<string, FreeFireBadgeItem>();
  const sourceTag = config.id === 'auraffx-ff-api' ? 'auraffx' : 'primary';

  const addEqItem = (id: string | undefined, category: string, name: string) => {
    if (!id || !/^\d+$/.test(id) || Number(id) <= 0) return;
    if (!itemMap.has(id)) {
      itemMap.set(id, { id, category, name, imageUrl: '', source: sourceTag });
    }
  };
  const addDeco = (id: string | undefined, category: string, name: string) => {
    if (!id || !/^\d+$/.test(id) || Number(id) <= 0) return;
    if (!decoMap.has(id)) {
      decoMap.set(id, { id, category, name });
    }
  };
  const addBadge = (id: string | undefined, name: string) => {
    if (!id || !/^\d+$/.test(id) || Number(id) <= 0) return;
    if (!badgeMap.has(id)) {
      badgeMap.set(id, { id, name });
    }
  };

  const basicInfoObj =
    rootRecord.basicInfo && typeof rootRecord.basicInfo === 'object'
      ? (rootRecord.basicInfo as Record<string, unknown>)
      : null;
  const mediaInfoObj =
    rootRecord.mediaInfo && typeof rootRecord.mediaInfo === 'object'
      ? (rootRecord.mediaInfo as Record<string, unknown>)
      : null;
  const imagesObj =
    rootRecord.images && typeof rootRecord.images === 'object'
      ? (rootRecord.images as Record<string, unknown>)
      : null;

  const avId = asCleanOptionalField(
    eqObj?.avatar_id ??
      rootRecord.equipped_avatar_id ??
      rootRecord.avatar_id ??
      eqRawInfo?.EquippedAvatarId ??
      basicInfoObj?.headPic
  );
  const bnId = asCleanOptionalField(
    eqObj?.banner_id ??
      rootRecord.equipped_banner_id ??
      rootRecord.banner_id ??
      rootRecord.bannerId ??
      eqRawInfo?.EquippedBannerId ??
      basicInfoObj?.bannerId
  );
  if (avId) {
    addEqItem(avId, 'أفاتار / Avatar', `Avatar #${avId}`);
    addDeco(avId, 'أفاتار / Avatar', `Avatar #${avId}`);
  }
  if (bnId) {
    addEqItem(bnId, 'بانر / Banner', `Banner #${bnId}`);
    addDeco(bnId, 'بانر / Banner', `Banner #${bnId}`);
  }

  const pinId = asCleanOptionalField(rootRecord.pin_id ?? eqRawInfo?.EquippedPinId);
  if (pinId) addDeco(pinId, 'دبوس / Pin', `Pin #${pinId}`);

  const badgeId = asCleanOptionalField(rootRecord.badge_id);
  if (badgeId) addBadge(badgeId, `Badge #${badgeId}`);

  const bpId = asCleanOptionalField(rootRecord.equipped_bp_id ?? eqRawInfo?.EquippedBPID);
  if (bpId) addBadge(bpId, `Booyah Pass #${bpId}`);

  const facePaintId = asCleanOptionalField(rootRecord.face_paint_id);
  if (facePaintId) addEqItem(facePaintId, 'طلاء وجه / Face Paint', `Face Paint #${facePaintId}`);

  const headId = asCleanOptionalField(rootRecord.head_id);
  if (headId) addEqItem(headId, 'خوذة / Headgear', `Headgear #${headId}`);

  const maskId = asCleanOptionalField(rootRecord.mask_id);
  if (maskId) addEqItem(maskId, 'قناع / Mask', `Mask #${maskId}`);

  const bottomId = asCleanOptionalField(rootRecord.bottom_id);
  if (bottomId) addEqItem(bottomId, 'بنطال / Bottom', `Bottom #${bottomId}`);

  const shoeId = asCleanOptionalField(rootRecord.shoe_id);
  if (shoeId) addEqItem(shoeId, 'حذاء / Shoes', `Shoes #${shoeId}`);

  for (const w of parseIdList(
    eqObj?.weapons ?? rootRecord.equipped_weapon ?? eqRawInfo?.EquippedWeapon ?? rootRecord.equipped_gun_id
  )) {
    addEqItem(w, 'سكن سلاح / Weapon Skin', `Weapon #${w}`);
  }
  for (const o of parseIdList(
    eqObj?.outfits ?? rootRecord.equipped_outfit ?? eqRawInfo?.EquippedOutfit ?? rootRecord.equipped_bundle ?? rootRecord.bundles
  )) {
    addEqItem(o, 'أزياء / Outfit', `Outfit #${o}`);
  }
  for (const v of parseIdList(
    eqObj?.vehicles ?? rootRecord.equipped_vehicle ?? rootRecord.vehicle_id ?? rootRecord.vehicles ?? eqRawInfo?.EquippedVehicle
  )) {
    addEqItem(v, 'مركبة / Vehicle', `Vehicle #${v}`);
  }

  const emoteMap = new Map<string, FreeFireEquippedItem>();
  for (const em of parseIdList(
    eqObj?.emotes ?? rootRecord.equipped_emotes ?? rootRecord.emotes ?? rootRecord.equipped_emote_id ?? eqRawInfo?.EquippedEmote
  )) {
    if (!emoteMap.has(em)) {
      emoteMap.set(em, {
        id: em,
        category: 'تعبيرات / Emote',
        name: `Emote #${em}`,
        imageUrl: '',
        source: sourceTag,
      });
    }
  }
  const emotes = Array.from(emoteMap.values());

  const equippedItems = Array.from(itemMap.values());
  const decorations = Array.from(decoMap.values());
  const badges = Array.from(badgeMap.values());

  // Validate any mapped or raw avatar/banner URLs so broken or unsafe URLs are never passed to UI
  const mappedOrRawAvatar =
    avatarUrl ??
    asCleanOptionalField(
      rootRecord.avatar_image ??
        rootRecord.avatarUrl ??
        rootRecord.avatar_url ??
        rootRecord.avatarImage ??
        rootRecord.equipped_avatar_url ??
        mediaInfoObj?.avatarUrl ??
        imagesObj?.avatar ??
        findAllFieldValue('avatar_image') ??
        findAllFieldValue('avatar_url')
    );
  const mappedOrRawBanner =
    bannerUrl ??
    asCleanOptionalField(
      rootRecord.banner_image ??
        rootRecord.bannerUrl ??
        rootRecord.banner_url ??
        rootRecord.bannerImage ??
        rootRecord.banner ??
        rootRecord.equipped_banner_url ??
        mediaInfoObj?.bannerUrl ??
        imagesObj?.banner ??
        basicInfoObj?.bannerUrl ??
        findAllFieldValue('banner_image') ??
        findAllFieldValue('banner_url') ??
        findAllFieldValue('banner')
    );
  const rawPetImageUrl = asCleanOptionalField(
    petObj?.image_url ?? petObj?.imageUrl ?? rootRecord.pet_image ?? rootRecord.petImageUrl
  );
  const rawPetSkinImageUrl = asCleanOptionalField(
    petObj?.skin_image_url ?? rootRecord.pet_skin_image ?? rootRecord.petSkinImageUrl
  );
  const rawCharacterImageUrl = asCleanOptionalField(
    rootRecord.character_image ?? rootRecord.characterImageUrl
  );

  const safeAvatarUrl =
    mappedOrRawAvatar && isSafeDisplayImageUrl(mappedOrRawAvatar)
      ? mappedOrRawAvatar
      : undefined;
  const safeBannerUrl =
    mappedOrRawBanner && isSafeDisplayImageUrl(mappedOrRawBanner)
      ? mappedOrRawBanner
      : undefined;
  const safePetImageUrl =
    rawPetImageUrl && isSafeDisplayImageUrl(rawPetImageUrl) ? rawPetImageUrl : undefined;
  const safePetSkinImageUrl =
    rawPetSkinImageUrl && isSafeDisplayImageUrl(rawPetSkinImageUrl)
      ? rawPetSkinImageUrl
      : undefined;
  const safeCharacterImageUrl =
    rawCharacterImageUrl && isSafeDisplayImageUrl(rawCharacterImageUrl)
      ? rawCharacterImageUrl
      : undefined;
  const safePrimeBannerUrl =
    rawPrimeBanner && isSafeDisplayImageUrl(rawPrimeBanner)
      ? rawPrimeBanner
      : undefined;

  const validatedFields: string[] = ['nickname'];
  if (levelNum !== undefined) validatedFields.push('level');
  if (likesNum !== undefined) validatedFields.push('likes');
  if (accountRegion) validatedFields.push('region');
  if (brRank) validatedFields.push('rank');
  if (csRank) validatedFields.push('csRank');
  if (guildName) validatedFields.push('guildName');
  if (banStatus !== 'Unknown') validatedFields.push('banStatus');

  const fieldSources: Record<string, FreeFireDataSourceTag> = {
    nickname: sourceTag,
  };
  if (levelNum !== undefined) fieldSources.level = sourceTag;
  if (likesNum !== undefined) fieldSources.likes = sourceTag;
  if (brRank) fieldSources.brRank = sourceTag;
  if (csRank) fieldSources.csRank = sourceTag;
  if (guildName) fieldSources.guildName = sourceTag;
  if (guildCaptainId) fieldSources.guildCaptainId = sourceTag;
  if (accountCreatedAt) fieldSources.accountCreatedAt = sourceTag;
  if (lastLogin) fieldSources.lastLogin = sourceTag;
  if (equippedItems.length > 0) fieldSources.equippedItems = sourceTag;

  const accountAge = accountCreatedAt
    ? computeExactAccountAge(accountCreatedAt)
    : undefined;

  const accountType = asCleanOptionalField(
    rootRecord.account_type ?? rootRecord.accountType ?? rawDataParsed?.AccountType
  );
  const veteranLabel = asCleanOptionalField(
    rootRecord.veteran_label ?? rootRecord.veteranLabel
  );
  const isDeleted =
    typeof rootRecord.is_deleted === 'boolean'
      ? rootRecord.is_deleted
      : typeof rootRecord.isDeleted === 'boolean'
      ? rootRecord.isDeleted
      : undefined;
  const diamondsSpent = asNumberOrUndefined(
    rootRecord.diamonds_spent ?? rootRecord.diamondsSpent ?? diamondCost
  );

  // Preserve safe unmapped top-level scalar fields into extraFields for flexible provider payloads
  const knownCoreKeys = new Set([
    'uid', 'accountId', 'account_id', 'id', 'name', 'nickname', 'level', 'exp',
    'likes', 'liked', 'region', 'region_name', 'region_flag', 'br_rank', 'br_max_rank',
    'br_rank_point', 'cs_rank', 'cs_max_rank', 'cs_points', 'guild_name', 'guild_id',
    'guild_level', 'guild_members', 'guild_capacity', 'guild_owner_id', 'guild_leader_uid',
    'guild_leader_name', 'guild_leader_level', 'signature', 'gender', 'avatar_id',
    'character_id', 'character_name', 'created_at', 'last_login', 'credit_score',
    'prime_level', 'prime_banner', 'prime_banner_url', 'primeBannerUrl', 'primeBanner',
    'diamond_cost', 'diamonds_spent', 'diamondsSpent', 'bp_badges',
    'has_elite_pass', 'booyah_pass', 'fire_pass', 'release_version', 'season_id',
    'account_type', 'accountType', 'veteran_label', 'veteranLabel', 'is_deleted', 'isDeleted',
    'banner_image', 'raw_data', 'all_fields', 'status', 'success', 'error', 'message',
  ]);
  const extraFields: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(rootRecord)) {
    if (knownCoreKeys.has(k)) continue;
    if (/(api[_-]?key|secret|token|password|cookie|authorization|auth)/i.test(k)) continue;
    if (v === null || v === undefined || v === 'None' || v === '') continue;
    if (typeof v === 'string' && v.trim() && v.length <= 160) {
      extraFields[k] = v.trim();
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      extraFields[k] = v;
    } else if (typeof v === 'boolean') {
      extraFields[k] = v;
    }
    if (Object.keys(extraFields).length >= 25) break;
  }

  const profile: FreeFireAccountProfile = {
    uid: resolvedUid,
    region,
    accountRegion,
    regionName,
    regionFlag,
    seasonId: seasonId !== undefined ? Math.trunc(seasonId) : undefined,
    releaseVersion,
    nickname,
    level: levelNum !== undefined && levelNum >= 0 ? Math.trunc(levelNum) : null,
    exp: expNum !== undefined && expNum >= 0 ? Math.trunc(expNum) : undefined,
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
    guildCapacity,
    guildCaptainId,
    guildCaptainName,
    guildCaptainLevel: guildCaptainLevel !== undefined ? Math.trunc(guildCaptainLevel) : undefined,
    booyahPassBadges: booyahPassBadges !== undefined ? Math.trunc(booyahPassBadges) : undefined,
    hasBooyahPass,
    primeLevel: primeLevel !== undefined ? Math.trunc(primeLevel) : undefined,
    primeBannerUrl: safePrimeBannerUrl,
    titleId,
    diamondCost: diamondCost !== undefined ? Math.trunc(diamondCost) : undefined,
    diamondsSpent: diamondsSpent !== undefined ? Math.trunc(diamondsSpent) : undefined,
    accountType,
    veteranLabel,
    isDeleted,
    signature,
    gender,
    accountCreatedAt,
    accountCreatedDate: createdTs?.date,
    accountCreatedTime: createdTs?.time || undefined,
    accountCreatedTimezone: createdTs?.timezone,
    accountCreatedYear: accountCreatedAt
      ? new Date(accountCreatedAt).getUTCFullYear()
      : undefined,
    lastLogin,
    lastLoginDate: lastLoginTs?.date,
    lastLoginTime: lastLoginTs?.time || undefined,
    lastLoginTimezone: lastLoginTs?.timezone,
    accountAge,
    creditScore,
    characterId,
    characterName,
    characterImageUrl: safeCharacterImageUrl,
    equippedSkills,
    petName,
    petLevel,
    petExp,
    petId,
    petSkinId,
    petSkillId,
    petImageUrl: safePetImageUrl,
    petSkinImageUrl: safePetSkinImageUrl,
    equippedItems: equippedItems.length > 0 ? equippedItems : undefined,
    emotes: emotes.length > 0 ? emotes : undefined,
    badges: badges.length > 0 ? badges : undefined,
    decorations: decorations.length > 0 ? decorations : undefined,
    valuation,
    avatarUrl: safeAvatarUrl,
    bannerUrl: safeBannerUrl,
    banStatus,
    extraFields: Object.keys(extraFields).length > 0 ? extraFields : undefined,
    providerName: config.name,
    fieldSources,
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
  const endpointTested = sanitizeEndpointForDisplay(
    `${(config.baseUrl || '').replace(/\/+$/, '')}${config.endpoint || '/'}`
  );
  const cleanUid = uid.trim();
  if (!/^\d{6,12}$/.test(cleanUid)) {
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
      error: `المنطقة (${region}) غير مدعومة من مزود ${config.name}. المناطق المدعومة: ${config.supportedRegions.join('، ')}.`,
      diagnosticDetail: `Requested region "${region}" not in ${config.name} supportedRegions.`,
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
        endpointTested,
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
        endpointTested,
        errorCode: 'PROVIDER_UNAVAILABLE',
        upstreamOutage: false,
        error: baseCheck.error,
        diagnosticDetail: baseCheck.error,
      };
    }
  }

  // Deduplicate simultaneous identical live requests
  const shouldDedupe = !options.fetchImpl && !options.bypassCache;
  if (shouldDedupe) {
    const existingFlight = inFlightGenericLookups.get(cacheKey);
    if (existingFlight) {
      return existingFlight;
    }
  }

  const runLookup = async () => {
    const reqSpec = buildOutgoingRequest(config, cleanUid, region);
    const fetchRes = await fetchJsonWithGuard(
      reqSpec,
      config.timeoutMs || 8000,
      options.fetchImpl
    );

    if (!fetchRes.ok) {
      return {
        ok: false as const,
        status: fetchRes.status,
        httpStatus: fetchRes.status,
        contentType: fetchRes.contentType,
        latencyMs: fetchRes.latencyMs,
        endpointTested: fetchRes.endpointTested,
        error: fetchRes.error,
        errorCode: fetchRes.errorCode,
        diagnosticDetail: fetchRes.diagnosticDetail,
        upstreamOutage: fetchRes.upstreamOutage,
      };
    }

    const mapped = mapJsonToProfile(fetchRes.json, cleanUid, region, config);
    if (!mapped.ok) {
      return {
        ok: false as const,
        // The upstream HTTP request succeeded; this is a response-mapping failure,
        // not an upstream HTTP 502/5xx outage.
        status: 422,
        httpStatus: fetchRes.status,
        contentType: fetchRes.contentType,
        latencyMs: fetchRes.latencyMs,
        endpointTested: fetchRes.endpointTested,
        error: mapped.error,
        errorCode: 'MAPPING_ERROR' as const,
        diagnosticDetail: mapped.diagnosticDetail,
        upstreamOutage: false,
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
      ok: true as const,
      profile: mapped.profile,
      httpStatus: fetchRes.status,
      contentType: fetchRes.contentType,
      latencyMs: fetchRes.latencyMs,
      endpointTested: fetchRes.endpointTested,
    };
  };

  if (!shouldDedupe) {
    return runLookup();
  }

  const promise = runLookup().finally(() => {
    inFlightGenericLookups.delete(cacheKey);
  });
  inFlightGenericLookups.set(cacheKey, promise);
  return promise;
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
        healthStatus: 'auth_failed',
        statusLabel: 'Authentication Failed',
        httpStatus: 401,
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
    const classified = classifyProviderHealthStatus({
      ok: false,
      httpStatus: fetchRes.status,
      latencyMs: fetchRes.latencyMs,
      errorCode: fetchRes.errorCode,
      error: fetchRes.error,
      contentType: fetchRes.contentType,
    });
    const statusLabel =
      classified.healthStatus === 'timeout'
        ? 'Timeout'
        : classified.healthStatus === 'auth_failed'
        ? `Authentication Failed (${fetchRes.status})`
        : classified.healthStatus === 'invalid_response'
        ? 'Invalid Response'
        : fetchRes.status === 429
        ? 'Server Error (429)'
        : fetchRes.status === 404
        ? 'Server Error (404)'
        : `Server Error (${fetchRes.status})`;

    return {
      ok: false,
      status: 'error',
      healthStatus: classified.healthStatus,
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
      healthStatus: 'invalid_response',
      statusLabel: `Mapping Error (Upstream HTTP ${fetchRes.status})`,
      // Preserve the real upstream status (normally 200) instead of misreporting
      // a successful HTTP response with an unmapped payload as HTTP 502.
      httpStatus: fetchRes.status,
      errorCode: 'MAPPING_ERROR',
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

  const okClass = classifyProviderHealthStatus({
    ok: true,
    httpStatus: fetchRes.status,
    latencyMs: fetchRes.latencyMs,
  });

  return {
    ok: true,
    status: 'ok',
    healthStatus: okClass.healthStatus,
    statusLabel: okClass.statusLabel,
    httpStatus: fetchRes.status,
    contentType: fetchRes.contentType,
    latencyMs: fetchRes.latencyMs,
    endpointTested: fetchRes.endpointTested,
    message: `تم الاتصال بنجاح بمزود ${config.name} والتحقق من صحة JSON (${fetchRes.latencyMs}ms).`,
    diagnosticDetail: `Verified fields: ${mapped.validatedFields.join(', ')} · Nickname: ${mapped.profile.nickname}`,
    capabilities,
    validatedFields: mapped.validatedFields,
    sampleMappedFields: mapped.sampleMappedFields,
    sanitizedResponsePreview: redactJsonForPreview(fetchRes.json) as Record<string, unknown>,
    schemaFingerprint: computeJsonSchemaFingerprint(fetchRes.json),
    testedAt,
  };
}
;
  let rootObj: unknown = explicitRootPath
    ? extractJsonByPath(rawJson, explicitRootPath)
    : rawJson;

  if (!rootObj || typeof rootObj !== 'object' || Array.isArray(rootObj)) {
    const rawKeys =
      rawJson && typeof rawJson === 'object' && !Array.isArray(rawJson)
        ? Object.keys(rawJson as Record<string, unknown>).slice(0, 20).join(', ')
        : 'none';
    return {
      ok: false,
      error: `مسار البيانات الأساسي (Root Data Path: "${explicitRootPath}") غير موجود أو ليس كائناً في استجابة JSON.`,
      diagnosticDetail: `MAPPING_ERROR: rootDataPath "${explicitRootPath}" resolved to ${Array.isArray(rootObj) ? 'array' : typeof rootObj}. Available response keys: [${rawKeys}].`,
    };
  }

  // Some providers wrap the player object in a response envelope (for example:
  // { ok, uid, region, source, fetchedAt, data: { basicInfo: { nickname } } }).
  // Keep explicit rootDataPath authoritative; otherwise try known envelope keys
  // only when the configured nickname path actually resolves to a non-empty value.
  let nicknameRaw = extractJsonByPath(rootObj, mapping.nicknamePath);
  let nickname = asNonEmptyString(nicknameRaw);
  if (!explicitRootPath && !nickname) {
    for (const envelopeKey of ['data', 'result', 'response', 'payload']) {
      const candidate = extractJsonByPath(rawJson, envelopeKey);
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) continue;
      const candidateNickname = asNonEmptyString(
        extractJsonByPath(candidate, mapping.nicknamePath)
      );
      if (candidateNickname) {
        rootObj = candidate;
        resolvedRootPath = envelopeKey;
        nicknameRaw = candidateNickname;
        nickname = candidateNickname;
        break;
      }
    }
  }

  if (!nickname) {
    const listKeys = (value: unknown): string => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return 'none';
      return Object.keys(value as Record<string, unknown>).slice(0, 20).join(', ') || 'none';
    };
    const rawKeys = listKeys(rawJson);
    const rootKeys = listKeys(rootObj);
    const dataNode = extractJsonByPath(rawJson, 'data');
    const dataKeys = listKeys(dataNode);
    const configuredPath = mapping.nicknamePath?.trim() || '(empty)';
    const candidatePaths = [
      configuredPath,
      `data.${configuredPath}`,
      `result.${configuredPath}`,
      `response.${configuredPath}`,
      `payload.${configuredPath}`,
    ].filter((path, index, all) => path && all.indexOf(path) === index);
    const candidateSummary = candidatePaths.map((path) => {
      const value = extractJsonByPath(rawJson, path);
      const kind = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
      const state = asNonEmptyString(value) ? 'non-empty' : 'missing/empty';
      return `${path}=${kind} (${state})`;
    }).join('; ');
    return {
      ok: false,
      error: `Mapping Error: تعذر استخراج Nickname من المسار "${configuredPath}" بعد استجابة HTTP صالحة.`,
      diagnosticDetail: `MAPPING_ERROR: configured nicknamePath="${configuredPath}", rootDataPath="${explicitRootPath || '(auto)'}", resolvedRoot="${resolvedRootPath}". Available top-level keys: [${rawKeys}]. Resolved-root keys: [${rootKeys}]. data keys: [${dataKeys}]. Candidate paths: ${candidateSummary}.`,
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
  const accountRegion = asCleanOptionalField(
    extractJsonByPath(rootObj, mapping.regionPath)
  )?.toUpperCase();
  const brRank = asCleanOptionalField(extractJsonByPath(rootObj, mapping.rankPath));
  const brMaxRank = asCleanOptionalField(
    extractJsonByPath(rootObj, mapping.maxRankPath)
  );
  const brPoints = asNumberOrUndefined(
    extractJsonByPath(rootObj, mapping.rankingPointsPath)
  );
  const csRank = asCleanOptionalField(extractJsonByPath(rootObj, mapping.csRankPath));
  const csMaxRank = asCleanOptionalField(
    extractJsonByPath(rootObj, mapping.csMaxRankPath)
  );
  const csStars = asNumberOrUndefined(
    extractJsonByPath(rootObj, mapping.csPointsPath)
  );
  const guildName = asCleanOptionalField(
    extractJsonByPath(rootObj, mapping.guildNamePath)
  );
  const guildId = asCleanOptionalField(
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
  const avatarUrl = asCleanOptionalField(
    extractJsonByPath(rootObj, mapping.avatarUrlPath)
  );
  const bannerUrl = asCleanOptionalField(
    extractJsonByPath(rootObj, mapping.bannerUrlPath)
  );
  const signature = asCleanOptionalField(
    extractJsonByPath(rootObj, mapping.signaturePath)
  );
  const rawCreated = extractJsonByPath(rootObj, mapping.createdAtPath);
  const rawLastLogin = extractJsonByPath(rootObj, mapping.lastLoginAtPath);
  const rootForTs = rootObj as Record<string, unknown>;
  const allFieldsList = Array.isArray(rootForTs.all_fields)
    ? (rootForTs.all_fields as Array<{ key?: unknown; value?: unknown }>)
    : [];
  const findAllFieldValue = (keyName: string): unknown => {
    const match = allFieldsList.find(
      (f) => f && typeof f.key === 'string' && f.key.toLowerCase() === keyName.toLowerCase()
    );
    return match?.value;
  };
  const createdTs = parseExactTimestamp(
    findAllFieldValue('created_at') ??
      rawCreated ??
      rootForTs.created_at ??
      rootForTs.AccountCreateTime
  );
  const lastLoginTs = parseExactTimestamp(
    findAllFieldValue('last_login') ??
      rawLastLogin ??
      rootForTs.last_login ??
      rootForTs.AccountLastLogin
  );
  const accountCreatedAt = createdTs?.iso ?? parseTimestampIso(rawCreated);
  const lastLogin = lastLoginTs?.iso ?? parseTimestampIso(rawLastLogin);
  const creditScore = asNumberOrUndefined(
    extractJsonByPath(rootObj, mapping.creditScorePath)
  );

  const parseIdList = (val: unknown): string[] => {
    if (Array.isArray(val)) {
      return val
        .map((v) => asNonEmptyString(v))
        .filter((s): s is string => Boolean(s && /^\d+$/.test(s) && Number(s) > 0));
    }
    if (typeof val === 'string' && val.trim().startsWith('[')) {
      try {
        const parsed = JSON.parse(val);
        if (Array.isArray(parsed)) {
          return parsed
            .map((v) => asNonEmptyString(v))
            .filter((s): s is string => Boolean(s && /^\d+$/.test(s) && Number(s) > 0));
        }
      } catch {
        return [];
      }
    }
    return [];
  };

  // Extract optional AuraFFX-compatible extended profile, pet, skills, badges & equipment metadata
  const rootRecord = rootObj as Record<string, unknown>;
  let rawDataParsed: Record<string, unknown> | null = null;
  if (typeof rootRecord.raw_data === 'string' && rootRecord.raw_data.trim().startsWith('{')) {
    try {
      rawDataParsed = JSON.parse(rootRecord.raw_data) as Record<string, unknown>;
    } catch {
      rawDataParsed = null;
    }
  }
  const eqRawInfo =
    rawDataParsed?.EquippedItemsInfo && typeof rawDataParsed.EquippedItemsInfo === 'object'
      ? (rawDataParsed.EquippedItemsInfo as Record<string, unknown>)
      : null;

  const expNum = asNumberOrUndefined(rootRecord.exp);
  const seasonId = asNumberOrUndefined(rootRecord.season_id ?? rawDataParsed?.SeasonId);
  const releaseVersion = asCleanOptionalField(rootRecord.release_version ?? rawDataParsed?.ReleaseVersion);
  const regionName = asCleanOptionalField(rootRecord.region_name);
  const regionFlag = asCleanOptionalField(rootRecord.region_flag);
  const booyahPassBadges = asNumberOrUndefined(
    rootRecord.bp_badges ?? rootRecord.equipped_bp_badges ?? eqRawInfo?.EquippedBPBadges
  );
  const hasBooyahPass =
    rootRecord.has_elite_pass === true ||
    rootRecord.fire_pass === true ||
    /active|true|yes/i.test(String(rootRecord.booyah_pass || ''))
      ? true
      : rootRecord.has_elite_pass === false && rootRecord.booyah_pass === 'None'
      ? false
      : undefined;
  const primeLevel = asNumberOrUndefined(rootRecord.prime_level);
  const rawPrimeBanner = asCleanOptionalField(
    rootRecord.prime_banner ??
      rootRecord.prime_banner_url ??
      rootRecord.primeBannerUrl ??
      rootRecord.primeBanner ??
      rawDataParsed?.PrimeBanner ??
      rawDataParsed?.prime_banner ??
      rawDataParsed?.prime_banner_url ??
      findAllFieldValue('prime_banner') ??
      findAllFieldValue('prime_banner_url')
  );
  const titleId = asCleanOptionalField(rootRecord.title);
  const diamondCost = asNumberOrUndefined(rootRecord.diamond_cost);
  const guildCapacity = asNumberOrUndefined(rootRecord.guild_capacity);
  const guildInfoRaw =
    rawDataParsed?.GuildInfo && typeof rawDataParsed.GuildInfo === 'object'
      ? (rawDataParsed.GuildInfo as Record<string, unknown>)
      : null;
  const guildOwnerRaw =
    rawDataParsed?.GuildOwnerInfo && typeof rawDataParsed.GuildOwnerInfo === 'object'
      ? (rawDataParsed.GuildOwnerInfo as Record<string, unknown>)
      : null;
  const guildCaptainId = asCleanOptionalField(
    rootRecord.guild_owner_id ??
      rootRecord.guild_leader_uid ??
      guildInfoRaw?.GuildOwner ??
      guildOwnerRaw?.accountId
  );
  const guildCaptainName = asCleanOptionalField(
    rootRecord.guild_leader_name ?? guildOwnerRaw?.nickname
  );
  const guildCaptainLevel = asNumberOrUndefined(
    rootRecord.guild_leader_level ?? guildOwnerRaw?.level
  );
  const gender = asCleanOptionalField(rootRecord.gender);
  const characterId = asCleanOptionalField(
    rootRecord.avatar_id ?? rootRecord.character_id
  );
  const characterName = asCleanOptionalField(rootRecord.character_name);

  const equippedSkillsRaw = parseIdList(
    rootRecord.equipped_skills ?? eqRawInfo?.EquippedSkills
  );
  const equippedSkills =
    equippedSkillsRaw.length > 0 ? Array.from(new Set(equippedSkillsRaw)) : undefined;

  const valObj =
    rootRecord.valuation && typeof rootRecord.valuation === 'object'
      ? (rootRecord.valuation as Record<string, unknown>)
      : null;
  const valuation =
    valObj && (valObj.usd || valObj.bdt || valObj.rarity_tier)
      ? {
          usd: asCleanOptionalField(valObj.usd),
          bdt: asCleanOptionalField(valObj.bdt),
          rarityTier: asCleanOptionalField(valObj.rarity_tier),
        }
      : undefined;

  const petObj =
    rootRecord.pet && typeof rootRecord.pet === 'object'
      ? (rootRecord.pet as Record<string, unknown>)
      : null;
  const petName = asCleanOptionalField(petObj?.name ?? rootRecord.pet_name);
  const petLevel = asNumberOrUndefined(petObj?.level ?? rootRecord.pet_level);
  const petExp = asNumberOrUndefined(petObj?.exp ?? rootRecord.pet_exp);
  const petId = asCleanOptionalField(petObj?.id ?? rootRecord.pet_id);
  const petSkinId = asCleanOptionalField(petObj?.skin_id ?? rootRecord.pet_skin_id);
  const petSkillId = asCleanOptionalField(petObj?.skill_id ?? rootRecord.pet_selected_skill_id);

  const eqObj =
    rootRecord.equipment && typeof rootRecord.equipment === 'object'
      ? (rootRecord.equipment as Record<string, unknown>)
      : null;

  const itemMap = new Map<string, FreeFireEquippedItem>();
  const decoMap = new Map<string, FreeFireDecorationItem>();
  const badgeMap = new Map<string, FreeFireBadgeItem>();
  const sourceTag = config.id === 'auraffx-ff-api' ? 'auraffx' : 'primary';

  const addEqItem = (id: string | undefined, category: string, name: string) => {
    if (!id || !/^\d+$/.test(id) || Number(id) <= 0) return;
    if (!itemMap.has(id)) {
      itemMap.set(id, { id, category, name, imageUrl: '', source: sourceTag });
    }
  };
  const addDeco = (id: string | undefined, category: string, name: string) => {
    if (!id || !/^\d+$/.test(id) || Number(id) <= 0) return;
    if (!decoMap.has(id)) {
      decoMap.set(id, { id, category, name });
    }
  };
  const addBadge = (id: string | undefined, name: string) => {
    if (!id || !/^\d+$/.test(id) || Number(id) <= 0) return;
    if (!badgeMap.has(id)) {
      badgeMap.set(id, { id, name });
    }
  };

  const basicInfoObj =
    rootRecord.basicInfo && typeof rootRecord.basicInfo === 'object'
      ? (rootRecord.basicInfo as Record<string, unknown>)
      : null;
  const mediaInfoObj =
    rootRecord.mediaInfo && typeof rootRecord.mediaInfo === 'object'
      ? (rootRecord.mediaInfo as Record<string, unknown>)
      : null;
  const imagesObj =
    rootRecord.images && typeof rootRecord.images === 'object'
      ? (rootRecord.images as Record<string, unknown>)
      : null;

  const avId = asCleanOptionalField(
    eqObj?.avatar_id ??
      rootRecord.equipped_avatar_id ??
      rootRecord.avatar_id ??
      eqRawInfo?.EquippedAvatarId ??
      basicInfoObj?.headPic
  );
  const bnId = asCleanOptionalField(
    eqObj?.banner_id ??
      rootRecord.equipped_banner_id ??
      rootRecord.banner_id ??
      rootRecord.bannerId ??
      eqRawInfo?.EquippedBannerId ??
      basicInfoObj?.bannerId
  );
  if (avId) {
    addEqItem(avId, 'أفاتار / Avatar', `Avatar #${avId}`);
    addDeco(avId, 'أفاتار / Avatar', `Avatar #${avId}`);
  }
  if (bnId) {
    addEqItem(bnId, 'بانر / Banner', `Banner #${bnId}`);
    addDeco(bnId, 'بانر / Banner', `Banner #${bnId}`);
  }

  const pinId = asCleanOptionalField(rootRecord.pin_id ?? eqRawInfo?.EquippedPinId);
  if (pinId) addDeco(pinId, 'دبوس / Pin', `Pin #${pinId}`);

  const badgeId = asCleanOptionalField(rootRecord.badge_id);
  if (badgeId) addBadge(badgeId, `Badge #${badgeId}`);

  const bpId = asCleanOptionalField(rootRecord.equipped_bp_id ?? eqRawInfo?.EquippedBPID);
  if (bpId) addBadge(bpId, `Booyah Pass #${bpId}`);

  const facePaintId = asCleanOptionalField(rootRecord.face_paint_id);
  if (facePaintId) addEqItem(facePaintId, 'طلاء وجه / Face Paint', `Face Paint #${facePaintId}`);

  const headId = asCleanOptionalField(rootRecord.head_id);
  if (headId) addEqItem(headId, 'خوذة / Headgear', `Headgear #${headId}`);

  const maskId = asCleanOptionalField(rootRecord.mask_id);
  if (maskId) addEqItem(maskId, 'قناع / Mask', `Mask #${maskId}`);

  const bottomId = asCleanOptionalField(rootRecord.bottom_id);
  if (bottomId) addEqItem(bottomId, 'بنطال / Bottom', `Bottom #${bottomId}`);

  const shoeId = asCleanOptionalField(rootRecord.shoe_id);
  if (shoeId) addEqItem(shoeId, 'حذاء / Shoes', `Shoes #${shoeId}`);

  for (const w of parseIdList(
    eqObj?.weapons ?? rootRecord.equipped_weapon ?? eqRawInfo?.EquippedWeapon ?? rootRecord.equipped_gun_id
  )) {
    addEqItem(w, 'سكن سلاح / Weapon Skin', `Weapon #${w}`);
  }
  for (const o of parseIdList(
    eqObj?.outfits ?? rootRecord.equipped_outfit ?? eqRawInfo?.EquippedOutfit ?? rootRecord.equipped_bundle ?? rootRecord.bundles
  )) {
    addEqItem(o, 'أزياء / Outfit', `Outfit #${o}`);
  }
  for (const v of parseIdList(
    eqObj?.vehicles ?? rootRecord.equipped_vehicle ?? rootRecord.vehicle_id ?? rootRecord.vehicles ?? eqRawInfo?.EquippedVehicle
  )) {
    addEqItem(v, 'مركبة / Vehicle', `Vehicle #${v}`);
  }

  const emoteMap = new Map<string, FreeFireEquippedItem>();
  for (const em of parseIdList(
    eqObj?.emotes ?? rootRecord.equipped_emotes ?? rootRecord.emotes ?? rootRecord.equipped_emote_id ?? eqRawInfo?.EquippedEmote
  )) {
    if (!emoteMap.has(em)) {
      emoteMap.set(em, {
        id: em,
        category: 'تعبيرات / Emote',
        name: `Emote #${em}`,
        imageUrl: '',
        source: sourceTag,
      });
    }
  }
  const emotes = Array.from(emoteMap.values());

  const equippedItems = Array.from(itemMap.values());
  const decorations = Array.from(decoMap.values());
  const badges = Array.from(badgeMap.values());

  // Validate any mapped or raw avatar/banner URLs so broken or unsafe URLs are never passed to UI
  const mappedOrRawAvatar =
    avatarUrl ??
    asCleanOptionalField(
      rootRecord.avatar_image ??
        rootRecord.avatarUrl ??
        rootRecord.avatar_url ??
        rootRecord.avatarImage ??
        rootRecord.equipped_avatar_url ??
        mediaInfoObj?.avatarUrl ??
        imagesObj?.avatar ??
        findAllFieldValue('avatar_image') ??
        findAllFieldValue('avatar_url')
    );
  const mappedOrRawBanner =
    bannerUrl ??
    asCleanOptionalField(
      rootRecord.banner_image ??
        rootRecord.bannerUrl ??
        rootRecord.banner_url ??
        rootRecord.bannerImage ??
        rootRecord.banner ??
        rootRecord.equipped_banner_url ??
        mediaInfoObj?.bannerUrl ??
        imagesObj?.banner ??
        basicInfoObj?.bannerUrl ??
        findAllFieldValue('banner_image') ??
        findAllFieldValue('banner_url') ??
        findAllFieldValue('banner')
    );
  const rawPetImageUrl = asCleanOptionalField(
    petObj?.image_url ?? petObj?.imageUrl ?? rootRecord.pet_image ?? rootRecord.petImageUrl
  );
  const rawPetSkinImageUrl = asCleanOptionalField(
    petObj?.skin_image_url ?? rootRecord.pet_skin_image ?? rootRecord.petSkinImageUrl
  );
  const rawCharacterImageUrl = asCleanOptionalField(
    rootRecord.character_image ?? rootRecord.characterImageUrl
  );

  const safeAvatarUrl =
    mappedOrRawAvatar && isSafeDisplayImageUrl(mappedOrRawAvatar)
      ? mappedOrRawAvatar
      : undefined;
  const safeBannerUrl =
    mappedOrRawBanner && isSafeDisplayImageUrl(mappedOrRawBanner)
      ? mappedOrRawBanner
      : undefined;
  const safePetImageUrl =
    rawPetImageUrl && isSafeDisplayImageUrl(rawPetImageUrl) ? rawPetImageUrl : undefined;
  const safePetSkinImageUrl =
    rawPetSkinImageUrl && isSafeDisplayImageUrl(rawPetSkinImageUrl)
      ? rawPetSkinImageUrl
      : undefined;
  const safeCharacterImageUrl =
    rawCharacterImageUrl && isSafeDisplayImageUrl(rawCharacterImageUrl)
      ? rawCharacterImageUrl
      : undefined;
  const safePrimeBannerUrl =
    rawPrimeBanner && isSafeDisplayImageUrl(rawPrimeBanner)
      ? rawPrimeBanner
      : undefined;

  const validatedFields: string[] = ['nickname'];
  if (levelNum !== undefined) validatedFields.push('level');
  if (likesNum !== undefined) validatedFields.push('likes');
  if (accountRegion) validatedFields.push('region');
  if (brRank) validatedFields.push('rank');
  if (csRank) validatedFields.push('csRank');
  if (guildName) validatedFields.push('guildName');
  if (banStatus !== 'Unknown') validatedFields.push('banStatus');

  const fieldSources: Record<string, FreeFireDataSourceTag> = {
    nickname: sourceTag,
  };
  if (levelNum !== undefined) fieldSources.level = sourceTag;
  if (likesNum !== undefined) fieldSources.likes = sourceTag;
  if (brRank) fieldSources.brRank = sourceTag;
  if (csRank) fieldSources.csRank = sourceTag;
  if (guildName) fieldSources.guildName = sourceTag;
  if (guildCaptainId) fieldSources.guildCaptainId = sourceTag;
  if (accountCreatedAt) fieldSources.accountCreatedAt = sourceTag;
  if (lastLogin) fieldSources.lastLogin = sourceTag;
  if (equippedItems.length > 0) fieldSources.equippedItems = sourceTag;

  const accountAge = accountCreatedAt
    ? computeExactAccountAge(accountCreatedAt)
    : undefined;

  const accountType = asCleanOptionalField(
    rootRecord.account_type ?? rootRecord.accountType ?? rawDataParsed?.AccountType
  );
  const veteranLabel = asCleanOptionalField(
    rootRecord.veteran_label ?? rootRecord.veteranLabel
  );
  const isDeleted =
    typeof rootRecord.is_deleted === 'boolean'
      ? rootRecord.is_deleted
      : typeof rootRecord.isDeleted === 'boolean'
      ? rootRecord.isDeleted
      : undefined;
  const diamondsSpent = asNumberOrUndefined(
    rootRecord.diamonds_spent ?? rootRecord.diamondsSpent ?? diamondCost
  );

  // Preserve safe unmapped top-level scalar fields into extraFields for flexible provider payloads
  const knownCoreKeys = new Set([
    'uid', 'accountId', 'account_id', 'id', 'name', 'nickname', 'level', 'exp',
    'likes', 'liked', 'region', 'region_name', 'region_flag', 'br_rank', 'br_max_rank',
    'br_rank_point', 'cs_rank', 'cs_max_rank', 'cs_points', 'guild_name', 'guild_id',
    'guild_level', 'guild_members', 'guild_capacity', 'guild_owner_id', 'guild_leader_uid',
    'guild_leader_name', 'guild_leader_level', 'signature', 'gender', 'avatar_id',
    'character_id', 'character_name', 'created_at', 'last_login', 'credit_score',
    'prime_level', 'prime_banner', 'prime_banner_url', 'primeBannerUrl', 'primeBanner',
    'diamond_cost', 'diamonds_spent', 'diamondsSpent', 'bp_badges',
    'has_elite_pass', 'booyah_pass', 'fire_pass', 'release_version', 'season_id',
    'account_type', 'accountType', 'veteran_label', 'veteranLabel', 'is_deleted', 'isDeleted',
    'banner_image', 'raw_data', 'all_fields', 'status', 'success', 'error', 'message',
  ]);
  const extraFields: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(rootRecord)) {
    if (knownCoreKeys.has(k)) continue;
    if (/(api[_-]?key|secret|token|password|cookie|authorization|auth)/i.test(k)) continue;
    if (v === null || v === undefined || v === 'None' || v === '') continue;
    if (typeof v === 'string' && v.trim() && v.length <= 160) {
      extraFields[k] = v.trim();
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      extraFields[k] = v;
    } else if (typeof v === 'boolean') {
      extraFields[k] = v;
    }
    if (Object.keys(extraFields).length >= 25) break;
  }

  const profile: FreeFireAccountProfile = {
    uid: resolvedUid,
    region,
    accountRegion,
    regionName,
    regionFlag,
    seasonId: seasonId !== undefined ? Math.trunc(seasonId) : undefined,
    releaseVersion,
    nickname,
    level: levelNum !== undefined && levelNum >= 0 ? Math.trunc(levelNum) : null,
    exp: expNum !== undefined && expNum >= 0 ? Math.trunc(expNum) : undefined,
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
    guildCapacity,
    guildCaptainId,
    guildCaptainName,
    guildCaptainLevel: guildCaptainLevel !== undefined ? Math.trunc(guildCaptainLevel) : undefined,
    booyahPassBadges: booyahPassBadges !== undefined ? Math.trunc(booyahPassBadges) : undefined,
    hasBooyahPass,
    primeLevel: primeLevel !== undefined ? Math.trunc(primeLevel) : undefined,
    primeBannerUrl: safePrimeBannerUrl,
    titleId,
    diamondCost: diamondCost !== undefined ? Math.trunc(diamondCost) : undefined,
    diamondsSpent: diamondsSpent !== undefined ? Math.trunc(diamondsSpent) : undefined,
    accountType,
    veteranLabel,
    isDeleted,
    signature,
    gender,
    accountCreatedAt,
    accountCreatedDate: createdTs?.date,
    accountCreatedTime: createdTs?.time || undefined,
    accountCreatedTimezone: createdTs?.timezone,
    accountCreatedYear: accountCreatedAt
      ? new Date(accountCreatedAt).getUTCFullYear()
      : undefined,
    lastLogin,
    lastLoginDate: lastLoginTs?.date,
    lastLoginTime: lastLoginTs?.time || undefined,
    lastLoginTimezone: lastLoginTs?.timezone,
    accountAge,
    creditScore,
    characterId,
    characterName,
    characterImageUrl: safeCharacterImageUrl,
    equippedSkills,
    petName,
    petLevel,
    petExp,
    petId,
    petSkinId,
    petSkillId,
    petImageUrl: safePetImageUrl,
    petSkinImageUrl: safePetSkinImageUrl,
    equippedItems: equippedItems.length > 0 ? equippedItems : undefined,
    emotes: emotes.length > 0 ? emotes : undefined,
    badges: badges.length > 0 ? badges : undefined,
    decorations: decorations.length > 0 ? decorations : undefined,
    valuation,
    avatarUrl: safeAvatarUrl,
    bannerUrl: safeBannerUrl,
    banStatus,
    extraFields: Object.keys(extraFields).length > 0 ? extraFields : undefined,
    providerName: config.name,
    fieldSources,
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
  const endpointTested = sanitizeEndpointForDisplay(
    `${(config.baseUrl || '').replace(/\/+$/, '')}${config.endpoint || '/'}`
  );
  const cleanUid = uid.trim();
  if (!/^\d{6,12}$/.test(cleanUid)) {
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
      error: `المنطقة (${region}) غير مدعومة من مزود ${config.name}. المناطق المدعومة: ${config.supportedRegions.join('، ')}.`,
      diagnosticDetail: `Requested region "${region}" not in ${config.name} supportedRegions.`,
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
        endpointTested,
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
        endpointTested,
        errorCode: 'PROVIDER_UNAVAILABLE',
        upstreamOutage: false,
        error: baseCheck.error,
        diagnosticDetail: baseCheck.error,
      };
    }
  }

  // Deduplicate simultaneous identical live requests
  const shouldDedupe = !options.fetchImpl && !options.bypassCache;
  if (shouldDedupe) {
    const existingFlight = inFlightGenericLookups.get(cacheKey);
    if (existingFlight) {
      return existingFlight;
    }
  }

  const runLookup = async () => {
    const reqSpec = buildOutgoingRequest(config, cleanUid, region);
    const fetchRes = await fetchJsonWithGuard(
      reqSpec,
      config.timeoutMs || 8000,
      options.fetchImpl
    );

    if (!fetchRes.ok) {
      return {
        ok: false as const,
        status: fetchRes.status,
        httpStatus: fetchRes.status,
        contentType: fetchRes.contentType,
        latencyMs: fetchRes.latencyMs,
        endpointTested: fetchRes.endpointTested,
        error: fetchRes.error,
        errorCode: fetchRes.errorCode,
        diagnosticDetail: fetchRes.diagnosticDetail,
        upstreamOutage: fetchRes.upstreamOutage,
      };
    }

    const mapped = mapJsonToProfile(fetchRes.json, cleanUid, region, config);
    if (!mapped.ok) {
      return {
        ok: false as const,
        status: 502,
        httpStatus: fetchRes.status,
        contentType: fetchRes.contentType,
        latencyMs: fetchRes.latencyMs,
        endpointTested: fetchRes.endpointTested,
        error: mapped.error,
        errorCode: 'PROVIDER_UNAVAILABLE' as const,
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
      ok: true as const,
      profile: mapped.profile,
      httpStatus: fetchRes.status,
      contentType: fetchRes.contentType,
      latencyMs: fetchRes.latencyMs,
      endpointTested: fetchRes.endpointTested,
    };
  };

  if (!shouldDedupe) {
    return runLookup();
  }

  const promise = runLookup().finally(() => {
    inFlightGenericLookups.delete(cacheKey);
  });
  inFlightGenericLookups.set(cacheKey, promise);
  return promise;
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
        healthStatus: 'auth_failed',
        statusLabel: 'Authentication Failed',
        httpStatus: 401,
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
    const classified = classifyProviderHealthStatus({
      ok: false,
      httpStatus: fetchRes.status,
      latencyMs: fetchRes.latencyMs,
      errorCode: fetchRes.errorCode,
      error: fetchRes.error,
      contentType: fetchRes.contentType,
    });
    const statusLabel =
      classified.healthStatus === 'timeout'
        ? 'Timeout'
        : classified.healthStatus === 'auth_failed'
        ? `Authentication Failed (${fetchRes.status})`
        : classified.healthStatus === 'invalid_response'
        ? 'Invalid Response'
        : fetchRes.status === 429
        ? 'Server Error (429)'
        : fetchRes.status === 404
        ? 'Server Error (404)'
        : `Server Error (${fetchRes.status})`;

    return {
      ok: false,
      status: 'error',
      healthStatus: classified.healthStatus,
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
      healthStatus: 'invalid_response',
      statusLabel: 'Invalid Response',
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

  const okClass = classifyProviderHealthStatus({
    ok: true,
    httpStatus: fetchRes.status,
    latencyMs: fetchRes.latencyMs,
  });

  return {
    ok: true,
    status: 'ok',
    healthStatus: okClass.healthStatus,
    statusLabel: okClass.statusLabel,
    httpStatus: fetchRes.status,
    contentType: fetchRes.contentType,
    latencyMs: fetchRes.latencyMs,
    endpointTested: fetchRes.endpointTested,
    message: `تم الاتصال بنجاح بمزود ${config.name} والتحقق من صحة JSON (${fetchRes.latencyMs}ms).`,
    diagnosticDetail: `Verified fields: ${mapped.validatedFields.join(', ')} · Nickname: ${mapped.profile.nickname}`,
    capabilities,
    validatedFields: mapped.validatedFields,
    sampleMappedFields: mapped.sampleMappedFields,
    sanitizedResponsePreview: redactJsonForPreview(fetchRes.json) as Record<string, unknown>,
    schemaFingerprint: computeJsonSchemaFingerprint(fetchRes.json),
    testedAt,
  };
}
