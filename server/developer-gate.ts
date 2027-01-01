import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getSessionSecret, hashPassword, verifyPassword } from './auth.ts';
import { decryptSecret, encryptSecret, isEncryptedSecret } from './crypto.ts';
import { ensureDataDirs, isWritableLocalFs } from './store.ts';
import {
  getAppSettingFromSupabase,
  isSupabaseConfigured,
  persistAppSettingToSupabase,
} from './supabase.ts';

export const DEV_GATE_COOKIE = 'krypton_dev_gate';
const DEV_GATE_SETTING_KEY = 'developer_portal_security';
const DEV_GATE_FILE = path.join(process.cwd(), 'data', 'developer-gate.json');
const MAX_ATTEMPT_LOGS = 150;
const MAX_LOCKOUT_ENTRIES = 500;
const REMOTE_REFRESH_TTL_MS = 5_000;

export class DeveloperGatePersistenceError extends Error {
  readonly status = 503;
  readonly code = 'DEV_GATE_DB_UNAVAILABLE';
  constructor(message: string) {
    super(message);
    this.name = 'DeveloperGatePersistenceError';
  }
}

export function isRemotePersistSuccessful(result: unknown): { ok: boolean; error?: string } {
  if (typeof result === 'boolean') {
    return { ok: result };
  }
  if (result && typeof result === 'object' && 'ok' in result) {
    const obj = result as { ok?: unknown; error?: unknown };
    return {
      ok: obj.ok === true,
      error: typeof obj.error === 'string' && obj.error.trim() ? obj.error.trim() : undefined,
    };
  }
  return { ok: false, error: 'Unexpected persistence response.' };
}

let lastRemoteSyncAt = 0;
let remoteRefreshInFlight: Promise<void> | null = null;

export type DeveloperGateUsageMode = 'multi' | 'single';
export type DeveloperGateDisabledBehavior = 'locked' | 'open';
export type PublicApiAccessMode = 'api_key_required' | 'open';

export interface DeveloperGateAttemptLog {
  id: string;
  timestamp: string;
  ipMasked: string;
  userId: string | null;
  email: string | null;
  ok: boolean;
  reason: string;
}

interface DeveloperGateLockoutEntry {
  failures: number;
  lockedUntil: string | null;
  lastFailedAt: string;
}

export interface ApiAccessPolicy {
  mode: PublicApiAccessMode;
  globalIpRateLimitEnabled: boolean;
  globalIpRateLimitMax: number;
  globalIpRateLimitWindowSec: number;
}

interface StoredDeveloperGateConfig {
  enabled: boolean;
  disabledBehavior: DeveloperGateDisabledBehavior;
  codeHash: string | null;
  codeEncrypted: string | null;
  codeSetAt: string | null;
  codeUpdatedBy: string | null;
  usageMode: DeveloperGateUsageMode;
  singleUseConsumedAt: string | null;
  usedCount: number;
  expiresAt: string | null;
  revokedAt: string | null;
  maxAttempts: number;
  lockoutMinutes: number;
  sessionTtlMinutes: number;
  sessionVersion: number;
  apiAccessPolicy: ApiAccessPolicy;
  attempts: DeveloperGateAttemptLog[];
  lockouts: Record<string, DeveloperGateLockoutEntry>;
  updatedAt: string;
}

export interface DeveloperGatePublicStatus {
  enabled: boolean;
  disabledBehavior: DeveloperGateDisabledBehavior;
  lockedClosed: boolean;
  configured: boolean;
  expired: boolean;
  revoked: boolean;
  consumed: boolean;
  usageMode: DeveloperGateUsageMode;
  expiresAt: string | null;
  sessionTtlMinutes: number;
  maxAttempts: number;
  lockoutMinutes: number;
}

export interface DeveloperGateAdminOverview {
  enabled: boolean;
  disabledBehavior: DeveloperGateDisabledBehavior;
  configured: boolean;
  canRevealCode: boolean;
  expired: boolean;
  revoked: boolean;
  consumed: boolean;
  usageMode: DeveloperGateUsageMode;
  codeSetAt: string | null;
  codeUpdatedBy: string | null;
  singleUseConsumedAt: string | null;
  usedCount: number;
  expiresAt: string | null;
  revokedAt: string | null;
  maxAttempts: number;
  lockoutMinutes: number;
  sessionTtlMinutes: number;
  sessionVersion: number;
  apiAccessPolicy: ApiAccessPolicy;
  successfulAttempts: number;
  failedAttempts: number;
  activeLockouts: number;
  attempts: DeveloperGateAttemptLog[];
  updatedAt: string;
}

export interface DeveloperGateVerifyResult {
  ok: boolean;
  status: number;
  errorCode?:
    | 'DEV_GATE_DISABLED'
    | 'DEV_GATE_DISABLED_LOCKED'
    | 'DEV_GATE_NOT_CONFIGURED'
    | 'DEV_GATE_CODE_REVOKED'
    | 'DEV_GATE_CODE_EXPIRED'
    | 'DEV_GATE_CODE_CONSUMED'
    | 'DEV_GATE_LOCKED_OUT'
    | 'DEV_GATE_INVALID_CODE';
  error?: string;
  retryAfterSec?: number;
  remainingAttempts?: number;
  sessionVersion?: number;
  ttlSeconds?: number;
}

function createDefaultApiAccessPolicy(): ApiAccessPolicy {
  return {
    mode: 'api_key_required',
    globalIpRateLimitEnabled: true,
    globalIpRateLimitMax: 120,
    globalIpRateLimitWindowSec: 60,
  };
}

function createDefaultConfig(): StoredDeveloperGateConfig {
  return {
    enabled: true,
    disabledBehavior: 'locked',
    codeHash: null,
    codeEncrypted: null,
    codeSetAt: null,
    codeUpdatedBy: null,
    usageMode: 'multi',
    singleUseConsumedAt: null,
    usedCount: 0,
    expiresAt: null,
    revokedAt: null,
    maxAttempts: 5,
    lockoutMinutes: 15,
    sessionTtlMinutes: 120,
    sessionVersion: 1,
    apiAccessPolicy: createDefaultApiAccessPolicy(),
    attempts: [],
    lockouts: {},
    updatedAt: new Date().toISOString(),
  };
}

let cachedConfig: StoredDeveloperGateConfig | null = null;
let testMemoryOnlyMode = false;
let persistChain: Promise<void> = Promise.resolve();
const globalIpHits = new Map<string, number[]>();

function normalizePositiveInt(value: unknown, fallback: number, min: number, max: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(num)));
}

function sanitizeApiAccessPolicy(raw: unknown): ApiAccessPolicy {
  const base = createDefaultApiAccessPolicy();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  return {
    mode: obj.mode === 'open' ? 'open' : 'api_key_required',
    globalIpRateLimitEnabled:
      typeof obj.globalIpRateLimitEnabled === 'boolean'
        ? obj.globalIpRateLimitEnabled
        : base.globalIpRateLimitEnabled,
    globalIpRateLimitMax: normalizePositiveInt(obj.globalIpRateLimitMax, base.globalIpRateLimitMax, 1, 10_000),
    globalIpRateLimitWindowSec: normalizePositiveInt(
      obj.globalIpRateLimitWindowSec,
      base.globalIpRateLimitWindowSec,
      5,
      86_400
    ),
  };
}

function sanitizeStoredConfig(raw: unknown): StoredDeveloperGateConfig {
  const base = createDefaultConfig();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  const attempts = Array.isArray(obj.attempts)
    ? obj.attempts
        .filter((item): item is DeveloperGateAttemptLog => Boolean(item && typeof item === 'object'))
        .slice(0, MAX_ATTEMPT_LOGS)
        .map((item) => ({
          id: String(item.id || crypto.randomUUID()),
          timestamp: String(item.timestamp || new Date().toISOString()),
          ipMasked: String(item.ipMasked || 'unknown'),
          userId: typeof item.userId === 'string' ? item.userId : null,
          email: typeof item.email === 'string' ? item.email : null,
          ok: Boolean(item.ok),
          reason: String(item.reason || ''),
        }))
    : [];
  const lockouts: Record<string, DeveloperGateLockoutEntry> = {};
  if (obj.lockouts && typeof obj.lockouts === 'object') {
    for (const [key, value] of Object.entries(obj.lockouts as Record<string, unknown>).slice(
      0,
      MAX_LOCKOUT_ENTRIES
    )) {
      if (value && typeof value === 'object') {
        const entry = value as Record<string, unknown>;
        lockouts[key] = {
          failures: normalizePositiveInt(entry.failures, 0, 0, 1000),
          lockedUntil: typeof entry.lockedUntil === 'string' ? entry.lockedUntil : null,
          lastFailedAt:
            typeof entry.lastFailedAt === 'string'
              ? entry.lastFailedAt
              : new Date().toISOString(),
        };
      }
    }
  }
  return {
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : base.enabled,
    disabledBehavior: obj.disabledBehavior === 'open' ? 'open' : 'locked',
    codeHash: typeof obj.codeHash === 'string' && obj.codeHash.includes(':') ? obj.codeHash : null,
    codeEncrypted:
      typeof obj.codeEncrypted === 'string' && isEncryptedSecret(obj.codeEncrypted)
        ? obj.codeEncrypted
        : null,
    codeSetAt: typeof obj.codeSetAt === 'string' ? obj.codeSetAt : null,
    codeUpdatedBy: typeof obj.codeUpdatedBy === 'string' ? obj.codeUpdatedBy : null,
    usageMode: obj.usageMode === 'single' ? 'single' : 'multi',
    singleUseConsumedAt:
      typeof obj.singleUseConsumedAt === 'string' ? obj.singleUseConsumedAt : null,
    usedCount: normalizePositiveInt(obj.usedCount, 0, 0, 10_000_000),
    expiresAt: typeof obj.expiresAt === 'string' && obj.expiresAt ? obj.expiresAt : null,
    revokedAt: typeof obj.revokedAt === 'string' && obj.revokedAt ? obj.revokedAt : null,
    maxAttempts: normalizePositiveInt(obj.maxAttempts, 5, 1, 50),
    lockoutMinutes: normalizePositiveInt(obj.lockoutMinutes, 15, 1, 180),
    sessionTtlMinutes: normalizePositiveInt(obj.sessionTtlMinutes, 120, 5, 1440),
    sessionVersion: normalizePositiveInt(obj.sessionVersion, 1, 1, 1_000_000),
    apiAccessPolicy: sanitizeApiAccessPolicy(obj.apiAccessPolicy),
    attempts,
    lockouts,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : base.updatedAt,
  };
}

function readLocalFile(): StoredDeveloperGateConfig | null {
  try {
    if (!fs.existsSync(DEV_GATE_FILE)) return null;
    const raw = fs.readFileSync(DEV_GATE_FILE, 'utf8');
    return sanitizeStoredConfig(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeLocalFile(cfg: StoredDeveloperGateConfig): void {
  if (testMemoryOnlyMode || !isWritableLocalFs()) return;
  try {
    ensureDataDirs();
    const tmpPath = `${DEV_GATE_FILE}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(cfg, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, DEV_GATE_FILE);
  } catch {
    // Non-fatal in read-only runtimes
  }
}

function getConfig(): StoredDeveloperGateConfig {
  if (!cachedConfig) {
    cachedConfig = readLocalFile() || createDefaultConfig();
  }
  return cachedConfig;
}

async function persistConfig(
  cfg: StoredDeveloperGateConfig,
  opts?: { requireRemote?: boolean; previousSnapshot?: StoredDeveloperGateConfig | null }
): Promise<void> {
  cfg.updatedAt = new Date().toISOString();
  if (testMemoryOnlyMode) {
    cachedConfig = cfg;
    return Promise.resolve();
  }
  if (opts?.requireRemote && isSupabaseConfigured()) {
    const savedRaw = await persistAppSettingToSupabase(DEV_GATE_SETTING_KEY, cfg);
    const saved = isRemotePersistSuccessful(savedRaw);
    if (!saved.ok) {
      if (opts.previousSnapshot) {
        cachedConfig = opts.previousSnapshot;
      }
      throw new DeveloperGatePersistenceError(
        saved.error
          ? `Failed to persist developer gate configuration to authoritative database: ${saved.error}`
          : 'Failed to persist developer gate configuration to authoritative database.'
      );
    }
    cachedConfig = cfg;
    lastRemoteSyncAt = Date.now();
    writeLocalFile(cfg);
    return;
  }
  cachedConfig = cfg;
  writeLocalFile(cfg);
  if (!isSupabaseConfigured()) {
    return Promise.resolve();
  }
  persistChain = persistChain
    .then(async () => {
      const savedRaw = await persistAppSettingToSupabase(DEV_GATE_SETTING_KEY, cfg);
      const saved = isRemotePersistSuccessful(savedRaw);
      if (saved.ok) {
        lastRemoteSyncAt = Date.now();
      }
    })
    .catch(() => {
      // Keep local/memory authoritative if background write temporarily fails
    });
  return persistChain;
}

export async function hydrateDeveloperGateFromSupabase(): Promise<void> {
  if (testMemoryOnlyMode) return;
  if (!isSupabaseConfigured()) {
    getConfig();
    return;
  }
  try {
    const remote = await getAppSettingFromSupabase<unknown>(DEV_GATE_SETTING_KEY, null);
    if (remote && typeof remote === 'object') {
      const sanitized = sanitizeStoredConfig(remote);
      // Safety preservation: only preserve active local codeHash if remote has never been revoked
      if (!sanitized.codeHash && !sanitized.revokedAt && cachedConfig?.codeHash) {
        sanitized.codeHash = cachedConfig.codeHash;
        sanitized.codeEncrypted = cachedConfig.codeEncrypted;
        sanitized.codeSetAt = cachedConfig.codeSetAt;
        sanitized.codeUpdatedBy = cachedConfig.codeUpdatedBy;
        sanitized.sessionVersion = Math.max(sanitized.sessionVersion, cachedConfig.sessionVersion);
      }
      cachedConfig = sanitized;
      lastRemoteSyncAt = Date.now();
      writeLocalFile(sanitized);
    } else {
      getConfig();
      lastRemoteSyncAt = Date.now();
    }
  } catch {
    getConfig();
  }
}

export async function refreshDeveloperGateFromSupabase(
  maxAgeMs: number = REMOTE_REFRESH_TTL_MS
): Promise<void> {
  if (testMemoryOnlyMode || !isSupabaseConfigured()) return;
  if (Date.now() - lastRemoteSyncAt < maxAgeMs && cachedConfig) return;
  if (remoteRefreshInFlight) {
    return remoteRefreshInFlight;
  }
  remoteRefreshInFlight = hydrateDeveloperGateFromSupabase().finally(() => {
    remoteRefreshInFlight = null;
  });
  return remoteRefreshInFlight;
}

function cloneConfig(cfg: StoredDeveloperGateConfig): StoredDeveloperGateConfig {
  return JSON.parse(JSON.stringify(cfg)) as StoredDeveloperGateConfig;
}

/**
 * STRICTLY in-memory reset for automated tests.
 * Never writes to data/developer-gate.json or Supabase so live servers cannot be poisoned.
 */
export function resetDeveloperGateForTests(overrides?: Partial<StoredDeveloperGateConfig>): void {
  testMemoryOnlyMode = true;
  lastRemoteSyncAt = 0;
  remoteRefreshInFlight = null;
  globalIpHits.clear();
  cachedConfig = {
    ...createDefaultConfig(),
    ...overrides,
    apiAccessPolicy: sanitizeApiAccessPolicy(overrides?.apiAccessPolicy),
  };
}

function isExpired(cfg: StoredDeveloperGateConfig): boolean {
  if (!cfg.expiresAt) return false;
  const ts = Date.parse(cfg.expiresAt);
  if (!Number.isFinite(ts)) return false;
  return Date.now() >= ts;
}

function normalizeExpiresAt(raw: string | null | undefined): string | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || raw === '') return null;
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) {
    throw new Error('Invalid expiration date/time.');
  }
  return new Date(parsed).toISOString();
}

function hashIpKey(ip: string | undefined): string {
  const clean = (ip || 'unknown').trim() || 'unknown';
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(`dev_gate_ip:${clean}`)
    .digest('hex')
    .slice(0, 24);
}

function maskIpAddress(ip: string | undefined): string {
  const clean = (ip || '').trim();
  if (!clean) return 'unknown';
  if (clean.includes(':')) {
    const parts = clean.split(':').filter(Boolean);
    return `${parts.slice(0, 2).join(':')}:****`;
  }
  const octets = clean.split('.');
  if (octets.length === 4) {
    return `${octets[0]}.${octets[1]}.***.***`;
  }
  return 'masked';
}

function pruneLockouts(cfg: StoredDeveloperGateConfig): void {
  const now = Date.now();
  for (const [key, entry] of Object.entries(cfg.lockouts)) {
    const lockedTs = entry.lockedUntil ? Date.parse(entry.lockedUntil) : 0;
    const lastTs = Date.parse(entry.lastFailedAt || '') || 0;
    const staleAfterMs = Math.max(cfg.lockoutMinutes * 60_000 * 2, 60 * 60_000);
    if ((!lockedTs || lockedTs <= now) && now - lastTs > staleAfterMs) {
      delete cfg.lockouts[key];
    }
  }
}

function pushAttemptLog(
  cfg: StoredDeveloperGateConfig,
  entry: Omit<DeveloperGateAttemptLog, 'id' | 'timestamp'>
): void {
  cfg.attempts.unshift({
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (cfg.attempts.length > MAX_ATTEMPT_LOGS) {
    cfg.attempts.length = MAX_ATTEMPT_LOGS;
  }
}

/**
 * Returns the effective gate enforcement decision (fail-closed by default).
 * - 'gate_required': gate is enabled -> valid HttpOnly session cookie required
 * - 'locked_closed': gate is disabled AND disabledBehavior is 'locked' -> deny everyone until Super Admin re-enables or explicitly opens
 * - 'open': gate is disabled AND Super Admin explicitly set disabledBehavior = 'open'
 */
export function getDeveloperGateAccessDecision(): 'gate_required' | 'locked_closed' | 'open' {
  const cfg = getConfig();
  if (cfg.enabled) return 'gate_required';
  return cfg.disabledBehavior === 'open' ? 'open' : 'locked_closed';
}

export function isDeveloperGateEnabled(): boolean {
  return getConfig().enabled;
}

export function getPublicApiAccessPolicy(): ApiAccessPolicy {
  return { ...getConfig().apiAccessPolicy };
}

/**
 * Enforces the Super Admin configured global IP rate limit for /api/v1/* endpoints.
 */
export function checkGlobalPublicApiIpRateLimit(ip: string | undefined): {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSec?: number;
} {
  const policy = getConfig().apiAccessPolicy;
  const now = Date.now();
  const windowMs = policy.globalIpRateLimitWindowSec * 1000;
  if (!policy.globalIpRateLimitEnabled) {
    return {
      allowed: true,
      limit: policy.globalIpRateLimitMax,
      remaining: policy.globalIpRateLimitMax,
      resetAtMs: now + windowMs,
    };
  }
  const key = hashIpKey(ip);
  const cutoff = now - windowMs;
  const existing = (globalIpHits.get(key) || []).filter((ts) => ts > cutoff);
  if (existing.length >= policy.globalIpRateLimitMax) {
    const oldest = existing[0] || now;
    const resetAtMs = oldest + windowMs;
    const retryAfterSec = Math.max(1, Math.ceil((resetAtMs - now) / 1000));
    globalIpHits.set(key, existing);
    return {
      allowed: false,
      limit: policy.globalIpRateLimitMax,
      remaining: 0,
      resetAtMs,
      retryAfterSec,
    };
  }
  existing.push(now);
  globalIpHits.set(key, existing);
  if (globalIpHits.size > 2000) {
    for (const [k, list] of globalIpHits.entries()) {
      const fresh = list.filter((ts) => ts > cutoff);
      if (fresh.length === 0) globalIpHits.delete(k);
      else globalIpHits.set(k, fresh);
    }
  }
  return {
    allowed: true,
    limit: policy.globalIpRateLimitMax,
    remaining: Math.max(0, policy.globalIpRateLimitMax - existing.length),
    resetAtMs: (existing[0] || now) + windowMs,
  };
}

export function getDeveloperGatePublicStatus(): DeveloperGatePublicStatus {
  const cfg = getConfig();
  return {
    enabled: cfg.enabled,
    disabledBehavior: cfg.disabledBehavior,
    lockedClosed: !cfg.enabled && cfg.disabledBehavior !== 'open',
    configured: Boolean(cfg.codeHash),
    expired: isExpired(cfg),
    revoked: Boolean(cfg.revokedAt && !cfg.codeHash),
    consumed: Boolean(cfg.usageMode === 'single' && cfg.singleUseConsumedAt),
    usageMode: cfg.usageMode,
    expiresAt: cfg.expiresAt,
    sessionTtlMinutes: cfg.sessionTtlMinutes,
    maxAttempts: cfg.maxAttempts,
    lockoutMinutes: cfg.lockoutMinutes,
  };
}

export function getDeveloperGateAdminOverview(): DeveloperGateAdminOverview {
  const cfg = getConfig();
  pruneLockouts(cfg);
  const now = Date.now();
  let successfulAttempts = 0;
  let failedAttempts = 0;
  for (const attempt of cfg.attempts) {
    if (attempt.ok) successfulAttempts += 1;
    else failedAttempts += 1;
  }
  let activeLockouts = 0;
  for (const entry of Object.values(cfg.lockouts)) {
    if (entry.lockedUntil && Date.parse(entry.lockedUntil) > now) {
      activeLockouts += 1;
    }
  }
  return {
    enabled: cfg.enabled,
    disabledBehavior: cfg.disabledBehavior,
    configured: Boolean(cfg.codeHash),
    canRevealCode: Boolean(
      cfg.codeHash &&
        cfg.codeEncrypted &&
        isEncryptedSecret(cfg.codeEncrypted) &&
        !cfg.revokedAt
    ),
    expired: isExpired(cfg),
    revoked: Boolean(cfg.revokedAt && !cfg.codeHash),
    consumed: Boolean(cfg.usageMode === 'single' && cfg.singleUseConsumedAt),
    usageMode: cfg.usageMode,
    codeSetAt: cfg.codeSetAt,
    codeUpdatedBy: cfg.codeUpdatedBy,
    singleUseConsumedAt: cfg.singleUseConsumedAt,
    usedCount: cfg.usedCount,
    expiresAt: cfg.expiresAt,
    revokedAt: cfg.revokedAt,
    maxAttempts: cfg.maxAttempts,
    lockoutMinutes: cfg.lockoutMinutes,
    sessionTtlMinutes: cfg.sessionTtlMinutes,
    sessionVersion: cfg.sessionVersion,
    apiAccessPolicy: { ...cfg.apiAccessPolicy },
    successfulAttempts,
    failedAttempts,
    activeLockouts,
    attempts: cfg.attempts.slice(0, 100),
    updatedAt: cfg.updatedAt,
  };
}

export async function updateDeveloperGateSettings(
  patch: {
    enabled?: boolean;
    disabledBehavior?: DeveloperGateDisabledBehavior;
    usageMode?: DeveloperGateUsageMode;
    expiresAt?: string | null;
    maxAttempts?: number;
    lockoutMinutes?: number;
    sessionTtlMinutes?: number;
    apiAccessPolicy?: Partial<ApiAccessPolicy>;
  },
  actor: string
): Promise<DeveloperGateAdminOverview> {
  const cfg = getConfig();
  if (typeof patch.enabled === 'boolean') {
    cfg.enabled = patch.enabled;
  }
  if (patch.disabledBehavior === 'locked' || patch.disabledBehavior === 'open') {
    cfg.disabledBehavior = patch.disabledBehavior;
  }
  if (patch.usageMode === 'multi' || patch.usageMode === 'single') {
    cfg.usageMode = patch.usageMode;
    if (patch.usageMode === 'multi') {
      cfg.singleUseConsumedAt = null;
    }
  }
  const normalizedExp = normalizeExpiresAt(patch.expiresAt);
  if (normalizedExp !== undefined) {
    cfg.expiresAt = normalizedExp;
  }
  if (patch.maxAttempts !== undefined) {
    cfg.maxAttempts = normalizePositiveInt(patch.maxAttempts, cfg.maxAttempts, 1, 50);
  }
  if (patch.lockoutMinutes !== undefined) {
    cfg.lockoutMinutes = normalizePositiveInt(patch.lockoutMinutes, cfg.lockoutMinutes, 1, 180);
  }
  if (patch.sessionTtlMinutes !== undefined) {
    cfg.sessionTtlMinutes = normalizePositiveInt(
      patch.sessionTtlMinutes,
      cfg.sessionTtlMinutes,
      5,
      1440
    );
  }
  if (patch.apiAccessPolicy && typeof patch.apiAccessPolicy === 'object') {
    cfg.apiAccessPolicy = sanitizeApiAccessPolicy({
      ...cfg.apiAccessPolicy,
      ...patch.apiAccessPolicy,
    });
  }
  cfg.codeUpdatedBy = actor || cfg.codeUpdatedBy;
  await persistConfig(cfg);
  return getDeveloperGateAdminOverview();
}

function buildStrongAccessCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const group = (len: number) => {
    const bytes = crypto.randomBytes(len);
    let out = '';
    for (let i = 0; i < len; i += 1) {
      out += alphabet[bytes[i] % alphabet.length];
    }
    return out;
  };
  return `KRP-${group(4)}-${group(4)}-${group(4)}`;
}

export async function generateNewDeveloperGateCode(
  opts: {
    usageMode?: DeveloperGateUsageMode;
    expiresAt?: string | null;
  },
  actor: string
): Promise<{ accessCode: string; overview: DeveloperGateAdminOverview }> {
  const previousSnapshot = cloneConfig(getConfig());
  const cfg = cloneConfig(previousSnapshot);
  const accessCode = buildStrongAccessCode();
  const normalizedExp = normalizeExpiresAt(opts.expiresAt);
  cfg.codeHash = hashPassword(accessCode);
  cfg.codeEncrypted = encryptSecret(accessCode);
  cfg.codeSetAt = new Date().toISOString();
  cfg.codeUpdatedBy = actor;
  cfg.revokedAt = null;
  cfg.singleUseConsumedAt = null;
  cfg.usedCount = 0;
  cfg.lockouts = {};
  if (opts.usageMode === 'single' || opts.usageMode === 'multi') {
    cfg.usageMode = opts.usageMode;
  }
  if (normalizedExp !== undefined) {
    cfg.expiresAt = normalizedExp;
  }
  cfg.sessionVersion += 1;
  await persistConfig(cfg, { requireRemote: true, previousSnapshot });
  return {
    accessCode,
    overview: getDeveloperGateAdminOverview(),
  };
}

export async function setCustomDeveloperGateCode(
  plainCode: string,
  opts: {
    usageMode?: DeveloperGateUsageMode;
    expiresAt?: string | null;
  },
  actor: string
): Promise<DeveloperGateAdminOverview> {
  const clean = plainCode.trim();
  if (clean.length < 6 || clean.length > 128) {
    throw new Error('Access code must be between 6 and 128 characters.');
  }
  const previousSnapshot = cloneConfig(getConfig());
  const cfg = cloneConfig(previousSnapshot);
  const normalizedExp = normalizeExpiresAt(opts.expiresAt);
  cfg.codeHash = hashPassword(clean);
  cfg.codeEncrypted = encryptSecret(clean);
  cfg.codeSetAt = new Date().toISOString();
  cfg.codeUpdatedBy = actor;
  cfg.revokedAt = null;
  cfg.singleUseConsumedAt = null;
  cfg.usedCount = 0;
  cfg.lockouts = {};
  if (opts.usageMode === 'single' || opts.usageMode === 'multi') {
    cfg.usageMode = opts.usageMode;
  }
  if (normalizedExp !== undefined) {
    cfg.expiresAt = normalizedExp;
  }
  cfg.sessionVersion += 1;
  await persistConfig(cfg, { requireRemote: true, previousSnapshot });
  return getDeveloperGateAdminOverview();
}

export async function revokeDeveloperGateCode(actor: string): Promise<DeveloperGateAdminOverview> {
  const previousSnapshot = cloneConfig(getConfig());
  const cfg = cloneConfig(previousSnapshot);
  cfg.codeHash = null;
  cfg.codeEncrypted = null;
  cfg.revokedAt = new Date().toISOString();
  cfg.codeUpdatedBy = actor;
  cfg.singleUseConsumedAt = null;
  cfg.sessionVersion += 1;
  await persistConfig(cfg, { requireRemote: true, previousSnapshot });
  return getDeveloperGateAdminOverview();
}

export interface DeveloperGateRevealResult {
  ok: boolean;
  accessCode: string | null;
  revealable: boolean;
  codeSetAt: string | null;
  codeUpdatedBy: string | null;
  errorCode?: 'NOT_CONFIGURED' | 'CODE_REVOKED' | 'LEGACY_HASH_ONLY' | 'DECRYPT_FAILED';
  error?: string;
}

export function revealDeveloperGateCode(): DeveloperGateRevealResult {
  const cfg = getConfig();
  if (!cfg.codeHash) {
    const isRevoked = Boolean(cfg.revokedAt);
    return {
      ok: false,
      accessCode: null,
      revealable: false,
      codeSetAt: cfg.codeSetAt,
      codeUpdatedBy: cfg.codeUpdatedBy,
      errorCode: isRevoked ? 'CODE_REVOKED' : 'NOT_CONFIGURED',
      error: isRevoked
        ? 'The Developer Portal access code has been revoked.'
        : 'Developer Portal access code has not been configured yet.',
    };
  }
  if (!cfg.codeEncrypted || !isEncryptedSecret(cfg.codeEncrypted)) {
    return {
      ok: false,
      accessCode: null,
      revealable: false,
      codeSetAt: cfg.codeSetAt,
      codeUpdatedBy: cfg.codeUpdatedBy,
      errorCode: 'LEGACY_HASH_ONLY',
      error:
        'This access code was set before encrypted retrieval was enabled. Set or generate a new code to reveal/copy it.',
    };
  }
  const plaintext = decryptSecret(cfg.codeEncrypted);
  if (!plaintext) {
    return {
      ok: false,
      accessCode: null,
      revealable: false,
      codeSetAt: cfg.codeSetAt,
      codeUpdatedBy: cfg.codeUpdatedBy,
      errorCode: 'DECRYPT_FAILED',
      error: 'Unable to decrypt the stored access code with the active server encryption key.',
    };
  }
  return {
    ok: true,
    accessCode: plaintext,
    revealable: true,
    codeSetAt: cfg.codeSetAt,
    codeUpdatedBy: cfg.codeUpdatedBy,
  };
}

export function inspectDeveloperGateStorageShapeForTests(): {
  hasHash: boolean;
  hasEncryptedCode: boolean;
  encryptedPrefix: string | null;
} {
  const cfg = getConfig();
  return {
    hasHash: Boolean(cfg.codeHash),
    hasEncryptedCode: Boolean(cfg.codeEncrypted && isEncryptedSecret(cfg.codeEncrypted)),
    encryptedPrefix: cfg.codeEncrypted ? cfg.codeEncrypted.slice(0, 7) : null,
  };
}

export async function revokeAllDeveloperGateSessions(
  actor: string
): Promise<DeveloperGateAdminOverview> {
  const previousSnapshot = cloneConfig(getConfig());
  const cfg = cloneConfig(previousSnapshot);
  cfg.sessionVersion += 1;
  cfg.codeUpdatedBy = actor;
  await persistConfig(cfg, { requireRemote: true, previousSnapshot });
  return getDeveloperGateAdminOverview();
}

export async function verifyDeveloperGateCodeAttempt(
  rawCode: string,
  meta: {
    ip?: string;
    userId?: string | null;
    email?: string | null;
  }
): Promise<DeveloperGateVerifyResult> {
  const cfg = getConfig();
  pruneLockouts(cfg);
  const ipMasked = maskIpAddress(meta.ip);
  const ipKey = hashIpKey(meta.ip);
  const userId = meta.userId || null;
  const email = meta.email || null;

  if (!cfg.enabled) {
    if (cfg.disabledBehavior === 'open') {
      return {
        ok: true,
        status: 200,
        errorCode: 'DEV_GATE_DISABLED',
        sessionVersion: cfg.sessionVersion,
        ttlSeconds: cfg.sessionTtlMinutes * 60,
      };
    }
    return {
      ok: false,
      status: 403,
      errorCode: 'DEV_GATE_DISABLED_LOCKED',
      error: 'Developer Portal is currently locked closed by Super Admin.',
    };
  }

  const now = Date.now();
  const existingLockout = cfg.lockouts[ipKey];
  if (existingLockout?.lockedUntil) {
    const lockedUntilTs = Date.parse(existingLockout.lockedUntil);
    if (Number.isFinite(lockedUntilTs) && lockedUntilTs > now) {
      const retryAfterSec = Math.max(1, Math.ceil((lockedUntilTs - now) / 1000));
      pushAttemptLog(cfg, { ipMasked, userId, email, ok: false, reason: 'locked_out' });
      await persistConfig(cfg);
      return {
        ok: false,
        status: 429,
        errorCode: 'DEV_GATE_LOCKED_OUT',
        error: `Too many failed attempts. Try again in ${retryAfterSec}s.`,
        retryAfterSec,
      };
    }
  }

  if (!cfg.codeHash) {
    const isRevoked = Boolean(cfg.revokedAt);
    pushAttemptLog(cfg, {
      ipMasked,
      userId,
      email,
      ok: false,
      reason: isRevoked ? 'code_revoked' : 'not_configured',
    });
    await persistConfig(cfg);
    return {
      ok: false,
      status: 403,
      errorCode: isRevoked ? 'DEV_GATE_CODE_REVOKED' : 'DEV_GATE_NOT_CONFIGURED',
      error: isRevoked
        ? 'The Developer Portal access code has been revoked by Super Admin.'
        : 'Developer Portal access code has not been configured yet.',
    };
  }

  if (isExpired(cfg)) {
    pushAttemptLog(cfg, { ipMasked, userId, email, ok: false, reason: 'code_expired' });
    await persistConfig(cfg);
    return {
      ok: false,
      status: 403,
      errorCode: 'DEV_GATE_CODE_EXPIRED',
      error: 'This Developer Portal access code has expired.',
    };
  }

  if (cfg.usageMode === 'single' && cfg.singleUseConsumedAt) {
    pushAttemptLog(cfg, { ipMasked, userId, email, ok: false, reason: 'code_consumed' });
    await persistConfig(cfg);
    return {
      ok: false,
      status: 403,
      errorCode: 'DEV_GATE_CODE_CONSUMED',
      error: 'This single-use access code has already been consumed.',
    };
  }

  const candidate = typeof rawCode === 'string' ? rawCode.trim() : '';
  const matched = Boolean(candidate) && verifyPassword(candidate, cfg.codeHash);
  if (!matched) {
    const current = cfg.lockouts[ipKey] || {
      failures: 0,
      lockedUntil: null,
      lastFailedAt: new Date(now).toISOString(),
    };
    current.failures += 1;
    current.lastFailedAt = new Date(now).toISOString();
    let retryAfterSec: number | undefined;
    if (current.failures >= cfg.maxAttempts) {
      const lockMs = cfg.lockoutMinutes * 60_000;
      current.lockedUntil = new Date(now + lockMs).toISOString();
      retryAfterSec = Math.ceil(lockMs / 1000);
      current.failures = 0;
    }
    cfg.lockouts[ipKey] = current;
    const remainingAttempts = retryAfterSec ? 0 : Math.max(0, cfg.maxAttempts - current.failures);
    pushAttemptLog(cfg, {
      ipMasked,
      userId,
      email,
      ok: false,
      reason: retryAfterSec ? 'invalid_code_locked' : 'invalid_code',
    });
    await persistConfig(cfg);
    if (retryAfterSec) {
      return {
        ok: false,
        status: 429,
        errorCode: 'DEV_GATE_LOCKED_OUT',
        error: `Too many failed attempts. Locked for ${cfg.lockoutMinutes} minutes.`,
        retryAfterSec,
        remainingAttempts: 0,
      };
    }
    return {
      ok: false,
      status: 401,
      errorCode: 'DEV_GATE_INVALID_CODE',
      error: 'Invalid Developer Access Code.',
      remainingAttempts,
    };
  }

  delete cfg.lockouts[ipKey];
  cfg.usedCount += 1;
  if (cfg.usageMode === 'single') {
    cfg.singleUseConsumedAt = new Date(now).toISOString();
  }
  pushAttemptLog(cfg, { ipMasked, userId, email, ok: true, reason: 'authenticated' });
  await persistConfig(cfg);
  return {
    ok: true,
    status: 200,
    sessionVersion: cfg.sessionVersion,
    ttlSeconds: cfg.sessionTtlMinutes * 60,
  };
}

interface DeveloperGateTokenPayload {
  purpose: 'developer_gate';
  ver: number;
  jti: string;
  iat: number;
  exp: number;
}

export function signDeveloperGateToken(sessionVersion: number, ttlSeconds: number): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: DeveloperGateTokenPayload = {
    purpose: 'developer_gate',
    ver: sessionVersion,
    jti: crypto.randomUUID(),
    iat: nowSec,
    exp: nowSec + Math.max(60, Math.floor(ttlSeconds)),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`dev_gate_tok:${encoded}`)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyDeveloperGateToken(token: string | null | undefined): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return false;
  try {
    const expectedSig = crypto
      .createHmac('sha256', getSessionSecret())
      .update(`dev_gate_tok:${encoded}`)
      .digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return false;
    }
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as Partial<DeveloperGateTokenPayload>;
    if (parsed.purpose !== 'developer_gate') return false;
    if (typeof parsed.exp !== 'number' || Math.floor(Date.now() / 1000) >= parsed.exp) {
      return false;
    }
    const cfg = getConfig();
    if (parsed.ver !== cfg.sessionVersion) return false;
    return true;
  } catch {
    return false;
  }
}
