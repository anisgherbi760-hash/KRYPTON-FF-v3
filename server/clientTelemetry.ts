import crypto from 'crypto';
import net from 'net';
import type { Request } from 'express';
import { isPrivateOrReservedIp, maskIpAddress, normalizeIp } from './security.ts';

export type IpSource =
  | 'cloudflare'
  | 'vercel'
  | 'x-forwarded-for'
  | 'x-real-ip'
  | 'express_ip'
  | 'socket'
  | 'unavailable';

export interface ResolvedClientIp {
  ip: string | null;
  ipNormalized: string;
  ipMasked: string;
  ipVersion: 4 | 6 | null;
  source: IpSource;
  behindTrustedProxy: boolean;
  note: string;
}

export interface ClientDeviceInfo {
  source: 'browser_reported';
  browser: string;
  browserName: string | null;
  browserVersion: string | null;
  os: string;
  deviceCategory: 'mobile' | 'tablet' | 'desktop' | 'bot' | 'unknown';
  userAgent: string | null;
  screenDimensions: string | null;
}

export interface ClientGeoInfo {
  country: string | null;
  region: string | null;
  city: string | null;
  timezone: string | null;
  source: 'cloudflare_edge' | 'vercel_edge' | 'ipinfo_api' | 'unavailable';
}

export interface ClientTelemetrySnapshot {
  capturedAtUtc: string;
  ip: string | null;
  ipMasked: string;
  ipVersion: 4 | 6 | null;
  ipSource: IpSource;
  device: ClientDeviceInfo;
  geo: ClientGeoInfo;
}

export type UserActivityAction =
  | 'login_success'
  | 'login_failed'
  | 'logout'
  | 'logout_all'
  | 'freefire_check'
  | 'pubg_check'
  | 'freefire_likes'
  | 'api_error'
  | 'security_event';

export interface UserActivityRecord {
  id: string;
  userId: string | null;
  userEmail: string | null;
  action: UserActivityAction;
  status: 'success' | 'error' | 'blocked' | 'info';
  detail: string | null;
  ipAddress: string | null;
  ipMasked: string;
  ipSource: IpSource;
  browser: string;
  os: string;
  deviceCategory: ClientDeviceInfo['deviceCategory'];
  deviceSource: 'browser_reported';
  screenDimensions: string | null;
  country: string | null;
  region: string | null;
  city: string | null;
  timezone: string | null;
  geoSource: ClientGeoInfo['source'];
  createdAtUtc: string;
}

type RequestLike = Pick<Request, 'headers'> & {
  ip?: string | undefined;
  socket?: { remoteAddress?: string | undefined } | undefined;
};

export function resolveTrustedProxyHops(): number {
  const raw = process.env.TRUSTED_PROXY_HOPS?.trim();
  if (raw !== undefined && raw !== '') {
    const parsed = Number(raw);
    if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 10) {
      return parsed;
    }
  }
  return 1;
}

function getHeaderSingle(req: RequestLike, name: string): string | null {
  const raw = req.headers?.[name] ?? req.headers?.[name.toLowerCase()];
  if (!raw) return null;
  const value = (Array.isArray(raw) ? raw[0] : String(raw)).trim();
  return value || null;
}

function cleanAndValidateIp(raw: string | null | undefined): {
  ip: string;
  version: 4 | 6;
} | null {
  if (!raw) return null;
  let candidate = raw.trim().replace(/^\[|\]$/g, '');
  if (candidate.startsWith('::ffff:')) {
    candidate = candidate.slice(7);
  }
  // Strip IPv4 port suffix if present (e.g. "203.0.113.1:54321")
  if (/^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(candidate)) {
    candidate = candidate.slice(0, candidate.lastIndexOf(':'));
  }
  const version = net.isIP(candidate);
  if (version === 4 || version === 6) {
    return { ip: candidate.toLowerCase(), version };
  }
  return null;
}

function isReverseProxyNetworkIp(rawIp: string): boolean {
  const version = net.isIP(rawIp);
  if (version === 4) {
    const parts = rawIp.split('.').map(Number);
    if (parts.length !== 4) return false;
    const [a, b] = parts;
    return (
      a === 127 ||
      a === 10 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    );
  }
  if (version === 6) {
    return (
      rawIp === '::1' ||
      rawIp.startsWith('fc') ||
      rawIp.startsWith('fd') ||
      /^fe[89ab]/.test(rawIp)
    );
  }
  return false;
}

function isTrustedProxyPeer(req: RequestLike): boolean {
  const socketClean = cleanAndValidateIp(req.socket?.remoteAddress || '');
  return (
    Boolean(process.env.VERCEL) ||
    process.env.CLOUDFLARE_PROXY_TRUSTED === 'true' ||
    process.env.VERCEL_PROXY_TRUSTED === 'true' ||
    Boolean(socketClean && isReverseProxyNetworkIp(socketClean.ip))
  );
}

function isCloudflareEdgeTrusted(req: RequestLike): boolean {
  return process.env.CLOUDFLARE_PROXY_TRUSTED === 'true' && isTrustedProxyPeer(req);
}

function isVercelEdgeTrusted(req: RequestLike): boolean {
  return Boolean(process.env.VERCEL) || (process.env.VERCEL_PROXY_TRUSTED === 'true' && isTrustedProxyPeer(req));
}

/**
 * Resolves the connecting client IP safely using only trusted proxy headers.
 * Never trusts spoofable client-supplied headers from untrusted direct peers.
 * Never claims to recover the original public IP when VPN, proxy, or NAT hides it.
 */
export function resolveClientIpInfo(
  req: RequestLike,
  trustedProxyHops = resolveTrustedProxyHops()
): ResolvedClientIp {
  const trustedPeer = isTrustedProxyPeer(req);
  const socketClean = cleanAndValidateIp(req.socket?.remoteAddress || '');
  const vpnNote =
    'Connecting address as seen by edge/proxy; cannot recover original IP behind VPN, proxy, or NAT.';

  // 1. Cloudflare connecting IP (only when explicitly trusted behind Cloudflare proxy)
  if (isCloudflareEdgeTrusted(req)) {
    const cfRaw = getHeaderSingle(req, 'cf-connecting-ip');
    const cfParsed = cleanAndValidateIp(cfRaw?.split(',')[0]);
    if (cfParsed && !isPrivateOrReservedIp(cfParsed.ip)) {
      return {
        ip: cfParsed.ip,
        ipNormalized: cfParsed.ip,
        ipMasked: maskIpAddress(cfParsed.ip),
        ipVersion: cfParsed.version,
        source: 'cloudflare',
        behindTrustedProxy: true,
        note: vpnNote,
      };
    }
  }

  // 2. Vercel edge connecting IP (overwritten by Vercel edge network)
  if (isVercelEdgeTrusted(req)) {
    const vercelRaw = getHeaderSingle(req, 'x-vercel-forwarded-for');
    if (vercelRaw) {
      const parts = vercelRaw.split(',').map((s) => s.trim()).filter(Boolean);
      const vercelParsed = cleanAndValidateIp(parts[parts.length - 1]);
      if (vercelParsed && !isPrivateOrReservedIp(vercelParsed.ip)) {
        return {
          ip: vercelParsed.ip,
          ipNormalized: vercelParsed.ip,
          ipMasked: maskIpAddress(vercelParsed.ip),
          ipVersion: vercelParsed.version,
          source: 'vercel',
          behindTrustedProxy: true,
          note: vpnNote,
        };
      }
    }
  }

  // 3. Right-to-left X-Forwarded-For walk when immediate peer is trusted
  const xffRaw = req.headers?.['x-forwarded-for'];
  if (trustedProxyHops > 0 && trustedPeer && xffRaw) {
    const list = (Array.isArray(xffRaw) ? xffRaw.join(',') : String(xffRaw))
      .split(',')
      .map((item) => cleanAndValidateIp(item))
      .filter((item): item is { ip: string; version: 4 | 6 } => item !== null);
    if (list.length > 0) {
      const idx = Math.max(0, list.length - trustedProxyHops);
      const chosen = list[idx];
      if (!isPrivateOrReservedIp(chosen.ip) || !socketClean) {
        return {
          ip: chosen.ip,
          ipNormalized: chosen.ip,
          ipMasked: maskIpAddress(chosen.ip),
          ipVersion: chosen.version,
          source: 'x-forwarded-for',
          behindTrustedProxy: true,
          note: vpnNote,
        };
      }
    }
  }

  // 4. Express req.ip (already respects app.set('trust proxy', ...))
  const expressParsed = cleanAndValidateIp(req.ip);
  if (expressParsed && (!trustedPeer || !isPrivateOrReservedIp(expressParsed.ip))) {
    return {
      ip: expressParsed.ip,
      ipNormalized: expressParsed.ip,
      ipMasked: maskIpAddress(expressParsed.ip),
      ipVersion: expressParsed.version,
      source: 'express_ip',
      behindTrustedProxy: trustedPeer,
      note: vpnNote,
    };
  }

  // 5. x-real-ip only when peer is trusted
  if (trustedPeer) {
    const realParsed = cleanAndValidateIp(getHeaderSingle(req, 'x-real-ip'));
    if (realParsed) {
      return {
        ip: realParsed.ip,
        ipNormalized: realParsed.ip,
        ipMasked: maskIpAddress(realParsed.ip),
        ipVersion: realParsed.version,
        source: 'x-real-ip',
        behindTrustedProxy: true,
        note: vpnNote,
      };
    }
  }

  // 6. Direct socket / Express fallback (including loopback during local testing)
  if (expressParsed) {
    return {
      ip: expressParsed.ip,
      ipNormalized: expressParsed.ip,
      ipMasked: maskIpAddress(expressParsed.ip),
      ipVersion: expressParsed.version,
      source: 'express_ip',
      behindTrustedProxy: trustedPeer,
      note: vpnNote,
    };
  }
  if (socketClean) {
    return {
      ip: socketClean.ip,
      ipNormalized: socketClean.ip,
      ipMasked: maskIpAddress(socketClean.ip),
      ipVersion: socketClean.version,
      source: 'socket',
      behindTrustedProxy: false,
      note: vpnNote,
    };
  }

  return {
    ip: null,
    ipNormalized: 'unknown',
    ipMasked: 'unknown',
    ipVersion: null,
    source: 'unavailable',
    behindTrustedProxy: trustedPeer,
    note: vpnNote,
  };
}

export function validateScreenDimensions(
  width: unknown,
  height: unknown
): string | null {
  const w = Number(width);
  const h = Number(height);
  if (
    !Number.isInteger(w) ||
    !Number.isInteger(h) ||
    w < 200 ||
    w > 16384 ||
    h < 200 ||
    h > 16384
  ) {
    return null;
  }
  return `${w}x${h}`;
}

export function parseBrowserDeviceInfo(
  rawUserAgent: string | undefined | null,
  screenDimensions?: string | null
): ClientDeviceInfo {
  const ua = typeof rawUserAgent === 'string' ? rawUserAgent.trim().slice(0, 240) : '';
  if (!ua) {
    return {
      source: 'browser_reported',
      browser: 'Unknown',
      browserName: null,
      browserVersion: null,
      os: 'Unknown',
      deviceCategory: 'unknown',
      userAgent: null,
      screenDimensions: screenDimensions || null,
    };
  }

  const lower = ua.toLowerCase();

  // Bot detection
  const isBot =
    /(bot|crawler|spider|slurp|curl|wget|python-requests|postman|insomnia|headlesschrome|lighthouse)/i.test(
      ua
    );

  // Browser detection (ordered from most specific to generic)
  let browserName: string | null = null;
  let browserVersion: string | null = null;
  const matchBrowser = (name: string, re: RegExp) => {
    if (browserName) return;
    const m = ua.match(re);
    if (m) {
      browserName = name;
      browserVersion = m[1] ? m[1].split('.').slice(0, 2).join('.') : null;
    }
  };
  matchBrowser('Edge', /Edg(?:A|iOS)?\/([\d.]+)/i);
  matchBrowser('Opera', /(?:OPR|Opera)\/([\d.]+)/i);
  matchBrowser('Samsung Internet', /SamsungBrowser\/([\d.]+)/i);
  matchBrowser('Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/i);
  matchBrowser('Chrome', /(?:Chrome|CriOS)\/([\d.]+)/i);
  matchBrowser('Safari', /Version\/([\d.]+).*Safari/i);
  if (!browserName && /Safari\//i.test(ua)) browserName = 'Safari';
  if (!browserName && isBot) browserName = 'Automated Client';

  const browser = browserName
    ? browserVersion
      ? `${browserName} ${browserVersion}`
      : browserName
    : 'Unknown';

  // OS detection
  let os = 'Unknown';
  const androidMatch = ua.match(/Android\s+([\d.]+)/i);
  const iosMatch = ua.match(/(?:iPhone|CPU(?:\s+iPhone)?)\s+OS\s+([\d_]+)/i);
  const ipadOsMatch = ua.match(/iPad.*OS\s+([\d_]+)/i);
  const macMatch = ua.match(/Mac OS X\s+([\d_]+)/i);
  const winMatch = ua.match(/Windows NT\s+([\d.]+)/i);

  if (androidMatch) {
    os = `Android ${androidMatch[1].split('.').slice(0, 2).join('.')}`;
  } else if (iosMatch) {
    os = `iOS ${iosMatch[1].replace(/_/g, '.').split('.').slice(0, 2).join('.')}`;
  } else if (ipadOsMatch) {
    os = `iPadOS ${ipadOsMatch[1].replace(/_/g, '.').split('.').slice(0, 2).join('.')}`;
  } else if (winMatch) {
    const ver = winMatch[1];
    os =
      ver === '10.0'
        ? 'Windows 10/11'
        : ver === '6.3'
        ? 'Windows 8.1'
        : ver === '6.1'
        ? 'Windows 7'
        : `Windows ${ver}`;
  } else if (/CrOS/i.test(ua)) {
    os = 'ChromeOS';
  } else if (macMatch) {
    os = `macOS ${macMatch[1].replace(/_/g, '.').split('.').slice(0, 2).join('.')}`;
  } else if (/Linux/i.test(ua)) {
    os = 'Linux';
  }

  // Device category
  let deviceCategory: ClientDeviceInfo['deviceCategory'] = 'unknown';
  if (isBot) {
    deviceCategory = 'bot';
  } else if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) {
    deviceCategory = 'tablet';
  } else if (/Mobile|iPhone|iPod|Android.*Mobile|Windows Phone|BlackBerry/i.test(ua)) {
    deviceCategory = 'mobile';
  } else if (
    lower.includes('windows') ||
    lower.includes('macintosh') ||
    lower.includes('cros') ||
    lower.includes('linux') ||
    lower.includes('x11')
  ) {
    deviceCategory = 'desktop';
  }

  return {
    source: 'browser_reported',
    browser,
    browserName,
    browserVersion,
    os,
    deviceCategory,
    userAgent: ua,
    screenDimensions: screenDimensions || null,
  };
}

function safeDecodeGeoHeader(value: string | null): string | null {
  if (!value) return null;
  let cleaned = value.trim();
  if (!cleaned || cleaned === 'XX' || cleaned === 'T1' || cleaned === 'unknown') {
    return null;
  }
  try {
    cleaned = decodeURIComponent(cleaned);
  } catch {
    // keep raw cleaned string
  }
  return cleaned.slice(0, 80) || null;
}

export function extractEdgeGeolocation(req: RequestLike): ClientGeoInfo {
  if (isCloudflareEdgeTrusted(req)) {
    const country = safeDecodeGeoHeader(getHeaderSingle(req, 'cf-ipcountry'));
    const region =
      safeDecodeGeoHeader(getHeaderSingle(req, 'cf-region')) ||
      safeDecodeGeoHeader(getHeaderSingle(req, 'cf-region-code'));
    const city = safeDecodeGeoHeader(getHeaderSingle(req, 'cf-ipcity'));
    const timezone = safeDecodeGeoHeader(getHeaderSingle(req, 'cf-timezone'));
    if (country || region || city || timezone) {
      return { country, region, city, timezone, source: 'cloudflare_edge' };
    }
  }

  if (isVercelEdgeTrusted(req)) {
    const country = safeDecodeGeoHeader(getHeaderSingle(req, 'x-vercel-ip-country'));
    const region = safeDecodeGeoHeader(getHeaderSingle(req, 'x-vercel-ip-country-region'));
    const city = safeDecodeGeoHeader(getHeaderSingle(req, 'x-vercel-ip-city'));
    const timezone = safeDecodeGeoHeader(getHeaderSingle(req, 'x-vercel-ip-timezone'));
    if (country || region || city || timezone) {
      return { country, region, city, timezone, source: 'vercel_edge' };
    }
  }

  return {
    country: null,
    region: null,
    city: null,
    timezone: null,
    source: 'unavailable',
  };
}

const geoCache = new Map<string, { value: ClientGeoInfo; expiresAt: number }>();
const GEO_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

export async function resolveIpGeolocation(
  req: RequestLike,
  resolvedIp?: string | null
): Promise<ClientGeoInfo> {
  const edge = extractEdgeGeolocation(req);
  if (edge.source !== 'unavailable') return edge;

  const ip = resolvedIp ? normalizeIp(resolvedIp) : resolveClientIpInfo(req).ipNormalized;
  const apiKey = process.env.GEOIP_API_KEY?.trim() || process.env.IPINFO_TOKEN?.trim() || '';
  if (!apiKey || !ip || ip === 'unknown' || net.isIP(ip) === 0 || isPrivateOrReservedIp(ip)) {
    return edge;
  }

  const now = Date.now();
  const cached = geoCache.get(ip);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  try {
    const url = `https://ipinfo.io/${encodeURIComponent(ip)}/json?token=${encodeURIComponent(apiKey)}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) return edge;
    const data = (await response.json()) as {
      country?: unknown;
      region?: unknown;
      city?: unknown;
      timezone?: unknown;
      bogon?: boolean;
    };
    if (data.bogon) return edge;
    const info: ClientGeoInfo = {
      country: typeof data.country === 'string' && data.country.trim() ? data.country.trim().slice(0, 64) : null,
      region: typeof data.region === 'string' && data.region.trim() ? data.region.trim().slice(0, 80) : null,
      city: typeof data.city === 'string' && data.city.trim() ? data.city.trim().slice(0, 80) : null,
      timezone: typeof data.timezone === 'string' && data.timezone.trim() ? data.timezone.trim().slice(0, 64) : null,
      source: 'ipinfo_api',
    };
    if (geoCache.size > 2000) geoCache.clear();
    geoCache.set(ip, { value: info, expiresAt: now + GEO_CACHE_TTL_MS });
    return info;
  } catch {
    return edge;
  }
}

export async function captureClientTelemetry(
  req: RequestLike,
  options?: { screenWidth?: unknown; screenHeight?: unknown; skipExternalGeo?: boolean }
): Promise<ClientTelemetrySnapshot> {
  const ipInfo = resolveClientIpInfo(req);
  const screenDimensions = validateScreenDimensions(options?.screenWidth, options?.screenHeight);
  const device = parseBrowserDeviceInfo(
    typeof req.headers?.['user-agent'] === 'string' ? req.headers['user-agent'] : null,
    screenDimensions
  );
  const geo = options?.skipExternalGeo
    ? extractEdgeGeolocation(req)
    : await resolveIpGeolocation(req, ipInfo.ip);

  return {
    capturedAtUtc: new Date().toISOString(),
    ip: ipInfo.ip,
    ipMasked: ipInfo.ipMasked,
    ipVersion: ipInfo.ipVersion,
    ipSource: ipInfo.source,
    device,
    geo,
  };
}

const activityRingBuffer: UserActivityRecord[] = [];
const MAX_ACTIVITY_BUFFER = 500;

export function buildUserActivityRecord(params: {
  userId?: string | null;
  userEmail?: string | null;
  action: UserActivityAction;
  status: UserActivityRecord['status'];
  detail?: string | null;
  telemetry: ClientTelemetrySnapshot;
}): UserActivityRecord {
  const record: UserActivityRecord = {
    id: crypto.randomUUID(),
    userId: params.userId ?? null,
    userEmail: params.userEmail ? params.userEmail.trim().toLowerCase() : null,
    action: params.action,
    status: params.status,
    detail: params.detail ? params.detail.slice(0, 280) : null,
    ipAddress: params.telemetry.ip,
    ipMasked: params.telemetry.ipMasked,
    ipSource: params.telemetry.ipSource,
    browser: params.telemetry.device.browser,
    os: params.telemetry.device.os,
    deviceCategory: params.telemetry.device.deviceCategory,
    deviceSource: 'browser_reported',
    screenDimensions: params.telemetry.device.screenDimensions,
    country: params.telemetry.geo.country,
    region: params.telemetry.geo.region,
    city: params.telemetry.geo.city,
    timezone: params.telemetry.geo.timezone,
    geoSource: params.telemetry.geo.source,
    createdAtUtc: params.telemetry.capturedAtUtc || new Date().toISOString(),
  };

  activityRingBuffer.unshift(record);
  if (activityRingBuffer.length > MAX_ACTIVITY_BUFFER) {
    activityRingBuffer.length = MAX_ACTIVITY_BUFFER;
  }
  return record;
}

export function getBufferedUserActivities(limit = 100): UserActivityRecord[] {
  return activityRingBuffer.slice(0, Math.max(1, Math.min(limit, MAX_ACTIVITY_BUFFER)));
}

export function getLatestTelemetryForUser(userId: string): UserActivityRecord | null {
  return activityRingBuffer.find((item) => item.userId === userId) || null;
}

export function resetClientTelemetryForTests(): void {
  activityRingBuffer.length = 0;
  geoCache.clear();
}
