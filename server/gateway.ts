import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getSessionSecret } from './auth.ts';
import { ensureDataDirs, isWritableLocalFs } from './store.ts';
import {
  getAppSettingFromSupabase,
  getSupabaseAdmin,
  isSupabaseConfigured,
  persistAppSettingToSupabase,
} from './supabase.ts';

export type GatewayScope =
  | 'lookup'
  | 'stats'
  | 'like'
  | 'banner'
  | 'pubg'
  | 'freefire:read'
  | 'pubg:read'
  | 'stats:read';

export type GatewayRateLimitWindow = 'minute' | 'hour' | 'day';

export const CANONICAL_GATEWAY_SCOPES: GatewayScope[] = ['lookup', 'stats', 'like', 'banner', 'pubg'];

export const ALL_GATEWAY_SCOPES: GatewayScope[] = [
  'lookup',
  'stats',
  'like',
  'banner',
  'pubg',
  'freefire:read',
  'pubg:read',
  'stats:read',
];

export function keyHasScope(scopes: GatewayScope[], required: GatewayScope): boolean {
  if (scopes.includes(required)) return true;
  if (required === 'freefire:read' && scopes.includes('lookup')) return true;
  if (required === 'lookup' && scopes.includes('freefire:read')) return true;
  if (required === 'pubg:read' && scopes.includes('pubg')) return true;
  if (required === 'pubg' && scopes.includes('pubg:read')) return true;
  if (required === 'stats:read' && scopes.includes('stats')) return true;
  if (required === 'stats' && scopes.includes('stats:read')) return true;
  if (required === 'banner' && (scopes.includes('lookup') || scopes.includes('freefire:read'))) return true;
  return false;
}

export function getWindowDurationMs(windowUnit?: GatewayRateLimitWindow): number {
  switch (windowUnit) {
    case 'hour':
      return 60 * 60 * 1000;
    case 'day':
      return 24 * 60 * 60 * 1000;
    case 'minute':
    default:
      return 60 * 1000;
  }
}

export const USER_MAX_GATEWAY_KEYS = 10;
export const USER_MAX_RATE_LIMIT_PER_MIN = 60;
export const PRODUCTION_API_BASE_URL = 'https://krypton-ff.vercel.app/api/v1';

const HMAC_HASH_PREFIX = 'hmac_v1:';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PG_UNAVAILABLE_RETRY_MS = 60_000;

export interface StoredGatewayKey {
  id: string;
  name: string;
  description?: string;
  keyPrefix: string;
  keyHash: string;
  scopes: GatewayScope[];
  rateLimit: number; // 0 = unlimited
  rateLimitWindow: GatewayRateLimitWindow;
  rateLimitPerMinute: number; // for backward compatibility
  enabled: boolean;
  expiresAt?: string | null;
  revokedAt: string | null;
  createdAt: string;
  createdBy: string | null;
  ownerUserId?: string | null;
  lastUsedAt: string | null;
  totalRequests: number;
  successCount: number;
  failureCount: number;
  totalLatencyMs: number;
  dayKey?: string;
  dayCount?: number;
}

export interface PublicGatewayKey {
  id: string;
  name: string;
  description: string;
  keyPrefix: string;
  scopes: GatewayScope[];
  rateLimit: number; // 0 = unlimited
  rateLimitWindow: GatewayRateLimitWindow;
  rateLimitPerMinute: number; // for backward compatibility
  rateLimitUsed: number;
  rateLimitRemaining: number;
  rateLimitResetAt: string | null;
  todayRequests: number;
  enabled: boolean;
  status: 'active' | 'disabled' | 'revoked' | 'expired';
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  createdBy: string | null;
  lastUsedAt: string | null;
  totalRequests: number;
  successCount: number;
  failureCount: number;
  avgLatencyMs: number;
}

export interface GatewayRequestLog {
  id: string;
  keyId: string;
  keyPrefix: string;
  endpoint: string;
  method: string;
  status: number;
  success: boolean;
  latencyMs: number;
  errorCode?: string;
  timestamp: string;
}

interface GatewayStoreFile {
  version: number;
  keys: StoredGatewayKey[];
  logs: GatewayRequestLog[];
}

interface PgGatewayKeyRow {
  id: string;
  user_id: string | null;
  name: string;
  description: string | null;
  key_prefix: string;
  key_hash: string;
  scopes: string[] | null;
  rate_limit_per_minute: number;
  rate_limit_window?: string | null;
  enabled: boolean;
  expires_at: string | null;
  revoked_at: string | null;
  created_by: string | null;
  last_used_at: string | null;
  total_requests: number | string | null;
  success_count: number | string | null;
  failure_count: number | string | null;
  total_latency_ms: number | string | null;
  created_at: string;
}

interface PgGatewayUsageRow {
  key_id: string;
  user_id: string | null;
  minute_window_start: string;
  minute_count: number;
  day_key: string;
  day_count: number;
}

interface PgGatewayLogRow {
  id: string;
  key_id: string;
  key_prefix: string;
  endpoint: string;
  method: string;
  status: number;
  success: boolean;
  latency_ms: number;
  error_code: string | null;
  created_at: string;
}

const DATA_FILE = path.join(process.cwd(), 'data', 'api-gateway.json');
const SUPABASE_GATEWAY_KEY = 'api_gateway_store';
const MAX_LOGS = 250;

let memoryStore: GatewayStoreFile | null = null;
let supabaseHydrated = false;
let pgTablesUnavailableUntil = 0;
const rateWindows = new Map<string, number[]>();

function isUuid(value: string | null | undefined): value is string {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

function getUtcDayKey(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function canUseGatewayPgTables(): boolean {
  return isSupabaseConfigured() && Boolean(getSupabaseAdmin()) && Date.now() >= pgTablesUnavailableUntil;
}

export class GatewayPersistenceError extends Error {
  readonly status: number;
  readonly code: 'GATEWAY_DB_UNAVAILABLE' | 'GATEWAY_SCHEMA_OUTDATED';
  constructor(
    message: string,
    code: 'GATEWAY_DB_UNAVAILABLE' | 'GATEWAY_SCHEMA_OUTDATED' = 'GATEWAY_DB_UNAVAILABLE',
    status = 503
  ) {
    super(message);
    this.name = 'GatewayPersistenceError';
    this.code = code;
    this.status = status;
  }
}

function isMissingRateLimitWindowColumnError(
  error: { code?: string | null; message?: string | null } | null | undefined
): boolean {
  if (!error) return false;
  const code = String(error.code || '').toUpperCase();
  const msg = String(error.message || '').toLowerCase();
  return (
    (code === 'PGRST204' || code === '42703') &&
    msg.includes('rate_limit_window')
  );
}

function isMissingFunctionSignatureError(
  error: { code?: string | null; message?: string | null } | null | undefined
): boolean {
  if (!error) return false;
  const code = String(error.code || '').toUpperCase();
  const msg = String(error.message || '').toLowerCase();
  return (
    code === '42883' ||
    code === 'PGRST202' ||
    msg.includes('could not find the function') ||
    (msg.includes('function') && msg.includes('does not exist'))
  );
}

function isMissingPgRelationOrRpcError(error: { code?: string | null; message?: string | null } | null | undefined): boolean {
  if (!error) return false;
  if (isMissingRateLimitWindowColumnError(error)) return false;
  const code = String(error.code || '').toUpperCase();
  const msg = String(error.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === '42883' ||
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('could not find the function') ||
    (msg.includes('relation') && msg.includes('does not exist')) ||
    (msg.includes('function') && msg.includes('does not exist'))
  );
}

function handlePgError(error: { code?: string | null; message?: string | null } | null | undefined): void {
  if (isMissingPgRelationOrRpcError(error)) {
    pgTablesUnavailableUntil = Date.now() + PG_UNAVAILABLE_RETRY_MS;
  }
}

function isStrictProductionServerless(): boolean {
  return process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
}

function getApiKeyPepper(): string {
  const configured =
    process.env.API_KEY_PEPPER?.trim() || process.env.PROVIDER_ENCRYPTION_SECRET?.trim();
  if (configured && configured.length >= 12) {
    return configured;
  }
  return getSessionSecret();
}

export function hashGatewayKey(rawKey: string): string {
  const hex = crypto
    .createHmac('sha256', getApiKeyPepper())
    .update(rawKey, 'utf8')
    .digest('hex');
  return `${HMAC_HASH_PREFIX}${hex}`;
}

export function hashGatewayKeyLegacySha256(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey, 'utf8').digest('hex');
}

function safeHashEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function matchesStoredKeyHash(storedHash: string, rawKey: string): boolean {
  const peppered = hashGatewayKey(rawKey);
  if (safeHashEqual(storedHash, peppered)) {
    return true;
  }
  // Support legacy unsalted SHA-256 keys created prior to HMAC-SHA256 migration
  if (!storedHash.startsWith(HMAC_HASH_PREFIX)) {
    return safeHashEqual(storedHash, hashGatewayKeyLegacySha256(rawKey));
  }
  return false;
}

export async function hydrateGatewayStoreFromSupabase(): Promise<void> {
  if (supabaseHydrated || !isSupabaseConfigured()) return;
  supabaseHydrated = true;
  try {
    const remote = await getAppSettingFromSupabase<Partial<GatewayStoreFile> | null>(
      SUPABASE_GATEWAY_KEY,
      null
    );
    if (remote && (Array.isArray(remote.keys) || Array.isArray(remote.logs))) {
      memoryStore = {
        version: 1,
        keys: Array.isArray(remote.keys) ? remote.keys : [],
        logs: Array.isArray(remote.logs) ? remote.logs.slice(0, MAX_LOGS) : [],
      };
    }
  } catch {
    // Non-fatal fallback to local JSON
  }
}

function loadStore(): GatewayStoreFile {
  if (memoryStore) return memoryStore;
  if (isWritableLocalFs()) {
    try {
      ensureDataDirs();
      if (fs.existsSync(DATA_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) as Partial<GatewayStoreFile>;
        memoryStore = {
          version: 1,
          keys: Array.isArray(parsed.keys) ? parsed.keys : [],
          logs: Array.isArray(parsed.logs) ? parsed.logs.slice(0, MAX_LOGS) : [],
        };
        return memoryStore;
      }
    } catch {
      // fall through to empty store
    }
  }
  memoryStore = { version: 1, keys: [], logs: [] };
  return memoryStore;
}

function saveStore(options?: { skipRemoteAppSetting?: boolean }): void {
  if (!memoryStore) return;
  if (isSupabaseConfigured() && !options?.skipRemoteAppSetting && !canUseGatewayPgTables()) {
    void persistAppSettingToSupabase(SUPABASE_GATEWAY_KEY, memoryStore).catch(() => {});
  }
  if (!isWritableLocalFs()) return;
  try {
    ensureDataDirs();
    const tmp = `${DATA_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(memoryStore, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, DATA_FILE);
  } catch {
    // ignore fs errors on read-only environments
  }
}

function normalizeOptionalExpiresAt(raw: string | null | undefined): string | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  const parsedMs = Date.parse(trimmed);
  if (!Number.isFinite(parsedMs)) {
    throw new Error('Invalid expiresAt date.');
  }
  return new Date(parsedMs).toISOString();
}

export function isGatewayKeyExpired(expiresAt?: string | null, nowMs: number = Date.now()): boolean {
  if (!expiresAt) return false;
  const expMs = Date.parse(expiresAt);
  return Number.isFinite(expMs) && expMs <= nowMs;
}

function pgRowToStoredKey(row: PgGatewayKeyRow): StoredGatewayKey {
  const validScopes = Array.isArray(row.scopes)
    ? row.scopes.filter((s): s is GatewayScope => ALL_GATEWAY_SCOPES.includes(s as GatewayScope))
    : [];
  const rawLimit = Number(row.rate_limit_per_minute);
  const effectiveLimit = Number.isFinite(rawLimit) && rawLimit >= 0 ? rawLimit : 0;
  const rawWindow = String(row.rate_limit_window || 'minute').toLowerCase();
  const validWindow: GatewayRateLimitWindow =
    rawWindow === 'hour' || rawWindow === 'day' ? rawWindow : 'minute';
  return {
    id: row.id,
    name: row.name,
    description: row.description || '',
    keyPrefix: row.key_prefix,
    keyHash: row.key_hash,
    scopes: validScopes.length > 0 ? validScopes : ['lookup', 'stats'],
    rateLimit: effectiveLimit,
    rateLimitWindow: validWindow,
    rateLimitPerMinute: effectiveLimit,
    enabled: Boolean(row.enabled),
    expiresAt: row.expires_at ?? null,
    revokedAt: row.revoked_at ?? null,
    createdAt: row.created_at,
    createdBy: row.created_by ?? null,
    ownerUserId: row.user_id ?? null,
    lastUsedAt: row.last_used_at ?? null,
    totalRequests: Number(row.total_requests || 0),
    successCount: Number(row.success_count || 0),
    failureCount: Number(row.failure_count || 0),
    totalLatencyMs: Number(row.total_latency_ms || 0),
  };
}

function pgLogToGatewayLog(row: PgGatewayLogRow): GatewayRequestLog {
  return {
    id: row.id,
    keyId: row.key_id,
    keyPrefix: row.key_prefix,
    endpoint: row.endpoint,
    method: row.method,
    status: Number(row.status),
    success: Boolean(row.success),
    latencyMs: Number(row.latency_ms || 0),
    errorCode: row.error_code ?? undefined,
    timestamp: row.created_at,
  };
}

function toPublicGatewayKeyWithUsage(
  k: StoredGatewayKey,
  nowMs: number = Date.now(),
  usageOverride?: {
    used: number;
    resetAtIso: string | null;
    todayRequests: number;
  }
): PublicGatewayKey {
  const expired = !k.revokedAt && isGatewayKeyExpired(k.expiresAt, nowMs);
  const effectiveLimit = k.rateLimit !== undefined ? k.rateLimit : (k.rateLimitPerMinute ?? 0);
  const windowDurationMs = getWindowDurationMs(k.rateLimitWindow);
  const windowStart = nowMs - windowDurationMs;
  const activeHits = (rateWindows.get(k.id) || []).filter((ts) => ts > windowStart);

  const rateLimitUsed = usageOverride ? usageOverride.used : activeHits.length;
  const rateLimitRemaining =
    effectiveLimit === 0 ? 999999 : Math.max(0, effectiveLimit - rateLimitUsed);
  const rateLimitResetAt = usageOverride
    ? usageOverride.resetAtIso
    : activeHits.length > 0
    ? new Date(activeHits[0] + windowDurationMs).toISOString()
    : null;

  const todayKey = getUtcDayKey(nowMs);
  const localToday = k.dayKey === todayKey ? Number(k.dayCount || 0) : 0;
  const todayRequests = usageOverride ? usageOverride.todayRequests : localToday;

  return {
    id: k.id,
    name: k.name,
    description: typeof k.description === 'string' ? k.description : '',
    keyPrefix: k.keyPrefix,
    scopes: [...k.scopes],
    rateLimit: effectiveLimit,
    rateLimitWindow: k.rateLimitWindow || 'minute',
    rateLimitPerMinute: effectiveLimit,
    rateLimitUsed,
    rateLimitRemaining,
    rateLimitResetAt,
    todayRequests,
    enabled: k.enabled,
    status: k.revokedAt ? 'revoked' : expired ? 'expired' : k.enabled ? 'active' : 'disabled',
    expiresAt: k.expiresAt ?? null,
    revokedAt: k.revokedAt,
    createdAt: k.createdAt,
    createdBy: k.createdBy,
    lastUsedAt: k.lastUsedAt,
    totalRequests: k.totalRequests,
    successCount: k.successCount,
    failureCount: k.failureCount,
    avgLatencyMs: k.totalRequests > 0 ? Math.round(k.totalLatencyMs / k.totalRequests) : 0,
  };
}

export function toPublicGatewayKey(k: StoredGatewayKey, nowMs: number = Date.now()): PublicGatewayKey {
  return toPublicGatewayKeyWithUsage(k, nowMs);
}

export function listGatewayKeys(): PublicGatewayKey[] {
  const store = loadStore();
  return store.keys
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map((k) => toPublicGatewayKey(k));
}

export function listGatewayKeysByOwner(ownerUserId: string): PublicGatewayKey[] {
  if (!ownerUserId) return [];
  const store = loadStore();
  return store.keys
    .filter((k) => k.ownerUserId === ownerUserId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map((k) => toPublicGatewayKey(k));
}

async function listPgUsageMapForKeys(keyIds: string[], nowMs: number): Promise<Map<string, PgGatewayUsageRow>> {
  const map = new Map<string, PgGatewayUsageRow>();
  if (!canUseGatewayPgTables() || keyIds.length === 0) return map;
  const client = getSupabaseAdmin();
  if (!client) return map;
  try {
    const { data, error } = await client
      .from('developer_api_usage')
      .select('key_id, user_id, minute_window_start, minute_count, day_key, day_count')
      .in('key_id', keyIds);
    if (error) {
      handlePgError(error);
      return map;
    }
    const nowIsoCutoff = nowMs - 60_000;
    const todayKey = getUtcDayKey(nowMs);
    for (const row of (data || []) as PgGatewayUsageRow[]) {
      const startMs = Date.parse(row.minute_window_start);
      const activeMinute = Number.isFinite(startMs) && startMs > nowIsoCutoff;
      map.set(row.key_id, {
        ...row,
        minute_count: activeMinute ? Number(row.minute_count || 0) : 0,
        day_count: row.day_key === todayKey ? Number(row.day_count || 0) : 0,
      });
    }
  } catch {
    // non-fatal
  }
  return map;
}

export async function listGatewayKeysAsync(): Promise<PublicGatewayKey[]> {
  if (canUseGatewayPgTables()) {
    const client = getSupabaseAdmin()!;
    try {
      const { data, error } = await client
        .from('developer_api_keys')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) {
        const stored = (data as PgGatewayKeyRow[]).map(pgRowToStoredKey);
        const nowMs = Date.now();
        const usageMap = await listPgUsageMapForKeys(
          stored.map((k) => k.id),
          nowMs
        );
        return stored.map((k) => {
          const u = usageMap.get(k.id);
          if (!u) return toPublicGatewayKey(k, nowMs);
          return toPublicGatewayKeyWithUsage(k, nowMs, {
            used: u.minute_count,
            resetAtIso: u.minute_count > 0 ? new Date(Date.parse(u.minute_window_start) + 60_000).toISOString() : null,
            todayRequests: u.day_count,
          });
        });
      }
      if (error) handlePgError(error);
    } catch {
      // fall through to local store
    }
  }
  return listGatewayKeys();
}

export async function listGatewayKeysByOwnerAsync(ownerUserId: string): Promise<PublicGatewayKey[]> {
  if (!ownerUserId) return [];
  if (canUseGatewayPgTables() && isUuid(ownerUserId)) {
    const client = getSupabaseAdmin()!;
    try {
      const { data, error } = await client
        .from('developer_api_keys')
        .select('*')
        .eq('user_id', ownerUserId)
        .order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) {
        const stored = (data as PgGatewayKeyRow[]).map(pgRowToStoredKey);
        if (stored.length === 0) {
          return [];
        }
        const nowMs = Date.now();
        const usageMap = await listPgUsageMapForKeys(
          stored.map((k) => k.id),
          nowMs
        );
        return stored.map((k) => {
          const u = usageMap.get(k.id);
          if (!u) return toPublicGatewayKey(k, nowMs);
          return toPublicGatewayKeyWithUsage(k, nowMs, {
            used: u.minute_count,
            resetAtIso:
              u.minute_count > 0
                ? new Date(Date.parse(u.minute_window_start) + getWindowDurationMs(k.rateLimitWindow)).toISOString()
                : null,
            todayRequests: u.day_count,
          });
        });
      }
      if (error) {
        handlePgError(error);
        if (isStrictProductionServerless()) {
          throw new GatewayPersistenceError('Unable to load API keys from database.');
        }
      }
    } catch (err) {
      if (err instanceof GatewayPersistenceError) throw err;
      if (isStrictProductionServerless()) {
        throw new GatewayPersistenceError('Unable to reach database while loading API keys.');
      }
    }
  }
  return listGatewayKeysByOwner(ownerUserId);
}

function buildNewStoredKeyRecord(input: {
  name: string;
  description?: string;
  scopes: GatewayScope[];
  rateLimit?: number;
  rateLimitPerMinute?: number;
  rateLimitWindow?: GatewayRateLimitWindow;
  expiresAt?: string | null;
  createdBy?: string | null;
  ownerUserId?: string | null;
}): { record: StoredGatewayKey; plaintextKey: string } {
  const cleanName = input.name.trim().slice(0, 80);
  if (!cleanName) throw new Error('API key name is required.');
  const cleanDescription =
    typeof input.description === 'string' ? input.description.trim().slice(0, 200) : '';
  const validScopes = Array.from(
    new Set(input.scopes.filter((s): s is GatewayScope => ALL_GATEWAY_SCOPES.includes(s)))
  );
  if (validScopes.length === 0) throw new Error('At least one valid scope is required.');

  const rawLimit = input.rateLimit !== undefined ? input.rateLimit : input.rateLimitPerMinute;
  const parsedLimit = Number(rawLimit);
  const rateLimit = Number.isFinite(parsedLimit) && parsedLimit >= 0
    ? Math.min(100000, Math.round(parsedLimit))
    : 0;

  const validWindow: GatewayRateLimitWindow =
    input.rateLimitWindow === 'hour' || input.rateLimitWindow === 'day'
      ? input.rateLimitWindow
      : 'minute';

  const normalizedExpiresAt = normalizeOptionalExpiresAt(input.expiresAt);

  const secretPart = crypto.randomBytes(24).toString('base64url');
  const plaintextKey = `kff_live_${secretPart}`;
  const keyPrefix = plaintextKey.slice(0, 14);
  const keyHash = hashGatewayKey(plaintextKey);
  const nowIso = new Date().toISOString();

  const record: StoredGatewayKey = {
    id: crypto.randomUUID(),
    name: cleanName,
    description: cleanDescription,
    keyPrefix,
    keyHash,
    scopes: validScopes,
    rateLimit,
    rateLimitWindow: validWindow,
    rateLimitPerMinute: rateLimit,
    enabled: true,
    expiresAt: normalizedExpiresAt,
    revokedAt: null,
    createdAt: nowIso,
    createdBy: input.createdBy ?? null,
    ownerUserId: input.ownerUserId ?? null,
    lastUsedAt: null,
    totalRequests: 0,
    successCount: 0,
    failureCount: 0,
    totalLatencyMs: 0,
    dayKey: getUtcDayKey(),
    dayCount: 0,
  };
  return { record, plaintextKey };
}

async function syncKeyInsertToPg(
  record: StoredGatewayKey,
  options?: { strict?: boolean }
): Promise<boolean> {
  if (!canUseGatewayPgTables()) {
    if (options?.strict && isSupabaseConfigured() && isStrictProductionServerless()) {
      throw new GatewayPersistenceError(
        'API key database tables are temporarily unavailable. Please verify Supabase schema migrations.'
      );
    }
    return false;
  }
  if (record.ownerUserId && !isUuid(record.ownerUserId)) {
    if (options?.strict) {
      throw new GatewayPersistenceError('Invalid user identifier format for API key persistence.');
    }
    return false;
  }
  const client = getSupabaseAdmin();
  if (!client) {
    if (options?.strict && isSupabaseConfigured()) {
      throw new GatewayPersistenceError('Supabase client is not initialized.');
    }
    return false;
  }
  const rowPayload: Record<string, unknown> = {
    id: record.id,
    user_id: record.ownerUserId && isUuid(record.ownerUserId) ? record.ownerUserId : null,
    name: record.name,
    description: record.description || '',
    key_prefix: record.keyPrefix,
    key_hash: record.keyHash,
    scopes: record.scopes,
    rate_limit_per_minute: record.rateLimit,
    rate_limit_window: record.rateLimitWindow,
    enabled: record.enabled,
    expires_at: record.expiresAt ?? null,
    revoked_at: record.revokedAt,
    created_by: record.createdBy,
    created_at: record.createdAt,
    updated_at: record.createdAt,
  };
  try {
    let { error } = await client.from('developer_api_keys').insert(rowPayload);
    if (error && isMissingRateLimitWindowColumnError(error)) {
      if (record.rateLimitWindow !== 'minute') {
        throw new GatewayPersistenceError(
          'Database schema requires migration 20270101_developer_api_gateway_hardening.sql to support hour/day rate-limit windows.',
          'GATEWAY_SCHEMA_OUTDATED',
          503
        );
      }
      console.warn(
        '[Gateway] Column rate_limit_window missing on developer_api_keys; retrying minute-window insert without it. Apply supabase/migrations/20270101_developer_api_gateway_hardening.sql.'
      );
      delete rowPayload.rate_limit_window;
      const retryRes = await client.from('developer_api_keys').insert(rowPayload);
      error = retryRes.error;
    }
    if (error) {
      handlePgError(error);
      if (options?.strict) {
        const msg = String(error.message || 'Database insert failed.');
        if (error.code === '23514' && record.rateLimit === 0) {
          throw new GatewayPersistenceError(
            'Database schema requires migration 20270101_developer_api_gateway_hardening.sql to allow unlimited keys (rateLimit = 0).',
            'GATEWAY_SCHEMA_OUTDATED',
            503
          );
        }
        throw new GatewayPersistenceError(`Failed to save API key to database: ${msg}`);
      }
      return false;
    }
    return true;
  } catch (err) {
    if (err instanceof GatewayPersistenceError) throw err;
    if (options?.strict) {
      throw new GatewayPersistenceError(
        err instanceof Error ? `Failed to save API key to database: ${err.message}` : 'Failed to save API key to database.'
      );
    }
    return false;
  }
}

async function syncKeyUpdateToPg(
  id: string,
  patch: Partial<{
    name: string;
    description: string;
    enabled: boolean;
    scopes: GatewayScope[];
    rateLimit: number;
    rateLimitWindow: GatewayRateLimitWindow;
    rateLimitPerMinute: number;
    expiresAt: string | null;
    revokedAt: string | null;
  }>,
  options?: { strict?: boolean }
): Promise<PgGatewayKeyRow | null> {
  if (!canUseGatewayPgTables() || !isUuid(id)) {
    if (options?.strict && isSupabaseConfigured() && isStrictProductionServerless() && isUuid(id)) {
      throw new GatewayPersistenceError('API key database tables are temporarily unavailable.');
    }
    return null;
  }
  const client = getSupabaseAdmin();
  if (!client) return null;
  const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.name !== undefined) payload.name = patch.name;
  if (patch.description !== undefined) payload.description = patch.description;
  if (patch.enabled !== undefined) payload.enabled = patch.enabled;
  if (patch.scopes !== undefined) payload.scopes = patch.scopes;
  if (patch.rateLimit !== undefined) payload.rate_limit_per_minute = patch.rateLimit;
  else if (patch.rateLimitPerMinute !== undefined) payload.rate_limit_per_minute = patch.rateLimitPerMinute;
  if (patch.rateLimitWindow !== undefined) payload.rate_limit_window = patch.rateLimitWindow;
  if (patch.expiresAt !== undefined) payload.expires_at = patch.expiresAt;
  if (patch.revokedAt !== undefined) payload.revoked_at = patch.revokedAt;

  try {
    let { data, error } = await client
      .from('developer_api_keys')
      .update(payload)
      .eq('id', id)
      .select('*')
      .maybeSingle();
    if (error && isMissingRateLimitWindowColumnError(error)) {
      if (patch.rateLimitWindow && patch.rateLimitWindow !== 'minute') {
        throw new GatewayPersistenceError(
          'Database schema requires migration 20270101_developer_api_gateway_hardening.sql to update rate-limit window.',
          'GATEWAY_SCHEMA_OUTDATED',
          503
        );
      }
      delete payload.rate_limit_window;
      const retryRes = await client
        .from('developer_api_keys')
        .update(payload)
        .eq('id', id)
        .select('*')
        .maybeSingle();
      data = retryRes.data;
      error = retryRes.error;
    }
    if (error) {
      handlePgError(error);
      if (options?.strict) {
        if (error.code === '23514' && payload.rate_limit_per_minute === 0) {
          throw new GatewayPersistenceError(
            'Database schema requires migration 20270101_developer_api_gateway_hardening.sql to allow unlimited keys (rateLimit = 0).',
            'GATEWAY_SCHEMA_OUTDATED',
            503
          );
        }
        throw new GatewayPersistenceError(`Failed to update API key in database: ${error.message}`);
      }
      return null;
    }
    return (data as PgGatewayKeyRow | null) ?? null;
  } catch (err) {
    if (err instanceof GatewayPersistenceError) throw err;
    if (options?.strict) {
      throw new GatewayPersistenceError('Failed to update API key in database.');
    }
    return null;
  }
}

async function syncKeyDeleteToPg(id: string, options?: { strict?: boolean }): Promise<boolean> {
  if (!canUseGatewayPgTables() || !isUuid(id)) {
    if (options?.strict && isSupabaseConfigured() && isStrictProductionServerless() && isUuid(id)) {
      throw new GatewayPersistenceError('API key database tables are temporarily unavailable.');
    }
    return false;
  }
  const client = getSupabaseAdmin();
  if (!client) return false;
  try {
    const { data, error } = await client
      .from('developer_api_keys')
      .delete()
      .eq('id', id)
      .select('id');
    if (error) {
      handlePgError(error);
      if (options?.strict) {
        throw new GatewayPersistenceError(`Failed to delete API key from database: ${error.message}`);
      }
      return false;
    }
    return Array.isArray(data) && data.length > 0;
  } catch (err) {
    if (err instanceof GatewayPersistenceError) throw err;
    if (options?.strict) {
      throw new GatewayPersistenceError('Failed to delete API key from database.');
    }
    return false;
  }
}

function upsertLocalStoreKey(record: StoredGatewayKey): void {
  const store = loadStore();
  const idx = store.keys.findIndex((k) => k.id === record.id);
  if (idx >= 0) store.keys[idx] = record;
  else store.keys.unshift(record);
  saveStore({ skipRemoteAppSetting: true });
}

export function createGatewayKey(input: {
  name: string;
  description?: string;
  scopes: GatewayScope[];
  rateLimit?: number;
  rateLimitPerMinute?: number;
  rateLimitWindow?: GatewayRateLimitWindow;
  expiresAt?: string | null;
  createdBy?: string | null;
  ownerUserId?: string | null;
}): { key: PublicGatewayKey; plaintextKey: string } {
  const { record, plaintextKey } = buildNewStoredKeyRecord(input);
  const store = loadStore();
  store.keys.unshift(record);
  saveStore();
  void syncKeyInsertToPg(record);
  return { key: toPublicGatewayKey(record), plaintextKey };
}

export async function createGatewayKeyAsync(input: {
  name: string;
  description?: string;
  scopes: GatewayScope[];
  rateLimit?: number;
  rateLimitPerMinute?: number;
  rateLimitWindow?: GatewayRateLimitWindow;
  expiresAt?: string | null;
  createdBy?: string | null;
  ownerUserId?: string | null;
}): Promise<{ key: PublicGatewayKey; plaintextKey: string }> {
  const { record, plaintextKey } = buildNewStoredKeyRecord(input);
  if (canUseGatewayPgTables() || (isSupabaseConfigured() && isStrictProductionServerless())) {
    const inserted = await syncKeyInsertToPg(record, { strict: true });
    if (inserted) {
      upsertLocalStoreKey(record);
      return { key: toPublicGatewayKey(record), plaintextKey };
    }
  }
  const store = loadStore();
  store.keys.unshift(record);
  saveStore();
  return { key: toPublicGatewayKey(record), plaintextKey };
}

export function updateGatewayKey(
  id: string,
  patch: {
    name?: string;
    description?: string;
    enabled?: boolean;
    scopes?: GatewayScope[];
    rateLimit?: number;
    rateLimitPerMinute?: number;
    rateLimitWindow?: GatewayRateLimitWindow;
    expiresAt?: string | null;
  }
): PublicGatewayKey | null {
  const store = loadStore();
  const key = store.keys.find((k) => k.id === id);
  if (!key || key.revokedAt) return null;

  if (typeof patch.name === 'string' && patch.name.trim()) {
    key.name = patch.name.trim().slice(0, 80);
  }
  if (typeof patch.description === 'string') {
    key.description = patch.description.trim().slice(0, 200);
  }
  if (typeof patch.enabled === 'boolean') {
    key.enabled = patch.enabled;
  }
  if (patch.expiresAt !== undefined) {
    key.expiresAt = normalizeOptionalExpiresAt(patch.expiresAt);
  }
  if (Array.isArray(patch.scopes)) {
    const validScopes = Array.from(
      new Set(patch.scopes.filter((s): s is GatewayScope => ALL_GATEWAY_SCOPES.includes(s)))
    );
    if (validScopes.length > 0) key.scopes = validScopes;
  }
  if (typeof patch.rateLimit === 'number' && Number.isFinite(patch.rateLimit)) {
    const lim = Math.max(0, Math.min(100000, Math.round(patch.rateLimit)));
    key.rateLimit = lim;
    key.rateLimitPerMinute = lim;
  } else if (typeof patch.rateLimitPerMinute === 'number' && Number.isFinite(patch.rateLimitPerMinute)) {
    const lim = Math.max(0, Math.min(100000, Math.round(patch.rateLimitPerMinute)));
    key.rateLimit = lim;
    key.rateLimitPerMinute = lim;
  }
  if (patch.rateLimitWindow === 'minute' || patch.rateLimitWindow === 'hour' || patch.rateLimitWindow === 'day') {
    key.rateLimitWindow = patch.rateLimitWindow;
  }

  saveStore();
  void syncKeyUpdateToPg(key.id, {
    name: key.name,
    description: key.description,
    enabled: key.enabled,
    scopes: key.scopes,
    rateLimit: key.rateLimit,
    rateLimitWindow: key.rateLimitWindow,
    rateLimitPerMinute: key.rateLimitPerMinute,
    expiresAt: key.expiresAt ?? null,
  });
  return toPublicGatewayKey(key);
}

export async function updateGatewayKeyAsync(
  id: string,
  patch: {
    name?: string;
    description?: string;
    enabled?: boolean;
    scopes?: GatewayScope[];
    rateLimit?: number;
    rateLimitPerMinute?: number;
    rateLimitWindow?: GatewayRateLimitWindow;
    expiresAt?: string | null;
  }
): Promise<PublicGatewayKey | null> {
  if (canUseGatewayPgTables() && isUuid(id)) {
    const client = getSupabaseAdmin()!;
    const { data: existing, error: fetchErr } = await client
      .from('developer_api_keys')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (fetchErr) {
      handlePgError(fetchErr);
      if (isStrictProductionServerless()) {
        throw new GatewayPersistenceError('Failed to fetch API key from database.');
      }
      return updateGatewayKey(id, patch);
    }
    if (!existing || existing.revoked_at) return null;

    const cleanPatch: {
      name?: string;
      description?: string;
      enabled?: boolean;
      scopes?: GatewayScope[];
      rateLimit?: number;
      rateLimitWindow?: GatewayRateLimitWindow;
      expiresAt?: string | null;
    } = {};
    if (typeof patch.name === 'string' && patch.name.trim()) cleanPatch.name = patch.name.trim().slice(0, 80);
    if (typeof patch.description === 'string') cleanPatch.description = patch.description.trim().slice(0, 200);
    if (typeof patch.enabled === 'boolean') cleanPatch.enabled = patch.enabled;
    if (patch.expiresAt !== undefined) cleanPatch.expiresAt = normalizeOptionalExpiresAt(patch.expiresAt);
    if (Array.isArray(patch.scopes)) {
      const validScopes = Array.from(
        new Set(patch.scopes.filter((s): s is GatewayScope => ALL_GATEWAY_SCOPES.includes(s)))
      );
      if (validScopes.length > 0) cleanPatch.scopes = validScopes;
    }
    const rawLimit = patch.rateLimit !== undefined ? patch.rateLimit : patch.rateLimitPerMinute;
    if (typeof rawLimit === 'number' && Number.isFinite(rawLimit)) {
      cleanPatch.rateLimit = Math.max(0, Math.min(100000, Math.round(rawLimit)));
    }
    if (patch.rateLimitWindow === 'minute' || patch.rateLimitWindow === 'hour' || patch.rateLimitWindow === 'day') {
      cleanPatch.rateLimitWindow = patch.rateLimitWindow;
    }

    const updatedRow = await syncKeyUpdateToPg(id, cleanPatch, { strict: true });
    if (!updatedRow) return null;
    const stored = pgRowToStoredKey(updatedRow);
    upsertLocalStoreKey(stored);
    return toPublicGatewayKey(stored);
  }
  return updateGatewayKey(id, patch);
}

export function revokeGatewayKey(id: string): PublicGatewayKey | null {
  const store = loadStore();
  const key = store.keys.find((k) => k.id === id);
  if (!key) return null;
  key.enabled = false;
  key.revokedAt = key.revokedAt || new Date().toISOString();
  rateWindows.delete(key.id);
  saveStore();
  void syncKeyUpdateToPg(key.id, { enabled: false, revokedAt: key.revokedAt });
  return toPublicGatewayKey(key);
}

export async function revokeGatewayKeyAsync(id: string): Promise<PublicGatewayKey | null> {
  if (canUseGatewayPgTables() && isUuid(id)) {
    const nowIso = new Date().toISOString();
    const updatedRow = await syncKeyUpdateToPg(
      id,
      { enabled: false, revokedAt: nowIso },
      { strict: true }
    );
    if (!updatedRow) return null;
    rateWindows.delete(id);
    const stored = pgRowToStoredKey(updatedRow);
    upsertLocalStoreKey(stored);
    return toPublicGatewayKey(stored);
  }
  return revokeGatewayKey(id);
}

export function deleteGatewayKey(id: string): boolean {
  const store = loadStore();
  const idx = store.keys.findIndex((k) => k.id === id);
  if (idx === -1) return false;
  store.keys.splice(idx, 1);
  rateWindows.delete(id);
  saveStore();
  void syncKeyDeleteToPg(id);
  return true;
}

export async function deleteGatewayKeyAsync(id: string): Promise<boolean> {
  if (canUseGatewayPgTables() && isUuid(id)) {
    const deleted = await syncKeyDeleteToPg(id, { strict: true });
    if (deleted) {
      const store = loadStore();
      const idx = store.keys.findIndex((k) => k.id === id);
      if (idx !== -1) {
        store.keys.splice(idx, 1);
        saveStore({ skipRemoteAppSetting: true });
      }
      rateWindows.delete(id);
    }
    return deleted;
  }
  return deleteGatewayKey(id);
}

export type GatewayAuthResult =
  | {
      ok: true;
      key: StoredGatewayKey;
      rateLimit: { limit: number; remaining: number; resetAtMs: number };
    }
  | {
      ok: false;
      status: number;
      errorCode:
        | 'API_KEY_MISSING'
        | 'API_KEY_INVALID'
        | 'API_KEY_DISABLED'
        | 'API_KEY_REVOKED'
        | 'API_KEY_EXPIRED'
        | 'INSUFFICIENT_SCOPE'
        | 'RATE_LIMIT_EXCEEDED'
        | 'GATEWAY_DB_UNAVAILABLE';
      error: string;
      retryAfterSec?: number;
      rateLimit?: { limit: number; remaining: number; resetAtMs: number };
    };

function consumeLocalQuotaAtomic(
  match: StoredGatewayKey,
  nowMs: number
):
  | { ok: true; rateLimit: { limit: number; remaining: number; resetAtMs: number } }
  | {
      ok: false;
      retryAfterSec: number;
      rateLimit: { limit: number; remaining: number; resetAtMs: number };
    } {
  const effectiveLimit = match.rateLimit !== undefined ? match.rateLimit : (match.rateLimitPerMinute ?? 0);
  const windowDurationMs = getWindowDurationMs(match.rateLimitWindow);

  // 0 = unlimited quota
  if (effectiveLimit === 0) {
    const todayKey = getUtcDayKey(nowMs);
    if (match.dayKey !== todayKey) {
      match.dayKey = todayKey;
      match.dayCount = 1;
    } else {
      match.dayCount = (match.dayCount || 0) + 1;
    }
    return {
      ok: true,
      rateLimit: {
        limit: 0,
        remaining: 999999,
        resetAtMs: nowMs + windowDurationMs,
      },
    };
  }

  const windowStart = nowMs - windowDurationMs;
  const timestamps = (rateWindows.get(match.id) || []).filter((ts) => ts > windowStart);
  if (timestamps.length >= effectiveLimit) {
    const oldest = timestamps[0] || nowMs;
    const resetAtMs = oldest + windowDurationMs;
    const retryAfterSec = Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000));
    rateWindows.set(match.id, timestamps);
    return {
      ok: false,
      retryAfterSec,
      rateLimit: {
        limit: effectiveLimit,
        remaining: 0,
        resetAtMs,
      },
    };
  }

  timestamps.push(nowMs);
  rateWindows.set(match.id, timestamps);
  const todayKey = getUtcDayKey(nowMs);
  if (match.dayKey !== todayKey) {
    match.dayKey = todayKey;
    match.dayCount = 1;
  } else {
    match.dayCount = (match.dayCount || 0) + 1;
  }

  return {
    ok: true,
    rateLimit: {
      limit: effectiveLimit,
      remaining: Math.max(0, effectiveLimit - timestamps.length),
      resetAtMs: (timestamps[0] || nowMs) + windowDurationMs,
    },
  };
}

function validateMatchedGatewayKey(
  match: StoredGatewayKey,
  requiredScope: GatewayScope,
  nowMs: number
): GatewayAuthResult | null {
  if (match.revokedAt) {
    return {
      ok: false,
      status: 403,
      errorCode: 'API_KEY_REVOKED',
      error: 'This API key has been permanently revoked.',
    };
  }

  if (!match.enabled) {
    return {
      ok: false,
      status: 403,
      errorCode: 'API_KEY_DISABLED',
      error: 'This API key is currently disabled.',
    };
  }

  if (isGatewayKeyExpired(match.expiresAt, nowMs)) {
    return {
      ok: false,
      status: 403,
      errorCode: 'API_KEY_EXPIRED',
      error: 'This API key has expired.',
    };
  }

  if (!keyHasScope(match.scopes, requiredScope)) {
    return {
      ok: false,
      status: 403,
      errorCode: 'INSUFFICIENT_SCOPE',
      error: `Missing required scope: ${requiredScope}.`,
    };
  }

  return null;
}

export function authenticateGatewayKey(
  rawKey: string | undefined | null,
  requiredScope: GatewayScope,
  nowMs: number = Date.now()
): GatewayAuthResult {
  const clean = typeof rawKey === 'string' ? rawKey.trim() : '';
  if (!clean) {
    return {
      ok: false,
      status: 401,
      errorCode: 'API_KEY_MISSING',
      error: 'Missing API key. Provide X-API-Key header or Authorization: Bearer <key>.',
    };
  }

  const store = loadStore();
  const match = store.keys.find((k) => matchesStoredKeyHash(k.keyHash, clean));
  if (!match) {
    return {
      ok: false,
      status: 401,
      errorCode: 'API_KEY_INVALID',
      error: 'Invalid API key.',
    };
  }

  const validationErr = validateMatchedGatewayKey(match, requiredScope, nowMs);
  if (validationErr) return validationErr;

  const quota = consumeLocalQuotaAtomic(match, nowMs);
  if (!quota.ok) {
    const effectiveLimit = match.rateLimit !== undefined ? match.rateLimit : match.rateLimitPerMinute;
    const windowName = match.rateLimitWindow || 'minute';
    return {
      ok: false,
      status: 429,
      errorCode: 'RATE_LIMIT_EXCEEDED',
      error: `Rate limit exceeded (${effectiveLimit} req/${windowName}). Retry in ${quota.retryAfterSec}s.`,
      retryAfterSec: quota.retryAfterSec,
      rateLimit: quota.rateLimit,
    };
  }

  return {
    ok: true,
    key: match,
    rateLimit: quota.rateLimit,
  };
}

export async function authenticateGatewayKeyAsync(
  rawKey: string | undefined | null,
  requiredScope: GatewayScope,
  nowMs: number = Date.now()
): Promise<GatewayAuthResult> {
  const clean = typeof rawKey === 'string' ? rawKey.trim() : '';
  if (!clean) {
    return {
      ok: false,
      status: 401,
      errorCode: 'API_KEY_MISSING',
      error: 'Missing API key. Provide X-API-Key header or Authorization: Bearer <key>.',
    };
  }

  // Try centralized PostgreSQL table + atomic FOR UPDATE RPC when Supabase is configured
  if (canUseGatewayPgTables()) {
    const client = getSupabaseAdmin()!;
    const primaryHash = hashGatewayKey(clean);
    const legacyHash = hashGatewayKeyLegacySha256(clean);
    try {
      let { data, error } = await client
        .from('developer_api_keys')
        .select('*')
        .eq('key_hash', primaryHash)
        .maybeSingle();

      if (!error && !data) {
        const legacyRes = await client
          .from('developer_api_keys')
          .select('*')
          .eq('key_hash', legacyHash)
          .maybeSingle();
        data = legacyRes.data;
        error = legacyRes.error;
      }

      if (error) {
        handlePgError(error);
        if (isStrictProductionServerless()) {
          return {
            ok: false,
            status: 503,
            errorCode: 'GATEWAY_DB_UNAVAILABLE',
            error: 'API key verification database is temporarily unavailable.',
          };
        }
      } else if (!data) {
        // Authoritative PG confirmed key does not exist — never resurrect stale local keys
        return {
          ok: false,
          status: 401,
          errorCode: 'API_KEY_INVALID',
          error: 'Invalid API key.',
        };
      } else {
        const match = pgRowToStoredKey(data as PgGatewayKeyRow);
        const validationErr = validateMatchedGatewayKey(match, requiredScope, nowMs);
        if (validationErr) return validationErr;

        const effectiveLimit =
          match.rateLimit !== undefined ? match.rateLimit : match.rateLimitPerMinute;
        const effectiveWindow = match.rateLimitWindow || 'minute';

        // Prefer 4-argument atomic PostgreSQL quota RPC (minute/hour/day + unlimited = 0)
        let rpcRes = await client.rpc('krypton_consume_developer_api_quota', {
          p_key_id: match.id,
          p_user_id: match.ownerUserId && isUuid(match.ownerUserId) ? match.ownerUserId : null,
          p_limit: effectiveLimit,
          p_window: effectiveWindow,
        });

        if (rpcRes.error && isMissingFunctionSignatureError(rpcRes.error)) {
          if (effectiveLimit > 0 && effectiveWindow === 'minute' && effectiveLimit <= 600) {
            rpcRes = await client.rpc('krypton_consume_developer_api_quota', {
              p_key_id: match.id,
              p_user_id: match.ownerUserId && isUuid(match.ownerUserId) ? match.ownerUserId : null,
              p_limit: effectiveLimit,
            });
          } else {
            const quota = consumeLocalQuotaAtomic(match, nowMs);
            if (!quota.ok) {
              return {
                ok: false,
                status: 429,
                errorCode: 'RATE_LIMIT_EXCEEDED',
                error: `Rate limit exceeded (${effectiveLimit} req/${effectiveWindow}). Retry in ${quota.retryAfterSec}s.`,
                retryAfterSec: quota.retryAfterSec,
                rateLimit: quota.rateLimit,
              };
            }
            return { ok: true, key: match, rateLimit: quota.rateLimit };
          }
        }

        if (rpcRes.error) {
          handlePgError(rpcRes.error);
          const quota = consumeLocalQuotaAtomic(match, nowMs);
          if (!quota.ok) {
            return {
              ok: false,
              status: 429,
              errorCode: 'RATE_LIMIT_EXCEEDED',
              error: `Rate limit exceeded (${effectiveLimit} req/${effectiveWindow}). Retry in ${quota.retryAfterSec}s.`,
              retryAfterSec: quota.retryAfterSec,
              rateLimit: quota.rateLimit,
            };
          }
          return { ok: true, key: match, rateLimit: quota.rateLimit };
        }

        if (rpcRes.data && typeof rpcRes.data === 'object') {
          const q = rpcRes.data as {
            allowed?: boolean;
            limit?: number;
            remaining?: number;
            reset_at?: string;
            retry_after_seconds?: number;
          };
          const limit = q.limit !== undefined ? Number(q.limit) : effectiveLimit;
          const remaining = Math.max(0, Number(q.remaining ?? (limit === 0 ? 999999 : 0)));
          const resetAtMs = q.reset_at
            ? Date.parse(q.reset_at)
            : nowMs + getWindowDurationMs(effectiveWindow);
          if (!q.allowed) {
            const retryAfterSec = Math.max(1, Number(q.retry_after_seconds || 1));
            return {
              ok: false,
              status: 429,
              errorCode: 'RATE_LIMIT_EXCEEDED',
              error: `Rate limit exceeded (${limit} req/${effectiveWindow}). Retry in ${retryAfterSec}s.`,
              retryAfterSec,
              rateLimit: { limit, remaining: 0, resetAtMs },
            };
          }
          return {
            ok: true,
            key: match,
            rateLimit: { limit, remaining, resetAtMs },
          };
        }
      }
    } catch {
      if (isStrictProductionServerless()) {
        return {
          ok: false,
          status: 503,
          errorCode: 'GATEWAY_DB_UNAVAILABLE',
          error: 'API key verification database is temporarily unavailable.',
        };
      }
    }
  }

  return authenticateGatewayKey(clean, requiredScope, nowMs);
}

export function recordGatewayRequest(params: {
  keyId: string;
  keyPrefix: string;
  ownerUserId?: string | null;
  endpoint: string;
  method: string;
  status: number;
  success: boolean;
  latencyMs: number;
  errorCode?: string;
}): void {
  const store = loadStore();
  const key = store.keys.find((k) => k.id === params.keyId);
  const nowIso = new Date().toISOString();
  const latency = Math.max(0, Math.round(params.latencyMs));

  if (key) {
    key.lastUsedAt = nowIso;
    key.totalRequests += 1;
    if (params.success) key.successCount += 1;
    else key.failureCount += 1;
    key.totalLatencyMs += latency;
  }

  store.logs.unshift({
    id: crypto.randomUUID(),
    keyId: params.keyId,
    keyPrefix: params.keyPrefix,
    endpoint: params.endpoint,
    method: params.method,
    status: params.status,
    success: params.success,
    latencyMs: latency,
    errorCode: params.errorCode,
    timestamp: nowIso,
  });
  if (store.logs.length > MAX_LOGS) {
    store.logs.length = MAX_LOGS;
  }
  saveStore();
}

export async function recordGatewayRequestAsync(params: {
  keyId: string;
  keyPrefix: string;
  ownerUserId?: string | null;
  endpoint: string;
  method: string;
  status: number;
  success: boolean;
  latencyMs: number;
  errorCode?: string;
}): Promise<void> {
  if (canUseGatewayPgTables() && isUuid(params.keyId)) {
    const client = getSupabaseAdmin();
    if (client) {
      try {
        const { error } = await client.rpc('krypton_record_developer_api_request', {
          p_key_id: params.keyId,
          p_user_id: params.ownerUserId && isUuid(params.ownerUserId) ? params.ownerUserId : null,
          p_key_prefix: params.keyPrefix,
          p_endpoint: params.endpoint,
          p_method: params.method,
          p_status: params.status,
          p_success: params.success,
          p_latency_ms: Math.max(0, Math.round(params.latencyMs)),
          p_error_code: params.errorCode ?? null,
        });
        if (error) handlePgError(error);
      } catch {
        // non-fatal telemetry failure must not break API response
      }
      return;
    }
  }
  recordGatewayRequest(params);
}

export function getGatewayDocumentation() {
  return {
    baseUrl: PRODUCTION_API_BASE_URL,
    authHeader: 'X-API-Key: kff_live_... (or Authorization: Bearer kff_live_...)',
    endpoints: [
      {
        method: 'GET',
        path: '/api/v1/freefire/account',
        scope: 'lookup',
        params:
          'uid (required, 6-12 digits), region (optional, default AUTO: AUTO | IND | BD | ME | EU | BR | SG | ID | TH)',
        example: `curl -H "X-API-Key: YOUR_KEY" "${PRODUCTION_API_BASE_URL}/freefire/account?uid=123456789&region=AUTO"`,
      },
      {
        method: 'GET',
        path: '/api/v1/pubg/account',
        scope: 'pubg',
        params:
          'uid (required, 2-32 chars), region (optional, default GLOBAL: AUTO | GLOBAL | ME | EU | ASIA | NA | KRJP | SA | TW | VN)',
        example: `curl -H "X-API-Key: YOUR_KEY" "${PRODUCTION_API_BASE_URL}/pubg/account?uid=5123456789&region=GLOBAL"`,
      },
      {
        method: 'GET',
        path: '/api/v1/health',
        scope: 'stats',
        params: 'none',
        example: `curl -H "X-API-Key: YOUR_KEY" "${PRODUCTION_API_BASE_URL}/health"`,
      },
    ],
    errorCodes: [
      { code: 'API_KEY_MISSING', status: 401, desc: 'No API key provided.' },
      { code: 'API_KEY_INVALID', status: 401, desc: 'Key not recognized.' },
      { code: 'API_KEY_DISABLED', status: 403, desc: 'Key is disabled.' },
      { code: 'API_KEY_EXPIRED', status: 403, desc: 'Key has passed its expiration timestamp.' },
      { code: 'API_KEY_REVOKED', status: 403, desc: 'Key is permanently revoked.' },
      { code: 'INSUFFICIENT_SCOPE', status: 403, desc: 'Key lacks required scope.' },
      {
        code: 'RATE_LIMIT_EXCEEDED',
        status: 429,
        desc: 'Per-minute quota exceeded (check Retry-After header).',
      },
      { code: 'INVALID_UID', status: 400, desc: 'UID format is invalid.' },
      { code: 'REGION_UNSUPPORTED', status: 400, desc: 'Provided region code is unsupported.' },
      {
        code: 'PROVIDER_UNAVAILABLE',
        status: 503,
        desc: 'Upstream game service is currently unavailable.',
      },
    ],
    responseExamples: [
      {
        path: '/api/v1/health',
        status: 200,
        body: {
          ok: true,
          version: '1.0',
          service: 'KRYPTON API Gateway',
          timestamp: '2026-12-31T10:00:00.000Z',
          latencyMs: 2,
        },
      },
      {
        path: '/api/v1/freefire/account',
        status: 200,
        body: {
          ok: true,
          game: 'freefire',
          data: {
            uid: '123456789',
            region: 'IND',
            nickname: 'KRYPTON_PLAYER',
            level: 68,
            likes: 15420,
            brRank: 'Heroic',
            csRank: 'Master',
            banStatus: 'Clean',
          },
          meta: { latencyMs: 312, timestamp: '2026-12-31T10:00:00.000Z' },
        },
      },
      {
        path: '/api/v1/pubg/account',
        status: 200,
        body: {
          ok: true,
          game: 'pubg',
          data: {
            game: 'pubg',
            uid: '5123456789',
            nickname: 'PRO_SNIPER',
            level: 74,
            rank: 'Ace',
            region: 'GLOBAL',
          },
          meta: { latencyMs: 285, timestamp: '2026-12-31T10:00:00.000Z' },
        },
      },
    ],
  };
}

export function getGatewayAnalytics() {
  const store = loadStore();
  const keys = listGatewayKeys();
  const totalRequests = keys.reduce((acc, k) => acc + k.totalRequests, 0);
  const totalSuccess = keys.reduce((acc, k) => acc + k.successCount, 0);
  const totalFailures = keys.reduce((acc, k) => acc + k.failureCount, 0);
  const weightedLatency = store.keys.reduce((acc, k) => acc + k.totalLatencyMs, 0);
  const avgLatencyMs = totalRequests > 0 ? Math.round(weightedLatency / totalRequests) : 0;

  return {
    summary: {
      totalKeys: keys.length,
      activeKeys: keys.filter((k) => k.status === 'active').length,
      disabledKeys: keys.filter((k) => k.status === 'disabled').length,
      revokedKeys: keys.filter((k) => k.status === 'revoked').length,
      expiredKeys: keys.filter((k) => k.status === 'expired').length,
      totalRequests,
      totalSuccess,
      totalFailures,
      successRate: totalRequests > 0 ? Math.round((totalSuccess / totalRequests) * 1000) / 10 : 100,
      avgLatencyMs,
    },
    keys,
    recentLogs: store.logs.slice(0, 60),
    documentation: getGatewayDocumentation(),
  };
}

export async function getGatewayAnalyticsAsync() {
  if (canUseGatewayPgTables()) {
    const client = getSupabaseAdmin()!;
    try {
      const keys = await listGatewayKeysAsync();
      const { data: logsData, error: logsErr } = await client
        .from('developer_api_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(60);
      if (!logsErr && Array.isArray(logsData)) {
        const recentLogs = (logsData as PgGatewayLogRow[]).map(pgLogToGatewayLog);
        const totalRequests = keys.reduce((acc, k) => acc + k.totalRequests, 0);
        const totalSuccess = keys.reduce((acc, k) => acc + k.successCount, 0);
        const totalFailures = keys.reduce((acc, k) => acc + k.failureCount, 0);
        const avgLatencyMs =
          keys.length > 0 && totalRequests > 0
            ? Math.round(
                keys.reduce((acc, k) => acc + k.avgLatencyMs * k.totalRequests, 0) / totalRequests
              )
            : 0;
        return {
          summary: {
            totalKeys: keys.length,
            activeKeys: keys.filter((k) => k.status === 'active').length,
            disabledKeys: keys.filter((k) => k.status === 'disabled').length,
            revokedKeys: keys.filter((k) => k.status === 'revoked').length,
            expiredKeys: keys.filter((k) => k.status === 'expired').length,
            totalRequests,
            totalSuccess,
            totalFailures,
            successRate:
              totalRequests > 0 ? Math.round((totalSuccess / totalRequests) * 1000) / 10 : 100,
            avgLatencyMs,
          },
          keys,
          recentLogs,
          documentation: getGatewayDocumentation(),
        };
      }
      if (logsErr) handlePgError(logsErr);
    } catch (err) {
      if (err instanceof GatewayPersistenceError) throw err;
    }
  }
  return getGatewayAnalytics();
}

export function createUserGatewayKey(
  ownerUserId: string,
  input: {
    name: string;
    description?: string;
    scopes: GatewayScope[];
    rateLimit?: number;
    rateLimitPerMinute?: number;
    rateLimitWindow?: GatewayRateLimitWindow;
    expiresAt?: string | null;
    createdBy?: string | null;
  }
): { key: PublicGatewayKey; plaintextKey: string } {
  if (!ownerUserId) throw new Error('Authentication required.');
  const store = loadStore();
  const nonRevokedCount = store.keys.filter(
    (k) => k.ownerUserId === ownerUserId && !k.revokedAt
  ).length;
  if (nonRevokedCount >= USER_MAX_GATEWAY_KEYS) {
    throw new Error(
      `Maximum limit of ${USER_MAX_GATEWAY_KEYS} active API keys reached. Revoke or delete an existing key first.`
    );
  }
  const rawLimit = input.rateLimit !== undefined ? input.rateLimit : input.rateLimitPerMinute;
  const parsedLimit = Number(rawLimit);
  const effectiveLimit = Number.isFinite(parsedLimit) && parsedLimit >= 0
    ? Math.min(100000, Math.round(parsedLimit))
    : 0;
  return createGatewayKey({
    ...input,
    rateLimit: effectiveLimit,
    rateLimitPerMinute: effectiveLimit,
    rateLimitWindow: input.rateLimitWindow || 'minute',
    ownerUserId,
  });
}

export async function createUserGatewayKeyAsync(
  ownerUserId: string,
  input: {
    name: string;
    description?: string;
    scopes: GatewayScope[];
    rateLimit?: number;
    rateLimitPerMinute?: number;
    rateLimitWindow?: GatewayRateLimitWindow;
    expiresAt?: string | null;
    createdBy?: string | null;
  }
): Promise<{ key: PublicGatewayKey; plaintextKey: string }> {
  if (!ownerUserId) throw new Error('Authentication required.');
  const existingKeys = await listGatewayKeysByOwnerAsync(ownerUserId);
  const nonRevokedCount = existingKeys.filter((k) => k.status !== 'revoked').length;
  if (nonRevokedCount >= USER_MAX_GATEWAY_KEYS) {
    throw new Error(
      `Maximum limit of ${USER_MAX_GATEWAY_KEYS} active API keys reached. Revoke or delete an existing key first.`
    );
  }
  const rawLimit = input.rateLimit !== undefined ? input.rateLimit : input.rateLimitPerMinute;
  const parsedLimit = Number(rawLimit);
  const effectiveLimit = Number.isFinite(parsedLimit) && parsedLimit >= 0
    ? Math.min(100000, Math.round(parsedLimit))
    : 0;
  return createGatewayKeyAsync({
    ...input,
    rateLimit: effectiveLimit,
    rateLimitPerMinute: effectiveLimit,
    rateLimitWindow: input.rateLimitWindow || 'minute',
    ownerUserId,
  });
}

export function updateUserGatewayKey(
  id: string,
  ownerUserId: string,
  patch: {
    name?: string;
    description?: string;
    enabled?: boolean;
    scopes?: GatewayScope[];
    rateLimit?: number;
    rateLimitPerMinute?: number;
    rateLimitWindow?: GatewayRateLimitWindow;
    expiresAt?: string | null;
  }
): PublicGatewayKey | null {
  if (!ownerUserId) return null;
  const store = loadStore();
  const owned = store.keys.find((k) => k.id === id && k.ownerUserId === ownerUserId);
  if (!owned || owned.revokedAt) return null;

  const rawLimit = patch.rateLimit !== undefined ? patch.rateLimit : patch.rateLimitPerMinute;
  const parsedLimit = typeof rawLimit === 'number' && Number.isFinite(rawLimit) ? rawLimit : undefined;

  const safePatch = {
    ...patch,
    rateLimit: parsedLimit !== undefined ? Math.max(0, Math.min(100000, Math.round(parsedLimit))) : undefined,
    rateLimitPerMinute: parsedLimit !== undefined ? Math.max(0, Math.min(100000, Math.round(parsedLimit))) : undefined,
    rateLimitWindow: patch.rateLimitWindow,
  };
  return updateGatewayKey(id, safePatch);
}

export async function updateUserGatewayKeyAsync(
  id: string,
  ownerUserId: string,
  patch: {
    name?: string;
    description?: string;
    enabled?: boolean;
    scopes?: GatewayScope[];
    rateLimit?: number;
    rateLimitPerMinute?: number;
    rateLimitWindow?: GatewayRateLimitWindow;
    expiresAt?: string | null;
  }
): Promise<PublicGatewayKey | null> {
  if (!ownerUserId) return null;
  const ownedKeys = await listGatewayKeysByOwnerAsync(ownerUserId);
  const owned = ownedKeys.find((k) => k.id === id);
  if (!owned || owned.status === 'revoked') return null;

  const rawLimit = patch.rateLimit !== undefined ? patch.rateLimit : patch.rateLimitPerMinute;
  const parsedLimit = typeof rawLimit === 'number' && Number.isFinite(rawLimit) ? rawLimit : undefined;

  const safePatch = {
    ...patch,
    rateLimit: parsedLimit !== undefined ? Math.max(0, Math.min(100000, Math.round(parsedLimit))) : undefined,
    rateLimitPerMinute: parsedLimit !== undefined ? Math.max(0, Math.min(100000, Math.round(parsedLimit))) : undefined,
    rateLimitWindow: patch.rateLimitWindow,
  };
  return updateGatewayKeyAsync(id, safePatch);
}

export function revokeUserGatewayKey(id: string, ownerUserId: string): PublicGatewayKey | null {
  if (!ownerUserId) return null;
  const store = loadStore();
  const owned = store.keys.find((k) => k.id === id && k.ownerUserId === ownerUserId);
  if (!owned) return null;
  return revokeGatewayKey(id);
}

export async function revokeUserGatewayKeyAsync(
  id: string,
  ownerUserId: string
): Promise<PublicGatewayKey | null> {
  if (!ownerUserId) return null;
  const ownedKeys = await listGatewayKeysByOwnerAsync(ownerUserId);
  const owned = ownedKeys.find((k) => k.id === id);
  if (!owned) return null;
  return revokeGatewayKeyAsync(id);
}

export function regenerateUserGatewayKey(
  id: string,
  ownerUserId: string,
  opts?: { expiresAt?: string | null }
): { previousKey: PublicGatewayKey; key: PublicGatewayKey; plaintextKey: string } | null {
  if (!ownerUserId) return null;
  const store = loadStore();
  const owned = store.keys.find((k) => k.id === id && k.ownerUserId === ownerUserId);
  if (!owned) return null;

  const nextExpiresAt =
    opts?.expiresAt !== undefined
      ? opts.expiresAt
      : owned.expiresAt && !isGatewayKeyExpired(owned.expiresAt)
      ? owned.expiresAt
      : null;

  const previousKey = revokeGatewayKey(owned.id)!;
  const effectiveLimit = owned.rateLimit !== undefined ? owned.rateLimit : owned.rateLimitPerMinute;
  const created = createGatewayKey({
    name: owned.name,
    description: owned.description,
    scopes: [...owned.scopes],
    rateLimit: effectiveLimit,
    rateLimitPerMinute: effectiveLimit,
    rateLimitWindow: owned.rateLimitWindow || 'minute',
    expiresAt: nextExpiresAt,
    createdBy: owned.createdBy,
    ownerUserId,
  });

  return {
    previousKey,
    key: created.key,
    plaintextKey: created.plaintextKey,
  };
}

export async function regenerateUserGatewayKeyAsync(
  id: string,
  ownerUserId: string,
  opts?: { expiresAt?: string | null }
): Promise<{ previousKey: PublicGatewayKey; key: PublicGatewayKey; plaintextKey: string } | null> {
  if (!ownerUserId) return null;
  const ownedKeys = await listGatewayKeysByOwnerAsync(ownerUserId);
  const owned = ownedKeys.find((k) => k.id === id);
  if (!owned) return null;

  const nextExpiresAt =
    opts?.expiresAt !== undefined
      ? opts.expiresAt
      : owned.expiresAt && !isGatewayKeyExpired(owned.expiresAt)
      ? owned.expiresAt
      : null;

  const previousKey = await revokeGatewayKeyAsync(owned.id);
  if (!previousKey) return null;
  const effectiveLimit = owned.rateLimit !== undefined ? owned.rateLimit : owned.rateLimitPerMinute;
  const created = await createGatewayKeyAsync({
    name: owned.name,
    description: owned.description,
    scopes: [...owned.scopes],
    rateLimit: effectiveLimit,
    rateLimitPerMinute: effectiveLimit,
    rateLimitWindow: owned.rateLimitWindow || 'minute',
    expiresAt: nextExpiresAt,
    createdBy: owned.createdBy,
    ownerUserId,
  });

  return {
    previousKey,
    key: created.key,
    plaintextKey: created.plaintextKey,
  };
}

export function deleteUserGatewayKey(id: string, ownerUserId: string): boolean {
  if (!ownerUserId) return false;
  const store = loadStore();
  const owned = store.keys.find((k) => k.id === id && k.ownerUserId === ownerUserId);
  if (!owned) return false;
  return deleteGatewayKey(id);
}

export async function deleteUserGatewayKeyAsync(id: string, ownerUserId: string): Promise<boolean> {
  if (!ownerUserId) return false;
  const ownedKeys = await listGatewayKeysByOwnerAsync(ownerUserId);
  const owned = ownedKeys.find((k) => k.id === id);
  if (!owned) return false;
  return deleteGatewayKeyAsync(id);
}

export function getGatewayStorageInfo() {
  const pgActive = canUseGatewayPgTables();
  const supabaseActive = isSupabaseConfigured();
  const localWritable = isWritableLocalFs();
  const mode: 'supabase_pg' | 'supabase_settings' | 'local_json' | 'memory_only' = pgActive
    ? 'supabase_pg'
    : supabaseActive
    ? 'supabase_settings'
    : localWritable
    ? 'local_json'
    : 'memory_only';
  return {
    mode,
    persistent: mode === 'supabase_pg' || mode === 'supabase_settings' || mode === 'local_json',
    supabaseConfigured: supabaseActive,
    pgTablesActive: pgActive,
    localFileFallback: localWritable,
    pepperConfigured: Boolean(
      (process.env.API_KEY_PEPPER && process.env.API_KEY_PEPPER.trim().length >= 12) ||
        (process.env.PROVIDER_ENCRYPTION_SECRET &&
          process.env.PROVIDER_ENCRYPTION_SECRET.trim().length >= 12)
    ),
    hashingScheme: 'HMAC-SHA256 (hmac_v1) + legacy SHA-256 verification',
  };
}

export function getGatewayOpenApiSpec(
  baseUrl: string = PRODUCTION_API_BASE_URL,
  options?: { pubgAvailable?: boolean }
) {
  const cleanBase = baseUrl.replace(/\/+$/, '').replace(/\/api\/v1$/, '');
  const pubgAvailable = Boolean(options?.pubgAvailable);
  return {
    openapi: '3.0.3',
    info: {
      title: 'KRYPTON FF Developer API',
      version: '1.0.0',
      description:
        'Production REST API Gateway for KRYPTON FF. Authenticate every request with X-API-Key or Authorization: Bearer <key>. Developer Portal access codes are NEVER accepted as API keys.',
    },
    servers: [
      {
        url: cleanBase,
        description: 'KRYPTON API Gateway',
      },
    ],
    components: {
      securitySchemes: {
        ApiKeyAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'X-API-Key',
          description: 'KRYPTON API key (prefix kff_live_...).',
        },
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'Pass the same kff_live_... API key as a Bearer token.',
        },
      },
      headers: {
        RateLimitLimit: {
          description: 'Maximum requests allowed per minute for this key.',
          schema: { type: 'integer' },
        },
        RateLimitRemaining: {
          description: 'Remaining requests allowed in the current minute window.',
          schema: { type: 'integer' },
        },
        RateLimitReset: {
          description: 'Unix timestamp (seconds) when the rate-limit window resets.',
          schema: { type: 'integer' },
        },
        RetryAfter: {
          description: 'Seconds to wait before retrying on HTTP 429.',
          schema: { type: 'integer' },
        },
      },
      schemas: {
        ErrorResponse: {
          type: 'object',
          properties: {
            ok: { type: 'boolean', example: false },
            errorCode: { type: 'string', example: 'API_KEY_MISSING' },
            error: { type: 'string', example: 'API key is required.' },
          },
          required: ['ok', 'errorCode', 'error'],
        },
      },
    },
    security: [{ ApiKeyAuth: [] }, { BearerAuth: [] }],
    paths: {
      '/api/v1/health': {
        get: {
          tags: ['System'],
          summary: 'API Gateway Health Check',
          description: 'Requires scope: stats (alias: stats:read). Validates your API key and returns live gateway latency.',
          responses: {
            '200': {
              description: 'Gateway healthy',
              headers: {
                'X-RateLimit-Limit': { $ref: '#/components/headers/RateLimitLimit' },
                'X-RateLimit-Remaining': { $ref: '#/components/headers/RateLimitRemaining' },
                'X-RateLimit-Reset': { $ref: '#/components/headers/RateLimitReset' },
              },
              content: {
                'application/json': {
                  example: {
                    ok: true,
                    version: '1.0',
                    service: 'KRYPTON API Gateway',
                    timestamp: '2026-12-31T10:00:00.000Z',
                    latencyMs: 2,
                  },
                },
              },
            },
            '401': {
              description: 'Missing or invalid API key',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
            },
            '403': {
              description: 'Key disabled, expired, revoked, or missing stats scope',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
            },
            '429': {
              description: 'Rate limit exceeded',
              headers: { 'Retry-After': { $ref: '#/components/headers/RetryAfter' } },
              content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
            },
          },
        },
      },
      '/api/v1/freefire/account': {
        get: {
          tags: ['Free Fire'],
          summary: 'Lookup Free Fire Account',
          description: 'Requires scope: lookup (alias: freefire:read). Returns sanitized public Free Fire player profile data.',
          parameters: [
            {
              name: 'uid',
              in: 'query',
              required: true,
              description: 'Free Fire player UID (6-12 digits).',
              schema: { type: 'string', pattern: '^\\d{6,12}$', example: '123456789' },
            },
            {
              name: 'region',
              in: 'query',
              required: false,
              description: 'Optional region code (defaults to AUTO).',
              schema: {
                type: 'string',
                enum: ['AUTO', 'IND', 'BD', 'ME', 'EU', 'BR', 'SG', 'ID', 'TH'],
                default: 'AUTO',
              },
            },
          ],
          responses: {
            '200': {
              description: 'Free Fire profile found',
              headers: {
                'X-RateLimit-Limit': { $ref: '#/components/headers/RateLimitLimit' },
                'X-RateLimit-Remaining': { $ref: '#/components/headers/RateLimitRemaining' },
                'X-RateLimit-Reset': { $ref: '#/components/headers/RateLimitReset' },
              },
              content: {
                'application/json': {
                  example: {
                    ok: true,
                    game: 'freefire',
                    data: { uid: 'YOUR_UID', region: 'AUTO', nickname: 'PLAYER_NAME', level: 68 },
                    meta: { latencyMs: 312, timestamp: '2026-12-31T10:00:00.000Z' },
                  },
                },
              },
            },
            '400': {
              description: 'Invalid UID or unsupported region',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
            },
            '401': {
              description: 'Missing or invalid API key',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
            },
            '403': {
              description: 'Insufficient scope or inactive key',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
            },
            '429': {
              description: 'Rate limit exceeded',
              headers: { 'Retry-After': { $ref: '#/components/headers/RetryAfter' } },
              content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
            },
            '503': {
              description: 'Upstream service unavailable',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
            },
          },
        },
      },
      '/api/v1/pubg/account': {
        get: {
          tags: ['PUBG Mobile'],
          summary: pubgAvailable
            ? 'Lookup PUBG Mobile Account'
            : 'Lookup PUBG Mobile Account (Provider Currently Unavailable)',
          description: pubgAvailable
            ? 'Requires scope: pubg (alias: pubg:read). Returns PUBG Mobile player stats.'
            : 'Requires scope: pubg (alias: pubg:read). No active PUBG provider is currently configured on this server; requests return HTTP 503 PROVIDER_UNAVAILABLE.',
          parameters: [
            {
              name: 'uid',
              in: 'query',
              required: true,
              description: 'PUBG player UID or ID (2-32 characters).',
              schema: { type: 'string', minLength: 2, maxLength: 32, example: '5123456789' },
            },
            {
              name: 'region',
              in: 'query',
              required: false,
              description: 'Optional region code (defaults to GLOBAL).',
              schema: {
                type: 'string',
                enum: ['AUTO', 'GLOBAL', 'ME', 'EU', 'ASIA', 'NA', 'KRJP', 'SA', 'TW', 'VN'],
                default: 'GLOBAL',
              },
            },
          ],
          responses: {
            '200': { description: 'PUBG profile found (when a live provider is active)' },
            '400': {
              description: 'Invalid UID',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
            },
            '401': {
              description: 'Missing or invalid API key',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
            },
            '403': {
              description: 'Insufficient scope or inactive key',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
            },
            '429': {
              description: 'Rate limit exceeded',
              headers: { 'Retry-After': { $ref: '#/components/headers/RetryAfter' } },
              content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
            },
            '503': {
              description: 'PUBG Mobile provider unavailable',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
            },
          },
        },
      },
    },
  };
}

export function getGatewayPostmanCollection(baseUrl: string = PRODUCTION_API_BASE_URL) {
  const cleanHost = baseUrl.replace(/\/+$/, '').replace(/\/api\/v1$/, '');
  return {
    info: {
      name: 'KRYPTON FF Developer API v1',
      description:
        'Official Postman Collection for the real endpoints exposed by KRYPTON API Gateway. Set the apiKey collection variable to your kff_live_... key.',
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    variable: [
      { key: 'baseUrl', value: cleanHost, type: 'string' },
      { key: 'apiKey', value: 'YOUR_API_KEY', type: 'string' },
      { key: 'ffUid', value: 'YOUR_UID', type: 'string' },
      { key: 'ffRegion', value: 'AUTO', type: 'string' },
      { key: 'pubgUid', value: 'YOUR_UID', type: 'string' },
      { key: 'pubgRegion', value: 'GLOBAL', type: 'string' },
    ],
    auth: {
      type: 'apikey',
      apikey: [
        { key: 'key', value: 'X-API-Key', type: 'string' },
        { key: 'value', value: '{{apiKey}}', type: 'string' },
        { key: 'in', value: 'header', type: 'string' },
      ],
    },
    item: [
      {
        name: 'System Health',
        request: {
          method: 'GET',
          header: [{ key: 'X-API-Key', value: '{{apiKey}}' }],
          url: {
            raw: '{{baseUrl}}/api/v1/health',
            host: ['{{baseUrl}}'],
            path: ['api', 'v1', 'health'],
          },
        },
      },
      {
        name: 'Free Fire Account Lookup',
        request: {
          method: 'GET',
          header: [{ key: 'X-API-Key', value: '{{apiKey}}' }],
          url: {
            raw: '{{baseUrl}}/api/v1/freefire/account?uid={{ffUid}}&region={{ffRegion}}',
            host: ['{{baseUrl}}'],
            path: ['api', 'v1', 'freefire', 'account'],
            query: [
              { key: 'uid', value: '{{ffUid}}' },
              { key: 'region', value: '{{ffRegion}}' },
            ],
          },
        },
      },
      {
        name: 'PUBG Mobile Account Lookup',
        request: {
          method: 'GET',
          header: [{ key: 'Authorization', value: 'Bearer {{apiKey}}' }],
          url: {
            raw: '{{baseUrl}}/api/v1/pubg/account?uid={{pubgUid}}&region={{pubgRegion}}',
            host: ['{{baseUrl}}'],
            path: ['api', 'v1', 'pubg', 'account'],
            query: [
              { key: 'uid', value: '{{pubgUid}}' },
              { key: 'region', value: '{{pubgRegion}}' },
            ],
          },
        },
      },
    ],
  };
}

function buildPortalSummaryPayload(
  keys: PublicGatewayKey[],
  logs: GatewayRequestLog[],
  weightedLatencyMs: number
) {
  const totalRequests = keys.reduce((acc, k) => acc + k.totalRequests, 0);
  const totalSuccess = keys.reduce((acc, k) => acc + k.successCount, 0);
  const totalFailures = keys.reduce((acc, k) => acc + k.failureCount, 0);
  const requestsToday = keys.reduce((acc, k) => acc + (k.todayRequests || 0), 0);
  const activeKeys = keys.filter((k) => k.status === 'active');
  const currentMinuteUsed = activeKeys.reduce((acc, k) => acc + (k.rateLimitUsed || 0), 0);
  const currentMinuteLimit = activeKeys.reduce((acc, k) => acc + k.rateLimitPerMinute, 0);
  const currentMinuteRemaining = activeKeys.reduce((acc, k) => acc + k.rateLimitRemaining, 0);
  const avgLatencyMs = totalRequests > 0 ? Math.round(weightedLatencyMs / totalRequests) : 0;

  return {
    summary: {
      totalKeys: keys.length,
      activeKeys: activeKeys.length,
      disabledKeys: keys.filter((k) => k.status === 'disabled').length,
      revokedKeys: keys.filter((k) => k.status === 'revoked').length,
      expiredKeys: keys.filter((k) => k.status === 'expired').length,
      totalRequests,
      requestsToday,
      currentMinuteUsed,
      currentMinuteLimit,
      currentMinuteRemaining,
      totalSuccess,
      totalFailures,
      successRate: totalRequests > 0 ? Math.round((totalSuccess / totalRequests) * 1000) / 10 : 100,
      avgLatencyMs,
    },
    limits: {
      maxKeysPerUser: USER_MAX_GATEWAY_KEYS,
      maxRateLimitPerMinute: USER_MAX_RATE_LIMIT_PER_MIN,
      allowedScopes: ALL_GATEWAY_SCOPES,
    },
    storage: getGatewayStorageInfo(),
    keys,
    recentLogs: logs.slice(0, 150),
    recentErrors: logs.filter((l) => !l.success).slice(0, 60),
    documentation: getGatewayDocumentation(),
  };
}

export function getDeveloperPortalData(ownerUserId: string) {
  const store = loadStore();
  const keys = listGatewayKeysByOwner(ownerUserId);
  const ownedIds = new Set(keys.map((k) => k.id));
  const userStoredKeys = store.keys.filter((k) => k.ownerUserId === ownerUserId);
  const weightedLatency = userStoredKeys.reduce((acc, k) => acc + k.totalLatencyMs, 0);
  const userLogs = store.logs.filter((l) => ownedIds.has(l.keyId));

  return buildPortalSummaryPayload(keys, userLogs, weightedLatency);
}

export async function getDeveloperPortalDataAsync(ownerUserId: string) {
  if (canUseGatewayPgTables() && isUuid(ownerUserId)) {
    const client = getSupabaseAdmin()!;
    try {
      const keys = await listGatewayKeysByOwnerAsync(ownerUserId);
      const { data: logsData, error: logsErr } = await client
        .from('developer_api_logs')
        .select('*')
        .eq('user_id', ownerUserId)
        .order('created_at', { ascending: false })
        .limit(150);
      if (!logsErr && Array.isArray(logsData)) {
        const logs = (logsData as PgGatewayLogRow[]).map(pgLogToGatewayLog);
        const weightedLatency = keys.reduce((acc, k) => acc + k.avgLatencyMs * k.totalRequests, 0);
        return buildPortalSummaryPayload(keys, logs, weightedLatency);
      }
      if (logsErr) handlePgError(logsErr);
    } catch (err) {
      if (err instanceof GatewayPersistenceError) throw err;
    }
  }
  return getDeveloperPortalData(ownerUserId);
}

export function resetGatewayStoreForTests(): void {
  memoryStore = { version: 1, keys: [], logs: [] };
  rateWindows.clear();
  pgTablesUnavailableUntil = 0;
}
