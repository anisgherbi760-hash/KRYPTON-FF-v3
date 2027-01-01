import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { NextFunction, Request, Response } from 'express';
import type {
  AdminPermission,
  AdminRole,
  AuthUser,
} from '../src/types/krypton.ts';
import {
  ALL_ADMIN_PERMISSIONS,
  DEFAULT_ROLE_PERMISSIONS,
  getDb,
  isDesignatedAdminEmail,
  normalizeAdminPermissions,
  saveDb,
  type StoredAdminAllowlistRecord,
  type StoredUserRecord,
} from './store.ts';
import {
  findAdminAllowlistByEmailFromSupabase,
  isSupabaseConfigured,
  lookupUserByIdInSupabase,
  upsertAdminAllowlistInSupabase,
  type SupabaseLookupErrorCode,
} from './supabase.ts';
import {
  isTokenJtiRevoked,
  recordSecurityEvent,
} from './security.ts';
import { isAccountVpnBanned } from './vpn-account-bans.ts';

export const USER_SESSION_COOKIE = 'krypton_session';

export function isProductionRuntime(): boolean {
  return Boolean(
    process.env.NODE_ENV === 'production' ||
      process.env.VERCEL ||
      process.env.NETLIFY
  );
}

const KNOWN_PLACEHOLDER_SECRET_FRAGMENTS = [
  'krypton_default_session_secret_change_in_production',
  'change_in_production',
  'change-in-production',
  'default_session_secret',
  'default_secret',
  'replace_with_',
  'your_session_secret',
  'your_secret_here',
  'changeme',
];

export function isWeakOrPlaceholderSessionSecret(raw: string | undefined): boolean {
  const configured = raw?.trim() || '';
  if (configured.length < 32) return true;
  const lower = configured.toLowerCase();
  if (KNOWN_PLACEHOLDER_SECRET_FRAGMENTS.some((frag) => lower.includes(frag))) {
    return true;
  }
  const uniqueChars = new Set(configured).size;
  if (uniqueChars < 8) {
    return true;
  }
  if (/^(?:0123456789|1234567890|abcdefghij|qwertyuiop)/i.test(configured) && uniqueChars <= 10) {
    return true;
  }
  return false;
}

export function isSessionSecretConfigured(): boolean {
  return !isWeakOrPlaceholderSessionSecret(process.env.SESSION_SECRET);
}

let warnedWeakSessionSecret = false;
let persistentFileSecret: string | null = null;
const ephemeralProcessSecret = crypto.randomBytes(32).toString('hex');

function getOrGeneratePersistentDiskSecret(): string {
  if (persistentFileSecret) return persistentFileSecret;
  try {
    const secretPath = path.join(process.cwd(), 'data', '.session-secret');
    if (fs.existsSync(secretPath)) {
      const read = fs.readFileSync(secretPath, 'utf8').trim();
      if (read && read.length >= 32 && !isWeakOrPlaceholderSessionSecret(read)) {
        persistentFileSecret = read;
        return persistentFileSecret;
      }
    }
    const newSecret = crypto.randomBytes(32).toString('hex');
    const dataDir = path.join(process.cwd(), 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    fs.writeFileSync(secretPath, newSecret, { encoding: 'utf8', mode: 0o600 });
    persistentFileSecret = newSecret;
    return persistentFileSecret;
  } catch {
    return ephemeralProcessSecret;
  }
}

export function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && !isWeakOrPlaceholderSessionSecret(configured)) {
    return configured;
  }
  const diskSecret = getOrGeneratePersistentDiskSecret();
  if (!warnedWeakSessionSecret) {
    warnedWeakSessionSecret = true;
    const reason = !configured
      ? 'missing'
      : configured.length < 32
      ? 'shorter than 32 characters'
      : 'weak or known placeholder value';
    const logger = isProductionRuntime() ? console.error : console.warn;
    logger(
      `[auth] SESSION_SECRET is ${reason}. Using persistent local cryptographic key (data/.session-secret) — configure a unique random 32+ char SESSION_SECRET in environment variables.`
    );
  }
  return diskSecret;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export interface TokenPayload {
  sub: string;
  role: 'user' | 'admin';
  email: string;
  tokenVersion?: number;
  jti?: string;
  typ?: 'session';
  exp: number;
}

export function signAuthToken(
  payload: Omit<TokenPayload, 'exp' | 'jti' | 'typ'>,
  expiresInSeconds = 60 * 60 * 24
): string {
  const fullPayload: TokenPayload = {
    ...payload,
    jti: crypto.randomUUID(),
    typ: 'session',
    exp: Date.now() + 1000 * expiresInSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyAuthToken(token: string): TokenPayload | null {
  const segments = token.split('.');
  if (segments.length !== 2) return null;
  const [encoded, sig] = segments;
  if (!encoded || !sig) return null;
  let expectedSig: string;
  try {
    expectedSig = crypto
      .createHmac('sha256', getSessionSecret())
      .update(encoded)
      .digest('base64url');
  } catch {
    return null;
  }

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as TokenPayload & { purpose?: string };
    if (parsed.purpose || (parsed.typ && parsed.typ !== 'session')) {
      return null;
    }
    if (!parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    if (parsed.jti && isTokenJtiRevoked(parsed.jti)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function signOAuthStateToken(
  provider: string,
  state: string,
  expiresInSeconds = 600
): string {
  const payload = {
    purpose: 'oauth_state' as const,
    provider: provider.toLowerCase(),
    state,
    jti: crypto.randomUUID(),
    exp: Date.now() + 1000 * expiresInSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyOAuthStateToken(
  token: string,
  expectedProvider: string,
  expectedState: string
): boolean {
  const segments = token.split('.');
  if (segments.length !== 2) return false;
  const [encoded, sig] = segments;
  if (!encoded || !sig) return false;
  try {
    const expectedSig = crypto
      .createHmac('sha256', getSessionSecret())
      .update(encoded)
      .digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length) return false;
    if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;

    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as { purpose?: string; provider?: string; state?: string; exp?: number };

    return Boolean(
      parsed.purpose === 'oauth_state' &&
        parsed.provider === expectedProvider.toLowerCase() &&
        parsed.state &&
        parsed.state === expectedState &&
        parsed.exp &&
        parsed.exp >= Date.now()
    );
  } catch {
    return false;
  }
}

export function parseCookieHeader(
  cookieHeader: string | undefined,
  name: string
): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const k = pair.slice(0, idx).trim();
    if (k === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

const usedPrecheckJtis = new Map<string, number>();

export function createLoginPrecheckToken(email: string): string {
  const normalized = email.trim().toLowerCase();
  const payload = {
    purpose: 'login_precheck' as const,
    email: normalized,
    jti: crypto.randomUUID(),
    exp: Date.now() + 120_000,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function consumeLoginPrecheckToken(
  token: string | undefined,
  expectedEmail: string
): boolean {
  if (!token || typeof token !== 'string') return false;
  const segments = token.trim().split('.');
  if (segments.length !== 2) return false;
  const [encoded, sig] = segments;
  if (!encoded || !sig) return false;

  try {
    const expectedSig = crypto
      .createHmac('sha256', getSessionSecret())
      .update(encoded)
      .digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length) return false;
    if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;

    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as { purpose?: string; email?: string; jti?: string; exp?: number };

    const now = Date.now();
    if (
      parsed.purpose !== 'login_precheck' ||
      !parsed.jti ||
      !parsed.exp ||
      parsed.exp < now ||
      parsed.email !== expectedEmail.trim().toLowerCase()
    ) {
      return false;
    }

    for (const [k, exp] of usedPrecheckJtis.entries()) {
      if (exp < now) usedPrecheckJtis.delete(k);
    }
    if (usedPrecheckJtis.has(parsed.jti)) {
      return false;
    }
    usedPrecheckJtis.set(parsed.jti, parsed.exp);
    return true;
  } catch {
    return false;
  }
}

function getCookieSameSiteDirective(req: Request, cookieName?: string): string {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const isHttps = req.secure || forwardedProto === 'https';
  if (!isHttps) {
    return 'SameSite=Lax';
  }
  const explicit = process.env.COOKIE_SAMESITE?.trim().toLowerCase();
  if (cookieName === 'krypton_dev_gate') {
    return 'SameSite=None; Secure; Partitioned';
  }
  if (explicit === 'none' || cookieName === 'krypton_oauth_state' || req.originalUrl?.includes('/oauth/')) {
    return 'SameSite=None; Secure';
  }
  return 'SameSite=Lax; Secure';
}

export function setSessionCookie(
  req: Request,
  res: Response,
  cookieName: string,
  token: string,
  maxAgeSeconds = 60 * 60 * 24
): void {
  const attrs = [
    `${cookieName}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSeconds}`,
    getCookieSameSiteDirective(req, cookieName),
  ];
  res.append('Set-Cookie', attrs.join('; '));
}

export function clearSessionCookie(
  req: Request,
  res: Response,
  cookieName: string
): void {
  const attrs = [
    `${cookieName}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    getCookieSameSiteDirective(req, cookieName),
  ];
  res.append('Set-Cookie', attrs.join('; '));
}

export function getTrustedOrigins(req?: Request): Set<string> {
  const trusted = new Set<string>();
  const envOrigins = [
    process.env.APP_URL,
    process.env.URL,
    process.env.DEPLOY_PRIME_URL,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
    process.env.VERCEL_BRANCH_URL
      ? `https://${process.env.VERCEL_BRANCH_URL}`
      : undefined,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined,
    ...(process.env.ALLOWED_ORIGINS?.split(',') || []),
  ];
  for (const candidate of envOrigins) {
    const trimmed = candidate?.trim();
    if (!trimmed || trimmed === 'MY_APP_URL') continue;
    try {
      trusted.add(new URL(trimmed).origin);
    } catch {
      // ignore invalid URL
    }
  }
  if (req && process.env.NODE_ENV !== 'production') {
    const host = (req.headers.host || '').toString().split(',')[0].trim();
    const proto =
      (req.headers['x-forwarded-proto'] as string | undefined)
        ?.split(',')[0]
        ?.trim() || (req.secure ? 'https' : 'http');
    if (host) {
      trusted.add(`${proto}://${host}`);
    }
  }
  return trusted;
}

export function verifySameOriginForCookieMutation(req: Request): boolean {
  if (
    req.method === 'GET' ||
    req.method === 'HEAD' ||
    req.method === 'OPTIONS'
  ) {
    return true;
  }
  const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  if (secFetchSite === 'same-origin') {
    return true;
  }
  if (secFetchSite === 'cross-site') {
    return false;
  }
  const origin = req.headers.origin;
  if (!origin) return false;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '')
    .toString()
    .split(',')[0]
    .trim();
  try {
    const parsedOrigin = new URL(origin);
    if (host && parsedOrigin.host === host) return true;
    return getTrustedOrigins(req).has(parsedOrigin.origin);
  } catch {
    return false;
  }
}

export interface ResolvedAdminAccess {
  allowlistId: string;
  adminRole: AdminRole;
  permissions: AdminPermission[];
}

declare global {
  namespace Express {
    interface Request {
      auth?: TokenPayload;
      userRecord?: StoredUserRecord;
      adminAccess?: ResolvedAdminAccess | null;
    }
  }
}

export type AuthenticatedRequest = Request;

export function extractUserToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return parseCookieHeader(req.headers.cookie, USER_SESSION_COOKIE);
}

export async function findAllowlistByEmail(
  email: string
): Promise<StoredAdminAllowlistRecord | null> {
  const norm = email.trim().toLowerCase();
  if (!norm) return null;
  let entry: StoredAdminAllowlistRecord | null = null;
  if (isSupabaseConfigured()) {
    entry = await findAdminAllowlistByEmailFromSupabase(norm);
  } else {
    entry = getDb().adminAllowlist.find((a) => a.email === norm) || null;
  }
  if (entry && entry.invitedByEmail === 'system-env' && !isDesignatedAdminEmail(norm)) {
    entry = null;
  }
  if (!entry && isDesignatedAdminEmail(norm)) {
    const now = new Date().toISOString();
    entry = {
      id: `owner-auto-${crypto.randomUUID()}`,
      email: norm,
      adminRole: 'super_admin',
      permissions: [...ALL_ADMIN_PERMISSIONS],
      inviteStatus: 'active',
      accountStatus: 'active',
      invitedByEmail: 'system-env',
      addedAt: now,
      acceptedAt: now,
      lastLoginAt: now,
      inviteTokenHash: null,
      inviteExpiresAt: null,
    };
    if (isSupabaseConfigured()) {
      await upsertAdminAllowlistInSupabase(entry).catch(() => {});
    } else {
      getDb().adminAllowlist.unshift(entry);
      saveDb();
    }
  }
  return entry;
}

export async function activatePendingAdminInviteForVerifiedUser(
  user: StoredUserRecord,
  markLogin = false
): Promise<ResolvedAdminAccess | null> {
  if (!user.emailVerified || user.status === 'suspended') {
    return null;
  }
  const entry = await findAllowlistByEmail(user.email);
  if (!entry) return null;
  if (entry.inviteStatus === 'revoked' || entry.accountStatus === 'suspended') {
    return null;
  }

  const now = new Date().toISOString();
  let changed = false;

  // Activate pending invite automatically once user verifies their email
  if (entry.inviteStatus === 'pending_invite') {
    const notExpired =
      !entry.inviteExpiresAt ||
      new Date(entry.inviteExpiresAt).getTime() >= Date.now();
    if (!notExpired) {
      return null;
    }
    entry.inviteStatus = 'active';
    entry.acceptedAt = now;
    entry.inviteTokenHash = null;
    entry.inviteExpiresAt = null;
    changed = true;
  }

  if (markLogin) {
    entry.lastLoginAt = now;
    changed = true;
  }

  if (changed) {
    if (isSupabaseConfigured()) {
      await upsertAdminAllowlistInSupabase(entry).catch(() => {});
    } else {
      saveDb();
    }
  }

  const normalizedPerms = normalizeAdminPermissions(entry.permissions);
  const permissions =
    entry.adminRole === 'super_admin'
      ? [...ALL_ADMIN_PERMISSIONS]
      : normalizedPerms.length > 0
      ? normalizedPerms
      : DEFAULT_ROLE_PERMISSIONS[entry.adminRole];

  return {
    allowlistId: entry.id,
    adminRole: entry.adminRole,
    permissions,
  };
}

export async function resolveLiveAdminAccess(
  user: StoredUserRecord
): Promise<ResolvedAdminAccess | null> {
  if (!user.emailVerified || user.status === 'suspended') {
    return null;
  }
  const entry = await findAllowlistByEmail(user.email);
  if (!entry) return null;
  if (entry.inviteStatus !== 'active' || entry.accountStatus !== 'active') {
    return null;
  }
  const normalizedPerms = normalizeAdminPermissions(entry.permissions);
  const permissions =
    entry.adminRole === 'super_admin'
      ? [...ALL_ADMIN_PERMISSIONS]
      : normalizedPerms.length > 0
      ? normalizedPerms
      : DEFAULT_ROLE_PERMISSIONS[entry.adminRole];
  return {
    allowlistId: entry.id,
    adminRole: entry.adminRole,
    permissions,
  };
}

export async function buildPublicUserWithAccess(
  user: StoredUserRecord,
  knownAdminAccess?: ResolvedAdminAccess | null
): Promise<AuthUser> {
  const adminAccess =
    knownAdminAccess !== undefined
      ? knownAdminAccess
      : await resolveLiveAdminAccess(user);
  let meta: {
    avatarUrl?: string | null;
    previousAvatarUrl?: string | null;
    bio?: string;
    bannerUrl?: string | null;
    previousBannerUrl?: string | null;
    profileBackground?: AuthUser['profileBackground'];
    profileTheme?: AuthUser['profileTheme'];
    privacy?: AuthUser['privacy'];
    favorites?: AuthUser['favorites'];
  } = {};
  let assignedInitialBanner: string | null = null;
  try {
    const { assignInitialBannerIfMissing, getUserProfileMeta } = await import('./adminAnalytics.ts');
    meta = await getUserProfileMeta(user.id);
    if (!meta.bannerUrl) {
      assignedInitialBanner = await assignInitialBannerIfMissing(user.id).catch(() => null);
    }
  } catch {
    meta = {};
  }
  const resolvedAvatarUrl =
    meta.avatarUrl !== undefined ? meta.avatarUrl : user.avatarUrl ?? null;
  const resolvedPreviousAvatarUrl =
    meta.previousAvatarUrl !== undefined
      ? meta.previousAvatarUrl
      : user.previousAvatarUrl ?? null;
  const resolvedBannerUrl =
    typeof meta.bannerUrl === 'string' && meta.bannerUrl.trim()
      ? meta.bannerUrl
      : assignedInitialBanner || null;
  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName || user.username,
    email: user.email,
    phone: user.phone,
    favoriteUid: user.favoriteUid,
    avatarUrl: resolvedAvatarUrl,
    previousAvatarUrl: resolvedPreviousAvatarUrl,
    bio: typeof meta.bio === 'string' ? meta.bio : '',
    bannerUrl: resolvedBannerUrl,
    previousBannerUrl: meta.previousBannerUrl ?? null,
    profileBackground: meta.profileBackground || 'obsidian_grid',
    profileTheme: meta.profileTheme || 'cyber_cyan',
    privacy: {
      showUid: meta.privacy?.showUid !== false,
      showActivity: meta.privacy?.showActivity !== false,
      showFavorites: meta.privacy?.showFavorites !== false,
    },
    favorites: Array.isArray(meta.favorites) ? meta.favorites : [],
    preferredLanguage: user.preferredLanguage || 'ar',
    preferredTheme: user.preferredTheme || undefined,
    emailVerified: user.emailVerified,
    status: user.status || 'active',
    role: adminAccess ? 'admin' : 'user',
    adminRole: adminAccess ? adminAccess.adminRole : null,
    adminPermissions: adminAccess ? adminAccess.permissions : [],
    authProvider: user.authProvider,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt ?? null,
  };
}

export async function resolveLiveUserBySub(
  sub: string
): Promise<
  | { ok: true; user: StoredUserRecord | null }
  | { ok: false; code?: SupabaseLookupErrorCode; error: string }
> {
  if (!sub) return { ok: true, user: null };
  if (isSupabaseConfigured()) {
    return lookupUserByIdInSupabase(sub);
  }
  return { ok: true, user: getDb().users.find((u) => u.id === sub) || null };
}

export async function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractUserToken(req);
    if (token) {
      const verified = verifyAuthToken(token);
      if (verified && verified.sub) {
        const lookup = await resolveLiveUserBySub(verified.sub);
        const userRecord = lookup.ok ? lookup.user : null;
        const tokenVerMatches =
          (verified.tokenVersion ?? 1) === (userRecord?.tokenVersion ?? 1);
        if (
          userRecord &&
          userRecord.status !== 'suspended' &&
          tokenVerMatches
        ) {
          req.auth = verified;
          req.userRecord = userRecord;
          const access = await resolveLiveAdminAccess(userRecord);
          if (access) req.adminAccess = access;
        }
      }
    }
  } catch {
    // ignore invalid optional auth
  }
  next();
}

async function authenticateRequest(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
  unauthorizedStatus: 401 | 403
): Promise<void> {
  const token = extractUserToken(req);
  if (!token) {
    if (unauthorizedStatus === 403) {
      void recordSecurityEvent({
        category: 'unauthorized_admin',
        severity: 'medium',
        message: `Unauthenticated request to protected admin resource (${req.method} ${req.originalUrl})`,
        ip: req.ip || req.socket.remoteAddress,
        method: req.method,
        path: req.originalUrl,
      });
    }
    res.status(unauthorizedStatus).json({
      error:
        unauthorizedStatus === 403
          ? 'غير مصرح لك بالوصول إلى لوحة تحكم الإدارة.'
          : 'يجب تسجيل الدخول أولاً.',
    });
    return;
  }
  const usesBearer = Boolean(req.headers.authorization?.startsWith('Bearer '));
  if (!usesBearer && !verifySameOriginForCookieMutation(req)) {
    void recordSecurityEvent({
      category: 'csrf_failure',
      severity: 'high',
      message: `Blocked cookie mutation with invalid or missing Origin (${req.method} ${req.originalUrl})`,
      ip: req.ip || req.socket.remoteAddress,
      method: req.method,
      path: req.originalUrl,
    });
    res.status(403).json({ error: 'فشل التحقق من مصدر الطلب (CSRF).' });
    return;
  }
  const verified = verifyAuthToken(token);
  if (!verified || !verified.sub) {
    void recordSecurityEvent({
      category: 'session_revoked',
      severity: 'low',
      message: `Rejected invalid, expired, or revoked session token on ${req.originalUrl}`,
      ip: req.ip || req.socket.remoteAddress,
      method: req.method,
      path: req.originalUrl,
    });
    res.status(unauthorizedStatus).json({
      error:
        unauthorizedStatus === 403
          ? 'غير مصرح لك بالوصول إلى لوحة تحكم الإدارة.'
          : 'انتهت صلاحية الجلسة أو الرمز غير صالح.',
    });
    return;
  }
  const lookup = await resolveLiveUserBySub(verified.sub);
  if (!lookup.ok) {
    const isSchemaMissing = lookup.code === 'SCHEMA_MISSING_TABLE';
    res.status(503).json({
      error: isSchemaMissing
        ? 'جدول المستخدمين (public.users) غير مهيأ بعد في قاعدة البيانات. يرجى تشغيل ملف الترحيل في Supabase SQL Editor.'
        : 'تعذّر التحقق من الجلسة بسبب خطأ في الاتصال بقاعدة البيانات.',
      code: lookup.code || 'DATABASE_UNAVAILABLE',
    });
    return;
  }
  const userRecord = lookup.user;
  if (!userRecord) {
    res.status(unauthorizedStatus).json({
      error:
        unauthorizedStatus === 403
          ? 'غير مصرح لك بالوصول إلى لوحة تحكم الإدارة.'
          : 'الحساب غير موجود أو انتهت الجلسة.',
    });
    return;
  }
  const adminAccess = await resolveLiveAdminAccess(userRecord);
  if (!adminAccess) {
    const banState = await isAccountVpnBanned(userRecord.id, { bypassCache: true }).catch(() => ({
      banned: false,
      record: null,
    }));
    if (banState.banned) {
      res.status(403).json({
        ok: false,
        banned: true,
        blocked: true,
        errorCode: 'ACCOUNT_BANNED',
        error: 'YOU ARE BANNED',
        banReason: banState.record?.banReason || 'تم حظر هذا الحساب لمخالفة سياسة الأمان.',
        bannedAt: banState.record?.bannedAt || null,
        vpnStrikes: banState.record?.strikes ?? 0,
      });
      return;
    }
  }
  if ((verified.tokenVersion ?? 1) !== (userRecord.tokenVersion ?? 1)) {
    void recordSecurityEvent({
      category: 'session_revoked',
      severity: 'medium',
      message: `Blocked stale session tokenVersion for ${userRecord.email}`,
      ip: req.ip || req.socket.remoteAddress,
      method: req.method,
      path: req.originalUrl,
      actorEmail: userRecord.email,
      userId: userRecord.id,
    });
    res.status(unauthorizedStatus).json({
      error: 'انتهت صلاحية هذه الجلسة بعد تحديث بيانات الأمان. يرجى تسجيل الدخول مجدداً.',
    });
    return;
  }
  if (userRecord.status === 'suspended') {
    res.status(403).json({
      error: 'تم تعليق هذا الحساب مؤقتاً من قبل الإدارة.',
    });
    return;
  }
  if (!userRecord.emailVerified) {
    res.status(403).json({
      requiresEmailVerification: true,
      error: 'يجب تأكيد بريدك الإلكتروني أولاً للوصول إلى هذا القسم.',
    });
    return;
  }
  req.auth = verified;
  req.userRecord = userRecord;
  if (adminAccess) {
    req.adminAccess = adminAccess;
  }
  next();
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  await authenticateRequest(req, res, next, 401);
}

export async function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  await authenticateRequest(
    req,
    res,
    async () => {
      if (!req.userRecord || !req.userRecord.emailVerified) {
        res.status(403).json({
          error: 'يتطلب الوصول الإداري بريداً إلكترونياً مؤكداً.',
        });
        return;
      }
      const adminAccess =
        req.adminAccess ?? (await resolveLiveAdminAccess(req.userRecord));
      if (!adminAccess) {
        void recordSecurityEvent({
          category: 'unauthorized_admin',
          severity: 'high',
          message: `Non-admin user ${req.userRecord.email} attempted to access admin endpoint ${req.originalUrl}`,
          ip: req.ip || req.socket.remoteAddress,
          method: req.method,
          path: req.originalUrl,
          actorEmail: req.userRecord.email,
          userId: req.userRecord.id,
        });
        res.status(403).json({
          error: 'صلاحيات الإدارة غير متوفرة أو تم سحبها لهذا الحساب.',
        });
        return;
      }
      req.adminAccess = adminAccess;
      next();
    },
    401
  );
}

export async function requireSuperAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  await requireAdmin(req, res, () => {
    if (req.adminAccess?.adminRole !== 'super_admin') {
      res.status(403).json({
        error: 'هذا الإجراء مقتصر على Super Admin فقط.',
      });
      return;
    }
    next();
  });
}

export function requirePermission(permission: AdminPermission) {
  return async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    await requireAdmin(req, res, () => {
      const access = req.adminAccess;
      if (!access) {
        res.status(403).json({ error: 'صلاحيات الإدارة مطلوبة.' });
        return;
      }
      if (
        access.adminRole === 'super_admin' ||
        access.permissions.includes(permission)
      ) {
        next();
        return;
      }
      res.status(403).json({
        error: `ليست لديك الصلاحية المطلوبة (${permission}) لتنفيذ هذا الإجراء.`,
      });
    });
  };
}

