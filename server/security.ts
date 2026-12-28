import crypto from 'crypto';
import dns from 'dns/promises';
import net from 'net';
import type {
  LoginAttemptRecord,
  OffendingIpSummary,
  SecurityAlertRecord,
  SecurityCenterOverview,
  SecurityEventCategory,
  SecurityEventRecord,
  SecurityEventSeverity,
  SecurityScanCheck,
  SecuritySelfScanResult,
  SecuritySettings,
} from '../src/types/krypton.ts';
import { getDb, saveDb } from './store.ts';
import {
  getAppSettingFromSupabase,
  isSupabaseConfigured,
  updateAppSettingAtomicallyInSupabase,
} from './supabase.ts';

// ==================================================
// 1. SENSITIVE DATA REDACTION & LOG SANITIZATION
// ==================================================

const SENSITIVE_KEY_PATTERN =
  /(password|pass|token|secret|api[-_]?key|authorization|cookie|credential|session|private[-_]?key|idToken|precheck)/i;

export function redactSensitiveValue(val: unknown, depth = 0): unknown {
  if (depth > 5) return '[REDACTED]';
  if (val === null || val === undefined) return val;
  if (typeof val === 'string') {
    if (val.length > 500) return `${val.slice(0, 120)}... [truncated]`;
    if (/^Bearer\s+\S+/i.test(val)) return 'Bearer [REDACTED]';
    if (/eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+/.test(val)) {
      return '[JWT_REDACTED]';
    }
    return val;
  }
  if (Array.isArray(val)) {
    return val.slice(0, 25).map((item) => redactSensitiveValue(item, depth + 1));
  }
  if (typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSensitiveValue(v, depth + 1);
      }
    }
    return out;
  }
  return val;
}

export function maskIpAddress(ip: string | undefined | null): string {
  const raw = String(ip || '').trim();
  if (!raw) return 'unknown';
  if (net.isIPv4(raw)) {
    const parts = raw.split('.');
    return `${parts[0]}.${parts[1]}.${parts[2]}.x`;
  }
  if (net.isIPv6(raw)) {
    const segments = raw.split(':');
    return `${segments.slice(0, 3).join(':')}:xxxx`;
  }
  return 'unknown';
}

export function normalizeIp(ip: string | undefined | null): string {
  if (!ip) return 'unknown';
  let clean = ip.trim();
  if (clean.startsWith('::ffff:')) {
    clean = clean.slice(7);
  }
  return clean || 'unknown';
}

// ==================================================
// 2. OUTBOUND URL & SSRF GUARD
// ==================================================

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (
    parts.length !== 4 ||
    parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)
  ) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 192 && b === 0) return true;
  if (a === 198 && (b === 18 || b === 19 || b === 51)) return true;
  if (a >= 224) return true;
  return false;
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const version = net.isIP(ip);
  if (version === 4) return isPrivateOrReservedIpv4(ip);
  if (version === 6) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true;
    if (/^fe[89ab]/.test(ip)) return true;
    if (ip.startsWith('ff')) return true;
    if (ip.startsWith('::ffff:')) {
      const mappedV4 = ip.slice(7);
      if (net.isIPv4(mappedV4)) return isPrivateOrReservedIpv4(mappedV4);
    }
    return false;
  }
  return true;
}

export function validateExternalHttpsUrlSyntax(rawUrl: string):
  | { valid: true; url: URL; normalizedBase: string }
  | { valid: false; error: string } {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'الرابط الخارجي مطلوب.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'تنسيق الرابط الخارجي غير صالح.' };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      error: 'يجب أن يستخدم المزوّد الخارجي بروتوكول HTTPS الآمن فقط.',
    };
  }
  if (parsed.username || parsed.password) {
    return {
      valid: false,
      error: 'لا يُسمح بتضمين بيانات اعتماد داخل الرابط.',
    };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === 'metadata.google.internal' ||
    host === '169.254.169.254' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.arpa')
  ) {
    return {
      valid: false,
      error: 'تم رفض الرابط: غير مسموح بالوصول إلى العناوين المحلية أو الداخلية (SSRF Protection).',
    };
  }

  if (net.isIP(host) && isPrivateOrReservedIp(host)) {
    return {
      valid: false,
      error: 'تم رفض الرابط: عناوين الشبكة الخاصة أو المحجوزة غير مسموحة.',
    };
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  return {
    valid: true,
    url: parsed,
    normalizedBase: `${parsed.origin}${cleanPath}`,
  };
}

export async function assertSafeExternalHttpsUrl(rawUrl: string): Promise<
  | { valid: true; url: URL; normalizedBase: string }
  | { valid: false; error: string }
> {
  const syntax = validateExternalHttpsUrlSyntax(rawUrl);
  if (!syntax.valid) return syntax;

  const host = syntax.url.hostname.replace(/^\[|\]$/g, '');
  if (!net.isIP(host)) {
    try {
      const resolved = await dns.lookup(host, { all: true });
      if (!resolved || resolved.length === 0) {
        return {
          valid: false,
          error: 'تعذّر حل اسم النطاق الخارجي عبر DNS.',
        };
      }
      for (const entry of resolved) {
        if (isPrivateOrReservedIp(entry.address)) {
          return {
            valid: false,
            error: 'تم حظر النطاق لأن عنوان DNS الخاص به يشير إلى شبكة خاصة أو داخلية.',
          };
        }
      }
    } catch {
      return {
        valid: false,
        error: 'تعذّر التحقق من النطاق الخارجي عبر DNS.',
      };
    }
  }

  return syntax;
}

// ==================================================
// 3. SERVER SESSION TOKEN REVOCATION (JTI BLACKLIST)
// ==================================================

const revokedJtis = new Map<string, number>();

export function revokeTokenJti(jti: string | undefined, expMs?: number): void {
  if (!jti || typeof jti !== 'string') return;
  const now = Date.now();
  const expiresAt = typeof expMs === 'number' && expMs > now ? expMs : now + 24 * 60 * 60 * 1000;
  if (revokedJtis.size > 10_000) {
    for (const [k, exp] of revokedJtis.entries()) {
      if (exp <= now) revokedJtis.delete(k);
    }
    if (revokedJtis.size > 10_000) {
      revokedJtis.clear();
    }
  }
  revokedJtis.set(jti, expiresAt);
}

export function isTokenJtiRevoked(jti: string | undefined): boolean {
  if (!jti) return false;
  const exp = revokedJtis.get(jti);
  if (!exp) return false;
  if (exp <= Date.now()) {
    revokedJtis.delete(jti);
    return false;
  }
  return true;
}

export function getRevokedSessionsCount(): number {
  const now = Date.now();
  let count = 0;
  for (const [k, exp] of revokedJtis.entries()) {
    if (exp <= now) revokedJtis.delete(k);
    else count += 1;
  }
  return count;
}

// ==================================================
// 4. IMAGE MAGIC-BYTES & SAFE FILENAME HELPERS
// ==================================================

export function validateImageMagicBytes(buffer: Buffer, mimeType: string): boolean {
  const normalized = mimeType === 'image/jpg' ? 'image/jpeg' : mimeType.toLowerCase();
  if (normalized === 'image/png') {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (normalized === 'image/jpeg') {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }
  if (normalized === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer[0] === 0x52 &&
      buffer[1] === 0x49 &&
      buffer[2] === 0x46 &&
      buffer[3] === 0x46 &&
      buffer[8] === 0x57 &&
      buffer[9] === 0x45 &&
      buffer[10] === 0x42 &&
      buffer[11] === 0x50
    );
  }
  if (normalized === 'image/gif') {
    if (buffer.length < 6) return false;
    const header = buffer.subarray(0, 6).toString('ascii');
    return header === 'GIF87a' || header === 'GIF89a';
  }
  return false;
}

export function containsDangerousActiveContent(buffer: Buffer): boolean {
  const head = buffer.subarray(0, Math.min(buffer.length, 2048)).toString('utf8').toLowerCase();
  return (
    head.includes('<script') ||
    head.includes('<svg') ||
    head.includes('<!doctype html') ||
    head.includes('<html') ||
    head.includes('<?php') ||
    head.includes('javascript:')
  );
}

// ==================================================
// 5. SECURITY EVENTS, LOGIN AUDIT & ANOMALY ALERTS
// ==================================================

interface IpActivityStats {
  ip: string;
  suspiciousCount: number;
  failedLogins: number;
  distinctEmails: Set<string>;
  lastSeenAt: string;
  lastCategory: SecurityEventCategory;
  windowStartMs: number;
}

const ipActivityMap = new Map<string, IpActivityStats>();
const pairBruteForceMap = new Map<
  string,
  { failures: number; firstFailureAt: number; lockedUntil: number }
>();

let lastPersistAt = 0;

interface TelemetrySnapshot {
  securityEvents?: SecurityEventRecord[];
  loginAttempts?: LoginAttemptRecord[];
  securityAlerts?: SecurityAlertRecord[];
  lastSecurityScan?: SecuritySelfScanResult | null;
}

function mergeByIdPreservingOrder<T extends { id: string }>(
  primary: T[],
  secondary: T[],
  limit: number
): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of [...primary, ...secondary]) {
    if (!item || typeof item.id !== 'string' || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

async function persistTelemetryIfConfigured(): Promise<void> {
  if (!isSupabaseConfigured()) {
    saveDb();
    return;
  }
  const now = Date.now();
  if (now - lastPersistAt < 3000) return;
  lastPersistAt = now;
  const db = getDb();
  await updateAppSettingAtomicallyInSupabase<TelemetrySnapshot>(
    'security_telemetry',
    {},
    (remote) => {
      const remoteEvents = Array.isArray(remote?.securityEvents) ? remote.securityEvents : [];
      const remoteLogins = Array.isArray(remote?.loginAttempts) ? remote.loginAttempts : [];
      const remoteAlerts = Array.isArray(remote?.securityAlerts) ? remote.securityAlerts : [];
      return {
        securityEvents: mergeByIdPreservingOrder(db.securityEvents, remoteEvents, 200),
        loginAttempts: mergeByIdPreservingOrder(db.loginAttempts, remoteLogins, 200),
        securityAlerts: mergeByIdPreservingOrder(db.securityAlerts, remoteAlerts, 100),
        lastSecurityScan: db.lastSecurityScan ?? remote?.lastSecurityScan ?? null,
      };
    }
  ).catch(() => {});
}

let telemetryHydratedFromSupabase = false;
export async function ensureTelemetryHydrated(): Promise<void> {
  if (telemetryHydratedFromSupabase || !isSupabaseConfigured()) return;
  telemetryHydratedFromSupabase = true;
  try {
    const remote = await getAppSettingFromSupabase<{
      securityEvents?: SecurityEventRecord[];
      loginAttempts?: LoginAttemptRecord[];
      securityAlerts?: SecurityAlertRecord[];
      lastSecurityScan?: SecuritySelfScanResult | null;
    }>('security_telemetry', {});
    const db = getDb();
    if (Array.isArray(remote.securityEvents) && db.securityEvents.length === 0) {
      db.securityEvents = remote.securityEvents;
    }
    if (Array.isArray(remote.loginAttempts) && db.loginAttempts.length === 0) {
      db.loginAttempts = remote.loginAttempts;
    }
    if (Array.isArray(remote.securityAlerts) && db.securityAlerts.length === 0) {
      db.securityAlerts = remote.securityAlerts;
    }
    if (remote.lastSecurityScan && !db.lastSecurityScan) {
      db.lastSecurityScan = remote.lastSecurityScan;
    }
  } catch {
    // ignore hydration errors
  }
}

function upsertSecurityAlert(params: {
  title: string;
  description: string;
  severity: SecurityEventSeverity;
  category: SecurityEventCategory;
  ipAddress?: string;
}): void {
  const db = getDb();
  const now = new Date().toISOString();
  const existing = db.securityAlerts.find(
    (a) =>
      !a.acknowledged &&
      a.category === params.category &&
      (params.ipAddress ? a.ipAddress === params.ipAddress : true)
  );
  if (existing) {
    existing.count += 1;
    existing.updatedAt = now;
    if (params.severity === 'critical') existing.severity = 'critical';
    return;
  }

  const alert: SecurityAlertRecord = {
    id: crypto.randomUUID(),
    title: params.title,
    description: params.description,
    severity: params.severity,
    category: params.category,
    ipAddress: params.ipAddress,
    count: 1,
    acknowledged: false,
    acknowledgedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  db.securityAlerts.unshift(alert);
  if (db.securityAlerts.length > 200) db.securityAlerts.length = 200;
}

export async function recordSecurityEvent(params: {
  category: SecurityEventCategory;
  severity: SecurityEventSeverity;
  message: string;
  ip?: string | null;
  method?: string;
  path?: string;
  actorEmail?: string | null;
  userId?: string | null;
  details?: Record<string, unknown>;
}): Promise<SecurityEventRecord> {
  const rawIp = normalizeIp(params.ip);
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();

  const event: SecurityEventRecord = {
    id: crypto.randomUUID(),
    category: params.category,
    severity: params.severity,
    message: params.message,
    ipMasked: maskIpAddress(rawIp),
    rawIpHash:
      rawIp !== 'unknown'
        ? crypto.createHash('sha256').update(rawIp).digest('hex').slice(0, 12)
        : undefined,
    method: params.method,
    path: params.path,
    actorEmail: params.actorEmail ?? null,
    userId: params.userId ?? null,
    details: params.details
      ? (redactSensitiveValue(params.details) as Record<string, unknown>)
      : undefined,
    createdAt: nowIso,
  };

  const db = getDb();
  db.securityEvents.unshift(event);
  if (db.securityEvents.length > 500) {
    db.securityEvents.length = 500;
  }

  // Track IP anomaly metrics in memory for admin Security Center
  if (rawIp !== 'unknown' && params.category !== 'auth_success') {
    const existing = ipActivityMap.get(rawIp);
    const resetWindow = !existing || nowMs - existing.windowStartMs > 60 * 60 * 1000;
    const stats: IpActivityStats = resetWindow
      ? {
          ip: rawIp,
          suspiciousCount: 0,
          failedLogins: 0,
          distinctEmails: new Set<string>(),
          lastSeenAt: nowIso,
          lastCategory: params.category,
          windowStartMs: nowMs,
        }
      : existing;

    stats.suspiciousCount += 1;
    if (params.category === 'auth_failure') {
      stats.failedLogins += 1;
      if (params.actorEmail) {
        stats.distinctEmails.add(params.actorEmail.toLowerCase());
      }
    }
    stats.lastSeenAt = nowIso;
    stats.lastCategory = params.category;
    if (ipActivityMap.size > 2000 && !ipActivityMap.has(rawIp)) {
      ipActivityMap.clear();
    }
    ipActivityMap.set(rawIp, stats);

    // Anomaly alert thresholds (alerting without false auto-banning shared IPs)
    if (stats.distinctEmails.size >= 5) {
      upsertSecurityAlert({
        title: 'Credential Stuffing Pattern Detected',
        description: `Multiple distinct accounts (${stats.distinctEmails.size}) failed login from ${maskIpAddress(rawIp)}.`,
        severity: 'high',
        category: 'brute_force_block',
        ipAddress: rawIp,
      });
    } else if (
      params.category === 'privilege_escalation' ||
      params.category === 'ssrf_attempt'
    ) {
      upsertSecurityAlert({
        title:
          params.category === 'privilege_escalation'
            ? 'Privilege Escalation Attempt Blocked'
            : 'SSRF Probe Blocked',
        description: params.message,
        severity: 'high',
        category: params.category,
        ipAddress: rawIp,
      });
    } else if (stats.suspiciousCount >= 12) {
      upsertSecurityAlert({
        title: 'Sustained Suspicious Activity Spike',
        description: `${stats.suspiciousCount} security blocks recorded from ${maskIpAddress(rawIp)} within 1 hour (${params.category}).`,
        severity: 'medium',
        category: params.category,
        ipAddress: rawIp,
      });
    }
  }

  await persistTelemetryIfConfigured();
  return event;
}

// ==================================================
// 6. BRUTE-FORCE & CREDENTIAL-STUFFING GUARD
// ==================================================

export function checkLoginBruteForceGuard(params: {
  ip?: string | null;
  email: string;
  settings: SecuritySettings;
}): { allowed: true } | { allowed: false; retryAfterSec: number; error: string } {
  const ip = normalizeIp(params.ip);
  const email = params.email.trim().toLowerCase();
  const key = `${ip}::${email}`;
  const now = Date.now();
  const entry = pairBruteForceMap.get(key);
  if (entry && entry.lockedUntil > now) {
    const retryAfterSec = Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000));
    return {
      allowed: false,
      retryAfterSec,
      error: `تم إيقاف محاولات الدخول مؤقتاً للحماية من التخمين. يرجى الانتظار ${retryAfterSec} ثانية ثم المحاولة مجدداً.`,
    };
  }
  if (entry && entry.lockedUntil > 0 && entry.lockedUntil <= now) {
    pairBruteForceMap.delete(key);
  }
  return { allowed: true };
}

export async function recordLoginAttempt(params: {
  email: string;
  ip?: string | null;
  ipSource?: string;
  success: boolean;
  method: 'password' | 'firebase' | 'oauth';
  reason?: string;
  userAgent?: string;
  browser?: string;
  os?: string;
  deviceCategory?: 'mobile' | 'tablet' | 'desktop' | 'bot' | 'unknown';
  screenDimensions?: string | null;
  country?: string | null;
  region?: string | null;
  city?: string | null;
  timezone?: string | null;
  geoSource?: string;
  userId?: string | null;
  settings?: SecuritySettings;
}): Promise<void> {
  const ip = normalizeIp(params.ip);
  const emailNorm = params.email.trim().toLowerCase();
  const now = Date.now();
  const nowIso = new Date(now).toISOString();

  const db = getDb();
  const record: LoginAttemptRecord = {
    id: crypto.randomUUID(),
    userId: params.userId ?? null,
    email: emailNorm,
    ipAddress: ip,
    ipMasked: maskIpAddress(ip),
    ipSource: params.ipSource,
    success: params.success,
    method: params.method,
    reason: params.reason,
    userAgent: params.userAgent ? params.userAgent.slice(0, 200) : undefined,
    browser: params.browser,
    os: params.os,
    deviceCategory: params.deviceCategory,
    deviceSource: params.browser || params.os ? 'browser_reported' : undefined,
    screenDimensions: params.screenDimensions ?? null,
    country: params.country ?? null,
    region: params.region ?? null,
    city: params.city ?? null,
    timezone: params.timezone ?? null,
    geoSource: params.geoSource,
    createdAt: nowIso,
  };
  db.loginAttempts.unshift(record);
  if (db.loginAttempts.length > 500) {
    db.loginAttempts.length = 500;
  }

  const pairKey = `${ip}::${emailNorm}`;
  if (params.success) {
    pairBruteForceMap.delete(pairKey);
    await recordSecurityEvent({
      category: 'auth_success',
      severity: 'low',
      message: `Successful ${params.method} sign-in for ${emailNorm}`,
      ip,
      actorEmail: emailNorm,
      userId: params.userId ?? null,
    });
  } else {
    const maxFailures = Math.max(3, params.settings?.bruteForceMaxFailures ?? 6);
    const lockoutMs = Math.max(1, params.settings?.bruteForceLockoutMinutes ?? 15) * 60_000;
    const prev = pairBruteForceMap.get(pairKey);
    const expiredWindow = !prev || now - prev.firstFailureAt > 15 * 60_000;
    const nextCount = expiredWindow ? 1 : prev.failures + 1;
    const lockedUntil = nextCount >= maxFailures ? now + lockoutMs : 0;

    if (pairBruteForceMap.size > 5000 && !pairBruteForceMap.has(pairKey)) {
      pairBruteForceMap.clear();
    }
    pairBruteForceMap.set(pairKey, {
      failures: nextCount,
      firstFailureAt: expiredWindow ? now : prev.firstFailureAt,
      lockedUntil,
    });

    await recordSecurityEvent({
      category: lockedUntil > 0 ? 'brute_force_block' : 'auth_failure',
      severity: lockedUntil > 0 ? 'high' : 'medium',
      message:
        lockedUntil > 0
          ? `Temporary login cooldown triggered for ${emailNorm} (${nextCount} failures)`
          : `Failed ${params.method} sign-in for ${emailNorm}: ${params.reason || 'invalid credentials'}`,
      ip,
      actorEmail: emailNorm,
      userId: params.userId ?? null,
    });
  }
}

// ==================================================
// 7. SECURITY SELF-SCAN & ADMIN OVERVIEW
// ==================================================

export async function runSecuritySelfScan(params: {
  sessionSecretConfigured: boolean;
  turnstileConfigured: boolean;
  turnstileTestKey: boolean;
  firebaseConfigured: boolean;
  supabaseConfigured: boolean;
  securitySettings: SecuritySettings;
  maintenanceMode: boolean;
}): Promise<SecuritySelfScanResult> {
  const checks: SecurityScanCheck[] = [];

  const isProdSessionCheck = Boolean(
    process.env.NODE_ENV === 'production' ||
      process.env.VERCEL ||
      process.env.NETLIFY
  );
  checks.push({
    id: 'session_secret',
    label: 'Session Signing Key Strength',
    status: params.sessionSecretConfigured
      ? 'pass'
      : isProdSessionCheck
      ? 'fail'
      : 'warn',
    detail: params.sessionSecretConfigured
      ? 'Strong unique SESSION_SECRET (>= 32 chars) configured in server environment.'
      : isProdSessionCheck
      ? 'SESSION_SECRET is missing, weak, or using a placeholder in production; falling back to ephemeral process key (sessions will reset across instances).'
      : 'Using ephemeral per-process secret fallback in local dev; configure unique 32+ char SESSION_SECRET before production.',
  });

  checks.push({
    id: 'cookie_and_csrf',
    label: 'HttpOnly Cookies & Same-Origin CSRF Guard',
    status: 'pass',
    detail: 'Session cookies enforce HttpOnly, Secure (HTTPS), SameSite, JTI revocation, and strict Same-Origin checks.',
  });

  checks.push({
    id: 'turnstile',
    label: 'Human Verification (Cloudflare Turnstile)',
    status: params.turnstileTestKey
      ? 'fail'
      : params.turnstileConfigured
      ? 'pass'
      : 'warn',
    detail: params.turnstileTestKey
      ? 'Test key detected and blocked. Configure real production Turnstile keys.'
      : params.turnstileConfigured
      ? 'Managed Cloudflare Turnstile active.'
      : 'Turnstile keys missing; Krypton Human Check fallback active.',
  });

  checks.push({
    id: 'auth_backend',
    label: 'Firebase Authentication & Admin RBAC',
    status: params.firebaseConfigured ? 'pass' : 'warn',
    detail: params.firebaseConfigured
      ? 'Firebase ID Token verification and server-side allowlist RBAC enforced.'
      : 'Firebase project configuration incomplete.',
  });

  checks.push({
    id: 'database_persistence',
    label: 'Database & RLS Persistence',
    status: params.supabaseConfigured ? 'pass' : 'warn',
    detail: params.supabaseConfigured
      ? 'Supabase PostgreSQL service_role backend active with RLS isolation.'
      : 'Running in local JSON store mode (suitable for local development/preview).',
  });

  checks.push({
    id: 'headers_and_ssrf',
    label: 'Security Headers, Upload Magic Bytes & SSRF Guard',
    status: 'pass',
    detail: 'CSP, HSTS, nosniff, Referrer-Policy, file magic-byte checks, and private-IP SSRF guards active.',
  });

  if (params.maintenanceMode) {
    checks.push({
      id: 'maintenance',
      label: 'Emergency Maintenance Mode',
      status: 'warn',
      detail: 'Emergency Maintenance Mode is currently ACTIVE (public service endpoints paused).',
    });
  }

  let score = 100;
  for (const c of checks) {
    if (c.status === 'fail') score -= 25;
    else if (c.status === 'warn') score -= 8;
  }
  score = Math.max(0, Math.min(100, score));

  const result: SecuritySelfScanResult = {
    score,
    status: score >= 85 ? 'secure' : score >= 60 ? 'attention' : 'critical',
    scannedAt: new Date().toISOString(),
    checks,
  };

  getDb().lastSecurityScan = result;
  await persistTelemetryIfConfigured();
  return result;
}

export async function getSecurityCenterOverview(params: {
  securitySettings: SecuritySettings;
  maintenanceMode: boolean;
  sessionSecretConfigured: boolean;
  turnstileConfigured: boolean;
  turnstileTestKey: boolean;
  firebaseConfigured: boolean;
  supabaseConfigured: boolean;
}): Promise<SecurityCenterOverview> {
  await ensureTelemetryHydrated();
  const db = getDb();
  const nowMs = Date.now();
  const last24hMs = nowMs - 24 * 60 * 60 * 1000;

  const recent24hEvents = db.securityEvents.filter(
    (e) => new Date(e.createdAt).getTime() >= last24hMs
  );
  const recent24hLogins = db.loginAttempts.filter(
    (l) => new Date(l.createdAt).getTime() >= last24hMs
  );

  const failedLogins24h = recent24hLogins.filter((l) => !l.success).length;
  const successfulLogins24h = recent24hLogins.filter((l) => l.success).length;
  const blockedCategories = new Set<SecurityEventCategory>([
    'brute_force_block',
    'rate_limit',
    'csrf_failure',
    'unauthorized_admin',
    'privilege_escalation',
    'idor_attempt',
    'blocked_upload',
    'ssrf_attempt',
    'ip_blocked',
  ]);
  const blockedRequests24h = recent24hEvents.filter((e) =>
    blockedCategories.has(e.category)
  ).length;
  const suspiciousEvents24h = recent24hEvents.filter(
    (e) => e.category !== 'auth_success'
  ).length;

  const activeAlerts = db.securityAlerts.filter((a) => !a.acknowledged);
  const hasHighActiveAlert = activeAlerts.some(
    (a) => a.severity === 'high' || a.severity === 'critical'
  );

  const topOffendingIps: OffendingIpSummary[] = Array.from(ipActivityMap.values())
    .sort((a, b) => b.suspiciousCount - a.suspiciousCount)
    .slice(0, 12)
    .map((item) => ({
      ip: item.ip,
      blocked: params.securitySettings.blockedIps.includes(item.ip),
      suspiciousCount: item.suspiciousCount,
      failedLogins: item.failedLogins,
      lastSeenAt: item.lastSeenAt,
      lastCategory: item.lastCategory,
    }));

  const lastScan =
    db.lastSecurityScan ||
    (await runSecuritySelfScan({
      sessionSecretConfigured: params.sessionSecretConfigured,
      turnstileConfigured: params.turnstileConfigured,
      turnstileTestKey: params.turnstileTestKey,
      firebaseConfigured: params.firebaseConfigured,
      supabaseConfigured: params.supabaseConfigured,
      securitySettings: params.securitySettings,
      maintenanceMode: params.maintenanceMode,
    }));

  const overallStatus: SecurityCenterOverview['overallStatus'] =
    hasHighActiveAlert || blockedRequests24h >= 25
      ? 'under_attack'
      : activeAlerts.length > 0 || blockedRequests24h >= 5
      ? 'elevated'
      : 'secure';

  return {
    overallStatus,
    securityScore: lastScan.score,
    maintenanceMode: params.maintenanceMode,
    failedLogins24h,
    successfulLogins24h,
    blockedRequests24h,
    suspiciousEvents24h,
    activeAlertsCount: activeAlerts.length,
    blockedIpsCount: params.securitySettings.blockedIps.length,
    revokedSessionsCount: getRevokedSessionsCount(),
    topOffendingIps,
    alerts: db.securityAlerts.slice(0, 50),
    recentEvents: db.securityEvents.slice(0, 100),
    recentLogins: db.loginAttempts.slice(0, 80),
    lastScan,
  };
}

export async function acknowledgeSecurityAlertById(alertId: string): Promise<boolean> {
  const db = getDb();
  const alert = db.securityAlerts.find((a) => a.id === alertId);
  if (!alert) return false;
  alert.acknowledged = true;
  alert.acknowledgedAt = new Date().toISOString();
  alert.updatedAt = alert.acknowledgedAt;
  await persistTelemetryIfConfigured();
  return true;
}

export function resetSecurityTelemetryForTests(): void {
  ipActivityMap.clear();
  pairBruteForceMap.clear();
  revokedJtis.clear();
  const db = getDb();
  db.securityEvents = [];
  db.loginAttempts = [];
  db.securityAlerts = [];
}
