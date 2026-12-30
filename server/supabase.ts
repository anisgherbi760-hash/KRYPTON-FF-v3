import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AccountCheckLog,
  AdminAuditLog,
  AdminRole,
  AiConversationRecord,
  AiSystemSettings,
  Complaint,
  DnaCardRecord,
  GameType,
  KryptonChallengeType,
  PubgCheckLog,
  PushCampaignRecord,
  ServerRegion,
  SupabaseDiagnosticStatus,
  UserNotification,
} from '../src/types/krypton.ts';
import {
  createDefaultProvidersRegistry,
  createDefaultPubgProvidersRegistry,
  createSeedAllowlistFromEnv,
  DEFAULT_AI_SETTINGS,
  getDb,
  getEnvProviderConfig,
  normalizeAdminPermissions,
  normalizeStoredProviderConfig,
  normalizeStoredProvidersRegistry,
  type StoredAiIntegrationsRegistry,
  type StoredApiCredentialRecord,
  normalizeStoredPubgProvidersRegistry,
  sanitizeProviderForPersistence,
  sanitizePubgProviderForPersistence,
  type StoredAdminAllowlistRecord,
  type StoredApiProviderConfig,
  type StoredApiProvidersRegistry,
  type StoredHumanChallengeRecord,
  type StoredPubgProvidersRegistry,
  type StoredPushSubscriptionRecord,
  type StoredUserRecord,
} from './store.ts';

let adminClient: SupabaseClient | null = null;
let adminClientSignature = '';
let publicClient: SupabaseClient | null = null;
let publicClientSignature = '';

const APP_SETTING_TTL_MS = 60_000;
const APP_SETTING_FAIL_BACKOFF_MS = 45_000;
const APP_SETTING_TIMEOUT_MS = 4_500;
const ENTITY_CACHE_TIMEOUT_MS = 4_000;
const USER_CACHE_TTL_MS = 20_000;
const COMPLAINTS_CACHE_TTL_MS = 20_000;
const NOTIFICATIONS_CACHE_TTL_MS = 20_000;
const ALLOWLIST_CACHE_TTL_MS = 30_000;
const OWNER_SEEDS_OK_TTL_MS = 10 * 60_000;
const OWNER_SEEDS_FAIL_TTL_MS = 60_000;

interface CachedAppSetting {
  hit: boolean;
  value: unknown;
  expiresAt: number;
}

interface TtlEntry<T> {
  value: T;
  expiresAt: number;
}

const appSettingsCache = new Map<string, CachedAppSetting>();
const appSettingsInFlight = new Map<string, Promise<CachedAppSetting>>();
const appSettingsLocks = new Map<string, Promise<unknown>>();
const FORBIDDEN_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
let supabaseSettingsUnreachableUntil = 0;
let appSettingsAtomicRpcMissingUntil = 0;
const APP_SETTINGS_RPC_MISSING_RETRY_MS = 60_000;

function canUseAppSettingsAtomicRpc(): boolean {
  return Date.now() >= appSettingsAtomicRpcMissingUntil;
}

function markAppSettingsAtomicRpcMissing(): void {
  appSettingsAtomicRpcMissingUntil = Date.now() + APP_SETTINGS_RPC_MISSING_RETRY_MS;
}

export function withAppSettingLock<T>(
  key: string,
  fn: () => Promise<T>
): Promise<T> {
  const prev = appSettingsLocks.get(key) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  const cleanup = next.then(
    () => undefined,
    () => undefined
  );
  appSettingsLocks.set(key, cleanup);
  void cleanup.then(() => {
    if (appSettingsLocks.get(key) === cleanup) {
      appSettingsLocks.delete(key);
    }
  });
  return next;
}

function isMissingRpcOrVersionColumnError(
  error: { code?: string | null; message?: string | null } | null | undefined
): boolean {
  if (!error) return false;
  const code = String(error.code || '').toUpperCase();
  const msg = String(error.message || '').toLowerCase();
  return (
    code === '42883' ||
    code === 'PGRST202' ||
    code === '42703' ||
    code === 'PGRST204' ||
    msg.includes('could not find the function') ||
    (msg.includes('function') && msg.includes('does not exist')) ||
    (msg.includes('column') && msg.includes('version') && msg.includes('does not exist'))
  );
}

const userByIdCache = new Map<string, TtlEntry<StoredUserRecord | null>>();
const userByIdInFlight = new Map<
  string,
  Promise<
    | { ok: true; user: StoredUserRecord | null }
    | { ok: false; code: SupabaseLookupErrorCode; error: string }
  >
>();

const complaintsByUserCache = new Map<string, TtlEntry<Complaint[]>>();
const complaintsByUserInFlight = new Map<string, Promise<Complaint[]>>();

const notificationsByUserCache = new Map<string, TtlEntry<UserNotification[]>>();
const notificationsByUserInFlight = new Map<string, Promise<UserNotification[]>>();

const adminAllowlistByEmailCache = new Map<
  string,
  TtlEntry<StoredAdminAllowlistRecord | null>
>();
const adminAllowlistByEmailInFlight = new Map<
  string,
  Promise<StoredAdminAllowlistRecord | null>
>();

let ownerSeedsEnsuredUntil = 0;
let ownerSeedsInFlight: Promise<void> | null = null;

export function invalidateUserCache(id?: string): void {
  if (id) {
    userByIdCache.delete(id);
    userByIdInFlight.delete(id);
  } else {
    userByIdCache.clear();
    userByIdInFlight.clear();
  }
}

export function invalidateComplaintsCache(userId?: string): void {
  if (userId) {
    complaintsByUserCache.delete(userId);
    complaintsByUserInFlight.delete(userId);
  } else {
    complaintsByUserCache.clear();
    complaintsByUserInFlight.clear();
  }
}

export function invalidateNotificationsCache(userId?: string): void {
  if (userId) {
    notificationsByUserCache.delete(userId);
    notificationsByUserInFlight.delete(userId);
  } else {
    notificationsByUserCache.clear();
    notificationsByUserInFlight.clear();
  }
}

export function invalidateAdminAllowlistCache(email?: string): void {
  if (email) {
    const norm = email.trim().toLowerCase();
    adminAllowlistByEmailCache.delete(norm);
    adminAllowlistByEmailInFlight.delete(norm);
  } else {
    adminAllowlistByEmailCache.clear();
    adminAllowlistByEmailInFlight.clear();
  }
}

export function invalidateAppSettingCache(key?: string): void {
  if (key) {
    appSettingsCache.delete(key);
    appSettingsInFlight.delete(key);
  } else {
    appSettingsCache.clear();
    appSettingsInFlight.clear();
    supabaseSettingsUnreachableUntil = 0;
    appSettingsAtomicRpcMissingUntil = 0;
  }
}

async function readAppSettingRawCached(key: string): Promise<CachedAppSetting> {
  const client = getSupabaseAdmin();
  if (!client) {
    return { hit: false, value: null, expiresAt: 0 };
  }
  const now = Date.now();
  const cached = appSettingsCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached;
  }
  if (supabaseSettingsUnreachableUntil > now) {
    return { hit: false, value: null, expiresAt: supabaseSettingsUnreachableUntil };
  }
  const existingFlight = appSettingsInFlight.get(key);
  if (existingFlight) {
    return existingFlight;
  }

  const flight = (async (): Promise<CachedAppSetting> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), APP_SETTING_TIMEOUT_MS);
    try {
      const { data, error } = await client
        .from('app_settings')
        .select('value')
        .eq('key', key)
        .abortSignal(controller.signal)
        .maybeSingle();

      if (error) {
        const msg = String(error.message || '');
        if (/abort|timeout|fetch failed|network|enotfound|econn/i.test(msg)) {
          supabaseSettingsUnreachableUntil = Date.now() + APP_SETTING_FAIL_BACKOFF_MS;
        }
        const entry: CachedAppSetting = {
          hit: false,
          value: null,
          expiresAt: Date.now() + APP_SETTING_FAIL_BACKOFF_MS,
        };
        appSettingsCache.set(key, entry);
        return entry;
      }

      supabaseSettingsUnreachableUntil = 0;
      const hasVal = data?.value !== undefined && data?.value !== null;
      const entry: CachedAppSetting = {
        hit: hasVal,
        value: hasVal ? data.value : null,
        expiresAt: Date.now() + APP_SETTING_TTL_MS,
      };
      appSettingsCache.set(key, entry);
      return entry;
    } catch {
      supabaseSettingsUnreachableUntil = Date.now() + APP_SETTING_FAIL_BACKOFF_MS;
      const entry: CachedAppSetting = {
        hit: false,
        value: null,
        expiresAt: Date.now() + APP_SETTING_FAIL_BACKOFF_MS,
      };
      appSettingsCache.set(key, entry);
      return entry;
    } finally {
      clearTimeout(timer);
      appSettingsInFlight.delete(key);
    }
  })();

  appSettingsInFlight.set(key, flight);
  return flight;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
}

export function getSupabaseAdmin(): SupabaseClient | null {
  if (!isSupabaseConfigured()) {
    adminClient = null;
    adminClientSignature = '';
    return null;
  }
  const url = process.env.SUPABASE_URL!.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!.trim();
  const signature = `${url}::${key}`;
  if (!adminClient || adminClientSignature !== signature) {
    adminClient = createClient(url, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
    adminClientSignature = signature;
  }
  return adminClient;
}

export function getSupabasePublic(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL?.trim();
  const anonKey = process.env.SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) {
    publicClient = null;
    publicClientSignature = '';
    return null;
  }
  const signature = `${url}::${anonKey}`;
  if (!publicClient || publicClientSignature !== signature) {
    publicClient = createClient(url, anonKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
    publicClientSignature = signature;
  }
  return publicClient;
}

const REQUIRED_CORE_TABLES = [
  'users',
  'account_check_logs',
  'pubg_check_logs',
  'dna_cards',
  'complaints',
  'user_notifications',
  'app_settings',
  'human_challenges',
  'admin_allowlist',
  'admin_audit_logs',
] as const;

export type SupabaseLookupErrorCode =
  | 'SCHEMA_MISSING_TABLE'
  | 'DATABASE_UNAVAILABLE';

export function isSupabaseMissingTableError(
  error: { code?: string | null; message?: string | null } | null | undefined
): boolean {
  if (!error) return false;
  const code = String(error.code || '').toUpperCase();
  const msg = String(error.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    (msg.includes('relation') && msg.includes('does not exist'))
  );
}

const OPTIONAL_USERS_COLUMNS = new Set([
  'avatar_url',
  'previous_avatar_url',
  'preferred_language',
  'preferred_theme',
  'full_name',
  'favorite_uid',
  'terms_accepted_at',
  'last_login_at',
  'token_version',
  'password_changed_at',
]);

function extractMissingUsersColumn(
  error: { code?: string | null; message?: string | null } | null | undefined
): string | null {
  if (!error?.message) return null;
  const msg = String(error.message);
  // PostgREST PGRST204: Could not find the 'avatar_url' column of 'users' in the schema cache
  const pgrstMatch = msg.match(/Could not find the ['"]([a-zA-Z0-9_]+)['"] column/i);
  if (pgrstMatch && OPTIONAL_USERS_COLUMNS.has(pgrstMatch[1])) {
    return pgrstMatch[1];
  }
  // Postgres 42703: column "avatar_url" of relation "users" does not exist
  const pgMatch = msg.match(/column\s+["']?(?:users\.)?([a-zA-Z0-9_]+)["']?.*does not exist/i);
  if (pgMatch && OPTIONAL_USERS_COLUMNS.has(pgMatch[1])) {
    return pgMatch[1];
  }
  return null;
}

function getSupabaseHostSafe(): string {
  const raw = process.env.SUPABASE_URL?.trim();
  if (!raw) return 'unconfigured';
  try {
    return new URL(raw).host;
  } catch {
    return 'invalid-url';
  }
}

const AVATAR_STORAGE_BUCKET = 'user-avatars';
const LEGACY_AVATAR_STORAGE_BUCKET = 'profile-avatars';
const AVATAR_BUCKET_OPTIONS = {
  public: false,
  fileSizeLimit: 5242880,
  allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
};

export async function ensureAvatarStorageBucketInSupabase(
  client: SupabaseClient
): Promise<{ ok: boolean; created?: boolean; error?: string }> {
  try {
    const { data: buckets, error: listErr } = await client.storage.listBuckets();
    if (!listErr && Array.isArray(buckets)) {
      const exists = buckets.some(
        (b) => b.id === AVATAR_STORAGE_BUCKET || b.name === AVATAR_STORAGE_BUCKET
      );
      if (exists) {
        return { ok: true, created: false };
      }

      const { error: createErr } = await client.storage.createBucket(
        AVATAR_STORAGE_BUCKET,
        AVATAR_BUCKET_OPTIONS
      );
      if (!createErr) {
        return { ok: true, created: true };
      }
      const createMsg = String(createErr.message || '').toLowerCase();
      if (createMsg.includes('already exists') || createMsg.includes('duplicate')) {
        return { ok: true, created: false };
      }
      return { ok: false, error: createErr.message };
    }

    // Fallback when listBuckets is restricted/unavailable: check bucket directly or create it
    if (typeof client.storage.getBucket === 'function') {
      const { data: existingBucket, error: getErr } = await client.storage.getBucket(
        AVATAR_STORAGE_BUCKET
      );
      if (!getErr && existingBucket) {
        return { ok: true, created: false };
      }
    }

    const { error: createErr } = await client.storage.createBucket(
      AVATAR_STORAGE_BUCKET,
      AVATAR_BUCKET_OPTIONS
    );
    if (!createErr) {
      return { ok: true, created: true };
    }
    const createMsg = String(createErr.message || '').toLowerCase();
    if (createMsg.includes('already exists') || createMsg.includes('duplicate')) {
      return { ok: true, created: false };
    }
    return {
      ok: false,
      error: listErr?.message || createErr.message || 'Storage bucket unavailable',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Storage bucket check failed',
    };
  }
}

export async function getSupabaseDiagnostics(): Promise<SupabaseDiagnosticStatus> {
  const missingEnvVars: string[] = [];
  if (!process.env.SUPABASE_URL?.trim()) missingEnvVars.push('SUPABASE_URL');
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    missingEnvVars.push('SUPABASE_SERVICE_ROLE_KEY');
  }

  const timestamp = new Date().toISOString();
  if (missingEnvVars.length > 0) {
    return {
      configured: false,
      connected: false,
      status: 'missing_env',
      latencyMs: null,
      missingEnvVars,
      missingTables: [],
      storageBucketOk: null,
      error: `متغيرات اتصال قاعدة البيانات مفقودة: ${missingEnvVars.join(', ')}`,
      details: `Missing required environment variable(s): ${missingEnvVars.join(', ')}`,
      timestamp,
    };
  }

  const client = getSupabaseAdmin();
  if (!client) {
    return {
      configured: false,
      connected: false,
      status: 'missing_env',
      latencyMs: null,
      missingEnvVars: ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'],
      missingTables: [],
      storageBucketOk: null,
      error: 'تعذّر إنشاء عميل Supabase على الخادم.',
      details: 'Supabase client initialization failed.',
      timestamp,
    };
  }

  const started = Date.now();
  try {
    const missingTables: string[] = [];
    let authOrRlsError: string | null = null;
    let connError: string | null = null;
    const supabaseHost = getSupabaseHostSafe();

    const checks = await Promise.all(
      REQUIRED_CORE_TABLES.map(async (tableName) => {
        const res = await client.from(tableName).select('*').limit(0);
        return { tableName, error: res.error };
      })
    );

    for (const item of checks) {
      if (!item.error) continue;
      const msg = item.error.message || '';
      const code = (item.error as { code?: string }).code || '';
      const lower = msg.toLowerCase();
      if (isSupabaseMissingTableError(item.error)) {
        missingTables.push(item.tableName);
      } else if (
        lower.includes('invalid api key') ||
        lower.includes('jwt') ||
        lower.includes('permission denied') ||
        code === '42501'
      ) {
        authOrRlsError = msg;
      } else {
        connError = msg;
      }
    }

    let storageBucketOk: boolean | null = null;
    let storageBucketError: string | null = null;
    if (!authOrRlsError) {
      const bucketRes = await ensureAvatarStorageBucketInSupabase(client);
      storageBucketOk = bucketRes.ok;
      storageBucketError = bucketRes.error ?? null;
    }

    const latencyMs = Date.now() - started;

    if (authOrRlsError) {
      return {
        configured: true,
        connected: false,
        status: 'auth_or_rls_error',
        latencyMs,
        missingEnvVars: [],
        missingTables,
        storageBucketOk,
        error: 'فشل التحقق من صلاحيات SUPABASE_SERVICE_ROLE_KEY أو سياسات RLS.',
        details: `${authOrRlsError} (host=${supabaseHost})`,
        timestamp,
      };
    }

    if (missingTables.length > 0) {
      const isOnlyUsers = missingTables.length === 1 && missingTables[0] === 'users';
      const hasV4Tables = missingTables.some((name) =>
        ['pubg_check_logs', 'dna_cards'].includes(name)
      );
      const migrationHint = isOnlyUsers
        ? 'supabase/migrations/20261211_create_public_users.sql'
        : hasV4Tables
        ? 'supabase/migrations/20261216_fix_missing_tables_rls_and_storage.sql'
        : 'supabase/schema.sql';
      const storageNote =
        storageBucketOk === false && storageBucketError
          ? ` Storage bucket "${AVATAR_STORAGE_BUCKET}" error: ${storageBucketError}.`
          : '';
      return {
        configured: true,
        connected: false,
        status: 'schema_error',
        latencyMs,
        missingEnvVars: [],
        missingTables,
        storageBucketOk,
        error: `الاتصال يعمل لكن جداول SQL مفقودة (${missingTables.join(', ')}). شغّل ${migrationHint} في Supabase SQL Editor للمشروع (${supabaseHost}).`,
        details: `Missing tables on ${supabaseHost}: ${missingTables.join(', ')}. Run ${migrationHint} + NOTIFY pgrst, 'reload schema'.${storageNote}`,
        timestamp,
      };
    }

    if (connError) {
      return {
        configured: true,
        connected: false,
        status: 'connection_error',
        latencyMs,
        missingEnvVars: [],
        missingTables: [],
        storageBucketOk,
        error: `خطأ اتصال Supabase: ${connError}`,
        details: connError,
        timestamp,
      };
    }

    let avatarSchemaWarning: string | null = null;
    try {
      const colRes = await client
        .from('users')
        .select('id,avatar_url,previous_avatar_url')
        .limit(0);
      if (colRes.error) {
        const missingCol = extractMissingUsersColumn(colRes.error);
        if (missingCol) {
          avatarSchemaWarning = `Column "${missingCol}" missing in public.users schema cache. Run supabase/migrations/20261219_fix_users_avatar_columns_and_reload.sql.`;
        }
      }
    } catch {
      // Non-fatal check
    }

    return {
      configured: true,
      connected: true,
      status: 'healthy',
      latencyMs,
      missingEnvVars: [],
      missingTables: [],
      storageBucketOk,
      error: null,
      details:
        avatarSchemaWarning ||
        (storageBucketOk === false
          ? `All core tables reachable; storage bucket "${AVATAR_STORAGE_BUCKET}" inaccessible${storageBucketError ? ` (${storageBucketError})` : ''}.`
          : 'All core tables and schema checks passed.'),
      timestamp,
    };
  } catch (err) {
    const latencyMs = Date.now() - started;
    const msg = err instanceof Error ? err.message : 'Connection failed';
    return {
      configured: true,
      connected: false,
      status: 'connection_error',
      latencyMs,
      missingEnvVars: [],
      missingTables: [],
      storageBucketOk: null,
      error: `تعذّر الاتصال بخادم Supabase: ${msg}`,
      details: msg,
      timestamp,
    };
  }
}

export async function checkSupabaseHealth(): Promise<{
  configured: boolean;
  connected: boolean;
  status?: SupabaseDiagnosticStatus['status'];
  missingEnvVars?: string[];
  missingTables?: string[];
  latencyMs?: number | null;
  storageBucketOk?: boolean | null;
  error?: string;
}> {
  const diag = await getSupabaseDiagnostics();
  return {
    configured: diag.configured,
    connected: diag.connected,
    status: diag.status,
    missingEnvVars: diag.missingEnvVars,
    missingTables: diag.missingTables,
    latencyMs: diag.latencyMs,
    storageBucketOk: diag.storageBucketOk,
    error: diag.error || undefined,
  };
}

function mapUserRow(row: Record<string, unknown>): StoredUserRecord {
  const id = String(row.id);
  return {
    id,
    username: String(row.username),
    fullName: row.full_name ? String(row.full_name) : String(row.username),
    email: String(row.email).toLowerCase(),
    phone: String(row.phone),
    favoriteUid: row.favorite_uid ? String(row.favorite_uid) : undefined,
    avatarUrl: row.avatar_url ? String(row.avatar_url) : null,
    previousAvatarUrl: row.previous_avatar_url ? String(row.previous_avatar_url) : null,
    preferredLanguage:
      (row.preferred_language as 'ar' | 'en' | 'fr') || undefined,
    preferredTheme: (row.preferred_theme as 'dark' | 'light') || undefined,
    role: row.role === 'admin' ? 'admin' : 'user',
    status: row.status === 'suspended' ? 'suspended' : 'active',
    passwordHash: String(row.password_hash),
    emailVerified: Boolean(row.email_verified),
    verificationToken: row.verification_token_hash
      ? String(row.verification_token_hash)
      : null,
    verificationExpiresAt: row.verification_expires_at
      ? String(row.verification_expires_at)
      : null,
    resetToken: row.reset_token_hash ? String(row.reset_token_hash) : null,
    resetExpiresAt: row.reset_expires_at ? String(row.reset_expires_at) : null,
    authProvider: (row.auth_provider as StoredUserRecord['authProvider']) || 'local',
    termsAcceptedAt: row.terms_accepted_at
      ? String(row.terms_accepted_at)
      : null,
    lastLoginAt: row.last_login_at ? String(row.last_login_at) : null,
    lastIpAddress: row.last_ip_address ? String(row.last_ip_address) : null,
    lastIpSource: row.last_ip_source ? String(row.last_ip_source) : null,
    lastBrowser: row.last_browser ? String(row.last_browser) : null,
    lastOs: row.last_os ? String(row.last_os) : null,
    lastDeviceCategory: row.last_device_category
      ? (String(row.last_device_category) as StoredUserRecord['lastDeviceCategory'])
      : null,
    lastCountry: row.last_country ? String(row.last_country) : null,
    lastRegion: row.last_region ? String(row.last_region) : null,
    lastCity: row.last_city ? String(row.last_city) : null,
    lastTimezone: row.last_timezone ? String(row.last_timezone) : null,
    lastGeoSource: row.last_geo_source ? String(row.last_geo_source) : null,
    tokenVersion:
      typeof row.token_version === 'number' && Number.isFinite(row.token_version)
        ? row.token_version
        : 1,
    passwordChangedAt: row.password_changed_at
      ? String(row.password_changed_at)
      : null,
    createdAt: String(row.created_at),
  };
}

function mapComplaintRow(row: Record<string, unknown>): Complaint {
  return {
    id: String(row.id),
    complaintCode: String(row.complaint_code),
    userId: String(row.user_id),
    userEmail: String(row.user_email),
    userName: String(row.user_name),
    category: row.category as Complaint['category'],
    title: String(row.title),
    details: String(row.details),
    orderCode: row.order_code ? String(row.order_code) : undefined,
    status: row.status as Complaint['status'],
    aiAutoReplied: Boolean(row.ai_auto_replied),
    escalatedToAdmin: Boolean(row.escalated_to_admin),
    unreadByUser: Boolean(row.unread_by_user),
    messages: Array.isArray(row.messages)
      ? (row.messages as Complaint['messages'])
      : [],
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapNotificationRow(row: Record<string, unknown>): UserNotification {
  const rawType = String(row.type || 'system_notice');
  const type: UserNotification['type'] =
    rawType === 'complaint_reply' || rawType === 'system_notice'
      ? rawType
      : 'system_notice';
  return {
    id: String(row.id),
    userId: String(row.user_id),
    type,
    title: String(row.title),
    body: String(row.body),
    complaintCode: row.complaint_code
      ? String(row.complaint_code)
      : undefined,
    game:
      row.order_code === 'pubg' || row.order_code === 'freefire'
        ? (row.order_code as GameType)
        : undefined,
    read: Boolean(row.read),
    createdAt: String(row.created_at),
  };
}

// ==================================================
// USERS (public.users single source of truth)
// ==================================================

function buildUsersTableError(
  operation: string,
  error: { code?: string | null; message?: string | null }
): { code: SupabaseLookupErrorCode; error: string } {
  const host = getSupabaseHostSafe();
  if (isSupabaseMissingTableError(error)) {
    console.error(
      `[Supabase] ${operation} schema error (host=${host}, code=${error.code || 'unknown'}): ${error.message || 'public.users missing'}`
    );
    return {
      code: 'SCHEMA_MISSING_TABLE',
      error: `Missing table 'public.users' on Supabase (${host}). Run supabase/migrations/20261211_create_public_users.sql in Supabase SQL Editor.`,
    };
  }
  console.error(
    `[Supabase] ${operation} failed (host=${host}, code=${error.code || 'unknown'}): ${error.message || 'unknown error'}`
  );
  return {
    code: 'DATABASE_UNAVAILABLE',
    error: error.message || 'Supabase query failed.',
  };
}

export async function lookupUserByEmailInSupabase(
  email: string
): Promise<
  | { ok: true; user: StoredUserRecord | null }
  | { ok: false; code: SupabaseLookupErrorCode; error: string }
> {
  const client = getSupabaseAdmin();
  if (!client) {
    const localUser = getDb().users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase()) ?? null;
    return { ok: true, user: localUser };
  }
  try {
    const { data, error } = await client
      .from('users')
      .select('*')
      .eq('email', email.trim().toLowerCase())
      .maybeSingle();
    if (error) {
      const msg = String(error.message || '').toLowerCase();
      if (msg.includes('fetch failed') || msg.includes('network') || isSupabaseMissingTableError(error)) {
        console.warn(`[Supabase] lookupUserByEmailInSupabase network/schema fallback to local db: ${error.message}`);
        const localUser = getDb().users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase()) ?? null;
        return { ok: true, user: localUser };
      }
      const classified = buildUsersTableError('lookupUserByEmailInSupabase', error);
      return { ok: false, ...classified };
    }
    return {
      ok: true,
      user: data ? mapUserRow(data as Record<string, unknown>) : null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Supabase query error.';
    const msgLower = message.toLowerCase();
    if (msgLower.includes('fetch failed') || msgLower.includes('network') || msgLower.includes('enotfound') || msgLower.includes('econnrefused')) {
      console.warn(`[Supabase] lookupUserByEmailInSupabase exception fallback to local db: ${message}`);
      const localUser = getDb().users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase()) ?? null;
      return { ok: true, user: localUser };
    }
    console.error(
      `[Supabase] lookupUserByEmailInSupabase exception (host=${getSupabaseHostSafe()}):`,
      message
    );
    return { ok: false, code: 'DATABASE_UNAVAILABLE', error: message };
  }
}

export async function lookupUserByIdInSupabase(
  id: string
): Promise<
  | { ok: true; user: StoredUserRecord | null }
  | { ok: false; code: SupabaseLookupErrorCode; error: string }
> {
  const client = getSupabaseAdmin();
  if (!client) {
    const localUser = getDb().users.find((u) => u.id === id) ?? null;
    return { ok: true, user: localUser };
  }
  const now = Date.now();
  const cached = userByIdCache.get(id);
  if (cached && cached.expiresAt > now) {
    return { ok: true, user: cached.value };
  }
  const existing = userByIdInFlight.get(id);
  if (existing) {
    return existing;
  }
  const flight = (async (): Promise<
    | { ok: true; user: StoredUserRecord | null }
    | { ok: false; code: SupabaseLookupErrorCode; error: string }
  > => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ENTITY_CACHE_TIMEOUT_MS);
    try {
      const { data, error } = await client
        .from('users')
        .select('*')
        .eq('id', id)
        .abortSignal(controller.signal)
        .maybeSingle();
      if (error) {
        const msg = String(error.message || '').toLowerCase();
        if (msg.includes('fetch failed') || msg.includes('network') || isSupabaseMissingTableError(error)) {
          const localUser = getDb().users.find((u) => u.id === id) ?? null;
          return { ok: true, user: localUser };
        }
        const classified = buildUsersTableError('lookupUserByIdInSupabase', error);
        return { ok: false, ...classified };
      }
      const user = data ? mapUserRow(data as Record<string, unknown>) : null;
      userByIdCache.set(id, {
        value: user,
        expiresAt: Date.now() + USER_CACHE_TTL_MS,
      });
      return { ok: true, user };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Supabase query error.';
      const msgLower = message.toLowerCase();
      if (msgLower.includes('fetch failed') || msgLower.includes('network') || msgLower.includes('enotfound') || msgLower.includes('econnrefused')) {
        const localUser = getDb().users.find((u) => u.id === id) ?? null;
        return { ok: true, user: localUser };
      }
      console.error(
        `[Supabase] lookupUserByIdInSupabase exception (host=${getSupabaseHostSafe()}):`,
        message
      );
      return { ok: false, code: 'DATABASE_UNAVAILABLE', error: message };
    } finally {
      clearTimeout(timer);
      userByIdInFlight.delete(id);
    }
  })();
  userByIdInFlight.set(id, flight);
  return flight;
}

export async function findUserByEmailFromSupabase(
  email: string
): Promise<StoredUserRecord | null> {
  const res = await lookupUserByEmailInSupabase(email);
  return res.ok ? res.user : null;
}

export async function findUserByIdFromSupabase(
  id: string
): Promise<StoredUserRecord | null> {
  const res = await lookupUserByIdInSupabase(id);
  return res.ok ? res.user : null;
}

export async function createUserInSupabase(
  user: StoredUserRecord
): Promise<
  | { ok: true; user: StoredUserRecord }
  | {
      ok: false;
      conflict?: boolean;
      code?: SupabaseLookupErrorCode;
      error: string;
    }
> {
  const client = getSupabaseAdmin();
  if (!client) {
    return {
      ok: false,
      code: 'DATABASE_UNAVAILABLE',
      error: 'Supabase not configured.',
    };
  }
  const insertPayload: Record<string, unknown> = {
    id: user.id,
    username: user.username,
    full_name: user.fullName ?? user.username,
    email: user.email.toLowerCase(),
    phone: user.phone,
    favorite_uid: user.favoriteUid ?? null,
    role: user.role === 'admin' ? 'admin' : 'user',
    status: user.status ?? 'active',
    password_hash: user.passwordHash,
    email_verified: user.emailVerified,
    verification_token_hash: user.verificationToken,
    verification_expires_at: user.verificationExpiresAt,
    reset_token_hash: user.resetToken,
    reset_expires_at: user.resetExpiresAt,
    auth_provider: user.authProvider,
    terms_accepted_at: user.termsAcceptedAt ?? null,
    last_login_at: user.lastLoginAt ?? null,
    avatar_url: user.avatarUrl ?? null,
    preferred_language: user.preferredLanguage ?? 'ar',
    preferred_theme: user.preferredTheme ?? 'dark',
    created_at: user.createdAt,
    previous_avatar_url: user.previousAvatarUrl ?? null,
    token_version: user.tokenVersion ?? 1,
    password_changed_at: user.passwordChangedAt ?? null,
  };
  try {
    let data: unknown = null;
    let error: { code?: string; message?: string } | null = null;

    for (let attempt = 0; attempt < 18; attempt += 1) {
      const res = await client.from('users').insert(insertPayload).select('*').single();
      data = res.data;
      error = res.error;
      if (!error) break;

      if (isSupabaseMissingTableError(error)) break;

      if (error.message?.includes('users_auth_provider_check') && insertPayload.auth_provider !== 'supabase') {
        insertPayload.auth_provider = 'supabase';
        continue;
      }
      if (error.message?.includes('users_role_check') && insertPayload.role === 'admin') {
        console.warn(
          '[Supabase] users_role_check rejected role="admin". Run supabase/migrations/20261211_create_public_users.sql to allow admin role in public.users.'
        );
        insertPayload.role = 'user';
        continue;
      }

      const missingCol = extractMissingUsersColumn(error);
      if (missingCol && missingCol in insertPayload) {
        console.warn(
          `[Supabase] Optional column "${missingCol}" missing on public.users insert; retrying without it. Run supabase/migrations/20261219_fix_users_avatar_columns_and_reload.sql.`
        );
        delete insertPayload[missingCol];
        continue;
      }
      break;
    }

    if (error) {
      if (error.code === '23505') {
        return {
          ok: false,
          conflict: true,
          error: 'يوجد حساب مسجّل بهذا البريد الإلكتروني مسبقاً.',
        };
      }
      const classified = buildUsersTableError('createUserInSupabase', error);
      return { ok: false, ...classified };
    }
    return { ok: true, user: mapUserRow(data as Record<string, unknown>) };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Supabase insert error.';
    return { ok: false, code: 'DATABASE_UNAVAILABLE', error: message };
  }
}

export async function updateUserInSupabase(
  id: string,
  patch: Partial<
    Pick<
      StoredUserRecord,
      | 'emailVerified'
      | 'verificationToken'
      | 'verificationExpiresAt'
      | 'resetToken'
      | 'resetExpiresAt'
      | 'passwordHash'
      | 'username'
      | 'fullName'
      | 'phone'
      | 'favoriteUid'
      | 'role'
      | 'status'
      | 'authProvider'
      | 'lastLoginAt'
      | 'tokenVersion'
      | 'passwordChangedAt'
      | 'avatarUrl'
      | 'previousAvatarUrl'
      | 'preferredLanguage'
      | 'preferredTheme'
    >
  >
): Promise<{ ok: boolean; code?: SupabaseLookupErrorCode; error?: string }> {
  const client = getSupabaseAdmin();
  if (!client) {
    return {
      ok: false,
      code: 'DATABASE_UNAVAILABLE',
      error: 'Supabase not configured.',
    };
  }

  const rowPatch: Record<string, unknown> = {};
  if (patch.emailVerified !== undefined)
    rowPatch.email_verified = patch.emailVerified;
  if (patch.verificationToken !== undefined)
    rowPatch.verification_token_hash = patch.verificationToken;
  if (patch.verificationExpiresAt !== undefined)
    rowPatch.verification_expires_at = patch.verificationExpiresAt;
  if (patch.resetToken !== undefined)
    rowPatch.reset_token_hash = patch.resetToken;
  if (patch.resetExpiresAt !== undefined)
    rowPatch.reset_expires_at = patch.resetExpiresAt;
  if (patch.passwordHash !== undefined)
    rowPatch.password_hash = patch.passwordHash;
  if (patch.username !== undefined) rowPatch.username = patch.username;
  if (patch.fullName !== undefined) rowPatch.full_name = patch.fullName;
  if (patch.phone !== undefined) rowPatch.phone = patch.phone;
  if (patch.favoriteUid !== undefined)
    rowPatch.favorite_uid = patch.favoriteUid ?? null;
  if (patch.role !== undefined)
    rowPatch.role = patch.role === 'admin' ? 'admin' : 'user';
  if (patch.status !== undefined) rowPatch.status = patch.status;
  if (patch.authProvider !== undefined)
    rowPatch.auth_provider = patch.authProvider;
  if (patch.lastLoginAt !== undefined)
    rowPatch.last_login_at = patch.lastLoginAt ?? null;
  if (patch.tokenVersion !== undefined)
    rowPatch.token_version = patch.tokenVersion;
  if (patch.passwordChangedAt !== undefined)
    rowPatch.password_changed_at = patch.passwordChangedAt ?? null;
  if (patch.avatarUrl !== undefined)
    rowPatch.avatar_url = patch.avatarUrl ?? null;
  if (patch.previousAvatarUrl !== undefined)
    rowPatch.previous_avatar_url = patch.previousAvatarUrl ?? null;
  if (patch.preferredLanguage !== undefined)
    rowPatch.preferred_language = patch.preferredLanguage ?? null;
  if (patch.preferredTheme !== undefined)
    rowPatch.preferred_theme = patch.preferredTheme ?? null;

  try {
    let error: { code?: string; message?: string } | null = null;
    for (let attempt = 0; attempt < 18; attempt += 1) {
      if (Object.keys(rowPatch).length === 0) {
        error = null;
        break;
      }
      const res = await client.from('users').update(rowPatch).eq('id', id);
      error = res.error;
      if (!error) break;
      if (isSupabaseMissingTableError(error)) break;

      if (
        error.message?.includes('users_auth_provider_check') &&
        rowPatch.auth_provider === 'firebase'
      ) {
        rowPatch.auth_provider = 'supabase';
        continue;
      }
      if (error.message?.includes('users_role_check') && 'role' in rowPatch) {
        console.warn(
          '[Supabase] users_role_check rejected role="admin" on update. Run supabase/migrations/20261211_create_public_users.sql.'
        );
        delete rowPatch.role;
        continue;
      }

      const missingCol = extractMissingUsersColumn(error);
      if (missingCol && missingCol in rowPatch) {
        console.warn(
          `[Supabase] Optional column "${missingCol}" missing on public.users update; retrying without it. Run supabase/migrations/20261219_fix_users_avatar_columns_and_reload.sql.`
        );
        delete rowPatch[missingCol];
        continue;
      }
      break;
    }
    if (error) {
      const classified = buildUsersTableError('updateUserInSupabase', error);
      return { ok: false, ...classified };
    }
    invalidateUserCache(id);
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Supabase update error.';
    return { ok: false, code: 'DATABASE_UNAVAILABLE', error: message };
  }
}

export async function upsertOAuthUserInSupabase(params: {
  id: string;
  email: string;
  username: string;
  authProvider: 'google' | 'tiktok';
  passwordHash: string;
}): Promise<
  | { ok: true; user: StoredUserRecord }
  | { ok: false; code?: SupabaseLookupErrorCode; error: string }
> {
  const lookup = await lookupUserByEmailInSupabase(params.email);
  if (!lookup.ok) {
    return { ok: false, code: lookup.code, error: lookup.error };
  }
  const existing = lookup.user;
  const now = new Date().toISOString();
  if (existing) {
    const upd = await updateUserInSupabase(existing.id, {
      emailVerified: true,
      lastLoginAt: now,
    });
    if (!upd.ok) {
      return {
        ok: false,
        code: upd.code,
        error: upd.error || 'Failed to update existing user.',
      };
    }
    existing.emailVerified = true;
    existing.lastLoginAt = now;
    return { ok: true, user: existing };
  }
  const newUser: StoredUserRecord = {
    id: params.id,
    username: params.username,
    fullName: params.username,
    email: params.email.toLowerCase(),
    phone: '',
    role: 'user',
    status: 'active',
    passwordHash: params.passwordHash,
    emailVerified: true,
    verificationToken: null,
    verificationExpiresAt: null,
    resetToken: null,
    resetExpiresAt: null,
    authProvider: 'local',
    avatarUrl: null,
    previousAvatarUrl: null,
    createdAt: now,
  };
  const created = await createUserInSupabase(newUser);
  if (!created.ok) {
    return { ok: false, code: created.code, error: created.error };
  }
  return { ok: true, user: created.user };
}

export async function countVerifiedUsersFromSupabase(): Promise<number> {
  const client = getSupabaseAdmin();
  if (!client) return 0;
  const { count, error } = await client
    .from('users')
    .select('id', { count: 'exact', head: true })
    .eq('email_verified', true);
  if (error) return 0;
  return count ?? 0;
}

export async function listAllUsersFromSupabase(
  limit = 250
): Promise<StoredUserRecord[]> {
  const client = getSupabaseAdmin();
  if (!client) return [];
  const { data, error } = await client
    .from('users')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error || !data) return [];
  return data.map((row) => mapUserRow(row as Record<string, unknown>));
}

// ==================================================
// KRYPTON DNA CARDS (SUPABASE)
// ==================================================

export async function findDnaCardByIdempotencyInSupabase(
  idempotencyKey: string
): Promise<DnaCardRecord | null> {
  const client = getSupabaseAdmin();
  if (!client) return null;
  const { data, error } = await client
    .from('dna_cards')
    .select('*')
    .eq('idempotency_key', idempotencyKey)
    .maybeSingle();
  if (error || !data) return null;
  return {
    id: String(data.id),
    certificateCode: String(data.certificate_code),
    userId: String(data.user_id),
    game: data.game === 'pubg' ? 'pubg' : 'freefire',
    uid: String(data.uid),
    nickname: String(data.nickname),
    region: String(data.region),
    level: data.level !== null && data.level !== undefined ? Number(data.level) : null,
    rank: data.rank ? String(data.rank) : null,
    guildOrClan: data.guild_or_clan ? String(data.guild_or_clan) : null,
    idempotencyKey: String(data.idempotency_key),
    profileSnapshot:
      data.profile_snapshot && typeof data.profile_snapshot === 'object'
        ? (data.profile_snapshot as Record<string, unknown>)
        : undefined,
    createdAt: String(data.created_at),
  };
}

export async function createDnaCardInSupabase(
  card: DnaCardRecord
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseAdmin();
  if (!client) return { ok: false, error: 'Supabase not configured.' };
  const { error } = await client.from('dna_cards').insert({
    id: card.id,
    certificate_code: card.certificateCode,
    user_id: card.userId,
    game: card.game,
    uid: card.uid,
    nickname: card.nickname,
    region: card.region,
    level: card.level ?? null,
    rank: card.rank ?? null,
    guild_or_clan: card.guildOrClan ?? null,
    points_cost: 0,
    idempotency_key: card.idempotencyKey,
    profile_snapshot: card.profileSnapshot ?? {},
    created_at: card.createdAt,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function listDnaCardsInSupabase(params?: {
  userId?: string;
  game?: GameType;
  limit?: number;
}): Promise<DnaCardRecord[]> {
  const client = getSupabaseAdmin();
  if (!client) return [];
  let q = client
    .from('dna_cards')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(params?.limit ?? 200);
  if (params?.userId) q = q.eq('user_id', params.userId);
  if (params?.game) q = q.eq('game', params.game);
  const { data, error } = await q;
  if (error || !data) return [];
  return data.map((row) => ({
    id: String(row.id),
    certificateCode: String(row.certificate_code),
    userId: String(row.user_id),
    game: row.game === 'pubg' ? 'pubg' : 'freefire',
    uid: String(row.uid),
    nickname: String(row.nickname),
    region: String(row.region),
    level: row.level !== null && row.level !== undefined ? Number(row.level) : null,
    rank: row.rank ? String(row.rank) : null,
    guildOrClan: row.guild_or_clan ? String(row.guild_or_clan) : null,
    idempotencyKey: String(row.idempotency_key),
    profileSnapshot:
      row.profile_snapshot && typeof row.profile_snapshot === 'object'
        ? (row.profile_snapshot as Record<string, unknown>)
        : undefined,
    createdAt: String(row.created_at),
  }));
}

export async function getPubgProvidersRegistryFromSupabase(): Promise<StoredPubgProvidersRegistry> {
  if (!isSupabaseConfigured()) return createDefaultPubgProvidersRegistry();

  const cached = await readAppSettingRawCached('pubg_api_providers_registry');
  if (!cached.hit || !cached.value || typeof cached.value !== 'object') {
    return createDefaultPubgProvidersRegistry();
  }

  return normalizeStoredPubgProvidersRegistry(
    cached.value as Partial<StoredPubgProvidersRegistry>
  );
}

/** Caller MUST already hold withAppSettingLock('pubg_api_providers_registry'). */
export async function savePubgProvidersRegistryToSupabaseUnlocked(
  registry: StoredPubgProvidersRegistry
): Promise<{ ok: boolean; error?: string }> {
  const norm = normalizeStoredPubgProvidersRegistry(registry);
  const sanitizedRegistry: StoredPubgProvidersRegistry = {
    activeProviderId: norm.activeProviderId,
    providers: norm.providers.map(sanitizePubgProviderForPersistence),
    changeLogs: norm.changeLogs.slice(0, 200),
  };

  return persistAppSettingToSupabase(
    'pubg_api_providers_registry',
    sanitizedRegistry
  );
}

export async function savePubgProvidersRegistryToSupabase(
  registry: StoredPubgProvidersRegistry
): Promise<{ ok: boolean; error?: string }> {
  return withAppSettingLock('pubg_api_providers_registry', () =>
    savePubgProvidersRegistryToSupabaseUnlocked(registry)
  );
}

export async function updatePubgProvidersRegistryAtomicallyInSupabase(
  mutator: (current: StoredPubgProvidersRegistry) => StoredPubgProvidersRegistry
): Promise<{ ok: boolean; registry: StoredPubgProvidersRegistry; error?: string }> {
  if (!isSupabaseConfigured()) {
    const def = normalizeStoredPubgProvidersRegistry(mutator(createDefaultPubgProvidersRegistry()));
    return { ok: false, registry: def, error: 'Supabase not configured.' };
  }
  const fallback = createDefaultPubgProvidersRegistry();
  const res = await updateAppSettingAtomicallyInSupabase<StoredPubgProvidersRegistry>(
    'pubg_api_providers_registry',
    fallback,
    (currentRaw) => {
      const current = normalizeStoredPubgProvidersRegistry(currentRaw);
      const next = normalizeStoredPubgProvidersRegistry(mutator(current));
      return {
        activeProviderId: next.activeProviderId,
        providers: next.providers.map(sanitizePubgProviderForPersistence),
        changeLogs: next.changeLogs.slice(0, 200),
      };
    }
  );
  const norm = normalizeStoredPubgProvidersRegistry(res.value);
  return { ok: res.ok, registry: norm, error: res.error };
}

// ==================================================
// CHECK LOGS, COMPLAINTS, NOTIFICATIONS, AI & SETTINGS
// ==================================================

export async function persistCheckLogToSupabase(
  log: AccountCheckLog
): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) return;
  const payload: Record<string, unknown> = {
    id: log.id,
    uid: log.uid,
    region: log.region,
    nickname: log.nickname,
    level: log.level,
    success: log.success !== false,
    error_message: log.errorMessage ?? null,
    checked_at: log.checkedAt,
  };
  if (log.userId) {
    payload.user_id = log.userId;
  }
  try {
    const { error } = await client.from('account_check_logs').insert(payload);
    if (error) {
      // Retry without user_id in case legacy schema has not run alter table yet
      if (error.message?.toLowerCase().includes('user_id') && 'user_id' in payload) {
        delete payload.user_id;
        try {
          await client.from('account_check_logs').insert(payload);
        } catch {
          // ignore fallback insert error
        }
        return;
      }
    }
  } catch {
    // Suppress fetch failed network errors silently when Supabase is unreachable
  }
}

export async function listRecentCheckLogsFromSupabase(
  limit = 150
): Promise<AccountCheckLog[]> {
  const client = getSupabaseAdmin();
  if (!client) return [];
  try {
    const { data, error } = await client
      .from('account_check_logs')
      .select('*')
      .order('checked_at', { ascending: false })
      .limit(limit);
    if (error || !data) {
      return [];
    }
    return data.map((row) => ({
      id: String(row.id),
      userId: row.user_id ? String(row.user_id) : null,
      uid: String(row.uid),
      region: String(row.region) as ServerRegion,
      nickname: String(row.nickname),
      level: Number(row.level),
      success: row.success === undefined ? true : Boolean(row.success),
      errorMessage: row.error_message ? String(row.error_message) : undefined,
      checkedAt: String(row.checked_at),
    }));
  } catch {
    return [];
  }
}

export async function listUserCheckLogsFromSupabase(
  userId: string,
  limit = 25
): Promise<AccountCheckLog[]> {
  const client = getSupabaseAdmin();
  if (!client || !userId) return [];
  try {
    const { data, error } = await client
      .from('account_check_logs')
      .select('*')
      .eq('user_id', userId)
      .order('checked_at', { ascending: false })
      .limit(Math.min(Math.max(limit, 1), 50));
    if (error || !data) {
      return [];
    }
    return data.map((row) => ({
      id: String(row.id),
      userId: row.user_id ? String(row.user_id) : null,
      uid: String(row.uid),
      region: String(row.region) as ServerRegion,
      nickname: String(row.nickname),
      level: Number(row.level),
      success: row.success === undefined ? true : Boolean(row.success),
      errorMessage: row.error_message ? String(row.error_message) : undefined,
      checkedAt: String(row.checked_at),
    }));
  } catch {
    return [];
  }
}

export async function persistPubgCheckLogToSupabase(
  log: PubgCheckLog
): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) return;
  const payload: Record<string, unknown> = {
    id: log.id,
    game: 'pubg',
    provider_id: log.providerId ?? null,
    provider_name: log.providerName ?? null,
    uid: log.uid,
    region: log.region,
    nickname: log.nickname,
    level: log.level,
    rank: log.rank ?? null,
    success: log.success !== false,
    error_message: log.errorMessage ?? null,
    checked_at: log.checkedAt,
  };
  if (log.userId) {
    payload.user_id = log.userId;
  }
  try {
    const { error } = await client.from('pubg_check_logs').insert(payload);
    if (error && !isSupabaseMissingTableError(error)) {
      console.error('[Supabase] persistPubgCheckLogToSupabase failed:', error.message);
    }
  } catch {
    // Suppress unreachable network errors silently
  }
}

export async function listRecentPubgCheckLogsFromSupabase(
  limit = 100
): Promise<PubgCheckLog[]> {
  const client = getSupabaseAdmin();
  if (!client) return [];
  try {
    const { data, error } = await client
      .from('pubg_check_logs')
      .select('*')
      .order('checked_at', { ascending: false })
      .limit(limit);
    if (error || !data) {
      return [];
    }
    return data.map((row) => ({
      id: String(row.id),
      game: 'pubg',
      providerId: row.provider_id ? String(row.provider_id) : null,
      providerName: row.provider_name ? String(row.provider_name) : null,
      userId: row.user_id ? String(row.user_id) : null,
      uid: String(row.uid),
      region: String(row.region || 'AUTO'),
      nickname: String(row.nickname || 'Unknown'),
      level: Number(row.level || 0),
      rank: row.rank ? String(row.rank) : undefined,
      success: row.success === undefined ? true : Boolean(row.success),
      errorMessage: row.error_message ? String(row.error_message) : undefined,
      checkedAt: String(row.checked_at),
    }));
  } catch {
    return [];
  }
}

export async function persistComplaintToSupabase(
  complaint: Complaint
): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) return;
  const { error } = await client.from('complaints').upsert(
    {
      id: complaint.id,
      complaint_code: complaint.complaintCode,
      user_id: complaint.userId,
      user_email: complaint.userEmail,
      user_name: complaint.userName,
      category: complaint.category,
      title: complaint.title,
      details: complaint.details,
      order_code: complaint.orderCode ?? null,
      status: complaint.status,
      ai_auto_replied: complaint.aiAutoReplied,
      escalated_to_admin: complaint.escalatedToAdmin,
      unread_by_user: complaint.unreadByUser,
      messages: complaint.messages,
      created_at: complaint.createdAt,
      updated_at: complaint.updatedAt,
    },
    { onConflict: 'id' }
  );
  if (error) {
    console.error('[Supabase] persistComplaintToSupabase failed:', error.message);
  } else {
    invalidateComplaintsCache(complaint.userId);
  }
}

export async function listComplaintsByUserInSupabase(
  userId: string
): Promise<Complaint[]> {
  const client = getSupabaseAdmin();
  if (!client) return [];
  const now = Date.now();
  const cached = complaintsByUserCache.get(userId);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }
  const existing = complaintsByUserInFlight.get(userId);
  if (existing) {
    return existing;
  }
  const flight = (async (): Promise<Complaint[]> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ENTITY_CACHE_TIMEOUT_MS);
    try {
      const { data, error } = await client
        .from('complaints')
        .select('*')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false })
        .limit(100)
        .abortSignal(controller.signal);
      if (error || !data) return [];
      const mapped = data.map((r) => mapComplaintRow(r as Record<string, unknown>));
      complaintsByUserCache.set(userId, {
        value: mapped,
        expiresAt: Date.now() + COMPLAINTS_CACHE_TTL_MS,
      });
      return mapped;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
      complaintsByUserInFlight.delete(userId);
    }
  })();
  complaintsByUserInFlight.set(userId, flight);
  return flight;
}

export async function listAllComplaintsInSupabase(): Promise<Complaint[]> {
  const client = getSupabaseAdmin();
  if (!client) return [];
  const { data, error } = await client
    .from('complaints')
    .select('*')
    .order('updated_at', { ascending: false })
    .limit(150);
  if (error || !data) return [];
  return data.map((r) => mapComplaintRow(r as Record<string, unknown>));
}

export async function findComplaintByIdInSupabase(
  id: string
): Promise<Complaint | null> {
  const client = getSupabaseAdmin();
  if (!client) return null;
  const { data, error } = await client
    .from('complaints')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error || !data) return null;
  return mapComplaintRow(data as Record<string, unknown>);
}

export async function persistNotificationToSupabase(
  notification: UserNotification
): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) return;
  const { error } = await client.from('user_notifications').upsert(
    {
      id: notification.id,
      user_id: notification.userId,
      type: notification.type,
      title: notification.title,
      body: notification.body,
      complaint_code: notification.complaintCode ?? null,
      order_code: notification.game ?? null,
      read: notification.read,
      created_at: notification.createdAt,
    },
    { onConflict: 'id' }
  );
  if (error) {
    console.error(
      '[Supabase] persistNotificationToSupabase failed:',
      error.message
    );
  } else {
    invalidateNotificationsCache(notification.userId);
  }
}

export async function listNotificationsByUserInSupabase(
  userId: string
): Promise<UserNotification[]> {
  const client = getSupabaseAdmin();
  if (!client) return [];
  const now = Date.now();
  const cached = notificationsByUserCache.get(userId);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }
  const existing = notificationsByUserInFlight.get(userId);
  if (existing) {
    return existing;
  }
  const flight = (async (): Promise<UserNotification[]> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ENTITY_CACHE_TIMEOUT_MS);
    try {
      const { data, error } = await client
        .from('user_notifications')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(100)
        .abortSignal(controller.signal);
      if (error || !data) return [];
      const mapped = data.map((r) => mapNotificationRow(r as Record<string, unknown>));
      notificationsByUserCache.set(userId, {
        value: mapped,
        expiresAt: Date.now() + NOTIFICATIONS_CACHE_TTL_MS,
      });
      return mapped;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
      notificationsByUserInFlight.delete(userId);
    }
  })();
  notificationsByUserInFlight.set(userId, flight);
  return flight;
}

export async function markNotificationsReadInSupabase(
  userId: string,
  notificationId?: string | null
): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) return;
  let query = client
    .from('user_notifications')
    .update({ read: true })
    .eq('user_id', userId);
  if (notificationId) {
    query = query.eq('id', notificationId);
  }
  await query;
  await client
    .from('complaints')
    .update({ unread_by_user: false })
    .eq('user_id', userId)
    .eq('unread_by_user', true);
  invalidateNotificationsCache(userId);
  invalidateComplaintsCache(userId);
}

export async function persistAiConversationToSupabase(
  convo: AiConversationRecord
): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) return;
  try {
    const { error } = await client.from('ai_conversations').upsert(
      {
        id: convo.id,
        session_id: convo.sessionId,
        user_id: convo.userId,
        user_email: convo.userEmail,
        turns: convo.turns,
        escalated_to_admin: convo.escalatedToAdmin,
        updated_at: convo.updatedAt,
      },
      { onConflict: 'id' }
    );
    if (error) {
      if (isSupabaseMissingTableError(error)) {
        return;
      }
      console.error(
        '[Supabase] persistAiConversationToSupabase failed:',
        error.message
      );
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('fetch failed') || msg.includes('ENOTFOUND') || msg.includes('ECONNREFUSED')) {
      console.warn('[Supabase] Network unreachable for ai_conversations (using local store fallback):', msg);
      return;
    }
    console.error(
      '[Supabase] persistAiConversationToSupabase exception:',
      msg
    );
  }
}

export async function findAiConversationBySessionInSupabase(
  sessionId: string
): Promise<AiConversationRecord | null> {
  const client = getSupabaseAdmin();
  if (!client) return null;
  const { data, error } = await client
    .from('ai_conversations')
    .select('*')
    .eq('session_id', sessionId)
    .maybeSingle();
  if (error || !data) return null;
  return {
    id: String(data.id),
    sessionId: String(data.session_id),
    userId: data.user_id ? String(data.user_id) : null,
    userEmail: data.user_email ? String(data.user_email) : null,
    turns: Array.isArray(data.turns)
      ? (data.turns as AiConversationRecord['turns'])
      : [],
    escalatedToAdmin: Boolean(data.escalated_to_admin),
    updatedAt: String(data.updated_at),
  };
}

export async function listAiConversationsFromSupabase(
  limit = 60
): Promise<AiConversationRecord[]> {
  const client = getSupabaseAdmin();
  if (!client) return [];
  const { data, error } = await client
    .from('ai_conversations')
    .select('*')
    .order('updated_at', { ascending: false })
    .limit(limit);
  if (error || !data) return [];
  return data.map((row) => ({
    id: String(row.id),
    sessionId: String(row.session_id),
    userId: row.user_id ? String(row.user_id) : null,
    userEmail: row.user_email ? String(row.user_email) : null,
    turns: Array.isArray(row.turns)
      ? (row.turns as AiConversationRecord['turns'])
      : [],
    escalatedToAdmin: Boolean(row.escalated_to_admin),
    updatedAt: String(row.updated_at),
  }));
}

export async function persistAppSettingToSupabase(
  key: string,
  value: unknown
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseAdmin();
  if (!client) return { ok: false, error: 'Supabase not configured.' };
  try {
    const { error } = await client.from('app_settings').upsert(
      {
        key,
        value,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );
    if (error) {
      return { ok: false, error: error.message };
    }
    supabaseSettingsUnreachableUntil = 0;
    appSettingsCache.set(key, {
      hit: value !== undefined && value !== null,
      value,
      expiresAt: Date.now() + APP_SETTING_TTL_MS,
    });
    appSettingsInFlight.delete(key);
    return { ok: true };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Setting persistence failed.';
    return { ok: false, error: msg };
  }
}

export async function getAiSettingsFromSupabase(): Promise<AiSystemSettings> {
  if (!isSupabaseConfigured()) return { ...DEFAULT_AI_SETTINGS };
  const cached = await readAppSettingRawCached('ai_settings');
  if (!cached.hit || !cached.value || typeof cached.value !== 'object') {
    return { ...DEFAULT_AI_SETTINGS };
  }
  const val = cached.value as Partial<AiSystemSettings>;
  return {
    aiEnabled:
      typeof val.aiEnabled === 'boolean'
        ? val.aiEnabled
        : DEFAULT_AI_SETTINGS.aiEnabled,
    autoReplyEnabled:
      typeof val.autoReplyEnabled === 'boolean'
        ? val.autoReplyEnabled
        : DEFAULT_AI_SETTINGS.autoReplyEnabled,
    autoReplyTemplate:
      typeof val.autoReplyTemplate === 'string' && val.autoReplyTemplate.trim()
        ? val.autoReplyTemplate
        : DEFAULT_AI_SETTINGS.autoReplyTemplate,
    rateLimitPerMinute:
      typeof val.rateLimitPerMinute === 'number' && val.rateLimitPerMinute >= 1
        ? Math.min(val.rateLimitPerMinute, 200)
        : DEFAULT_AI_SETTINGS.rateLimitPerMinute,
    knowledgeBase: Array.isArray(val.knowledgeBase)
      ? val.knowledgeBase
      : DEFAULT_AI_SETTINGS.knowledgeBase,
    providerConfig:
      val.providerConfig && typeof val.providerConfig === 'object'
        ? val.providerConfig
        : DEFAULT_AI_SETTINGS.providerConfig,
  };
}

export async function getApiProvidersRegistryFromSupabase(): Promise<StoredApiProvidersRegistry> {
  if (!isSupabaseConfigured()) return createDefaultProvidersRegistry();

  const [regEntry, legacyEntry] = await Promise.all([
    readAppSettingRawCached('api_providers_registry'),
    readAppSettingRawCached('api_provider'),
  ]);

  const legacyCfg =
    legacyEntry.hit && legacyEntry.value && typeof legacyEntry.value === 'object'
      ? (legacyEntry.value as Partial<StoredApiProviderConfig>)
      : undefined;

  if (regEntry.hit && regEntry.value && typeof regEntry.value === 'object') {
    return normalizeStoredProvidersRegistry(
      regEntry.value as Partial<StoredApiProvidersRegistry>,
      legacyCfg
    );
  }

  return createDefaultProvidersRegistry(legacyCfg);
}

/** Caller MUST already hold withAppSettingLock('api_providers_registry'). */
export async function saveApiProvidersRegistryToSupabaseUnlocked(
  registry: StoredApiProvidersRegistry
): Promise<{ ok: boolean; error?: string }> {
  const norm = normalizeStoredProvidersRegistry(registry);
  const sanitizedRegistry: StoredApiProvidersRegistry = {
    activeProviderId: norm.activeProviderId,
    fallbackProviderId: norm.fallbackProviderId,
    providers: norm.providers.map(sanitizeProviderForPersistence),
    supplementaryMobileVerso: norm.supplementaryMobileVerso,
    supplementaryNexff: norm.supplementaryNexff,
    changeLogs: norm.changeLogs.slice(0, 200),
    failureLogs: (norm.failureLogs || []).slice(0, 250),
    monitoring: norm.monitoring,
    alerts: (norm.alerts || []).slice(0, 50),
    registryInitialized: true,
  };
  const active =
    sanitizedRegistry.providers.find(
      (p) => p.id === sanitizedRegistry.activeProviderId
    ) || sanitizedRegistry.providers[0];

  const [regRes] = await Promise.all([
    persistAppSettingToSupabase('api_providers_registry', sanitizedRegistry),
    persistAppSettingToSupabase('api_provider', active).catch(() => ({ ok: true })),
  ]);
  if (!regRes.ok) {
    invalidateAppSettingCache('api_providers_registry');
    invalidateAppSettingCache('api_provider');
  }
  return regRes;
}

export async function saveApiProvidersRegistryToSupabase(
  registry: StoredApiProvidersRegistry
): Promise<{ ok: boolean; error?: string }> {
  return withAppSettingLock('api_providers_registry', () =>
    saveApiProvidersRegistryToSupabaseUnlocked(registry)
  );
}

export async function updateApiProvidersRegistryAtomicallyInSupabase(
  mutator: (current: StoredApiProvidersRegistry) => StoredApiProvidersRegistry
): Promise<{ ok: boolean; registry: StoredApiProvidersRegistry; error?: string }> {
  if (!isSupabaseConfigured()) {
    const def = normalizeStoredProvidersRegistry(mutator(createDefaultProvidersRegistry()));
    return { ok: false, registry: def, error: 'Supabase not configured.' };
  }
  const legacyStrict = await getAppSettingStrictFromSupabase<Partial<StoredApiProviderConfig>>('api_provider').catch(() => null);
  const legacyCfg =
    legacyStrict && legacyStrict.ok && legacyStrict.found && legacyStrict.value && typeof legacyStrict.value === 'object'
      ? legacyStrict.value
      : undefined;
  const fallback = createDefaultProvidersRegistry(legacyCfg);

  const res = await updateAppSettingAtomicallyInSupabase<StoredApiProvidersRegistry>(
    'api_providers_registry',
    fallback,
    (currentRaw) => {
      const current = normalizeStoredProvidersRegistry(currentRaw, legacyCfg);
      const next = normalizeStoredProvidersRegistry(mutator(current), legacyCfg);
      return {
        activeProviderId: next.activeProviderId,
        fallbackProviderId: next.fallbackProviderId,
        providers: next.providers.map(sanitizeProviderForPersistence),
        supplementaryMobileVerso: next.supplementaryMobileVerso,
        supplementaryNexff: next.supplementaryNexff,
        changeLogs: next.changeLogs.slice(0, 200),
        failureLogs: (next.failureLogs || []).slice(0, 250),
        monitoring: next.monitoring,
        alerts: (next.alerts || []).slice(0, 50),
        registryInitialized: true,
      };
    }
  );
  const norm = normalizeStoredProvidersRegistry(res.value, legacyCfg);
  if (res.ok) {
    const active =
      norm.providers.find((p) => p.id === norm.activeProviderId) || norm.providers[0];
    if (active) {
      await persistAppSettingToSupabase('api_provider', active).catch(() => {});
    }
  } else {
    invalidateAppSettingCache('api_providers_registry');
    invalidateAppSettingCache('api_provider');
  }
  return { ok: res.ok, registry: norm, error: res.error };
}

export async function getAiIntegrationsFromSupabase(): Promise<StoredAiIntegrationsRegistry | null> {
  if (!isSupabaseConfigured()) return null;
  const cached = await readAppSettingRawCached('ai_integrations_settings');
  if (!cached.hit || !cached.value || typeof cached.value !== 'object') {
    return null;
  }
  return cached.value as StoredAiIntegrationsRegistry;
}

/** Caller MUST already hold withAppSettingLock('ai_integrations_settings'). */
export async function saveAiIntegrationsToSupabaseUnlocked(
  value: StoredAiIntegrationsRegistry
): Promise<{ ok: boolean; error?: string }> {
  const res = await persistAppSettingToSupabase('ai_integrations_settings', value);
  if (!res.ok) {
    invalidateAppSettingCache('ai_integrations_settings');
  }
  return res;
}

export async function saveAiIntegrationsToSupabase(
  value: StoredAiIntegrationsRegistry
): Promise<{ ok: boolean; error?: string }> {
  return withAppSettingLock('ai_integrations_settings', () =>
    saveAiIntegrationsToSupabaseUnlocked(value)
  );
}

export async function getApiCredentialsFromSupabase(): Promise<StoredApiCredentialRecord[] | null> {
  if (!isSupabaseConfigured()) return null;
  const cached = await readAppSettingRawCached('api_credentials_registry');
  if (!cached.hit || !Array.isArray(cached.value)) {
    return null;
  }
  return cached.value as StoredApiCredentialRecord[];
}

/** Caller MUST already hold withAppSettingLock('api_credentials_registry'). */
export async function saveApiCredentialsToSupabaseUnlocked(
  value: StoredApiCredentialRecord[]
): Promise<{ ok: boolean; error?: string }> {
  const res = await persistAppSettingToSupabase('api_credentials_registry', value);
  if (!res.ok) {
    invalidateAppSettingCache('api_credentials_registry');
  }
  return res;
}

export async function saveApiCredentialsToSupabase(
  value: StoredApiCredentialRecord[]
): Promise<{ ok: boolean; error?: string }> {
  return withAppSettingLock('api_credentials_registry', () =>
    saveApiCredentialsToSupabaseUnlocked(value)
  );
}

export async function getProviderConfigFromSupabase(): Promise<StoredApiProviderConfig> {
  const registry = await getApiProvidersRegistryFromSupabase();
  return (
    registry.providers.find((p) => p.id === registry.activeProviderId) ||
    registry.providers[0] ||
    getEnvProviderConfig()
  );
}

export async function saveProviderConfigToSupabase(
  cfg: StoredApiProviderConfig
): Promise<{ ok: boolean; error?: string }> {
  const sanitized = sanitizeProviderForPersistence(cfg);
  const res = await updateApiProvidersRegistryAtomicallyInSupabase((registry) => {
    const next = { ...registry, providers: [...registry.providers] };
    const idx = next.providers.findIndex((p) => p.id === sanitized.id);
    if (idx >= 0) {
      next.providers[idx] = sanitized;
    } else {
      next.providers.push(sanitized);
    }
    return next;
  });
  return { ok: res.ok, error: res.error };
}

export async function resetProviderConfigInSupabase(): Promise<{
  ok: boolean;
  error?: string;
}> {
  const client = getSupabaseAdmin();
  if (!client) return { ok: false, error: 'Supabase not configured.' };
  const { error } = await client
    .from('app_settings')
    .delete()
    .in('key', ['api_provider', 'api_providers_registry']);
  if (error) return { ok: false, error: error.message };
  invalidateAppSettingCache('api_provider');
  invalidateAppSettingCache('api_providers_registry');
  return { ok: true };
}

// ==================================================
// SERVER-PERSISTED HUMAN CHALLENGES (public.human_challenges)
// ==================================================

function mapHumanChallengeRow(
  row: Record<string, unknown>
): StoredHumanChallengeRecord {
  return {
    id: String(row.id),
    sessionId: String(row.session_id),
    challengeType: String(row.challenge_type) as KryptonChallengeType,
    challengeKeyHash: row.challenge_key_hash
      ? String(row.challenge_key_hash)
      : null,
    correctAnswerJson: String(row.correct_answer_json),
    status: String(row.status) as StoredHumanChallengeRecord['status'],
    attempts: Number(row.attempts ?? 0),
    maxAttempts: Number(row.max_attempts ?? 3),
    proofTokenHash: row.proof_token_hash ? String(row.proof_token_hash) : null,
    expiresAt: String(row.expires_at),
    verifiedAt: row.verified_at ? String(row.verified_at) : null,
    usedAt: row.used_at ? String(row.used_at) : null,
    createdAt: String(row.created_at),
  };
}

export async function createHumanChallengeInSupabase(
  record: StoredHumanChallengeRecord
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseAdmin();
  if (!client) return { ok: false, error: 'Supabase not configured.' };
  const baseRow = {
    id: record.id,
    session_id: record.sessionId,
    challenge_type: record.challengeType,
    correct_answer_json: record.correctAnswerJson,
    status: record.status,
    attempts: record.attempts,
    max_attempts: record.maxAttempts,
    proof_token_hash: record.proofTokenHash,
    expires_at: record.expiresAt,
    verified_at: record.verifiedAt,
    used_at: record.usedAt,
    created_at: record.createdAt,
  };
  let { error } = await client.from('human_challenges').insert({
    ...baseRow,
    challenge_key_hash: record.challengeKeyHash ?? null,
  });
  if (error && error.message?.includes('challenge_key_hash')) {
    const retry = await client.from('human_challenges').insert(baseRow);
    error = retry.error;
  }
  if (error) {
    console.error('[Supabase] createHumanChallengeInSupabase failed:', error.message);
    return { ok: false, error: error.message };
  }
  // Opportunistically clean up old expired/used challenges older than 1 hour
  const cutoffIso = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  void client.from('human_challenges').delete().lt('expires_at', cutoffIso).then(() => {});
  return { ok: true };
}

export async function revokePendingChallengesInSupabase(
  sessionId: string
): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) return;
  await client
    .from('human_challenges')
    .update({ status: 'revoked' })
    .eq('session_id', sessionId)
    .in('status', ['active', 'verified']);
}

export async function findHumanChallengeByIdInSupabase(
  id: string
): Promise<StoredHumanChallengeRecord | null> {
  const client = getSupabaseAdmin();
  if (!client) return null;
  const { data, error } = await client
    .from('human_challenges')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error || !data) return null;
  return mapHumanChallengeRow(data as Record<string, unknown>);
}

export async function updateChallengeAttemptInSupabase(
  id: string,
  expectedCurrentStatus: string,
  nextAttempts: number,
  nextStatus: StoredHumanChallengeRecord['status'],
  nextChallengeKeyHash?: string
): Promise<boolean> {
  const client = getSupabaseAdmin();
  if (!client) return false;
  const patch: Record<string, unknown> = {
    attempts: nextAttempts,
    status: nextStatus,
  };
  if (nextChallengeKeyHash !== undefined) {
    patch.challenge_key_hash = nextChallengeKeyHash;
  }
  let { data, error } = await client
    .from('human_challenges')
    .update(patch)
    .eq('id', id)
    .eq('status', expectedCurrentStatus)
    .select('id')
    .maybeSingle();
  if (error && error.message?.includes('challenge_key_hash')) {
    delete patch.challenge_key_hash;
    const retry = await client
      .from('human_challenges')
      .update(patch)
      .eq('id', id)
      .eq('status', expectedCurrentStatus)
      .select('id')
      .maybeSingle();
    data = retry.data;
    error = retry.error;
  }
  return Boolean(!error && data?.id);
}

export async function markChallengeVerifiedInSupabase(
  id: string,
  proofTokenHash: string,
  verifiedAtIso: string,
  rotatedKeyHash?: string
): Promise<boolean> {
  const client = getSupabaseAdmin();
  if (!client) return false;
  const patch: Record<string, unknown> = {
    status: 'verified',
    proof_token_hash: proofTokenHash,
    verified_at: verifiedAtIso,
  };
  if (rotatedKeyHash !== undefined) {
    patch.challenge_key_hash = rotatedKeyHash;
  }
  let { data, error } = await client
    .from('human_challenges')
    .update(patch)
    .eq('id', id)
    .eq('status', 'active')
    .select('id')
    .maybeSingle();
  if (error && error.message?.includes('challenge_key_hash')) {
    delete patch.challenge_key_hash;
    const retry = await client
      .from('human_challenges')
      .update(patch)
      .eq('id', id)
      .eq('status', 'active')
      .select('id')
      .maybeSingle();
    data = retry.data;
    error = retry.error;
  }
  return Boolean(!error && data?.id);
}

export async function consumeVerifiedChallengeInSupabase(
  id: string,
  proofTokenHash: string,
  usedAtIso: string
): Promise<boolean> {
  const client = getSupabaseAdmin();
  if (!client) return false;
  const { data, error } = await client
    .from('human_challenges')
    .update({
      status: 'used',
      used_at: usedAtIso,
    })
    .eq('id', id)
    .eq('status', 'verified')
    .eq('proof_token_hash', proofTokenHash)
    .gt('expires_at', usedAtIso)
    .select('id')
    .maybeSingle();
  return Boolean(!error && data?.id);
}

// Legacy payment-proofs storage removed in KRYPTON v4.

export async function uploadAvatarToSupabaseStorage(
  fileName: string,
  buffer: Buffer,
  contentType: string
): Promise<string | null> {
  const client = getSupabaseAdmin();
  if (!client) return null;
  let { error } = await client.storage
    .from(AVATAR_STORAGE_BUCKET)
    .upload(fileName, buffer, {
      contentType,
      cacheControl: '86400',
      upsert: true,
    });
  if (
    error &&
    /(not found|bucket|does not exist)/i.test(String(error.message || ''))
  ) {
    await ensureAvatarStorageBucketInSupabase(client);
    const retry = await client.storage
      .from(AVATAR_STORAGE_BUCKET)
      .upload(fileName, buffer, {
        contentType,
        cacheControl: '86400',
        upsert: true,
      });
    error = retry.error;
  }
  if (error) {
    console.error('[Supabase Storage] uploadAvatar failed:', error.message);
    return null;
  }
  return `/api/avatars/${fileName}`;
}

export async function downloadAvatarFromSupabaseStorage(
  fileName: string
): Promise<{ buffer: Buffer; contentType: string } | null> {
  const client = getSupabaseAdmin();
  if (!client) return null;
  for (const bucketName of [AVATAR_STORAGE_BUCKET, LEGACY_AVATAR_STORAGE_BUCKET]) {
    const { data, error } = await client.storage
      .from(bucketName)
      .download(fileName);
    if (!error && data) {
      const arrayBuf = await data.arrayBuffer();
      return {
        buffer: Buffer.from(arrayBuf),
        contentType: data.type || 'image/png',
      };
    }
  }
  return null;
}

export async function getAppSettingFromSupabase<T>(
  key: string,
  fallback: T,
  options?: { bypassCache?: boolean }
): Promise<T> {
  if (!isSupabaseConfigured()) return fallback;
  if (options?.bypassCache) {
    const strict = await getAppSettingStrictFromSupabase<T>(key);
    if (!strict.ok || !strict.found) return fallback;
    return strict.value as T;
  }
  const cached = await readAppSettingRawCached(key);
  if (!cached.hit) return fallback;
  return cached.value as T;
}

export async function getAppSettingStrictFromSupabase<T>(
  key: string
): Promise<
  | { ok: true; found: boolean; value: T | null }
  | { ok: false; error: string }
> {
  const client = getSupabaseAdmin();
  if (!client) return { ok: false, error: 'Supabase not configured.' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), APP_SETTING_TIMEOUT_MS);
  try {
    const { data, error } = await client
      .from('app_settings')
      .select('value')
      .eq('key', key)
      .abortSignal(controller.signal)
      .maybeSingle();
    if (error) {
      return { ok: false, error: error.message || 'app_settings read failed' };
    }
    const found = data?.value !== undefined && data?.value !== null;
    appSettingsCache.set(key, {
      hit: found,
      value: found ? data.value : null,
      expiresAt: Date.now() + APP_SETTING_TTL_MS,
    });
    return { ok: true, found, value: found ? (data.value as T) : null };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'app_settings read timeout',
    };
  } finally {
    clearTimeout(timer);
  }
}

async function getAppSettingVersionedStrictFromSupabase<T>(
  key: string
): Promise<
  | {
      ok: true;
      found: boolean;
      value: T | null;
      version: number | null;
      supportsVersion: boolean;
    }
  | { ok: false; error: string }
> {
  const client = getSupabaseAdmin();
  if (!client) return { ok: false, error: 'Supabase not configured.' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), APP_SETTING_TIMEOUT_MS);
  try {
    if (canUseAppSettingsAtomicRpc()) {
      const { data, error } = await client
        .from('app_settings')
        .select('value, version')
        .eq('key', key)
        .abortSignal(controller.signal)
        .maybeSingle();

      if (!error) {
        const row = data as { value?: unknown; version?: unknown } | null;
        const found = row?.value !== undefined && row?.value !== null;
        const version =
          typeof row?.version === 'number' && Number.isFinite(row.version)
            ? row.version
            : 1;
        appSettingsCache.set(key, {
          hit: found,
          value: found ? row?.value : null,
          expiresAt: Date.now() + APP_SETTING_TTL_MS,
        });
        return {
          ok: true,
          found,
          value: found ? (row?.value as T) : null,
          version: found ? version : 0,
          supportsVersion: true,
        };
      }

      if (!isMissingRpcOrVersionColumnError(error)) {
        return { ok: false, error: error.message || 'app_settings read failed' };
      }
      markAppSettingsAtomicRpcMissing();
    }

    const legacy = await getAppSettingStrictFromSupabase<T>(key);
    if (!legacy.ok) return legacy;
    return {
      ok: true,
      found: legacy.found,
      value: legacy.value,
      version: null,
      supportsVersion: false,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'app_settings read timeout',
    };
  } finally {
    clearTimeout(timer);
  }
}

async function prependAppSettingListFallbackUnlocked<T>(
  key: string,
  item: T,
  limit: number
): Promise<{ ok: boolean; value: T[]; error?: string }> {
  const strict = await getAppSettingStrictFromSupabase<unknown>(key);
  if (!strict.ok) {
    return { ok: false, value: [item], error: strict.error };
  }
  const existing = strict.found && Array.isArray(strict.value) ? (strict.value as T[]) : [];
  const nextList = [item, ...existing].slice(0, limit);
  const saved = await persistAppSettingToSupabase(key, nextList);
  if (!saved.ok) {
    return { ok: false, value: nextList, error: saved.error };
  }
  return { ok: true, value: nextList };
}

/** Caller MUST already hold withAppSettingLock(key). */
export async function prependAppSettingListInSupabaseUnlocked<T>(
  key: string,
  item: T,
  maxItems = 100
): Promise<{ ok: boolean; value: T[]; error?: string }> {
  return prependAppSettingListImpl(key, item, maxItems, true);
}

async function prependAppSettingListImpl<T>(
  key: string,
  item: T,
  maxItems: number,
  alreadyLocked: boolean
): Promise<{ ok: boolean; value: T[]; error?: string }> {
  const client = getSupabaseAdmin();
  if (!client) {
    return { ok: false, value: [item], error: 'Supabase not configured.' };
  }
  const limit = Math.min(Math.max(Math.floor(maxItems || 100), 1), 500);

  if (canUseAppSettingsAtomicRpc()) {
    try {
      const { data, error } = await client.rpc('krypton_prepend_app_setting_list', {
        p_key: key,
        p_item: item,
        p_max_items: limit,
      });
      if (!error && data && typeof data === 'object') {
        const res = data as { ok?: boolean; value?: unknown; error?: string };
        if (res.ok && Array.isArray(res.value)) {
          const nextList = res.value as T[];
          appSettingsCache.set(key, {
            hit: true,
            value: nextList,
            expiresAt: Date.now() + APP_SETTING_TTL_MS,
          });
          appSettingsInFlight.delete(key);
          return { ok: true, value: nextList };
        }
        return { ok: false, value: [item], error: res.error || 'List prepend RPC failed' };
      }
      if (isMissingRpcOrVersionColumnError(error)) {
        markAppSettingsAtomicRpcMissing();
      } else if (error) {
        return { ok: false, value: [item], error: error.message };
      }
    } catch {
      // Fall through to strict read-modify-write fallback
    }
  }

  if (alreadyLocked) {
    return prependAppSettingListFallbackUnlocked(key, item, limit);
  }
  return withAppSettingLock(key, () => prependAppSettingListFallbackUnlocked(key, item, limit));
}

export async function prependAppSettingListInSupabase<T>(
  key: string,
  item: T,
  maxItems = 100
): Promise<{ ok: boolean; value: T[]; error?: string }> {
  return prependAppSettingListImpl(key, item, maxItems, false);
}

async function mergeAppSettingKeyFallbackUnlocked<T>(
  key: string,
  subkey: string,
  subvalue: T
): Promise<{ ok: boolean; value: Record<string, T>; error?: string }> {
  const strict = await getAppSettingStrictFromSupabase<unknown>(key);
  if (!strict.ok) {
    return { ok: false, value: { [subkey]: subvalue }, error: strict.error };
  }
  const base =
    strict.found && strict.value && typeof strict.value === 'object' && !Array.isArray(strict.value)
      ? ({ ...(strict.value as Record<string, T>) })
      : ({} as Record<string, T>);
  base[subkey] = subvalue;
  const saved = await persistAppSettingToSupabase(key, base);
  if (!saved.ok) {
    return { ok: false, value: base, error: saved.error };
  }
  return { ok: true, value: base };
}

async function mergeAppSettingKeyImpl<T>(
  key: string,
  subkey: string,
  subvalue: T,
  alreadyLocked: boolean
): Promise<{ ok: boolean; value: Record<string, T>; error?: string }> {
  if (!key || !subkey || FORBIDDEN_JSON_KEYS.has(subkey)) {
    return { ok: false, value: {}, error: 'Invalid setting subkey.' };
  }
  const client = getSupabaseAdmin();
  if (!client) {
    return { ok: false, value: { [subkey]: subvalue }, error: 'Supabase not configured.' };
  }

  if (canUseAppSettingsAtomicRpc()) {
    try {
      const { data, error } = await client.rpc('krypton_merge_app_setting_key', {
        p_key: key,
        p_subkey: subkey,
        p_subvalue: subvalue,
      });
      if (!error && data && typeof data === 'object') {
        const res = data as { ok?: boolean; value?: unknown; error?: string };
        if (res.ok && res.value && typeof res.value === 'object' && !Array.isArray(res.value)) {
          const nextMap = res.value as Record<string, T>;
          appSettingsCache.set(key, {
            hit: true,
            value: nextMap,
            expiresAt: Date.now() + APP_SETTING_TTL_MS,
          });
          appSettingsInFlight.delete(key);
          return { ok: true, value: nextMap };
        }
        return { ok: false, value: { [subkey]: subvalue }, error: res.error || 'Key merge RPC failed' };
      }
      if (isMissingRpcOrVersionColumnError(error)) {
        markAppSettingsAtomicRpcMissing();
      } else if (error) {
        return { ok: false, value: { [subkey]: subvalue }, error: error.message };
      }
    } catch {
      // Fall through to strict read-modify-write fallback
    }
  }

  if (alreadyLocked) {
    return mergeAppSettingKeyFallbackUnlocked(key, subkey, subvalue);
  }
  return withAppSettingLock(key, () => mergeAppSettingKeyFallbackUnlocked(key, subkey, subvalue));
}

/** Caller MUST already hold withAppSettingLock(key). */
export async function mergeAppSettingKeyInSupabaseUnlocked<T>(
  key: string,
  subkey: string,
  subvalue: T
): Promise<{ ok: boolean; value: Record<string, T>; error?: string }> {
  return mergeAppSettingKeyImpl(key, subkey, subvalue, true);
}

export async function mergeAppSettingKeyInSupabase<T>(
  key: string,
  subkey: string,
  subvalue: T
): Promise<{ ok: boolean; value: Record<string, T>; error?: string }> {
  return mergeAppSettingKeyImpl(key, subkey, subvalue, false);
}

/** Caller MUST already hold withAppSettingLock(key). */
export async function updateAppSettingAtomicallyInSupabaseUnlocked<T>(
  key: string,
  fallback: T,
  mutator: (current: T) => T | Promise<T>
): Promise<{ ok: boolean; value: T; error?: string }> {
  const client = getSupabaseAdmin();
  if (!client) {
    return { ok: false, value: fallback, error: 'Supabase not configured.' };
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const strict = await getAppSettingVersionedStrictFromSupabase<T>(key);
    if (!strict.ok) {
      return { ok: false, value: fallback, error: strict.error };
    }

    const current = strict.found && strict.value !== null ? strict.value : fallback;
    const nextValue = await mutator(current);

    if (strict.supportsVersion && canUseAppSettingsAtomicRpc()) {
      try {
        const { data, error } = await client.rpc('krypton_compare_and_set_app_setting', {
          p_key: key,
          p_expected_version: strict.found ? (strict.version ?? 1) : 0,
          p_value: nextValue,
        });
        if (!error && data && typeof data === 'object') {
          const res = data as {
            ok?: boolean;
            conflict?: boolean;
            value?: unknown;
            error?: string;
          };
          if (res.ok) {
            const savedVal = (res.value !== undefined ? res.value : nextValue) as T;
            appSettingsCache.set(key, {
              hit: savedVal !== undefined && savedVal !== null,
              value: savedVal,
              expiresAt: Date.now() + APP_SETTING_TTL_MS,
            });
            appSettingsInFlight.delete(key);
            return { ok: true, value: savedVal };
          }
          if (res.conflict) {
            continue;
          }
          return {
            ok: false,
            value: nextValue,
            error: res.error || 'CAS update failed.',
          };
        }
        if (isMissingRpcOrVersionColumnError(error)) {
          markAppSettingsAtomicRpcMissing();
        } else if (error) {
          return { ok: false, value: nextValue, error: error.message };
        }
      } catch {
        // Fall through to locked persistence if RPC call throws transiently
      }
    }

    const saved = await persistAppSettingToSupabase(key, nextValue);
    if (!saved.ok) {
      return { ok: false, value: nextValue, error: saved.error };
    }
    return { ok: true, value: nextValue };
  }

  return {
    ok: false,
    value: fallback,
    error: `Concurrent update conflict on app_settings(${key}).`,
  };
}

export async function updateAppSettingAtomicallyInSupabase<T>(
  key: string,
  fallback: T,
  mutator: (current: T) => T | Promise<T>
): Promise<{ ok: boolean; value: T; error?: string }> {
  const client = getSupabaseAdmin();
  if (!client) {
    return { ok: false, value: fallback, error: 'Supabase not configured.' };
  }

  return withAppSettingLock(key, () =>
    updateAppSettingAtomicallyInSupabaseUnlocked(key, fallback, mutator)
  );
}

// ==================================================
// ADMIN ALLOWLIST & IMMUTABLE AUDIT LOGS
// ==================================================

function mapAllowlistRow(
  row: Record<string, unknown>
): StoredAdminAllowlistRecord {
  const permissions = normalizeAdminPermissions(row.permissions);

  return {
    id: String(row.id),
    email: String(row.email).toLowerCase(),
    adminRole: (row.admin_role as AdminRole) || 'admin',
    permissions,
    inviteStatus:
      (row.invite_status as StoredAdminAllowlistRecord['inviteStatus']) ||
      'pending_invite',
    accountStatus: row.account_status === 'suspended' ? 'suspended' : 'active',
    inviteTokenHash: row.invite_token_hash
      ? String(row.invite_token_hash)
      : null,
    inviteExpiresAt: row.invite_expires_at
      ? String(row.invite_expires_at)
      : null,
    invitedByEmail: row.invited_by_email ? String(row.invited_by_email) : null,
    addedAt: String(row.added_at),
    acceptedAt: row.accepted_at ? String(row.accepted_at) : null,
    lastLoginAt: row.last_login_at ? String(row.last_login_at) : null,
  };
}

export async function ensureOwnerAdminsSeededInSupabase(): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) return;
  const now = Date.now();
  if (ownerSeedsEnsuredUntil > now) return;
  if (ownerSeedsInFlight) return ownerSeedsInFlight;
  const seeds = createSeedAllowlistFromEnv();
  if (seeds.length === 0) {
    ownerSeedsEnsuredUntil = now + OWNER_SEEDS_OK_TTL_MS;
    return;
  }

  ownerSeedsInFlight = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ENTITY_CACHE_TIMEOUT_MS);
    try {
      let allOk = true;
      for (const seed of seeds) {
        const { error } = await client
          .from('admin_allowlist')
          .upsert(
            {
              email: seed.email,
              admin_role: seed.adminRole,
              permissions: seed.permissions,
              invite_status: seed.inviteStatus,
              account_status: seed.accountStatus,
              invited_by_email: seed.invitedByEmail,
              added_at: seed.addedAt,
              accepted_at: seed.acceptedAt,
            },
            { onConflict: 'email', ignoreDuplicates: true }
          )
          .abortSignal(controller.signal);
        if (error) {
          allOk = false;
        }
      }
      ownerSeedsEnsuredUntil =
        Date.now() + (allOk ? OWNER_SEEDS_OK_TTL_MS : OWNER_SEEDS_FAIL_TTL_MS);
    } catch {
      ownerSeedsEnsuredUntil = Date.now() + OWNER_SEEDS_FAIL_TTL_MS;
    } finally {
      clearTimeout(timer);
      ownerSeedsInFlight = null;
    }
  })();

  return ownerSeedsInFlight;
}

export async function listAdminAllowlistFromSupabase(): Promise<
  StoredAdminAllowlistRecord[]
> {
  const client = getSupabaseAdmin();
  if (!client) return [];
  try {
    await ensureOwnerAdminsSeededInSupabase().catch(() => {});
    const { data, error } = await client
      .from('admin_allowlist')
      .select('*')
      .order('added_at', { ascending: false });
    if (error || !data) return [];
    return data.map((row) => mapAllowlistRow(row as Record<string, unknown>));
  } catch {
    return [];
  }
}

export async function findAdminAllowlistByEmailFromSupabase(
  email: string
): Promise<StoredAdminAllowlistRecord | null> {
  const client = getSupabaseAdmin();
  if (!client) return null;
  const normalized = email.trim().toLowerCase();
  const now = Date.now();
  const cached = adminAllowlistByEmailCache.get(normalized);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }
  const existing = adminAllowlistByEmailInFlight.get(normalized);
  if (existing) {
    return existing;
  }

  const flight = (async (): Promise<StoredAdminAllowlistRecord | null> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ENTITY_CACHE_TIMEOUT_MS);
    try {
      await ensureOwnerAdminsSeededInSupabase().catch(() => {});
      const { data, error } = await client
        .from('admin_allowlist')
        .select('*')
        .eq('email', normalized)
        .abortSignal(controller.signal)
        .maybeSingle();
      if (error) return null;
      const mapped = data
        ? mapAllowlistRow(data as Record<string, unknown>)
        : null;
      adminAllowlistByEmailCache.set(normalized, {
        value: mapped,
        expiresAt: Date.now() + ALLOWLIST_CACHE_TTL_MS,
      });
      return mapped;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      adminAllowlistByEmailInFlight.delete(normalized);
    }
  })();

  adminAllowlistByEmailInFlight.set(normalized, flight);
  return flight;
}

export async function upsertAdminAllowlistInSupabase(
  entry: StoredAdminAllowlistRecord
): Promise<{ ok: boolean; record?: StoredAdminAllowlistRecord; error?: string }> {
  const client = getSupabaseAdmin();
  if (!client) return { ok: false, error: 'Supabase not configured.' };
  const payload: Record<string, unknown> = {
    email: entry.email.toLowerCase(),
    admin_role: entry.adminRole,
    permissions: entry.permissions,
    invite_status: entry.inviteStatus,
    account_status: entry.accountStatus,
    invite_token_hash: entry.inviteTokenHash,
    invite_expires_at: entry.inviteExpiresAt,
    invited_by_email: entry.invitedByEmail,
    added_at: entry.addedAt,
    accepted_at: entry.acceptedAt,
    last_login_at: entry.lastLoginAt,
  };
  if (/^[0-9a-f-]{36}$/i.test(entry.id)) {
    payload.id = entry.id;
  }
  try {
    const { data, error } = await client
      .from('admin_allowlist')
      .upsert(payload, { onConflict: 'email' })
      .select('*')
      .single();
    if (error) return { ok: false, error: error.message };
    invalidateAdminAllowlistCache(entry.email);
    return { ok: true, record: mapAllowlistRow(data as Record<string, unknown>) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Supabase unavailable.' };
  }
}

export async function deleteAdminAllowlistInSupabase(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseAdmin();
  if (!client) return { ok: false, error: 'Supabase not configured.' };
  try {
    const { error } = await client.from('admin_allowlist').delete().eq('id', id);
    if (error) return { ok: false, error: error.message };
    invalidateAdminAllowlistCache();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Supabase unavailable.' };
  }
}

export async function appendAuditLogToSupabase(
  log: AdminAuditLog
): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client) return;
  try {
    const { error } = await client.from('admin_audit_logs').insert({
      id: log.id,
      actor_user_id: log.actorUserId,
      actor_email: log.actorEmail,
      actor_role: log.actorRole,
      action: log.action,
      target_type: log.targetType,
      target_id: log.targetId ?? null,
      target_email: log.targetEmail ?? null,
      details: log.details ?? {},
      ip_address: log.ipAddress ?? null,
      created_at: log.createdAt,
    });
    if (error) {
      console.error('[Supabase] appendAuditLogToSupabase failed:', error.message);
    }
  } catch {
    // ignore unreachable supabase
  }
}

export async function listAuditLogsFromSupabase(
  limit = 150
): Promise<AdminAuditLog[]> {
  const client = getSupabaseAdmin();
  if (!client) return [];
  try {
    const { data, error } = await client
      .from('admin_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error || !data) return [];
    return data.map((row) => ({
      id: String(row.id),
      actorUserId: row.actor_user_id ? String(row.actor_user_id) : null,
      actorEmail: String(row.actor_email),
      actorRole: String(row.actor_role),
      action: String(row.action),
      targetType: String(row.target_type),
      targetId: row.target_id ? String(row.target_id) : null,
      targetEmail: row.target_email ? String(row.target_email) : null,
      details:
        row.details && typeof row.details === 'object'
          ? (row.details as Record<string, unknown>)
          : {},
      ipAddress: row.ip_address ? String(row.ip_address) : null,
      createdAt: String(row.created_at),
    }));
  } catch {
    return [];
  }
}

// Store hydration removed in KRYPTON v4.

export async function updateUserLastTelemetryInSupabase(
  userId: string,
  telemetry: {
    lastLoginAt?: string;
    ip?: string | null;
    ipSource?: string | null;
    browser?: string | null;
    os?: string | null;
    deviceCategory?: string | null;
    country?: string | null;
    region?: string | null;
    city?: string | null;
    timezone?: string | null;
    geoSource?: string | null;
  }
): Promise<void> {
  const client = getSupabaseAdmin();
  if (!client || !userId) return;
  try {
    const patch: Record<string, unknown> = {
      last_ip_address: telemetry.ip ?? null,
      last_ip_source: telemetry.ipSource ?? null,
      last_browser: telemetry.browser ?? null,
      last_os: telemetry.os ?? null,
      last_device_category: telemetry.deviceCategory ?? null,
      last_country: telemetry.country ?? null,
      last_region: telemetry.region ?? null,
      last_city: telemetry.city ?? null,
      last_timezone: telemetry.timezone ?? null,
      last_geo_source: telemetry.geoSource ?? null,
    };
    if (telemetry.lastLoginAt) {
      patch.last_login_at = telemetry.lastLoginAt;
    }
    const { error } = await client.from('users').update(patch).eq('id', userId);
    if (error && !/column .* does not exist|schema cache/i.test(error.message)) {
      console.error('[Supabase] updateUserLastTelemetryInSupabase failed:', error.message);
    }
  } catch {
    // non-fatal telemetry update
  }
}

export async function persistUserActivityToSupabase(record: {
  id: string;
  userId: string | null;
  userEmail: string | null;
  action: string;
  status: string;
  detail: string | null;
  ipAddress: string | null;
  ipMasked: string;
  ipSource: string;
  browser: string;
  os: string;
  deviceCategory: string;
  deviceSource: 'browser_reported';
  screenDimensions: string | null;
  country: string | null;
  region: string | null;
  city: string | null;
  timezone: string | null;
  geoSource: string;
  createdAtUtc: string;
}): Promise<boolean> {
  const client = getSupabaseAdmin();
  if (!client) return false;
  try {
    const { error } = await client.from('user_activity_logs').insert({
      id: record.id,
      user_id: record.userId,
      user_email: record.userEmail,
      action: record.action,
      status: record.status,
      detail: record.detail,
      ip_address: record.ipAddress,
      ip_masked: record.ipMasked,
      ip_source: record.ipSource,
      browser: record.browser,
      os: record.os,
      device_category: record.deviceCategory,
      device_source: record.deviceSource,
      screen_dimensions: record.screenDimensions,
      country: record.country,
      region: record.region,
      city: record.city,
      timezone: record.timezone,
      geo_source: record.geoSource,
      created_at: record.createdAtUtc,
    });
    if (error) {
      if (!/relation .*user_activity_logs.* does not exist|schema cache/i.test(error.message)) {
        // Silently handle offline/network fetch issues in local container environments
      }
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function listUserActivitiesFromSupabase(options?: {
  userId?: string;
  limit?: number;
}): Promise<Array<{
  id: string;
  userId: string | null;
  userEmail: string | null;
  action: string;
  status: string;
  detail: string | null;
  ipAddress: string | null;
  ipMasked: string;
  ipSource: string;
  browser: string;
  os: string;
  deviceCategory: string;
  deviceSource: 'browser_reported';
  screenDimensions: string | null;
  country: string | null;
  region: string | null;
  city: string | null;
  timezone: string | null;
  geoSource: string;
  createdAtUtc: string;
}> | null> {
  const client = getSupabaseAdmin();
  if (!client) return null;
  try {
    let query = client
      .from('user_activity_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(Math.max(1, Math.min(options?.limit ?? 100, 300)));
    if (options?.userId) {
      query = query.eq('user_id', options.userId);
    }
    const { data, error } = await query;
    if (error || !data) return null;
    return data.map((row) => ({
      id: String(row.id),
      userId: row.user_id ? String(row.user_id) : null,
      userEmail: row.user_email ? String(row.user_email) : null,
      action: String(row.action),
      status: String(row.status),
      detail: row.detail ? String(row.detail) : null,
      ipAddress: row.ip_address ? String(row.ip_address) : null,
      ipMasked: String(row.ip_masked || 'unknown'),
      ipSource: String(row.ip_source || 'unavailable'),
      browser: String(row.browser || 'Unknown'),
      os: String(row.os || 'Unknown'),
      deviceCategory: String(row.device_category || 'unknown'),
      deviceSource: 'browser_reported',
      screenDimensions: row.screen_dimensions ? String(row.screen_dimensions) : null,
      country: row.country ? String(row.country) : null,
      region: row.region ? String(row.region) : null,
      city: row.city ? String(row.city) : null,
      timezone: row.timezone ? String(row.timezone) : null,
      geoSource: String(row.geo_source || 'unavailable'),
      createdAtUtc: String(row.created_at),
    }));
  } catch {
    return null;
  }
}

// ==================================================
// PUSH SUBSCRIPTIONS & MANUAL CAMPAIGNS (KRYPTON FF PUSH)
// Uses dedicated PostgreSQL tables (`push_subscriptions`, `push_notification_campaigns`)
// with automatic app_settings fallback if SQL migration has not been applied yet.
// ==================================================

const PUSH_SUBSCRIPTIONS_FALLBACK_KEY = 'push_subscriptions_registry';
const PUSH_CAMPAIGNS_FALLBACK_KEY = 'push_campaigns_registry';

function mapPushSubscriptionRow(
  row: Record<string, unknown>
): StoredPushSubscriptionRecord {
  const now = new Date().toISOString();
  return {
    id: String(row.id),
    userId: String(row.user_id),
    fcmToken: String(row.fcm_token),
    platform: String(row.platform || 'web'),
    browser: String(row.browser || 'unknown'),
    isActive: row.is_active !== false,
    lastFailureReason: row.last_failure_reason ? String(row.last_failure_reason) : null,
    createdAt: String(row.created_at || now),
    updatedAt: String(row.updated_at || now),
    lastSeenAt: String(row.last_seen_at || now),
  };
}

function mapPushCampaignRow(row: Record<string, unknown>): PushCampaignRecord {
  return {
    id: String(row.id),
    campaignKey: String(row.campaign_key || ''),
    templateId: (String(row.template_id || 'custom_admin') as PushCampaignRecord['templateId']),
    title: String(row.title || ''),
    body: String(row.body || ''),
    imageUrl: row.image_url ? String(row.image_url) : null,
    clickUrl: row.click_url ? String(row.click_url) : null,
    mode:
      row.mode === 'test_device' || row.mode === 'retry'
        ? row.mode
        : 'broadcast',
    sentByEmail: String(row.sent_by_email || 'admin'),
    targetedCount: Number(row.targeted_count ?? 0),
    successCount: Number(row.success_count ?? 0),
    failureCount: Number(row.failure_count ?? 0),
    invalidatedCount: Number(row.invalidated_count ?? 0),
    failedSubscriptionIds: Array.isArray(row.failed_subscription_ids)
      ? row.failed_subscription_ids.map(String)
      : [],
    status:
      row.status === 'partial' || row.status === 'failed' ? row.status : 'sent',
    errorSummary: row.error_summary ? String(row.error_summary) : null,
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export async function listPushSubscriptionsFromSupabase(): Promise<{
  ok: boolean;
  subscriptions: StoredPushSubscriptionRecord[];
  error?: string;
}> {
  const client = getSupabaseAdmin();
  if (!client) {
    return { ok: false, subscriptions: [], error: 'Supabase not configured.' };
  }
  try {
    const { data, error } = await client
      .from('push_subscriptions')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(5000);
    if (!error && Array.isArray(data)) {
      return {
        ok: true,
        subscriptions: data.map((r) => mapPushSubscriptionRow(r as Record<string, unknown>)),
      };
    }
    if (error && isSupabaseMissingTableError(error)) {
      const list = await getAppSettingFromSupabase<StoredPushSubscriptionRecord[]>(
        PUSH_SUBSCRIPTIONS_FALLBACK_KEY,
        [],
        { bypassCache: true }
      );
      return {
        ok: true,
        subscriptions: Array.isArray(list) ? list : [],
      };
    }
    return {
      ok: false,
      subscriptions: [],
      error: error?.message || 'Failed to read push subscriptions.',
    };
  } catch (err) {
    return {
      ok: false,
      subscriptions: [],
      error: err instanceof Error ? err.message : 'Supabase unavailable.',
    };
  }
}

export async function upsertPushSubscriptionInSupabase(
  record: StoredPushSubscriptionRecord
): Promise<{ ok: boolean; subscription: StoredPushSubscriptionRecord; error?: string }> {
  const client = getSupabaseAdmin();
  if (!client) {
    return { ok: false, subscription: record, error: 'Supabase not configured.' };
  }
  try {
    const { data: existing } = await client
      .from('push_subscriptions')
      .select('id, created_at')
      .eq('fcm_token', record.fcmToken)
      .maybeSingle();

    const rowId = existing?.id ? String(existing.id) : record.id;
    const createdAt = existing?.created_at ? String(existing.created_at) : record.createdAt;
    const { data, error } = await client
      .from('push_subscriptions')
      .upsert(
        {
          id: rowId,
          user_id: record.userId,
          fcm_token: record.fcmToken,
          platform: record.platform,
          browser: record.browser,
          is_active: record.isActive,
          last_failure_reason: record.lastFailureReason ?? null,
          created_at: createdAt,
          updated_at: record.updatedAt,
          last_seen_at: record.lastSeenAt,
        },
        { onConflict: 'fcm_token' }
      )
      .select('*')
      .single();

    if (!error && data) {
      return {
        ok: true,
        subscription: mapPushSubscriptionRow(data as Record<string, unknown>),
      };
    }

    if (error && isSupabaseMissingTableError(error)) {
      let savedRecord = record;
      const res = await updateAppSettingAtomicallyInSupabase<StoredPushSubscriptionRecord[]>(
        PUSH_SUBSCRIPTIONS_FALLBACK_KEY,
        [],
        (current) => {
          const list = Array.isArray(current) ? [...current] : [];
          const idx = list.findIndex((item) => item.fcmToken === record.fcmToken);
          if (idx >= 0) {
            savedRecord = {
              ...list[idx],
              ...record,
              id: list[idx].id,
              createdAt: list[idx].createdAt,
            };
            list[idx] = savedRecord;
          } else {
            savedRecord = record;
            list.unshift(savedRecord);
          }
          return list.slice(0, 5000);
        }
      );
      return { ok: res.ok, subscription: savedRecord, error: res.error };
    }

    return {
      ok: false,
      subscription: record,
      error: error?.message || 'Failed to save push subscription.',
    };
  } catch (err) {
    return {
      ok: false,
      subscription: record,
      error: err instanceof Error ? err.message : 'Supabase error.',
    };
  }
}

export async function updatePushSubscriptionsBatchInSupabase(params: {
  deactivateTokens?: Array<{ fcmToken: string; reason: string }>;
  touchTokens?: string[];
  deleteInactive?: boolean;
  userUnsubscribe?: { userId: string; fcmToken?: string; subscriptionId?: string };
}): Promise<{ ok: boolean; affected: number; error?: string }> {
  const client = getSupabaseAdmin();
  if (!client) {
    return { ok: false, affected: 0, error: 'Supabase not configured.' };
  }
  try {
    let tableMissing = false;
    let affected = 0;
    const now = new Date().toISOString();

    if (params.userUnsubscribe) {
      let query = client
        .from('push_subscriptions')
        .update({ is_active: false, updated_at: now, last_failure_reason: 'user_unsubscribed' })
        .eq('user_id', params.userUnsubscribe.userId);
      if (params.userUnsubscribe.subscriptionId) {
        query = query.eq('id', params.userUnsubscribe.subscriptionId);
      } else if (params.userUnsubscribe.fcmToken) {
        query = query.eq('fcm_token', params.userUnsubscribe.fcmToken);
      }
      const { data, error } = await query.select('id');
      if (error && isSupabaseMissingTableError(error)) {
        tableMissing = true;
      } else if (error) {
        return { ok: false, affected: 0, error: error.message };
      } else {
        affected += Array.isArray(data) ? data.length : 0;
      }
    }

    if (!tableMissing && params.deactivateTokens && params.deactivateTokens.length > 0) {
      for (const item of params.deactivateTokens) {
        const { data, error } = await client
          .from('push_subscriptions')
          .update({
            is_active: false,
            last_failure_reason: item.reason,
            updated_at: now,
          })
          .eq('fcm_token', item.fcmToken)
          .select('id');
        if (error && isSupabaseMissingTableError(error)) {
          tableMissing = true;
          break;
        }
        if (!error && Array.isArray(data)) affected += data.length;
      }
    }

    if (!tableMissing && params.touchTokens && params.touchTokens.length > 0) {
      const { error } = await client
        .from('push_subscriptions')
        .update({ last_seen_at: now, updated_at: now })
        .in('fcm_token', params.touchTokens);
      if (error && isSupabaseMissingTableError(error)) {
        tableMissing = true;
      }
    }

    if (!tableMissing && params.deleteInactive) {
      const { data, error } = await client
        .from('push_subscriptions')
        .delete()
        .eq('is_active', false)
        .select('id');
      if (error && isSupabaseMissingTableError(error)) {
        tableMissing = true;
      } else if (error) {
        return { ok: false, affected, error: error.message };
      } else {
        affected += Array.isArray(data) ? data.length : 0;
      }
    }

    if (!tableMissing) {
      return { ok: true, affected };
    }

    // Atomic fallback via app_settings if SQL migration hasn't been applied yet
    let fallbackAffected = 0;
    const deactivateMap = new Map(
      (params.deactivateTokens || []).map((d) => [d.fcmToken, d.reason])
    );
    const touchSet = new Set(params.touchTokens || []);
    const res = await updateAppSettingAtomicallyInSupabase<StoredPushSubscriptionRecord[]>(
      PUSH_SUBSCRIPTIONS_FALLBACK_KEY,
      [],
      (current) => {
        let next = Array.isArray(current) ? [...current] : [];
        if (params.userUnsubscribe) {
          const { userId, fcmToken, subscriptionId } = params.userUnsubscribe;
          next = next.map((sub) => {
            if (sub.userId !== userId) return sub;
            if (subscriptionId && sub.id !== subscriptionId) return sub;
            if (fcmToken && sub.fcmToken !== fcmToken) return sub;
            if (sub.isActive) fallbackAffected += 1;
            return {
              ...sub,
              isActive: false,
              lastFailureReason: 'user_unsubscribed',
              updatedAt: now,
            };
          });
        }
        if (deactivateMap.size > 0) {
          next = next.map((sub) => {
            const reason = deactivateMap.get(sub.fcmToken);
            if (!reason) return sub;
            fallbackAffected += 1;
            return {
              ...sub,
              isActive: false,
              lastFailureReason: reason,
              updatedAt: now,
            };
          });
        }
        if (touchSet.size > 0) {
          next = next.map((sub) =>
            touchSet.has(sub.fcmToken) ? { ...sub, lastSeenAt: now, updatedAt: now } : sub
          );
        }
        if (params.deleteInactive) {
          const before = next.length;
          next = next.filter((sub) => sub.isActive);
          fallbackAffected += before - next.length;
        }
        return next;
      }
    );
    return { ok: res.ok, affected: fallbackAffected, error: res.error };
  } catch (err) {
    return {
      ok: false,
      affected: 0,
      error: err instanceof Error ? err.message : 'Supabase push update failed.',
    };
  }
}

export async function listPushCampaignsFromSupabase(limit = 50): Promise<{
  ok: boolean;
  campaigns: PushCampaignRecord[];
  error?: string;
}> {
  const client = getSupabaseAdmin();
  if (!client) {
    return { ok: false, campaigns: [], error: 'Supabase not configured.' };
  }
  try {
    const { data, error } = await client
      .from('push_notification_campaigns')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (!error && Array.isArray(data)) {
      return {
        ok: true,
        campaigns: data.map((r) => mapPushCampaignRow(r as Record<string, unknown>)),
      };
    }
    if (error && isSupabaseMissingTableError(error)) {
      const list = await getAppSettingFromSupabase<PushCampaignRecord[]>(
        PUSH_CAMPAIGNS_FALLBACK_KEY,
        [],
        { bypassCache: true }
      );
      return {
        ok: true,
        campaigns: Array.isArray(list) ? list.slice(0, limit) : [],
      };
    }
    return {
      ok: false,
      campaigns: [],
      error: error?.message || 'Failed to read push campaigns.',
    };
  } catch (err) {
    return {
      ok: false,
      campaigns: [],
      error: err instanceof Error ? err.message : 'Supabase unavailable.',
    };
  }
}

export async function appendPushCampaignInSupabase(
  campaign: PushCampaignRecord
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseAdmin();
  if (!client) return { ok: false, error: 'Supabase not configured.' };
  try {
    const { error } = await client.from('push_notification_campaigns').insert({
      id: campaign.id,
      campaign_key: campaign.campaignKey,
      template_id: campaign.templateId,
      title: campaign.title,
      body: campaign.body,
      image_url: campaign.imageUrl ?? null,
      click_url: campaign.clickUrl ?? null,
      mode: campaign.mode,
      sent_by_email: campaign.sentByEmail,
      targeted_count: campaign.targetedCount,
      success_count: campaign.successCount,
      failure_count: campaign.failureCount,
      invalidated_count: campaign.invalidatedCount,
      failed_subscription_ids: campaign.failedSubscriptionIds ?? [],
      status: campaign.status,
      error_summary: campaign.errorSummary ?? null,
      created_at: campaign.createdAt,
    });
    if (!error) return { ok: true };
    if (isSupabaseMissingTableError(error)) {
      const res = await prependAppSettingListInSupabase<PushCampaignRecord>(
        PUSH_CAMPAIGNS_FALLBACK_KEY,
        campaign,
        100
      );
      return { ok: res.ok, error: res.error };
    }
    return { ok: false, error: error.message };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Supabase unavailable.',
    };
  }
}

