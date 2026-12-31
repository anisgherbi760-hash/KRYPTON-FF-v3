import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ensureDataDirs, isWritableLocalFs } from './store.ts';
import {
  getAppSettingFromSupabase,
  isSupabaseConfigured,
  persistAppSettingToSupabase,
} from './supabase.ts';

export type GatewayScope = 'freefire:read' | 'pubg:read' | 'stats:read';

export const ALL_GATEWAY_SCOPES: GatewayScope[] = ['freefire:read', 'pubg:read', 'stats:read'];

export interface StoredGatewayKey {
  id: string;
  name: string;
  description?: string;
  keyPrefix: string;
  keyHash: string;
  scopes: GatewayScope[];
  rateLimitPerMinute: number;
  enabled: boolean;
  expiresAt?: string | null;
  revokedAt: string | null;
  createdAt: string;
  createdBy: string | null;
  lastUsedAt: string | null;
  totalRequests: number;
  successCount: number;
  failureCount: number;
  totalLatencyMs: number;
}

export interface PublicGatewayKey {
  id: string;
  name: string;
  description: string;
  keyPrefix: string;
  scopes: GatewayScope[];
  rateLimitPerMinute: number;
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

const DATA_FILE = path.join(process.cwd(), 'data', 'api-gateway.json');
const SUPABASE_GATEWAY_KEY = 'api_gateway_store';
const MAX_LOGS = 250;

let memoryStore: GatewayStoreFile | null = null;
let supabaseHydrated = false;
const rateWindows = new Map<string, number[]>();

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

function saveStore(): void {
  if (!memoryStore) return;
  if (isSupabaseConfigured()) {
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

export function hashGatewayKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey, 'utf8').digest('hex');
}

function safeHashEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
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

export function toPublicGatewayKey(k: StoredGatewayKey): PublicGatewayKey {
  const expired = !k.revokedAt && isGatewayKeyExpired(k.expiresAt);
  return {
    id: k.id,
    name: k.name,
    description: typeof k.description === 'string' ? k.description : '',
    keyPrefix: k.keyPrefix,
    scopes: [...k.scopes],
    rateLimitPerMinute: k.rateLimitPerMinute,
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

export function listGatewayKeys(): PublicGatewayKey[] {
  const store = loadStore();
  return store.keys
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map(toPublicGatewayKey);
}

export function createGatewayKey(input: {
  name: string;
  description?: string;
  scopes: GatewayScope[];
  rateLimitPerMinute?: number;
  expiresAt?: string | null;
  createdBy?: string | null;
}): { key: PublicGatewayKey; plaintextKey: string } {
  const cleanName = input.name.trim().slice(0, 80);
  if (!cleanName) throw new Error('API key name is required.');
  const cleanDescription =
    typeof input.description === 'string' ? input.description.trim().slice(0, 200) : '';
  const validScopes = Array.from(
    new Set(input.scopes.filter((s): s is GatewayScope => ALL_GATEWAY_SCOPES.includes(s)))
  );
  if (validScopes.length === 0) throw new Error('At least one valid scope is required.');

  const rateLimit = Math.max(
    1,
    Math.min(600, Math.round(Number(input.rateLimitPerMinute) || 60))
  );
  const normalizedExpiresAt = normalizeOptionalExpiresAt(input.expiresAt);

  const secretPart = crypto.randomBytes(24).toString('base64url');
  const plaintextKey = `kff_live_${secretPart}`;
  const keyPrefix = plaintextKey.slice(0, 14);
  const keyHash = hashGatewayKey(plaintextKey);

  const record: StoredGatewayKey = {
    id: crypto.randomUUID(),
    name: cleanName,
    description: cleanDescription,
    keyPrefix,
    keyHash,
    scopes: validScopes,
    rateLimitPerMinute: rateLimit,
    enabled: true,
    expiresAt: normalizedExpiresAt,
    revokedAt: null,
    createdAt: new Date().toISOString(),
    createdBy: input.createdBy ?? null,
    lastUsedAt: null,
    totalRequests: 0,
    successCount: 0,
    failureCount: 0,
    totalLatencyMs: 0,
  };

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
    rateLimitPerMinute?: number;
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
  if (typeof patch.rateLimitPerMinute === 'number' && Number.isFinite(patch.rateLimitPerMinute)) {
    key.rateLimitPerMinute = Math.max(1, Math.min(600, Math.round(patch.rateLimitPerMinute)));
  }

  saveStore();
  return toPublicGatewayKey(key);
}

export function revokeGatewayKey(id: string): PublicGatewayKey | null {
  const store = loadStore();
  const key = store.keys.find((k) => k.id === id);
  if (!key) return null;
  key.enabled = false;
  key.revokedAt = key.revokedAt || new Date().toISOString();
  rateWindows.delete(key.id);
  saveStore();
  return toPublicGatewayKey(key);
}

export function deleteGatewayKey(id: string): boolean {
  const store = loadStore();
  const idx = store.keys.findIndex((k) => k.id === id);
  if (idx === -1) return false;
  store.keys.splice(idx, 1);
  rateWindows.delete(id);
  saveStore();
  return true;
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
        | 'RATE_LIMIT_EXCEEDED';
      error: string;
      retryAfterSec?: number;
    };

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

  const candidateHash = hashGatewayKey(clean);
  const store = loadStore();
  const match = store.keys.find((k) => safeHashEqual(k.keyHash, candidateHash));
  if (!match) {
    return {
      ok: false,
      status: 401,
      errorCode: 'API_KEY_INVALID',
      error: 'Invalid API key.',
    };
  }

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

  if (!match.scopes.includes(requiredScope)) {
    return {
      ok: false,
      status: 403,
      errorCode: 'INSUFFICIENT_SCOPE',
      error: `Missing required scope: ${requiredScope}.`,
    };
  }

  // Sliding 60-second window rate limit
  const windowStart = nowMs - 60_000;
  const timestamps = (rateWindows.get(match.id) || []).filter((ts) => ts > windowStart);
  if (timestamps.length >= match.rateLimitPerMinute) {
    const oldest = timestamps[0] || nowMs;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + 60_000 - nowMs) / 1000));
    rateWindows.set(match.id, timestamps);
    return {
      ok: false,
      status: 429,
      errorCode: 'RATE_LIMIT_EXCEEDED',
      error: `Rate limit exceeded (${match.rateLimitPerMinute} req/min). Retry in ${retryAfterSec}s.`,
      retryAfterSec,
    };
  }

  timestamps.push(nowMs);
  rateWindows.set(match.id, timestamps);

  return {
    ok: true,
    key: match,
    rateLimit: {
      limit: match.rateLimitPerMinute,
      remaining: Math.max(0, match.rateLimitPerMinute - timestamps.length),
      resetAtMs: nowMs + 60_000,
    },
  };
}

export function recordGatewayRequest(params: {
  keyId: string;
  keyPrefix: string;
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
  if (key) {
    key.lastUsedAt = nowIso;
    key.totalRequests += 1;
    if (params.success) key.successCount += 1;
    else key.failureCount += 1;
    key.totalLatencyMs += Math.max(0, Math.round(params.latencyMs));
  }

  store.logs.unshift({
    id: crypto.randomUUID(),
    keyId: params.keyId,
    keyPrefix: params.keyPrefix,
    endpoint: params.endpoint,
    method: params.method,
    status: params.status,
    success: params.success,
    latencyMs: Math.max(0, Math.round(params.latencyMs)),
    errorCode: params.errorCode,
    timestamp: nowIso,
  });
  if (store.logs.length > MAX_LOGS) {
    store.logs.length = MAX_LOGS;
  }
  saveStore();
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
    documentation: {
      authHeader: 'X-API-Key: kff_live_... (or Authorization: Bearer kff_live_...)',
      endpoints: [
        {
          method: 'GET',
          path: '/api/v1/freefire/account',
          scope: 'freefire:read',
          params: 'uid (required, 6-12 digits), region (optional, default AUTO: AUTO | IND | BD)',
          example: 'curl -H "X-API-Key: YOUR_KEY" "https://YOUR_DOMAIN/api/v1/freefire/account?uid=123456789&region=AUTO"',
        },
        {
          method: 'GET',
          path: '/api/v1/pubg/account',
          scope: 'pubg:read',
          params: 'uid (required, 2-32 chars), region (optional, default GLOBAL: AUTO | GLOBAL | ME | EU | ASIA | NA | KRJP | SA | TW | VN)',
          example: 'curl -H "X-API-Key: YOUR_KEY" "https://YOUR_DOMAIN/api/v1/pubg/account?uid=5123456789&region=GLOBAL"',
        },
        {
          method: 'GET',
          path: '/api/v1/health',
          scope: 'stats:read',
          params: 'none',
          example: 'curl -H "X-API-Key: YOUR_KEY" "https://YOUR_DOMAIN/api/v1/health"',
        },
      ],
      errorCodes: [
        { code: 'API_KEY_MISSING', status: 401, desc: 'No API key provided.' },
        { code: 'API_KEY_INVALID', status: 401, desc: 'Key not recognized.' },
        { code: 'API_KEY_DISABLED', status: 403, desc: 'Key is disabled by admin.' },
        { code: 'API_KEY_EXPIRED', status: 403, desc: 'Key has passed its expiration timestamp.' },
        { code: 'API_KEY_REVOKED', status: 403, desc: 'Key is permanently revoked.' },
        { code: 'INSUFFICIENT_SCOPE', status: 403, desc: 'Key lacks required scope.' },
        { code: 'RATE_LIMIT_EXCEEDED', status: 429, desc: 'Per-minute quota exceeded (check Retry-After header).' },
        { code: 'INVALID_UID', status: 400, desc: 'UID format is invalid.' },
        { code: 'PROVIDER_UNAVAILABLE', status: 502, desc: 'Upstream providers failed after auto-failover.' },
      ],
    },
  };
}

export function resetGatewayStoreForTests(): void {
  memoryStore = { version: 1, keys: [], logs: [] };
  rateWindows.clear();
}
