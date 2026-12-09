import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import {
  buildComplaintAutoReply,
  generateKryptonAiReply,
  isAiAssistantConfigured,
} from './server/ai.ts';
import {
  ADMIN_SESSION_COOKIE,
  claimInitialAdminPasscode,
  clearSessionCookie,
  getSingleAdminEmail,
  getTrustedOrigins,
  hashPassword,
  isAdminClaimed,
  isAdminEnvConfigured,
  isProductionRuntime,
  isSessionSecretConfigured,
  optionalAuth,
  requireAdmin,
  requireAuth,
  setSessionCookie,
  signAuthToken,
  SINGLE_ADMIN_ID,
  USER_SESSION_COOKIE,
  verifyAdminPasscode,
  verifyAuthToken,
  verifyPassword,
  type AuthenticatedRequest,
  type TokenPayload,
} from './server/auth.ts';
import {
  isFreeFireApiConfigured,
  lookupFreeFireAccount,
  fetchActiveProviderImage,
  testActiveProviderConnection,
} from './server/freefire.ts';
import {
  hashToken,
  secureTokenCompare,
  sendEmailWithResend,
} from './server/mailer.ts';
import { createRateLimiter } from './server/rateLimit.ts';
import {
  DEFAULT_PACKAGES,
  getDb,
  getEnvProviderConfig,
  getProofsDir,
  saveDb,
  toPublicProviderConfig,
  type StoredUserRecord,
} from './server/store.ts';
import {
  checkSupabaseHealth,
  countVerifiedUsersFromSupabase,
  createOrderInSupabase,
  createUserInSupabase,
  downloadProofFromSupabaseStorage,
  fetchActivePackagesFromSupabase,
  fetchAllPackagesFromSupabase,
  findActiveOrderByReferenceInSupabase,
  findAiConversationBySessionInSupabase,
  findComplaintByIdInSupabase,
  findOrderByCodeInSupabase,
  findOrderByIdInSupabase,
  findUserByEmailFromSupabase,
  findUserByIdFromSupabase,
  getAiSettingsFromSupabase,
  isSupabaseConfigured,
  listAiConversationsFromSupabase,
  listAllComplaintsInSupabase,
  listAllOrdersInSupabase,
  listComplaintsByUserInSupabase,
  listNotificationsByUserInSupabase,
  listOrdersByUserInSupabase,
  listRecentCheckLogsFromSupabase,
  markNotificationsReadInSupabase,
  persistAiConversationToSupabase,
  persistAppSettingToSupabase,
  persistCheckLogToSupabase,
  persistComplaintToSupabase,
  persistNotificationToSupabase,
  seedMissingPackagesInSupabase,
  updateOrderStatusInSupabase,
  updateUserInSupabase,
  uploadProofToSupabaseStorage,
  upsertOAuthUserInSupabase,
  upsertPackageInSupabase,
} from './server/supabase.ts';
import {
  createServerHumanChallenge,
  getTurnstileSiteKey,
  isTurnstileConfigured,
  verifyHumanCaptcha,
} from './server/turnstile.ts';
import type {
  AdminOverviewData,
  AuthUser,
  Complaint,
  DiamondPackage,
  PublicAppConfig,
  TopUpOrder,
  UserNotification,
} from './src/types/krypton.ts';

const PORT = Number(process.env.PORT) || 3000;

const authLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 20,
  keyPrefix: 'auth',
});

const orderLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 15,
  keyPrefix: 'order',
});

const aiLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 25,
  keyPrefix: 'ai',
});

const accountCheckLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 25,
  keyPrefix: 'ff-check',
});

const challengeLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 30,
  keyPrefix: 'krypton-challenge',
});

const trackLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 40,
  keyPrefix: 'order-track',
});

const RegionSchema = z.enum(['ME', 'EU', 'BR', 'IND', 'SG', 'ID', 'TH']);

const CaptchaFieldsSchema = {
  turnstileToken: z.string().optional(),
  challengeToken: z.string().optional(),
  challengeAnswer: z.string().optional(),
};

const AccountCheckSchema = z.object({
  uid: z
    .string()
    .trim()
    .regex(/^\d{6,12}$/, 'معرف Free Fire UID يجب أن يتكوّن من 6 إلى 12 رقماً.'),
  region: RegionSchema.default('ME'),
  ...CaptchaFieldsSchema,
});

const CreateOrderSchema = z.object({
  playerUid: z
    .string()
    .trim()
    .regex(/^\d{6,12}$/, 'معرف Free Fire UID يجب أن يتكوّن من 6 إلى 12 رقماً.'),
  region: RegionSchema.default('ME'),
  packageId: z.string().trim().min(2).max(40),
  paymentMethod: z.literal('flexy_ooredoo'),
  paymentReference: z
    .string()
    .trim()
    .min(4, 'يرجى إدخال مرجع الدفع أو رمز رسالة Flexy Ooredoo.')
    .max(100),
  customerPhone: z
    .string()
    .trim()
    .regex(
      /^(\+?213|0)(5|6|7)\d{8}$/,
      'أدخل رقم هاتف جزائري صحيح (05 / 06 / 07...).'
    ),
  proofImageBase64: z.string().max(3_200_000).optional(),
});

const ComplaintCreateSchema = z.object({
  category: z.enum([
    'payment_verification',
    'diamond_delivery',
    'account_checker',
    'account_access',
    'other',
  ]),
  title: z.string().trim().min(4, 'عنوان الشكوى قصير جداً.').max(120),
  details: z.string().trim().min(10, 'تفاصيل الشكوى قصيرة جداً.').max(2000),
  orderCode: z.string().trim().max(32).optional(),
});

const ComplaintMessageSchema = z.object({
  body: z.string().trim().min(2, 'نص الرسالة قصير جداً.').max(1500),
});

const AdminComplaintReplySchema = z.object({
  reply: z.string().trim().min(2).max(2000),
  status: z.enum(['in_progress', 'replied', 'closed']).optional(),
});

const AdminComplaintStatusSchema = z.object({
  status: z.enum(['new', 'in_progress', 'replied', 'closed']),
});

const AdminAiSettingsSchema = z.object({
  autoReplyEnabled: z.boolean().optional(),
  autoReplyTemplate: z.string().trim().min(10).max(600).optional(),
});

const AiChatSchema = z.object({
  sessionId: z.string().trim().min(4).max(80).optional(),
  message: z.string().trim().min(1).max(1200),
});

const RegisterSchema = z.object({
  username: z.string().trim().min(3, 'اسم المستخدم قصير جداً.').max(32),
  email: z.string().trim().email('البريد الإلكتروني غير صالح.').max(120),
  phone: z
    .string()
    .trim()
    .regex(
      /^(\+?213|0)(5|6|7)\d{8}$/,
      'أدخل رقم هاتف جزائري صحيح (05/06/07...).'
    ),
  favoriteUid: z
    .string()
    .trim()
    .regex(/^\d{6,12}$/, 'معرف UID المفضل يجب أن يكون من 6 إلى 12 رقماً.')
    .optional()
    .or(z.literal('')),
  password: z
    .string()
    .min(8, 'كلمة المرور يجب أن تتكوّن من 8 أحرف على الأقل.')
    .max(100),
  ...CaptchaFieldsSchema,
});

const LoginSchema = z.object({
  email: z.string().trim().email('البريد الإلكتروني غير صالح.'),
  password: z.string().min(1, 'كلمة المرور مطلوبة.').max(100),
  ...CaptchaFieldsSchema,
});

const EmailOnlySchema = z.object({
  email: z.string().trim().email('البريد الإلكتروني غير صالح.'),
  ...CaptchaFieldsSchema,
});

const VerifyEmailSchema = z.object({
  email: z.string().trim().email('البريد الإلكتروني غير صالح.'),
  token: z.string().trim().min(6, 'رمز التحقق غير صالح.').max(128),
});

const ResetPasswordSchema = z.object({
  email: z.string().trim().email('البريد الإلكتروني غير صالح.'),
  token: z.string().trim().min(6, 'رمز الاستعادة غير صالح.').max(128),
  newPassword: z
    .string()
    .min(8, 'كلمة المرور الجديدة يجب أن لا تقل عن 8 أحرف.')
    .max(100),
});

const AdminPasscodeSchema = z.object({
  passcode: z.string().min(12, 'رمز مرور الإدارة يجب أن لا يقل عن 12 حرفاً.').max(100),
});

const UpdateOrderStatusSchema = z.object({
  status: z.enum(['awaiting_verification', 'completed', 'rejected']),
  adminNote: z.string().trim().max(240).optional(),
});

const CreatePackageSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(
      /^[a-z0-9-]{3,40}$/,
      'معرّف الباقة يجب أن يتكوّن من 3 إلى 40 حرفاً إنجليزياً صغيراً أو أرقاماً أو شرطة.'
    ),
  name: z.string().trim().min(2).max(80),
  category: z.enum(['diamonds', 'membership', 'pass']).default('diamonds'),
  diamonds: z.number().int().min(1).max(100000),
  bonusDiamonds: z.number().int().min(0).max(50000).default(0),
  priceDzd: z.number().int().min(50).max(500000),
  deliveryEta: z
    .string()
    .trim()
    .min(3)
    .max(80)
    .default('Manual Verification (5–15 min)'),
  popular: z.boolean().optional(),
  active: z.boolean().default(true),
});

const UpdatePackageSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  category: z.enum(['diamonds', 'membership', 'pass']).optional(),
  diamonds: z.number().int().min(1).max(100000).optional(),
  bonusDiamonds: z.number().int().min(0).max(50000).optional(),
  priceDzd: z.number().int().min(50).max(500000).optional(),
  deliveryEta: z.string().trim().min(3).max(80).optional(),
  popular: z.boolean().optional(),
  active: z.boolean().optional(),
});

function toPublicUser(user: StoredUserRecord): AuthUser {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    phone: user.phone,
    favoriteUid: user.favoriteUid,
    emailVerified: user.emailVerified,
    role: 'user',
    authProvider: user.authProvider,
    createdAt: user.createdAt,
  };
}

function getClientIp(req: express.Request): string | undefined {
  return req.ip || req.socket.remoteAddress || undefined;
}

function getAppBaseUrl(req: express.Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && configured !== 'MY_APP_URL') {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // ignore invalid APP_URL
    }
  }

  const host = (req.headers['x-forwarded-host'] || req.headers.host || '')
    .toString()
    .split(',')[0]
    .trim();
  const trusted = getTrustedOrigins(req);

  if (process.env.NETLIFY) {
    if (host && trusted.has(`https://${host}`)) {
      return `https://${host}`;
    }
    const netlifyUrl =
      process.env.DEPLOY_PRIME_URL?.trim() || process.env.URL?.trim();
    if (netlifyUrl) {
      return netlifyUrl.replace(/\/+$/, '');
    }
  }

  if (process.env.VERCEL) {
    if (host && trusted.has(`https://${host}`)) {
      return `https://${host}`;
    }
    if (
      process.env.VERCEL_ENV === 'production' &&
      process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
    ) {
      return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`;
    }
    if (process.env.VERCEL_URL?.trim()) {
      return `https://${process.env.VERCEL_URL.trim()}`;
    }
  }

  const proto =
    (req.headers['x-forwarded-proto'] as string | undefined)
      ?.split(',')[0]
      ?.trim() || (req.secure ? 'https' : 'http');

  return `${proto}://${host || `localhost:${PORT}`}`;
}

async function resolveAuthenticatedUser(
  auth: TokenPayload | undefined
): Promise<AuthUser | null> {
  if (!auth || auth.role !== 'user' || !auth.sub) return null;

  if (isSupabaseConfigured()) {
    const supaUser = await findUserByIdFromSupabase(auth.sub);
    if (supaUser) {
      return toPublicUser(supaUser);
    }
    return null;
  }

  const db = getDb();
  const local = db.users.find((u) => u.id === auth.sub);
  return local ? toPublicUser(local) : null;
}

function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

function isTikTokOAuthConfigured(): boolean {
  return Boolean(
    process.env.TIKTOK_CLIENT_KEY?.trim() &&
      process.env.TIKTOK_CLIENT_SECRET?.trim()
  );
}

function renderOAuthPopupResultHtml(params: {
  ok: boolean;
  provider: 'google' | 'tiktok';
  error?: string;
}): string {
  const payload = JSON.stringify({
    type: params.ok ? 'OAUTH_AUTH_SUCCESS' : 'OAUTH_AUTH_ERROR',
    provider: params.provider,
    error: params.error,
  })
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>KRYPTON FF OAuth</title></head>
<body style="background:#090D12;color:#F8FAFC;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
  <div style="text-align:center;padding:24px;">
    <p>${
      params.ok
        ? 'تم تسجيل الدخول بنجاح. جاري العودة إلى KRYPTON FF...'
        : 'تعذّر تسجيل الدخول. يمكنك إغلاق هذه النافذة.'
    }</p>
  </div>
  <script>
    (function() {
      var data = ${payload};
      if (window.opener) {
        try {
          window.opener.postMessage(data, window.location.origin);
        } catch (e) {}
      }
      window.close();
    })();
  </script>
</body>
</html>`;
}

function validateMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (mimeType === 'image/png') {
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
  if (mimeType === 'image/jpeg') {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }
  if (mimeType === 'image/webp') {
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
  return false;
}

function parseAndValidateProofImage(
  orderCode: string,
  dataUrl: string
): { fileName: string; buffer: Buffer; mimeType: string } | null {
  const match = dataUrl.match(
    /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/
  );
  if (!match) return null;
  const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const ext =
    mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.byteLength > 2 * 1024 * 1024) {
    return null;
  }
  if (!validateMagicBytes(buffer, mimeType)) {
    return null;
  }
  const safeName = `${orderCode}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
  return { fileName: safeName, buffer, mimeType };
}

function saveLocalProofFile(fileName: string, buffer: Buffer): void {
  if (isProductionRuntime()) return;
  const proofsDir = path.resolve(getProofsDir());
  const targetPath = path.resolve(proofsDir, fileName);
  if (!targetPath.startsWith(proofsDir + path.sep)) return;
  fs.writeFileSync(targetPath, buffer);
}

async function resolveActivePackagesList(): Promise<DiamondPackage[]> {
  if (isSupabaseConfigured()) {
    const res = await fetchActivePackagesFromSupabase();
    if (res.ok && res.packages.length > 0) {
      return res.packages;
    }
    if (res.ok && res.packages.length === 0) {
      await seedMissingPackagesInSupabase(DEFAULT_PACKAGES).catch(() => {});
    }
  } else {
    const localActive = getDb().packages.filter((p) => p.active);
    if (localActive.length > 0) return localActive;
  }
  return DEFAULT_PACKAGES.filter((p) => p.active);
}

export function getFlexyOoredooNumber(): string {
  const raw =
    process.env.FLEXY_OOREDOO_NUMBER ||
    process.env.VITE_FLEXY_OOREDOO_NUMBER ||
    '';
  return raw.trim().replace(/^["']|["']$/g, '').trim();
}

export async function createApp(
  options: { enableFrontend?: boolean } = {}
): Promise<express.Express> {
  const app = express();
  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=()'
    );
    next();
  });
  app.use(express.json({ limit: '4mb' }));

  // Explicit CORS & Trusted Origin headers for /api/*
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      const trusted = getTrustedOrigins(req);
      let allowed = trusted.has(origin);
      if (!allowed) {
        try {
          const parsed = new URL(origin);
          if (
            parsed.protocol === 'capacitor:' ||
            (parsed.protocol === 'https:' && parsed.hostname === 'localhost')
          ) {
            allowed = true;
          } else if (
            !isProductionRuntime() &&
            (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
          ) {
            allowed = true;
          }
        } catch {
          allowed = false;
        }
      }
      if (allowed) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Vary', 'Origin');
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization'
        );
        res.setHeader(
          'Access-Control-Allow-Methods',
          'GET, POST, PATCH, PUT, DELETE, OPTIONS'
        );
      }
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      time: new Date().toISOString(),
    });
  });

  // Public runtime configuration (no secrets, authoritative FLEXY_OOREDOO_NUMBER from env)
  app.get('/api/config/public', (_req, res) => {
    const config: PublicAppConfig = {
      paymentMethod: 'flexy_ooredoo',
      flexyOoredooNumber: getFlexyOoredooNumber(),
      verificationMode: 'manual',
      turnstileMode: isTurnstileConfigured() ? 'cloudflare' : 'server-challenge',
      turnstileSiteKey: getTurnstileSiteKey(),
      supabaseEnabled: isSupabaseConfigured(),
      freeFireApiConfigured: isFreeFireApiConfigured(),
      googleOAuthConfigured: isGoogleOAuthConfigured(),
      tiktokOAuthConfigured: isTikTokOAuthConfigured(),
      aiAssistantConfigured: isAiAssistantConfigured(),
    };
    res.json(config);
  });

  // Dedicated public Flexy Ooredoo display configuration endpoint
  app.get('/api/config/flexy', (_req, res) => {
    res.json({
      paymentMethod: 'flexy_ooredoo',
      flexyOoredooNumber: getFlexyOoredooNumber(),
    });
  });

  // Stateless HMAC-signed KRYPTON HUMAN CHECK challenge endpoint (rate-limited)
  app.get('/api/auth/challenge', challengeLimiter, (_req, res) => {
    try {
      res.json({ challenge: createServerHumanChallenge() });
    } catch (err) {
      res.status(503).json({
        error:
          err instanceof Error
            ? err.message
            : 'تعذّر إنشاء تحدي التحقق البشري على الخادم.',
      });
    }
  });

  // Public diamond packages catalog (always returns non-empty list, never 500)
  app.get('/api/packages', async (_req, res) => {
    const staticFallback = DEFAULT_PACKAGES.filter((p) => p.active);

    try {
      if (isSupabaseConfigured()) {
        const supaRes = await fetchActivePackagesFromSupabase();
        if (supaRes.ok && supaRes.packages.length > 0) {
          res.json({
            packages: supaRes.packages,
            source: 'supabase',
            fallbackUsed: false,
          });
          return;
        }
        if (supaRes.ok && supaRes.packages.length === 0) {
          void seedMissingPackagesInSupabase(DEFAULT_PACKAGES).catch(() => {});
        }
        res.json({
          packages: staticFallback,
          source: 'fallback',
          fallbackUsed: true,
          dbError: supaRes.ok ? 'جدول الباقات فارغ في قاعدة البيانات.' : supaRes.error,
        });
        return;
      }

      const localActive = (getDb().packages || []).filter((p) => p.active);
      res.json({
        packages: localActive.length > 0 ? localActive : staticFallback,
        source: 'local-store',
        fallbackUsed: false,
      });
    } catch (err) {
      res.json({
        packages: staticFallback,
        source: 'fallback',
        fallbackUsed: true,
        dbError: err instanceof Error ? err.message : 'Package query fallback.',
      });
    }
  });

  // Real Account Information Checker (strictly connects to authorized Free Fire API + enforces captcha & rate limit)
  const handleFreeFireAccountCheck = async (
    req: express.Request,
    res: express.Response
  ) => {
    const parsed = AccountCheckSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error:
          parsed.error.issues[0]?.message ?? 'معرف UID أو السيرفر غير صالح.',
      });
      return;
    }

    const captcha = await verifyHumanCaptcha({
      turnstileToken: parsed.data.turnstileToken,
      challengeToken: parsed.data.challengeToken,
      challengeAnswer: parsed.data.challengeAnswer,
      remoteIp: getClientIp(req),
    });
    if (!captcha.ok) {
      res.status(400).json({ error: captcha.error });
      return;
    }

    const { uid, region } = parsed.data;
    const result = await lookupFreeFireAccount(uid, region);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    const profile = result.profile;
    const logEntry = {
      id: crypto.randomUUID(),
      uid: profile.uid,
      region: profile.region,
      nickname: profile.nickname,
      level: profile.level,
      checkedAt: profile.checkedAt,
    };

    if (isSupabaseConfigured()) {
      await persistCheckLogToSupabase(logEntry).catch(() => {});
    } else {
      const db = getDb();
      db.checkLogs.unshift(logEntry);
      if (db.checkLogs.length > 50) {
        db.checkLogs.length = 50;
      }
      saveDb();
    }

    res.json({ profile });
  };

  app.post(
    '/api/freefire/check-account',
    accountCheckLimiter,
    handleFreeFireAccountCheck
  );
  app.post('/api/account/check', accountCheckLimiter, handleFreeFireAccountCheck);

  app.get('/api/account/recent', requireAdmin, async (_req, res) => {
    if (isSupabaseConfigured()) {
      const recent = await listRecentCheckLogsFromSupabase(6);
      res.json({ recent });
      return;
    }
    const db = getDb();
    res.json({
      recent: db.checkLogs.slice(0, 6),
    });
  });

  // Safe image proxy for Free Fire avatars, banners & item icons via active provider
  app.get('/api/freefire/image', async (req, res) => {
    const kindParam =
      req.query.kind === 'avatar' || req.query.kind === 'banner'
        ? req.query.kind
        : undefined;
    const uidParam =
      typeof req.query.uid === 'string' ? req.query.uid.trim() : undefined;
    const itemIdParam =
      typeof req.query.itemID === 'string' ? req.query.itemID.trim() : undefined;

    const result = await fetchActiveProviderImage({
      kind: kindParam,
      uid: uidParam,
      itemID: itemIdParam,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Cache-Control', result.cacheControl);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(result.buffer);
  });

  // Protected proof image retrieval for single admin only
  app.get('/api/proofs/:fileName', requireAdmin, async (req, res) => {
    const rawName = path.basename(String(req.params.fileName || ''));
    if (!/^[A-Za-z0-9_-]+\.(png|jpg|webp)$/.test(rawName)) {
      res.status(400).json({ error: 'اسم ملف الإثبات غير صالح.' });
      return;
    }

    if (isSupabaseConfigured()) {
      const fromSupa = await downloadProofFromSupabaseStorage(rawName);
      if (fromSupa) {
        res.setHeader('Content-Type', fromSupa.contentType);
        res.setHeader('Cache-Control', 'private, max-age=300');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.send(fromSupa.buffer);
        return;
      }
    }

    if (!isProductionRuntime()) {
      const proofsDir = getProofsDir();
      const resolved = path.resolve(proofsDir, rawName);
      if (resolved.startsWith(proofsDir + path.sep) && fs.existsSync(resolved)) {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.sendFile(resolved);
        return;
      }
    }

    res.status(404).json({ error: 'ملف إثبات الدفع غير موجود.' });
  });

  // Flexy Ooredoo Manual Verification Order Creation
  app.post(
    '/api/orders',
    orderLimiter,
    optionalAuth,
    async (req: AuthenticatedRequest, res) => {
      const parsed = CreateOrderSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'بيانات الطلب غير صالحة.',
        });
        return;
      }

      const activePackages = await resolveActivePackagesList();
      const pkg = activePackages.find((p) => p.id === parsed.data.packageId);
      if (!pkg) {
        res
          .status(404)
          .json({ error: 'باقة جواهر Free Fire المختارة غير متاحة حالياً.' });
        return;
      }

      const refTrimmed = parsed.data.paymentReference.trim();
      if (isSupabaseConfigured()) {
        const dupRefOrder = await findActiveOrderByReferenceInSupabase(refTrimmed);
        if (dupRefOrder) {
          res.status(409).json({
            error: `مرجع الدفع "${refTrimmed}" تم إرساله مسبقاً (${dupRefOrder.orderCode}).`,
          });
          return;
        }
      } else {
        const db = getDb();
        const refNorm = refTrimmed.toLowerCase();
        const dupRefOrder = db.orders.find(
          (o) =>
            o.status !== 'rejected' &&
            o.paymentReference.trim().toLowerCase() === refNorm
        );
        if (dupRefOrder) {
          res.status(409).json({
            error: `مرجع الدفع "${refTrimmed}" تم إرساله مسبقاً (${dupRefOrder.orderCode}).`,
          });
          return;
        }
        const nowMs = Date.now();
        const rapidDupOrder = db.orders.find(
          (o) =>
            o.status !== 'rejected' &&
            o.playerUid === parsed.data.playerUid &&
            o.packageId === pkg.id &&
            o.customerPhone === parsed.data.customerPhone &&
            nowMs - new Date(o.createdAt).getTime() < 60_000
        );
        if (rapidDupOrder) {
          res.status(409).json({
            error: `تم رصد طلب مكرر (${rapidDupOrder.orderCode}). يرجى الانتظار 60 ثانية أو استخدام مرجع دفع جديد.`,
          });
          return;
        }
      }

      let playerNickname = `UID-${parsed.data.playerUid}`;
      if (isFreeFireApiConfigured()) {
        const lookup = await lookupFreeFireAccount(
          parsed.data.playerUid,
          parsed.data.region
        );
        if (!lookup.ok && lookup.status === 404) {
          res.status(404).json({ error: lookup.error });
          return;
        } else if (lookup.ok) {
          playerNickname = lookup.profile.nickname;
        }
      }

      const orderCode = `KFF-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const now = new Date().toISOString();

      let proofFileName: string | undefined;
      let proofUrl: string | undefined;

      if (parsed.data.proofImageBase64) {
        const parsedProof = parseAndValidateProofImage(
          orderCode,
          parsed.data.proofImageBase64
        );
        if (!parsedProof) {
          res.status(400).json({
            error:
              'إثبات الدفع يجب أن يكون صورة PNG أو JPEG أو WEBP صالحة وأقل من 2MB.',
          });
          return;
        }
        proofFileName = parsedProof.fileName;

        if (isSupabaseConfigured()) {
          const supaUrl = await uploadProofToSupabaseStorage(
            parsedProof.fileName,
            parsedProof.buffer,
            parsedProof.mimeType
          );
          if (!supaUrl) {
            res.status(502).json({
              error:
                'تعذّر رفع صورة إثبات الدفع إلى Supabase Storage. تأكد من تهيئة حاوية payment-proofs.',
            });
            return;
          }
          proofUrl = supaUrl;
        } else {
          saveLocalProofFile(parsedProof.fileName, parsedProof.buffer);
          proofUrl = `/api/proofs/${parsedProof.fileName}`;
        }
      }

      const order: TopUpOrder = {
        id: crypto.randomUUID(),
        orderCode,
        userId: req.auth?.role === 'user' ? req.auth.sub : null,
        playerUid: parsed.data.playerUid,
        playerNickname,
        region: parsed.data.region,
        packageId: pkg.id,
        packageName: pkg.name,
        totalDiamonds: pkg.diamonds + pkg.bonusDiamonds,
        amountDzd: pkg.priceDzd,
        paymentMethod: 'flexy_ooredoo',
        paymentReference: refTrimmed,
        proofFileName,
        proofUrl,
        customerPhone: parsed.data.customerPhone,
        status: 'awaiting_verification',
        createdAt: now,
        updatedAt: now,
      };

      if (isSupabaseConfigured()) {
        const created = await createOrderInSupabase(order);
        if (!created.ok) {
          res.status(created.conflict ? 409 : 500).json({
            error: created.error,
          });
          return;
        }
        res.status(201).json({ order: created.order });
        return;
      }

      const db = getDb();
      db.orders.unshift(order);
      saveDb();
      res.status(201).json({ order });
    }
  );

  // Track order by code
  app.get('/api/orders/track/:orderCode', trackLimiter, async (req, res) => {
    const rawCode = String(req.params.orderCode ?? '').trim().toUpperCase();
    if (!/^KFF-[A-F0-9]{6}$/.test(rawCode)) {
      res
        .status(400)
        .json({ error: 'كود الطلب يجب أن يكون بالصيغة KFF-XXXXXX.' });
      return;
    }

    const order = isSupabaseConfigured()
      ? await findOrderByCodeInSupabase(rawCode)
      : getDb().orders.find((o) => o.orderCode === rawCode) || null;

    if (!order) {
      res.status(404).json({ error: 'لم يتم العثور على الطلب.' });
      return;
    }

    res.json({
      order: {
        orderCode: order.orderCode,
        playerUid: order.playerUid,
        playerNickname: order.playerNickname,
        region: order.region,
        packageId: order.packageId,
        packageName: order.packageName,
        totalDiamonds: order.totalDiamonds,
        amountDzd: order.amountDzd,
        paymentMethod: order.paymentMethod,
        status: order.status,
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
        verifiedByAdminAt: order.verifiedByAdminAt,
      },
    });
  });

  // Authenticated user's own orders
  app.get('/api/orders/my', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!req.auth?.sub) {
      res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
      return;
    }
    if (isSupabaseConfigured()) {
      const orders = await listOrdersByUserInSupabase(req.auth.sub);
      res.json({ orders });
      return;
    }
    const userOrders = getDb().orders.filter((o) => o.userId === req.auth?.sub);
    res.json({ orders: userOrders });
  });

  // ==================================================
  // GOOGLE & TIKTOK OAUTH POPUP FLOWS
  // ==================================================
  app.get('/api/auth/oauth/google/url', (req, res) => {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    if (!clientId || !process.env.GOOGLE_CLIENT_SECRET?.trim()) {
      res.status(503).json({
        error:
          'تسجيل الدخول عبر Google OAuth غير مفعّل على الخادم (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).',
      });
      return;
    }
    const redirectUri = `${getAppBaseUrl(req)}/api/auth/oauth/google/callback`;
    const stateToken = signAuthToken({
      sub: `oauth-google:${crypto.randomBytes(8).toString('hex')}`,
      role: 'user',
      email: 'oauth-state@krypton-ff.dz',
    });
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      access_type: 'offline',
      prompt: 'select_account',
      state: stateToken,
    });
    res.json({
      url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    });
  });

  app.get(
    ['/api/auth/oauth/google/callback', '/api/auth/oauth/google/callback/'],
    async (req, res) => {
      const code = String(req.query.code || '');
      const state = String(req.query.state || '');
      if (!code || !verifyAuthToken(state)) {
        res
          .status(400)
          .send(
            renderOAuthPopupResultHtml({
              ok: false,
              provider: 'google',
              error: 'بيانات استجابة OAuth غير صالحة.',
            })
          );
        return;
      }

      const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
      const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
      if (!clientId || !clientSecret) {
        res
          .status(503)
          .send(
            renderOAuthPopupResultHtml({
              ok: false,
              provider: 'google',
              error: 'Google OAuth غير مهيأ.',
            })
          );
        return;
      }

      try {
        const redirectUri = `${getAppBaseUrl(req)}/api/auth/oauth/google/callback`;
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            code,
            client_id: clientId,
            client_secret: clientSecret,
            redirect_uri: redirectUri,
            grant_type: 'authorization_code',
          }),
        });
        const tokenData = (await tokenRes.json()) as { access_token?: string };
        if (!tokenRes.ok || !tokenData.access_token) {
          throw new Error('فشل تبادل رمز Google OAuth.');
        }

        const profileRes = await fetch(
          'https://www.googleapis.com/oauth2/v2/userinfo',
          {
            headers: {
              Authorization: `Bearer ${tokenData.access_token}`,
            },
          }
        );
        const profile = (await profileRes.json()) as {
          email?: string;
          name?: string;
        };
        if (!profile.email) {
          throw new Error('البريد الإلكتروني مفقود من حساب Google.');
        }

        const emailNorm = profile.email.toLowerCase();
        if (emailNorm === getSingleAdminEmail()) {
          throw new Error('لا يمكن استخدام بريد الإدارة لتسجيل دخول المستخدمين.');
        }

        const username = (profile.name || emailNorm.split('@')[0]).slice(0, 32);
        const randomHash = hashPassword(crypto.randomBytes(24).toString('hex'));

        let resolvedUser: StoredUserRecord;
        if (isSupabaseConfigured()) {
          const upserted = await upsertOAuthUserInSupabase({
            id: crypto.randomUUID(),
            email: emailNorm,
            username,
            authProvider: 'google',
            passwordHash: randomHash,
          });
          if (!upserted.ok) throw new Error(upserted.error);
          resolvedUser = upserted.user;
        } else {
          const db = getDb();
          let user = db.users.find((u) => u.email === emailNorm);
          if (!user) {
            user = {
              id: crypto.randomUUID(),
              username,
              email: emailNorm,
              phone: '0550000000',
              role: 'user',
              passwordHash: randomHash,
              emailVerified: true,
              verificationToken: null,
              verificationExpiresAt: null,
              resetToken: null,
              resetExpiresAt: null,
              authProvider: 'google',
              createdAt: new Date().toISOString(),
            };
            db.users.push(user);
          } else {
            user.emailVerified = true;
          }
          saveDb();
          resolvedUser = user;
        }

        const sessionToken = signAuthToken({
          sub: resolvedUser.id,
          role: 'user',
          email: resolvedUser.email,
        });
        setSessionCookie(req, res, USER_SESSION_COOKIE, sessionToken);
        res.send(renderOAuthPopupResultHtml({ ok: true, provider: 'google' }));
      } catch (err) {
        res.status(400).send(
          renderOAuthPopupResultHtml({
            ok: false,
            provider: 'google',
            error: err instanceof Error ? err.message : 'خطأ في Google OAuth',
          })
        );
      }
    }
  );

  app.get('/api/auth/oauth/tiktok/url', (req, res) => {
    const clientKey = process.env.TIKTOK_CLIENT_KEY?.trim();
    if (!clientKey || !process.env.TIKTOK_CLIENT_SECRET?.trim()) {
      res.status(503).json({
        error:
          'تسجيل الدخول عبر TikTok OAuth غير مفعّل على الخادم (TIKTOK_CLIENT_KEY / TIKTOK_CLIENT_SECRET).',
      });
      return;
    }
    const redirectUri = `${getAppBaseUrl(req)}/api/auth/oauth/tiktok/callback`;
    const stateToken = signAuthToken({
      sub: `oauth-tiktok:${crypto.randomBytes(8).toString('hex')}`,
      role: 'user',
      email: 'oauth-state@krypton-ff.dz',
    });
    const params = new URLSearchParams({
      client_key: clientKey,
      response_type: 'code',
      scope: 'user.info.basic',
      redirect_uri: redirectUri,
      state: stateToken,
    });
    res.json({
      url: `https://www.tiktok.com/v2/auth/authorize/?${params.toString()}`,
    });
  });

  app.get(
    ['/api/auth/oauth/tiktok/callback', '/api/auth/oauth/tiktok/callback/'],
    async (req, res) => {
      const code = String(req.query.code || '');
      const state = String(req.query.state || '');
      if (!code || !verifyAuthToken(state)) {
        res
          .status(400)
          .send(
            renderOAuthPopupResultHtml({
              ok: false,
              provider: 'tiktok',
              error: 'بيانات استجابة TikTok OAuth غير صالحة.',
            })
          );
        return;
      }

      const clientKey = process.env.TIKTOK_CLIENT_KEY?.trim();
      const clientSecret = process.env.TIKTOK_CLIENT_SECRET?.trim();
      if (!clientKey || !clientSecret) {
        res
          .status(503)
          .send(
            renderOAuthPopupResultHtml({
              ok: false,
              provider: 'tiktok',
              error: 'TikTok OAuth غير مهيأ.',
            })
          );
        return;
      }

      try {
        const redirectUri = `${getAppBaseUrl(req)}/api/auth/oauth/tiktok/callback`;
        const tokenRes = await fetch(
          'https://open.tiktokapis.com/v2/oauth/token/',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
              client_key: clientKey,
              client_secret: clientSecret,
              code,
              grant_type: 'authorization_code',
              redirect_uri: redirectUri,
            }),
          }
        );
        const tokenData = (await tokenRes.json()) as {
          access_token?: string;
          open_id?: string;
        };
        if (!tokenRes.ok || !tokenData.access_token || !tokenData.open_id) {
          throw new Error('فشل تبادل رمز TikTok OAuth.');
        }

        let displayName = `TT_${tokenData.open_id.slice(0, 8)}`;
        const userInfoRes = await fetch(
          'https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name',
          {
            headers: {
              Authorization: `Bearer ${tokenData.access_token}`,
            },
          }
        );
        if (userInfoRes.ok) {
          const infoJson = (await userInfoRes.json()) as {
            data?: { user?: { display_name?: string } };
          };
          if (infoJson.data?.user?.display_name) {
            displayName = infoJson.data.user.display_name.slice(0, 32);
          }
        }

        const syntheticEmail =
          `${tokenData.open_id}@tiktok.krypton-ff.dz`.toLowerCase();
        const randomHash = hashPassword(crypto.randomBytes(24).toString('hex'));

        let resolvedUser: StoredUserRecord;
        if (isSupabaseConfigured()) {
          const upserted = await upsertOAuthUserInSupabase({
            id: crypto.randomUUID(),
            email: syntheticEmail,
            username: displayName,
            authProvider: 'tiktok',
            passwordHash: randomHash,
          });
          if (!upserted.ok) throw new Error(upserted.error);
          resolvedUser = upserted.user;
        } else {
          const db = getDb();
          let user = db.users.find((u) => u.email === syntheticEmail);
          if (!user) {
            user = {
              id: crypto.randomUUID(),
              username: displayName,
              email: syntheticEmail,
              phone: '0550000000',
              role: 'user',
              passwordHash: randomHash,
              emailVerified: true,
              verificationToken: null,
              verificationExpiresAt: null,
              resetToken: null,
              resetExpiresAt: null,
              authProvider: 'tiktok',
              createdAt: new Date().toISOString(),
            };
            db.users.push(user);
            saveDb();
          }
          resolvedUser = user;
        }

        const sessionToken = signAuthToken({
          sub: resolvedUser.id,
          role: 'user',
          email: resolvedUser.email,
        });
        setSessionCookie(req, res, USER_SESSION_COOKIE, sessionToken);
        res.send(renderOAuthPopupResultHtml({ ok: true, provider: 'tiktok' }));
      } catch (err) {
        res.status(400).send(
          renderOAuthPopupResultHtml({
            ok: false,
            provider: 'tiktok',
            error: err instanceof Error ? err.message : 'خطأ في TikTok OAuth',
          })
        );
      }
    }
  );

  // ==================================================
  // USER AUTHENTICATION (Supabase public.users + Cookie + Bearer)
  // ==================================================
  app.post('/api/auth/register', authLimiter, async (req, res) => {
    const parsed = RegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error:
          parsed.error.issues[0]?.message ?? 'بيانات إنشاء الحساب غير صالحة.',
      });
      return;
    }

    const captcha = await verifyHumanCaptcha({
      turnstileToken: parsed.data.turnstileToken,
      challengeToken: parsed.data.challengeToken,
      challengeAnswer: parsed.data.challengeAnswer,
      remoteIp: getClientIp(req),
    });
    if (!captcha.ok) {
      res.status(400).json({ error: captcha.error });
      return;
    }

    if (isProductionRuntime() && !isSupabaseConfigured()) {
      res.status(503).json({
        error:
          'قاعدة البيانات غير مهيأة على الخادم. يرجى ضبط متغيرات Supabase.',
      });
      return;
    }

    if (!process.env.RESEND_API_KEY?.trim()) {
      res.status(503).json({
        error:
          'خدمة إرسال البريد الإلكتروني (RESEND_API_KEY) غير مفعّلة على الخادم.',
      });
      return;
    }

    const emailNorm = parsed.data.email.toLowerCase();
    if (emailNorm === getSingleAdminEmail()) {
      res.status(403).json({ error: 'هذا البريد الإلكتروني محجوز للإدارة.' });
      return;
    }

    if (isSupabaseConfigured()) {
      const existing = await findUserByEmailFromSupabase(emailNorm);
      if (existing) {
        res
          .status(409)
          .json({ error: 'يوجد حساب مسجّل بهذا البريد الإلكتروني مسبقاً.' });
        return;
      }
    } else if (getDb().users.some((u) => u.email === emailNorm)) {
      res
        .status(409)
        .json({ error: 'يوجد حساب مسجّل بهذا البريد الإلكتروني مسبقاً.' });
      return;
    }

    const rawVerificationToken = crypto.randomBytes(16).toString('hex');
    const hashedVerificationToken = hashToken(rawVerificationToken);
    const verificationExpiresAt = new Date(
      Date.now() + 1000 * 60 * 60 * 24
    ).toISOString();

    const userRecord: StoredUserRecord = {
      id: crypto.randomUUID(),
      username: parsed.data.username,
      email: emailNorm,
      phone: parsed.data.phone,
      favoriteUid: parsed.data.favoriteUid || undefined,
      role: 'user',
      passwordHash: hashPassword(parsed.data.password),
      emailVerified: false,
      verificationToken: hashedVerificationToken,
      verificationExpiresAt,
      resetToken: null,
      resetExpiresAt: null,
      authProvider: 'local',
      createdAt: new Date().toISOString(),
    };

    const emailResult = await sendEmailWithResend({
      to: emailNorm,
      subject: 'تأكيد حسابك في KRYPTON FF',
      html: `<div style="background:#090D12;color:#F8FAFC;padding:24px;font-family:sans-serif;direction:rtl;"><h2>مرحباً بك في KRYPTON FF</h2><p>رمز تأكيد بريدك الإلكتروني هو:</p><p style="font-size:20px;font-weight:bold;color:#18B982;">${rawVerificationToken}</p></div>`,
      text: `رمز تأكيد حسابك في KRYPTON FF هو: ${rawVerificationToken}`,
    });

    if (!emailResult.ok) {
      res.status(502).json({
        error: `تعذّر إرسال رمز التحقق إلى بريدك الإلكتروني: ${emailResult.error || 'خطأ في الإرسال.'}`,
      });
      return;
    }

    if (isSupabaseConfigured()) {
      const created = await createUserInSupabase(userRecord);
      if (!created.ok) {
        res.status(created.conflict ? 409 : 500).json({
          error: created.error,
        });
        return;
      }
      res.status(201).json({
        requiresEmailVerification: true,
        user: toPublicUser(created.user),
        message:
          'تم إنشاء الحساب وإرسال رمز التحقق إلى بريدك الإلكتروني.',
      });
      return;
    }

    const db = getDb();
    db.users.push(userRecord);
    saveDb();

    res.status(201).json({
      requiresEmailVerification: true,
      user: toPublicUser(userRecord),
      message: 'تم إنشاء الحساب وإرسال رمز التحقق إلى بريدك الإلكتروني.',
    });
  });

  app.post('/api/auth/verify-email', authLimiter, async (req, res) => {
    const parsed = VerifyEmailSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: 'يرجى إدخال البريد الإلكتروني ورمز التحقق بشكل صحيح.' });
      return;
    }

    if (isProductionRuntime() && !isSupabaseConfigured()) {
      res.status(503).json({
        error: 'قاعدة البيانات غير مهيأة على الخادم.',
      });
      return;
    }

    const emailNorm = parsed.data.email.toLowerCase();
    const user = isSupabaseConfigured()
      ? await findUserByEmailFromSupabase(emailNorm)
      : getDb().users.find((u) => u.email === emailNorm) || null;

    if (!user) {
      res.status(404).json({ error: 'الحساب غير موجود.' });
      return;
    }

    if (user.emailVerified) {
      const token = signAuthToken({
        sub: user.id,
        role: 'user',
        email: user.email,
      });
      setSessionCookie(req, res, USER_SESSION_COOKIE, token);
      res.json({ token, user: toPublicUser(user) });
      return;
    }

    if (
      !user.verificationToken ||
      !secureTokenCompare(parsed.data.token, user.verificationToken) ||
      !user.verificationExpiresAt ||
      new Date(user.verificationExpiresAt).getTime() < Date.now()
    ) {
      res
        .status(400)
        .json({ error: 'رمز التحقق من البريد الإلكتروني غير صالح أو منتهي الصلاحية.' });
      return;
    }

    if (isSupabaseConfigured()) {
      const updated = await updateUserInSupabase(user.id, {
        emailVerified: true,
        verificationToken: null,
        verificationExpiresAt: null,
      });
      if (!updated.ok) {
        res.status(500).json({ error: updated.error || 'تعذّر تحديث حالة التحقق.' });
        return;
      }
      user.emailVerified = true;
    } else {
      user.emailVerified = true;
      user.verificationToken = null;
      user.verificationExpiresAt = null;
      saveDb();
    }

    const token = signAuthToken({
      sub: user.id,
      role: 'user',
      email: user.email,
    });
    setSessionCookie(req, res, USER_SESSION_COOKIE, token);

    res.json({
      token,
      user: toPublicUser(user),
      message: 'تم تأكيد البريد الإلكتروني وتفعيل الجلسة بنجاح.',
    });
  });

  app.post('/api/auth/resend-verification', authLimiter, async (req, res) => {
    const parsed = EmailOnlySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'يرجى إدخال بريد إلكتروني صحيح.' });
      return;
    }

    if (!process.env.RESEND_API_KEY?.trim()) {
      res.status(503).json({
        error:
          'خدمة إرسال البريد الإلكتروني (RESEND_API_KEY) غير مفعّلة على الخادم.',
      });
      return;
    }

    const emailNorm = parsed.data.email.toLowerCase();
    const user = isSupabaseConfigured()
      ? await findUserByEmailFromSupabase(emailNorm)
      : getDb().users.find((u) => u.email === emailNorm) || null;

    if (!user) {
      res.status(404).json({ error: 'لا يوجد حساب مسجّل بهذا البريد.' });
      return;
    }
    if (user.emailVerified) {
      res.json({ message: 'هذا البريد الإلكتروني مؤكّد مسبقاً.' });
      return;
    }

    const rawToken = crypto.randomBytes(16).toString('hex');
    const hashed = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24).toISOString();

    if (isSupabaseConfigured()) {
      await updateUserInSupabase(user.id, {
        verificationToken: hashed,
        verificationExpiresAt: expiresAt,
      });
    } else {
      user.verificationToken = hashed;
      user.verificationExpiresAt = expiresAt;
      saveDb();
    }

    const mailRes = await sendEmailWithResend({
      to: emailNorm,
      subject: 'إعادة إرسال رمز تأكيد KRYPTON FF',
      html: `<div style="background:#090D12;color:#F8FAFC;padding:24px;font-family:sans-serif;direction:rtl;"><h2>تأكيد البريد الإلكتروني</h2><p>رمز التحقق الجديد هو:</p><p style="font-size:20px;font-weight:bold;color:#18B982;">${rawToken}</p></div>`,
      text: `رمز التحقق الجديد في KRYPTON FF هو: ${rawToken}`,
    });

    if (!mailRes.ok) {
      res.status(502).json({
        error: `تعذّر إعادة إرسال البريد الإلكتروني: ${mailRes.error || 'خطأ في الإرسال.'}`,
      });
      return;
    }

    res.json({
      message: 'تم إرسال رمز تحقق جديد إلى بريدك الإلكتروني.',
    });
  });

  app.post('/api/auth/login', authLimiter, async (req, res) => {
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: 'يرجى إدخال البريد الإلكتروني وكلمة المرور.' });
      return;
    }

    const captcha = await verifyHumanCaptcha({
      turnstileToken: parsed.data.turnstileToken,
      challengeToken: parsed.data.challengeToken,
      challengeAnswer: parsed.data.challengeAnswer,
      remoteIp: getClientIp(req),
    });
    if (!captcha.ok) {
      res.status(400).json({ error: captcha.error });
      return;
    }

    if (isProductionRuntime() && !isSupabaseConfigured()) {
      res.status(503).json({
        error: 'قاعدة البيانات غير مهيأة على الخادم.',
      });
      return;
    }

    const emailNorm = parsed.data.email.toLowerCase();
    const userRecord = isSupabaseConfigured()
      ? await findUserByEmailFromSupabase(emailNorm)
      : getDb().users.find((u) => u.email === emailNorm) || null;

    if (
      !userRecord ||
      !verifyPassword(parsed.data.password, userRecord.passwordHash)
    ) {
      res
        .status(401)
        .json({ error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' });
      return;
    }

    if (!userRecord.emailVerified) {
      res.status(403).json({
        error: 'البريد الإلكتروني غير مؤكد بعد. أدخل رمز التحقق أولاً.',
        requiresEmailVerification: true,
      });
      return;
    }

    const token = signAuthToken({
      sub: userRecord.id,
      role: 'user',
      email: userRecord.email,
    });
    setSessionCookie(req, res, USER_SESSION_COOKIE, token);

    res.json({
      token,
      user: toPublicUser(userRecord),
    });
  });

  app.post('/api/auth/forgot-password', authLimiter, async (req, res) => {
    const parsed = EmailOnlySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'يرجى إدخال بريد إلكتروني صحيح.' });
      return;
    }

    const captcha = await verifyHumanCaptcha({
      turnstileToken: parsed.data.turnstileToken,
      challengeToken: parsed.data.challengeToken,
      challengeAnswer: parsed.data.challengeAnswer,
      remoteIp: getClientIp(req),
    });
    if (!captcha.ok) {
      res.status(400).json({ error: captcha.error });
      return;
    }

    if (!process.env.RESEND_API_KEY?.trim()) {
      res.status(503).json({
        error:
          'خدمة إرسال البريد الإلكتروني (RESEND_API_KEY) غير مفعّلة على الخادم.',
      });
      return;
    }

    const emailNorm = parsed.data.email.toLowerCase();
    const user = isSupabaseConfigured()
      ? await findUserByEmailFromSupabase(emailNorm)
      : getDb().users.find((u) => u.email === emailNorm) || null;

    if (!user) {
      res.json({
        message: 'إذا كان البريد مسجلاً لدينا، فقد تم إرسال رمز استعادة كلمة المرور.',
      });
      return;
    }

    const rawResetToken = crypto.randomBytes(16).toString('hex');
    const hashed = hashToken(rawResetToken);
    const expiresAt = new Date(Date.now() + 1000 * 60 * 30).toISOString();

    if (isSupabaseConfigured()) {
      await updateUserInSupabase(user.id, {
        resetToken: hashed,
        resetExpiresAt: expiresAt,
      });
    } else {
      user.resetToken = hashed;
      user.resetExpiresAt = expiresAt;
      saveDb();
    }

    await sendEmailWithResend({
      to: emailNorm,
      subject: 'استعادة كلمة مرور KRYPTON FF',
      html: `<div style="background:#090D12;color:#F8FAFC;padding:24px;font-family:sans-serif;direction:rtl;"><h2>استعادة كلمة المرور</h2><p>رمز إعادة تعيين كلمة المرور هو:</p><p style="font-size:20px;font-weight:bold;color:#22D3EE;">${rawResetToken}</p></div>`,
      text: `رمز إعادة تعيين كلمة مرور KRYPTON FF هو: ${rawResetToken}`,
    }).catch(() => {});

    res.json({
      message: 'إذا كان البريد مسجلاً لدينا، فقد تم إرسال رمز استعادة كلمة المرور.',
    });
  });

  app.post('/api/auth/reset-password', authLimiter, async (req, res) => {
    const parsed = ResetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error:
          parsed.error.issues[0]?.message ??
          'يرجى إدخال البريد ورمز الاستعادة وكلمة المرور الجديدة (8 أحرف على الأقل).',
      });
      return;
    }

    const emailNorm = parsed.data.email.toLowerCase();
    const user = isSupabaseConfigured()
      ? await findUserByEmailFromSupabase(emailNorm)
      : getDb().users.find((u) => u.email === emailNorm) || null;

    if (
      !user ||
      !user.resetToken ||
      !secureTokenCompare(parsed.data.token, user.resetToken) ||
      !user.resetExpiresAt ||
      new Date(user.resetExpiresAt).getTime() < Date.now()
    ) {
      res
        .status(400)
        .json({ error: 'رمز استعادة كلمة المرور غير صالح أو منتهي الصلاحية.' });
      return;
    }

    const nextHash = hashPassword(parsed.data.newPassword);
    if (isSupabaseConfigured()) {
      const updated = await updateUserInSupabase(user.id, {
        passwordHash: nextHash,
        resetToken: null,
        resetExpiresAt: null,
        emailVerified: true,
      });
      if (!updated.ok) {
        res.status(500).json({ error: updated.error || 'تعذّر تحديث كلمة المرور.' });
        return;
      }
    } else {
      user.passwordHash = nextHash;
      user.resetToken = null;
      user.resetExpiresAt = null;
      user.emailVerified = true;
      saveDb();
    }

    res.json({
      message: 'تم تحديث كلمة المرور بنجاح. يمكنك تسجيل الدخول الآن.',
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(req, res, USER_SESSION_COOKIE);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (req.auth?.role === 'admin' && req.auth.sub === SINGLE_ADMIN_ID) {
      res.json({
        user: {
          id: SINGLE_ADMIN_ID,
          username: 'KRYPTON Single Admin',
          email: getSingleAdminEmail(),
          phone: '0550000000',
          emailVerified: true,
          role: 'admin',
          authProvider: 'local',
          createdAt: new Date().toISOString(),
        } satisfies AuthUser,
      });
      return;
    }

    const user = await resolveAuthenticatedUser(req.auth);
    if (user) {
      res.json({ user });
      return;
    }

    res.status(404).json({ error: 'المستخدم غير موجود.' });
  });

  // ==================================================
  // USER COMPLAINTS & NOTIFICATIONS SYSTEM
  // ==================================================
  app.post('/api/complaints', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (req.auth?.role !== 'user') {
      res.status(403).json({ error: 'يتطلب تسجيل دخول حساب مستخدم لتقديم شكوى.' });
      return;
    }
    const parsed = ComplaintCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'بيانات الشكوى غير صالحة.',
      });
      return;
    }

    const user = await resolveAuthenticatedUser(req.auth);
    if (!user) {
      res.status(404).json({ error: 'الحساب غير موجود.' });
      return;
    }

    const aiSettings = isSupabaseConfigured()
      ? await getAiSettingsFromSupabase()
      : getDb().aiSettings;

    const now = new Date().toISOString();
    const complaintCode = `CMP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const complaint: Complaint = {
      id: crypto.randomUUID(),
      complaintCode,
      userId: user.id,
      userEmail: user.email,
      userName: user.username,
      category: parsed.data.category,
      title: parsed.data.title,
      details: parsed.data.details,
      orderCode: parsed.data.orderCode || undefined,
      status: 'new',
      aiAutoReplied: false,
      escalatedToAdmin: true,
      unreadByUser: false,
      messages: [
        {
          id: crypto.randomUUID(),
          senderRole: 'user',
          senderName: user.username,
          body: parsed.data.details,
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    if (aiSettings.autoReplyEnabled) {
      const autoReplyText = buildComplaintAutoReply(
        complaint,
        aiSettings.autoReplyTemplate
      );
      complaint.messages.push({
        id: crypto.randomUUID(),
        senderRole: 'ai',
        senderName: 'KRYPTON AI',
        body: autoReplyText,
        createdAt: new Date(Date.now() + 250).toISOString(),
      });
      complaint.aiAutoReplied = true;
    }

    if (isSupabaseConfigured()) {
      await persistComplaintToSupabase(complaint);
    } else {
      const db = getDb();
      db.complaints.unshift(complaint);
      saveDb();
    }

    res.status(201).json({ complaint });
  });

  app.get('/api/complaints/my', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!req.auth?.sub) {
      res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
      return;
    }
    const complaints = isSupabaseConfigured()
      ? await listComplaintsByUserInSupabase(req.auth.sub)
      : getDb().complaints.filter((c) => c.userId === req.auth?.sub);

    const unreadCount = complaints.filter((c) => c.unreadByUser).length;
    res.json({ complaints, unreadCount });
  });

  app.post(
    '/api/complaints/:id/messages',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const parsed = ComplaintMessageSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'نص الرسالة مطلوب.' });
        return;
      }

      const complaintId = String(req.params.id || '');
      const complaint = isSupabaseConfigured()
        ? await findComplaintByIdInSupabase(complaintId)
        : getDb().complaints.find((c) => c.id === complaintId) || null;

      if (!complaint || complaint.userId !== req.auth?.sub) {
        res.status(404).json({ error: 'الشكوى غير موجودة.' });
        return;
      }
      if (complaint.status === 'closed') {
        res.status(400).json({ error: 'هذه الشكوى مغلقة.' });
        return;
      }

      const user = await resolveAuthenticatedUser(req.auth);
      const now = new Date().toISOString();
      complaint.messages.push({
        id: crypto.randomUUID(),
        senderRole: 'user',
        senderName: user?.username || 'Player',
        body: parsed.data.body,
        createdAt: now,
      });
      complaint.updatedAt = now;
      complaint.escalatedToAdmin = true;

      if (isSupabaseConfigured()) {
        await persistComplaintToSupabase(complaint);
      } else {
        saveDb();
      }
      res.json({ complaint });
    }
  );

  app.get(
    '/api/notifications/my',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      if (!req.auth?.sub) {
        res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
        return;
      }
      const notifications = isSupabaseConfigured()
        ? await listNotificationsByUserInSupabase(req.auth.sub)
        : getDb().notifications.filter((n) => n.userId === req.auth?.sub);
      const unreadCount = notifications.filter((n) => !n.read).length;
      res.json({ notifications, unreadCount });
    }
  );

  app.post(
    '/api/notifications/read',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      if (!req.auth?.sub) {
        res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
        return;
      }
      const notificationId =
        typeof req.body?.notificationId === 'string'
          ? req.body.notificationId
          : null;

      if (isSupabaseConfigured()) {
        await markNotificationsReadInSupabase(req.auth.sub, notificationId);
        res.json({ ok: true });
        return;
      }

      const db = getDb();
      for (const note of db.notifications) {
        if (
          note.userId === req.auth?.sub &&
          (!notificationId || note.id === notificationId)
        ) {
          note.read = true;
        }
      }
      for (const comp of db.complaints) {
        if (comp.userId === req.auth?.sub && comp.unreadByUser) {
          comp.unreadByUser = false;
        }
      }
      saveDb();
      res.json({ ok: true });
    }
  );

  // ==================================================
  // KRYPTON AI SUPPORT ASSISTANT
  // ==================================================
  app.post(
    '/api/ai/chat',
    aiLimiter,
    optionalAuth,
    async (req: AuthenticatedRequest, res) => {
      const parsed = AiChatSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'الرسالة غير صالحة.',
        });
        return;
      }

      const sessionId =
        parsed.data.sessionId || `ai-${crypto.randomBytes(6).toString('hex')}`;
      const isSignedInUser = req.auth?.role === 'user' && Boolean(req.auth.sub);
      const userRecord = isSignedInUser
        ? await resolveAuthenticatedUser(req.auth)
        : null;

      const db = getDb();
      let convo = isSupabaseConfigured()
        ? await findAiConversationBySessionInSupabase(sessionId)
        : db.aiConversations.find((c) => c.sessionId === sessionId) || null;

      if (convo && convo.userId && convo.userId !== req.auth?.sub) {
        res.status(403).json({ error: 'هذه المحادثة تعود لمستخدم آخر.' });
        return;
      }

      const history = convo ? convo.turns : [];
      const userOrders = userRecord
        ? isSupabaseConfigured()
          ? await listOrdersByUserInSupabase(userRecord.id)
          : db.orders.filter((o) => o.userId === userRecord.id)
        : [];
      const userComplaints = userRecord
        ? isSupabaseConfigured()
          ? await listComplaintsByUserInSupabase(userRecord.id)
          : db.complaints.filter((c) => c.userId === userRecord.id)
        : [];

      const aiRes = await generateKryptonAiReply({
        message: parsed.data.message,
        history,
        userContext: {
          signedIn: Boolean(userRecord),
          username: userRecord?.username,
          orders: userOrders,
          complaints: userComplaints,
        },
        flexyOoredooNumber: getFlexyOoredooNumber(),
      });

      if (!aiRes.ok) {
        res.status(aiRes.status).json({ error: aiRes.error });
        return;
      }

      const now = new Date().toISOString();
      if (!convo) {
        convo = {
          id: crypto.randomUUID(),
          sessionId,
          userId: userRecord?.id || null,
          userEmail: userRecord?.email || null,
          turns: [],
          escalatedToAdmin: aiRes.escalateSuggested,
          updatedAt: now,
        };
        if (!isSupabaseConfigured()) {
          db.aiConversations.unshift(convo);
          if (db.aiConversations.length > 60) {
            db.aiConversations.length = 60;
          }
        }
      }

      convo.turns.push(
        { role: 'user', text: parsed.data.message, createdAt: now },
        {
          role: 'assistant',
          text: aiRes.reply,
          createdAt: new Date(Date.now() + 50).toISOString(),
        }
      );
      if (convo.turns.length > 30) {
        convo.turns = convo.turns.slice(-30);
      }
      convo.escalatedToAdmin = convo.escalatedToAdmin || aiRes.escalateSuggested;
      convo.updatedAt = now;

      if (isSupabaseConfigured()) {
        await persistAiConversationToSupabase(convo).catch(() => {});
      } else {
        saveDb();
      }

      res.json({
        sessionId,
        reply: aiRes.reply,
        escalateSuggested: aiRes.escalateSuggested,
      });
    }
  );

  // ==================================================
  // SINGLE ADMIN ACCOUNT BOOTSTRAP & CONSOLE ROUTES
  // ==================================================
  app.get('/api/admin/bootstrap-status', (_req, res) => {
    res.json({
      claimed: isAdminClaimed(),
      envConfigured: isAdminEnvConfigured(),
      singleAdminOnly: true,
    });
  });

  app.get('/api/admin/session', requireAdmin, (_req, res) => {
    res.json({ authenticated: true, role: 'admin', sub: SINGLE_ADMIN_ID });
  });

  app.post('/api/admin/claim', authLimiter, (req, res) => {
    if (isProductionRuntime()) {
      res.status(403).json({
        error:
          'تم تعطيل إنشاء رمز المدير عبر الواجهة في الإنتاج. اضبط ADMIN_PASSCODE (12 حرفاً على الأقل) في متغيرات البيئة.',
      });
      return;
    }
    const parsed = AdminPasscodeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'رمز مرور الإدارة يجب أن يتكون من 12 حرفاً على الأقل.',
      });
      return;
    }
    const ok = claimInitialAdminPasscode(parsed.data.passcode);
    if (!ok) {
      res.status(409).json({
        error: 'حساب المدير مهيأ مسبقاً. لا يُسمح بإنشاء حساب مدير إضافي.',
      });
      return;
    }
    const token = signAuthToken(
      {
        sub: SINGLE_ADMIN_ID,
        role: 'admin',
        email: getSingleAdminEmail(),
      },
      60 * 60 * 2
    );
    setSessionCookie(req, res, ADMIN_SESSION_COOKIE, token, 60 * 60 * 2);
    res.status(201).json({ token });
  });

  app.post('/api/admin/login', authLimiter, (req, res) => {
    const passcode =
      typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (!passcode || passcode.length < 6) {
      res.status(400).json({ error: 'يرجى إدخال رمز مرور الإدارة.' });
      return;
    }
    if (!isAdminClaimed()) {
      res.status(409).json({
        error:
          'لم يتم ضبط رمز مرور الإدارة (ADMIN_PASSCODE بحد أدنى 12 حرفاً) على الخادم.',
      });
      return;
    }
    if (!verifyAdminPasscode(passcode)) {
      res.status(401).json({ error: 'رمز مرور الإدارة غير صحيح.' });
      return;
    }
    const token = signAuthToken(
      {
        sub: SINGLE_ADMIN_ID,
        role: 'admin',
        email: getSingleAdminEmail(),
      },
      60 * 60 * 2
    );
    setSessionCookie(req, res, ADMIN_SESSION_COOKIE, token, 60 * 60 * 2);
    res.json({ token });
  });

  app.post('/api/admin/logout', (req, res) => {
    clearSessionCookie(req, res, ADMIN_SESSION_COOKIE);
    res.json({ ok: true });
  });

  app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
    const supaHealth = await checkSupabaseHealth();
    const providerCfg = getEnvProviderConfig();

    if (isSupabaseConfigured()) {
      const pkgRes = await fetchAllPackagesFromSupabase();
      const packages =
        pkgRes.ok && pkgRes.packages.length > 0
          ? pkgRes.packages
          : DEFAULT_PACKAGES;
      const pkgMap = new Map(packages.map((p) => [p.id, p]));

      const [
        orders,
        recentChecks,
        complaints,
        aiConversations,
        aiSettings,
        verifiedUsers,
      ] = await Promise.all([
        listAllOrdersInSupabase(pkgMap),
        listRecentCheckLogsFromSupabase(15),
        listAllComplaintsInSupabase(),
        listAiConversationsFromSupabase(60),
        getAiSettingsFromSupabase(),
        countVerifiedUsersFromSupabase(),
      ]);

      const completedOrders = orders.filter((o) => o.status === 'completed');
      const overview: AdminOverviewData = {
        stats: {
          totalOrders: orders.length,
          pendingOrders: orders.filter(
            (o) => o.status === 'awaiting_verification'
          ).length,
          completedOrders: completedOrders.length,
          totalRevenueDzd: completedOrders.reduce(
            (sum, o) => sum + o.amountDzd,
            0
          ),
          totalAccountChecks: recentChecks.length,
          openComplaints: complaints.filter((c) => c.status !== 'closed').length,
          verifiedUsers,
          aiConversationsCount: aiConversations.length,
        },
        orders,
        packages,
        recentChecks,
        complaints,
        aiConversations,
        aiSettings,
        apiProvider: toPublicProviderConfig(providerCfg),
        supabaseConnected: supaHealth.connected,
      };
      res.json(overview);
      return;
    }

    const db = getDb();
    const completedOrders = db.orders.filter((o) => o.status === 'completed');
    const overview: AdminOverviewData = {
      stats: {
        totalOrders: db.orders.length,
        pendingOrders: db.orders.filter(
          (o) => o.status === 'awaiting_verification'
        ).length,
        completedOrders: completedOrders.length,
        totalRevenueDzd: completedOrders.reduce(
          (sum, o) => sum + o.amountDzd,
          0
        ),
        totalAccountChecks: db.checkLogs.length,
        openComplaints: db.complaints.filter((c) => c.status !== 'closed').length,
        verifiedUsers: db.users.filter((u) => u.emailVerified).length,
        aiConversationsCount: db.aiConversations.length,
      },
      orders: db.orders,
      packages: db.packages,
      recentChecks: db.checkLogs.slice(0, 15),
      complaints: db.complaints,
      aiConversations: db.aiConversations,
      aiSettings: db.aiSettings,
      apiProvider: toPublicProviderConfig(providerCfg),
      supabaseConnected: supaHealth.connected,
    };
    res.json(overview);
  });

  // Protected Admin-only Supabase Diagnostic Endpoint
  app.get('/api/admin/supabase-status', requireAdmin, async (_req, res) => {
    const health = await checkSupabaseHealth();
    res.json({
      configured: health.configured,
      connected: health.connected,
      error: health.error || null,
      timestamp: new Date().toISOString(),
    });
  });

  // Admin External Free Fire API Provider Management (env-configured)
  app.get('/api/admin/provider', requireAdmin, (_req, res) => {
    res.json({ provider: toPublicProviderConfig(getEnvProviderConfig()) });
  });

  app.put('/api/admin/provider', requireAdmin, (_req, res) => {
    res.status(400).json({
      error:
        'يتم ضبط مزود Free Fire API بشكل آمن عبر متغيرات البيئة (FREE_FIRE_API_URL و FREE_FIRE_API_KEY) على الخادم.',
    });
  });

  app.post('/api/admin/provider/test', requireAdmin, async (_req, res) => {
    const result = await testActiveProviderConnection();
    const cfg = getEnvProviderConfig();
    cfg.lastStatus = result.status;
    cfg.lastError = result.ok ? null : result.message;
    cfg.lastTestedAt = new Date().toISOString();
    cfg.capabilities = result.capabilities;
    res.json({
      provider: toPublicProviderConfig(cfg),
      test: result,
    });
  });

  app.patch('/api/admin/orders/:id', requireAdmin, async (req, res) => {
    const parsed = UpdateOrderStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'بيانات تحديث الطلب غير صالحة.' });
      return;
    }

    const orderId = String(req.params.id || '');
    const db = getDb();
    const order = isSupabaseConfigured()
      ? await findOrderByIdInSupabase(orderId)
      : db.orders.find((o) => o.id === orderId) || null;

    if (!order) {
      res.status(404).json({ error: 'الطلب غير موجود.' });
      return;
    }
    if (order.status === 'completed' && parsed.data.status !== 'completed') {
      res.status(409).json({
        error: 'لا يمكن التراجع عن طلب مكتمل أو رفضه بعد التأكيد.',
      });
      return;
    }

    const statusChanged = order.status !== parsed.data.status;
    order.status = parsed.data.status;
    if (parsed.data.adminNote !== undefined) {
      order.adminNote = parsed.data.adminNote;
    }
    if (parsed.data.status === 'completed' && !order.verifiedByAdminAt) {
      order.verifiedByAdminAt = new Date().toISOString();
    }
    order.updatedAt = new Date().toISOString();

    if (isSupabaseConfigured()) {
      const updated = await updateOrderStatusInSupabase(order);
      if (!updated.ok) {
        res.status(500).json({ error: updated.error || 'تعذّر تحديث الطلب.' });
        return;
      }
    } else {
      saveDb();
    }

    if (order.userId && statusChanged) {
      const note: UserNotification = {
        id: crypto.randomUUID(),
        userId: order.userId,
        type: 'order_update',
        title: `تحديث حالة الطلب ${order.orderCode}`,
        body:
          order.status === 'completed'
            ? `تمت الموافقة على دفع Flexy Ooredoo وشحن ${order.totalDiamonds} جوهرة لحساب ${order.playerUid}.`
            : order.status === 'rejected'
            ? `تم رفض الطلب ${order.orderCode} بعد مراجعة مرجع الدفع.`
            : `الطلب ${order.orderCode} قيد المراجعة اليدوية.`,
        orderCode: order.orderCode,
        read: false,
        createdAt: new Date().toISOString(),
      };
      if (isSupabaseConfigured()) {
        await persistNotificationToSupabase(note);
      } else {
        db.notifications.unshift(note);
        saveDb();
      }
    }

    res.json({ order });
  });

  app.post('/api/admin/packages', requireAdmin, async (req, res) => {
    const parsed = CreatePackageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'بيانات الباقة غير صالحة.',
      });
      return;
    }

    const newPkg: DiamondPackage = {
      id: parsed.data.id,
      name: parsed.data.name,
      category: parsed.data.category,
      diamonds: parsed.data.diamonds,
      bonusDiamonds: parsed.data.bonusDiamonds,
      priceDzd: parsed.data.priceDzd,
      deliveryEta: parsed.data.deliveryEta,
      popular: Boolean(parsed.data.popular),
      active: parsed.data.active,
    };

    if (isSupabaseConfigured()) {
      const existingRes = await fetchAllPackagesFromSupabase();
      if (
        existingRes.ok &&
        existingRes.packages.some((p) => p.id === newPkg.id)
      ) {
        res.status(409).json({ error: 'يوجد باقة بنفس المعرّف مسبقاً.' });
        return;
      }
      const saved = await upsertPackageInSupabase(newPkg);
      if (!saved.ok) {
        res.status(500).json({ error: saved.error || 'تعذّر حفظ الباقة.' });
        return;
      }
      res.status(201).json({ package: newPkg });
      return;
    }

    const db = getDb();
    if (db.packages.some((p) => p.id === newPkg.id)) {
      res.status(409).json({ error: 'يوجد باقة بنفس المعرّف مسبقاً.' });
      return;
    }
    db.packages.push(newPkg);
    saveDb();
    res.status(201).json({ package: newPkg });
  });

  app.patch('/api/admin/packages/:id', requireAdmin, async (req, res) => {
    const parsed = UpdatePackageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'بيانات تحديث الباقة غير صالحة.' });
      return;
    }

    const pkgId = String(req.params.id || '');
    if (isSupabaseConfigured()) {
      const allRes = await fetchAllPackagesFromSupabase();
      const pkg = allRes.ok
        ? allRes.packages.find((p) => p.id === pkgId)
        : undefined;
      if (!pkg) {
        res.status(404).json({ error: 'الباقة غير موجودة.' });
        return;
      }
      if (parsed.data.name !== undefined) pkg.name = parsed.data.name;
      if (parsed.data.category !== undefined)
        pkg.category = parsed.data.category;
      if (parsed.data.diamonds !== undefined)
        pkg.diamonds = parsed.data.diamonds;
      if (parsed.data.bonusDiamonds !== undefined)
        pkg.bonusDiamonds = parsed.data.bonusDiamonds;
      if (parsed.data.priceDzd !== undefined)
        pkg.priceDzd = parsed.data.priceDzd;
      if (parsed.data.deliveryEta !== undefined)
        pkg.deliveryEta = parsed.data.deliveryEta;
      if (parsed.data.popular !== undefined) pkg.popular = parsed.data.popular;
      if (parsed.data.active !== undefined) pkg.active = parsed.data.active;

      const saved = await upsertPackageInSupabase(pkg);
      if (!saved.ok) {
        res.status(500).json({ error: saved.error || 'تعذّر تحديث الباقة.' });
        return;
      }
      res.json({ package: pkg });
      return;
    }

    const db = getDb();
    const pkg = db.packages.find((p) => p.id === pkgId);
    if (!pkg) {
      res.status(404).json({ error: 'الباقة غير موجودة.' });
      return;
    }
    if (parsed.data.name !== undefined) pkg.name = parsed.data.name;
    if (parsed.data.category !== undefined) pkg.category = parsed.data.category;
    if (parsed.data.diamonds !== undefined) pkg.diamonds = parsed.data.diamonds;
    if (parsed.data.bonusDiamonds !== undefined) {
      pkg.bonusDiamonds = parsed.data.bonusDiamonds;
    }
    if (parsed.data.priceDzd !== undefined) pkg.priceDzd = parsed.data.priceDzd;
    if (parsed.data.deliveryEta !== undefined) {
      pkg.deliveryEta = parsed.data.deliveryEta;
    }
    if (parsed.data.popular !== undefined) pkg.popular = parsed.data.popular;
    if (parsed.data.active !== undefined) pkg.active = parsed.data.active;
    saveDb();
    res.json({ package: pkg });
  });

  app.post('/api/admin/complaints/:id/reply', requireAdmin, async (req, res) => {
    const parsed = AdminComplaintReplySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'نص رد الإدارة مطلوب.' });
      return;
    }

    const complaintId = String(req.params.id || '');
    const db = getDb();
    const complaint = isSupabaseConfigured()
      ? await findComplaintByIdInSupabase(complaintId)
      : db.complaints.find((c) => c.id === complaintId) || null;

    if (!complaint) {
      res.status(404).json({ error: 'الشكوى غير موجودة.' });
      return;
    }
    const now = new Date().toISOString();
    complaint.messages.push({
      id: crypto.randomUUID(),
      senderRole: 'admin',
      senderName: 'KRYPTON Admin',
      body: parsed.data.reply,
      createdAt: now,
    });
    complaint.status = parsed.data.status ?? 'replied';
    complaint.unreadByUser = true;
    complaint.updatedAt = now;

    const note: UserNotification = {
      id: crypto.randomUUID(),
      userId: complaint.userId,
      type: 'complaint_reply',
      title: `رد الإدارة على الشكوى ${complaint.complaintCode}`,
      body: parsed.data.reply.slice(0, 180),
      complaintCode: complaint.complaintCode,
      read: false,
      createdAt: now,
    };

    if (isSupabaseConfigured()) {
      await Promise.all([
        persistComplaintToSupabase(complaint),
        persistNotificationToSupabase(note),
      ]);
    } else {
      db.notifications.unshift(note);
      saveDb();
    }
    res.json({ complaint, notification: note });
  });

  app.patch('/api/admin/complaints/:id/status', requireAdmin, async (req, res) => {
    const parsed = AdminComplaintStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'حالة الشكوى غير صالحة.' });
      return;
    }

    const complaintId = String(req.params.id || '');
    const db = getDb();
    const complaint = isSupabaseConfigured()
      ? await findComplaintByIdInSupabase(complaintId)
      : db.complaints.find((c) => c.id === complaintId) || null;

    if (!complaint) {
      res.status(404).json({ error: 'الشكوى غير موجودة.' });
      return;
    }
    complaint.status = parsed.data.status;
    complaint.updatedAt = new Date().toISOString();
    if (isSupabaseConfigured()) {
      await persistComplaintToSupabase(complaint);
    } else {
      saveDb();
    }
    res.json({ complaint });
  });

  app.patch('/api/admin/ai-settings', requireAdmin, async (req, res) => {
    const parsed = AdminAiSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'إعدادات الذكاء الاصطناعي غير صالحة.' });
      return;
    }

    const aiSettings = isSupabaseConfigured()
      ? await getAiSettingsFromSupabase()
      : getDb().aiSettings;

    if (parsed.data.autoReplyEnabled !== undefined) {
      aiSettings.autoReplyEnabled = parsed.data.autoReplyEnabled;
    }
    if (parsed.data.autoReplyTemplate !== undefined) {
      aiSettings.autoReplyTemplate = parsed.data.autoReplyTemplate;
    }

    if (isSupabaseConfigured()) {
      await persistAppSettingToSupabase('ai_settings', aiSettings);
    } else {
      saveDb();
    }
    res.json({ aiSettings });
  });

  // API 404 handler
  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // API error handler
  app.use('/api', (err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('API Error:', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  const enableFrontend =
    options.enableFrontend ?? (!process.env.VERCEL && !process.env.NETLIFY);

  if (enableFrontend) {
    const distDir = path.resolve(process.cwd(), 'dist');
    const isProd =
      process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

    if (!isProd) {
      const vitePkg = 'vite';
      const { createServer: createViteServer } = (await import(
        /* @vite-ignore */ vitePkg
      )) as typeof import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.resolve(distDir, 'index.html'));
      });
    }
  }

  return app;
}

const isDirectEntry =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (
  !process.env.VERCEL &&
  !process.env.NETLIFY &&
  !process.env.KRYPTON_NO_LISTEN &&
  isDirectEntry
) {
  createApp({ enableFrontend: true })
    .then((app) => {
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`KRYPTON FF server running on http://0.0.0.0:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Failed to start KRYPTON FF server:', err);
      process.exit(1);
    });
}
