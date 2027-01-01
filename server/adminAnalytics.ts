import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AccountCheckLog,
  AdminAllowlistEntry,
  AdminAuditLog,
  AdminOverviewData,
  AdminUserSummary,
  AnalyticsSeriesPoint,
  AnalyticsTimeframe,
  AvatarPresetItem,
  AvatarUploadLogEntry,
  BannerPresetItem,
  CmsFaqItem,
  Complaint,
  DnaCardRecord,
  FeatureFlagCategory,
  FeatureFlagConfig,
  FeatureFlagsMap,
  FeatureFlagStatus,
  GalleryMediaItem,
  HumanVerificationSettings,
  MusicTrackId,
  ProfileSystemSettings,
  PubgCheckLog,
  SecuritySettings,
  SystemSettings,
  UserProfileMeta,
  WebsiteContentConfig,
} from '../src/types/krypton.ts';
import {
  DEFAULT_ALERT_MESSAGE,
  DEFAULT_ALERT_TITLE,
  DEFAULT_AVATAR_PRESETS,
  DEFAULT_BANNER_PRESETS,
  DEFAULT_FAQS,
  DEFAULT_FEATURE_FLAGS,
  DEFAULT_GALLERY_ITEMS,
  DEFAULT_PROFILE_SETTINGS,
  DEFAULT_SECURITY_SETTINGS,
  DEFAULT_SYSTEM_SETTINGS,
  DEFAULT_VERIFICATION_SETTINGS,
  DEFAULT_WEBSITE_CONTENT,
  getDb,
  normalizeAdminPermissions,
  saveDb,
  type StoredAdminAllowlistRecord,
  type StoredUserRecord,
} from './store.ts';
import {
  appendAuditLogToSupabase,
  getAppSettingFromSupabase,
  getAppSettingStrictFromSupabase,
  isSupabaseConfigured,
  mergeAppSettingKeyInSupabaseUnlocked,
  persistAppSettingToSupabase,
  prependAppSettingListInSupabaseUnlocked,
  updateAppSettingAtomicallyInSupabaseUnlocked,
  withAppSettingLock,
} from './supabase.ts';
import { getLatestTelemetryForUser } from './clientTelemetry.ts';
import { maskIpAddress } from './security.ts';

export async function recordAuditLog(params: {
  actorUserId: string | null;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  targetEmail?: string | null;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}): Promise<AdminAuditLog> {
  const entry: AdminAuditLog = {
    id: crypto.randomUUID(),
    actorUserId: params.actorUserId,
    actorEmail: params.actorEmail,
    actorRole: params.actorRole,
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId ?? null,
    targetEmail: params.targetEmail ?? null,
    details: params.details ?? {},
    ipAddress: params.ipAddress ?? null,
    createdAt: new Date().toISOString(),
  };

  if (isSupabaseConfigured()) {
    await appendAuditLogToSupabase(entry).catch(() => {});
  } else {
    const db = getDb();
    db.adminAuditLogs.unshift(entry);
    if (db.adminAuditLogs.length > 500) {
      db.adminAuditLogs.length = 500;
    }
    saveDb();
  }
  return entry;
}

export function toPublicAllowlistEntry(
  record: StoredAdminAllowlistRecord
): AdminAllowlistEntry {
  return {
    id: record.id,
    email: record.email,
    adminRole: record.adminRole,
    permissions: normalizeAdminPermissions(record.permissions),
    inviteStatus: record.inviteStatus,
    accountStatus: record.accountStatus,
    invitedByEmail: record.invitedByEmail,
    addedAt: record.addedAt,
    acceptedAt: record.acceptedAt,
    lastLoginAt: record.lastLoginAt,
  };
}

export async function getCmsGallery(): Promise<GalleryMediaItem[]> {
  if (isSupabaseConfigured()) {
    const items = await getAppSettingFromSupabase<GalleryMediaItem[]>(
      'site_gallery',
      DEFAULT_GALLERY_ITEMS
    );
    return Array.isArray(items) && items.length > 0 ? items : DEFAULT_GALLERY_ITEMS;
  }
  const db = getDb();
  return db.siteGallery?.length ? db.siteGallery : DEFAULT_GALLERY_ITEMS;
}

async function persistSettingStrict(key: string, value: unknown): Promise<void> {
  const saved = await persistAppSettingToSupabase(key, value);
  if (!saved.ok) {
    const err = new Error(
      saved.error || `تعذّر حفظ الإعداد (${key}) في قاعدة البيانات.`
    ) as Error & { status?: number };
    err.status = 500;
    throw err;
  }
}

export async function saveCmsGallery(
  items: GalleryMediaItem[]
): Promise<GalleryMediaItem[]> {
  const db = getDb();
  db.siteGallery = items;
  if (isSupabaseConfigured()) {
    await persistSettingStrict('site_gallery', items);
    return items;
  }
  saveDb();
  return items;
}

function isDeprecatedPresetUrl(url: unknown): boolean {
  return typeof url === 'string' && url.includes('/assets/cartoon/');
}

function mergeWithCurrentDefaults<T extends { id: string; url: string }>(
  rawItems: T[] | null | undefined,
  defaults: T[]
): T[] {
  if (!Array.isArray(rawItems) || rawItems.length === 0) return defaults;
  const cleaned = rawItems.filter((item) => item && !isDeprecatedPresetUrl(item.url));
  // If every stored preset was legacy /assets/cartoon/ or none of the new curated presets exist,
  // merge in the new defaults without duplicating IDs.
  if (cleaned.length === 0) return defaults;
  const hasDeprecated = cleaned.length !== rawItems.length;
  if (!hasDeprecated) return cleaned;
  const seenIds = new Set(cleaned.map((item) => item.id));
  const missingDefaults = defaults.filter((d) => !seenIds.has(d.id));
  return [...cleaned, ...missingDefaults];
}

const LEGACY_REPLACED_AVATAR_IDS = new Set([
  'ff_char_1',
  'ff_char_2',
  'ff_char_3',
  'ff_char_4',
  'ff_icon',
  'pubg_icon',
  'pubg_keyart',
]);

export async function getAvatarPresets(): Promise<AvatarPresetItem[]> {
  let raw: AvatarPresetItem[] | undefined;
  if (isSupabaseConfigured()) {
    raw = await getAppSettingFromSupabase<AvatarPresetItem[]>(
      'avatar_presets',
      DEFAULT_AVATAR_PRESETS
    );
  } else {
    const db = getDb();
    raw = db.avatarPresets;
  }
  const withoutLegacyDefaults = Array.isArray(raw)
    ? raw.filter((item) => item && !LEGACY_REPLACED_AVATAR_IDS.has(item.id))
    : raw;
  return mergeWithCurrentDefaults(withoutLegacyDefaults, DEFAULT_AVATAR_PRESETS);
}

export async function saveAvatarPresets(
  items: AvatarPresetItem[]
): Promise<AvatarPresetItem[]> {
  const db = getDb();
  db.avatarPresets = items;
  if (isSupabaseConfigured()) {
    await persistSettingStrict('avatar_presets', items);
    return items;
  }
  saveDb();
  return items;
}

const TEMPORARY_PROFILE_ONLY_BANNER_IDS = new Set([
  'pubg-banner-lion',
  'pubg-banner-collab',
  'pubg-banner-helmet',
  'anime-banner-itachi',
  'anime-banner-gojo',
  'anime-banner-minato',
]);

export async function getBannerPresets(): Promise<BannerPresetItem[]> {
  let raw: BannerPresetItem[] | undefined;
  if (isSupabaseConfigured()) {
    raw = await getAppSettingFromSupabase<BannerPresetItem[]>(
      'banner_presets',
      DEFAULT_BANNER_PRESETS
    );
  } else {
    const db = getDb();
    raw = db.bannerPresets;
  }
  const withoutProfileOnly = Array.isArray(raw)
    ? raw.filter((item) => item && !TEMPORARY_PROFILE_ONLY_BANNER_IDS.has(item.id))
    : raw;
  const merged = mergeWithCurrentDefaults(withoutProfileOnly, DEFAULT_BANNER_PRESETS);
  if (
    Array.isArray(withoutProfileOnly) &&
    withoutProfileOnly.length > 0 &&
    !merged.some((item) => item.category === 'krypton') &&
    merged.some((item) => item.id === 'ff-banner-hero')
  ) {
    const kryptonDefaults = DEFAULT_BANNER_PRESETS.filter((item) => item.category === 'krypton');
    return [...kryptonDefaults, ...merged];
  }
  return merged;
}

export async function saveBannerPresets(
  items: BannerPresetItem[]
): Promise<BannerPresetItem[]> {
  const db = getDb();
  db.bannerPresets = items;
  if (isSupabaseConfigured()) {
    await persistSettingStrict('banner_presets', items);
    return items;
  }
  saveDb();
  return items;
}

function normalizeDefaultAvatarUrl(url: string | undefined): string {
  if (
    !url ||
    url.includes('/assets/cartoon/') ||
    url === '/assets/freefire/ff_char_1.png'
  ) {
    return DEFAULT_PROFILE_SETTINGS.defaultAvatarUrl;
  }
  return url;
}

export async function getProfileSettings(): Promise<ProfileSystemSettings> {
  if (isSupabaseConfigured()) {
    const raw = await getAppSettingFromSupabase<Partial<ProfileSystemSettings>>(
      'profile_settings_config',
      DEFAULT_PROFILE_SETTINGS
    );
    return {
      ...DEFAULT_PROFILE_SETTINGS,
      ...(raw || {}),
      defaultAvatarUrl: normalizeDefaultAvatarUrl(raw?.defaultAvatarUrl),
      maxAvatarSizeMb: Math.min(5, Math.max(1, Number(raw?.maxAvatarSizeMb) || DEFAULT_PROFILE_SETTINGS.maxAvatarSizeMb)),
      maxBannerSizeMb: Math.min(5, Math.max(1, Number(raw?.maxBannerSizeMb) || DEFAULT_PROFILE_SETTINGS.maxBannerSizeMb)),
    };
  }
  const raw = getDb().profileSettings;
  return {
    ...DEFAULT_PROFILE_SETTINGS,
    ...(raw || {}),
    defaultAvatarUrl: normalizeDefaultAvatarUrl(raw?.defaultAvatarUrl),
    maxAvatarSizeMb: Math.min(5, Math.max(1, Number(raw?.maxAvatarSizeMb) || DEFAULT_PROFILE_SETTINGS.maxAvatarSizeMb)),
    maxBannerSizeMb: Math.min(5, Math.max(1, Number(raw?.maxBannerSizeMb) || DEFAULT_PROFILE_SETTINGS.maxBannerSizeMb)),
  };
}

export async function saveProfileSettings(
  settings: Partial<ProfileSystemSettings>
): Promise<ProfileSystemSettings> {
  return withAppSettingLock('profile_settings_config', async () => {
    const normalizeMerged = (current: ProfileSystemSettings): ProfileSystemSettings => ({
      ...current,
      ...settings,
      defaultAvatarUrl: normalizeDefaultAvatarUrl(
        settings.defaultAvatarUrl ?? current.defaultAvatarUrl
      ),
      maxAvatarSizeMb: Math.min(
        5,
        Math.max(1, Number(settings.maxAvatarSizeMb ?? current.maxAvatarSizeMb) || 3)
      ),
      maxBannerSizeMb: Math.min(
        5,
        Math.max(1, Number(settings.maxBannerSizeMb ?? current.maxBannerSizeMb) || 4)
      ),
    });

    if (isSupabaseConfigured()) {
      const res = await updateAppSettingAtomicallyInSupabaseUnlocked<ProfileSystemSettings>(
        'profile_settings_config',
        DEFAULT_PROFILE_SETTINGS,
        (currentRaw) => {
          const current: ProfileSystemSettings = {
            ...DEFAULT_PROFILE_SETTINGS,
            ...(currentRaw || {}),
            defaultAvatarUrl: normalizeDefaultAvatarUrl(currentRaw?.defaultAvatarUrl),
          };
          return normalizeMerged(current);
        }
      );
      if (!res.ok) {
        const err = new Error(
          res.error || 'تعذّر حفظ إعدادات الملف الشخصي (profile_settings_config) في قاعدة البيانات.'
        ) as Error & { status?: number };
        err.status = 500;
        throw err;
      }
      getDb().profileSettings = res.value;
      return res.value;
    }

    const current = await getProfileSettings();
    const merged = normalizeMerged(current);
    getDb().profileSettings = merged;
    saveDb();
    return merged;
  });
}

const PROFILE_META_CACHE_TTL_MS = 15_000;
let profileMetaCache: { expiresAt: number; data: Record<string, UserProfileMeta> } | null = null;
const FORBIDDEN_META_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function clearProfileMetaCache(): void {
  profileMetaCache = null;
}

export async function getAllUserProfilesMeta(
  options?: { bypassCache?: boolean }
): Promise<Record<string, UserProfileMeta>> {
  if (isSupabaseConfigured()) {
    const now = Date.now();
    if (!options?.bypassCache && profileMetaCache && profileMetaCache.expiresAt > now) {
      return profileMetaCache.data;
    }
    const map = await getAppSettingFromSupabase<Record<string, UserProfileMeta>>(
      'user_profiles_meta',
      {},
      { bypassCache: options?.bypassCache }
    );
    const safeMap = map && typeof map === 'object' && !Array.isArray(map) ? map : {};
    profileMetaCache = { expiresAt: now + PROFILE_META_CACHE_TTL_MS, data: safeMap };
    return safeMap;
  }
  const db = getDb();
  return db.userProfilesMeta && typeof db.userProfilesMeta === 'object'
    ? db.userProfilesMeta
    : {};
}

export async function getUserProfileMeta(userId: string): Promise<UserProfileMeta> {
  if (!userId || FORBIDDEN_META_KEYS.has(userId)) return {};
  const map = await getAllUserProfilesMeta();
  return Object.prototype.hasOwnProperty.call(map, userId) ? map[userId] || {} : {};
}

export async function saveUserProfileMeta(
  userId: string,
  meta: UserProfileMeta
): Promise<UserProfileMeta> {
  if (!userId || FORBIDDEN_META_KEYS.has(userId)) {
    throw new Error('Invalid user profile key.');
  }
  return withAppSettingLock('user_profiles_meta', async () => {
    if (isSupabaseConfigured()) {
      const strict = await getAppSettingStrictFromSupabase<Record<string, UserProfileMeta>>(
        'user_profiles_meta'
      );
      if (!strict.ok) {
        const err = new Error(
          strict.error || 'تعذّر قراءة بيانات الملفات الشخصية من قاعدة البيانات.'
        ) as Error & { status?: number };
        err.status = 500;
        throw err;
      }
      const existingMap =
        strict.found && strict.value && typeof strict.value === 'object' && !Array.isArray(strict.value)
          ? strict.value
          : {};
      const existing = Object.prototype.hasOwnProperty.call(existingMap, userId)
        ? existingMap[userId] || {}
        : {};
      const next: UserProfileMeta = {
        ...existing,
        ...meta,
        updatedAt: new Date().toISOString(),
      };
      const mergedRes = await mergeAppSettingKeyInSupabaseUnlocked<UserProfileMeta>(
        'user_profiles_meta',
        userId,
        next
      );
      if (!mergedRes.ok) {
        const err = new Error(
          mergedRes.error || 'تعذّر حفظ بيانات الملف الشخصي (user_profiles_meta) في قاعدة البيانات.'
        ) as Error & { status?: number };
        err.status = 500;
        throw err;
      }
      getDb().userProfilesMeta = mergedRes.value;
      profileMetaCache = {
        expiresAt: Date.now() + PROFILE_META_CACHE_TTL_MS,
        data: mergedRes.value,
      };
      return next;
    }

    const db = getDb();
    const map =
      db.userProfilesMeta && typeof db.userProfilesMeta === 'object'
        ? db.userProfilesMeta
        : {};
    const existing = Object.prototype.hasOwnProperty.call(map, userId) ? map[userId] || {} : {};
    const next: UserProfileMeta = {
      ...existing,
      ...meta,
      updatedAt: new Date().toISOString(),
    };
    const updatedMap: Record<string, UserProfileMeta> = { ...map, [userId]: next };
    db.userProfilesMeta = updatedMap;
    saveDb();
    return next;
  });
}

export function resolvePublicAssetFileExists(
  url: string,
  baseDirOverride?: string
): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('https://') || trimmed.startsWith('/api/avatars/')) {
    return !/\.svg(\?|#|$)/i.test(trimmed);
  }
  if (!trimmed.startsWith('/assets/')) return false;
  const relativePath = trimmed.slice(1).split(/[?#]/)[0];
  if (!relativePath || relativePath.includes('..')) return false;
  const candidateRoots = baseDirOverride
    ? [path.resolve(baseDirOverride)]
    : [
        path.resolve(process.cwd(), 'public'),
        path.resolve(process.cwd(), 'dist'),
      ];
  for (const root of candidateRoots) {
    const resolved = path.resolve(root, relativePath);
    if (!resolved.startsWith(root + path.sep)) continue;
    try {
      const stat = fs.statSync(resolved);
      if (stat.isFile() && stat.size > 0) {
        return true;
      }
    } catch {
      // try next root
    }
  }
  return false;
}

export async function pickRandomValidBannerUrl(options?: {
  presets?: BannerPresetItem[];
  publicRootDir?: string;
}): Promise<string | null> {
  const presets = options?.presets ?? (await getBannerPresets());
  const activeValid = presets.filter(
    (item) =>
      item &&
      item.active !== false &&
      typeof item.url === 'string' &&
      resolvePublicAssetFileExists(item.url, options?.publicRootDir)
  );
  if (activeValid.length === 0) return null;
  const kryptonPool = activeValid.filter((item) => item.category === 'krypton');
  const pool = kryptonPool.length > 0 ? kryptonPool : activeValid;
  const index = crypto.randomInt(pool.length);
  return pool[index]?.url || null;
}

export async function assignInitialBannerIfMissing(
  userId: string,
  options?: {
    presets?: BannerPresetItem[];
    publicRootDir?: string;
  }
): Promise<string | null> {
  if (!userId || FORBIDDEN_META_KEYS.has(userId)) return null;
  return withAppSettingLock('user_profiles_meta', async () => {
    if (isSupabaseConfigured()) {
      const strict = await getAppSettingStrictFromSupabase<Record<string, UserProfileMeta>>(
        'user_profiles_meta'
      );
      if (!strict.ok) {
        return null;
      }
      const existingMap =
        strict.found && strict.value && typeof strict.value === 'object' && !Array.isArray(strict.value)
          ? strict.value
          : {};
      const existing = Object.prototype.hasOwnProperty.call(existingMap, userId)
        ? existingMap[userId] || {}
        : {};
      if (typeof existing.bannerUrl === 'string' && existing.bannerUrl.trim().length > 0) {
        return existing.bannerUrl;
      }
      const chosen = await pickRandomValidBannerUrl(options);
      if (!chosen) return null;
      const next: UserProfileMeta = {
        ...existing,
        bannerUrl: chosen,
        updatedAt: new Date().toISOString(),
      };
      const mergedRes = await mergeAppSettingKeyInSupabaseUnlocked<UserProfileMeta>(
        'user_profiles_meta',
        userId,
        next
      );
      if (!mergedRes.ok) {
        return null;
      }
      getDb().userProfilesMeta = mergedRes.value;
      profileMetaCache = {
        expiresAt: Date.now() + PROFILE_META_CACHE_TTL_MS,
        data: mergedRes.value,
      };
      return chosen;
    }

    const db = getDb();
    const map =
      db.userProfilesMeta && typeof db.userProfilesMeta === 'object'
        ? db.userProfilesMeta
        : {};
    const existing = Object.prototype.hasOwnProperty.call(map, userId) ? map[userId] || {} : {};
    if (typeof existing.bannerUrl === 'string' && existing.bannerUrl.trim().length > 0) {
      return existing.bannerUrl;
    }
    const chosen = await pickRandomValidBannerUrl(options);
    if (!chosen) return null;
    const next: UserProfileMeta = {
      ...existing,
      bannerUrl: chosen,
      updatedAt: new Date().toISOString(),
    };
    db.userProfilesMeta = { ...map, [userId]: next };
    saveDb();
    return chosen;
  });
}

export async function recordAvatarUploadLog(params: {
  userId: string;
  userEmail: string;
  kind: 'avatar' | 'banner';
  status: 'success' | 'error';
  reason?: string | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
}): Promise<AvatarUploadLogEntry> {
  const entry: AvatarUploadLogEntry = {
    id: crypto.randomUUID(),
    userId: params.userId,
    userEmail: params.userEmail,
    kind: params.kind,
    status: params.status,
    reason: params.reason ? String(params.reason).slice(0, 220) : null,
    mimeType: params.mimeType ? String(params.mimeType).slice(0, 40) : null,
    sizeBytes:
      typeof params.sizeBytes === 'number' && Number.isFinite(params.sizeBytes)
        ? Math.round(params.sizeBytes)
        : null,
    createdAt: new Date().toISOString(),
  };
  await withAppSettingLock('avatar_upload_logs', async () => {
    const db = getDb();
    if (isSupabaseConfigured()) {
      const res = await prependAppSettingListInSupabaseUnlocked<AvatarUploadLogEntry>(
        'avatar_upload_logs',
        entry,
        200
      ).catch(() => ({ ok: false, value: [entry] as AvatarUploadLogEntry[] }));
      if (res.ok && Array.isArray(res.value)) {
        db.avatarUploadLogs = res.value;
      }
      return;
    }
    const list = [entry, ...(Array.isArray(db.avatarUploadLogs) ? db.avatarUploadLogs : [])].slice(
      0,
      200
    );
    db.avatarUploadLogs = list;
    saveDb();
  });
  return entry;
}

export async function getAvatarUploadLogs(): Promise<AvatarUploadLogEntry[]> {
  if (isSupabaseConfigured()) {
    const items = await getAppSettingFromSupabase<AvatarUploadLogEntry[]>('avatar_upload_logs', []);
    return Array.isArray(items) ? items : [];
  }
  const db = getDb();
  return Array.isArray(db.avatarUploadLogs) ? db.avatarUploadLogs : [];
}

export async function getCmsFaqs(): Promise<CmsFaqItem[]> {
  if (isSupabaseConfigured()) {
    const items = await getAppSettingFromSupabase<CmsFaqItem[]>(
      'site_faqs',
      DEFAULT_FAQS
    );
    return Array.isArray(items) && items.length > 0 ? items : DEFAULT_FAQS;
  }
  const db = getDb();
  return db.siteFaqs?.length ? db.siteFaqs : DEFAULT_FAQS;
}

export async function saveCmsFaqs(items: CmsFaqItem[]): Promise<CmsFaqItem[]> {
  const db = getDb();
  db.siteFaqs = items;
  if (isSupabaseConfigured()) {
    await persistSettingStrict('site_faqs', items);
    return items;
  }
  saveDb();
  return items;
}

export async function getWebsiteContent(): Promise<WebsiteContentConfig> {
  if (isSupabaseConfigured()) {
    const val = await getAppSettingFromSupabase<Partial<WebsiteContentConfig>>(
      'website_content',
      DEFAULT_WEBSITE_CONTENT
    );
    return { ...DEFAULT_WEBSITE_CONTENT, ...val };
  }
  return { ...DEFAULT_WEBSITE_CONTENT, ...getDb().websiteContent };
}

export async function saveWebsiteContent(
  content: WebsiteContentConfig
): Promise<WebsiteContentConfig> {
  const db = getDb();
  db.websiteContent = content;
  if (isSupabaseConfigured()) {
    await persistSettingStrict('website_content', content);
    return content;
  }
  saveDb();
  return content;
}

const VALID_CHALLENGE_TYPES = new Set<string>([
  'image_select',
  'color_match',
  'size_order',
  'pattern_sequence',
  'math',
]);

function normalizeVerificationSettings(
  raw: Partial<HumanVerificationSettings>
): HumanVerificationSettings {
  const merged = { ...DEFAULT_VERIFICATION_SETTINGS, ...raw };
  const validAllowed = Array.isArray(merged.allowedChallengeTypes)
    ? merged.allowedChallengeTypes.filter((t) => VALID_CHALLENGE_TYPES.has(t))
    : [];
  merged.allowedChallengeTypes =
    validAllowed.length > 0
      ? validAllowed
      : [...DEFAULT_VERIFICATION_SETTINGS.allowedChallengeTypes];
  return merged;
}

export async function getVerificationSettings(): Promise<HumanVerificationSettings> {
  if (isSupabaseConfigured()) {
    const val = await getAppSettingFromSupabase<
      Partial<HumanVerificationSettings>
    >('verification_settings', DEFAULT_VERIFICATION_SETTINGS);
    return normalizeVerificationSettings(val);
  }
  return normalizeVerificationSettings(getDb().verificationSettings);
}

export async function saveVerificationSettings(
  settings: HumanVerificationSettings
): Promise<HumanVerificationSettings> {
  const normalized = normalizeVerificationSettings(settings);
  const db = getDb();
  db.verificationSettings = normalized;
  if (isSupabaseConfigured()) {
    await persistSettingStrict('verification_settings', normalized);
    return normalized;
  }
  saveDb();
  return normalized;
}

function normalizeSecuritySettings(
  raw: Partial<SecuritySettings> & { requireVerifiedEmailForOrders?: boolean }
): SecuritySettings {
  const merged = { ...DEFAULT_SECURITY_SETTINGS, ...raw };
  const blockedIps = Array.isArray(merged.blockedIps)
    ? Array.from(
        new Set(
          merged.blockedIps
            .map((ip) => String(ip || '').trim())
            .filter((ip) => ip.length >= 3 && ip.length <= 64)
        )
      )
    : [];
  return {
    maxLoginAttemptsPerMinute: Math.min(120, Math.max(3, Math.round(Number(merged.maxLoginAttemptsPerMinute) || 20))),
    apiRateLimitPerMinute: Math.min(600, Math.max(20, Math.round(Number(merged.apiRateLimitPerMinute) || 120))),
    registerRateLimitPerMinute: Math.min(60, Math.max(2, Math.round(Number(merged.registerRateLimitPerMinute) || 10))),
    bruteForceMaxFailures: Math.min(30, Math.max(3, Math.round(Number(merged.bruteForceMaxFailures) || 6))),
    bruteForceLockoutMinutes: Math.min(120, Math.max(1, Math.round(Number(merged.bruteForceLockoutMinutes) || 15))),
    requireVerifiedEmailForActions: Boolean(
      merged.requireVerifiedEmailForActions ?? raw.requireVerifiedEmailForOrders
    ),
    sessionDefaultHours: Math.min(168, Math.max(1, Math.round(Number(merged.sessionDefaultHours) || 24))),
    rememberMeDays: Math.min(90, Math.max(1, Math.round(Number(merged.rememberMeDays) || 30))),
    blockedIps,
  };
}

export async function getSecuritySettings(): Promise<SecuritySettings> {
  if (isSupabaseConfigured()) {
    const val = await getAppSettingFromSupabase<Partial<SecuritySettings>>(
      'security_settings',
      DEFAULT_SECURITY_SETTINGS
    );
    return normalizeSecuritySettings(val);
  }
  return normalizeSecuritySettings(getDb().securitySettings);
}

export async function saveSecuritySettings(
  settings: SecuritySettings
): Promise<SecuritySettings> {
  const normalized = normalizeSecuritySettings(settings);
  const db = getDb();
  db.securitySettings = normalized;
  if (isSupabaseConfigured()) {
    await persistSettingStrict('security_settings', normalized);
    return normalized;
  }
  saveDb();
  return normalized;
}

const VALID_MUSIC_TRACKS = new Set<MusicTrackId>([
  'cyber_pulse',
  'tactical_night',
  'obsidian_chill',
]);

function parseBooleanSetting(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1') return true;
    if (normalized === 'false' || normalized === '0' || normalized === '') return false;
  }
  if (typeof value === 'number') {
    if (value === 1) return true;
    if (value === 0) return false;
  }
  return fallback;
}

function clampIntSetting(value: unknown, fallback: number, min: number, max: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export function normalizeSystemSettings(
  raw: Partial<SystemSettings>
): SystemSettings {
  const freeFireEnabled =
    typeof raw.freeFireEnabled === 'boolean'
      ? raw.freeFireEnabled
      : typeof raw.checkerEnabled === 'boolean'
      ? raw.checkerEnabled
      : DEFAULT_SYSTEM_SETTINGS.freeFireEnabled;

  const track = VALID_MUSIC_TRACKS.has(raw.defaultMusicTrack as MusicTrackId)
    ? (raw.defaultMusicTrack as MusicTrackId)
    : DEFAULT_SYSTEM_SETTINGS.defaultMusicTrack;

  const lang = raw.defaultLanguage === 'en' || raw.defaultLanguage === 'fr' || raw.defaultLanguage === 'ar'
    ? raw.defaultLanguage
    : (DEFAULT_SYSTEM_SETTINGS.defaultLanguage ?? 'ar');

  const theme = raw.defaultTheme === 'light' || raw.defaultTheme === 'dark'
    ? raw.defaultTheme
    : (DEFAULT_SYSTEM_SETTINGS.defaultTheme ?? 'dark');

  return {
    maintenanceMode: parseBooleanSetting(
      raw.maintenanceMode,
      DEFAULT_SYSTEM_SETTINGS.maintenanceMode
    ),
    maintenanceMessage:
      typeof raw.maintenanceMessage === 'string' && raw.maintenanceMessage.trim()
        ? raw.maintenanceMessage.trim().slice(0, 500)
        : DEFAULT_SYSTEM_SETTINGS.maintenanceMessage,
    registrationEnabled: parseBooleanSetting(
      raw.registrationEnabled,
      DEFAULT_SYSTEM_SETTINGS.registrationEnabled
    ),
    freeFireEnabled,
    pubgEnabled: parseBooleanSetting(
      raw.pubgEnabled,
      DEFAULT_SYSTEM_SETTINGS.pubgEnabled
    ),
    checkerEnabled: freeFireEnabled,
    dnaEnabled: parseBooleanSetting(
      raw.dnaEnabled,
      DEFAULT_SYSTEM_SETTINGS.dnaEnabled
    ),
    aiEnabled: parseBooleanSetting(
      raw.aiEnabled,
      DEFAULT_SYSTEM_SETTINGS.aiEnabled
    ),
    complaintsEnabled: parseBooleanSetting(
      raw.complaintsEnabled,
      DEFAULT_SYSTEM_SETTINGS.complaintsEnabled
    ),
    musicEnabled: parseBooleanSetting(
      raw.musicEnabled,
      DEFAULT_SYSTEM_SETTINGS.musicEnabled
    ),
    defaultMusicTrack: track,
    defaultMusicVolume: Math.min(
      1,
      Math.max(0, Number(raw.defaultMusicVolume ?? DEFAULT_SYSTEM_SETTINGS.defaultMusicVolume))
    ),
    siteName:
      typeof raw.siteName === 'string' && raw.siteName.trim()
        ? raw.siteName.trim().slice(0, 80)
        : (DEFAULT_SYSTEM_SETTINGS.siteName ?? 'KRYPTON FF'),
    siteTagline:
      typeof raw.siteTagline === 'string' && raw.siteTagline.trim()
        ? raw.siteTagline.trim().slice(0, 160)
        : (DEFAULT_SYSTEM_SETTINGS.siteTagline ?? 'Free Fire & PUBG Account Intelligence'),
    defaultLanguage: lang,
    defaultTheme: theme,
    freeFireTimeoutMs: clampIntSetting(raw.freeFireTimeoutMs, DEFAULT_SYSTEM_SETTINGS.freeFireTimeoutMs ?? 8000, 1500, 30000),
    freeFireCacheTtlSeconds: clampIntSetting(raw.freeFireCacheTtlSeconds, DEFAULT_SYSTEM_SETTINGS.freeFireCacheTtlSeconds ?? 300, 0, 3600),
    freeFireRateLimitPerMin: clampIntSetting(raw.freeFireRateLimitPerMin, DEFAULT_SYSTEM_SETTINGS.freeFireRateLimitPerMin ?? 30, 5, 300),
    pubgTimeoutMs: clampIntSetting(raw.pubgTimeoutMs, DEFAULT_SYSTEM_SETTINGS.pubgTimeoutMs ?? 8000, 1500, 30000),
    pubgCacheTtlSeconds: clampIntSetting(raw.pubgCacheTtlSeconds, DEFAULT_SYSTEM_SETTINGS.pubgCacheTtlSeconds ?? 300, 0, 3600),
    pubgRateLimitPerMin: clampIntSetting(raw.pubgRateLimitPerMin, DEFAULT_SYSTEM_SETTINGS.pubgRateLimitPerMin ?? 30, 5, 300),
    globalApiTimeoutMs: clampIntSetting(raw.globalApiTimeoutMs, DEFAULT_SYSTEM_SETTINGS.globalApiTimeoutMs ?? 12000, 2000, 45000),
    providerFailoverEnabled: parseBooleanSetting(raw.providerFailoverEnabled, DEFAULT_SYSTEM_SETTINGS.providerFailoverEnabled ?? true),
    providerCircuitThreshold: clampIntSetting(raw.providerCircuitThreshold, DEFAULT_SYSTEM_SETTINGS.providerCircuitThreshold ?? 3, 1, 20),
    maxConcurrentChecks: clampIntSetting(raw.maxConcurrentChecks, DEFAULT_SYSTEM_SETTINGS.maxConcurrentChecks ?? 5, 1, 25),
    cacheEnabled: parseBooleanSetting(raw.cacheEnabled, DEFAULT_SYSTEM_SETTINGS.cacheEnabled ?? true),
    lazyLoadAdminPanels: parseBooleanSetting(raw.lazyLoadAdminPanels, DEFAULT_SYSTEM_SETTINGS.lazyLoadAdminPanels ?? true),
    reducedMotionDefault: parseBooleanSetting(raw.reducedMotionDefault, DEFAULT_SYSTEM_SETTINGS.reducedMotionDefault ?? false),
    aiMaxTokens: clampIntSetting(raw.aiMaxTokens, DEFAULT_SYSTEM_SETTINGS.aiMaxTokens ?? 1024, 128, 4096),
    aiTimeoutMs: clampIntSetting(raw.aiTimeoutMs, DEFAULT_SYSTEM_SETTINGS.aiTimeoutMs ?? 15000, 3000, 60000),
    updatedAt:
      typeof raw.updatedAt === 'string' && raw.updatedAt.trim()
        ? raw.updatedAt
        : undefined,
  };
}

export async function getSystemSettings(): Promise<SystemSettings> {
  if (isSupabaseConfigured()) {
    const val = await getAppSettingFromSupabase<Partial<SystemSettings>>(
      'system_settings',
      DEFAULT_SYSTEM_SETTINGS
    );
    return normalizeSystemSettings(val);
  }
  return normalizeSystemSettings(getDb().systemSettings);
}

export async function saveSystemSettings(
  settings: SystemSettings
): Promise<SystemSettings> {
  const normalized = normalizeSystemSettings({
    ...settings,
    updatedAt: new Date().toISOString(),
  });
  if (isSupabaseConfigured()) {
    await persistSettingStrict('system_settings', normalized);
    getDb().systemSettings = normalized;
    return normalized;
  }
  const db = getDb();
  db.systemSettings = normalized;
  saveDb();
  return normalized;
}

const VALID_FEATURE_CATEGORIES: FeatureFlagCategory[] = [
  'interface',
  'checker',
  'service',
  'community',
];

function sanitizeFeatureText(value: unknown, fallback: string, maxLen: number): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim().slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : fallback;
}

const VALID_FEATURE_STATUSES: FeatureFlagStatus[] = ['active', 'disabled', 'testing'];

function resolveNormalizedStatusAndEnabled(
  rawStatus: unknown,
  rawEnabled: unknown,
  fallbackStatus: FeatureFlagStatus,
  fallbackEnabled: boolean
): { status: FeatureFlagStatus; enabled: boolean } {
  if (typeof rawStatus === 'string' && VALID_FEATURE_STATUSES.includes(rawStatus as FeatureFlagStatus)) {
    const status = rawStatus as FeatureFlagStatus;
    return { status, enabled: status === 'active' };
  }
  const enabled = parseBooleanSetting(rawEnabled, fallbackEnabled);
  return {
    status: enabled ? 'active' : fallbackStatus === 'testing' ? 'testing' : 'disabled',
    enabled,
  };
}

export function normalizeFeatureFlags(raw?: unknown): FeatureFlagsMap {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
  const result: FeatureFlagsMap = {};

  for (const [key, def] of Object.entries(DEFAULT_FEATURE_FLAGS)) {
    const incoming =
      source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])
        ? (source[key] as Record<string, unknown>)
        : {};
    const cat = String(incoming.category || def.category) as FeatureFlagCategory;
    const defStatus: FeatureFlagStatus = def.status || (def.enabled ? 'active' : 'disabled');
    const resolved = resolveNormalizedStatusAndEnabled(
      incoming.status,
      incoming.enabled,
      defStatus,
      def.enabled
    );
    result[key] = {
      id: key,
      label: sanitizeFeatureText(incoming.label, def.label, 80),
      description: sanitizeFeatureText(incoming.description, def.description, 320),
      category: VALID_FEATURE_CATEGORIES.includes(cat) ? cat : def.category,
      status: resolved.status,
      enabled: resolved.enabled,
      alertTitle: sanitizeFeatureText(incoming.alertTitle, def.alertTitle || DEFAULT_ALERT_TITLE, 120),
      alertMessage: sanitizeFeatureText(
        incoming.alertMessage,
        def.alertMessage || DEFAULT_ALERT_MESSAGE,
        400
      ),
      updatedAt:
        typeof incoming.updatedAt === 'string' && incoming.updatedAt.trim()
          ? incoming.updatedAt
          : def.updatedAt,
      updatedBy: typeof incoming.updatedBy === 'string' ? incoming.updatedBy : null,
    };
  }

  for (const [key, value] of Object.entries(source)) {
    if (result[key]) continue;
    if (!/^[a-z0-9_-]{2,48}$/i.test(key)) continue;
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const incoming = value as Record<string, unknown>;
    const cat = String(incoming.category || 'service') as FeatureFlagCategory;
    const resolved = resolveNormalizedStatusAndEnabled(
      incoming.status,
      incoming.enabled,
      'active',
      true
    );
    result[key] = {
      id: key,
      label: sanitizeFeatureText(incoming.label, key, 80),
      description: sanitizeFeatureText(incoming.description, 'ميزة مخصصة في المنصة.', 320),
      category: VALID_FEATURE_CATEGORIES.includes(cat) ? cat : 'service',
      status: resolved.status,
      enabled: resolved.enabled,
      alertTitle: sanitizeFeatureText(incoming.alertTitle, DEFAULT_ALERT_TITLE, 120),
      alertMessage: sanitizeFeatureText(incoming.alertMessage, DEFAULT_ALERT_MESSAGE, 400),
      updatedAt:
        typeof incoming.updatedAt === 'string' && incoming.updatedAt.trim()
          ? incoming.updatedAt
          : new Date().toISOString(),
      updatedBy: typeof incoming.updatedBy === 'string' ? incoming.updatedBy : null,
    };
  }

  return result;
}

export async function getFeatureFlags(): Promise<FeatureFlagsMap> {
  if (isSupabaseConfigured()) {
    const val = await getAppSettingFromSupabase<FeatureFlagsMap>(
      'feature_flags',
      DEFAULT_FEATURE_FLAGS
    );
    return normalizeFeatureFlags(val);
  }
  return normalizeFeatureFlags(getDb().featureFlags);
}

export async function saveFeatureFlags(
  flags: FeatureFlagsMap,
  actorEmail?: string | null
): Promise<FeatureFlagsMap> {
  const nowIso = new Date().toISOString();
  const normalized = normalizeFeatureFlags(flags);
  if (actorEmail) {
    for (const entry of Object.values(normalized)) {
      if (!entry.updatedBy) {
        entry.updatedBy = actorEmail;
      }
      if (!entry.updatedAt || entry.updatedAt === new Date(0).toISOString()) {
        entry.updatedAt = nowIso;
      }
    }
  }
  const db = getDb();
  db.featureFlags = normalized;
  if (isSupabaseConfigured()) {
    await persistSettingStrict('feature_flags', normalized);
    return normalized;
  }
  saveDb();
  return normalized;
}

export async function updateSingleFeatureFlag(
  id: string,
  patch: Partial<Pick<FeatureFlagConfig, 'status' | 'enabled' | 'label' | 'description' | 'category' | 'alertTitle' | 'alertMessage'>>,
  actorEmail?: string | null
): Promise<{ flags: FeatureFlagsMap; updated: FeatureFlagConfig; previousStatus: FeatureFlagStatus }> {
  const safeId = id.trim().toLowerCase();
  if (!/^[a-z0-9_-]{2,48}$/.test(safeId)) {
    throw new Error('معرّف الميزة غير صالح (استخدم أحرف إنجليزية صغيرة أو أرقام أو _ فقط).');
  }
  let capturedPrevStatus: FeatureFlagStatus = 'active';
  const result = await withAppSettingLock('feature_flags', async () => {
    const buildUpdatedMap = (currentRaw: FeatureFlagsMap): { nextMap: FeatureFlagsMap; nextEntry: FeatureFlagConfig } => {
      const current = normalizeFeatureFlags(currentRaw);
      const existing = current[safeId];
      const base: FeatureFlagConfig = existing || {
        id: safeId,
        label: sanitizeFeatureText(patch.label, safeId, 80),
        description: sanitizeFeatureText(patch.description, 'ميزة مخصصة في المنصة.', 320),
        category: VALID_FEATURE_CATEGORIES.includes(patch.category as FeatureFlagCategory)
          ? (patch.category as FeatureFlagCategory)
          : 'service',
        status: 'active',
        enabled: true,
        alertTitle: DEFAULT_ALERT_TITLE,
        alertMessage: DEFAULT_ALERT_MESSAGE,
        updatedAt: new Date().toISOString(),
        updatedBy: actorEmail ?? null,
      };
      capturedPrevStatus = base.status || (base.enabled ? 'active' : 'disabled');

      let nextStatus: FeatureFlagStatus = capturedPrevStatus;
      let nextEnabled = base.enabled;
      if (patch.status && VALID_FEATURE_STATUSES.includes(patch.status)) {
        nextStatus = patch.status;
        nextEnabled = patch.status === 'active';
      } else if (patch.enabled !== undefined) {
        nextEnabled = parseBooleanSetting(patch.enabled, base.enabled);
        nextStatus = nextEnabled ? 'active' : 'disabled';
      }

      const nextEntry: FeatureFlagConfig = {
        ...base,
        label: patch.label !== undefined ? sanitizeFeatureText(patch.label, base.label, 80) : base.label,
        description:
          patch.description !== undefined
            ? sanitizeFeatureText(patch.description, base.description, 320)
            : base.description,
        category:
          patch.category !== undefined && VALID_FEATURE_CATEGORIES.includes(patch.category)
            ? patch.category
            : base.category,
        status: nextStatus,
        enabled: nextEnabled,
        alertTitle:
          patch.alertTitle !== undefined
            ? sanitizeFeatureText(patch.alertTitle, DEFAULT_ALERT_TITLE, 120)
            : base.alertTitle,
        alertMessage:
          patch.alertMessage !== undefined
            ? sanitizeFeatureText(patch.alertMessage, DEFAULT_ALERT_MESSAGE, 400)
            : base.alertMessage,
        updatedAt: new Date().toISOString(),
        updatedBy: actorEmail ?? base.updatedBy ?? null,
      };

      const nextMap: FeatureFlagsMap = { ...current, [safeId]: nextEntry };
      return { nextMap, nextEntry };
    };

    if (isSupabaseConfigured()) {
      const res = await updateAppSettingAtomicallyInSupabaseUnlocked<FeatureFlagsMap>(
        'feature_flags',
        DEFAULT_FEATURE_FLAGS,
        (currentRaw) => buildUpdatedMap(currentRaw).nextMap
      );
      if (!res.ok) {
        const err = new Error(
          res.error || 'تعذّر حفظ حالة الميزات (feature_flags) في قاعدة البيانات.'
        ) as Error & { status?: number };
        err.status = 500;
        throw err;
      }
      const norm = normalizeFeatureFlags(res.value);
      getDb().featureFlags = norm;
      return { flags: norm, updated: norm[safeId], previousStatus: capturedPrevStatus };
    }

    const current = normalizeFeatureFlags(getDb().featureFlags);
    const { nextMap } = buildUpdatedMap(current);
    const saved = await saveFeatureFlags(nextMap, actorEmail);
    return { flags: saved, updated: saved[safeId], previousStatus: capturedPrevStatus };
  });
  return result;
}

export async function checkFeatureGate(
  featureIds: string[],
  isAdmin: boolean
): Promise<
  | { allowed: true }
  | {
      allowed: false;
      status: 503;
      featureId: string;
      alertTitle: string;
      alertMessage: string;
      error: string;
    }
> {
  if (isAdmin) return { allowed: true };
  const flags = await getFeatureFlags();
  for (const id of featureIds) {
    const cfg = flags[id];
    const isBlocked = Boolean(cfg && (cfg.enabled === false || (cfg.status && cfg.status !== 'active')));
    if (isBlocked && cfg) {
      const title = cfg.alertTitle || DEFAULT_ALERT_TITLE;
      const msg = cfg.alertMessage || DEFAULT_ALERT_MESSAGE;
      return {
        allowed: false,
        status: 503,
        featureId: id,
        alertTitle: title,
        alertMessage: msg,
        error: msg,
      };
    }
  }
  return { allowed: true };
}

function buildTimeframeBuckets(params: {
  timeframe: AnalyticsTimeframe;
  users: StoredUserRecord[];
  checkLogs: AccountCheckLog[];
  pubgCheckLogs: PubgCheckLog[];
  dnaCards: DnaCardRecord[];
}): AnalyticsSeriesPoint[] {
  const now = new Date();
  const buckets: {
    label: string;
    startMs: number;
    endMs: number;
  }[] = [];

  if (params.timeframe === 'daily') {
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const next = new Date(d);
      next.setDate(next.getDate() + 1);
      buckets.push({
        label: `${String(d.getMonth() + 1).padStart(2, '0')}/${String(
          d.getDate()
        ).padStart(2, '0')}`,
        startMs: d.getTime(),
        endMs: next.getTime(),
      });
    }
  } else if (params.timeframe === 'weekly') {
    for (let i = 7; i >= 0; i--) {
      const end = new Date(now);
      end.setHours(23, 59, 59, 999);
      end.setDate(end.getDate() - i * 7);
      const start = new Date(end);
      start.setDate(start.getDate() - 6);
      start.setHours(0, 0, 0, 0);
      buckets.push({
        label: `W${8 - i}`,
        startMs: start.getTime(),
        endMs: end.getTime() + 1,
      });
    }
  } else if (params.timeframe === 'monthly') {
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const next = new Date(d.getFullYear(), d.getMonth() + 1, 1);
      const monthNames = [
        'Jan',
        'Feb',
        'Mar',
        'Apr',
        'May',
        'Jun',
        'Jul',
        'Aug',
        'Sep',
        'Oct',
        'Nov',
        'Dec',
      ];
      buckets.push({
        label: `${monthNames[d.getMonth()]} ${String(d.getFullYear()).slice(-2)}`,
        startMs: d.getTime(),
        endMs: next.getTime(),
      });
    }
  } else {
    for (let i = 3; i >= 0; i--) {
      const yr = now.getFullYear() - i;
      const start = new Date(yr, 0, 1);
      const end = new Date(yr + 1, 0, 1);
      buckets.push({
        label: String(yr),
        startMs: start.getTime(),
        endMs: end.getTime(),
      });
    }
  }

  return buckets.map((b) => {
    const inRange = (iso: string) => {
      const t = new Date(iso).getTime();
      return Number.isFinite(t) && t >= b.startMs && t < b.endMs;
    };

    const ff = params.checkLogs.filter((c) => inRange(c.checkedAt));
    const pubg = params.pubgCheckLogs.filter((c) => inRange(c.checkedAt));

    return {
      label: b.label,
      users: params.users.filter((u) => inRange(u.createdAt)).length,
      ffChecks: ff.length,
      pubgChecks: pubg.length,
      uidChecks: ff.length + pubg.length,
      uidSuccess:
        ff.filter((c) => c.success !== false).length +
        pubg.filter((c) => c.success !== false).length,
      uidFailed:
        ff.filter((c) => c.success === false).length +
        pubg.filter((c) => c.success === false).length,
      dnaCards: params.dnaCards.filter((d) => inRange(d.createdAt)).length,
    };
  });
}

export function buildAdminUserSummaries(params: {
  users: StoredUserRecord[];
  complaints: Complaint[];
  allowlist: StoredAdminAllowlistRecord[];
  dnaCards?: DnaCardRecord[];
  profilesMeta?: Record<string, UserProfileMeta>;
}): AdminUserSummary[] {
  const allowMap = new Map(
    params.allowlist
      .filter((a) => a.inviteStatus === 'active' && a.accountStatus === 'active')
      .map((a) => [a.email.toLowerCase(), a.adminRole])
  );

  const dnaByUser = new Map<string, number>();
  for (const c of params.dnaCards || []) {
    dnaByUser.set(c.userId, (dnaByUser.get(c.userId) || 0) + 1);
  }

  return params.users.map((u) => {
    const userComplaints = params.complaints.filter((c) => c.userId === u.id);
    const meta =
      params.profilesMeta && Object.prototype.hasOwnProperty.call(params.profilesMeta, u.id)
        ? params.profilesMeta[u.id]
        : undefined;
    const resolvedAvatarUrl =
      meta && meta.avatarUrl !== undefined ? meta.avatarUrl : (u.avatarUrl ?? null);
    const latestAct = getLatestTelemetryForUser(u.id);
    const lastIp = u.lastIpAddress || latestAct?.ipAddress || null;
    const lastBrowser = u.lastBrowser || latestAct?.browser || null;
    const lastOs = u.lastOs || latestAct?.os || null;
    const lastDeviceCategory = u.lastDeviceCategory || latestAct?.deviceCategory || null;
    const lastCountry = u.lastCountry || latestAct?.country || null;
    const lastRegion = u.lastRegion || latestAct?.region || null;
    const lastCity = u.lastCity || latestAct?.city || null;
    const lastTimezone = u.lastTimezone || latestAct?.timezone || null;
    return {
      id: u.id,
      username: u.username,
      fullName: u.fullName || u.username,
      email: u.email,
      phone: u.phone,
      favoriteUid: u.favoriteUid,
      avatarUrl: resolvedAvatarUrl,
      preferredLanguage: u.preferredLanguage ?? undefined,
      preferredTheme: u.preferredTheme ?? undefined,
      dnaCardsCount: dnaByUser.get(u.id) || 0,
      emailVerified: u.emailVerified,
      status: u.status || 'active',
      authProvider: u.authProvider,
      adminRole: allowMap.get(u.email.toLowerCase()) ?? null,
      complaintsCount: userComplaints.length,
      createdAt: u.createdAt,
      lastLoginAt: u.lastLoginAt ?? null,
      lastIpAddress: lastIp,
      lastIpMasked: lastIp ? maskIpAddress(lastIp) : null,
      lastBrowser,
      lastOs,
      lastDeviceCategory,
      lastCountry,
      lastRegion,
      lastCity,
      lastTimezone,
      deviceInfoSource: lastBrowser || lastOs ? 'browser_reported' : undefined,
    };
  });
}

export function buildChartsPayload(params: {
  users: StoredUserRecord[];
  checkLogs: AccountCheckLog[];
  pubgCheckLogs: PubgCheckLog[];
  dnaCards: DnaCardRecord[];
}): Record<AnalyticsTimeframe, AnalyticsSeriesPoint[]> {
  return {
    daily: buildTimeframeBuckets({ timeframe: 'daily', ...params }),
    weekly: buildTimeframeBuckets({ timeframe: 'weekly', ...params }),
    monthly: buildTimeframeBuckets({ timeframe: 'monthly', ...params }),
    yearly: buildTimeframeBuckets({ timeframe: 'yearly', ...params }),
  };
}

export function computeOverviewStats(params: {
  users: StoredUserRecord[];
  checkLogs: AccountCheckLog[];
  pubgCheckLogs: PubgCheckLog[];
  dnaCardsCount: number;
  complaints: Complaint[];
  aiConversationsCount: number;
  aiRequestsTotal: number;
  providerAvailable: boolean;
  pubgProviderAvailable: boolean;
  avgResponseTimeMs?: number;
}): AdminOverviewData['stats'] {
  const nowMs = Date.now();
  const ms24h = 24 * 60 * 60 * 1000;
  const ms7d = 7 * ms24h;

  const successfulChecks = params.checkLogs.filter((c) => c.success !== false);
  const failedChecks = params.checkLogs.filter((c) => c.success === false);
  const successfulPubgChecks = params.pubgCheckLogs.filter((c) => c.success !== false);
  const failedPubgChecks = params.pubgCheckLogs.filter((c) => c.success === false);

  const totalCombinedChecks = params.checkLogs.length + params.pubgCheckLogs.length;
  const totalCombinedSuccess = successfulChecks.length + successfulPubgChecks.length;
  const successRate =
    totalCombinedChecks > 0
      ? Math.round((totalCombinedSuccess / totalCombinedChecks) * 1000) / 10
      : 0;

  return {
    totalAccountChecks: params.checkLogs.length,
    successfulAccountChecks: successfulChecks.length,
    failedAccountChecks: failedChecks.length,
    totalPubgChecks: params.pubgCheckLogs.length,
    successfulPubgChecks: successfulPubgChecks.length,
    failedPubgChecks: failedPubgChecks.length,
    totalDnaCards: params.dnaCardsCount,
    openComplaints: params.complaints.filter((c) => c.status !== 'closed').length,
    totalUsers: params.users.length,
    activeUsers: params.users.filter(
      (u) => u.emailVerified && u.status !== 'suspended'
    ).length,
    verifiedUsers: params.users.filter((u) => u.emailVerified).length,
    newRegistrations24h: params.users.filter(
      (u) => nowMs - new Date(u.createdAt).getTime() <= ms24h
    ).length,
    newRegistrations7d: params.users.filter(
      (u) => nowMs - new Date(u.createdAt).getTime() <= ms7d
    ).length,
    aiConversationsCount: params.aiConversationsCount,
    aiRequestsTotal: params.aiRequestsTotal,
    providerAvailable: params.providerAvailable,
    pubgProviderAvailable: params.pubgProviderAvailable,
    successRate,
    avgResponseTimeMs: Math.max(0, Math.round(params.avgResponseTimeMs || 0)),
  };
}
