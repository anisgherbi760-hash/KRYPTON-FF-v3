import crypto from 'crypto';
import type {
  AccountCheckLog,
  AdminAllowlistEntry,
  AdminAuditLog,
  AdminOverviewData,
  AdminUserSummary,
  AnalyticsSeriesPoint,
  AnalyticsTimeframe,
  AvatarPresetItem,
  CmsFaqItem,
  Complaint,
  DiamondPackage,
  GalleryMediaItem,
  HumanVerificationSettings,
  SecuritySettings,
  SystemSettings,
  TopUpOrder,
  WebsiteContentConfig,
} from '../src/types/krypton.ts';
import {
  DEFAULT_AVATAR_PRESETS,
  DEFAULT_FAQS,
  DEFAULT_GALLERY_ITEMS,
  DEFAULT_SECURITY_SETTINGS,
  DEFAULT_SYSTEM_SETTINGS,
  DEFAULT_VERIFICATION_SETTINGS,
  DEFAULT_WEBSITE_CONTENT,
  getDb,
  saveDb,
  type StoredAdminAllowlistRecord,
  type StoredUserRecord,
} from './store.ts';
import {
  appendAuditLogToSupabase,
  getAppSettingFromSupabase,
  isSupabaseConfigured,
  persistAppSettingToSupabase,
} from './supabase.ts';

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
    permissions: record.permissions,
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

export async function saveCmsGallery(
  items: GalleryMediaItem[]
): Promise<GalleryMediaItem[]> {
  if (isSupabaseConfigured()) {
    await persistAppSettingToSupabase('site_gallery', items);
    return items;
  }
  const db = getDb();
  db.siteGallery = items;
  saveDb();
  return items;
}

export async function getAvatarPresets(): Promise<AvatarPresetItem[]> {
  if (isSupabaseConfigured()) {
    const items = await getAppSettingFromSupabase<AvatarPresetItem[]>(
      'avatar_presets',
      DEFAULT_AVATAR_PRESETS
    );
    return Array.isArray(items) && items.length > 0 ? items : DEFAULT_AVATAR_PRESETS;
  }
  const db = getDb();
  return db.avatarPresets?.length ? db.avatarPresets : DEFAULT_AVATAR_PRESETS;
}

export async function saveAvatarPresets(
  items: AvatarPresetItem[]
): Promise<AvatarPresetItem[]> {
  if (isSupabaseConfigured()) {
    await persistAppSettingToSupabase('avatar_presets', items);
    return items;
  }
  const db = getDb();
  db.avatarPresets = items;
  saveDb();
  return items;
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
  if (isSupabaseConfigured()) {
    await persistAppSettingToSupabase('site_faqs', items);
    return items;
  }
  const db = getDb();
  db.siteFaqs = items;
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
  if (isSupabaseConfigured()) {
    await persistAppSettingToSupabase('website_content', content);
    return content;
  }
  const db = getDb();
  db.websiteContent = content;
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
  if (isSupabaseConfigured()) {
    await persistAppSettingToSupabase('verification_settings', normalized);
    return normalized;
  }
  const db = getDb();
  db.verificationSettings = normalized;
  saveDb();
  return normalized;
}

function normalizeSecuritySettings(
  raw: Partial<SecuritySettings>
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
    requireVerifiedEmailForOrders: Boolean(merged.requireVerifiedEmailForOrders),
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
  if (isSupabaseConfigured()) {
    await persistAppSettingToSupabase('security_settings', normalized);
    return normalized;
  }
  const db = getDb();
  db.securitySettings = normalized;
  saveDb();
  return normalized;
}

export async function getSystemSettings(): Promise<SystemSettings> {
  if (isSupabaseConfigured()) {
    const val = await getAppSettingFromSupabase<Partial<SystemSettings>>(
      'system_settings',
      DEFAULT_SYSTEM_SETTINGS
    );
    return { ...DEFAULT_SYSTEM_SETTINGS, ...val };
  }
  return { ...DEFAULT_SYSTEM_SETTINGS, ...getDb().systemSettings };
}

export async function saveSystemSettings(
  settings: SystemSettings
): Promise<SystemSettings> {
  if (isSupabaseConfigured()) {
    await persistAppSettingToSupabase('system_settings', settings);
    return settings;
  }
  const db = getDb();
  db.systemSettings = settings;
  saveDb();
  return settings;
}

function buildTimeframeBuckets(params: {
  timeframe: AnalyticsTimeframe;
  users: StoredUserRecord[];
  orders: TopUpOrder[];
  checkLogs: AccountCheckLog[];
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

    const bucketOrders = params.orders.filter((o) => inRange(o.createdAt));
    const bucketChecks = params.checkLogs.filter((c) => inRange(c.checkedAt));

    return {
      label: b.label,
      users: params.users.filter((u) => inRange(u.createdAt)).length,
      orders: bucketOrders.length,
      revenueDzd: bucketOrders
        .filter((o) => o.status === 'completed')
        .reduce((sum, o) => sum + o.amountDzd, 0),
      uidChecks: bucketChecks.length,
      uidSuccess: bucketChecks.filter((c) => c.success !== false).length,
      uidFailed: bucketChecks.filter((c) => c.success === false).length,
    };
  });
}

export function buildAdminUserSummaries(params: {
  users: StoredUserRecord[];
  orders: TopUpOrder[];
  complaints: Complaint[];
  allowlist: StoredAdminAllowlistRecord[];
}): AdminUserSummary[] {
  const allowMap = new Map(
    params.allowlist
      .filter((a) => a.inviteStatus === 'active' && a.accountStatus === 'active')
      .map((a) => [a.email.toLowerCase(), a.adminRole])
  );

  return params.users.map((u) => {
    const userOrders = params.orders.filter((o) => o.userId === u.id);
    const userComplaints = params.complaints.filter((c) => c.userId === u.id);
    return {
      id: u.id,
      username: u.username,
      fullName: u.fullName || u.username,
      email: u.email,
      phone: u.phone,
      favoriteUid: u.favoriteUid,
      avatarUrl: u.avatarUrl ?? null,
      preferredLanguage: u.preferredLanguage ?? undefined,
      preferredTheme: u.preferredTheme ?? undefined,
      emailVerified: u.emailVerified,
      status: u.status || 'active',
      authProvider: u.authProvider,
      adminRole: allowMap.get(u.email.toLowerCase()) ?? null,
      ordersCount: userOrders.length,
      totalSpentDzd: userOrders
        .filter((o) => o.status === 'completed')
        .reduce((sum, o) => sum + o.amountDzd, 0),
      complaintsCount: userComplaints.length,
      createdAt: u.createdAt,
      lastLoginAt: u.lastLoginAt ?? null,
    };
  });
}

export function buildChartsPayload(params: {
  users: StoredUserRecord[];
  orders: TopUpOrder[];
  checkLogs: AccountCheckLog[];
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
  orders: TopUpOrder[];
  checkLogs: AccountCheckLog[];
  complaints: Complaint[];
  aiConversationsCount: number;
  aiRequestsTotal: number;
  providerAvailable: boolean;
}): AdminOverviewData['stats'] {
  const nowMs = Date.now();
  const ms24h = 24 * 60 * 60 * 1000;
  const ms7d = 7 * ms24h;

  const completedOrders = params.orders.filter((o) => o.status === 'completed');
  const rejectedOrders = params.orders.filter((o) => o.status === 'rejected');
  const successfulChecks = params.checkLogs.filter((c) => c.success !== false);
  const failedChecks = params.checkLogs.filter((c) => c.success === false);

  return {
    totalOrders: params.orders.length,
    pendingOrders: params.orders.filter(
      (o) => o.status === 'awaiting_verification'
    ).length,
    completedOrders: completedOrders.length,
    rejectedOrders: rejectedOrders.length,
    totalRevenueDzd: completedOrders.reduce((sum, o) => sum + o.amountDzd, 0),
    totalAccountChecks: params.checkLogs.length,
    successfulAccountChecks: successfulChecks.length,
    failedAccountChecks: failedChecks.length,
    openComplaints: params.complaints.filter((c) => c.status !== 'closed')
      .length,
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
  };
}

export function normalizePackagesForEmpty(
  packages: DiamondPackage[]
): DiamondPackage[] {
  return packages;
}
