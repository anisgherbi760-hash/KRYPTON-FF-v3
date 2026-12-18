import type {
  ApiRegionCode,
  FreeFireAccountAge,
  FreeFireAccountProfile,
  FreeFireBadgeItem,
  FreeFireBrModeStats,
  FreeFireCsStats,
  FreeFireDataSourceTag,
  FreeFireDecorationItem,
  FreeFireEquippedItem,
  MobileVersoSupplementaryConfig,
  ProviderDiagnosticsResult,
} from '../../src/types/krypton.ts';
import {
  assertSafeExternalHttpsUrl,
  validateExternalHttpsUrlSyntax,
} from '../security.ts';
import {
  isSafeDisplayImageUrl,
  verifyLiveImageUrl,
  type ImageProbeFn,
} from './image-validator.ts';
import type { FetchLike } from './nftoken-provider.ts';

export const MOBILEVERSO_SUPPLEMENTARY_ID = 'mobileverso-supplementary' as const;
export const MOBILEVERSO_DEFAULT_NAME = 'MobileVerso Supplementary Provider';
export const MOBILEVERSO_DEFAULT_BASE_URL = 'https://mobileverso.com.br';
export const MOBILEVERSO_DEFAULT_PLAYER_PATH = '/en/freefire/player/{uid}';

export interface MobileVersoExactTimestamp {
  iso: string;
  date: string;
  time: string;
  timezone: string;
}

export interface MobileVersoNormalizedImages {
  avatarUrl?: string;
  bannerUrl?: string;
  characterImageUrl?: string;
  petImageUrl?: string;
  petSkinImageUrl?: string;
  rankImages?: {
    br?: string;
    cs?: string;
  };
  equippedItems: FreeFireEquippedItem[];
  emotes: FreeFireEquippedItem[];
  arrivalAnimations: FreeFireEquippedItem[];
  badges: FreeFireBadgeItem[];
  decorations: FreeFireDecorationItem[];
}

export interface MobileVersoNormalizedStatistics {
  brStatistics: FreeFireBrModeStats[];
  csStatistics?: FreeFireCsStats;
}

export interface MobileVersoNormalizedProfile {
  uid: string;
  nickname?: string;
  region?: string;
  level?: number;
  exp?: number;
  likes?: number;
  signature?: string;
  guildName?: string;
  guildId?: string;
  guildLevel?: number;
  guildMembers?: number;
  guildCapacity?: number;
  guildCaptainId?: string;
  guildCaptainName?: string;
  guildCaptainLevel?: number;
  titleId?: string;
  titleName?: string;
  brRank?: string;
  brMaxRank?: string;
  brPoints?: number;
  csRank?: string;
  csMaxRank?: string;
  csStars?: number;
  seasonId?: number;
  characterId?: string;
  characterName?: string;
  petId?: string;
  petName?: string;
  petLevel?: number;
  petSkinId?: string;
  accountCreated?: MobileVersoExactTimestamp;
  lastLogin?: MobileVersoExactTimestamp;
  accountAge?: FreeFireAccountAge;
  images: MobileVersoNormalizedImages;
  statistics: MobileVersoNormalizedStatistics;
  sourceUrl: string;
  httpStatus: number;
  contentType: string;
  latencyMs: number;
}

export type MobileVersoErrorCode =
  | 'INVALID_UID'
  | 'DISABLED'
  | 'BLOCKED_403'
  | 'NOT_FOUND_404'
  | 'RATE_LIMITED_429'
  | 'TIMEOUT_504'
  | 'UPSTREAM_5XX'
  | 'HTML_UNEXPECTED'
  | 'NETWORK_ERROR'
  | 'UNPARSEABLE_PROFILE';

export type MobileVersoFetchResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      code: MobileVersoErrorCode;
      status: number;
      contentType: string;
      latencyMs: number;
      error: string;
      detail: string;
      accessPolicyStatus?: MobileVersoSupplementaryConfig['accessPolicyStatus'];
    };

interface CachedMobileVersoEntry {
  data: MobileVersoNormalizedProfile;
  expiresAt: number;
}

const mobileVersoCache = new Map<string, CachedMobileVersoEntry>();
let mobileVersoCfCooldownUntilMs = 0;
const MOBILEVERSO_CF_COOLDOWN_MS = 180_000;

export function clearMobileVersoCache(): void {
  mobileVersoCache.clear();
  mobileVersoCfCooldownUntilMs = 0;
}

export function resolveMobileVersoEnvBaseUrl(): string {
  const envUrl = process.env.MOBILEVERSO_BASE_URL?.trim();
  if (envUrl && /^https:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }
  return MOBILEVERSO_DEFAULT_BASE_URL;
}

function clampInt(val: unknown, fallback: number, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.min(max, Math.max(min, Math.round(val)));
}

function normalizePlayerPathTemplate(val: unknown): string {
  if (typeof val !== 'string' || !val.trim()) return MOBILEVERSO_DEFAULT_PLAYER_PATH;
  const t = val.trim();
  if (/[\r\n\0]/.test(t) || t.includes('..') || /^[a-zA-Z]+:/.test(t)) {
    return MOBILEVERSO_DEFAULT_PLAYER_PATH;
  }
  const withSlash = t.startsWith('/') ? t : `/${t}`;
  return withSlash.includes('{uid}') ? withSlash : `${withSlash.replace(/\/+$/, '')}/{uid}`;
}

export function getDefaultMobileVersoConfig(
  overrides?: Partial<MobileVersoSupplementaryConfig>
): MobileVersoSupplementaryConfig {
  const now = new Date().toISOString();
  return {
    id: MOBILEVERSO_SUPPLEMENTARY_ID,
    installed: overrides?.installed ?? true,
    enabled: overrides?.enabled ?? true,
    name: overrides?.name?.trim() || MOBILEVERSO_DEFAULT_NAME,
    baseUrl: overrides?.baseUrl?.trim().replace(/\/+$/, '') || resolveMobileVersoEnvBaseUrl(),
    playerPathTemplate: normalizePlayerPathTemplate(overrides?.playerPathTemplate),
    timeoutMs: clampInt(overrides?.timeoutMs, 6000, 1500, 20000),
    cacheTtlSeconds: clampInt(overrides?.cacheTtlSeconds, 600, 0, 7200),
    lastStatus:
      overrides?.lastStatus === 'ok' ||
      overrides?.lastStatus === 'degraded' ||
      overrides?.lastStatus === 'error'
        ? overrides.lastStatus
        : 'untested',
    accessPolicyStatus: overrides?.accessPolicyStatus ?? 'unknown',
    lastError: overrides?.lastError ?? null,
    lastTestedAt: overrides?.lastTestedAt ?? null,
    lastSuccessAt: overrides?.lastSuccessAt ?? null,
    lastSyncAt: overrides?.lastSyncAt ?? null,
    lastHttpStatus: overrides?.lastHttpStatus ?? null,
    lastContentType: overrides?.lastContentType ?? null,
    lastDiagnosticDetail: overrides?.lastDiagnosticDetail ?? null,
    lastLookupOk:
      typeof overrides?.lastLookupOk === 'boolean' ? overrides.lastLookupOk : null,
    lastImageOk:
      typeof overrides?.lastImageOk === 'boolean' ? overrides.lastImageOk : null,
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

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)));
}

function asCleanStr(val: unknown): string | undefined {
  if (typeof val === 'string') {
    const t = val.trim();
    if (!t || /^(none|null|undefined|n\/a|-)$/i.test(t)) return undefined;
    return t;
  }
  if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  return undefined;
}

function asFiniteNum(val: unknown): number | undefined {
  if (val === null || val === undefined) return undefined;
  const raw = String(val).replace(/,/g, '').trim();
  if (!raw) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

export function parseExactTimestamp(val: unknown): MobileVersoExactTimestamp | undefined {
  if (val === null || val === undefined) return undefined;
  let d: Date | null = null;
  let tzLabel = 'UTC';

  if (typeof val === 'number' && Number.isFinite(val) && val > 1_000_000_000) {
    const ms = val > 10_000_000_000 ? val : val * 1000;
    d = new Date(ms);
  } else if (typeof val === 'string') {
    const s = val.trim();
    if (!s) return undefined;
    if (/^\d{9,13}$/.test(s)) {
      const n = Number(s);
      d = new Date(s.length >= 12 ? n : n * 1000);
    } else {
      // Preserve explicit timezone offset if present (e.g. -03:00, +01:00, Z)
      const offsetMatch = s.match(/([+-]\d{2}:\d{2}|Z)$/i);
      if (offsetMatch) {
        tzLabel = offsetMatch[1].toUpperCase() === 'Z' ? 'UTC' : `UTC${offsetMatch[1]}`;
      }
      // Check date-only string — do NOT invent HH:mm:ss if source gave only YYYY-MM-DD
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
        return {
          iso: `${s}T00:00:00.000Z`,
          date: s,
          time: '',
          timezone: 'Source date only (time unavailable)',
        };
      }
      d = new Date(s);
    }
  }

  if (!d || Number.isNaN(d.getTime())) return undefined;
  const iso = d.toISOString();
  const [date, timeFull] = iso.split('T');
  const time = timeFull.slice(0, 8);
  return { iso, date, time, timezone: tzLabel };
}

export function computeExactAccountAge(
  createdIso?: string,
  referenceNow: Date = new Date()
): FreeFireAccountAge | undefined {
  if (!createdIso) return undefined;
  const start = new Date(createdIso);
  if (Number.isNaN(start.getTime())) return undefined;
  const diffMs = referenceNow.getTime() - start.getTime();
  if (diffMs < 0) return undefined;

  const totalDays = Math.floor(diffMs / 86_400_000);
  let years = referenceNow.getUTCFullYear() - start.getUTCFullYear();
  let months = referenceNow.getUTCMonth() - start.getUTCMonth();
  let days = referenceNow.getUTCDate() - start.getUTCDate();

  if (days < 0) {
    months -= 1;
    const prevMonthEnd = new Date(
      Date.UTC(referenceNow.getUTCFullYear(), referenceNow.getUTCMonth(), 0)
    );
    days += prevMonthEnd.getUTCDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  return {
    years: Math.max(0, years),
    months: Math.max(0, months),
    days: Math.max(0, days),
    totalDays,
    computedFromUtc: start.toISOString(),
  };
}

function isCloudflareBlockHtml(status: number, html: string): boolean {
  if (status !== 403 && status !== 503 && status !== 429) return false;
  return (
    /Attention Required!\s*\|\s*Cloudflare/i.test(html) ||
    /cf-error-details|cf-challenge|__cf_chl_|Just a moment\.\.\./i.test(html)
  );
}

function sanitizeHttpsImg(url: unknown): string | undefined {
  const s = asCleanStr(url);
  if (!s || !isSafeDisplayImageUrl(s)) return undefined;
  return s;
}

function parseModeStats(raw: unknown, mode: 'solo' | 'duo' | 'squad'): FreeFireBrModeStats | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const matches = asFiniteNum(o.matches ?? o.games ?? o.played);
  const wins = asFiniteNum(o.wins ?? o.win ?? o.booyahs);
  const kills = asFiniteNum(o.kills ?? o.kill);
  const deaths = asFiniteNum(o.deaths ?? o.death);
  const headshots = asFiniteNum(o.headshots ?? o.hs);
  const headshotKills = asFiniteNum(o.headshotKills ?? o.headshot_kills);
  const damage = asFiniteNum(o.damage ?? o.dmg);
  const mvps = asFiniteNum(o.mvps ?? o.mvp);
  const assists = asFiniteNum(o.assists ?? o.assist);
  const top10 = asFiniteNum(o.top10 ?? o.top_10);
  const rank = asCleanStr(o.rank);
  const season = asCleanStr(o.season) ?? asFiniteNum(o.season);
  const marks = asFiniteNum(o.marks);
  const survivalTime = asCleanStr(o.survivalTime ?? o.survival_time) ?? asFiniteNum(o.survivalTime ?? o.survival_time);
  const distanceTravelled = asCleanStr(o.distanceTravelled ?? o.distance_travelled) ?? asFiniteNum(o.distanceTravelled ?? o.distance_travelled);
  const kd = asFiniteNum(o.kd ?? o.kdr);
  const winRate = asFiniteNum(o.winRate ?? o.win_rate);

  if (
    matches === undefined &&
    wins === undefined &&
    kills === undefined &&
    deaths === undefined &&
    headshots === undefined &&
    headshotKills === undefined &&
    damage === undefined &&
    mvps === undefined &&
    assists === undefined &&
    rank === undefined
  ) {
    return null;
  }

  return {
    mode,
    matches,
    wins,
    kills,
    deaths,
    headshots,
    headshotKills,
    damage,
    mvps,
    assists,
    top10,
    rank,
    season,
    marks,
    survivalTime,
    distanceTravelled,
    kd,
    winRate,
  };
}

function parseCsStats(raw: unknown): FreeFireCsStats | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>;
  const matches = asFiniteNum(o.matches ?? o.games ?? o.played);
  const wins = asFiniteNum(o.wins ?? o.win);
  const kills = asFiniteNum(o.kills ?? o.kill);
  const deaths = asFiniteNum(o.deaths ?? o.death);
  const headshots = asFiniteNum(o.headshots ?? o.hs);
  const headshotKills = asFiniteNum(o.headshotKills ?? o.headshot_kills);
  const damage = asFiniteNum(o.damage ?? o.dmg);
  const mvps = asFiniteNum(o.mvps ?? o.mvp);
  const assists = asFiniteNum(o.assists ?? o.assist);
  const rank = asCleanStr(o.rank);
  const maxRank = asCleanStr(o.maxRank ?? o.max_rank);
  const stars = asFiniteNum(o.stars ?? o.points);
  const season = asCleanStr(o.season) ?? asFiniteNum(o.season);
  const marks = asFiniteNum(o.marks);
  const survivalTime = asCleanStr(o.survivalTime ?? o.survival_time) ?? asFiniteNum(o.survivalTime ?? o.survival_time);
  const distanceTravelled = asCleanStr(o.distanceTravelled ?? o.distance_travelled) ?? asFiniteNum(o.distanceTravelled ?? o.distance_travelled);
  const kd = asFiniteNum(o.kd ?? o.kdr);
  const winRate = asFiniteNum(o.winRate ?? o.win_rate);

  if (
    matches === undefined &&
    wins === undefined &&
    kills === undefined &&
    deaths === undefined &&
    headshots === undefined &&
    damage === undefined &&
    mvps === undefined &&
    assists === undefined &&
    rank === undefined &&
    stars === undefined
  ) {
    return undefined;
  }

  return {
    matches,
    wins,
    kills,
    deaths,
    headshots,
    headshotKills,
    damage,
    mvps,
    assists,
    rank,
    maxRank,
    stars,
    season,
    marks,
    survivalTime,
    distanceTravelled,
    kd,
    winRate,
  };
}

function parseItemArray(
  raw: unknown,
  defaultCategory: string
): FreeFireEquippedItem[] {
  if (!Array.isArray(raw)) return [];
  const out: FreeFireEquippedItem[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const o = entry as Record<string, unknown>;
    const id = asCleanStr(o.id ?? o.itemId ?? o.item_id) || '';
    const name = asCleanStr(o.name ?? o.title);
    const imageUrl = sanitizeHttpsImg(o.imageUrl ?? o.image_url ?? o.image ?? o.icon) || '';
    const category = asCleanStr(o.category ?? o.type) || defaultCategory;
    const rarity = asCleanStr(o.rarity);
    if (!id && !imageUrl && !name) continue;
    const key = id || `${category}:${name || imageUrl}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: id || key,
      category,
      name,
      rarity,
      imageUrl,
      source: 'mobileverso',
    });
  }
  return out;
}

/**
 * Safely parses structured JSON data embedded in an allowed MobileVerso HTML page
 * (__NEXT_DATA__, application/ld+json, or meta tags) without eval or unsafe HTML handling.
 */
function extractStructuredPayloadFromHtml(html: string): Record<string, unknown> | null {
  const nextMatch = html.match(
    /<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i
  );
  if (nextMatch?.[1]) {
    try {
      const parsed = JSON.parse(nextMatch[1].trim()) as Record<string, unknown>;
      const pageProps =
        (parsed.props as Record<string, unknown> | undefined)?.pageProps as
          | Record<string, unknown>
          | undefined;
      if (pageProps && typeof pageProps === 'object') {
        const candidate =
          (pageProps.player as Record<string, unknown> | undefined) ||
          (pageProps.profile as Record<string, unknown> | undefined) ||
          (pageProps.data as Record<string, unknown> | undefined) ||
          pageProps;
        if (candidate && typeof candidate === 'object') return candidate;
      }
    } catch {
      // fall through
    }
  }

  const ldRegex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = ldRegex.exec(html)) !== null) {
    try {
      const obj = JSON.parse(m[1].trim()) as Record<string, unknown>;
      if (obj && typeof obj === 'object' && (obj.name || obj.alternateName || obj.identifier)) {
        return obj;
      }
    } catch {
      // skip malformed JSON-LD block
    }
  }

  // Fallback: read strict semantic og:/meta tags only (no fragile guesswork)
  const ogTitle = html.match(/<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i)?.[1];
  const ogImg = html.match(/<meta[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i)?.[1];
  const ogDesc = html.match(/<meta[^>]*property=["']og:description["'][^>]*content=["']([^"']+)["']/i)?.[1];
  if (ogTitle && !/attention required|cloudflare|just a moment|404|not found/i.test(ogTitle)) {
    const cleanTitle = decodeHtmlEntities(ogTitle).trim();
    const nickPart = cleanTitle.split(/[\|\-–]/)[0]?.trim();
    if (nickPart && nickPart.length >= 2 && nickPart.length <= 40) {
      return {
        nickname: nickPart,
        avatarUrl: ogImg ? decodeHtmlEntities(ogImg).trim() : undefined,
        bio: ogDesc ? decodeHtmlEntities(ogDesc).trim() : undefined,
      };
    }
  }
  return null;
}

export class MobileVersoProvider {
  private readonly cfg: MobileVersoSupplementaryConfig;
  private readonly fetchImpl?: FetchLike;
  private readonly imageProbeImpl?: ImageProbeFn;

  constructor(
    config?: Partial<MobileVersoSupplementaryConfig>,
    options: { fetchImpl?: FetchLike; imageProbeImpl?: ImageProbeFn } = {}
  ) {
    this.cfg = getDefaultMobileVersoConfig(config);
    this.fetchImpl = options.fetchImpl;
    this.imageProbeImpl = options.imageProbeImpl;
  }

  buildPlayerUrl(uid: string): string {
    const base = this.cfg.baseUrl.replace(/\/+$/, '');
    const tpl = normalizePlayerPathTemplate(this.cfg.playerPathTemplate);
    return `${base}${tpl.replace('{uid}', encodeURIComponent(uid.trim()))}`;
  }

  normalizeResponse(
    raw: Record<string, unknown>,
    uid: string,
    meta: { sourceUrl: string; httpStatus: number; contentType: string; latencyMs: number }
  ): MobileVersoNormalizedProfile | null {
    const src =
      raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data)
        ? (raw.data as Record<string, unknown>)
        : raw;

    const nickname = asCleanStr(src.nickname ?? src.name ?? src.AccountName ?? src.alternateName);
    const created = parseExactTimestamp(
      src.accountCreatedAt ?? src.createdAt ?? src.created_at ?? src.createAt ?? src.AccountCreateTime
    );
    const lastLogin = parseExactTimestamp(
      src.lastLoginAt ?? src.lastLogin ?? src.last_login ?? src.AccountLastLogin
    );
    const guildObj =
      src.guild && typeof src.guild === 'object' ? (src.guild as Record<string, unknown>) : null;
    const statsObj =
      src.statistics && typeof src.statistics === 'object'
        ? (src.statistics as Record<string, unknown>)
        : src.stats && typeof src.stats === 'object'
        ? (src.stats as Record<string, unknown>)
        : null;

    const brStatistics: FreeFireBrModeStats[] = [];
    for (const mode of ['solo', 'duo', 'squad'] as const) {
      const m = parseModeStats(statsObj?.[mode] ?? src[`${mode}Stats`], mode);
      if (m) brStatistics.push(m);
    }
    const csStatistics = parseCsStats(
      statsObj?.clashSquad ?? statsObj?.cs ?? src.csStats ?? src.csStatistics
    );

    const imagesObj =
      src.images && typeof src.images === 'object'
        ? (src.images as Record<string, unknown>)
        : null;
    const equippedItems = [
      ...parseItemArray(imagesObj?.weapons ?? src.weapons, 'Weapon Skin'),
      ...parseItemArray(imagesObj?.clothing ?? src.clothing ?? src.outfits, 'Clothing'),
      ...parseItemArray(imagesObj?.heads ?? src.headSkins, 'Head Skin'),
      ...parseItemArray(imagesObj?.masks ?? src.faceMasks, 'Face Mask'),
      ...parseItemArray(imagesObj?.pants ?? src.pants, 'Pants'),
      ...parseItemArray(imagesObj?.shoes ?? src.shoes, 'Shoes'),
      ...parseItemArray(imagesObj?.equippedItems ?? src.equippedItems, 'Equipped Item'),
    ];
    const emotes = parseItemArray(imagesObj?.emotes ?? src.emotes, 'Emote');
    const arrivalAnimations = parseItemArray(
      imagesObj?.arrivalAnimations ?? src.arrivalAnimations ?? src.animations,
      'Arrival Animation'
    );
    const badges: FreeFireBadgeItem[] = parseItemArray(
      imagesObj?.badges ?? src.badges ?? src.booyahPassBadges,
      'Badge'
    ).map((b) => ({
      id: b.id,
      name: b.name,
      imageUrl: b.imageUrl || undefined,
      rarity: b.rarity,
    }));
    const decorations: FreeFireDecorationItem[] = parseItemArray(
      imagesObj?.decorations ?? src.decorations,
      'Decoration'
    ).map((d) => ({
      id: d.id,
      category: d.category,
      name: d.name,
      imageUrl: d.imageUrl || undefined,
      rarity: d.rarity,
    }));

    const avatarUrl = sanitizeHttpsImg(imagesObj?.avatar ?? src.avatarUrl ?? src.avatar ?? src.image);
    const bannerUrl = sanitizeHttpsImg(imagesObj?.banner ?? src.bannerUrl ?? src.banner);
    const characterImageUrl = sanitizeHttpsImg(imagesObj?.character ?? src.characterImageUrl);
    const petImageUrl = sanitizeHttpsImg(imagesObj?.pet ?? src.petImageUrl);
    const petSkinImageUrl = sanitizeHttpsImg(imagesObj?.petSkin ?? src.petSkinImageUrl);
    const brRankImg = sanitizeHttpsImg(
      (imagesObj?.ranks as Record<string, unknown> | undefined)?.br ?? src.brRankImage
    );
    const csRankImg = sanitizeHttpsImg(
      (imagesObj?.ranks as Record<string, unknown> | undefined)?.cs ?? src.csRankImage
    );

    const hasAnyRealField = Boolean(
      nickname ||
        avatarUrl ||
        bannerUrl ||
        created ||
        lastLogin ||
        brStatistics.length > 0 ||
        csStatistics ||
        equippedItems.length > 0 ||
        emotes.length > 0 ||
        guildObj
    );
    if (!hasAnyRealField) return null;

    return {
      uid: asCleanStr(src.uid ?? src.id) || uid,
      nickname,
      region: asCleanStr(src.region)?.toUpperCase(),
      level: asFiniteNum(src.level),
      exp: asFiniteNum(src.exp ?? src.xp),
      likes: asFiniteNum(src.likes ?? src.liked),
      signature: asCleanStr(src.bio ?? src.signature),
      guildName: asCleanStr(guildObj?.name ?? src.guildName ?? src.guild_name),
      guildId: asCleanStr(guildObj?.id ?? src.guildId ?? src.guild_id),
      guildLevel: asFiniteNum(guildObj?.level ?? src.guildLevel ?? src.guild_level),
      guildMembers: asFiniteNum(guildObj?.members ?? src.guildMembers ?? src.guild_members),
      guildCapacity: asFiniteNum(guildObj?.capacity ?? src.guildCapacity ?? src.guild_capacity),
      guildCaptainId: asCleanStr(
        guildObj?.captainId ?? guildObj?.ownerId ?? src.guildCaptainId ?? src.guild_captain_id
      ),
      guildCaptainName: asCleanStr(guildObj?.captainName ?? src.guildCaptainName),
      guildCaptainLevel: asFiniteNum(guildObj?.captainLevel ?? src.guildCaptainLevel),
      titleId: asCleanStr(src.titleId ?? src.title_id),
      titleName: asCleanStr(src.titleName ?? src.equippedTitle ?? src.title),
      brRank: asCleanStr(src.brRank ?? src.rank),
      brMaxRank: asCleanStr(src.brMaxRank),
      brPoints: asFiniteNum(src.brPoints ?? src.br_points),
      csRank: asCleanStr(src.csRank),
      csMaxRank: asCleanStr(src.csMaxRank),
      csStars: asFiniteNum(src.csStars ?? src.csPoints),
      seasonId: asFiniteNum(src.seasonId ?? src.season),
      characterId: asCleanStr(src.characterId),
      characterName: asCleanStr(src.characterName),
      petId: asCleanStr(src.petId),
      petName: asCleanStr(src.petName),
      petLevel: asFiniteNum(src.petLevel),
      petSkinId: asCleanStr(src.petSkinId),
      accountCreated: created,
      lastLogin,
      accountAge: created ? computeExactAccountAge(created.iso) : undefined,
      images: {
        avatarUrl,
        bannerUrl,
        characterImageUrl,
        petImageUrl,
        petSkinImageUrl,
        rankImages: brRankImg || csRankImg ? { br: brRankImg, cs: csRankImg } : undefined,
        equippedItems,
        emotes,
        arrivalAnimations,
        badges,
        decorations,
      },
      statistics: {
        brStatistics,
        csStatistics,
      },
      sourceUrl: meta.sourceUrl,
      httpStatus: meta.httpStatus,
      contentType: meta.contentType,
      latencyMs: meta.latencyMs,
    };
  }

  async lookup(
    uid: string,
    _region?: string,
    options: { bypassCache?: boolean } = {}
  ): Promise<MobileVersoFetchResult<MobileVersoNormalizedProfile>> {
    if (!this.cfg.installed || !this.cfg.enabled) {
      return {
        ok: false,
        code: 'DISABLED',
        status: 503,
        contentType: 'none',
        latencyMs: 0,
        error: 'مزود MobileVerso معطّل أو تمت إزالته.',
        detail: 'MobileVerso skipped (installed=false or enabled=false).',
      };
    }

    const cleanUid = String(uid || '').trim();
    if (!/^\d{6,12}$/.test(cleanUid)) {
      return {
        ok: false,
        code: 'INVALID_UID',
        status: 400,
        contentType: 'none',
        latencyMs: 0,
        error: 'معرّف UID غير صالح لمزود MobileVerso (يجب أن يكون 6–12 رقماً).',
        detail: `Invalid UID format: "${cleanUid}".`,
      };
    }

    const targetUrl = this.buildPlayerUrl(cleanUid);
    const cacheKey = `${this.cfg.baseUrl}:${cleanUid}`;

    if (!options.bypassCache && this.cfg.cacheTtlSeconds > 0) {
      const hit = mobileVersoCache.get(cacheKey);
      if (hit && hit.expiresAt > Date.now()) {
        return { ok: true, data: { ...hit.data, latencyMs: 1 } };
      }
      if (hit) mobileVersoCache.delete(cacheKey);
    }

    if (!this.fetchImpl && !options.bypassCache && mobileVersoCfCooldownUntilMs > Date.now()) {
      const remainingSec = Math.ceil((mobileVersoCfCooldownUntilMs - Date.now()) / 1000);
      return {
        ok: false,
        code: 'BLOCKED_403',
        status: 403,
        contentType: 'none',
        latencyMs: 0,
        accessPolicyStatus: 'blocked_cloudflare_403',
        error: `تم تخطي MobileVerso مؤقتاً (Cooldown ${remainingSec}s) بسبب حظر Cloudflare (HTTP 403) سابق احتراماً لسياسة المصدر.`,
        detail: `MobileVerso Cloudflare 403 cooldown active until ${new Date(mobileVersoCfCooldownUntilMs).toISOString()}.`,
      };
    }

    const started = Date.now();
    if (!this.fetchImpl) {
      const ssrf = await assertSafeExternalHttpsUrl(targetUrl);
      if (!ssrf.valid) {
        return {
          ok: false,
          code: 'NETWORK_ERROR',
          status: 400,
          contentType: 'none',
          latencyMs: Math.max(1, Date.now() - started),
          error: ssrf.error,
          detail: ssrf.error,
        };
      }
    } else if (!validateExternalHttpsUrlSyntax(targetUrl).valid) {
      return {
        ok: false,
        code: 'NETWORK_ERROR',
        status: 400,
        contentType: 'none',
        latencyMs: Math.max(1, Date.now() - started),
        error: 'رابط MobileVerso غير صالح (يجب أن يكون HTTPS).',
        detail: 'Invalid MobileVerso URL syntax.',
      };
    }

    const doFetch = this.fetchImpl ?? globalThis.fetch;
    const timeoutMs = Math.min(Math.max(this.cfg.timeoutMs || 6000, 300), 20_000);

    try {
      const res = await doFetch(targetUrl, {
        method: 'GET',
        headers: {
          Accept: 'application/json, text/html;q=0.9',
          'User-Agent': 'KRYPTON-FF-Supplementary/1.0 (+respects robots.txt)',
        },
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
      });

      const latencyMs = Math.max(1, Date.now() - started);
      const rawCt = res.headers.get('content-type') || '';
      const contentType = rawCt.split(';')[0].trim().toLowerCase() || 'unknown';

      if ([301, 302, 303, 307, 308].includes(res.status)) {
        return {
          ok: false,
          code: 'HTML_UNEXPECTED',
          status: 502,
          contentType,
          latencyMs,
          error: `رفض MobileVerso بسبب إعادة توجيه غير متوقعة (HTTP ${res.status}).`,
          detail: `Unexpected redirect HTTP ${res.status} from ${targetUrl}.`,
        };
      }

      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.byteLength > 2 * 1024 * 1024) {
        return {
          ok: false,
          code: 'HTML_UNEXPECTED',
          status: 502,
          contentType,
          latencyMs,
          error: 'حجم استجابة MobileVerso يتجاوز الحد الأقصى المسموح به (2MB).',
          detail: 'MobileVerso response exceeded 2MB cap.',
        };
      }
      const text = buf.toString('utf8').trim();

      if (res.status === 403 || isCloudflareBlockHtml(res.status, text)) {
        if (!this.fetchImpl) {
          mobileVersoCfCooldownUntilMs = Date.now() + MOBILEVERSO_CF_COOLDOWN_MS;
        }
        return {
          ok: false,
          code: 'BLOCKED_403',
          status: 403,
          contentType,
          latencyMs,
          accessPolicyStatus: 'blocked_cloudflare_403',
          error:
            'تم حظر الوصول الآلي من MobileVerso عبر حماية Cloudflare (HTTP 403 Forbidden). لا يتم تجاوز الحماية احترامًا لسياسة المصدر.',
          detail: `HTTP 403 Forbidden / Cloudflare protection detected at ${targetUrl}. No bypass attempted.`,
        };
      }

      if (res.status === 404) {
        return {
          ok: false,
          code: 'NOT_FOUND_404',
          status: 404,
          contentType,
          latencyMs,
          error: `لم يتم العثور على ملف اللاعب ${cleanUid} في MobileVerso (HTTP 404).`,
          detail: `HTTP 404 Not Found at ${targetUrl}.`,
        };
      }

      if (res.status === 429) {
        return {
          ok: false,
          code: 'RATE_LIMITED_429',
          status: 429,
          contentType,
          latencyMs,
          error: 'تجاوز حد الطلبات لدى MobileVerso (HTTP 429 Rate Limited).',
          detail: `HTTP 429 Too Many Requests at ${targetUrl}.`,
        };
      }

      if (res.status === 504) {
        return {
          ok: false,
          code: 'TIMEOUT_504',
          status: 504,
          contentType,
          latencyMs,
          error: 'انتهت مهلة استجابة خادم MobileVerso (HTTP 504 Gateway Timeout).',
          detail: `HTTP 504 Gateway Timeout at ${targetUrl}.`,
        };
      }

      if (res.status >= 500) {
        return {
          ok: false,
          code: 'UPSTREAM_5XX',
          status: res.status,
          contentType,
          latencyMs,
          error: `خطأ مؤقت من خادم MobileVerso (HTTP ${res.status}).`,
          detail: `HTTP ${res.status} server error at ${targetUrl}.`,
        };
      }

      if (!text) {
        return {
          ok: false,
          code: 'UNPARSEABLE_PROFILE',
          status: 502,
          contentType,
          latencyMs,
          error: 'أعاد MobileVerso استجابة فارغة.',
          detail: `Empty response body from ${targetUrl} (HTTP ${res.status}).`,
        };
      }

      let rawPayload: Record<string, unknown> | null = null;
      const isJsonCt = contentType.includes('json') || text.startsWith('{');
      if (isJsonCt && !text.startsWith('<')) {
        try {
          const parsed = JSON.parse(text);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            rawPayload = parsed as Record<string, unknown>;
          }
        } catch {
          return {
            ok: false,
            code: 'HTML_UNEXPECTED',
            status: 502,
            contentType,
            latencyMs,
            error: 'أعاد MobileVerso استجابة JSON غير صالحة.',
            detail: `Malformed JSON from ${targetUrl}.`,
          };
        }
      } else if (contentType.includes('html') || /^<!doctype\s+html|^<html/i.test(text)) {
        rawPayload = extractStructuredPayloadFromHtml(text);
        if (!rawPayload) {
          return {
            ok: false,
            code: 'HTML_UNEXPECTED',
            status: 502,
            contentType,
            latencyMs,
            error: 'أعاد MobileVerso صفحة HTML بدون بيانات منظمة قابلة للقراءة.',
            detail: `HTML received from ${targetUrl} with no verifiable structured profile data.`,
          };
        }
      } else {
        return {
          ok: false,
          code: 'HTML_UNEXPECTED',
          status: 502,
          contentType,
          latencyMs,
          error: `نوع المحتوى غير مدعوم من MobileVerso (${contentType}).`,
          detail: `Unsupported Content-Type "${contentType}" from ${targetUrl}.`,
        };
      }

      const normalized = rawPayload
        ? this.normalizeResponse(rawPayload, cleanUid, {
            sourceUrl: targetUrl,
            httpStatus: res.status,
            contentType,
            latencyMs,
          })
        : null;

      if (!normalized) {
        return {
          ok: false,
          code: 'UNPARSEABLE_PROFILE',
          status: 502,
          contentType,
          latencyMs,
          error: 'تعذّر استخراج بيانات حساب صالحة من استجابة MobileVerso.',
          detail: `Response parsed from ${targetUrl} contained no verified player fields.`,
        };
      }

      if (!options.bypassCache && this.cfg.cacheTtlSeconds > 0) {
        if (mobileVersoCache.size > 400) mobileVersoCache.clear();
        mobileVersoCache.set(cacheKey, {
          data: normalized,
          expiresAt: Date.now() + this.cfg.cacheTtlSeconds * 1000,
        });
      }

      return { ok: true, data: normalized };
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
        code: isTimeout ? 'TIMEOUT_504' : 'NETWORK_ERROR',
        status: isTimeout ? 504 : 503,
        contentType: 'none',
        latencyMs,
        error: isTimeout
          ? `انتهت مهلة الاتصال بمزود MobileVerso (${timeoutMs}ms).`
          : `تعذّر الاتصال بمزود MobileVerso: ${detail}`,
        detail,
      };
    }
  }

  async getProfile(uid: string): Promise<MobileVersoFetchResult<MobileVersoNormalizedProfile>> {
    return this.lookup(uid);
  }

  async getImages(uid: string): Promise<MobileVersoFetchResult<MobileVersoNormalizedImages>> {
    const res = await this.lookup(uid);
    if (!res.ok) return res;
    return { ok: true, data: res.data.images };
  }

  async getStatistics(
    uid: string
  ): Promise<MobileVersoFetchResult<MobileVersoNormalizedStatistics>> {
    const res = await this.lookup(uid);
    if (!res.ok) return res;
    return { ok: true, data: res.data.statistics };
  }

  async healthCheck(options: { testUid?: string } = {}): Promise<ProviderDiagnosticsResult> {
    const testedAt = new Date().toISOString();
    const uid =
      options.testUid && /^\d{6,12}$/.test(options.testUid.trim())
        ? options.testUid.trim()
        : '3969086595';
    const endpointTested = this.buildPlayerUrl(uid);

    const res = await this.lookup(uid, undefined, { bypassCache: true });
    if (!res.ok) {
      const statusLabel =
        res.code === 'BLOCKED_403'
          ? 'Blocked by Cloudflare (403)'
          : res.code === 'RATE_LIMITED_429'
          ? 'Rate Limited (429)'
          : res.code === 'NOT_FOUND_404'
          ? 'Player Not Found (404)'
          : res.code === 'TIMEOUT_504'
          ? 'Timeout (504)'
          : res.code === 'HTML_UNEXPECTED'
          ? 'HTML/Unexpected Content'
          : `HTTP Error (${res.status})`;

      return {
        ok: false,
        status: 'error',
        statusLabel,
        httpStatus: res.status,
        contentType: res.contentType,
        latencyMs: res.latencyMs,
        endpointTested,
        message: res.error,
        diagnosticDetail: res.detail,
        capabilities: [],
        testedAt,
      };
    }

    return {
      ok: true,
      status: 'ok',
      statusLabel: 'Online (Profile Data Verified)',
      httpStatus: res.data.httpStatus,
      contentType: res.data.contentType,
      latencyMs: res.data.latencyMs,
      endpointTested,
      message: `تم التحقق من بيانات MobileVerso للاعب ${res.data.nickname || res.data.uid} (${res.data.latencyMs}ms).`,
      diagnosticDetail: `Verified fields: ${[
        res.data.nickname ? 'nickname' : '',
        res.data.images.avatarUrl ? 'avatar' : '',
        res.data.images.bannerUrl ? 'banner' : '',
        res.data.statistics.brStatistics.length > 0 ? 'brStats' : '',
        res.data.statistics.csStatistics ? 'csStats' : '',
        res.data.images.emotes.length > 0 ? 'emotes' : '',
      ]
        .filter(Boolean)
        .join(', ')}`,
      capabilities: ['profileEnrichment', 'images', 'statistics', 'optionalOnly'],
      sampleMappedFields: {
        uid: res.data.uid,
        nickname: res.data.nickname ?? null,
        level: res.data.level ?? null,
        likes: res.data.likes ?? null,
        brModes: res.data.statistics.brStatistics.length,
        hasCsStats: res.data.statistics.csStatistics ? 1 : 0,
        imagesFound:
          res.data.images.equippedItems.length +
          (res.data.images.avatarUrl ? 1 : 0) +
          (res.data.images.bannerUrl ? 1 : 0),
      },
      testedAt,
    };
  }

  async testImageAccess(uid = '3969086595'): Promise<{
    ok: boolean;
    httpStatus: number;
    latencyMs: number;
    message: string;
    imagesChecked: number;
    imagesReachable: number;
    testedAt: string;
  }> {
    const testedAt = new Date().toISOString();
    const res = await this.getImages(uid);
    if (!res.ok) {
      return {
        ok: false,
        httpStatus: res.status,
        latencyMs: res.latencyMs,
        message: res.error,
        imagesChecked: 0,
        imagesReachable: 0,
        testedAt,
      };
    }

    const urls = Array.from(
      new Set(
        [
          res.data.avatarUrl,
          res.data.bannerUrl,
          res.data.characterImageUrl,
          res.data.petImageUrl,
          ...res.data.equippedItems.map((i) => i.imageUrl),
          ...res.data.emotes.map((e) => e.imageUrl),
        ].filter((u): u is string => Boolean(u && u.startsWith('https://')))
      )
    ).slice(0, 8);

    if (urls.length === 0) {
      return {
        ok: false,
        httpStatus: 200,
        latencyMs: res.data ? 1 : 0,
        message: 'لم يرجع MobileVerso أي روابط صور صالحة للفحص.',
        imagesChecked: 0,
        imagesReachable: 0,
        testedAt,
      };
    }

    let reachable = 0;
    const started = Date.now();
    await Promise.all(
      urls.map(async (u) => {
        const verified = await verifyLiveImageUrl(u, {
          fetchImpl: this.imageProbeImpl,
          skipLiveProbe: false,
        });
        if (verified) reachable += 1;
      })
    );
    return {
      ok: reachable > 0,
      httpStatus: reachable > 0 ? 200 : 404,
      latencyMs: Math.max(1, Date.now() - started),
      message:
        reachable > 0
          ? `تم التحقق من ${reachable} من أصل ${urls.length} صورة من MobileVerso.`
          : `فشل تحميل جميع الصور المختبرة (${urls.length}) من MobileVerso.`,
      imagesChecked: urls.length,
      imagesReachable: reachable,
      testedAt,
    };
  }
}

export async function testMobileVersoConnection(
  cfg: MobileVersoSupplementaryConfig,
  options: {
    testUid?: string;
    region?: ApiRegionCode;
    fetchImpl?: FetchLike;
    imageProbeImpl?: ImageProbeFn;
  } = {}
): Promise<ProviderDiagnosticsResult> {
  const provider = new MobileVersoProvider(cfg, {
    fetchImpl: options.fetchImpl,
    imageProbeImpl: options.imageProbeImpl,
  });
  return provider.healthCheck({ testUid: options.testUid });
}

export function mergeMobileVersoIntoProfile(
  primary: FreeFireAccountProfile,
  mv: MobileVersoNormalizedProfile,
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
  if (primary.guildCaptainId && !fieldSources.guildCaptainId) {
    fieldSources.guildCaptainId = primaryLabel;
  }
  let enrichedAny = false;

  const pickStr = (
    key: string,
    existing: string | undefined,
    incoming: string | undefined
  ): string | undefined => {
    if (existing) {
      if (!fieldSources[key]) fieldSources[key] = primaryLabel;
      return existing;
    }
    if (incoming) {
      fieldSources[key] = 'mobileverso';
      enrichedAny = true;
      return incoming;
    }
    return undefined;
  };

  const pickNum = (
    key: string,
    existing: number | undefined | null,
    incoming: number | undefined
  ): number | undefined => {
    if (existing !== undefined && existing !== null) {
      if (!fieldSources[key]) fieldSources[key] = primaryLabel;
      return existing;
    }
    if (incoming !== undefined) {
      fieldSources[key] = 'mobileverso';
      enrichedAny = true;
      return incoming;
    }
    return undefined;
  };

  const avatarUrl = pickStr('avatarUrl', primary.avatarUrl, mv.images.avatarUrl);
  const bannerUrl = pickStr('bannerUrl', primary.bannerUrl, mv.images.bannerUrl);
  const characterImageUrl = pickStr(
    'characterImageUrl',
    primary.characterImageUrl,
    mv.images.characterImageUrl
  );
  const petImageUrl = pickStr('petImageUrl', primary.petImageUrl, mv.images.petImageUrl);
  const petSkinImageUrl = pickStr(
    'petSkinImageUrl',
    primary.petSkinImageUrl,
    mv.images.petSkinImageUrl
  );
  const guildCaptainId = pickStr('guildCaptainId', primary.guildCaptainId, mv.guildCaptainId);
  const guildCaptainName = pickStr(
    'guildCaptainName',
    primary.guildCaptainName,
    mv.guildCaptainName
  );
  const guildCaptainLevel = pickNum(
    'guildCaptainLevel',
    primary.guildCaptainLevel,
    mv.guildCaptainLevel
  );
  const titleName = pickStr('titleName', primary.titleName, mv.titleName);
  const signature = pickStr('signature', primary.signature, mv.signature);
  const characterName = pickStr('characterName', primary.characterName, mv.characterName);
  const petName = pickStr('petName', primary.petName, mv.petName);
  const petLevel = pickNum('petLevel', primary.petLevel, mv.petLevel);

  // Never overwrite exact AuraFFX timestamps; only fill if primary lacks them
  const accountCreatedAt = pickStr(
    'accountCreatedAt',
    primary.accountCreatedAt,
    mv.accountCreated?.iso
  );
  const accountCreatedDate =
    primary.accountCreatedDate || mv.accountCreated?.date;
  const accountCreatedTime =
    primary.accountCreatedTime || (mv.accountCreated?.time || undefined);
  const accountCreatedTimezone =
    primary.accountCreatedTimezone || mv.accountCreated?.timezone;

  const lastLogin = pickStr('lastLogin', primary.lastLogin, mv.lastLogin?.iso);
  const lastLoginDate = primary.lastLoginDate || mv.lastLogin?.date;
  const lastLoginTime = primary.lastLoginTime || (mv.lastLogin?.time || undefined);
  const lastLoginTimezone = primary.lastLoginTimezone || mv.lastLogin?.timezone;
  const accountAge =
    primary.accountAge ||
    mv.accountAge ||
    (accountCreatedAt ? computeExactAccountAge(accountCreatedAt) : undefined);

  const itemMap = new Map<string, FreeFireEquippedItem>();
  for (const it of primary.equippedItems || []) {
    if (it.id) itemMap.set(it.id, { ...it, source: it.source || primaryLabel });
  }
  for (const it of mv.images.equippedItems) {
    if (!it.id) continue;
    const prev = itemMap.get(it.id);
    if (!prev) {
      itemMap.set(it.id, { ...it, source: 'mobileverso' });
      enrichedAny = true;
    } else if ((!prev.imageUrl && it.imageUrl) || (!prev.name && it.name)) {
      itemMap.set(it.id, {
        ...prev,
        name: prev.name && !/#\d+$/.test(prev.name) ? prev.name : it.name || prev.name,
        rarity: prev.rarity || it.rarity,
        imageUrl: prev.imageUrl || it.imageUrl,
      });
      enrichedAny = true;
    }
  }

  const emotes =
    primary.emotes && primary.emotes.length > 0
      ? primary.emotes
      : mv.images.emotes.length > 0
      ? ((fieldSources.emotes = 'mobileverso'), (enrichedAny = true), mv.images.emotes)
      : undefined;

  const arrivalAnimations =
    primary.arrivalAnimations && primary.arrivalAnimations.length > 0
      ? primary.arrivalAnimations
      : mv.images.arrivalAnimations.length > 0
      ? ((fieldSources.arrivalAnimations = 'mobileverso'),
        (enrichedAny = true),
        mv.images.arrivalAnimations)
      : undefined;

  const brStatistics =
    primary.brStatistics && primary.brStatistics.length > 0
      ? primary.brStatistics
      : mv.statistics.brStatistics.length > 0
      ? ((fieldSources.brStatistics = 'mobileverso'),
        (enrichedAny = true),
        mv.statistics.brStatistics)
      : undefined;

  const csStatistics =
    primary.csStatistics ||
    (mv.statistics.csStatistics
      ? ((fieldSources.csStatistics = 'mobileverso'),
        (enrichedAny = true),
        mv.statistics.csStatistics)
      : undefined);

  const rankImages =
    primary.rankImages?.br && primary.rankImages?.cs
      ? primary.rankImages
      : mv.images.rankImages
      ? {
          br: primary.rankImages?.br || mv.images.rankImages.br,
          cs: primary.rankImages?.cs || mv.images.rankImages.cs,
        }
      : primary.rankImages;

  const sourcesUsed = new Set<'mobileverso' | 'nexff'>(
    primary.supplementarySourcesUsed || []
  );
  if (enrichedAny) sourcesUsed.add('mobileverso');

  return {
    ...primary,
    avatarUrl,
    bannerUrl,
    characterImageUrl,
    petImageUrl,
    petSkinImageUrl,
    guildCaptainId,
    guildCaptainName,
    guildCaptainLevel,
    titleName,
    signature,
    characterName,
    petName,
    petLevel,
    accountCreatedAt,
    accountCreatedDate,
    accountCreatedTime,
    accountCreatedTimezone,
    accountCreatedYear: accountCreatedAt
      ? new Date(accountCreatedAt).getUTCFullYear()
      : primary.accountCreatedYear,
    lastLogin,
    lastLoginDate,
    lastLoginTime,
    lastLoginTimezone,
    accountAge,
    equippedItems: itemMap.size > 0 ? Array.from(itemMap.values()) : primary.equippedItems,
    emotes,
    arrivalAnimations,
    brStatistics,
    csStatistics,
    rankImages,
    supplementaryEnriched: primary.supplementaryEnriched || enrichedAny,
    supplementarySourcesUsed: sourcesUsed.size > 0 ? Array.from(sourcesUsed) : undefined,
    fieldSources,
  };
}
