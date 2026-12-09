import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { getDb, saveDb } from './store.ts';

export const SINGLE_ADMIN_ID = 'admin-single';
export const USER_SESSION_COOKIE = 'krypton_session';
export const ADMIN_SESSION_COOKIE = 'krypton_admin_session';

export function isProductionRuntime(): boolean {
  return Boolean(
    process.env.NODE_ENV === 'production' ||
      process.env.VERCEL ||
      process.env.NETLIFY
  );
}

export function isSessionSecretConfigured(): boolean {
  const configured = process.env.SESSION_SECRET?.trim();
  return Boolean(configured && configured.length >= 32);
}

export function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 32) {
    return configured;
  }
  if (isProductionRuntime()) {
    throw new Error(
      'SESSION_SECRET environment variable (32+ random characters) is strictly required in production.'
    );
  }
  return 'krypton-ff-local-dev-secret-32-chars-minimum-only!';
}

export function getSingleAdminEmail(): string {
  return process.env.ADMIN_EMAIL?.trim().toLowerCase() || 'admin@krypton-ff.dz';
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export interface TokenPayload {
  sub: string;
  role: 'user' | 'admin';
  email: string;
  tokenVersion?: number;
  exp: number;
}

export function signAuthToken(
  payload: Omit<TokenPayload, 'exp'>,
  expiresInSeconds = 60 * 60 * 24 * 7
): string {
  const fullPayload: TokenPayload = {
    ...payload,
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
    ) as TokenPayload;
    if (!parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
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

function getCookieSameSiteDirective(req: Request): string {
  const isHttps =
    req.secure || req.headers['x-forwarded-proto'] === 'https';
  if (!isHttps) {
    return 'SameSite=Lax';
  }
  const explicit = process.env.COOKIE_SAMESITE?.trim().toLowerCase();
  if (explicit === 'none') return 'SameSite=None; Secure; Partitioned';
  return 'SameSite=Lax; Secure';
}

export function setSessionCookie(
  req: Request,
  res: Response,
  cookieName: string,
  token: string,
  maxAgeSeconds = 60 * 60 * 24 * 7
): void {
  const attrs = [
    `${cookieName}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSeconds}`,
    getCookieSameSiteDirective(req),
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
    getCookieSameSiteDirective(req),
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

function verifySameOriginForCookieMutation(req: Request): boolean {
  if (
    req.method === 'GET' ||
    req.method === 'HEAD' ||
    req.method === 'OPTIONS'
  ) {
    return true;
  }
  const secFetchSite = req.headers['sec-fetch-site'];
  if (secFetchSite === 'same-origin' || secFetchSite === 'same-site') {
    return true;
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

export interface AuthenticatedRequest extends Request {
  auth?: TokenPayload;
  adminAuth?: TokenPayload;
}

function extractUserToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return parseCookieHeader(req.headers.cookie, USER_SESSION_COOKIE);
}

function extractAdminToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return parseCookieHeader(req.headers.cookie, ADMIN_SESSION_COOKIE);
}

export function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  const token = extractUserToken(req);
  if (token) {
    const verified = verifyAuthToken(token);
    if (verified && verified.role === 'user') {
      req.auth = verified;
    }
  }
  next();
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const usesBearer = Boolean(req.headers.authorization?.startsWith('Bearer '));
  if (!usesBearer && !verifySameOriginForCookieMutation(req)) {
    res.status(403).json({ error: 'فشل التحقق من مصدر الطلب (CSRF).' });
    return;
  }
  const token = extractUserToken(req);
  if (!token) {
    res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
    return;
  }
  const verified = verifyAuthToken(token);
  if (!verified) {
    res.status(401).json({ error: 'انتهت صلاحية الجلسة أو الرمز غير صالح.' });
    return;
  }
  req.auth = verified;
  next();
}

export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const usesBearer = Boolean(req.headers.authorization?.startsWith('Bearer '));
  if (!usesBearer && !verifySameOriginForCookieMutation(req)) {
    res.status(403).json({ error: 'فشل التحقق من مصدر طلب الإدارة (CSRF).' });
    return;
  }
  const token = extractAdminToken(req);
  if (!token) {
    res.status(401).json({ error: 'يتطلب تسجيل دخول الإدارة أولاً.' });
    return;
  }
  const verified = verifyAuthToken(token);
  if (
    !verified ||
    verified.role !== 'admin' ||
    verified.sub !== SINGLE_ADMIN_ID
  ) {
    res.status(403).json({ error: 'صلاحيات المدير الوحيد مطلوبة.' });
    return;
  }
  req.adminAuth = verified;
  req.auth = verified;
  next();
}

export function isAdminEnvConfigured(): boolean {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  return Boolean(envPass && envPass.length >= 12);
}

export function isAdminClaimed(): boolean {
  if (isProductionRuntime()) {
    return isAdminEnvConfigured();
  }
  const db = getDb();
  return isAdminEnvConfigured() || Boolean(db.adminPasswordHash);
}

export function verifyAdminPasscode(candidate: string): boolean {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass && envPass.length >= 12) {
    const a = crypto.createHash('sha256').update(candidate).digest();
    const b = crypto.createHash('sha256').update(envPass).digest();
    return crypto.timingSafeEqual(a, b);
  }
  if (isProductionRuntime()) {
    return false;
  }
  const db = getDb();
  if (!db.adminPasswordHash) return false;
  return verifyPassword(candidate, db.adminPasswordHash);
}

export function claimInitialAdminPasscode(passcode: string): boolean {
  if (isProductionRuntime()) {
    return false;
  }
  if (passcode.length < 12) return false;
  const db = getDb();
  if (isAdminEnvConfigured() || db.adminPasswordHash) {
    return false;
  }
  db.adminPasswordHash = hashPassword(passcode);
  saveDb();
  return true;
}
