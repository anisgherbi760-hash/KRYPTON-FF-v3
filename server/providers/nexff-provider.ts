import type {
  ApiRegionCode,
  FreeFireAccountProfile,
  FreeFireBadgeItem,
  FreeFireDataSourceTag,
  FreeFireDecorationItem,
  FreeFireEquippedItem,
  NexffSupplementaryConfig,
  ProviderDiagnosticsResult,
} from '../../src/types/krypton.ts';
import {
  assertSafeExternalHttpsUrl,
  validateExternalHttpsUrlSyntax,
} from '../security.ts';
import {
  isKnownBrokenImageUrl,
  isSafeDisplayImageUrl,
  resolveVerifiedItemIconUrl,
  verifyLiveImageUrl,
  type ImageProbeFn,
} from './image-validator.ts';
import type { FetchLike } from './nftoken-provider.ts';

export const NEXFF_SUPPLEMENTARY_ID = 'nexff-supplementary' as const;
export const NEXFF_DEFAULT_NAME = 'NexFF Supplementary Enrichment';
export const NEXFF_DEFAULT_BASE_URL = 'https://nexff.vercel.app';
export const NEXFF_DEFAULT_ENDPOINT = '/api/info';
export const NEXFF_DEFAULT_BANNER_ENDPOINT = '/api/banner';
export const NEXFF_DEFAULT_HEALTH_ENDPOINT = '/api/health';

export type NexffRegionResolution = { region: 'ME' | 'BR' | 'EU' | 'IND'; source: 'requested' | 'detected' | 'fallback'; requested: string };

/**
 * NexFF accepts only ME, BR, EU and IND. AUTO is a UI/input mode and must
 * never be forwarded upstream. Prefer the region detected by the primary
 * lookup; use ME only when no supported region can be established.
 */
export function resolveNexffRegion(requestedRegion: unknown, detectedRegion?: unknown): NexffRegionResolution {
  const requested = typeof requestedRegion === 'string' ? requestedRegion.trim().toUpperCase() : '';
  const detected = typeof detectedRegion === 'string' ? detectedRegion.trim().toUpperCase() : '';
  const supported = new Set(['ME', 'BR', 'EU', 'IND']);
  if (requested !== 'AUTO' && supported.has(requested)) {
    return { region: requested as NexffRegionResolution['region'], source: 'requested', requested: requested || 'AUTO' };
  }
  if (supported.has(detected)) {
    return { region: detected as NexffRegionResolution['region'], source: 'detected', requested: requested || 'AUTO' };
  }
  return { region: 'ME', source: 'fallback', requested: requested || 'AUTO' };
}

export interface NexffSupplementaryData {
  uid: string;
  region: string;
  nickname?: string;
  level?: number;
  exp?: number;
  likes?: number;
  accountRegion?: string;
  brRank?: string;
  brMaxRank?: string;
  brPoints?: number;
  csRank?: string;
  csMaxRank?: string;
  csStars?: number;
  guildName?: string;
  guildId?: string;
  guildLevel?: number;
  guildMembers?: number;
  guildCapacity?: number;
  guildCaptainId?: string;
  signature?: string;
  gender?: string;
  accountType?: string;
  veteranLabel?: string;
  isDeleted?: boolean;
  createdAt?: string;
  lastLoginAt?: string;
  releaseVersion?: string;
  seasonId?: number;
  creditScore?: number;
  diamondsSpent?: number;
  hasBooyahPass?: boolean;
  booyahPassBadges?: number;
  passes?: {
    booyahPass?: boolean;
    elitePass?: boolean;
    badges?: number;
    level?: number;
  };
  avatarId?: string;
  bannerId?: string;
  avatarUrl?: string;
  bannerUrl?: string;
  characterId?: string;
  characterName?: string;
  equippedSkills?: string[];
  petId?: string;
  petName?: string;
  petLevel?: number;
  petExp?: number;
  petSkinId?: string;
  primeLevel?: number;
  primeBannerUrl?: string;
  extraFields?: Record<string, string | number | boolean>;
  itemsById: Record<string, FreeFireEquippedItem>;
  equippedItems: FreeFireEquippedItem[];
  badges: FreeFireBadgeItem[];
  decorations: FreeFireDecorationItem[];
  latencyMs: number;
  httpStatus: number;
  contentType: string;
}

interface CachedNexffEntry {
  data: NexffSupplementaryData;
  expiresAt: number;
}

const nexffCache = new Map<string, CachedNexffEntry>();
let nexffCooldownUntilMs = 0;
let nexffConsecutiveTimeouts = 0;
const NEXFF_COOLDOWN_AFTER_TIMEOUT_MS = 180_000;

export function clearNexffCache(): void {
  nexffCache.clear();
  nexffCooldownUntilMs = 0;
  nexffConsecutiveTimeouts = 0;
}

export function getNexffCooldownUntilIso(): string | null {
  if (nexffCooldownUntilMs > Date.now()) {
    return new Date(nexffCooldownUntilMs).toISOString();
  }
  return null;
}

export function recordNexffLookupOutcome(ok: boolean, httpStatus: number): void {
  if (ok) {
    nexffConsecutiveTimeouts = 0;
    nexffCooldownUntilMs = 0;
    return;
  }
  if (httpStatus === 504 || httpStatus === 502 || httpStatus === 503) {
    nexffConsecutiveTimeouts += 1;
    // Open short circuit-breaker on first 504 timeout or repeated 502/503 so AuraFFX stays fast
    if (httpStatus === 504 || nexffConsecutiveTimeouts >= 2) {
      nexffCooldownUntilMs = Date.now() + NEXFF_COOLDOWN_AFTER_TIMEOUT_MS;
    }
  }
}

export function resolveNexffEnvBaseUrl(): string {
  const envUrl =
    process.env.NEXFF_BASE_URL?.trim() ||
    process.env.NEXFF_API_BASE_URL?.trim();
  if (envUrl && /^https:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }
  return NEXFF_DEFAULT_BASE_URL;
}

export function getDefaultNexffConfig(
  overrides?: Partial<NexffSupplementaryConfig>
): NexffSupplementaryConfig {
  const now = new Date().toISOString();
  return {
    id: NEXFF_SUPPLEMENTARY_ID,
    installed: overrides?.installed ?? true,
    enabled: overrides?.enabled ?? true,
    name: overrides?.name?.trim() || NEXFF_DEFAULT_NAME,
    baseUrl: overrides?.baseUrl?.trim().replace(/\/+$/, '') || resolveNexffEnvBaseUrl(),
    // Migrate the previous built-in route while preserving explicitly configured custom endpoints.
    endpoint: (() => {
      const configured = normalizeRelPath(overrides?.endpoint, NEXFF_DEFAULT_ENDPOINT);
      return configured === '/api/freefire/get' ? NEXFF_DEFAULT_ENDPOINT : configured;
    })(),
    bannerEndpoint: normalizeRelPath(overrides?.bannerEndpoint, NEXFF_DEFAULT_BANNER_ENDPOINT),
    healthEndpoint: normalizeRelPath(overrides?.healthEndpoint, NEXFF_DEFAULT_HEALTH_ENDPOINT),
    timeoutMs: clampInt(overrides?.timeoutMs, 5500, 1500, 20000),
    cacheTtlSeconds: clampInt(overrides?.cacheTtlSeconds, 300, 0, 3600),
    lastStatus:
      overrides?.lastStatus === 'ok' ||
      overrides?.lastStatus === 'degraded' ||
      overrides?.lastStatus === 'error'
        ? overrides.lastStatus
        : 'untested',
    healthStatus:
      overrides?.healthStatus === 'ok' || overrides?.healthStatus === 'error'
        ? overrides.healthStatus
        : 'untested',
    lookupStatus:
      overrides?.lookupStatus === 'ok' ||
      overrides?.lookupStatus === 'timeout' ||
      overrides?.lookupStatus === 'error'
        ? overrides.lookupStatus
        : 'untested',
    cooldownUntil: overrides?.cooldownUntil ?? null,
    lastError: overrides?.lastError ?? null,
    lastTestedAt: overrides?.lastTestedAt ?? null,
    lastSuccessAt: overrides?.lastSuccessAt ?? null,
    lastSyncAt: overrides?.lastSyncAt ?? null,
    lastHttpStatus: overrides?.lastHttpStatus ?? null,
    lastContentType: overrides?.lastContentType ?? null,
    lastDiagnosticDetail: overrides?.lastDiagnosticDetail ?? null,
    requestsTotal: Number(overrides?.requestsTotal ?? 0) || 0,
    errorsTotal: Number(overrides?.errorsTotal ?? 0) || 0,
    successCount: Number(overrides?.successCount ?? 0) || 0,
    failedCount: Number(overrides?.failedCount ?? 0) || 0,
    lastLatencyMs:
      typeof overrides?.lastLatencyMs === 'number' ? overrides.lastLatencyMs : null,
    avgLatencyMs: Number(overrides?.avgLatencyMs ?? 0) || 0,
    updatedAt: overrides?.updatedAt || now,
  };
}

function normalizeRelPath(val: unknown, fallback: string): string {
  if (typeof val !== 'string' || !val.trim()) return fallback;
  const trimmed = val.trim();
  if (/[\r\n\0]/.test(trimmed) || trimmed.includes('..') || /^[a-zA-Z]+:/.test(trimmed)) {
    return fallback;
  }
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

function clampInt(val: unknown, fallback: number, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.min(max, Math.max(min, Math.round(val)));
}

function asNonEmptyStr(val: unknown): string | undefined {
  if (typeof val === 'string') {
    const t = val.trim();
    return t || undefined;
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    return String(val);
  }
  return undefined;
}

function asNum(val: unknown): number | undefined {
  if (val === null || val === undefined || String(val).trim() === '') return undefined;
  const n = Number(val);
  return Number.isFinite(n) ? n : undefined;
}

async function fetchNexffJsonSafe(
  url: string,
  timeoutMs: number,
  fetchImpl?: FetchLike
): Promise<
  | { ok: true; status: number; contentType: string; latencyMs: number; json: Record<string, unknown> }
  | { ok: false; status: number; contentType: string; latencyMs: number; error: string; detail: string }
> {
  const started = Date.now();
  const effectiveTimeout = Math.min(Math.max(timeoutMs || 5500, 300), 20_000);
  const doFetch = fetchImpl ?? globalThis.fetch;

  if (!fetchImpl) {
    const ssrf = await assertSafeExternalHttpsUrl(url);
    if (!ssrf.valid) {
      return {
        ok: false,
        status: 400,
        contentType: 'none',
        latencyMs: Math.max(1, Date.now() - started),
        error: ssrf.error,
        detail: ssrf.error,
      };
    }
  }

  try {
    const res = await doFetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'KRYPTON-FF-Enrichment/1.0',
      },
      redirect: 'manual',
      signal: AbortSignal.timeout(effectiveTimeout),
    });

    const latencyMs = Math.max(1, Date.now() - started);
    const rawCt = res.headers.get('content-type') || '';
    const contentType = rawCt.split(';')[0].trim().toLowerCase() || 'unknown';

    if ([301, 302, 303, 307, 308].includes(res.status)) {
      return {
        ok: false,
        status: 502,
        contentType,
        latencyMs,
        error: 'رفض المزود الإضافي بسبب إعادة توجيه غير متوقعة.',
        detail: `Unexpected HTTP redirect (${res.status}) from NexFF.`,
      };
    }

    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > 1024 * 1024) {
      return {
        ok: false,
        status: 502,
        contentType,
        latencyMs,
        error: 'حجم استجابة NexFF يتجاوز الحد الأقصى المسموح به.',
        detail: 'NexFF response exceeded 1MB.',
      };
    }

    const text = buf.toString('utf8').trim();
    const looksLikeHtml =
      contentType.includes('text/html') ||
      contentType.includes('application/xhtml') ||
      /^<!doctype\s+html/i.test(text) ||
      /^<(html|head|body|title|h1|div)/i.test(text);

    if (looksLikeHtml) {
      return {
        ok: false,
        status: res.status >= 400 ? res.status : 502,
        contentType,
        latencyMs,
        error: `أعاد NexFF صفحة HTML بدلاً من JSON (HTTP ${res.status}).`,
        detail: `Expected JSON from NexFF, received HTML (${contentType}, HTTP ${res.status}).`,
      };
    }

    if (!text) {
      return {
        ok: false,
        status: res.status >= 400 ? res.status : 502,
        contentType,
        latencyMs,
        error: `أعاد NexFF استجابة فارغة (HTTP ${res.status}).`,
        detail: `Empty response body from NexFF (HTTP ${res.status}).`,
      };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return {
        ok: false,
        status: res.status >= 400 ? res.status : 502,
        contentType,
        latencyMs,
        error: `أعاد NexFF استجابة JSON غير صالحة (HTTP ${res.status}).`,
        detail: `Invalid JSON syntax from NexFF (HTTP ${res.status}).`,
      };
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        ok: false,
        status: 502,
        contentType,
        latencyMs,
        error: 'هيكل استجابة NexFF غير صالح.',
        detail: 'Expected JSON object from NexFF.',
      };
    }

    const jsonObj = parsed as Record<string, unknown>;
    if (!res.ok || jsonObj.ok === false || typeof jsonObj.error === 'string') {
      const msg =
        asNonEmptyStr(jsonObj.error) ||
        asNonEmptyStr(jsonObj.message) ||
        `HTTP ${res.status}`;
      const statusOut = res.status >= 400 ? res.status : 502;
      const friendlyErr =
        statusOut === 404
          ? `NexFF Lookup: الحساب أو المسار غير موجود (HTTP 404): ${msg}`
          : statusOut === 429
          ? `NexFF Lookup: تم تجاوز حد الطلبات (HTTP 429 Rate Limited): ${msg}`
          : statusOut === 504
          ? `NexFF Lookup: انتهت مهلة الخادم المصدر (HTTP 504 Gateway Timeout): ${msg}`
          : statusOut === 502 || statusOut === 503 || statusOut === 500
          ? `NexFF Lookup: عطل مؤقت في الخادم المصدر (HTTP ${statusOut}): ${msg}`
          : `تعذّر إثراء البيانات عبر NexFF (HTTP ${statusOut}): ${msg}`;
      return {
        ok: false,
        status: statusOut,
        contentType,
        latencyMs,
        error: friendlyErr,
        detail: `NexFF error HTTP ${statusOut}: ${msg}`,
      };
    }

    return {
      ok: true,
      status: res.status,
      contentType,
      latencyMs,
      json: jsonObj,
    };
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - started);
    const errWithCode = err as { code?: string; cause?: { code?: string } };
    const isTimeout =
      err instanceof Error &&
      (err.name === 'TimeoutError' ||
        err.name === 'AbortError' ||
        errWithCode?.code === 'ETIMEDOUT' ||
        errWithCode?.cause?.code === 'UND_ERR_CONNECT_TIMEOUT');
    const detail = err instanceof Error ? err.message : 'Network error';
    return {
      ok: false,
      status: isTimeout ? 504 : 503,
      contentType: 'none',
      latencyMs,
      error: isTimeout
        ? `انتهت مهلة الاتصال بـ NexFF (${effectiveTimeout}ms).`
        : `تعذّر الاتصال بخدمة NexFF: ${detail}`,
      detail,
    };
  }
}

function classifyAssetKind(
  typeStr?: string,
  typeCode?: string
): 'avatar' | 'banner' | 'weapon' | 'vehicle' | 'emote' | 'bundle' | 'pet' | 'badge' | 'pin' | 'character' | 'outfit' {
  const t = `${typeStr || ''} ${typeCode || ''}`.toLowerCase();
  if (t.includes('أفاتار') || t.includes('avatar') || typeCode === 'A') return 'avatar';
  if (t.includes('بانر') || t.includes('banner') || typeCode === 'B') return 'banner';
  if (t.includes('سلاح') || t.includes('weapon') || t.includes('gun') || typeCode === 'W') {
    return 'weapon';
  }
  if (t.includes('مركبة') || t.includes('سيارة') || t.includes('vehicle') || t.includes('car') || t.includes('bike')) {
    return 'vehicle';
  }
  if (t.includes('تعبير') || t.includes('رقص') || t.includes('emote') || t.includes('animation') || t.includes('arrival')) {
    return 'emote';
  }
  if (t.includes('حزمة') || t.includes('bundle')) return 'bundle';
  if (t.includes('شخصية') || t.includes('character')) return 'character';
  if (t.includes('حيوان') || t.includes('أليف') || t.includes('pet')) return 'pet';
  if (t.includes('شارة') || t.includes('badge')) return 'badge';
  if (t.includes('دبوس') || t.includes('pin')) return 'pin';
  return 'outfit';
}

function normalizeDisplayCategory(typeStr?: string, kind?: string): string {
  if (typeStr && typeStr.trim()) return typeStr.trim();
  switch (kind) {
    case 'avatar':
      return 'أفاتار / Avatar';
    case 'banner':
      return 'بانر / Banner';
    case 'weapon':
      return 'سكن سلاح / Weapon Skin';
    case 'vehicle':
      return 'مركبة / Vehicle';
    case 'emote':
      return 'تعبيرات / Emote';
    case 'bundle':
      return 'حزمة / Bundle';
    case 'character':
      return 'شخصية / Character';
    case 'pet':
      return 'أليف / Pet';
    case 'badge':
      return 'شارة / Badge';
    case 'pin':
      return 'دبوس / Pin';
    default:
      return 'أزياء / Outfit';
  }
}

function isMockNexffBannerPayload(data: Record<string, unknown>, uid: string): boolean {
  const nick = asNonEmptyStr(data.nickname) || '';
  const level = asNum(data.level);
  const likes = asNum(data.likes);
  const suffix = uid.slice(-4);
  if (nick === `Player_${suffix}` && level === 50 && likes === 1000) {
    return true;
  }
  return false;
}

export interface NexffDiagnosticsResult
  extends Omit<ProviderDiagnosticsResult, 'healthStatus'> {
  healthStatus: 'ok' | 'error';
  lookupStatus: 'ok' | 'timeout' | 'error' | 'skipped';
}

export async function testNexffConnection(
  cfg: NexffSupplementaryConfig,
  options: {
    testUid?: string;
    region?: ApiRegionCode;
    fetchImpl?: FetchLike;
  } = {}
): Promise<NexffDiagnosticsResult> {
  const testedAt = new Date().toISOString();
  const baseUrl = cfg.baseUrl.replace(/\/+$/, '');

  if (!options.fetchImpl) {
    const ssrf = await assertSafeExternalHttpsUrl(baseUrl);
    if (!ssrf.valid) {
      return {
        ok: false,
        status: 'error',
        statusLabel: 'Blocked Provider URL',
        healthStatus: 'error',
        lookupStatus: 'skipped',
        httpStatus: 400,
        contentType: 'none',
        latencyMs: 0,
        endpointTested: baseUrl,
        message: ssrf.error,
        diagnosticDetail: ssrf.error,
        capabilities: [],
        testedAt,
      };
    }
  } else if (!validateExternalHttpsUrlSyntax(baseUrl).valid) {
    return {
      ok: false,
      status: 'error',
      statusLabel: 'Invalid Provider URL',
      healthStatus: 'error',
      lookupStatus: 'skipped',
      httpStatus: 400,
      contentType: 'none',
      latencyMs: 0,
      endpointTested: baseUrl,
      message: 'رابط NexFF غير صالح (يجب أن يبدأ بـ HTTPS).',
      diagnosticDetail: 'Invalid NexFF baseUrl syntax.',
      capabilities: [],
      testedAt,
    };
  }

  const healthUrl = `${baseUrl}${cfg.healthEndpoint || NEXFF_DEFAULT_HEALTH_ENDPOINT}`;
  const healthRes = await fetchNexffJsonSafe(healthUrl, Math.min(cfg.timeoutMs, 6000), options.fetchImpl);

  if (!healthRes.ok) {
    return {
      ok: false,
      status: 'error',
      statusLabel:
        healthRes.status === 504 ? 'Health Timeout (504)' : `Health Error (${healthRes.status})`,
      healthStatus: 'error',
      lookupStatus: 'skipped',
      httpStatus: healthRes.status,
      contentType: healthRes.contentType,
      latencyMs: healthRes.latencyMs,
      endpointTested: healthUrl,
      message: healthRes.error,
      diagnosticDetail: healthRes.detail,
      capabilities: [],
      testedAt,
    };
  }

  // Always verify REAL lookup with valid UID — Health OK alone is NEVER proof that Lookup works!
  const effectiveTestUid =
    options.testUid && /^\d{6,12}$/.test(options.testUid.trim())
      ? options.testUid.trim()
      : '608823917';
  const regionResolution = resolveNexffRegion(options.region ?? 'AUTO');
  const region = regionResolution.region;
  const lookupUrl = `${baseUrl}${cfg.endpoint || NEXFF_DEFAULT_ENDPOINT}?uid=${encodeURIComponent(
    effectiveTestUid
  )}&region=${encodeURIComponent(region)}`;

  const lookupRes = await fetchNexffJsonSafe(lookupUrl, cfg.timeoutMs, options.fetchImpl);
  if (!lookupRes.ok) {
    const isTimeout = lookupRes.status === 504;
    recordNexffLookupOutcome(false, lookupRes.status);
    return {
      ok: false,
      status: 'error',
      statusLabel: isTimeout
        ? 'Health OK · Lookup Timeout (504)'
        : `Health OK · Lookup HTTP ${lookupRes.status}`,
      healthStatus: 'ok',
      lookupStatus: isTimeout ? 'timeout' : 'error',
      httpStatus: lookupRes.status,
      contentType: lookupRes.contentType,
      latencyMs: lookupRes.latencyMs,
      endpointTested: lookupUrl,
      message: isTimeout
        ? `نقطة /api/health تستجيب (200 OK · ${healthRes.latencyMs}ms)، لكن فحص الحساب الفعلي (Lookup) ينتهي بمهلة HTTP 504 خلال ${cfg.timeoutMs}ms — المشكلة في محرك جلب البيانات الداخلي لدى NexFF. AuraFFX غير متأثر.`
        : `نقطة /api/health تستجيب (200 OK)، لكن فحص الحساب الفعلي فشل (HTTP ${lookupRes.status}): ${lookupRes.error}`,
      diagnosticDetail: `Health=${healthRes.status} (${healthRes.latencyMs}ms), Lookup=${lookupRes.status} (${lookupRes.latencyMs}ms), CT=${lookupRes.contentType}. ${lookupRes.detail}`,
      capabilities: ['healthCheckOnly'],
      sampleMappedFields: {
        healthOk: 1,
        lookupOk: 0,
        uidTested: effectiveTestUid,
        regionTested: region,
      },
      testedAt,
    };
  }

  const dataObj =
    lookupRes.json.data && typeof lookupRes.json.data === 'object'
      ? (lookupRes.json.data as Record<string, unknown>)
      : lookupRes.json;
  const playerObj =
    dataObj.player && typeof dataObj.player === 'object'
      ? (dataObj.player as Record<string, unknown>)
      : null;
  const basicObj =
    dataObj.basicInfo && typeof dataObj.basicInfo === 'object'
      ? (dataObj.basicInfo as Record<string, unknown>)
      : null;
  const hasRealAccountData = Boolean(
    asNonEmptyStr(playerObj?.nickname) ||
      asNonEmptyStr(playerObj?.name) ||
      asNonEmptyStr(basicObj?.nickname) ||
      asNonEmptyStr(dataObj.nickname) ||
      asNonEmptyStr(dataObj.name) ||
      (dataObj.raw && typeof dataObj.raw === 'object' && (asNonEmptyStr((dataObj.raw as Record<string, unknown>).name) || asNonEmptyStr((dataObj.raw as Record<string, unknown>).nickname))) ||
      (dataObj.items && typeof dataObj.items === 'object' && Object.keys(dataObj.items as Record<string, unknown>).length > 0)
  );

  if (!hasRealAccountData) {
    recordNexffLookupOutcome(false, 502);
    return {
      ok: false,
      status: 'error',
      statusLabel: 'Health OK · Empty Lookup JSON',
      healthStatus: 'ok',
      lookupStatus: 'error',
      httpStatus: 502,
      contentType: lookupRes.contentType,
      latencyMs: lookupRes.latencyMs,
      endpointTested: lookupUrl,
      message: 'أعاد NexFF استجابة JSON بدون بيانات حساب فعلية أو عناصر صالحة.',
      diagnosticDetail: 'Lookup returned HTTP 200 JSON without verified account/items payload.',
      capabilities: ['healthCheckOnly'],
      sampleMappedFields: {
        healthOk: 1,
        lookupOk: 0,
        uidTested: effectiveTestUid,
        regionTested: region,
      },
      testedAt,
    };
  }

  recordNexffLookupOutcome(true, lookupRes.status);
  const itemsObj =
    dataObj.items && typeof dataObj.items === 'object'
      ? (dataObj.items as Record<string, unknown>)
      : {};
  return {
    ok: true,
    status: 'ok',
    statusLabel: 'Health OK · Lookup Verified',
    healthStatus: 'ok',
    lookupStatus: 'ok',
    httpStatus: lookupRes.status,
    contentType: lookupRes.contentType,
    latencyMs: lookupRes.latencyMs,
    endpointTested: lookupUrl,
    message: `نجح فحص Health و Lookup الفعلي عبر NexFF للحساب ${effectiveTestUid} (${region}) خلال ${lookupRes.latencyMs}ms.`,
    diagnosticDetail: `Verified NexFF Health (${healthRes.status}) and Lookup (${lookupRes.status}) with real JSON payload.`,
    capabilities: ['itemCatalog', 'rarityTags', 'iconEnrichment', 'optionalOnly'],
    sampleMappedFields: {
      healthOk: 1,
      lookupOk: 1,
      uid: effectiveTestUid,
      region,
      itemsResolved: Object.keys(itemsObj).length,
    },
    testedAt,
  };
}

export async function fetchNexffSupplementaryData(
  uid: string,
  region: string,
  cfg: NexffSupplementaryConfig,
  options: {
    fetchImpl?: FetchLike;
    imageProbeImpl?: ImageProbeFn;
    bypassCache?: boolean;
    needsMedia?: boolean;
    skipImageLiveProbe?: boolean;
  } = {}
): Promise<
  | { ok: true; data: NexffSupplementaryData }
  | { ok: false; status: number; contentType: string; latencyMs: number; error: string; detail: string }
> {
  // CRITICAL: Never send ANY request when disabled or removed
  if (!cfg.installed || !cfg.enabled) {
    return {
      ok: false,
      status: 503,
      contentType: 'none',
      latencyMs: 0,
      error: 'NexFF supplementary provider is disabled or removed.',
      detail: 'NexFF skipped (installed=false or enabled=false).',
    };
  }

  const cleanUid = uid.trim();
  const regionResolution = resolveNexffRegion(region);
  const cleanRegion = regionResolution.region;
  const baseUrl = cfg.baseUrl.replace(/\/+$/, '');
  const cacheKey = `${baseUrl}:${cleanUid}:${cleanRegion}`;

  if (!options.bypassCache && cfg.cacheTtlSeconds > 0) {
    const cached = nexffCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return { ok: true, data: { ...cached.data, latencyMs: 1 } };
    }
    if (cached) nexffCache.delete(cacheKey);
  }

  // Respect short cooldown circuit-breaker when live NexFF previously timed out (504)
  if (!options.fetchImpl && !options.bypassCache && nexffCooldownUntilMs > Date.now()) {
    const remainingSec = Math.ceil((nexffCooldownUntilMs - Date.now()) / 1000);
    return {
      ok: false,
      status: 504,
      contentType: 'none',
      latencyMs: 0,
      error: `تم تخطي NexFF مؤقتاً (Cooldown ${remainingSec}s) بسبب مهلة HTTP 504 سابقة للحفاظ على سرعة AuraFFX.`,
      detail: `NexFF circuit breaker active until ${new Date(nexffCooldownUntilMs).toISOString()}.`,
    };
  }

  const getUrl = `${baseUrl}${cfg.endpoint || NEXFF_DEFAULT_ENDPOINT}?uid=${encodeURIComponent(
    cleanUid
  )}&region=${encodeURIComponent(cleanRegion)}`;

  const res = await fetchNexffJsonSafe(getUrl, cfg.timeoutMs, options.fetchImpl);
  if (!res.ok) {
    if (!options.fetchImpl) {
      recordNexffLookupOutcome(false, res.status);
    }
    return {
      ...res,
      error: `${res.error} Region المرسلة إلى NexFF: ${cleanRegion}.`,
      detail: `NexFF lookup failed; regionSent=${cleanRegion}; requestedRegion=${regionResolution.requested}; resolution=${regionResolution.source}; ${res.detail}`,
    };
  }
  if (!options.fetchImpl) {
    recordNexffLookupOutcome(true, res.status);
  }

  const payload = res.json;
  const dataObj =
    payload.data && typeof payload.data === 'object'
      ? (payload.data as Record<string, unknown>)
      : payload;

  const rawItemsMap =
    dataObj.items && typeof dataObj.items === 'object' && !Array.isArray(dataObj.items)
      ? (dataObj.items as Record<string, Record<string, unknown>>)
      : {};

  const itemsById: Record<string, FreeFireEquippedItem> = {};
  const equippedItems: FreeFireEquippedItem[] = [];
  const badges: FreeFireBadgeItem[] = [];
  const decorations: FreeFireDecorationItem[] = [];

  const skipProbe = options.skipImageLiveProbe ?? Boolean(options.fetchImpl);

  await Promise.all(
    Object.entries(rawItemsMap).map(async ([keyId, rawItem]) => {
      if (!rawItem || typeof rawItem !== 'object') return;
      const itemId = asNonEmptyStr(rawItem.id) || keyId;
      if (!itemId) return;

      const typeStr = asNonEmptyStr(rawItem.type);
      const typeCode = asNonEmptyStr(rawItem.typeCode);
      const kind = classifyAssetKind(typeStr, typeCode);
      const category = normalizeDisplayCategory(typeStr, kind);
      const name = asNonEmptyStr(rawItem.name);
      const rarity = asNonEmptyStr(rawItem.rarity);
      const rarityCode = asNonEmptyStr(rawItem.rarityCode);

      const directImg = asNonEmptyStr(rawItem.imageUrl ?? rawItem.image_url);
      const verifiedImage = await resolveVerifiedItemIconUrl(itemId, kind, {
        preferredUrl:
          directImg && !isKnownBrokenImageUrl(directImg) ? directImg : undefined,
        fetchImpl: options.imageProbeImpl,
        skipLiveProbe: skipProbe,
      });

      const normalizedItem: FreeFireEquippedItem = {
        id: itemId,
        category,
        name: name || `${category} #${itemId}`,
        rarity,
        typeCode,
        rarityCode,
        imageUrl: verifiedImage || '',
        source: 'nexff',
      };
      itemsById[itemId] = normalizedItem;

      if (kind === 'badge') {
        badges.push({
          id: itemId,
          name: normalizedItem.name,
          imageUrl: verifiedImage,
          rarity,
        });
      } else if (kind === 'avatar' || kind === 'banner' || kind === 'pin') {
        decorations.push({
          id: itemId,
          category,
          name: normalizedItem.name,
          imageUrl: verifiedImage,
          rarity,
        });
      } else {
        equippedItems.push(normalizedItem);
      }
    })
  );

  let avatarId: string | undefined;
  let bannerId: string | undefined;
  let avatarUrl: string | undefined;
  let bannerUrl: string | undefined;
  let characterId: string | undefined;
  let characterName: string | undefined;
  let petId: string | undefined;
  let petName: string | undefined;
  let petLevel: number | undefined;
  let primeLevel: number | undefined;
  let primeBannerUrl: string | undefined;

  const rawInner =
    dataObj.raw && typeof dataObj.raw === 'object'
      ? (dataObj.raw as Record<string, unknown>)
      : null;

  if (rawInner) {
    avatarId = asNonEmptyStr(rawInner.equipped_avatar_id);
    bannerId = asNonEmptyStr(rawInner.equipped_banner_id);
    characterId = asNonEmptyStr(rawInner.avatar_id);
    petId = asNonEmptyStr(rawInner.pet_id);
    petName = asNonEmptyStr(rawInner.pet_name);
    petLevel = asNum(rawInner.pet_level);
    primeLevel = asNum(rawInner.prime_level);

    if (characterId && itemsById[characterId]) {
      characterName = itemsById[characterId].name;
    }
  }
  if (!characterName) {
    characterName = asNonEmptyStr(dataObj.characterName);
  }

  // Filter known broken gameskinbo banner URL from NexFF response
  const rawBannerUrl = asNonEmptyStr(dataObj.bannerUrl);
  if (rawBannerUrl && isSafeDisplayImageUrl(rawBannerUrl)) {
    const checked = await verifyLiveImageUrl(rawBannerUrl, {
      fetchImpl: options.imageProbeImpl,
      skipLiveProbe: skipProbe,
    });
    if (checked) bannerUrl = checked;
  }
  const rawPrimeBannerUrl = asNonEmptyStr(
    dataObj.primeBannerUrl ??
      dataObj.prime_banner_url ??
      dataObj.prime_banner ??
      dataObj.primeBanner ??
      rawInner?.prime_banner ??
      rawInner?.prime_banner_url
  );
  if (rawPrimeBannerUrl && isSafeDisplayImageUrl(rawPrimeBannerUrl)) {
    const checkedPrime = await verifyLiveImageUrl(rawPrimeBannerUrl, {
      fetchImpl: options.imageProbeImpl,
      skipLiveProbe: skipProbe,
    });
    if (checkedPrime) primeBannerUrl = checkedPrime;
  }
  const rawPrimeBannerId = asNonEmptyStr(
    rawInner?.prime_banner_id ?? dataObj.primeBannerId ?? dataObj.prime_banner_id
  );
  if (!primeBannerUrl && rawPrimeBannerId) {
    primeBannerUrl = await resolveVerifiedItemIconUrl(rawPrimeBannerId, 'banner', {
      fetchImpl: options.imageProbeImpl,
      skipLiveProbe: skipProbe,
    });
  }

  // Resolve verified avatar/banner URLs from IDs when present
  if (!avatarUrl && avatarId) {
    avatarUrl = await resolveVerifiedItemIconUrl(avatarId, 'avatar', {
      fetchImpl: options.imageProbeImpl,
      skipLiveProbe: skipProbe,
    });
  }
  if (!bannerUrl && bannerId) {
    bannerUrl = await resolveVerifiedItemIconUrl(bannerId, 'banner', {
      fetchImpl: options.imageProbeImpl,
      skipLiveProbe: skipProbe,
    });
  }

  // Optional secondary /api/banner GET call ONLY if still missing avatarUrl/bannerUrl and endpoint configured
  if (options.needsMedia && (!avatarUrl || !bannerUrl) && cfg.bannerEndpoint) {
    const bannerEndpointUrl = `${baseUrl}${cfg.bannerEndpoint}?uid=${encodeURIComponent(
      cleanUid
    )}&region=${encodeURIComponent(cleanRegion)}`;
    const bannerRes = await fetchNexffJsonSafe(
      bannerEndpointUrl,
      Math.min(cfg.timeoutMs, 4000),
      options.fetchImpl
    );
    if (bannerRes.ok) {
      const bData =
        bannerRes.json.data && typeof bannerRes.json.data === 'object'
          ? (bannerRes.json.data as Record<string, unknown>)
          : bannerRes.json;
      // Ignore synthetic placeholder fallback responses returned by NexFF /api/banner
      if (!isMockNexffBannerPayload(bData, cleanUid)) {
        const bAv = asNonEmptyStr(bData.avatarUrl);
        const bBn = asNonEmptyStr(bData.bannerUrl);
        if (!avatarUrl && bAv && isSafeDisplayImageUrl(bAv)) {
          avatarUrl = await verifyLiveImageUrl(bAv, {
            fetchImpl: options.imageProbeImpl,
            skipLiveProbe: skipProbe,
          });
        }
        if (!bannerUrl && bBn && isSafeDisplayImageUrl(bBn)) {
          bannerUrl = await verifyLiveImageUrl(bBn, {
            fetchImpl: options.imageProbeImpl,
            skipLiveProbe: skipProbe,
          });
        }
      }
    }
  }

  const playerObj =
    dataObj.player && typeof dataObj.player === 'object'
      ? (dataObj.player as Record<string, unknown>)
      : null;
  const playerRanks =
    playerObj?.ranks && typeof playerObj.ranks === 'object'
      ? (playerObj.ranks as Record<string, unknown>)
      : null;
  const playerBr =
    playerRanks?.br && typeof playerRanks.br === 'object'
      ? (playerRanks.br as Record<string, unknown>)
      : null;
  const playerCs =
    playerRanks?.cs && typeof playerRanks.cs === 'object'
      ? (playerRanks.cs as Record<string, unknown>)
      : null;
  const playerAppearance =
    playerObj?.appearance && typeof playerObj.appearance === 'object'
      ? (playerObj.appearance as Record<string, unknown>)
      : null;
  const playerGuild =
    playerObj?.guild && typeof playerObj.guild === 'object'
      ? (playerObj.guild as Record<string, unknown>)
      : null;
  const playerPet =
    playerObj?.pet && typeof playerObj.pet === 'object'
      ? (playerObj.pet as Record<string, unknown>)
      : null;
  const playerSocial =
    playerObj?.social && typeof playerObj.social === 'object'
      ? (playerObj.social as Record<string, unknown>)
      : null;
  const playerHonor =
    playerObj?.honor && typeof playerObj.honor === 'object'
      ? (playerObj.honor as Record<string, unknown>)
      : null;
  const playerPasses =
    playerObj?.passes && typeof playerObj.passes === 'object'
      ? (playerObj.passes as Record<string, unknown>)
      : null;

  if (playerAppearance) {
    if (!avatarId) avatarId = asNonEmptyStr(playerAppearance.avatarId);
    if (!bannerId) bannerId = asNonEmptyStr(playerAppearance.bannerId);
    if (!characterId) characterId = asNonEmptyStr(playerAppearance.characterId);
  }
  if (!characterName && characterId && itemsById[characterId]) {
    characterName = itemsById[characterId].name;
  }
  if (playerPet) {
    if (!petId) petId = asNonEmptyStr(playerPet.id);
    if (!petName) petName = asNonEmptyStr(playerPet.name);
    if (petLevel === undefined) petLevel = asNum(playerPet.level);
  }
  const petExp = asNum(playerPet?.exp ?? rawInner?.pet_exp);
  const petSkinId = asNonEmptyStr(playerPet?.skinId ?? playerPet?.skin_id ?? rawInner?.pet_skin_id);
  const equippedSkillsRaw = Array.isArray(playerAppearance?.skills)
    ? (playerAppearance.skills as unknown[]).map((s) => asNonEmptyStr(s)).filter((s): s is string => Boolean(s))
    : [];
  const equippedSkills = equippedSkillsRaw.length > 0 ? Array.from(new Set(equippedSkillsRaw)) : undefined;

  if (!avatarUrl && avatarId) {
    avatarUrl = await resolveVerifiedItemIconUrl(avatarId, 'avatar', {
      fetchImpl: options.imageProbeImpl,
      skipLiveProbe: skipProbe,
    });
  }
  if (!bannerUrl && bannerId) {
    bannerUrl = await resolveVerifiedItemIconUrl(bannerId, 'banner', {
      fetchImpl: options.imageProbeImpl,
      skipLiveProbe: skipProbe,
    });
  }

  const basicInfoRaw = dataObj.basicInfo ?? dataObj.basic_info;
  const basicInfo =
    basicInfoRaw && typeof basicInfoRaw === 'object'
      ? (basicInfoRaw as Record<string, unknown>)
      : null;
  const clanBasicInfoRaw = dataObj.clanBasicInfo ?? dataObj.clan_basic_info;
  const clanBasicInfo =
    clanBasicInfoRaw && typeof clanBasicInfoRaw === 'object'
      ? (clanBasicInfoRaw as Record<string, unknown>)
      : null;
  const socialInfo =
    dataObj.socialInfo && typeof dataObj.socialInfo === 'object'
      ? (dataObj.socialInfo as Record<string, unknown>)
      : null;

  const nickname =
    asNonEmptyStr(playerObj?.nickname) ||
    asNonEmptyStr(playerObj?.name) ||
    asNonEmptyStr(basicInfo?.nickname) ||
    asNonEmptyStr(basicInfo?.name) ||
    asNonEmptyStr(dataObj.nickname) ||
    asNonEmptyStr(dataObj.characterName) ||
    asNonEmptyStr(dataObj.name) ||
    asNonEmptyStr(rawInner?.nickname) ||
    asNonEmptyStr(rawInner?.name);
  const level =
    asNum(playerObj?.level) ??
    asNum(basicInfo?.level) ??
    asNum(dataObj.level) ??
    asNum(rawInner?.level);
  const exp =
    asNum(playerObj?.exp) ??
    asNum(basicInfo?.exp) ??
    asNum(dataObj.exp);
  const likes =
    asNum(playerObj?.likes) ??
    asNum(playerObj?.liked) ??
    asNum(basicInfo?.liked) ??
    asNum(basicInfo?.likes) ??
    asNum(dataObj.likes) ??
    asNum(rawInner?.likes);
  const accountRegion =
    asNonEmptyStr(playerObj?.region) ||
    asNonEmptyStr(basicInfo?.region) ||
    asNonEmptyStr(basicInfo?.server) ||
    asNonEmptyStr(dataObj.region) ||
    asNonEmptyStr(rawInner?.region);
  const brRank =
    asNonEmptyStr(playerBr?.rank) ||
    asNonEmptyStr(basicInfo?.rank) ||
    asNonEmptyStr(dataObj.br_rank) ||
    asNonEmptyStr(dataObj.rank);
  const brMaxRank = asNonEmptyStr(playerBr?.maxRank ?? basicInfo?.maxRank);
  const brPoints = asNum(playerBr?.points ?? basicInfo?.rankingPoints);
  const csRank =
    asNonEmptyStr(playerCs?.rank) ||
    asNonEmptyStr(basicInfo?.csRank) ||
    asNonEmptyStr(dataObj.cs_rank) ||
    asNonEmptyStr(dataObj.csRank);
  const csMaxRank = asNonEmptyStr(playerCs?.maxRank ?? basicInfo?.csMaxRank);
  const csStars = asNum(playerCs?.stars ?? playerCs?.points ?? basicInfo?.csRankingPoints);
  const guildName =
    asNonEmptyStr(playerGuild?.name) ||
    asNonEmptyStr(clanBasicInfo?.clanName) ||
    asNonEmptyStr(dataObj.guild_name) ||
    asNonEmptyStr(dataObj.guildName);
  const guildId =
    asNonEmptyStr(playerGuild?.id) ||
    asNonEmptyStr(clanBasicInfo?.clanId) ||
    asNonEmptyStr(dataObj.guild_id) ||
    asNonEmptyStr(dataObj.guildId);
  const guildLevel = asNum(playerGuild?.level ?? clanBasicInfo?.clanLevel);
  const guildMembers = asNum(playerGuild?.members ?? clanBasicInfo?.memberNum);
  const guildCapacity = asNum(playerGuild?.capacity ?? clanBasicInfo?.capacity);
  const guildCaptainId = asNonEmptyStr(playerGuild?.ownerId ?? playerGuild?.captainId ?? clanBasicInfo?.captainId);
  const signature =
    asNonEmptyStr(playerSocial?.signature) ||
    asNonEmptyStr(socialInfo?.signature) ||
    asNonEmptyStr(dataObj.signature) ||
    asNonEmptyStr(rawInner?.signature);
  const gender = asNonEmptyStr(playerSocial?.gender ?? dataObj.gender);

  const accountType = asNonEmptyStr(playerObj?.accountType ?? dataObj.accountType);
  const veteranLabel = asNonEmptyStr(playerObj?.veteranLabel ?? dataObj.veteranLabel);
  const isDeleted =
    typeof playerObj?.isDeleted === 'boolean'
      ? playerObj.isDeleted
      : typeof dataObj.isDeleted === 'boolean'
      ? dataObj.isDeleted
      : undefined;
  const createdAt = asNonEmptyStr(playerObj?.createdAt ?? dataObj.createdAt ?? basicInfo?.createAt);
  const lastLoginAt = asNonEmptyStr(playerObj?.lastLoginAt ?? dataObj.lastLoginAt ?? basicInfo?.lastLoginAt);
  const releaseVersion = asNonEmptyStr(playerObj?.releaseVersion ?? dataObj.releaseVersion);
  const seasonId = asNum(playerObj?.seasonId ?? dataObj.seasonId ?? basicInfo?.seasonId);
  const creditScore = asNum(playerHonor?.creditScore ?? dataObj.creditScore);
  const diamondsSpent = asNum(playerObj?.diamondsSpent ?? dataObj.diamondsSpent);
  const booyahPassBadges = asNum(playerPasses?.badges ?? playerPasses?.bpBadges ?? dataObj.bp_badges);
  const hasBooyahPass =
    typeof playerPasses?.booyahPass === 'boolean'
      ? playerPasses.booyahPass
      : typeof playerPasses?.elitePass === 'boolean'
      ? playerPasses.elitePass
      : undefined;
  const passes = playerPasses
    ? {
        booyahPass: typeof playerPasses.booyahPass === 'boolean' ? playerPasses.booyahPass : undefined,
        elitePass: typeof playerPasses.elitePass === 'boolean' ? playerPasses.elitePass : undefined,
        badges: booyahPassBadges !== undefined ? Math.trunc(booyahPassBadges) : undefined,
        level: asNum(playerPasses.level),
      }
    : undefined;

  if (primeLevel === undefined) {
    primeLevel = asNum(dataObj.primeLevel ?? playerObj?.primeLevel ?? rawInner?.prime_level);
  }

  // Capture any extra safe scalar fields from playerObj or dataObj
  const knownNexffKeys = new Set([
    'uid', 'nickname', 'name', 'level', 'exp', 'likes', 'liked', 'region', 'accountType',
    'createdAt', 'lastLoginAt', 'releaseVersion', 'seasonId', 'veteranLabel', 'isDeleted',
    'ranks', 'appearance', 'guild', 'pet', 'social', 'honor', 'diamondsSpent', 'passes',
    'items', 'raw', 'basicInfo', 'clanBasicInfo', 'socialInfo', 'bannerUrl', 'avatarUrl',
    'characterName', 'signature', 'primeLevel', 'primeBannerUrl', 'prime_banner', 'prime_banner_url', 'primeBanner',
  ]);
  const extraFields: Record<string, string | number | boolean> = {};
  for (const srcObj of [playerObj, dataObj]) {
    if (!srcObj) continue;
    for (const [k, v] of Object.entries(srcObj)) {
      if (knownNexffKeys.has(k) || k in extraFields) continue;
      if (/(api[_-]?key|secret|token|password|cookie|authorization)/i.test(k)) continue;
      if (v === null || v === undefined || v === '') continue;
      if (typeof v === 'string' && v.trim() && v.length <= 160) {
        extraFields[k] = v.trim();
      } else if (typeof v === 'number' && Number.isFinite(v)) {
        extraFields[k] = v;
      } else if (typeof v === 'boolean') {
        extraFields[k] = v;
      }
      if (Object.keys(extraFields).length >= 25) break;
    }
  }

  const out: NexffSupplementaryData = {
    uid: cleanUid,
    region: accountRegion || cleanRegion,
    nickname,
    level,
    exp,
    likes,
    accountRegion,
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
    signature,
    gender,
    accountType,
    veteranLabel,
    isDeleted,
    createdAt,
    lastLoginAt,
    releaseVersion,
    seasonId: seasonId !== undefined ? Math.trunc(seasonId) : undefined,
    creditScore,
    diamondsSpent,
    hasBooyahPass,
    booyahPassBadges,
    passes,
    avatarId,
    bannerId,
    avatarUrl,
    bannerUrl,
    characterId,
    characterName,
    equippedSkills,
    petId,
    petName,
    petLevel,
    petExp,
    petSkinId,
    primeLevel,
    primeBannerUrl,
    extraFields: Object.keys(extraFields).length > 0 ? extraFields : undefined,
    itemsById,
    equippedItems,
    badges,
    decorations,
    latencyMs: res.latencyMs,
    httpStatus: res.status,
    contentType: res.contentType,
  };

  if (!options.bypassCache && cfg.cacheTtlSeconds > 0) {
    if (nexffCache.size > 400) nexffCache.clear();
    nexffCache.set(cacheKey, {
      data: out,
      expiresAt: Date.now() + cfg.cacheTtlSeconds * 1000,
    });
  }

  return { ok: true, data: out };
}

function isPlaceholderItemName(name?: string): boolean {
  if (!name) return true;
  return /^(avatar|banner|outfit|weapon|pet|badge|pin|item)\s*#\d+$/i.test(name.trim());
}

/**
 * Ensures any media/equipped items returned by the primary provider have valid,
 * verified CDN URLs even when NexFF is disabled or removed.
 */
export async function enrichPrimaryProfileImages(
  profile: FreeFireAccountProfile,
  options: {
    imageProbeImpl?: ImageProbeFn;
    skipImageLiveProbe?: boolean;
  } = {}
): Promise<FreeFireAccountProfile> {
  const skipProbe = options.skipImageLiveProbe ?? false;
  const probeOpts = {
    fetchImpl: options.imageProbeImpl,
    skipLiveProbe: skipProbe,
  };

  let avatarUrl = profile.avatarUrl;
  if (avatarUrl && !isSafeDisplayImageUrl(avatarUrl)) {
    avatarUrl = undefined;
  } else if (avatarUrl && avatarUrl.startsWith('https://')) {
    avatarUrl = await verifyLiveImageUrl(avatarUrl, probeOpts);
  }

  let bannerUrl = profile.bannerUrl;
  if (bannerUrl && !isSafeDisplayImageUrl(bannerUrl)) {
    bannerUrl = undefined;
  } else if (bannerUrl && bannerUrl.startsWith('https://')) {
    bannerUrl = await verifyLiveImageUrl(bannerUrl, probeOpts);
  }

  let characterImageUrl = profile.characterImageUrl;
  if (characterImageUrl && !isSafeDisplayImageUrl(characterImageUrl)) {
    characterImageUrl = undefined;
  } else if (characterImageUrl && characterImageUrl.startsWith('https://')) {
    characterImageUrl = await verifyLiveImageUrl(characterImageUrl, probeOpts);
  }

  let petImageUrl = profile.petImageUrl;
  if (petImageUrl && !isSafeDisplayImageUrl(petImageUrl)) {
    petImageUrl = undefined;
  } else if (petImageUrl && petImageUrl.startsWith('https://')) {
    petImageUrl = await verifyLiveImageUrl(petImageUrl, probeOpts);
  }

  let petSkinImageUrl = profile.petSkinImageUrl;
  if (petSkinImageUrl && !isSafeDisplayImageUrl(petSkinImageUrl)) {
    petSkinImageUrl = undefined;
  } else if (petSkinImageUrl && petSkinImageUrl.startsWith('https://')) {
    petSkinImageUrl = await verifyLiveImageUrl(petSkinImageUrl, probeOpts);
  }

  // Deduplicate exact item IDs across checks so identical CDN URLs are resolved once
  const resolvedByKey = new Map<string, Promise<string | undefined>>();
  const resolveItemOnce = (
    id: string,
    kind: ReturnType<typeof classifyAssetKind>,
    preferredUrl?: string
  ): Promise<string | undefined> => {
    const cacheKey = `${kind}:${id}:${preferredUrl || ''}`;
    const existing = resolvedByKey.get(cacheKey);
    if (existing) return existing;
    const p = resolveVerifiedItemIconUrl(id, kind, {
      preferredUrl: preferredUrl && isSafeDisplayImageUrl(preferredUrl) ? preferredUrl : undefined,
      ...probeOpts,
    });
    resolvedByKey.set(cacheKey, p);
    return p;
  };

  const nextEquipped = Array.isArray(profile.equippedItems)
    ? await Promise.all(
        profile.equippedItems.map(async (item) => {
          const kind = classifyAssetKind(item.category, item.typeCode);
          if (!avatarUrl && kind === 'avatar' && item.id) {
            avatarUrl = await resolveItemOnce(item.id, 'avatar', item.imageUrl || undefined);
          }
          if (!bannerUrl && kind === 'banner' && item.id) {
            bannerUrl = await resolveItemOnce(item.id, 'banner', item.imageUrl || undefined);
          }
          const validImg =
            item.imageUrl && isSafeDisplayImageUrl(item.imageUrl)
              ? item.imageUrl.startsWith('/')
                ? item.imageUrl
                : await verifyLiveImageUrl(item.imageUrl, probeOpts)
              : await resolveItemOnce(item.id, kind);
          return {
            ...item,
            imageUrl: validImg || '',
          };
        })
      )
    : undefined;

  const nextDecorations = Array.isArray(profile.decorations)
    ? await Promise.all(
        profile.decorations.map(async (deco) => {
          const kind = classifyAssetKind(deco.category);
          if (!avatarUrl && kind === 'avatar' && deco.id) {
            avatarUrl = await resolveItemOnce(deco.id, 'avatar', deco.imageUrl || undefined);
          }
          if (!bannerUrl && kind === 'banner' && deco.id) {
            bannerUrl = await resolveItemOnce(deco.id, 'banner', deco.imageUrl || undefined);
          }
          const validImg =
            deco.imageUrl && isSafeDisplayImageUrl(deco.imageUrl)
              ? deco.imageUrl.startsWith('/')
                ? deco.imageUrl
                : await verifyLiveImageUrl(deco.imageUrl, probeOpts)
              : deco.id
              ? await resolveItemOnce(deco.id, kind)
              : undefined;
          return {
            ...deco,
            imageUrl: validImg || undefined,
          };
        })
      )
    : undefined;

  // Fallback check if bannerId/avatarId came on profile directly (from extra/raw metadata)
  const profileRec = profile as unknown as Record<string, unknown>;
  if (!bannerUrl) {
    const rawBannerId =
      (typeof profileRec.bannerId === 'string' || typeof profileRec.bannerId === 'number'
        ? String(profileRec.bannerId).trim()
        : '') ||
      (typeof profileRec.equipped_banner_id === 'string' || typeof profileRec.equipped_banner_id === 'number'
        ? String(profileRec.equipped_banner_id).trim()
        : '');
    if (/^\d{4,12}$/.test(rawBannerId)) {
      bannerUrl = await resolveItemOnce(rawBannerId, 'banner');
    }
  }
  if (!avatarUrl) {
    const rawAvatarId =
      (typeof profileRec.avatarId === 'string' || typeof profileRec.avatarId === 'number'
        ? String(profileRec.avatarId).trim()
        : '') ||
      (typeof profileRec.equipped_avatar_id === 'string' || typeof profileRec.equipped_avatar_id === 'number'
        ? String(profileRec.equipped_avatar_id).trim()
        : '');
    if (/^\d{4,12}$/.test(rawAvatarId)) {
      avatarUrl = await resolveItemOnce(rawAvatarId, 'avatar');
    }
  }

  if (!characterImageUrl && profile.characterId) {
    characterImageUrl = await resolveItemOnce(profile.characterId, 'character');
  }
  if (!petImageUrl && profile.petId) {
    petImageUrl = await resolveItemOnce(profile.petId, 'pet');
  }
  if (!petSkinImageUrl && profile.petSkinId) {
    petSkinImageUrl = await resolveItemOnce(profile.petSkinId, 'pet');
  }

  const nextEmotes = Array.isArray(profile.emotes)
    ? await Promise.all(
        profile.emotes.map(async (item) => {
          const validImg =
            item.imageUrl && isSafeDisplayImageUrl(item.imageUrl)
              ? item.imageUrl.startsWith('/')
                ? item.imageUrl
                : await verifyLiveImageUrl(item.imageUrl, probeOpts)
              : item.id
              ? await resolveItemOnce(item.id, 'emote')
              : undefined;
          return { ...item, imageUrl: validImg || '' };
        })
      )
    : undefined;

  const nextBadges = Array.isArray(profile.badges)
    ? await Promise.all(
        profile.badges.map(async (badge) => {
          const validImg =
            badge.imageUrl && isSafeDisplayImageUrl(badge.imageUrl)
              ? badge.imageUrl.startsWith('/')
                ? badge.imageUrl
                : await verifyLiveImageUrl(badge.imageUrl, probeOpts)
              : badge.id
              ? await resolveItemOnce(badge.id, 'badge')
              : undefined;
          return { ...badge, imageUrl: validImg || undefined };
        })
      )
    : undefined;

  return {
    ...profile,
    avatarUrl,
    bannerUrl,
    characterImageUrl,
    petImageUrl,
    petSkinImageUrl,
    equippedItems: nextEquipped,
    decorations: nextDecorations,
    emotes: nextEmotes,
    badges: nextBadges,
  };
}

/**
 * Merges NexFF supplementary data into the primary profile.
 * Rules:
 * - Primary / AuraFFX is ALWAYS authoritative.
 * - NEVER overwrite valid primary values (nickname, uid, level, likes, rank, guild, dates, existing valid media).
 * - Only fill missing fields and enrich placeholder item names/rarities/types/icons.
 * - Deduplicate items cleanly by id and preserve source tracking in fieldSources.
 */
export function mergeNexffIntoProfile(
  primary: FreeFireAccountProfile,
  nexff: NexffSupplementaryData,
  primaryLabel: FreeFireDataSourceTag = 'auraffx'
): FreeFireAccountProfile {
  const fieldSources: Record<string, FreeFireDataSourceTag> = {
    ...(primary.fieldSources || {}),
  };

  if (!fieldSources.nickname) fieldSources.nickname = primaryLabel;
  if (primary.level != null && !fieldSources.level) fieldSources.level = primaryLabel;
  if (primary.likes != null && !fieldSources.likes) fieldSources.likes = primaryLabel;
  if (primary.brRank && !fieldSources.brRank) fieldSources.brRank = primaryLabel;
  if (primary.csRank && !fieldSources.csRank) fieldSources.csRank = primaryLabel;
  if (primary.guildName && !fieldSources.guildName) fieldSources.guildName = primaryLabel;

  let avatarUrl = primary.avatarUrl;
  if (!avatarUrl && nexff.avatarUrl && isSafeDisplayImageUrl(nexff.avatarUrl)) {
    avatarUrl = nexff.avatarUrl;
    fieldSources.avatarUrl = 'nexff';
  } else if (avatarUrl && !fieldSources.avatarUrl) {
    fieldSources.avatarUrl = primaryLabel;
  }

  let bannerUrl = primary.bannerUrl;
  if (!bannerUrl && nexff.bannerUrl && isSafeDisplayImageUrl(nexff.bannerUrl)) {
    bannerUrl = nexff.bannerUrl;
    fieldSources.bannerUrl = 'nexff';
  } else if (bannerUrl && !fieldSources.bannerUrl) {
    fieldSources.bannerUrl = primaryLabel;
  }

  let characterId = primary.characterId;
  if (!characterId && nexff.characterId) {
    characterId = nexff.characterId;
    fieldSources.characterId = 'nexff';
  }

  let characterName = primary.characterName;
  if (!characterName && nexff.characterName) {
    characterName = nexff.characterName;
    fieldSources.characterName = 'nexff';
  } else if (!characterName && characterId && nexff.itemsById[characterId]?.name) {
    characterName = nexff.itemsById[characterId].name;
    fieldSources.characterName = 'nexff';
  }

  let petName = primary.petName;
  if (!petName && nexff.petName) {
    petName = nexff.petName;
    fieldSources.petName = 'nexff';
  } else if (!petName && primary.petId && nexff.itemsById[primary.petId]?.name) {
    petName = nexff.itemsById[primary.petId].name;
    fieldSources.petName = 'nexff';
  }

  const petId = primary.petId || nexff.petId;
  const petLevel = primary.petLevel ?? nexff.petLevel;
  const primeLevel = primary.primeLevel ?? nexff.primeLevel;
  if (primary.primeLevel == null && nexff.primeLevel != null) {
    fieldSources.primeLevel = 'nexff';
  }
  const primeBannerUrl = primary.primeBannerUrl || nexff.primeBannerUrl;
  if (!primary.primeBannerUrl && nexff.primeBannerUrl) {
    fieldSources.primeBannerUrl = 'nexff';
  }

  // Merge & deduplicate equippedItems by id
  const itemMap = new Map<string, FreeFireEquippedItem>();
  let enrichedFromNexff = false;

  for (const item of primary.equippedItems || []) {
    const id = String(item.id || '').trim();
    if (!id) continue;
    const nexffMatch = nexff.itemsById[id];
    if (nexffMatch) {
      enrichedFromNexff = true;
      itemMap.set(id, {
        ...item,
        name:
          !isPlaceholderItemName(item.name) && item.name
            ? item.name
            : nexffMatch.name || item.name,
        category:
          nexffMatch.category && !isPlaceholderItemName(nexffMatch.category)
            ? nexffMatch.category
            : item.category,
        rarity: item.rarity || nexffMatch.rarity,
        typeCode: item.typeCode || nexffMatch.typeCode,
        rarityCode: item.rarityCode || nexffMatch.rarityCode,
        imageUrl: item.imageUrl || nexffMatch.imageUrl || '',
        source: item.source || primaryLabel,
      });
    } else {
      itemMap.set(id, { ...item, source: item.source || primaryLabel });
    }
  }

  for (const nItem of nexff.equippedItems) {
    if (!nItem.id || itemMap.has(nItem.id)) continue;
    enrichedFromNexff = true;
    itemMap.set(nItem.id, { ...nItem, source: 'nexff' });
  }

  // Deduplicate & enrich badges
  const badgeMap = new Map<string, FreeFireBadgeItem>();
  for (const b of primary.badges || []) {
    if (!b.id) continue;
    const nMatch = nexff.itemsById[b.id];
    badgeMap.set(b.id, {
      ...b,
      name: !isPlaceholderItemName(b.name) ? b.name : nMatch?.name || b.name,
      rarity: b.rarity || nMatch?.rarity,
      imageUrl: b.imageUrl || nMatch?.imageUrl,
    });
  }
  for (const nb of nexff.badges) {
    if (!nb.id || badgeMap.has(nb.id)) continue;
    enrichedFromNexff = true;
    badgeMap.set(nb.id, nb);
  }

  // Deduplicate & enrich decorations (avatar, banner, pin, animation, face paint)
  const decoMap = new Map<string, FreeFireDecorationItem>();
  for (const d of primary.decorations || []) {
    if (!d.id) continue;
    const nMatch = nexff.itemsById[d.id];
    decoMap.set(d.id, {
      ...d,
      name: !isPlaceholderItemName(d.name) ? d.name : nMatch?.name || d.name,
      rarity: d.rarity || nMatch?.rarity,
      imageUrl: d.imageUrl || nMatch?.imageUrl,
    });
  }
  for (const nd of nexff.decorations) {
    if (!nd.id || decoMap.has(nd.id)) continue;
    enrichedFromNexff = true;
    decoMap.set(nd.id, nd);
  }

  if (enrichedFromNexff) {
    fieldSources.equippedItems =
      (primary.equippedItems?.length ?? 0) > 0 ? primaryLabel : 'nexff';
    if (nexff.equippedItems.length > 0) fieldSources.supplementaryItems = 'nexff';
  }

  const exp = primary.exp ?? nexff.exp;
  const brMaxRank = primary.brMaxRank || nexff.brMaxRank;
  const brPoints = primary.brPoints ?? nexff.brPoints;
  const csMaxRank = primary.csMaxRank || nexff.csMaxRank;
  const csStars = primary.csStars ?? nexff.csStars;
  const guildLevel = primary.guildLevel ?? nexff.guildLevel;
  const guildMembers = primary.guildMembers ?? nexff.guildMembers;
  const guildCapacity = primary.guildCapacity ?? nexff.guildCapacity;
  const guildCaptainId = primary.guildCaptainId || nexff.guildCaptainId;
  const creditScore = primary.creditScore ?? nexff.creditScore;
  const releaseVersion = primary.releaseVersion || nexff.releaseVersion;
  const seasonId = primary.seasonId ?? nexff.seasonId;
  const gender = primary.gender || nexff.gender;
  const accountType = primary.accountType || nexff.accountType;
  const veteranLabel = primary.veteranLabel || nexff.veteranLabel;
  const isDeleted = primary.isDeleted ?? nexff.isDeleted;
  const diamondsSpent = primary.diamondsSpent ?? nexff.diamondsSpent;
  const hasBooyahPass = primary.hasBooyahPass ?? nexff.hasBooyahPass;
  const booyahPassBadges = primary.booyahPassBadges ?? nexff.booyahPassBadges;
  const passes = primary.passes || nexff.passes;
  const accountCreatedAt = primary.accountCreatedAt || nexff.createdAt;
  const lastLogin = primary.lastLogin || nexff.lastLoginAt;
  const equippedSkills =
    primary.equippedSkills && primary.equippedSkills.length > 0
      ? primary.equippedSkills
      : nexff.equippedSkills;
  const petExp = primary.petExp ?? nexff.petExp;
  const petSkinId = primary.petSkinId || nexff.petSkinId;
  const mergedExtraFields =
    primary.extraFields || nexff.extraFields
      ? { ...(nexff.extraFields || {}), ...(primary.extraFields || {}) }
      : undefined;

  if (!primary.accountCreatedAt && nexff.createdAt) fieldSources.accountCreatedAt = 'nexff';
  if (!primary.lastLogin && nexff.lastLoginAt) fieldSources.lastLogin = 'nexff';
  if (primary.diamondsSpent == null && nexff.diamondsSpent != null) fieldSources.diamondsSpent = 'nexff';
  if (!primary.accountType && nexff.accountType) fieldSources.accountType = 'nexff';

  const mergedItems = Array.from(itemMap.values());
  const mergedBadges = Array.from(badgeMap.values());
  const mergedDecorations = Array.from(decoMap.values());

  const sourcesUsed = new Set<'mobileverso' | 'nexff'>(
    primary.supplementarySourcesUsed || []
  );
  if (enrichedFromNexff) sourcesUsed.add('nexff');

  return {
    ...primary,
    exp,
    brMaxRank,
    brPoints,
    csMaxRank,
    csStars,
    guildLevel,
    guildMembers,
    guildCapacity,
    guildCaptainId,
    creditScore,
    releaseVersion,
    seasonId,
    gender,
    accountType,
    veteranLabel,
    isDeleted,
    diamondsSpent,
    hasBooyahPass,
    booyahPassBadges,
    passes,
    accountCreatedAt,
    lastLogin,
    equippedSkills,
    avatarUrl,
    bannerUrl,
    characterId,
    characterName,
    petId,
    petName,
    petLevel,
    petExp,
    petSkinId,
    primeLevel,
    primeBannerUrl,
    extraFields: mergedExtraFields,
    equippedItems: mergedItems.length > 0 ? mergedItems : primary.equippedItems,
    badges: mergedBadges.length > 0 ? mergedBadges : primary.badges,
    decorations: mergedDecorations.length > 0 ? mergedDecorations : primary.decorations,
    supplementaryEnriched: true,
    supplementarySourcesUsed: sourcesUsed.size > 0 ? Array.from(sourcesUsed) : undefined,
    fieldSources,
  };
}
