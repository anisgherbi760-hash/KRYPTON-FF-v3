import dns from 'dns/promises';
import net from 'net';
import type {
  ApiRegionCode,
  BanCheckStatus,
  CheckerRegion,
  FreeFireAccountProfile,
  FreeFireEquippedItem,
  LookupErrorCode,
  ProviderDiagnosticsResult,
} from '../../src/types/krypton.ts';
import type { StoredApiProviderConfig } from '../store.ts';
import {
  classifyProviderHealthStatus,
  runDeduplicatedLookup,
  sanitizeProviderErrorText,
} from './adapter.ts';

export const NFTOKEN_PROVIDER_NAME = 'NFTOKEN API';
export const NFTOKEN_BASE_URL = 'https://api2.nftoken.info';
export const NFTOKEN_ALLOWED_HOST = 'api2.nftoken.info';
export const NFTOKEN_PLAYER_ENDPOINT = '/player-info';
export const NFTOKEN_CHECK_KEY_ENDPOINT = '/check_key';
export const NFTOKEN_BAN_ENDPOINT = '/checkbanned';
export const NFTOKEN_DEFAULT_CACHE_TTL_SECONDS = 300; // 5 minutes
export const NFTOKEN_DEFAULT_TIMEOUT_MS = 8000;
export const NFTOKEN_CONFIRMED_REGIONS: CheckerRegion[] = ['AUTO', 'IND', 'BD'];

interface CachedProfileEntry {
  profile: FreeFireAccountProfile;
  expiresAt: number;
}

const profileCache = new Map<string, CachedProfileEntry>();

let banEndpointCapability: { supported: boolean; checkedAt: number } | null = null;
const BAN_CAPABILITY_CACHE_MS = 10 * 60 * 1000;

export type FetchLike = typeof fetch;

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (
    parts.length !== 4 ||
    parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)
  ) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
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
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true;
    if (
      ip.startsWith('fe8') ||
      ip.startsWith('fe9') ||
      ip.startsWith('fea') ||
      ip.startsWith('feb')
    ) {
      return true;
    }
    if (ip.startsWith('ff')) return true;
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
  rawUrl: string
):
  | { valid: true; normalizedUrl: string; origin: string }
  | { valid: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'Provider base URL is required.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Invalid provider URL format.' };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      error: 'Only HTTPS provider URLs are allowed (SSRF protection).',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      error: 'Provider URL must not contain embedded credentials.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (isPrivateOrLocalHostname(host)) {
    return {
      valid: false,
      error: 'Private and loopback hosts are blocked (SSRF protection).',
    };
  }

  if (host !== NFTOKEN_ALLOWED_HOST) {
    return {
      valid: false,
      error: `Only ${NFTOKEN_ALLOWED_HOST} (${NFTOKEN_PROVIDER_NAME}) is permitted as the Free Fire lookup provider.`,
    };
  }

  return {
    valid: true,
    normalizedUrl: NFTOKEN_BASE_URL,
    origin: NFTOKEN_BASE_URL,
  };
}

export function validateProviderEndpoint(
  rawEndpoint: string
): { valid: true; normalizedEndpoint: string } | { valid: false; error: string } {
  const trimmed = rawEndpoint.trim();
  if (!trimmed) {
    return { valid: true, normalizedEndpoint: NFTOKEN_PLAYER_ENDPOINT };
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
  const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return { valid: true, normalizedEndpoint: normalized };
}

async function assertSafeNftokenUrl(rawUrl: string): Promise<URL> {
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
    throw new Error('Could not resolve NFTOKEN API hostname.');
  }
  for (const entry of resolved) {
    if (isPrivateIpAddress(entry.address)) {
      throw new Error(
        'Resolved IP address belongs to a private or reserved network (SSRF protection).'
      );
    }
  }
  return parsed;
}

async function fetchNftokenRaw(
  targetUrl: string,
  headers: Record<string, string>,
  timeoutMs: number,
  maxBytes: number,
  fetchImpl?: FetchLike
): Promise<{ response: Response; bodyBuffer: Buffer }> {
  const effectiveTimeout = Math.min(Math.max(timeoutMs || 8000, 100), 30_000);
  const doFetch = fetchImpl ?? globalThis.fetch;
  let currentUrl = targetUrl;

  for (let hop = 0; hop <= 2; hop += 1) {
    if (!fetchImpl) {
      await assertSafeNftokenUrl(currentUrl);
    }
    const response = await doFetch(currentUrl, {
      method: 'GET',
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(effectiveTimeout),
    });

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const loc = response.headers.get('location');
      if (!loc || hop === 2) {
        throw new Error('Blocked excessive redirect from NFTOKEN API.');
      }
      const nextUrl = new URL(loc, currentUrl);
      if (nextUrl.hostname.toLowerCase() !== NFTOKEN_ALLOWED_HOST) {
        throw new Error('Blocked cross-origin redirect from NFTOKEN API.');
      }
      currentUrl = nextUrl.toString();
      continue;
    }

    const clHeader = response.headers.get('content-length');
    if (clHeader && Number(clHeader) > maxBytes) {
      throw new Error('NFTOKEN API response exceeded maximum allowed size.');
    }

    const reader = response.body?.getReader();
    if (!reader) {
      const buf = Buffer.from(await response.arrayBuffer());
      if (buf.byteLength > maxBytes) {
        throw new Error('NFTOKEN API response exceeded maximum allowed size.');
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
          throw new Error('NFTOKEN API response exceeded maximum allowed size.');
        }
        chunks.push(value);
      }
    }
    return { response, bodyBuffer: Buffer.concat(chunks) };
  }

  throw new Error('Blocked redirect loop from NFTOKEN API.');
}

function buildNftokenHeaders(accept = 'application/json'): Record<string, string> {
  // Never send an API key to NFTOKEN API
  return {
    Accept: accept,
    'User-Agent': 'KRYPTON-FF-Client/1.0 (+https://krypton-ff.dz)',
  };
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
  if (
    typeof value === 'string' &&
    /^\d{1,15}$/.test(value.trim()) &&
    Number(value.trim()) > 0
  ) {
    return value.trim();
  }
  return null;
}

export function normalizeBanStatus(raw: unknown): BanCheckStatus {
  if (raw === 1 || raw === true) return 'Banned';
  if (raw === 0 || raw === false) return 'Clean';
  if (typeof raw === 'string') {
    const norm = raw.trim().toLowerCase();
    if (['1', 'true', 'banned', 'ban', 'suspended'].includes(norm)) {
      return 'Banned';
    }
    if (
      ['0', 'false', 'clean', 'not_banned', 'not banned', 'ok', 'safe', 'active'].includes(
        norm
      )
    ) {
      return 'Clean';
    }
  }
  return 'Unknown';
}

type FetchJsonResult =
  | {
      ok: true;
      status: number;
      contentType: string;
      latencyMs: number;
      endpointTested: string;
      json: Record<string, unknown>;
    }
  | {
      ok: false;
      status: number;
      contentType: string;
      latencyMs: number;
      endpointTested: string;
      isHtml: boolean;
      error: string;
      diagnosticDetail: string;
      code?: string;
      errorCode: LookupErrorCode;
      upstreamOutage?: boolean;
    };

function sanitizeEndpointForDisplay(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return 'unknown-endpoint';
  }
}

function extractSafeHtmlTitle(html: string): string {
  const match = html.match(/<title[^>]*>([\s\S]{1,120}?)<\/title>/i);
  if (!match?.[1]) return '';
  return match[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
}

function describeNftokenHttpError(
  status: number,
  upstreamCode?: string,
  upstreamMsg?: string,
  retryAfter?: string | null
): string {
  if (status === 400) {
    if (upstreamMsg && /unsupported region/i.test(upstreamMsg)) {
      return `المنطقة المختارة غير مدعومة من NFTOKEN API (${upstreamMsg}). المناطق المؤكدة: AUTO و IND و BD.`;
    }
    return 'معرّف اللاعب (UID) غير صالح في طلب NFTOKEN API (HTTP 400).';
  }
  if (status === 404 || upstreamCode === 'PLAYER_NOT_FOUND') {
    return 'لم يتم العثور على هذا الحساب في NFTOKEN API (HTTP 404 Not Found).';
  }
  if (status === 429 || upstreamCode === 'RATE_LIMITED') {
    const waitHint = retryAfter ? ` يرجى الانتظار ${retryAfter} ثانية.` : '';
    return `تم تجاوز الحد المسموح للطلبات من مزوّد NFTOKEN API (HTTP 429 Rate Limited).${waitHint}`;
  }
  if (upstreamCode === 'LOOKUP_INCOMPLETE' || status === 503) {
    return 'بوابة تسجيل الدخول الإقليمية في NFTOKEN API متعطلة مؤقتاً (HTTP 503). هذا خلل مؤقت في المزوّد وليس دليلاً على عدم وجود الحساب.';
  }
  if (upstreamCode === 'UPSTREAM_HTTP_ERROR') {
    return `تعذّر الوصول إلى خادم Garena عبر NFTOKEN API (${upstreamMsg || `HTTP ${status}`}). المزوّد الخارجي متعطل مؤقتاً.`;
  }
  if (status === 504) {
    return 'انتهت مهلة الاستجابة من خادم NFTOKEN API (HTTP 504 Timeout).';
  }
  if (status >= 500) {
    return `تعطّل مؤقت في خادم NFTOKEN API الخارجي (HTTP ${status}). يرجى المحاولة لاحقاً.`;
  }
  return upstreamMsg || `خطأ غير متوقع من NFTOKEN API (HTTP ${status}).`;
}

async function fetchNftokenJsonSafe(
  url: string,
  timeoutMs: number,
  fetchImpl?: FetchLike
): Promise<FetchJsonResult> {
  const started = Date.now();
  const safeEndpoint = sanitizeEndpointForDisplay(url);
  try {
    const { response, bodyBuffer } = await fetchNftokenRaw(
      url,
      buildNftokenHeaders('application/json'),
      timeoutMs,
      1024 * 1024,
      fetchImpl
    );
    const latencyMs = Math.max(1, Date.now() - started);
    const rawContentType = response.headers.get('content-type') || '';
    const contentType =
      rawContentType.split(';')[0].trim().toLowerCase() || 'unknown';
    const isJsonContentType =
      contentType === 'application/json' || contentType.endsWith('+json');
    const bodyText = bodyBuffer.toString('utf8');
    const trimmedBody = bodyText.trim();

    const looksLikeHtml =
      contentType.includes('text/html') ||
      contentType.includes('application/xhtml') ||
      /^<!doctype\s+html/i.test(trimmedBody) ||
      /^<(html|head|body|title|script|h1|h2|div|section|!--)/i.test(trimmedBody);

    if (looksLikeHtml) {
      const title = extractSafeHtmlTitle(trimmedBody);
      const statusOut = response.status >= 400 ? response.status : 502;
      return {
        ok: false,
        status: statusOut,
        contentType,
        latencyMs,
        endpointTested: safeEndpoint,
        isHtml: true,
        errorCode: statusOut === 504 ? 'TIMEOUT' : 'PROVIDER_UNAVAILABLE',
        upstreamOutage: true,
        error:
          statusOut === 404
            ? 'المسار غير موجود على خادم NFTOKEN API (404 HTML).'
            : statusOut === 429
            ? 'تم تجاوز حد الطلبات في NFTOKEN API (429).'
            : statusOut >= 500
            ? `خادم NFTOKEN API أعاد صفحة خطأ HTML (HTTP ${statusOut}).`
            : 'أعاد NFTOKEN API صفحة HTML غير صالحة بدلاً من بيانات JSON.',
        diagnosticDetail: `Expected JSON from ${safeEndpoint}, received HTML (${contentType}, HTTP ${response.status}${
          title ? `, Title: "${title}"` : ''
        }).`,
      };
    }

    if (!isJsonContentType) {
      const statusOut = response.status >= 400 ? response.status : 502;
      return {
        ok: false,
        status: statusOut,
        contentType,
        latencyMs,
        endpointTested: safeEndpoint,
        isHtml: false,
        errorCode: statusOut === 504 ? 'TIMEOUT' : 'PROVIDER_UNAVAILABLE',
        upstreamOutage: true,
        error: `استجابة غير متوقعة من NFTOKEN API: نوع المحتوى ليس JSON (${contentType}).`,
        diagnosticDetail: `Expected application/json, received "${contentType}" [HTTP ${response.status}].`,
      };
    }

    if (!trimmedBody) {
      const statusOut = response.status >= 400 ? response.status : 502;
      return {
        ok: false,
        status: statusOut,
        contentType,
        latencyMs,
        endpointTested: safeEndpoint,
        isHtml: false,
        errorCode: statusOut === 504 ? 'TIMEOUT' : 'PROVIDER_UNAVAILABLE',
        upstreamOutage: true,
        error: `أعاد خادم NFTOKEN API استجابة فارغة (HTTP ${response.status}).`,
        diagnosticDetail: `Empty response body [HTTP ${response.status}].`,
      };
    }

    let parsed: Record<string, unknown> | null = null;
    try {
      const candidate = JSON.parse(trimmedBody) as unknown;
      if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
        parsed = candidate as Record<string, unknown>;
      }
    } catch {
      parsed = null;
    }

    if (!parsed) {
      const statusOut = response.status >= 400 ? response.status : 502;
      return {
        ok: false,
        status: statusOut,
        contentType,
        latencyMs,
        endpointTested: safeEndpoint,
        isHtml: false,
        errorCode: statusOut === 504 ? 'TIMEOUT' : 'PROVIDER_UNAVAILABLE',
        upstreamOutage: true,
        error: `أعاد NFTOKEN API بيانات JSON غير صالحة (HTTP ${response.status}).`,
        diagnosticDetail: `Invalid JSON body [HTTP ${response.status}, Content-Type: ${contentType}].`,
      };
    }

    if (!response.ok || typeof parsed.error === 'string') {
      const errCode =
        typeof parsed.code === 'string' ? parsed.code.trim() : undefined;
      const errMsg =
        typeof parsed.error === 'string' && parsed.error.trim()
          ? parsed.error.trim()
          : typeof parsed.message === 'string' && parsed.message.trim()
          ? parsed.message.trim()
          : `HTTP ${response.status}`;
      const statusOut = response.ok ? 502 : response.status;
      const retryAfter = response.headers.get('retry-after');

      // HTTP 503 / LOOKUP_INCOMPLETE / UPSTREAM_HTTP_ERROR are ALWAYS provider or gateway outages,
      // NEVER evidence that the account does not exist or that the UID is invalid.
      const isConfirmedNotFound =
        statusOut === 404 || errCode === 'PLAYER_NOT_FOUND';
      const isUnsupportedRegion =
        statusOut === 400 && /unsupported region/i.test(errMsg);
      const isInvalidUid = statusOut === 400 && !isUnsupportedRegion;
      const isTimeout = statusOut === 504;

      const errorCode: LookupErrorCode = isConfirmedNotFound
        ? 'ACCOUNT_NOT_FOUND'
        : isUnsupportedRegion
        ? 'REGION_UNSUPPORTED'
        : isInvalidUid
        ? 'INVALID_UID'
        : isTimeout
        ? 'TIMEOUT'
        : 'PROVIDER_UNAVAILABLE';

      const upstreamOutage =
        errorCode === 'PROVIDER_UNAVAILABLE' || errorCode === 'TIMEOUT';

      return {
        ok: false,
        status: statusOut,
        contentType,
        latencyMs,
        endpointTested: safeEndpoint,
        isHtml: false,
        code: errCode,
        errorCode,
        upstreamOutage,
        error: describeNftokenHttpError(statusOut, errCode, errMsg, retryAfter),
        diagnosticDetail: `HTTP ${statusOut} [${errCode || 'API_ERROR'} -> ${errorCode}]: ${errMsg}`,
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
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - started);
    const errWithCode = err as { code?: string; cause?: { code?: string } };
    const isTimeout =
      err instanceof Error &&
      (err.name === 'TimeoutError' ||
        err.name === 'AbortError' ||
        errWithCode?.code === 'ETIMEDOUT' ||
        errWithCode?.cause?.code === 'ETIMEDOUT' ||
        errWithCode?.cause?.code === 'UND_ERR_CONNECT_TIMEOUT');
    const detail = isTimeout
      ? `NFTOKEN API request timed out after ${timeoutMs}ms`
      : err instanceof Error
      ? err.message
      : 'Network error reaching NFTOKEN API';
    return {
      ok: false,
      status: isTimeout ? 504 : 503,
      contentType: 'none',
      latencyMs,
      endpointTested: safeEndpoint,
      isHtml: false,
      errorCode: isTimeout ? 'TIMEOUT' : 'PROVIDER_UNAVAILABLE',
      upstreamOutage: true,
      error: isTimeout
        ? 'انتهت مهلة الاتصال بخادم NFTOKEN API (Timeout). يرجى المحاولة مجدداً.'
        : `تعذّر الاتصال بخادم NFTOKEN API (${detail}).`,
      diagnosticDetail: detail,
    };
  }
}

async function resolveNftokenBanStatus(
  uid: string,
  root: Record<string, unknown>,
  basic: Record<string, unknown>,
  timeoutMs: number,
  fetchImpl?: FetchLike
): Promise<{ banStatus: BanCheckStatus; banPeriodDays?: number; banNote?: string }> {
  // 1. Check if /player-info JSON directly includes ban status
  const inlineRaw =
    root.isBanned ??
    root.is_banned ??
    root.banStatus ??
    root.banned ??
    basic.isBanned ??
    basic.is_banned ??
    basic.banStatus ??
    basic.banned;
  const inlineStatus = normalizeBanStatus(inlineRaw);
  if (inlineStatus !== 'Unknown') {
    const period = Number(root.period ?? root.banPeriod ?? basic.banPeriod);
    return {
      banStatus: inlineStatus,
      banPeriodDays: Number.isFinite(period) && period > 0 ? period : undefined,
    };
  }

  // 2. Check /checkbanned?id={UID} if capability is unknown or confirmed available
  const now = Date.now();
  const canProbeBanEndpoint =
    banEndpointCapability === null ||
    banEndpointCapability.supported ||
    now - banEndpointCapability.checkedAt > BAN_CAPABILITY_CACHE_MS ||
    Boolean(fetchImpl);

  if (canProbeBanEndpoint) {
    const banRes = await fetchNftokenJsonSafe(
      `${NFTOKEN_BASE_URL}${NFTOKEN_BAN_ENDPOINT}?id=${encodeURIComponent(uid)}`,
      Math.min(timeoutMs, 4000),
      fetchImpl
    );

    if (banRes.ok) {
      if (!fetchImpl) {
        banEndpointCapability = { supported: true, checkedAt: now };
      }
      const bRoot = banRes.json;
      const bData =
        bRoot.data && typeof bRoot.data === 'object'
          ? (bRoot.data as Record<string, unknown>)
          : bRoot;
      const status = normalizeBanStatus(
        bData.isBanned ??
          bData.is_banned ??
          bData.banStatus ??
          bData.banned ??
          bData.status
      );
      const period = Number(bData.period ?? bData.banPeriod);
      return {
        banStatus: status,
        banPeriodDays:
          Number.isFinite(period) && period > 0 ? period : undefined,
        banNote:
          status === 'Unknown'
            ? 'أعاد فحص الحظر في NFTOKEN API نتيجة غير حاسمة.'
            : undefined,
      };
    }

    if (banRes.status === 404) {
      if (!fetchImpl) {
        banEndpointCapability = { supported: false, checkedAt: now };
      }
    }
  }

  return {
    banStatus: 'Unknown',
    banNote:
      'حالة الحظر غير متوفرة حالياً من NFTOKEN API (المزوّد لا يُرجع حالة الحظر في هذا الإصدار).',
  };
}

export async function lookupNftokenAccount(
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
  const endpointTested = `${NFTOKEN_BASE_URL}${NFTOKEN_PLAYER_ENDPOINT}`;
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

  if (!NFTOKEN_CONFIRMED_REGIONS.includes(region as CheckerRegion)) {
    return {
      ok: false,
      status: 400,
      httpStatus: 400,
      contentType: 'application/json',
      latencyMs: 0,
      endpointTested,
      errorCode: 'REGION_UNSUPPORTED',
      upstreamOutage: false,
      error: `المنطقة (${region}) غير مدعومة من NFTOKEN API. المناطق المؤكدة فقط هي: AUTO، IND، BD.`,
      diagnosticDetail: `Requested region "${region}" is unsupported by NFTOKEN API.`,
    };
  }

  const cacheTtlSeconds =
    typeof config.cacheTtlSeconds === 'number' && config.cacheTtlSeconds >= 0
      ? config.cacheTtlSeconds
      : NFTOKEN_DEFAULT_CACHE_TTL_SECONDS;
  const cacheKey = `${cleanUid}:${region}`;

  if (!options.bypassCache && cacheTtlSeconds > 0) {
    const cached = profileCache.get(cacheKey);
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
      profileCache.delete(cacheKey);
    }
  }

  const baseCheck = validateProviderBaseUrl(config.baseUrl || NFTOKEN_BASE_URL);
  if (!baseCheck.valid) {
    return {
      ok: false,
      status: 503,
      httpStatus: 503,
      contentType: 'none',
      latencyMs: 0,
      endpointTested,
      errorCode: 'PROVIDER_UNAVAILABLE',
      upstreamOutage: true,
      error: baseCheck.error,
      diagnosticDetail: baseCheck.error,
    };
  }

  const params = new URLSearchParams({ uid: cleanUid });
  if (region !== 'AUTO') {
    params.set('region', region);
  }
  const requestUrl = `${NFTOKEN_BASE_URL}${NFTOKEN_PLAYER_ENDPOINT}?${params.toString()}`;
  const timeoutMs = config.timeoutMs || NFTOKEN_DEFAULT_TIMEOUT_MS;

  const infoRes = await runDeduplicatedLookup(
    `nftoken:${cleanUid}:${region}`,
    !options.fetchImpl && !options.bypassCache,
    () => fetchNftokenJsonSafe(requestUrl, timeoutMs, options.fetchImpl)
  );

  if (!infoRes.ok) {
    return {
      ok: false,
      status: infoRes.status,
      httpStatus: infoRes.status,
      contentType: infoRes.contentType,
      latencyMs: infoRes.latencyMs,
      endpointTested: infoRes.endpointTested,
      errorCode: infoRes.errorCode,
      upstreamOutage: infoRes.upstreamOutage,
      error: infoRes.error,
      diagnosticDetail: infoRes.diagnosticDetail,
    };
  }

  const root = infoRes.json;
  const basic =
    root.basicInfo && typeof root.basicInfo === 'object'
      ? (root.basicInfo as Record<string, unknown>)
      : null;

  if (!basic) {
    return {
      ok: false,
      status: 502,
      httpStatus: infoRes.status,
      contentType: infoRes.contentType,
      latencyMs: infoRes.latencyMs,
      endpointTested: infoRes.endpointTested,
      errorCode: 'PROVIDER_UNAVAILABLE',
      upstreamOutage: true,
      error: 'استجابة NFTOKEN API لا تحتوي على حقل basicInfo المتوقع.',
      diagnosticDetail: 'Missing basicInfo object in NFTOKEN JSON payload.',
    };
  }

  const nickname =
    typeof basic.nickname === 'string' && basic.nickname.trim()
      ? basic.nickname.trim()
      : '';

  if (!nickname) {
    return {
      ok: false,
      status: 404,
      httpStatus: 404,
      contentType: infoRes.contentType,
      latencyMs: infoRes.latencyMs,
      endpointTested: infoRes.endpointTested,
      errorCode: 'ACCOUNT_NOT_FOUND',
      upstreamOutage: false,
      error: `لم يتم العثور على اسم لاعب صالح لهذا الـ UID (${cleanUid}) في NFTOKEN API.`,
      diagnosticDetail: 'Missing basicInfo.nickname in NFTOKEN HTTP 200 JSON payload.',
    };
  }

  const clan =
    root.clanBasicInfo && typeof root.clanBasicInfo === 'object'
      ? (root.clanBasicInfo as Record<string, unknown>)
      : {};
  const social =
    root.socialInfo && typeof root.socialInfo === 'object'
      ? (root.socialInfo as Record<string, unknown>)
      : {};
  const pet =
    root.petInfo && typeof root.petInfo === 'object'
      ? (root.petInfo as Record<string, unknown>)
      : {};
  const profileInfo =
    root.profileInfo && typeof root.profileInfo === 'object'
      ? (root.profileInfo as Record<string, unknown>)
      : {};
  const creditInfo =
    root.creditScoreInfo && typeof root.creditScoreInfo === 'object'
      ? (root.creditScoreInfo as Record<string, unknown>)
      : {};
  const diamondCostObj =
    root.diamondCostRes && typeof root.diamondCostRes === 'object'
      ? (root.diamondCostRes as Record<string, unknown>)
      : {};
  const mediaInfo =
    root.mediaInfo && typeof root.mediaInfo === 'object'
      ? (root.mediaInfo as Record<string, unknown>)
      : {};

  const resolvedUid = String(basic.accountId || cleanUid);
  const detectedAccountRegion =
    typeof basic.region === 'string' && basic.region.trim()
      ? basic.region.trim().toUpperCase()
      : undefined;

  // Determine confirmed media query region (only IND or BD are accepted as explicit query params on api2.nftoken.info media)
  const confirmedMediaRegion =
    detectedAccountRegion === 'IND' || detectedAccountRegion === 'BD'
      ? detectedAccountRegion
      : region === 'IND' || region === 'BD'
      ? region
      : undefined;
  const mediaRegionSuffix = confirmedMediaRegion
    ? `&region=${encodeURIComponent(confirmedMediaRegion)}`
    : '';

  const hasBannerSource =
    typeof mediaInfo.bannerUrl === 'string' || Boolean(parsePositiveId(basic.bannerId));
  const hasAvatarSource =
    typeof mediaInfo.avatarUrl === 'string' ||
    Boolean(parsePositiveId(profileInfo.avatarId) || parsePositiveId(basic.headPic));

  const levelNum = Number(basic.level);
  const normalizedLevel =
    Number.isFinite(levelNum) && levelNum > 0 ? Math.trunc(levelNum) : null;

  const likesNum =
    basic.liked !== undefined && basic.liked !== null && String(basic.liked).trim() !== ''
      ? Number(basic.liked)
      : NaN;
  const normalizedLikes =
    Number.isFinite(likesNum) && likesNum >= 0 ? Math.trunc(likesNum) : null;

  const expNum = Number(basic.exp);
  const brPointsNum = Number(basic.rankingPoints);
  const csStarsNum = Number(basic.csRankingPoints);
  const creditScoreNum = Number(creditInfo.creditScore);
  const diamondCostNum = Number(diamondCostObj.diamondCost);
  const seasonIdNum = Number(basic.seasonId);
  const createdIso = parseUnixTimestampToIso(basic.createAt);
  const lastLoginIso = parseUnixTimestampToIso(basic.lastLoginAt);

  const banResult = await resolveNftokenBanStatus(
    resolvedUid,
    root,
    basic,
    timeoutMs,
    options.fetchImpl
  );

  const equippedItems: FreeFireEquippedItem[] = [];
  const avatarItemId =
    parsePositiveId(profileInfo.avatarId) || parsePositiveId(basic.headPic);
  const bannerItemId = parsePositiveId(basic.bannerId);
  const petItemId = parsePositiveId(pet.id);
  if (avatarItemId && hasAvatarSource) {
    equippedItems.push({
      id: avatarItemId,
      category: 'Avatar',
      imageUrl: `/api/freefire/image?kind=avatar&uid=${encodeURIComponent(resolvedUid)}${mediaRegionSuffix}`,
    });
  }
  if (bannerItemId && hasBannerSource) {
    equippedItems.push({
      id: bannerItemId,
      category: 'Banner',
      imageUrl: `/api/freefire/image?kind=banner&uid=${encodeURIComponent(resolvedUid)}${mediaRegionSuffix}`,
    });
  }

  const profile: FreeFireAccountProfile = {
    uid: resolvedUid,
    region,
    accountRegion: detectedAccountRegion,
    seasonId: Number.isFinite(seasonIdNum) ? seasonIdNum : undefined,
    nickname,
    level: normalizedLevel,
    exp: Number.isFinite(expNum) ? expNum : undefined,
    likes: normalizedLikes,
    brRank:
      basic.rank !== undefined && basic.rank !== null && String(basic.rank).trim() !== ''
        ? String(basic.rank)
        : undefined,
    brMaxRank:
      basic.maxRank !== undefined && basic.maxRank !== null && String(basic.maxRank).trim() !== ''
        ? String(basic.maxRank)
        : undefined,
    brPoints: Number.isFinite(brPointsNum) ? brPointsNum : undefined,
    csRank:
      basic.csRank !== undefined && basic.csRank !== null && String(basic.csRank).trim() !== ''
        ? String(basic.csRank)
        : undefined,
    csMaxRank:
      basic.csMaxRank !== undefined && basic.csMaxRank !== null && String(basic.csMaxRank).trim() !== ''
        ? String(basic.csMaxRank)
        : undefined,
    csStars: Number.isFinite(csStarsNum) ? csStarsNum : undefined,
    guildName:
      typeof clan.clanName === 'string' && clan.clanName.trim()
        ? clan.clanName.trim()
        : undefined,
    guildId:
      clan.clanId !== undefined && clan.clanId !== null && String(clan.clanId).trim() !== ''
        ? String(clan.clanId).trim()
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
    petLevel: Number.isFinite(Number(pet.level)) ? Number(pet.level) : undefined,
    petExp: Number.isFinite(Number(pet.exp)) ? Number(pet.exp) : undefined,
    petId: petItemId || undefined,
    avatarUrl: hasAvatarSource
      ? `/api/freefire/image?kind=avatar&uid=${encodeURIComponent(resolvedUid)}${mediaRegionSuffix}`
      : undefined,
    bannerUrl: hasBannerSource
      ? `/api/freefire/image?kind=banner&uid=${encodeURIComponent(resolvedUid)}${mediaRegionSuffix}`
      : undefined,
    equippedItems: equippedItems.length > 0 ? equippedItems : undefined,
    banStatus: banResult.banStatus,
    banPeriodDays: banResult.banPeriodDays,
    banNote: banResult.banNote,
    providerName: NFTOKEN_PROVIDER_NAME,
    cached: false,
    dataSource: 'live-api',
    checkedAt: new Date().toISOString(),
  };

  if (!options.bypassCache && cacheTtlSeconds > 0) {
    if (profileCache.size > 500) {
      profileCache.clear();
    }
    profileCache.set(cacheKey, {
      profile,
      expiresAt: Date.now() + cacheTtlSeconds * 1000,
    });
  }

  return {
    ok: true,
    profile,
    httpStatus: infoRes.status,
    contentType: infoRes.contentType,
    latencyMs: infoRes.latencyMs,
    endpointTested: infoRes.endpointTested,
  };
}

export async function testNftokenConnection(
  config: StoredApiProviderConfig,
  options: { testUid?: string; fetchImpl?: FetchLike } = {}
): Promise<ProviderDiagnosticsResult> {
  const baseCheck = validateProviderBaseUrl(config.baseUrl || NFTOKEN_BASE_URL);
  if (!baseCheck.valid) {
    return {
      ok: false,
      status: 'error',
      healthStatus: 'server_error',
      statusLabel: 'Configuration Error',
      httpStatus: 400,
      contentType: 'none',
      latencyMs: 0,
      endpointTested: config.baseUrl || NFTOKEN_BASE_URL,
      message: sanitizeProviderErrorText(baseCheck.error),
      diagnosticDetail: sanitizeProviderErrorText(baseCheck.error),
      capabilities: [],
      testedAt: new Date().toISOString(),
    };
  }

  const timeoutMs = config.timeoutMs || NFTOKEN_DEFAULT_TIMEOUT_MS;
  const testUid =
    options.testUid && /^\d{6,12}$/.test(options.testUid.trim())
      ? options.testUid.trim()
      : config.testUid || '338277714';
  const playerTestUrl = `${NFTOKEN_BASE_URL}${NFTOKEN_PLAYER_ENDPOINT}?uid=${encodeURIComponent(testUid)}`;

  const playerProbe = await fetchNftokenJsonSafe(
    playerTestUrl,
    timeoutMs,
    options.fetchImpl
  );
  const testedAt = new Date().toISOString();

  if (!playerProbe.ok) {
    const classified = classifyProviderHealthStatus({
      ok: false,
      httpStatus: playerProbe.status,
      latencyMs: playerProbe.latencyMs,
      errorCode: playerProbe.errorCode,
      error: playerProbe.error,
      contentType: playerProbe.contentType,
    });
    const statusLabel =
      classified.healthStatus === 'timeout'
        ? 'Timeout'
        : classified.healthStatus === 'auth_failed'
        ? `Authentication Failed (${playerProbe.status})`
        : classified.healthStatus === 'invalid_response'
        ? 'Invalid Response'
        : `Server Error (${playerProbe.status})`;

    return {
      ok: false,
      status: 'error',
      healthStatus: classified.healthStatus,
      statusLabel,
      httpStatus: playerProbe.status,
      contentType: playerProbe.contentType,
      latencyMs: playerProbe.latencyMs,
      endpointTested: playerProbe.endpointTested,
      message: sanitizeProviderErrorText(playerProbe.error),
      diagnosticDetail: sanitizeProviderErrorText(playerProbe.diagnosticDetail),
      capabilities: [],
      testedAt,
    };
  }

  // Only run secondary key/ban capability probes once primary player-info succeeded
  const [keyProbe, banProbe] = await Promise.all([
    fetchNftokenJsonSafe(
      `${NFTOKEN_BASE_URL}${NFTOKEN_CHECK_KEY_ENDPOINT}`,
      Math.min(timeoutMs, 4000),
      options.fetchImpl
    ),
    fetchNftokenJsonSafe(
      `${NFTOKEN_BASE_URL}${NFTOKEN_BAN_ENDPOINT}?id=${encodeURIComponent(testUid)}`,
      Math.min(timeoutMs, 4000),
      options.fetchImpl
    ),
  ]);

  if (!options.fetchImpl) {
    banEndpointCapability = {
      supported: banProbe.ok,
      checkedAt: Date.now(),
    };
  }

  const basic =
    playerProbe.json.basicInfo && typeof playerProbe.json.basicInfo === 'object'
      ? (playerProbe.json.basicInfo as Record<string, unknown>)
      : null;
  const nickname =
    basic && typeof basic.nickname === 'string' && basic.nickname.trim()
      ? basic.nickname.trim()
      : null;

  if (!nickname) {
    return {
      ok: false,
      status: 'error',
      healthStatus: 'invalid_response',
      statusLabel: 'Invalid Response',
      httpStatus: 502,
      contentType: playerProbe.contentType,
      latencyMs: playerProbe.latencyMs,
      endpointTested: playerProbe.endpointTested,
      message: 'أعاد NFTOKEN API استجابة JSON غير مكتملة بدون بيانات اللاعب.',
      diagnosticDetail: 'Test probe succeeded with HTTP 200 but basicInfo.nickname was missing.',
      capabilities: [],
      testedAt,
    };
  }

  const capabilities = ['playerInfo', 'bannerImage', 'avatarImage', 'keyless'];
  if (banProbe.ok) {
    capabilities.push('banCheck');
  }

  const extraNotes = [
    `Live player-info verified (${nickname}, Lv.${basic?.level ?? '?'})`,
    keyProbe.ok ? '/check_key active (200)' : `/check_key unavailable (HTTP ${keyProbe.status}, keyless confirmed)`,
    banProbe.ok ? '/checkbanned active (200)' : `/checkbanned unavailable (HTTP ${banProbe.status})`,
  ].join(' · ');

  const okClass = classifyProviderHealthStatus({
    ok: true,
    httpStatus: playerProbe.status,
    latencyMs: playerProbe.latencyMs,
  });

  return {
    ok: true,
    status: 'ok',
    healthStatus: okClass.healthStatus,
    statusLabel: okClass.statusLabel,
    httpStatus: playerProbe.status,
    contentType: playerProbe.contentType,
    latencyMs: playerProbe.latencyMs,
    endpointTested: playerProbe.endpointTested,
    message: `تم الاتصال بنجاح بمزوّد ${NFTOKEN_PROVIDER_NAME} بدون مفتاح API (${playerProbe.latencyMs}ms).`,
    diagnosticDetail: extraNotes,
    capabilities,
    validatedFields: ['nickname', 'level', 'likes', 'region'],
    sampleMappedFields: {
      uid: testUid,
      nickname,
      level: typeof basic?.level === 'number' ? basic.level : null,
    },
    testedAt,
  };
}

export async function fetchNftokenImage(
  params: {
    kind: 'avatar' | 'banner';
    uid: string;
    region?: string;
  },
  timeoutMs = NFTOKEN_DEFAULT_TIMEOUT_MS,
  fetchImpl?: FetchLike
): Promise<
  | { ok: true; buffer: Buffer; contentType: string; cacheControl: string }
  | { ok: false; status: number; error: string }
> {
  if (!['avatar', 'banner'].includes(params.kind) || !/^\d{6,12}$/.test(params.uid)) {
    return { ok: false, status: 400, error: 'Invalid image parameters.' };
  }

  const regionUpper = params.region?.trim().toUpperCase();
  const query =
    regionUpper === 'IND' || regionUpper === 'BD'
      ? `?region=${encodeURIComponent(regionUpper)}`
      : '';
  const path =
    params.kind === 'banner'
      ? `/api/banner/banner_${params.uid}.webp${query}`
      : `/api/avatar/avatar_${params.uid}.webp${query}`;
  const targetUrl = `${NFTOKEN_BASE_URL}${path}`;

  try {
    const { response, bodyBuffer } = await fetchNftokenRaw(
      targetUrl,
      buildNftokenHeaders('image/webp,image/png,image/*'),
      Math.min(timeoutMs || 8000, 10_000),
      2 * 1024 * 1024,
      fetchImpl
    );

    if (!response.ok) {
      return {
        ok: false,
        status: response.status === 404 ? 404 : 502,
        error: `NFTOKEN image endpoint returned HTTP ${response.status}.`,
      };
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (!contentType.startsWith('image/')) {
      return {
        ok: false,
        status: 502,
        error: 'NFTOKEN image endpoint returned a non-image response.',
      };
    }

    if (bodyBuffer.byteLength === 0 || bodyBuffer.byteLength > 2 * 1024 * 1024) {
      return {
        ok: false,
        status: 502,
        error: 'NFTOKEN image exceeded size limit or was empty.',
      };
    }

    return {
      ok: true,
      buffer: bodyBuffer,
      contentType: contentType.split(';')[0] || 'image/webp',
      cacheControl: 'public, max-age=1800',
    };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error:
        err instanceof Error
          ? err.message
          : 'Failed to fetch image from NFTOKEN API.',
    };
  }
}

export function clearProviderCache(): void {
  profileCache.clear();
  banEndpointCapability = null;
}

export function getProviderCacheSize(): number {
  return profileCache.size;
}
