import dns from 'dns/promises';
import net from 'net';
import type {
  BanCheckStatus,
  FreeFireAccountProfile,
  FreeFireEquippedItem,
  FreeFireModeStats,
  ServerRegion,
} from '../../src/types/krypton.ts';
import { inferProviderTypeAndEndpoint, type StoredApiProviderConfig } from '../store.ts';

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

export function validateProviderEndpoint(
  rawEndpoint: string
): { valid: true; normalizedEndpoint: string } | { valid: false; error: string } {
  const trimmed = rawEndpoint.trim();
  if (!trimmed) {
    return { valid: true, normalizedEndpoint: '' };
  }
  if (/[\r\n\0]/.test(trimmed)) {
    return { valid: false, error: 'API Endpoint contains invalid control characters.' };
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) || trimmed.startsWith('//')) {
    return {
      valid: false,
      error: 'API Endpoint must be a relative path (e.g. /ff-info/get or /api/freefire/info), not a full URL.',
    };
  }
  if (trimmed.includes('..')) {
    return { valid: false, error: 'API Endpoint must not contain path traversal (..).' };
  }
  const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return { valid: true, normalizedEndpoint: normalized };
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

const FREE_FIRE_COMMUNITY_BASE_URL =
  'https://developers.freefirecommunity.com/api/v1';
const FREE_FIRE_COMMUNITY_ENDPOINT = '/info';
const FREE_FIRE_COMMUNITY_USER_AGENT =
  'KRYPTON-FF-Client/1.0 (+https://krypton-ff.dz)';

export function isFreeFireCommunityUrl(rawUrl: string): boolean {
  if (!rawUrl || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'developers.freefirecommunity.com' ||
      host.endsWith('.freefirecommunity.com')
    );
  } catch {
    return false;
  }
}

function resolveEffectiveApiKey(config: StoredApiProviderConfig): string | null {
  // Free Fire Community API MUST read API key exclusively from process.env.FREE_FIRE_API_KEY
  if (isFreeFireCommunityUrl(config.baseUrl)) {
    return process.env.FREE_FIRE_API_KEY?.trim() || null;
  }
  if (config.apiKey?.trim()) return config.apiKey.trim();
  if (config.useEnvApiKeyFallback === false) return null;
  return process.env.FREE_FIRE_API_KEY?.trim() || null;
}

function resolveCleanUserAgent(rawUa?: string | null): string {
  const candidate = rawUa?.trim() || '';
  if (
    candidate.length >= 10 &&
    !/\b(curl|axios|node-fetch|python|bot)\b/i.test(candidate)
  ) {
    return candidate;
  }
  return FREE_FIRE_COMMUNITY_USER_AGENT;
}

function buildProviderHeaders(
  config: StoredApiProviderConfig,
  accept = 'application/json'
): Record<string, string> {
  const isCommunity = isFreeFireCommunityUrl(config.baseUrl);
  const headers: Record<string, string> = {
    Accept: accept,
    'User-Agent': isCommunity
      ? resolveCleanUserAgent(config.userAgent)
      : config.userAgent?.trim() || FREE_FIRE_COMMUNITY_USER_AGENT,
  };
  const apiKey = resolveEffectiveApiKey(config);
  if (apiKey) {
    if (isCommunity) {
      headers['x-api-key'] = apiKey;
    } else {
      headers['Authorization'] = `Bearer ${apiKey}`;
      headers['x-api-key'] = apiKey;
    }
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

function describeHttpErrorArabic(status: number, fallbackMsg?: string): string {
  if (status === 400) return 'بيانات الطلب غير صحيحة (HTTP 400 Bad Request).';
  if (status === 401) return 'مفتاح API غير صحيح أو غير فعال (HTTP 401 Unauthorized).';
  if (status === 403) return 'تم رفض الوصول أو توجد مشكلة صلاحيات (HTTP 403 Forbidden).';
  if (status === 404) return 'المسار أو الحساب غير موجود (HTTP 404 Not Found).';
  if (status === 429) return 'تم تجاوز حد الطلبات المسموح به (HTTP 429 Rate Limited).';
  if (status === 500) {
    return 'خطأ داخلي في خادم مزوّد الخدمة الخارجي (HTTP 500 Internal Server Error).';
  }
  if (status === 504) {
    return 'انتهت مهلة الاستجابة من مزود الخدمة الخارجي (HTTP 504 Gateway Timeout).';
  }
  if (status >= 501) {
    return `خطأ من مزوّد الخدمة الخارجي (HTTP ${status}).`;
  }
  return fallbackMsg || `خطأ غير متوقع من المزوّد (HTTP ${status}).`;
}

async function fetchJsonSafe(
  url: string,
  headers: Record<string, string>,
  timeoutMs: number
): Promise<FetchJsonResult> {
  const started = Date.now();
  const safeEndpoint = sanitizeEndpointForDisplay(url);
  try {
    const { response, bodyBuffer } = await fetchWithSsrfGuard(
      url,
      headers,
      timeoutMs,
      1024 * 1024 // 1 MB JSON response limit
    );
    const latencyMs = Math.max(1, Date.now() - started);
    const rawContentType = response.headers.get('content-type') || '';
    const contentType = rawContentType.split(';')[0].trim().toLowerCase() || 'unknown';
    const isJsonContentType =
      contentType === 'application/json' || contentType.endsWith('+json');
    const bodyText = bodyBuffer.toString('utf8');
    const trimmedBody = bodyText.trim();

    // STRICT PRE-JSON CHECK 1: detect HTML before ever attempting JSON.parse
    const looksLikeHtml =
      contentType.includes('text/html') ||
      contentType.includes('application/xhtml') ||
      /^<!doctype\s+html/i.test(trimmedBody) ||
      /^<(html|head|body|title|script|h1|h2|div|section|!--)/i.test(trimmedBody);

    if (looksLikeHtml) {
      const title = extractSafeHtmlTitle(trimmedBody);
      const isCloudflare =
        Boolean(response.headers.get('cf-ray')) ||
        /just a moment|attention required|cloudflare|cf-chl/i.test(trimmedBody);
      const htmlHint = isCloudflare
        ? 'Cloudflare/WAF challenge HTML page blocked the server request.'
        : response.status === 404
        ? 'Upstream returned a 404 HTML page (check API Endpoint path).'
        : 'Upstream returned an HTML webpage instead of JSON API data (verify Provider Base URL and API Endpoint).';

      return {
        ok: false,
        status: response.status >= 400 ? response.status : 502,
        contentType,
        latencyMs,
        endpointTested: safeEndpoint,
        isHtml: true,
        error:
          response.status === 401 ||
          response.status === 403 ||
          response.status === 404 ||
          response.status === 429 ||
          response.status >= 500
            ? describeHttpErrorArabic(response.status)
            : 'External Free Fire API returned an HTML page instead of JSON. Check the provider base URL and endpoint configuration.',
        diagnosticDetail: `${htmlHint} [HTTP ${response.status}, Content-Type: ${contentType}${
          title ? `, Title: "${title}"` : ''
        }]`,
      };
    }

    // STRICT PRE-JSON CHECK 2: verify Content-Type is JSON BEFORE parsing JSON
    if (!isJsonContentType) {
      const statusOut = response.status >= 400 ? response.status : 502;
      return {
        ok: false,
        status: statusOut,
        contentType,
        latencyMs,
        endpointTested: safeEndpoint,
        isHtml: false,
        error:
          response.status >= 400
            ? describeHttpErrorArabic(response.status)
            : `استجابة غير متوقعة من مزوّد API: نوع المحتوى ليس JSON (Content-Type: ${contentType}).`,
        diagnosticDetail: `Expected application/json Content-Type before JSON.parse, received "${contentType}" [HTTP ${response.status}].`,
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
        error: describeHttpErrorArabic(
          statusOut,
          `External Free Fire API returned an empty body (HTTP ${response.status}).`
        ),
        diagnosticDetail: `Empty response body [HTTP ${response.status}, Content-Type: ${contentType}]`,
      };
    }

    let parsed: Record<string, unknown> | null = null;
    try {
      const candidate = JSON.parse(trimmedBody) as unknown;
      if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
        parsed = candidate as Record<string, unknown>;
      } else if (Array.isArray(candidate) && candidate.length > 0 && typeof candidate[0] === 'object') {
        parsed = candidate[0] as Record<string, unknown>;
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
        error:
          response.status >= 400
            ? describeHttpErrorArabic(response.status)
            : `External Free Fire API returned invalid non-JSON payload (HTTP ${response.status}, Content-Type: ${contentType}).`,
        diagnosticDetail: `Failed to parse JSON body [HTTP ${response.status}, Content-Type: ${contentType}].`,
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

      return {
        ok: false,
        status: response.status,
        contentType,
        latencyMs,
        endpointTested: safeEndpoint,
        isHtml: false,
        error: `${describeHttpErrorArabic(response.status, errMsg)} (${errMsg})`,
        diagnosticDetail: `HTTP ${response.status} [${contentType}]: ${errMsg}`,
        code: errCode,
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
      ? 'External Free Fire API request timed out.'
      : err instanceof Error
      ? err.message
      : 'Failed to reach external Free Fire API provider.';
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      contentType: 'network-error',
      latencyMs,
      endpointTested: safeEndpoint,
      isHtml: false,
      error: isTimeout
        ? 'انتهت مهلة الاتصال بمزود Free Fire API (Timeout).'
        : `خطأ في الشبكة أثناء الاتصال بمزود Free Fire API: ${detail}`,
      diagnosticDetail: detail,
    };
  }
}

export type ProviderConnectionClassification =
  | 'Connected'
  | 'HTML Response'
  | 'Bad Request (400)'
  | 'Invalid API Key (401)'
  | 'Forbidden (403)'
  | 'Not Found (404)'
  | 'Rate Limited (429)'
  | 'Timeout'
  | 'Provider Unavailable';

export function classifyProviderHttpFailure(
  httpStatus: number,
  message?: string,
  options?: { isHtml?: boolean; contentType?: string }
): { statusLabel: ProviderConnectionClassification; userMessage: string } {
  if (httpStatus === 401) {
    return {
      statusLabel: 'Invalid API Key (401)',
      userMessage: 'مفتاح API غير صحيح أو غير فعال (HTTP 401 Unauthorized).',
    };
  }
  if (httpStatus === 403) {
    return {
      statusLabel: 'Forbidden (403)',
      userMessage: options?.isHtml
        ? 'تم رفض الوصول بصفحة HTML/WAF من المزود (HTTP 403 Forbidden).'
        : 'تم رفض الوصول أو توجد مشكلة صلاحيات (HTTP 403 Forbidden).',
    };
  }
  if (options?.isHtml || options?.contentType?.includes('text/html')) {
    return {
      statusLabel: 'HTML Response',
      userMessage:
        'استجاب الخادم بصفحة HTML بدلاً من JSON. تحقق من Provider Base URL و API Endpoint.',
    };
  }
  if (httpStatus === 400) {
    return {
      statusLabel: 'Bad Request (400)',
      userMessage: 'بيانات الطلب غير صحيحة (HTTP 400 Bad Request).',
    };
  }
  if (httpStatus === 404) {
    return {
      statusLabel: 'Not Found (404)',
      userMessage: 'المسار (Endpoint) أو الحساب غير موجود (HTTP 404 Not Found).',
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

function buildProviderTargetUrl(
  config: StoredApiProviderConfig,
  uid: string,
  region: ServerRegion
): { url: URL; providerType: 'gex' | 'custom'; effectiveEndpoint: string } {
  const inferred = inferProviderTypeAndEndpoint(config.baseUrl, config.endpoint);
  const providerType = inferred.providerType;
  const isCommunity = isFreeFireCommunityUrl(config.baseUrl);
  const effectiveEndpoint = isCommunity
    ? inferred.endpoint || FREE_FIRE_COMMUNITY_ENDPOINT
    : inferred.endpoint;

  const baseClean = config.baseUrl.trim().replace(/\/+$/, '');
  const effectiveRegion = isCommunity
    ? 'sg'
    : providerType === 'gex'
    ? GEX_REGION_MAP[region]
    : region;

  let combined = baseClean;
  if (effectiveEndpoint) {
    const [epPathRaw, epQueryRaw] = effectiveEndpoint.split('?');
    const epPath = epPathRaw || '';
    const baseParsed = new URL(baseClean);
    const basePathClean = baseParsed.pathname.replace(/\/+$/, '');
    const epPathClean = epPath.replace(/\/+$/, '');

    if (epPathClean && epPathClean !== '/' && !basePathClean.endsWith(epPathClean)) {
      combined = `${baseParsed.origin}${basePathClean}${epPath}`;
    } else if (baseParsed.search && !epQueryRaw) {
      combined = baseClean;
    } else {
      combined = `${baseParsed.origin}${basePathClean}`;
    }
    if (epQueryRaw) {
      combined += (combined.includes('?') ? '&' : '?') + epQueryRaw;
    }
  }

  const hadUidTemplate = /\{uid\}|%7Buid%7D/i.test(combined);
  const hadRegionTemplate = /\{region\}|%7Bregion%7D/i.test(combined);

  combined = combined
    .replace(/\{uid\}|%7Buid%7D/gi, encodeURIComponent(uid))
    .replace(/\{region\}|%7Bregion%7D/gi, encodeURIComponent(effectiveRegion));

  const targetUrl = new URL(combined);
  if (!hadUidTemplate && !targetUrl.searchParams.has('uid')) {
    targetUrl.searchParams.set('uid', uid);
  }
  const isGamesKinbo = targetUrl.hostname.toLowerCase().includes('gameskinbo.com');
  if (isCommunity) {
    targetUrl.searchParams.set('uid', uid);
    targetUrl.searchParams.set('region', 'sg');
  } else if (!hadRegionTemplate && !targetUrl.searchParams.has('region') && !isGamesKinbo) {
    targetUrl.searchParams.set('region', effectiveRegion);
  }

  return { url: targetUrl, providerType, effectiveEndpoint };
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
  contentType: string;
  endpointTested: string;
  message: string;
  diagnosticDetail: string;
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
      contentType: 'none',
      endpointTested: config.baseUrl || '',
      message: 'Provider is currently disabled in Admin configuration.',
      diagnosticDetail: 'Provider toggle is disabled.',
      capabilities: [],
      latencyMs: 0,
    };
  }

  const urlCheck = validateProviderBaseUrl(config.baseUrl, { allowTemplate: true });
  if (!urlCheck.valid) {
    return {
      ok: false,
      status: 'error',
      statusLabel: 'Provider Unavailable',
      httpStatus: 400,
      contentType: 'none',
      endpointTested: config.baseUrl || '',
      message: urlCheck.error,
      diagnosticDetail: urlCheck.error,
      capabilities: [],
      latencyMs: Date.now() - started,
    };
  }

  const epCheck = validateProviderEndpoint(config.endpoint || '');
  if (!epCheck.valid) {
    return {
      ok: false,
      status: 'error',
      statusLabel: 'Bad Request (400)',
      httpStatus: 400,
      contentType: 'none',
      endpointTested: `${urlCheck.origin}${config.endpoint || ''}`,
      message: epCheck.error,
      diagnosticDetail: epCheck.error,
      capabilities: [],
      latencyMs: Date.now() - started,
    };
  }

  const target = buildProviderTargetUrl(
    { ...config, baseUrl: urlCheck.normalizedUrl, endpoint: epCheck.normalizedEndpoint },
    '338277714',
    'ME'
  );
  const headers = buildProviderHeaders(config);

  if (target.providerType === 'gex') {
    const statusUrl = `${urlCheck.origin}/api/freefire/status`;
    const statusRes = await fetchJsonSafe(statusUrl, headers, config.timeoutMs);

    if (!statusRes.ok || statusRes.json.ok === false) {
      const httpCode = statusRes.ok ? 502 : statusRes.status;
      const contentType = statusRes.contentType;
      const isHtml = !statusRes.ok && statusRes.isHtml;
      const rawErr = statusRes.ok
        ? String(
            ((statusRes.json.error as Record<string, unknown>) || {}).message ||
              'GEX status endpoint reported an error.'
          )
        : statusRes.error;
      const classified = classifyProviderHttpFailure(httpCode, rawErr, {
        isHtml,
        contentType,
      });
      return {
        ok: false,
        status: 'error',
        statusLabel: classified.statusLabel,
        httpStatus: httpCode,
        contentType,
        endpointTested: statusRes.endpointTested,
        message: `${classified.statusLabel} — ${classified.userMessage}`,
        diagnosticDetail: statusRes.ok ? rawErr : statusRes.diagnosticDetail,
        capabilities: [],
        latencyMs: Math.max(1, Date.now() - started),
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

    // Verify the actual lookup endpoint & API key against info endpoint as well
    const infoProbe = await fetchJsonSafe(target.url.toString(), headers, config.timeoutMs);
    const latencyMs = Math.max(1, Date.now() - started);
    if (!infoProbe.ok && (infoProbe.isHtml || infoProbe.status === 401 || infoProbe.status === 403 || infoProbe.status >= 500)) {
      const classified = classifyProviderHttpFailure(infoProbe.status, infoProbe.error, {
        isHtml: infoProbe.isHtml,
        contentType: infoProbe.contentType,
      });
      return {
        ok: false,
        status: 'error',
        statusLabel: classified.statusLabel,
        httpStatus: infoProbe.status,
        contentType: infoProbe.contentType,
        endpointTested: infoProbe.endpointTested,
        message: `${classified.statusLabel} — ${classified.userMessage}`,
        diagnosticDetail: infoProbe.diagnosticDetail,
        capabilities: readyCaps,
        latencyMs,
      };
    }

    const hasPlayerInfo = readyCaps.includes('playerInfo');
    return {
      ok: hasPlayerInfo,
      status: hasPlayerInfo ? (disabledNotes.length > 0 ? 'degraded' : 'ok') : 'error',
      statusLabel: hasPlayerInfo ? 'Connected' : 'Provider Unavailable',
      httpStatus: infoProbe.status,
      contentType: infoProbe.contentType,
      endpointTested: infoProbe.endpointTested,
      message: hasPlayerInfo
        ? `Connected to ${infoProbe.endpointTested}. Active capabilities: ${readyCaps.join(', ')}.${
            disabledNotes.length > 0 ? ` Optional disabled: ${disabledNotes.join('; ')}.` : ''
          }`
        : 'Connected to GEX, but playerInfo provider is not ready.',
      diagnosticDetail: hasPlayerInfo
        ? `Status & info endpoints returned JSON (${infoProbe.contentType}) in ${latencyMs}ms.`
        : 'GEX playerInfo capability is disabled upstream.',
      capabilities: readyCaps,
      latencyMs,
    };
  }

  // Custom / GamesKinbo JSON endpoint connection probe
  const customRes = await fetchJsonSafe(target.url.toString(), headers, config.timeoutMs);
  const latencyMs = Math.max(1, Date.now() - started);

  if (!customRes.ok) {
    // If upstream returned JSON 404 (not HTML) and specifically says player not found, endpoint + auth are reachable
    const isJsonAccountNotFound =
      !customRes.isHtml &&
      customRes.status === 404 &&
      customRes.contentType.includes('json') &&
      /player|account|uid|not found|non trouv/i.test(customRes.diagnosticDetail);

    if (isJsonAccountNotFound) {
      return {
        ok: true,
        status: 'ok',
        statusLabel: 'Connected',
        httpStatus: 200,
        contentType: customRes.contentType,
        endpointTested: customRes.endpointTested,
        message: `Connected to ${customRes.endpointTested} (JSON endpoint & API key accepted; probe UID returned JSON 404).`,
        diagnosticDetail: customRes.diagnosticDetail,
        capabilities: ['playerInfo'],
        latencyMs,
      };
    }

    const classified = classifyProviderHttpFailure(customRes.status, customRes.error, {
      isHtml: customRes.isHtml,
      contentType: customRes.contentType,
    });
    return {
      ok: false,
      status: 'error',
      statusLabel: classified.statusLabel,
      httpStatus: customRes.status,
      contentType: customRes.contentType,
      endpointTested: customRes.endpointTested,
      message: `${classified.statusLabel} — ${classified.userMessage}`,
      diagnosticDetail: customRes.diagnosticDetail,
      capabilities: [],
      latencyMs,
    };
  }

  return {
    ok: true,
    status: 'ok',
    statusLabel: 'Connected',
    httpStatus: customRes.status,
    contentType: customRes.contentType,
    endpointTested: customRes.endpointTested,
    message: `Connected to ${customRes.endpointTested} (verified JSON response).`,
    diagnosticDetail: `HTTP ${customRes.status} [${customRes.contentType}] in ${latencyMs}ms.`,
    capabilities: ['playerInfo'],
    latencyMs,
  };
}

function parseGamesKinboOrCustomProfile(
  raw: Record<string, unknown>,
  uid: string,
  region: ServerRegion,
  providerName: string,
  options: { isCommunity?: boolean } = {}
): { ok: true; profile: FreeFireAccountProfile } | { ok: false; status: number; error: string } {
  if (!raw || typeof raw !== 'object') {
    return {
      ok: false,
      status: 502,
      error: 'Custom Free Fire API returned an empty or unrecognized payload.',
    };
  }

  const rawErrorObj =
    raw.error && typeof raw.error === 'object' && !Array.isArray(raw.error)
      ? (raw.error as Record<string, unknown>)
      : null;
  const hasExplicitError =
    raw.ok === false ||
    raw.success === false ||
    raw.status === 'error' ||
    (typeof raw.error === 'string' && raw.error.trim().length > 0) ||
    Boolean(rawErrorObj);

  if (hasExplicitError) {
    const errMsg =
      (rawErrorObj && typeof rawErrorObj.message === 'string' && rawErrorObj.message) ||
      (typeof raw.message === 'string' && raw.message) ||
      (typeof raw.error === 'string' && raw.error) ||
      'External Free Fire API reported an unsuccessful response.';
    const errStatus =
      typeof raw.statusCode === 'number'
        ? raw.statusCode
        : rawErrorObj && typeof rawErrorObj.status === 'number'
        ? rawErrorObj.status
        : /not found|exist/i.test(errMsg)
        ? 404
        : /unauthoriz|invalid.*key|api key/i.test(errMsg)
        ? 401
        : /forbidden/i.test(errMsg)
        ? 403
        : /rate limit|too many/i.test(errMsg)
        ? 429
        : 502;
    return { ok: false, status: errStatus, error: errMsg };
  }

  const rootData =
    raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data)
      ? (raw.data as Record<string, unknown>)
      : raw;

  const accountInfo = (rootData.AccountInfo ||
    rootData.accountInfo ||
    rootData.basicInfo ||
    rootData.player ||
    raw.AccountInfo ||
    raw.accountInfo ||
    raw.basicInfo ||
    rootData) as Record<string, unknown>;
  const profileInfo = (rootData.AccountProfileInfo ||
    rootData.accountProfileInfo ||
    rootData.profileInfo ||
    accountInfo.profileInfo ||
    {}) as Record<string, unknown>;
  const clanInfo = (rootData.ClanInfo ||
    rootData.clanInfo ||
    rootData.clanBasicInfo ||
    accountInfo.clanInfo ||
    rootData.guildInfo ||
    {}) as Record<string, unknown>;
  const socialInfo = (rootData.SocialInfo ||
    rootData.socialInfo ||
    accountInfo.socialInfo ||
    {}) as Record<string, unknown>;
  const petInfo = (rootData.petInfo ||
    rootData.PetInfo ||
    accountInfo.petInfo ||
    {}) as Record<string, unknown>;
  const creditInfo = (rootData.creditScoreInfo ||
    rootData.CreditScoreInfo ||
    accountInfo.creditScoreInfo ||
    {}) as Record<string, unknown>;

  const combined = { ...raw, ...rootData, ...accountInfo, ...profileInfo };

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
      status: 404,
      error: `لم يتم العثور على بيانات اللاعب للـ UID ${uid} في استجابة المزوّد.`,
    };
  }

  const rawLevel = combined.Level ?? combined.level ?? combined.lvl;
  const levelNum =
    rawLevel !== undefined && rawLevel !== null && String(rawLevel).trim() !== ''
      ? Number(rawLevel)
      : NaN;
  const normalizedLevel =
    Number.isFinite(levelNum) && levelNum > 0 ? Math.trunc(levelNum) : null;

  const rawLikes =
    combined.Liked ??
    combined.liked ??
    combined.likes ??
    combined.likedCount ??
    combined.likeCount ??
    combined.likesCount ??
    socialInfo.liked ??
    socialInfo.likes;
  const likesNum =
    rawLikes !== undefined && rawLikes !== null && String(rawLikes).trim() !== ''
      ? Number(rawLikes)
      : NaN;
  const normalizedLikes =
    Number.isFinite(likesNum) && likesNum >= 0 ? Math.trunc(likesNum) : null;

  const expNum = Number(combined.Exp ?? combined.exp);
  const seasonIdNum = Number(combined.seasonId ?? combined.SeasonId);
  const brPointsNum = Number(combined.rankingPoints ?? combined.RankingPoints);
  const csStarsNum = Number(combined.csRankingPoints ?? combined.CsRankingPoints);
  const creditScoreNum = Number(
    creditInfo.creditScore ?? combined.creditScore
  );

  const brRankRaw =
    combined.Rank ?? combined.rank ?? combined.brRank ?? combined.br_rank ?? combined.rankingGrade;
  const brRank =
    brRankRaw !== undefined && brRankRaw !== null && String(brRankRaw).trim() !== ''
      ? String(brRankRaw)
      : '';

  const brMaxRankRaw = combined.maxRank ?? combined.MaxRank;
  const brMaxRank =
    brMaxRankRaw !== undefined && brMaxRankRaw !== null && String(brMaxRankRaw).trim() !== ''
      ? String(brMaxRankRaw)
      : '';

  const csRankRaw = combined.CsRank ?? combined.csRank ?? combined.cs_rank;
  const csRank =
    csRankRaw !== undefined && csRankRaw !== null && String(csRankRaw).trim() !== ''
      ? String(csRankRaw)
      : '';

  const csMaxRankRaw = combined.csMaxRank ?? combined.CsMaxRank;
  const csMaxRank =
    csMaxRankRaw !== undefined && csMaxRankRaw !== null && String(csMaxRankRaw).trim() !== ''
      ? String(csMaxRankRaw)
      : '';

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

  const createdIso = parseUnixTimestampToIso(
    combined.createAt ?? combined.createdAt ?? combined.accountCreatedAt
  );
  const lastLoginIso = parseUnixTimestampToIso(
    combined.lastLoginAt ?? combined.lastLogin
  );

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

  const directBannerUrl =
    sanitizeDirectImageUrl(combined.bannerUrl) ||
    sanitizeDirectImageUrl(combined.BannerUrl) ||
    sanitizeDirectImageUrl(combined.banner_url) ||
    sanitizeDirectImageUrl(combined.bannerImage);

  const directAvatarUrl =
    sanitizeDirectImageUrl(combined.avatarUrl) ||
    sanitizeDirectImageUrl(combined.AvatarUrl) ||
    sanitizeDirectImageUrl(combined.avatar_url);

  const banStatus = normalizeBanStatus(
    combined.IsBanned ??
      combined.is_banned ??
      combined.banStatus ??
      combined.isBanned ??
      combined.banned
  );

  const equippedItems: FreeFireEquippedItem[] = [];
  if (!options.isCommunity) {
    if (avatarId) {
      equippedItems.push({ id: avatarId, category: 'Avatar', imageUrl: `/api/freefire/image?itemID=${encodeURIComponent(avatarId)}` });
    }
    if (bannerId) {
      equippedItems.push({ id: bannerId, category: 'Banner', imageUrl: `/api/freefire/image?itemID=${encodeURIComponent(bannerId)}` });
    }
  }

  const profile: FreeFireAccountProfile = {
    uid: String(combined.AccountID ?? combined.accountId ?? combined.account_id ?? uid),
    region,
    accountRegion:
      typeof accountInfo.region === 'string'
        ? accountInfo.region
        : typeof combined.region === 'string'
        ? combined.region
        : undefined,
    seasonId: Number.isFinite(seasonIdNum) ? seasonIdNum : undefined,
    nickname,
    level: normalizedLevel,
    exp: Number.isFinite(expNum) ? expNum : undefined,
    likes: normalizedLikes,
    brRank: brRank || undefined,
    brMaxRank: brMaxRank || undefined,
    brPoints: Number.isFinite(brPointsNum) ? brPointsNum : undefined,
    csRank: csRank || undefined,
    csMaxRank: csMaxRank || undefined,
    csStars: Number.isFinite(csStarsNum) ? csStarsNum : undefined,
    guildName: guildName || undefined,
    guildLevel: Number.isFinite(Number(clanInfo.clanLevel ?? clanInfo.ClanLevel))
      ? Number(clanInfo.clanLevel ?? clanInfo.ClanLevel)
      : undefined,
    guildMembers: Number.isFinite(Number(clanInfo.memberNum ?? clanInfo.MemberNum))
      ? Number(clanInfo.memberNum ?? clanInfo.MemberNum)
      : undefined,
    guildCapacity: Number.isFinite(Number(clanInfo.capacity ?? clanInfo.Capacity))
      ? Number(clanInfo.capacity ?? clanInfo.Capacity)
      : undefined,
    booyahPassBadges: Number.isFinite(Number(combined.badgeCnt))
      ? Number(combined.badgeCnt)
      : undefined,
    hasBooyahPass:
      typeof combined.hasElitePass === 'boolean'
        ? combined.hasElitePass
        : undefined,
    creditScore: Number.isFinite(creditScoreNum) ? creditScoreNum : undefined,
    accountCreatedAt: createdIso,
    accountCreatedYear: createdIso
      ? new Date(createdIso).getUTCFullYear()
      : undefined,
    lastLogin: lastLoginIso,
    signature: signature || undefined,
    petName:
      typeof petInfo.name === 'string' && petInfo.name.trim()
        ? petInfo.name.trim()
        : undefined,
    petLevel: Number.isFinite(Number(petInfo.level))
      ? Number(petInfo.level)
      : undefined,
    petExp: Number.isFinite(Number(petInfo.exp)) ? Number(petInfo.exp) : undefined,
    petId: parsePositiveId(petInfo.id) || undefined,
    avatarUrl: directAvatarUrl,
    bannerUrl: directBannerUrl,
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
  | {
      ok: true;
      profile: FreeFireAccountProfile;
      httpStatus?: number;
      contentType?: string;
      latencyMs?: number;
    }
  | {
      ok: false;
      status: number;
      error: string;
      httpStatus?: number;
      contentType?: string;
      diagnosticDetail?: string;
      latencyMs?: number;
    }
> {
  if (!config.enabled) {
    return {
      ok: false,
      status: 503,
      httpStatus: 503,
      contentType: 'none',
      error: 'External Free Fire API provider is disabled by the administrator.',
    };
  }

  if (!/^\d{6,12}$/.test(uid)) {
    return {
      ok: false,
      status: 400,
      httpStatus: 400,
      contentType: 'application/json',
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
      httpStatus: 400,
      contentType: 'application/json',
      error: `Region ${region} is disabled in the active Free Fire API provider settings.`,
    };
  }

  const urlCheck = validateProviderBaseUrl(config.baseUrl, { allowTemplate: true });
  if (!urlCheck.valid) {
    return {
      ok: false,
      status: 503,
      httpStatus: 503,
      contentType: 'none',
      error: `Invalid Free Fire API provider configuration: ${urlCheck.error}`,
    };
  }

  const epCheck = validateProviderEndpoint(config.endpoint || '');
  if (!epCheck.valid) {
    return {
      ok: false,
      status: 400,
      httpStatus: 400,
      contentType: 'none',
      error: `Invalid Free Fire API endpoint configuration: ${epCheck.error}`,
    };
  }

  const target = buildProviderTargetUrl(
    { ...config, baseUrl: urlCheck.normalizedUrl, endpoint: epCheck.normalizedEndpoint },
    uid,
    region
  );

  const cacheRegion = isFreeFireCommunityUrl(urlCheck.normalizedUrl) ? 'sg' : region;
  const cacheKey = `${target.providerType}:${urlCheck.origin}:${target.effectiveEndpoint}:${uid}:${cacheRegion}`;
  if (config.cacheTtlSeconds > 0) {
    const cached = profileCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return {
        ok: true,
        profile: { ...cached.profile, cached: true },
        httpStatus: 200,
        contentType: 'application/json',
        latencyMs: 1,
      };
    }
  }

  if (target.providerType === 'gex') {
    const gexRegion = GEX_REGION_MAP[region];
    const headers = buildProviderHeaders(config);
    const caps = await getGexCapabilities(urlCheck.origin, config);

    const infoPromise = fetchJsonSafe(target.url.toString(), headers, config.timeoutMs);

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
        httpStatus: infoRes.status,
        contentType: infoRes.contentType,
        latencyMs: infoRes.latencyMs,
        diagnosticDetail: infoRes.diagnosticDetail,
        error: infoRes.error,
      };
    }

    if (infoRes.json.ok === false) {
      const errObj = (infoRes.json.error as Record<string, unknown>) || {};
      return {
        ok: false,
        status: Number(errObj.status) || 404,
        httpStatus: Number(errObj.status) || 404,
        contentType: infoRes.contentType,
        latencyMs: infoRes.latencyMs,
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
        httpStatus: 404,
        contentType: infoRes.contentType,
        latencyMs: infoRes.latencyMs,
        error: `No Free Fire player nickname returned for UID ${uid} in region ${region}.`,
      };
    }

    const rawLevel = basic.level;
    const levelNum =
      rawLevel !== undefined && rawLevel !== null && String(rawLevel).trim() !== ''
        ? Number(rawLevel)
        : NaN;
    const normalizedLevel =
      Number.isFinite(levelNum) && levelNum > 0 ? Math.trunc(levelNum) : null;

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
    const rawLikes = basic.liked;
    const likesNum =
      rawLikes !== undefined && rawLikes !== null && String(rawLikes).trim() !== ''
        ? Number(rawLikes)
        : NaN;
    const normalizedLikes =
      Number.isFinite(likesNum) && likesNum >= 0 ? Math.trunc(likesNum) : null;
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
      level: normalizedLevel,
      exp: Number.isFinite(expNum) ? expNum : undefined,
      likes: normalizedLikes,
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

    return {
      ok: true,
      profile,
      httpStatus: infoRes.status,
      contentType: infoRes.contentType,
      latencyMs: infoRes.latencyMs,
    };
  }

  // Custom / Free Fire Community JSON endpoint provider
  const isCommunity = isFreeFireCommunityUrl(urlCheck.normalizedUrl);
  const communityApiKey = isCommunity ? resolveEffectiveApiKey(config) : null;
  if (isCommunity && !communityApiKey) {
    return {
      ok: false,
      status: 503,
      httpStatus: 503,
      contentType: 'none',
      diagnosticDetail: 'Environment variable FREE_FIRE_API_KEY is missing or empty.',
      error:
        'مفتاح FREE_FIRE_API_KEY غير مضبوط على الخادم · Server FREE_FIRE_API_KEY environment variable is missing.',
    };
  }

  const customRes = await fetchJsonSafe(
    target.url.toString(),
    buildProviderHeaders(config),
    config.timeoutMs
  );
  if (!customRes.ok) {
    return {
      ok: false,
      status: customRes.status,
      httpStatus: customRes.status,
      contentType: customRes.contentType,
      latencyMs: customRes.latencyMs,
      diagnosticDetail: customRes.diagnosticDetail,
      error: customRes.error,
    };
  }

  const raw = customRes.json;
  const parsedCustom = parseGamesKinboOrCustomProfile(
    raw,
    uid,
    region,
    isCommunity ? 'Free Fire Community API' : config.name,
    { isCommunity }
  );
  if (!parsedCustom.ok) {
    return {
      ok: false,
      status: parsedCustom.status,
      httpStatus: customRes.status,
      contentType: customRes.contentType,
      latencyMs: customRes.latencyMs,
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

  return {
    ok: true,
    profile,
    httpStatus: customRes.status,
    contentType: customRes.contentType,
    latencyMs: customRes.latencyMs,
  };
}

export function buildFreeFireCommunityProviderConfig(): StoredApiProviderConfig {
  const apiKey = process.env.FREE_FIRE_API_KEY?.trim() || null;
  return {
    providerType: 'custom',
    name: 'Free Fire Community API',
    baseUrl: FREE_FIRE_COMMUNITY_BASE_URL,
    endpoint: FREE_FIRE_COMMUNITY_ENDPOINT,
    enabled: Boolean(apiKey),
    apiKey,
    encryptedApiKey: null,
    useEnvApiKeyFallback: true,
    hasApiKey: Boolean(apiKey),
    apiKeyLast4: null,
    apiKeyUpdatedAt: null,
    apiKeyDisabled: !apiKey,
    apiKeySource: apiKey ? 'env' : 'none',
    userAgent: resolveCleanUserAgent(process.env.FREE_FIRE_API_USER_AGENT),
    supportedRegions: ['ME', 'EU', 'BR', 'IND', 'SG', 'ID', 'TH'],
    timeoutMs: 8000,
    cacheTtlSeconds: 60,
    rateLimitPerMinute: 25,
    lastStatus: 'untested',
    lastError: null,
    lastTestedAt: null,
    lastHttpStatus: null,
    lastContentType: null,
    lastDiagnosticDetail: null,
    requestsTotal: 0,
    errorsTotal: 0,
    lastLatencyMs: null,
    avgLatencyMs: 0,
    capabilities: apiKey ? ['playerInfo'] : [],
  };
}

export async function lookupFreeFireCommunityAccount(
  uid: string,
  region: ServerRegion = 'SG'
) {
  const cfg = buildFreeFireCommunityProviderConfig();
  if (!cfg.apiKey) {
    return {
      ok: false as const,
      status: 503,
      httpStatus: 503,
      contentType: 'none',
      diagnosticDetail: 'Environment variable FREE_FIRE_API_KEY is not configured.',
      error:
        'خدمة فحص الحساب غير مفعّلة حالياً: متغير البيئة FREE_FIRE_API_KEY غير مضبوط على الخادم.',
    };
  }
  return lookupFreeFireAccountWithConfig(uid, region, cfg);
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
