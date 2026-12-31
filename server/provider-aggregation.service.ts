import type {
  AggregatedLookupMeta,
  ApiRegionCode,
  FreeFireAccountProfile,
  ProviderFieldConflict,
  ProviderFieldSource,
} from '../src/types/krypton.ts';
import type { StoredApiProviderConfig } from './store.ts';
import { sanitizeProviderErrorText } from './providers/adapter.ts';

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

function pickString(obj: Record<string, unknown>, paths: string[]): string | undefined {
  for (const p of paths) {
    const v = readPath(obj, p);
    if (typeof v === 'string' && isMeaningfulValue(v)) return v.trim();
    if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  }
  return undefined;
}

function pickNumber(obj: Record<string, unknown>, paths: string[]): number | undefined {
  for (const p of paths) {
    const v = readPath(obj, p);
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (typeof v === 'string' && v.trim() !== '') {
      const parsed = Number(v.trim());
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return undefined;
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
    'basicInfo.accountId',
    'player.uid',
    'data.player.uid',
    'id',
  ]);
  if (uid && /^\d{5,14}$/.test(uid)) out.uid = uid;

  const nickname = pickString(obj, [
    'nickname',
    'external_name',
    'player_name',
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
    'basicInfo.liked',
    'basicInfo.likes',
    'player.likes',
    'data.player.likes',
  ]);
  if (likes !== undefined && likes >= 0) out.likes = Math.round(likes);

  const region = pickString(obj, [
    'region',
    'player_region',
    'server',
    'basicInfo.region',
    'player.region',
    'data.player.region',
  ]);
  if (region) out.region = region.toUpperCase() as FreeFireAccountProfile['region'];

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

  const avatarUrl = pickString(obj, ['avatarUrl', 'avatar', 'profilePic']);
  if (avatarUrl && /^https?:\/\//i.test(avatarUrl)) out.avatarUrl = avatarUrl;

  const bannerUrl = pickString(obj, ['bannerUrl', 'banner']);
  if (bannerUrl && /^https?:\/\//i.test(bannerUrl)) out.bannerUrl = bannerUrl;

  const accountCreatedAt = pickString(obj, [
    'accountCreatedAt',
    'createdAt',
    'createAt',
    'basicInfo.createAt',
    'player.createdAt',
    'data.player.createdAt',
  ]);
  if (accountCreatedAt) out.accountCreatedAt = accountCreatedAt;

  const lastLogin = pickString(obj, [
    'lastLogin',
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
  const primeBannerUrl = pickString(obj, [
    'primeBannerUrl',
    'prime_banner_url',
    'prime_banner',
    'primeBanner',
    'player.primeBannerUrl',
    'data.player.primeBannerUrl',
  ]);
  if (
    primeBannerUrl &&
    (/^https?:\/\//i.test(primeBannerUrl) || primeBannerUrl.startsWith('/api/freefire/image?'))
  ) {
    out.primeBannerUrl = primeBannerUrl;
  }
  if (typeof obj.booyahPassBadges === 'number' && Number.isFinite(obj.booyahPassBadges)) {
    out.booyahPassBadges = obj.booyahPassBadges;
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

  const nickIsUidStub =
    Boolean(expectedUid) &&
    typeof candidate.nickname === 'string' &&
    candidate.nickname.trim() === expectedUid &&
    !(typeof candidate.level === 'number' && candidate.level > 0) &&
    !(typeof candidate.likes === 'number' && candidate.likes > 0) &&
    !isMeaningfulValue(candidate.brRank) &&
    !isMeaningfulValue(candidate.guildName);

  if (nickIsUidStub) {
    return { valid: false, reason: 'Fabricated UID stub without real player metadata' };
  }

  const hasIdentity =
    isMeaningfulValue(candidate.nickname) ||
    (typeof candidate.level === 'number' && candidate.level > 0) ||
    (typeof candidate.likes === 'number' && candidate.likes > 0) ||
    isMeaningfulValue(candidate.brRank) ||
    isMeaningfulValue(candidate.csRank) ||
    isMeaningfulValue(candidate.signature) ||
    isMeaningfulValue(candidate.accountCreatedAt) ||
    isMeaningfulValue(candidate.guildName);

  if (!hasIdentity) {
    return { valid: false, reason: 'No meaningful player fields returned' };
  }

  if (expectedUid && candidate.uid && candidate.uid !== expectedUid) {
    return { valid: false, reason: `UID mismatch (expected ${expectedUid}, got ${candidate.uid})` };
  }

  return { valid: true };
}

/**
 * Resolves conflicts between two meaningful values for the same field using a deterministic policy:
 * 1. Prefer strictly non-zero positive numbers over 0.
 * 2. Prefer higher reliabilityWeight when weights differ significantly.
 * 3. Prefer fresher fetchedAt timestamp.
 * 4. Prefer richer (longer) non-placeholder strings on ties.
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

  const sorted = [...meaningful].sort((a, b) => {
    // 1. Positive numeric value beats 0
    if (typeof a.value === 'number' && typeof b.value === 'number') {
      if ((a.value > 0) !== (b.value > 0)) return a.value > 0 ? -1 : 1;
    }
    // 2. Reliability weight
    if (a.reliabilityWeight !== b.reliabilityWeight) {
      return b.reliabilityWeight - a.reliabilityWeight;
    }
    // 3. Freshness timestamp
    const tA = Date.parse(a.fetchedAt) || 0;
    const tB = Date.parse(b.fetchedAt) || 0;
    if (tA !== tB) return tB - tA;
    // 4. Richer string length
    if (typeof a.value === 'string' && typeof b.value === 'string') {
      return b.value.length - a.value.length;
    }
    return 0;
  });

  const winner = sorted[0];
  const distinctValues = new Set(
    meaningful.map((e) => (typeof e.value === 'object' ? JSON.stringify(e.value) : String(e.value)))
  );

  if (distinctValues.size <= 1) {
    return { chosen: winner, conflict: null };
  }

  const discarded = sorted.slice(1).map((e) => ({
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

  const reason =
    typeof winner.value === 'number' && sorted.some((e) => e.value === 0)
      ? 'Preferred non-zero numeric value'
      : winner.reliabilityWeight > sorted[1].reliabilityWeight
      ? `Preferred higher reliability weight (${winner.reliabilityWeight})`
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

/**
 * Merges multiple validated provider results into one unified FreeFireAccountProfile
 * without overwriting valid data with empty values or fabricating missing fields.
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

    // Merge extraFields maps cleanly across providers without losing unique scalar keys
    if (key === 'extraFields') {
      const combinedExtra: Record<string, string | number | boolean> = {};
      for (const e of entries) {
        if (e.value && typeof e.value === 'object' && !Array.isArray(e.value)) {
          for (const [ek, ev] of Object.entries(e.value as Record<string, string | number | boolean>)) {
            if (!(ek in combinedExtra) && isMeaningfulValue(ev)) {
              combinedExtra[ek] = ev;
            }
          }
        }
      }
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

    // Deduplicate arrays (badges/equippedItems) gently by preserving the richest merged set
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

  const confidence = calculateDataConfidence(
    merged as Partial<FreeFireAccountProfile>,
    candidates.length,
    candidates.length + failures.length,
    conflictsResolved.length
  );

  const meta: AggregatedLookupMeta = {
    aggregationMode: 'aggregate',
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

/**
 * Executes multiple provider lookup callbacks in parallel with Promise.allSettled
 * and returns a single aggregated result even when some providers fail or time out.
 */
export async function aggregateFreeFireProviders(params: {
  uid: string;
  region: ApiRegionCode;
  providers: StoredApiProviderConfig[];
  executeOne: (
    provider: StoredApiProviderConfig,
    regionToSend: ApiRegionCode | null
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
  const tasks: Array<{
    provider: StoredApiProviderConfig;
    regionSent: string;
    promise: Promise<Awaited<ReturnType<typeof params.executeOne>>>;
  }> = [];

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
    tasks.push({
      provider: prov,
      regionSent,
      promise: params.executeOne(prov, regionRes.regionToSend),
    });
  }

  const settled = await Promise.allSettled(tasks.map((t) => t.promise));
  const successes: RawProviderResultEnvelope[] = [];

  settled.forEach((outcome, i) => {
    const meta = tasks[i];
    if (outcome.status === 'fulfilled') {
      const val = outcome.value;
      if (val.ok) {
        successes.push({
          providerId: meta.provider.id,
          providerName: meta.provider.name,
          regionSent: meta.regionSent,
          httpStatus: val.httpStatus,
          latencyMs: val.latencyMs,
          fetchedAt: new Date().toISOString(),
          reliabilityWeight: meta.provider.lastStatus === 'ok' ? 2 : 1,
          data: val.data,
        });
      } else {
        failures.push({
          providerId: meta.provider.id,
          providerName: meta.provider.name,
          regionSent: meta.regionSent,
          errorCode: val.errorCode,
          httpStatus: val.httpStatus,
          latencyMs: val.latencyMs,
          error: sanitizeProviderErrorText(val.error),
        });
      }
    } else {
      failures.push({
        providerId: meta.provider.id,
        providerName: meta.provider.name,
        regionSent: meta.regionSent,
        errorCode: 'NETWORK_ERROR',
        httpStatus: 0,
        latencyMs: 0,
        error: sanitizeProviderErrorText(
          outcome.reason instanceof Error ? outcome.reason.message : String(outcome.reason)
        ),
      });
    }
  });

  if (successes.length === 0) {
    return {
      ok: false,
      profile: null,
      error:
        failures.length > 0
          ? `All ${failures.length} compatible provider(s) failed to return valid account data.`
          : 'No enabled API providers are available for this region.',
      meta: {
        aggregationMode: 'aggregate',
        requestedRegion: params.region,
        providersAttempted: failures.length,
        providersSucceeded: [],
        providersFailed: failures,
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
    profile: merged.profile,
    meta: merged.meta,
  };
}
