import type {
  AggregatedLookupMeta,
  ApiRegionCode,
  FreeFireAccountProfile,
  ProviderFieldConflict,
  ProviderFieldSource,
  PubgAccountProfile,
  PubgRegionCode,
} from '../src/types/krypton.ts';
import type { StoredApiProviderConfig, StoredPubgProviderConfig } from './store.ts';
import { normalizeTimestampToUtcIso } from './dateTime.ts';
import { sanitizeProviderErrorText } from './providers/adapter.ts';
import { isSafeDisplayImageUrl } from './providers/image-validator.ts';

export const SUPPORTED_FREEFIRE_REGIONS: readonly ApiRegionCode[] = [
  'AUTO',
  'IND',
  'SG',
  'BR',
  'ME',
  'BD',
  'ID',
  'TH',
  'EU',
] as const;

export interface RawProviderResultEnvelope {
  providerId: string;
  providerName: string;
  regionSent: string;
  httpStatus: number;
  latencyMs: number;
  fetchedAt: string;
  reliabilityWeight?: number;
  data: Partial<FreeFireAccountProfile> | Record<string, unknown>;
}

export interface NormalizedProviderCandidate {
  providerId: string;
  providerName: string;
  regionSent: string;
  httpStatus: number;
  latencyMs: number;
  fetchedAt: string;
  reliabilityWeight: number;
  profile: Partial<FreeFireAccountProfile>;
}

const PLACEHOLDER_STRINGS = new Set([
  '',
  '-',
  '--',
  'n/a',
  'na',
  'none',
  'null',
  'undefined',
  'unknown',
  'not available',
  'غير متوفر',
]);

function isMeaningfulValue(val: unknown): boolean {
  if (val === null || val === undefined) return false;
  if (typeof val === 'string') {
    const trimmed = val.trim().toLowerCase();
    return trimmed.length > 0 && !PLACEHOLDER_STRINGS.has(trimmed);
  }
  if (typeof val === 'number') {
    return Number.isFinite(val);
  }
  if (typeof val === 'boolean') {
    return true;
  }
  if (Array.isArray(val)) {
    return val.length > 0;
  }
  if (typeof val === 'object') {
    return Object.keys(val as Record<string, unknown>).length > 0;
  }
  return false;
}

function readPath(obj: unknown, dotPath: string): unknown {
  if (!obj || typeof obj !== 'object') return undefined;
  const parts = dotPath.split('.').filter(Boolean);
  let cur: unknown = obj;
  for (const part of parts) {
    if (!cur || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

export function buildCandidateRoots(obj: Record<string, unknown>): Record<string, unknown>[] {
  const roots: Record<string, unknown>[] = [];
  const seen = new Set<unknown>();
  const pushIfObj = (candidate: unknown) => {
    if (
      candidate &&
      typeof candidate === 'object' &&
      !Array.isArray(candidate) &&
      !seen.has(candidate)
    ) {
      seen.add(candidate);
      roots.push(candidate as Record<string, unknown>);
    }
  };

  pushIfObj(obj);
  const topWrappers = ['data', 'profile', 'result', 'player', 'response', 'player_info', 'basicInfo'];
  for (const key of topWrappers) {
    pushIfObj(obj[key]);
  }
  // Multi-level nested wrappers up to depth 3 (e.g. data.profile, data.profile.basicInfo, response.player)
  const level1Keys = ['data', 'result', 'response', 'profile', 'player'];
  const subKeys = ['profile', 'player', 'result', 'data', 'player_info', 'basicInfo'];
  for (const key of level1Keys) {
    const inner = obj[key];
    if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
      const innerRec = inner as Record<string, unknown>;
      for (const sub of subKeys) {
        const l2 = innerRec[sub];
        pushIfObj(l2);
        if (l2 && typeof l2 === 'object' && !Array.isArray(l2)) {
          const l2Rec = l2 as Record<string, unknown>;
          for (const sub3 of subKeys) {
            pushIfObj(l2Rec[sub3]);
          }
        }
      }
    }
  }
  return roots;
}

function pickString(obj: Record<string, unknown>, paths: string[]): string | undefined {
  const roots = buildCandidateRoots(obj);
  for (const root of roots) {
    for (const p of paths) {
      const v = readPath(root, p);
      if (typeof v === 'string' && isMeaningfulValue(v)) return v.trim();
      if (typeof v === 'number' && Number.isFinite(v)) return String(v);
    }
  }
  return undefined;
}

function pickNumber(obj: Record<string, unknown>, paths: string[]): number | undefined {
  const roots = buildCandidateRoots(obj);
  for (const root of roots) {
    for (const p of paths) {
      const v = readPath(root, p);
      if (typeof v === 'number' && Number.isFinite(v)) return v;
      if (typeof v === 'string' && v.trim() !== '') {
        const parsed = Number(v.trim());
        if (Number.isFinite(parsed)) return parsed;
      }
    }
  }
  return undefined;
}

export function normalizeProviderRegionCode(rawRegion: string | undefined): string | undefined {
  if (!rawRegion) return undefined;
  const upper = rawRegion.trim().toUpperCase();
  if (!upper) return undefined;
  if (upper === 'INDIA' || upper === 'IN') return 'IND';
  if (upper === 'MENA' || upper === 'MIDDLE EAST') return 'ME';
  if (upper === 'BANGLADESH') return 'BD';
  if (upper === 'BRAZIL') return 'BR';
  if (upper === 'SINGAPORE') return 'SG';
  if (upper === 'INDONESIA') return 'ID';
  if (upper === 'THAILAND') return 'TH';
  if (upper === 'EUROPE') return 'EU';
  return upper;
}

/**
 * Resolves the safe region parameter to send to a specific provider.
 * Never sends literal "AUTO" to providers that do not declare AUTO support.
 * Returns null if the provider explicitly does not support the requested region.
 */
export function resolveProviderRegionForRequest(
  requestedRegion: ApiRegionCode,
  provider: Pick<StoredApiProviderConfig, 'supportedRegions' | 'requestParams'>
): { compatible: boolean; regionToSend: ApiRegionCode | null; omitRegionParam: boolean; reason?: string } {
  const req = String(requestedRegion || 'AUTO').trim().toUpperCase() as ApiRegionCode;
  const supported = Array.isArray(provider.supportedRegions)
    ? provider.supportedRegions.map((r) => String(r).trim().toUpperCase() as ApiRegionCode)
    : [];
  const hasRegionParam = Boolean(provider.requestParams?.regionParam?.trim());

  if (!hasRegionParam) {
    return { compatible: true, regionToSend: null, omitRegionParam: true };
  }

  if (req === 'AUTO') {
    if (supported.includes('AUTO')) {
      return { compatible: true, regionToSend: 'AUTO', omitRegionParam: false };
    }
    // Prefer omitting region param or picking first concrete region when provider lacks AUTO
    return { compatible: true, regionToSend: null, omitRegionParam: true };
  }

  if (supported.length === 0 || supported.includes('AUTO') || supported.includes(req)) {
    return { compatible: true, regionToSend: req, omitRegionParam: false };
  }

  return {
    compatible: false,
    regionToSend: null,
    omitRegionParam: true,
    reason: `Region ${req} is not listed in provider's supportedRegions (${supported.join(', ')}).`,
  };
}

/**
 * Normalizes heterogeneous provider payloads into the unified FreeFireAccountProfile partial schema.
 */
export function normalizeProviderResponse(
  raw: Partial<FreeFireAccountProfile> | Record<string, unknown>
): Partial<FreeFireAccountProfile> {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const out: Partial<FreeFireAccountProfile> = {};

  const uid = pickString(obj, [
    'uid',
    'accountId',
    'account_id',
    'player_id',
    'playerId',
    'basicInfo.accountId',
    'player.uid',
    'data.player.uid',
    'id',
  ]);
  if (uid && /^\d{5,14}$/.test(uid)) out.uid = uid;

  const nickname = pickString(obj, [
    'nickname',
    'nickName',
    'external_name',
    'player_name',
    'playerName',
    'username',
    'name',
    'basicInfo.nickname',
    'profile.nickname',
    'player.nickname',
    'player.name',
    'data.player.nickname',
    'data.player.name',
  ]);
  if (nickname) out.nickname = nickname;

  const level = pickNumber(obj, [
    'level',
    'player_level',
    'account_level',
    'basicInfo.level',
    'profile.level',
    'player.level',
    'data.player.level',
  ]);
  if (level !== undefined && level >= 0 && level <= 200) out.level = Math.round(level);

  const likes = pickNumber(obj, [
    'likes',
    'total_likes',
    'liked',
    'likeCount',
    'basicInfo.liked',
    'basicInfo.likes',
    'profile.likes',
    'player.likes',
    'data.player.likes',
  ]);
  if (likes !== undefined && likes >= 0) out.likes = Math.round(likes);

  const region = normalizeProviderRegionCode(
    pickString(obj, [
      'region',
      'player_region',
      'accountRegion',
      'server',
      'basicInfo.region',
      'profile.region',
      'player.region',
      'data.player.region',
    ])
  );
  if (region) out.region = region as FreeFireAccountProfile['region'];

  const brRank = pickString(obj, [
    'brRank',
    'rank',
    'br_rank',
    'basicInfo.rank',
    'player.ranks.br.rank',
    'data.player.ranks.br.rank',
  ]);
  if (brRank !== undefined) out.brRank = brRank;

  const brMaxRank = pickString(obj, [
    'brMaxRank',
    'br_max_rank',
    'basicInfo.maxRank',
    'player.ranks.br.maxRank',
    'data.player.ranks.br.maxRank',
  ]);
  if (brMaxRank !== undefined) out.brMaxRank = brMaxRank;

  const csRank = pickString(obj, [
    'csRank',
    'cs_rank',
    'basicInfo.csRank',
    'player.ranks.cs.rank',
    'data.player.ranks.cs.rank',
  ]);
  if (csRank !== undefined) out.csRank = csRank;

  const csMaxRank = pickString(obj, [
    'csMaxRank',
    'cs_max_rank',
    'basicInfo.csMaxRank',
    'player.ranks.cs.maxRank',
    'data.player.ranks.cs.maxRank',
  ]);
  if (csMaxRank !== undefined) out.csMaxRank = csMaxRank;

  const brPoints = pickNumber(obj, [
    'brPoints',
    'rankPoints',
    'rankingPoints',
    'basicInfo.rankingPoints',
    'player.ranks.br.points',
    'data.player.ranks.br.points',
  ]);
  if (brPoints !== undefined && brPoints >= 0) out.brPoints = Math.round(brPoints);

  const csStars = pickNumber(obj, [
    'csStars',
    'csRankPoints',
    'csRankingPoints',
    'basicInfo.csRankingPoints',
    'player.ranks.cs.stars',
    'data.player.ranks.cs.stars',
  ]);
  if (csStars !== undefined && csStars >= 0) out.csStars = Math.round(csStars);

  const exp = pickNumber(obj, ['exp', 'basicInfo.exp', 'player.exp', 'data.player.exp']);
  if (exp !== undefined && exp >= 0) out.exp = Math.round(exp);

  const signature = pickString(obj, [
    'signature',
    'bio',
    'socialInfo.signature',
    'basicInfo.signature',
    'player.social.signature',
    'data.player.social.signature',
  ]);
  if (signature) out.signature = signature;

  const guildName = pickString(obj, [
    'guildName',
    'guild',
    'clanName',
    'clanBasicInfo.clanName',
    'guildInfo.name',
    'player.guild.name',
    'data.player.guild.name',
  ]);
  if (guildName) out.guildName = guildName;

  const guildId = pickString(obj, [
    'guildId',
    'clanId',
    'clanBasicInfo.clanId',
    'player.guild.id',
    'data.player.guild.id',
  ]);
  if (guildId) out.guildId = guildId;

  const guildLevel = pickNumber(obj, [
    'guildLevel',
    'clanBasicInfo.clanLevel',
    'guildInfo.level',
    'player.guild.level',
    'data.player.guild.level',
  ]);
  if (guildLevel !== undefined && guildLevel >= 0) out.guildLevel = Math.round(guildLevel);

  const pickSafeImageUrl = (paths: string[]): string | undefined => {
    const val = pickString(obj, paths);
    if (!val) return undefined;
    return isSafeDisplayImageUrl(val) ? val : undefined;
  };

  const avatarUrl = pickSafeImageUrl([
    'avatarUrl',
    'avatar_image',
    'avatarImage',
    'avatar_url',
    'avatar',
    'profilePic',
    'mediaInfo.avatarUrl',
    'images.avatar',
    'basicInfo.avatarUrl',
    'player.avatarUrl',
    'data.player.avatarUrl',
  ]);
  if (avatarUrl) out.avatarUrl = avatarUrl;

  const bannerUrl = pickSafeImageUrl([
    'bannerUrl',
    'banner_image',
    'bannerImage',
    'banner_url',
    'banner',
    'profileBanner',
    'equipped_banner_url',
    'mediaInfo.bannerUrl',
    'images.banner',
    'basicInfo.bannerUrl',
    'player.bannerUrl',
    'data.player.bannerUrl',
  ]);
  if (bannerUrl) out.bannerUrl = bannerUrl;

  const characterImageUrl = pickSafeImageUrl([
    'characterImageUrl',
    'character_image',
    'characterImage',
    'images.character',
  ]);
  if (characterImageUrl) out.characterImageUrl = characterImageUrl;

  const petImageUrl = pickSafeImageUrl([
    'petImageUrl',
    'pet_image',
    'petImage',
    'pet.image_url',
    'pet.imageUrl',
    'images.pet',
  ]);
  if (petImageUrl) out.petImageUrl = petImageUrl;

  const petSkinImageUrl = pickSafeImageUrl([
    'petSkinImageUrl',
    'pet_skin_image',
    'petSkinImage',
    'pet.skin_image_url',
  ]);
  if (petSkinImageUrl) out.petSkinImageUrl = petSkinImageUrl;

  const rawBannerId = pickString(obj, [
    'bannerId',
    'banner_id',
    'equipped_banner_id',
    'basicInfo.bannerId',
    'equipment.banner_id',
  ]);
  if (rawBannerId) (out as Record<string, unknown>).bannerId = rawBannerId;

  const rawAvatarId = pickString(obj, [
    'avatarId',
    'avatar_id',
    'equipped_avatar_id',
    'basicInfo.headPic',
    'profileInfo.avatarId',
    'equipment.avatar_id',
  ]);
  if (rawAvatarId) (out as Record<string, unknown>).avatarId = rawAvatarId;

  const pickRawTimestamp = (paths: string[]): string | undefined => {
    const roots = buildCandidateRoots(obj);
    for (const root of roots) {
      for (const p of paths) {
        const val = readPath(root, p);
        const iso = normalizeTimestampToUtcIso(val);
        if (iso) return iso;
      }
    }
    return undefined;
  };

  const accountCreatedAt = pickRawTimestamp([
    'accountCreatedAt',
    'createdAt',
    'created_at',
    'createAt',
    'basicInfo.createAt',
    'player.createdAt',
    'data.player.createdAt',
  ]);
  if (accountCreatedAt) out.accountCreatedAt = accountCreatedAt;

  const lastLogin = pickRawTimestamp([
    'lastLogin',
    'last_login',
    'lastLoginAt',
    'basicInfo.lastLoginAt',
    'player.lastLoginAt',
    'data.player.lastLoginAt',
  ]);
  if (lastLogin) out.lastLogin = lastLogin;

  const accountType = pickString(obj, ['accountType', 'player.accountType', 'data.player.accountType']);
  if (accountType) out.accountType = accountType;

  const veteranLabel = pickString(obj, ['veteranLabel', 'player.veteranLabel', 'data.player.veteranLabel']);
  if (veteranLabel) out.veteranLabel = veteranLabel;

  const diamondsSpent = pickNumber(obj, ['diamondsSpent', 'diamondCost', 'player.diamondsSpent', 'data.player.diamondsSpent']);
  if (diamondsSpent !== undefined && diamondsSpent >= 0) out.diamondsSpent = Math.round(diamondsSpent);

  if (obj.passes && typeof obj.passes === 'object') {
    out.passes = obj.passes as FreeFireAccountProfile['passes'];
  }
  if (obj.accountAge && typeof obj.accountAge === 'object') {
    out.accountAge = obj.accountAge as FreeFireAccountProfile['accountAge'];
  }
  if (obj.extraFields && typeof obj.extraFields === 'object' && !Array.isArray(obj.extraFields)) {
    out.extraFields = obj.extraFields as Record<string, string | number | boolean>;
  }

  out.dataSource = 'live-api';

  // Pass through validated array/object enrichments if already present on FreeFireAccountProfile
  if (Array.isArray(obj.badges) && obj.badges.length > 0) {
    out.badges = obj.badges as FreeFireAccountProfile['badges'];
  }
  if (Array.isArray(obj.equippedItems) && obj.equippedItems.length > 0) {
    out.equippedItems = obj.equippedItems as FreeFireAccountProfile['equippedItems'];
  }
  if (Array.isArray(obj.emotes) && obj.emotes.length > 0) {
    out.emotes = obj.emotes as FreeFireAccountProfile['emotes'];
  }
  if (Array.isArray(obj.decorations) && obj.decorations.length > 0) {
    out.decorations = obj.decorations as FreeFireAccountProfile['decorations'];
  }
  if (obj.brStats && typeof obj.brStats === 'object') {
    out.brStats = obj.brStats as FreeFireAccountProfile['brStats'];
  }
  if (Array.isArray(obj.arrivalAnimations) && obj.arrivalAnimations.length > 0) {
    out.arrivalAnimations = obj.arrivalAnimations as FreeFireAccountProfile['arrivalAnimations'];
  }
  if (obj.rankImages && typeof obj.rankImages === 'object') {
    out.rankImages = obj.rankImages as FreeFireAccountProfile['rankImages'];
  }
  const petName = pickString(obj, ['petName', 'petInfo.name', 'player.pet.name', 'data.player.pet.name']);
  if (petName) out.petName = petName;
  const petLevel = pickNumber(obj, ['petLevel', 'petInfo.level', 'player.pet.level', 'data.player.pet.level']);
  if (petLevel !== undefined && petLevel >= 0) out.petLevel = Math.round(petLevel);
  const creditScore = pickNumber(obj, ['creditScore', 'player.honor.creditScore', 'data.player.honor.creditScore']);
  if (creditScore !== undefined && creditScore >= 0) {
    out.creditScore = Math.round(creditScore);
  }
  if (typeof obj.primeLevel === 'number' && Number.isFinite(obj.primeLevel)) {
    out.primeLevel = obj.primeLevel;
  }
  const primeBannerUrl = pickSafeImageUrl([
    'primeBannerUrl',
    'prime_banner_url',
    'prime_banner',
    'primeBanner',
    'player.primeBannerUrl',
    'data.player.primeBannerUrl',
  ]);
  if (primeBannerUrl) {
    out.primeBannerUrl = primeBannerUrl;
  }
  if (typeof obj.booyahPassBadges === 'number' && Number.isFinite(obj.booyahPassBadges)) {
    out.booyahPassBadges = obj.booyahPassBadges;
  }

  // Preserve all remaining authentic player fields losslessly (exclude internal provider metadata)
  const excludedMetaKeys = new Set([
    'providerName',
    'providerId',
    'providerSource',
    'providerStatus',
    'providerDiagnostics',
    'rawProviderResponse',
    'fieldSources',
    'sources',
    'source',
    'primarySource',
    'usedFallback',
    'basicInfo',
    'clanBasicInfo',
    'socialInfo',
    'petInfo',
    'guildInfo',
    'mediaInfo',
    'player',
    'data',
    'profile',
    'result',
    'response',
    'player_info',
    'raw',
    'items',
    'secretApiKeyLeak',
    'apiKey',
    'token',
    'secret',
    'bannerUrl',
    'avatarUrl',
    'characterImageUrl',
    'petImageUrl',
    'petSkinImageUrl',
    'primeBannerUrl',
  ]);
  const outRec = out as Record<string, unknown>;
  for (const [key, v] of Object.entries(obj)) {
    if (outRec[key] !== undefined || excludedMetaKeys.has(key)) continue;
    if (/secret|apikey|api_key|password|authorization/i.test(key)) continue;
    if (typeof v === 'boolean') {
      outRec[key] = v;
    } else if (isMeaningfulValue(v)) {
      outRec[key] = v;
    }
  }

  return out;
}

/**
 * Validates that a normalized candidate contains genuine player identity fields.
 * Rejects empty HTTP 200 JSON or fabricated UID-only / zero-value placeholders.
 */
export function validateProviderData(
  candidate: Partial<FreeFireAccountProfile>,
  expectedUid?: string
): { valid: boolean; reason?: string } {
  if (!candidate || typeof candidate !== 'object') {
    return { valid: false, reason: 'Empty payload object' };
  }

  if (expectedUid && candidate.uid && String(candidate.uid).trim() !== expectedUid) {
    return { valid: false, reason: `UID mismatch (expected ${expectedUid}, got ${candidate.uid})` };
  }

  if (typeof candidate.level === 'number' && (candidate.level < 0 || candidate.level > 200)) {
    return { valid: false, reason: `Implausible player level (${candidate.level})` };
  }

  if (typeof candidate.likes === 'number' && candidate.likes < 0) {
    return { valid: false, reason: `Implausible negative likes (${candidate.likes})` };
  }

  const nickIsUidStub =
    Boolean(expectedUid) &&
    typeof candidate.nickname === 'string' &&
    candidate.nickname.trim() === expectedUid &&
    !(typeof candidate.level === 'number' && candidate.level > 0) &&
    !(typeof candidate.likes === 'number' && candidate.likes > 0) &&
    !isMeaningfulValue(candidate.brRank) &&
    !isMeaningfulValue(candidate.guildName) &&
    !isMeaningfulValue(candidate.avatarUrl) &&
    !isMeaningfulValue(candidate.accountCreatedAt);

  if (nickIsUidStub) {
    return { valid: false, reason: 'Fabricated UID stub without real player metadata' };
  }

  // Accept full OR partial valid responses containing at least one genuine player field.
  const hasAnyValidField =
    isMeaningfulValue(candidate.nickname) ||
    (typeof candidate.level === 'number' && candidate.level > 0) ||
    (typeof candidate.likes === 'number' && candidate.likes > 0) ||
    (typeof candidate.exp === 'number' && candidate.exp > 0) ||
    isMeaningfulValue(candidate.region) ||
    isMeaningfulValue(candidate.brRank) ||
    isMeaningfulValue(candidate.csRank) ||
    (typeof candidate.brPoints === 'number' && candidate.brPoints > 0) ||
    (typeof candidate.csStars === 'number' && candidate.csStars > 0) ||
    isMeaningfulValue(candidate.signature) ||
    isMeaningfulValue(candidate.avatarUrl) ||
    isMeaningfulValue(candidate.bannerUrl) ||
    isMeaningfulValue(candidate.accountCreatedAt) ||
    isMeaningfulValue(candidate.lastLogin) ||
    isMeaningfulValue(candidate.guildName) ||
    isMeaningfulValue(candidate.guildId) ||
    isMeaningfulValue(candidate.characterName) ||
    isMeaningfulValue(candidate.petName) ||
    (typeof candidate.creditScore === 'number' && candidate.creditScore > 0) ||
    (typeof candidate.primeLevel === 'number' && candidate.primeLevel >= 0) ||
    (Array.isArray(candidate.badges) && candidate.badges.length > 0) ||
    (Array.isArray(candidate.equippedItems) && candidate.equippedItems.length > 0) ||
    (Array.isArray(candidate.emotes) && candidate.emotes.length > 0) ||
    (Array.isArray(candidate.decorations) && candidate.decorations.length > 0) ||
    (candidate.brStats && typeof candidate.brStats === 'object') ||
    (candidate.extraFields &&
      typeof candidate.extraFields === 'object' &&
      Object.keys(candidate.extraFields).length > 0);

  if (!hasAnyValidField) {
    return { valid: false, reason: 'No meaningful player fields returned' };
  }

  return { valid: true };
}

function serializeConflictKey(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val.trim().toLowerCase();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

/**
 * Resolves conflicts between meaningful values for the same field using an equal-peer deterministic policy:
 * 1. Majority consensus across distinct providers (e.g., 2 providers agree vs 1 outlier).
 * 2. Strictly positive numeric values beat 0 (0 is often an upstream missing default).
 * 3. Higher live health reliabilityWeight (computed strictly from runtime health, never Primary/Fallback).
 * 4. Fresher fetchedAt timestamp.
 * 5. Richer (longer) non-placeholder strings on ties.
 */
export function resolveFieldConflicts(
  field: string,
  entries: Array<{
    providerId: string;
    providerName: string;
    value: unknown;
    fetchedAt: string;
    reliabilityWeight: number;
  }>
): {
  chosen: (typeof entries)[number];
  conflict: ProviderFieldConflict | null;
} {
  const meaningful = entries.filter((e) => isMeaningfulValue(e.value));
  if (meaningful.length === 1) {
    return { chosen: meaningful[0], conflict: null };
  }

  const voteCounts = new Map<string, number>();
  for (const entry of meaningful) {
    const k = serializeConflictKey(entry.value);
    voteCounts.set(k, (voteCounts.get(k) ?? 0) + 1);
  }

  const sorted = [...meaningful].sort((a, b) => {
    const keyA = serializeConflictKey(a.value);
    const keyB = serializeConflictKey(b.value);
    const countA = voteCounts.get(keyA) ?? 0;
    const countB = voteCounts.get(keyB) ?? 0;

    // 0. For image URL fields, always prefer safe, non-broken URLs; prefer direct HTTPS CDN over proxy URL if both valid
    if (
      field === 'bannerUrl' ||
      field === 'avatarUrl' ||
      field === 'primeBannerUrl' ||
      field === 'characterImageUrl' ||
      field === 'petImageUrl' ||
      field === 'petSkinImageUrl'
    ) {
      const safeA = typeof a.value === 'string' && isSafeDisplayImageUrl(a.value);
      const safeB = typeof b.value === 'string' && isSafeDisplayImageUrl(b.value);
      if (safeA !== safeB) return safeA ? -1 : 1;
      const directA = typeof a.value === 'string' && /^https:\/\//i.test(a.value);
      const directB = typeof b.value === 'string' && /^https:\/\//i.test(b.value);
      if (directA !== directB) return directA ? -1 : 1;
    }

    // 0b. Concrete server region codes (e.g. IND, ME, BR) always beat generic 'AUTO' placeholder
    if (field === 'region' || field === 'accountRegion') {
      const concreteA = typeof a.value === 'string' && a.value.trim().toUpperCase() !== 'AUTO';
      const concreteB = typeof b.value === 'string' && b.value.trim().toUpperCase() !== 'AUTO';
      if (concreteA !== concreteB) return concreteA ? -1 : 1;
    }

    // 1. Majority consensus wins when more providers agree on a value
    if (countA !== countB) return countB - countA;

    // 2. Positive numeric value beats 0 (and for level, established level > 1 beats default placeholder 1)
    if (typeof a.value === 'number' && typeof b.value === 'number') {
      if ((a.value > 0) !== (b.value > 0)) return a.value > 0 ? -1 : 1;
      if (field === 'level' && (a.value > 1) !== (b.value > 1)) {
        return a.value > 1 ? -1 : 1;
      }
    }

    // 3. Live reliability weight (never hardcoded primary/fallback)
    if (a.reliabilityWeight !== b.reliabilityWeight) {
      return b.reliabilityWeight - a.reliabilityWeight;
    }

    // 4. Freshness timestamp
    const tA = Date.parse(a.fetchedAt) || 0;
    const tB = Date.parse(b.fetchedAt) || 0;
    if (tA !== tB) return tB - tA;

    // 5. Richer string length
    if (typeof a.value === 'string' && typeof b.value === 'string') {
      return b.value.length - a.value.length;
    }
    return 0;
  });

  const winner = sorted[0];
  const winnerKey = serializeConflictKey(winner.value);
  const winnerVotes = voteCounts.get(winnerKey) ?? 1;
  const distinctValues = new Set(meaningful.map((e) => serializeConflictKey(e.value)));

  if (distinctValues.size <= 1) {
    return { chosen: winner, conflict: null };
  }

  const discarded = meaningful
    .filter((e) => serializeConflictKey(e.value) !== winnerKey)
    .map((e) => ({
      providerId: e.providerId,
      providerName: e.providerName,
      value:
        typeof e.value === 'string' ||
        typeof e.value === 'number' ||
        typeof e.value === 'boolean' ||
        e.value === null
          ? e.value
          : JSON.stringify(e.value).slice(0, 120),
    }));

  const maxOtherVotes = Math.max(
    0,
    ...[...voteCounts.entries()]
      .filter(([k]) => k !== winnerKey)
      .map(([, c]) => c)
  );

  const reason =
    winnerVotes > maxOtherVotes && winnerVotes >= 2
      ? `Majority consensus (${winnerVotes}/${meaningful.length} providers agreed)`
      : typeof winner.value === 'number' && sorted.some((e) => e.value === 0)
      ? 'Preferred non-zero numeric value'
      : winner.reliabilityWeight > (sorted.find((e) => serializeConflictKey(e.value) !== winnerKey)?.reliabilityWeight ?? 0)
      ? `Preferred higher runtime reliability (${winner.reliabilityWeight})`
      : 'Preferred freshest valid response';

  return {
    chosen: winner,
    conflict: {
      field,
      chosenValue:
        typeof winner.value === 'string' ||
        typeof winner.value === 'number' ||
        typeof winner.value === 'boolean' ||
        winner.value === null
          ? winner.value
          : JSON.stringify(winner.value).slice(0, 120),
      chosenProviderId: winner.providerId,
      discarded,
      reason,
    },
  };
}

/**
 * Produces field-level source attribution records.
 */
export function trackDataSources(
  assignments: Record<string, { providerId: string; providerName: string; fetchedAt: string; latencyMs?: number }>
): Record<string, ProviderFieldSource> {
  return { ...assignments };
}

/**
 * Computes an honest 0-100 confidence score based on field completeness and multi-provider corroboration.
 */
export function calculateDataConfidence(
  merged: Partial<FreeFireAccountProfile>,
  succeededCount: number,
  attemptedCount: number,
  conflictsCount: number
): { score: number; level: 'high' | 'medium' | 'low' } {
  const coreFields: Array<keyof FreeFireAccountProfile> = [
    'nickname',
    'level',
    'likes',
    'region',
    'brRank',
    'csRank',
    'guildName',
    'signature',
  ];
  const presentCore = coreFields.filter((f) => isMeaningfulValue(merged[f])).length;
  const completenessScore = (presentCore / coreFields.length) * 60;
  const corroborationScore = succeededCount >= 2 ? 25 : succeededCount === 1 ? 15 : 0;
  const availabilityRatio = attemptedCount > 0 ? succeededCount / attemptedCount : 0;
  const availabilityScore = availabilityRatio * 15;
  const conflictPenalty = Math.min(12, conflictsCount * 3);

  const score = Math.max(
    0,
    Math.min(100, Math.round(completenessScore + corroborationScore + availabilityScore - conflictPenalty))
  );
  const level = score >= 75 ? 'high' : score >= 45 ? 'medium' : 'low';
  return { score, level };
}

function mergeArrayByKey(entries: Array<{ value: unknown }>, keyFn: (item: Record<string, unknown>) => string): unknown[] {
  const result: unknown[] = [];
  const seen = new Set<string>();
  for (const e of entries) {
    if (!Array.isArray(e.value)) continue;
    for (const item of e.value) {
      if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        const k = keyFn(rec);
        if (k && seen.has(k)) {
          // Enrich existing object with missing image/name fields without duplicating
          const existing = result.find(
            (r) => r && typeof r === 'object' && keyFn(r as Record<string, unknown>) === k
          ) as Record<string, unknown> | undefined;
          if (existing) {
            for (const [fk, fv] of Object.entries(rec)) {
              if (!isMeaningfulValue(existing[fk]) && isMeaningfulValue(fv)) {
                existing[fk] = fv;
              }
            }
          }
          continue;
        }
        if (k) seen.add(k);
        result.push({ ...rec });
      } else if (isMeaningfulValue(item)) {
        const sk = serializeConflictKey(item);
        if (!seen.has(sk)) {
          seen.add(sk);
          result.push(item);
        }
      }
    }
  }
  return result;
}

function mergeShallowObjectFields(entries: Array<{ value: unknown }>): Record<string, unknown> {
  const combined: Record<string, unknown> = {};
  for (const e of entries) {
    if (!e.value || typeof e.value !== 'object' || Array.isArray(e.value)) continue;
    for (const [k, v] of Object.entries(e.value as Record<string, unknown>)) {
      if (!isMeaningfulValue(combined[k]) && isMeaningfulValue(v)) {
        combined[k] = v;
      } else if (typeof combined[k] === 'number' && combined[k] === 0 && typeof v === 'number' && v > 0) {
        combined[k] = v;
      }
    }
  }
  return combined;
}

function computeMatchedProviderIds(
  candidates: Array<{ providerId: string; profile: Record<string, unknown> }>,
  merged: Record<string, unknown>
): string[] {
  const coreKeys = ['nickname', 'level', 'region', 'rank', 'rankingPoints', 'likes', 'brRank', 'csRank'];
  const matched: string[] = [];
  for (const c of candidates) {
    const compared = coreKeys.filter((k) => isMeaningfulValue(c.profile[k]) && isMeaningfulValue(merged[k]));
    if (compared.length === 0) {
      // Partial provider contributed unique valid fields that exist in final profile
      const contributed = Object.keys(c.profile).some(
        (k) =>
          k !== 'uid' &&
          k !== 'dataSource' &&
          isMeaningfulValue(c.profile[k]) &&
          serializeConflictKey(c.profile[k]) === serializeConflictKey(merged[k])
      );
      if (contributed) matched.push(c.providerId);
      continue;
    }
    const exactMatches = compared.filter(
      (k) => serializeConflictKey(c.profile[k]) === serializeConflictKey(merged[k])
    ).length;
    if (exactMatches >= Math.ceil(compared.length / 2)) {
      matched.push(c.providerId);
    }
  }
  return matched;
}

/**
 * Merges multiple validated provider results into one unified FreeFireAccountProfile
 * without overwriting valid data with empty values or fabricating missing fields.
 * Equal-peer: ZERO hardcoded priority for any provider.
 */
export function mergeProviderResults(
  expectedUid: string,
  requestedRegion: ApiRegionCode,
  envelopes: RawProviderResultEnvelope[],
  failures: AggregatedLookupMeta['providersFailed'] = []
): {
  profile: Partial<FreeFireAccountProfile>;
  meta: AggregatedLookupMeta;
} {
  const candidates: NormalizedProviderCandidate[] = [];
  for (const env of envelopes) {
    const normalized = normalizeProviderResponse(env.data);
    const check = validateProviderData(normalized, expectedUid);
    if (!check.valid) continue;
    candidates.push({
      providerId: env.providerId,
      providerName: env.providerName,
      regionSent: env.regionSent,
      httpStatus: env.httpStatus,
      latencyMs: env.latencyMs,
      fetchedAt: env.fetchedAt || new Date().toISOString(),
      reliabilityWeight: env.reliabilityWeight ?? 1,
      profile: normalized,
    });
  }

  const allKeys = new Set<string>();
  for (const c of candidates) {
    for (const k of Object.keys(c.profile)) {
      allKeys.add(k);
    }
  }

  const merged: Record<string, unknown> = {
    uid: expectedUid,
  };
  const fieldAssignments: Record<string, ProviderFieldSource> = {};
  const conflictsResolved: ProviderFieldConflict[] = [];

  for (const key of allKeys) {
    // Never treat providerName as a conflicted player data field
    if (key === 'providerName' || key === 'providerStatus' || key === 'providerDiagnostics') continue;

    const entries = candidates
      .filter((c) => key in c.profile)
      .map((c) => ({
        providerId: c.providerId,
        providerName: c.providerName,
        value: (c.profile as Record<string, unknown>)[key],
        fetchedAt: c.fetchedAt,
        reliabilityWeight: c.reliabilityWeight,
        latencyMs: c.latencyMs,
      }))
      .filter((e) => isMeaningfulValue(e.value));

    if (entries.length === 0) continue;

    // Combine extraFields maps cleanly across all providers
    if (key === 'extraFields') {
      const combinedExtra = mergeShallowObjectFields(entries);
      if (Object.keys(combinedExtra).length > 0) {
        merged[key] = combinedExtra;
        fieldAssignments[key] = {
          providerId: entries[0].providerId,
          providerName: entries[0].providerName,
          fetchedAt: entries[0].fetchedAt,
          latencyMs: entries[0].latencyMs,
        };
      }
      continue;
    }

    // Combine array fields (badges, equippedItems, emotes, decorations, arrivalAnimations) without duplicates
    if (
      key === 'badges' ||
      key === 'equippedItems' ||
      key === 'emotes' ||
      key === 'decorations' ||
      key === 'arrivalAnimations'
    ) {
      const combinedArr = mergeArrayByKey(entries, (rec) => {
        const rawId = rec.id ?? rec.itemId ?? rec.badgeId ?? rec.name ?? '';
        return String(rawId).trim().toLowerCase();
      });
      if (combinedArr.length > 0) {
        merged[key] = combinedArr;
        fieldAssignments[key] = {
          providerId: entries[0].providerId,
          providerName: entries[0].providerName,
          fetchedAt: entries[0].fetchedAt,
          latencyMs: entries[0].latencyMs,
        };
      }
      continue;
    }

    // Combine nested object stats (brStats, passes, accountAge) cleanly
    if (key === 'brStats' || key === 'passes' || key === 'accountAge') {
      const combinedObj = mergeShallowObjectFields(entries);
      if (Object.keys(combinedObj).length > 0) {
        merged[key] = combinedObj;
        fieldAssignments[key] = {
          providerId: entries[0].providerId,
          providerName: entries[0].providerName,
          fetchedAt: entries[0].fetchedAt,
          latencyMs: entries[0].latencyMs,
        };
      }
      continue;
    }

    const { chosen, conflict } = resolveFieldConflicts(key, entries);
    merged[key] = chosen.value;
    fieldAssignments[key] = {
      providerId: chosen.providerId,
      providerName: chosen.providerName,
      fetchedAt: chosen.fetchedAt,
      latencyMs: entries.find((e) => e.providerId === chosen.providerId)?.latencyMs,
    };
    if (conflict) conflictsResolved.push(conflict);
  }

  const matchedProviderIds = computeMatchedProviderIds(
    candidates.map((c) => ({
      providerId: c.providerId,
      profile: c.profile as Record<string, unknown>,
    })),
    merged
  );

  const confidence = calculateDataConfidence(
    merged as Partial<FreeFireAccountProfile>,
    candidates.length,
    candidates.length + failures.length,
    conflictsResolved.length
  );

  merged.confidenceScore = confidence.score;
  merged.confidenceLevel = confidence.level;
  merged.providersMatchedCount = matchedProviderIds.length;

  const meta: AggregatedLookupMeta = {
    aggregationMode: 'parallel_aggregate',
    requestedRegion,
    providersAttempted: candidates.length + failures.length,
    providersSucceeded: candidates.map((c) => ({
      providerId: c.providerId,
      providerName: c.providerName,
      regionSent: c.regionSent,
      latencyMs: c.latencyMs,
      httpStatus: c.httpStatus,
    })),
    providersFailed: failures.map((f) => ({
      ...f,
      error: sanitizeProviderErrorText(f.error),
    })),
    matchedProviderIds,
    fieldSources: trackDataSources(fieldAssignments),
    conflictsResolved,
    confidenceScore: confidence.score,
    confidenceLevel: confidence.level,
    aggregatedAt: new Date().toISOString(),
  };

  return {
    profile: merged as Partial<FreeFireAccountProfile>,
    meta,
  };
}

function withPerProviderTimeout<T>(
  work: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  parentSignal?: AbortSignal
): Promise<T> {
  const controller = new AbortController();
  const onParentAbort = () => controller.abort();
  if (parentSignal) {
    if (parentSignal.aborted) {
      controller.abort();
    } else {
      parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }
  }
  const timer = setTimeout(() => {
    controller.abort();
  }, Math.max(200, timeoutMs));

  const timeoutPromise = new Promise<never>((_, reject) => {
    controller.signal.addEventListener(
      'abort',
      () => {
        const err = new Error(`Provider request aborted or timed out after ${timeoutMs}ms`);
        err.name = 'AbortError';
        reject(err);
      },
      { once: true }
    );
  });

  return Promise.race([work(controller.signal), timeoutPromise]).finally(() => {
    clearTimeout(timer);
    if (parentSignal) parentSignal.removeEventListener('abort', onParentAbort);
  });
}

function computeEqualPeerReliabilityWeight(provider: {
  lastStatus?: string;
  successCount?: number;
  failedCount?: number;
}): number {
  const ok = Number(provider.successCount ?? 0);
  const fail = Number(provider.failedCount ?? 0);
  const total = ok + fail;
  if (total >= 3) {
    const ratio = ok / total;
    return Number((1 + ratio).toFixed(2));
  }
  return provider.lastStatus === 'ok' ? 1.5 : 1;
}

/**
 * Executes ALL enabled & compatible providers concurrently via Promise.allSettled.
 * - ZERO primary/backup priority: every enabled compatible provider is an equal peer.
 * - Emits `onPartialResult` IMMEDIATELY as soon as the first valid response arrives,
 *   then re-emits progressively as remaining providers complete in parallel.
 * - Applies independent per-provider AbortController timeouts and an aggregation window timeout.
 */
export async function aggregateFreeFireProviders(params: {
  uid: string;
  region: ApiRegionCode;
  providers: StoredApiProviderConfig[];
  timeoutMs?: number;
  windowTimeoutMs?: number;
  onPartialResult?: (
    profile: Partial<FreeFireAccountProfile>,
    meta: AggregatedLookupMeta,
    isInitial: boolean
  ) => void;
  executeOne: (
    provider: StoredApiProviderConfig,
    regionToSend: ApiRegionCode | null,
    signal: AbortSignal
  ) => Promise<
    | {
        ok: true;
        data: Partial<FreeFireAccountProfile> | Record<string, unknown>;
        httpStatus: number;
        latencyMs: number;
      }
    | {
        ok: false;
        errorCode: string;
        httpStatus: number;
        latencyMs: number;
        error: string;
      }
  >;
}): Promise<{
  ok: boolean;
  profile: Partial<FreeFireAccountProfile> | null;
  meta: AggregatedLookupMeta;
  error?: string;
}> {
  const enabledProviders = params.providers.filter((p) => p.enabled !== false && p.status === 'active');
  const failures: AggregatedLookupMeta['providersFailed'] = [];
  const successes: RawProviderResultEnvelope[] = [];
  let emittedInitial = false;
  let lastEmittedFingerprint = '';

  const windowController = new AbortController();
  const windowTimeoutMs =
    params.windowTimeoutMs && params.windowTimeoutMs > 0
      ? params.windowTimeoutMs
      : 0;
  const windowTimer =
    windowTimeoutMs > 0
      ? setTimeout(() => windowController.abort(), windowTimeoutMs)
      : null;

  const taskPromises: Array<Promise<void>> = [];

  for (const prov of enabledProviders) {
    const regionRes = resolveProviderRegionForRequest(params.region, prov);
    if (!regionRes.compatible) {
      failures.push({
        providerId: prov.id,
        providerName: prov.name,
        regionSent: params.region,
        errorCode: 'REGION_UNSUPPORTED',
        httpStatus: 0,
        latencyMs: 0,
        error: regionRes.reason || `Region ${params.region} unsupported`,
      });
      continue;
    }

    const regionSent = regionRes.regionToSend || 'AUTO_OMITTED';
    const perProviderTimeout =
      params.timeoutMs ?? (Number(prov.timeoutMs) > 0 ? Number(prov.timeoutMs) : 8000);
    const taskStartedAt = Date.now();

    const taskPromise = withPerProviderTimeout(
      (sig) => params.executeOne(prov, regionRes.regionToSend, sig),
      perProviderTimeout,
      windowController.signal
    )
      .then((val) => {
        if (val.ok) {
          const normalized = normalizeProviderResponse(val.data);
          const validCheck = validateProviderData(normalized, params.uid);
          if (!validCheck.valid) {
            failures.push({
              providerId: prov.id,
              providerName: prov.name,
              regionSent,
              errorCode: 'INVALID_RESPONSE',
              httpStatus: val.httpStatus,
              latencyMs: val.latencyMs ?? Math.max(1, Date.now() - taskStartedAt),
              error: validCheck.reason || 'Response failed content validation',
            });
            return;
          }

          successes.push({
            providerId: prov.id,
            providerName: prov.name,
            regionSent,
            httpStatus: val.httpStatus,
            latencyMs: val.latencyMs ?? Math.max(1, Date.now() - taskStartedAt),
            fetchedAt: new Date().toISOString(),
            reliabilityWeight: computeEqualPeerReliabilityWeight(prov),
            data: val.data,
          });

          if (params.onPartialResult) {
            const partialMerged = mergeProviderResults(params.uid, params.region, successes, failures);
            const fp = JSON.stringify({
              p: partialMerged.profile,
              c: partialMerged.meta.confidenceScore,
            });
            if (!emittedInitial || fp !== lastEmittedFingerprint) {
              const isInitial = !emittedInitial;
              emittedInitial = true;
              lastEmittedFingerprint = fp;
              params.onPartialResult(
                { ...partialMerged.profile, isPartial: successes.length < taskPromises.length },
                partialMerged.meta,
                isInitial
              );
            }
          }
        } else {
          failures.push({
            providerId: prov.id,
            providerName: prov.name,
            regionSent,
            errorCode: val.errorCode,
            httpStatus: val.httpStatus,
            latencyMs: val.latencyMs ?? Math.max(1, Date.now() - taskStartedAt),
            error: sanitizeProviderErrorText(val.error),
          });
        }
      })
      .catch((err: unknown) => {
        const isAbort = (err as { name?: string })?.name === 'AbortError';
        failures.push({
          providerId: prov.id,
          providerName: prov.name,
          regionSent,
          errorCode: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
          httpStatus: isAbort ? 504 : 0,
          latencyMs: Math.max(1, Date.now() - taskStartedAt),
          error: sanitizeProviderErrorText(
            err instanceof Error ? err.message : String(err)
          ),
        });
      });

    taskPromises.push(taskPromise);
  }

  await Promise.allSettled(taskPromises);
  if (windowTimer) clearTimeout(windowTimer);

  if (successes.length === 0) {
    return {
      ok: false,
      profile: null,
      error:
        failures.length > 0
          ? `All ${failures.length} compatible provider(s) failed to return valid account data.`
          : 'No enabled API providers are available for this region.',
      meta: {
        aggregationMode: 'parallel_aggregate',
        requestedRegion: params.region,
        providersAttempted: failures.length,
        providersSucceeded: [],
        providersFailed: failures,
        matchedProviderIds: [],
        fieldSources: {},
        conflictsResolved: [],
        confidenceScore: 0,
        confidenceLevel: 'low',
        aggregatedAt: new Date().toISOString(),
      },
    };
  }

  const merged = mergeProviderResults(params.uid, params.region, successes, failures);
  return {
    ok: true,
    profile: { ...merged.profile, isPartial: false },
    meta: merged.meta,
  };
}

// ==================================================
// PUBG PARALLEL SMART AGGREGATOR (ISOLATED FROM FF)
// ==================================================

export interface RawPubgProviderResultEnvelope {
  providerId: string;
  providerName: string;
  regionSent: string;
  httpStatus: number;
  latencyMs: number;
  fetchedAt: string;
  reliabilityWeight?: number;
  data: Partial<PubgAccountProfile>;
}

export function validatePubgProviderData(
  candidate: Partial<PubgAccountProfile>,
  expectedUid?: string
): { valid: boolean; reason?: string } {
  if (!candidate || typeof candidate !== 'object') {
    return { valid: false, reason: 'Empty PUBG payload object' };
  }
  const returnedId = candidate.uid || candidate.playerId;
  if (expectedUid && returnedId && String(returnedId).trim() !== expectedUid) {
    return { valid: false, reason: `PUBG UID mismatch (expected ${expectedUid}, got ${returnedId})` };
  }
  if (typeof candidate.level === 'number' && (candidate.level < 0 || candidate.level > 200)) {
    return { valid: false, reason: `Implausible PUBG level (${candidate.level})` };
  }
  const nickIsUidStub =
    Boolean(expectedUid) &&
    typeof candidate.nickname === 'string' &&
    candidate.nickname.trim() === expectedUid &&
    !(typeof candidate.level === 'number' && candidate.level > 0) &&
    !isMeaningfulValue(candidate.rank) &&
    !candidate.clan &&
    !candidate.statistics;
  if (nickIsUidStub) {
    return { valid: false, reason: 'Fabricated PUBG UID stub without player metadata' };
  }
  const hasAny =
    isMeaningfulValue(candidate.nickname) ||
    (typeof candidate.level === 'number' && candidate.level > 0) ||
    isMeaningfulValue(candidate.rank) ||
    (typeof candidate.rankingPoints === 'number' && candidate.rankingPoints > 0) ||
    isMeaningfulValue(candidate.region) ||
    isMeaningfulValue(candidate.avatarUrl) ||
    (candidate.clan && Object.values(candidate.clan).some(isMeaningfulValue)) ||
    (candidate.statistics && Object.values(candidate.statistics).some(isMeaningfulValue));

  if (!hasAny) {
    return { valid: false, reason: 'No meaningful PUBG player fields returned' };
  }
  return { valid: true };
}

function calculatePubgConfidence(
  merged: Partial<PubgAccountProfile>,
  succeededCount: number,
  attemptedCount: number,
  conflictsCount: number
): { score: number; level: 'high' | 'medium' | 'low' } {
  const checks = [
    isMeaningfulValue(merged.nickname),
    isMeaningfulValue(merged.level),
    isMeaningfulValue(merged.rank),
    isMeaningfulValue(merged.rankingPoints),
    isMeaningfulValue(merged.region),
    isMeaningfulValue(merged.avatarUrl),
    Boolean(merged.clan && Object.values(merged.clan).some(isMeaningfulValue)),
    Boolean(merged.statistics && Object.values(merged.statistics).some(isMeaningfulValue)),
  ];
  const completeness = (checks.filter(Boolean).length / checks.length) * 60;
  const corroboration = succeededCount >= 2 ? 25 : succeededCount === 1 ? 15 : 0;
  const availability = (attemptedCount > 0 ? succeededCount / attemptedCount : 0) * 15;
  const penalty = Math.min(12, conflictsCount * 3);
  const score = Math.max(0, Math.min(100, Math.round(completeness + corroboration + availability - penalty)));
  const level = score >= 75 ? 'high' : score >= 45 ? 'medium' : 'low';
  return { score, level };
}

export function mergePubgProviderResults(
  expectedUid: string,
  requestedRegion: PubgRegionCode,
  envelopes: RawPubgProviderResultEnvelope[],
  failures: AggregatedLookupMeta['providersFailed'] = []
): {
  profile: PubgAccountProfile;
  meta: AggregatedLookupMeta;
} {
  const validEnvelopes: RawPubgProviderResultEnvelope[] = [];
  for (const env of envelopes) {
    const check = validatePubgProviderData(env.data, expectedUid);
    if (!check.valid) continue;
    validEnvelopes.push({
      ...env,
      reliabilityWeight: env.reliabilityWeight ?? 1,
      fetchedAt: env.fetchedAt || new Date().toISOString(),
    });
  }

  const merged: Record<string, unknown> = {
    game: 'pubg',
    uid: expectedUid,
    playerId: expectedUid,
    cached: false,
    dataSource: 'live-api',
    checkedAt: new Date().toISOString(),
  };
  const fieldAssignments: Record<string, ProviderFieldSource> = {};
  const conflictsResolved: ProviderFieldConflict[] = [];

  const scalarKeys: Array<keyof PubgAccountProfile> = [
    'nickname',
    'level',
    'rank',
    'rankingPoints',
    'region',
    'avatarUrl',
  ];

  for (const key of scalarKeys) {
    const entries = validEnvelopes
      .map((env) => ({
        providerId: env.providerId,
        providerName: env.providerName,
        value: env.data[key],
        fetchedAt: env.fetchedAt,
        reliabilityWeight: env.reliabilityWeight ?? 1,
        latencyMs: env.latencyMs,
      }))
      .filter((e) => isMeaningfulValue(e.value));
    if (entries.length === 0) continue;
    const { chosen, conflict } = resolveFieldConflicts(key, entries);
    merged[key] = chosen.value;
    fieldAssignments[key] = {
      providerId: chosen.providerId,
      providerName: chosen.providerName,
      fetchedAt: chosen.fetchedAt,
      latencyMs: entries.find((e) => e.providerId === chosen.providerId)?.latencyMs,
    };
    if (conflict) conflictsResolved.push(conflict);
  }

  // Merge clan & statistics field-by-field across all responding PUBG providers
  for (const objKey of ['clan', 'statistics'] as const) {
    const entries = validEnvelopes
      .filter((env) => env.data[objKey] && typeof env.data[objKey] === 'object')
      .map((env) => ({
        providerId: env.providerId,
        providerName: env.providerName,
        value: env.data[objKey],
        fetchedAt: env.fetchedAt,
        latencyMs: env.latencyMs,
      }));
    if (entries.length > 0) {
      const combined = mergeShallowObjectFields(entries);
      if (Object.keys(combined).length > 0) {
        merged[objKey] = combined;
        fieldAssignments[objKey] = {
          providerId: entries[0].providerId,
          providerName: entries[0].providerName,
          fetchedAt: entries[0].fetchedAt,
          latencyMs: entries[0].latencyMs,
        };
      }
    }
  }

  const matchedProviderIds = computeMatchedProviderIds(
    validEnvelopes.map((e) => ({
      providerId: e.providerId,
      profile: e.data as Record<string, unknown>,
    })),
    merged
  );

  const confidence = calculatePubgConfidence(
    merged as Partial<PubgAccountProfile>,
    validEnvelopes.length,
    validEnvelopes.length + failures.length,
    conflictsResolved.length
  );

  merged.providerName =
    validEnvelopes.length > 1
      ? `Aggregated (${validEnvelopes.length})`
      : validEnvelopes[0]?.providerName || 'PUBG API';
  merged.confidenceScore = confidence.score;
  merged.confidenceLevel = confidence.level;
  merged.providersMatchedCount = matchedProviderIds.length;
  merged.fieldSources = trackDataSources(fieldAssignments);

  return {
    profile: merged as unknown as PubgAccountProfile,
    meta: {
      aggregationMode: 'parallel_aggregate',
      requestedRegion,
      providersAttempted: validEnvelopes.length + failures.length,
      providersSucceeded: validEnvelopes.map((e) => ({
        providerId: e.providerId,
        providerName: e.providerName,
        regionSent: e.regionSent,
        latencyMs: e.latencyMs,
        httpStatus: e.httpStatus,
      })),
      providersFailed: failures.map((f) => ({
        ...f,
        error: sanitizeProviderErrorText(f.error),
      })),
      matchedProviderIds,
      fieldSources: trackDataSources(fieldAssignments),
      conflictsResolved,
      confidenceScore: confidence.score,
      confidenceLevel: confidence.level,
      aggregatedAt: new Date().toISOString(),
    },
  };
}

export async function aggregatePubgProviders(params: {
  uid: string;
  region: PubgRegionCode;
  providers: StoredPubgProviderConfig[];
  timeoutMs?: number;
  windowTimeoutMs?: number;
  onPartialResult?: (
    profile: PubgAccountProfile,
    meta: AggregatedLookupMeta,
    isInitial: boolean
  ) => void;
  executeOne: (
    provider: StoredPubgProviderConfig,
    signal: AbortSignal
  ) => Promise<
    | {
        ok: true;
        profile: PubgAccountProfile;
        httpStatus: number;
        latencyMs: number;
      }
    | {
        ok: false;
        status: number;
        httpStatus: number;
        latencyMs: number;
        error: string;
        diagnosticDetail?: string;
      }
  >;
}): Promise<{
  ok: boolean;
  profile: PubgAccountProfile | null;
  meta: AggregatedLookupMeta;
  error?: string;
  status?: number;
}> {
  const enabledProviders = params.providers.filter(
    (p) => p.enabled !== false && p.status === 'active'
  );
  const failures: AggregatedLookupMeta['providersFailed'] = [];
  const successes: RawPubgProviderResultEnvelope[] = [];
  let emittedInitial = false;
  let lastFp = '';

  const windowController = new AbortController();
  const windowTimer =
    params.windowTimeoutMs && params.windowTimeoutMs > 0
      ? setTimeout(() => windowController.abort(), params.windowTimeoutMs)
      : null;

  const taskPromises: Array<Promise<void>> = [];

  for (const prov of enabledProviders) {
    const regions = prov.supportedRegions || ['AUTO'];
    const supportsRegion =
      params.region === 'AUTO' ||
      regions.includes('AUTO') ||
      regions.includes('GLOBAL') ||
      regions.includes(params.region);
    if (!supportsRegion) {
      failures.push({
        providerId: prov.id,
        providerName: prov.name,
        regionSent: params.region,
        errorCode: 'REGION_UNSUPPORTED',
        httpStatus: 0,
        latencyMs: 0,
        error: `PUBG provider does not support region ${params.region}`,
      });
      continue;
    }

    const perTimeout = params.timeoutMs ?? (Number(prov.timeoutMs) > 0 ? Number(prov.timeoutMs) : 8000);
    const startedAt = Date.now();

    const p = withPerProviderTimeout(
      (sig) => params.executeOne(prov, sig),
      perTimeout,
      windowController.signal
    )
      .then((res) => {
        if (res.ok) {
          const check = validatePubgProviderData(res.profile, params.uid);
          if (!check.valid) {
            failures.push({
              providerId: prov.id,
              providerName: prov.name,
              regionSent: params.region,
              errorCode: 'INVALID_RESPONSE',
              httpStatus: res.httpStatus,
              latencyMs: res.latencyMs ?? Math.max(1, Date.now() - startedAt),
              error: check.reason || 'PUBG response failed validation',
            });
            return;
          }
          successes.push({
            providerId: prov.id,
            providerName: prov.name,
            regionSent: params.region,
            httpStatus: res.httpStatus,
            latencyMs: res.latencyMs ?? Math.max(1, Date.now() - startedAt),
            fetchedAt: new Date().toISOString(),
            reliabilityWeight: computeEqualPeerReliabilityWeight(prov),
            data: res.profile,
          });
          if (params.onPartialResult) {
            const partial = mergePubgProviderResults(params.uid, params.region, successes, failures);
            const fp = JSON.stringify({
              p: partial.profile,
              c: partial.meta.confidenceScore,
            });
            if (!emittedInitial || fp !== lastFp) {
              const isInitial = !emittedInitial;
              emittedInitial = true;
              lastFp = fp;
              params.onPartialResult(
                { ...partial.profile, isPartial: successes.length < taskPromises.length },
                partial.meta,
                isInitial
              );
            }
          }
        } else {
          failures.push({
            providerId: prov.id,
            providerName: prov.name,
            regionSent: params.region,
            errorCode: res.status === 404 ? 'ACCOUNT_NOT_FOUND' : res.status === 504 ? 'TIMEOUT' : 'PROVIDER_UNAVAILABLE',
            httpStatus: res.httpStatus || res.status,
            latencyMs: res.latencyMs ?? Math.max(1, Date.now() - startedAt),
            error: sanitizeProviderErrorText(res.error),
          });
        }
      })
      .catch((err: unknown) => {
        const isAbort = (err as { name?: string })?.name === 'AbortError';
        failures.push({
          providerId: prov.id,
          providerName: prov.name,
          regionSent: params.region,
          errorCode: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
          httpStatus: isAbort ? 504 : 0,
          latencyMs: Math.max(1, Date.now() - startedAt),
          error: sanitizeProviderErrorText(err instanceof Error ? err.message : String(err)),
        });
      });

    taskPromises.push(p);
  }

  await Promise.allSettled(taskPromises);
  if (windowTimer) clearTimeout(windowTimer);

  if (successes.length === 0) {
    const all404 = failures.length > 0 && failures.every((f) => f.errorCode === 'ACCOUNT_NOT_FOUND');
    const allTimeout = failures.length > 0 && failures.every((f) => f.errorCode === 'TIMEOUT');
    const all429 = failures.length > 0 && failures.every((f) => f.httpStatus === 429);
    return {
      ok: false,
      profile: null,
      status: all404 ? 404 : all429 ? 429 : allTimeout ? 504 : 503,
      error: all404
        ? 'لم يتم العثور على حساب PUBG Mobile بهذا المعرّف.'
        : all429
        ? 'تم تجاوز حد الطلبات المؤقت لمزود PUBG. يرجى الانتظار قليلاً.'
        : failures.length > 0
        ? `تعذر الحصول على بيانات PUBG من جميع المزودين المتاحين (${failures.length}).`
        : 'لا يوجد مزود PUBG API مُفعّل حالياً في لوحة الإدارة.',
      meta: {
        aggregationMode: 'parallel_aggregate',
        requestedRegion: params.region,
        providersAttempted: failures.length,
        providersSucceeded: [],
        providersFailed: failures,
        matchedProviderIds: [],
        fieldSources: {},
        conflictsResolved: [],
        confidenceScore: 0,
        confidenceLevel: 'low',
        aggregatedAt: new Date().toISOString(),
      },
    };
  }

  const final = mergePubgProviderResults(params.uid, params.region, successes, failures);
  return {
    ok: true,
    profile: { ...final.profile, isPartial: false },
    meta: final.meta,
  };
}
