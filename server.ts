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
  getAiRuntimeMetrics,
  isAiAssistantConfigured,
  testGeminiConnection,
} from './server/ai.ts';
import {
  activatePendingAdminInviteForVerifiedUser,
  buildPublicUserWithAccess,
  clearSessionCookie,
  getTrustedOrigins,
  hashPassword,
  isProductionRuntime,
  isSessionSecretConfigured,
  optionalAuth,
  requireAdmin,
  requireAuth,
  requirePermission,
  requireSuperAdmin,
  setSessionCookie,
  signAuthToken,
  USER_SESSION_COOKIE,
  verifyAuthToken,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.ts';
import {
  fetchActiveProviderImage,
  isFreeFireApiConfigured,
  isFreeFireApiConfiguredAsync,
  lookupFreeFireAccount,
  resolveActiveProviderConfig,
  testActiveProviderConnection,
  updateActiveProviderConfig,
} from './server/freefire.ts';
import {
  hashToken,
  secureTokenCompare,
  sendEmailWithResend,
} from './server/mailer.ts';
import { createRateLimiter } from './server/rateLimit.ts';
import {
  ALL_ADMIN_PERMISSIONS,
  DEFAULT_PACKAGES,
  DEFAULT_ROLE_PERMISSIONS,
  getDb,
  getOwnerAdminEmailsFromEnv,
  getProofsDir,
  saveDb,
  toPublicProviderConfig,
  type StoredAdminAllowlistRecord,
  type StoredUserRecord,
} from './server/store.ts';
import {
  checkSupabaseHealth,
  createOrderInSupabase,
  createUserInSupabase,
  deleteAdminAllowlistInSupabase,
  downloadProofFromSupabaseStorage,
  fetchActivePackagesFromSupabase,
  fetchAllPackagesFromSupabase,
  findActiveOrderByReferenceInSupabase,
  findAdminAllowlistByEmailFromSupabase,
  findAiConversationBySessionInSupabase,
  findComplaintByIdInSupabase,
  findOrderByCodeInSupabase,
  findOrderByIdInSupabase,
  findUserByEmailFromSupabase,
  findUserByIdFromSupabase,
  getAiSettingsFromSupabase,
  getSupabaseDiagnostics,
  isSupabaseConfigured,
  listAdminAllowlistFromSupabase,
  listAiConversationsFromSupabase,
  listAllComplaintsInSupabase,
  listAllOrdersInSupabase,
  listAllUsersFromSupabase,
  listAuditLogsFromSupabase,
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
  upsertAdminAllowlistInSupabase,
  upsertOAuthUserInSupabase,
  upsertPackageInSupabase,
} from './server/supabase.ts';
import {
  buildAdminUserSummaries,
  buildChartsPayload,
  computeOverviewStats,
  getCmsFaqs,
  getCmsGallery,
  getSecuritySettings,
  getSystemSettings,
  getVerificationSettings,
  getWebsiteContent,
  recordAuditLog,
  saveCmsFaqs,
  saveCmsGallery,
  saveSecuritySettings,
  saveSystemSettings,
  saveVerificationSettings,
  saveWebsiteContent,
  toPublicAllowlistEntry,
} from './server/adminAnalytics.ts';
import {
  createServerHumanChallenge,
  getTurnstileSiteKey,
  isTurnstileConfigured,
  verifyHumanCaptcha,
  verifyHumanChallengeAnswer,
} from './server/turnstile.ts';
import type {
  AdminOverviewData,
  AdminPermission,
  AdminUserDetail,
  Complaint,
  DiamondPackage,
  PublicAppConfig,
  PublicContentPayload,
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
  challengeProof: z.string().optional(),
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
  aiEnabled: z.boolean().optional(),
  autoReplyEnabled: z.boolean().optional(),
  autoReplyTemplate: z.string().trim().min(10).max(600).optional(),
  rateLimitPerMinute: z.number().int().min(1).max(200).optional(),
});

const UpdateProviderSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  baseUrl: z.string().trim().max(500).optional(),
  apiKey: z.string().trim().max(500).optional(),
  clearApiKey: z.boolean().optional(),
  enabled: z.boolean().optional(),
  timeoutMs: z.number().int().min(1500).max(30000).optional(),
  cacheTtlSeconds: z.number().int().min(0).max(3600).optional(),
  rateLimitPerMinute: z.number().int().min(1).max(300).optional(),
  supportedRegions: z.array(RegionSchema).min(1).optional(),
});

const AiChatSchema = z.object({
  sessionId: z.string().trim().min(4).max(80).optional(),
  message: z.string().trim().min(1).max(1200),
});

const RegisterSchema = z
  .object({
    fullName: z.string().trim().min(2, 'الاسم الكامل مطلوب.').max(80).optional(),
    username: z.string().trim().min(2, 'اسم المستخدم قصير جداً.').max(32).optional(),
    email: z.string().trim().email('البريد الإلكتروني غير صالح.').max(120),
    phone: z
      .string()
      .trim()
      .regex(
        /^(\+?213|0)(5|6|7)\d{8}$/,
        'أدخل رقم هاتف جزائري صحيح (05/06/07...).'
      )
      .optional()
      .or(z.literal('')),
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
    confirmPassword: z.string().min(1, 'تأكيد كلمة المرور مطلوب.').max(100),
    acceptTerms: z.literal(true, {
      error: 'يجب الموافقة على الشروط والأحكام لإنشاء الحساب.',
    }),
    ...CaptchaFieldsSchema,
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'كلمتا المرور غير متطابقتين.',
    path: ['confirmPassword'],
  });

const LoginSchema = z.object({
  email: z.string().trim().email('البريد الإلكتروني غير صالح.'),
  password: z.string().min(1, 'كلمة المرور مطلوبة.').max(100),
  rememberMe: z.boolean().optional().default(false),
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

const ResetPasswordSchema = z
  .object({
    email: z.string().trim().email('البريد الإلكتروني غير صالح.'),
    token: z.string().trim().min(6, 'رمز الاستعادة غير صالح.').max(128),
    newPassword: z
      .string()
      .min(8, 'كلمة المرور الجديدة يجب أن لا تقل عن 8 أحرف.')
      .max(100),
    confirmPassword: z.string().max(100).optional(),
  })
  .refine(
    (data) =>
      data.confirmPassword === undefined ||
      data.newPassword === data.confirmPassword,
    {
      message: 'كلمتا المرور غير متطابقتين.',
      path: ['confirmPassword'],
    }
  );

const UpdateProviderApiKeySchema = z.object({
  apiKey: z
    .string()
    .trim()
    .min(6, 'مفتاح API قصير جداً (6 أحرف على الأقل).')
    .max(500),
});

const TestProviderApiKeySchema = z.object({
  apiKey: z.string().trim().max(500).optional(),
});

const AdminPermissionEnum = z.enum([
  'overview',
  'users',
  'admins',
  'uid_checker',
  'orders',
  'payments',
  'ai',
  'providers',
  'verification',
  'gallery',
  'faqs',
  'content',
  'notifications',
  'analytics',
  'logs',
  'security',
  'settings',
]);

const InviteAdminSchema = z.object({
  email: z.string().trim().email('أدخل بريداً إلكترونياً صحيحاً.').max(120),
  adminRole: z.enum(['super_admin', 'admin', 'moderator']).default('admin'),
  permissions: z.array(AdminPermissionEnum).optional(),
});

const UpdateAdminSchema = z.object({
  adminRole: z.enum(['super_admin', 'admin', 'moderator']).optional(),
  permissions: z.array(AdminPermissionEnum).optional(),
  accountStatus: z.enum(['active', 'suspended']).optional(),
});

const UpdateUserStatusSchema = z.object({
  status: z.enum(['active', 'suspended']),
});

const BroadcastNotificationSchema = z.object({
  target: z.enum(['all', 'user']).default('all'),
  userId: z.string().trim().optional(),
  title: z.string().trim().min(2).max(120),
  body: z.string().trim().min(2).max(600),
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
  req: AuthenticatedRequest
): Promise<Awaited<ReturnType<typeof buildPublicUserWithAccess>> | null> {
  if (!req.userRecord) return null;
  return buildPublicUserWithAccess(req.userRecord);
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

  // Build & deployment metadata helper (sanitized — zero secrets)
  const SERVER_STARTED_AT = new Date().toISOString();
  const readAppVersionInfo = () => {
    let version = '3.1.0';
    try {
      const pkgRaw = fs.readFileSync(
        path.resolve(process.cwd(), 'package.json'),
        'utf8'
      );
      const pkgParsed = JSON.parse(pkgRaw) as { version?: string };
      if (pkgParsed.version?.trim()) version = pkgParsed.version.trim();
    } catch {
      // fallback version
    }
    const commitSha =
      process.env.VERCEL_GIT_COMMIT_SHA?.trim() ||
      process.env.GITHUB_SHA?.trim() ||
      'local-dev';
    const branch =
      process.env.VERCEL_GIT_COMMIT_REF?.trim() ||
      process.env.GITHUB_REF_NAME?.trim() ||
      'main';
    const environment =
      process.env.VERCEL_ENV?.trim() || process.env.NODE_ENV || 'development';
    const platform = process.env.VERCEL ? 'vercel' : 'local';
    return {
      appName: 'KRYPTON FF',
      version,
      commitSha,
      branch,
      environment,
      platform,
      deploymentDate: SERVER_STARTED_AT,
    };
  };

  // Health endpoint
  app.get('/api/health', async (_req, res) => {
    const info = readAppVersionInfo();
    const providerConfigured = await isFreeFireApiConfiguredAsync().catch(
      () => false
    );
    res.json({
      ok: true,
      time: new Date().toISOString(),
      version: info.version,
      commitSha: info.commitSha,
      environment: info.environment,
      dbStatus: isSupabaseConfigured() ? 'supabase_configured' : 'local_store',
      apiStatus: providerConfigured ? 'configured' : 'unconfigured',
    });
  });

  // Public deployment version metadata endpoint (sanitized — never leaks secrets)
  app.get('/api/version', async (_req, res) => {
    const info = readAppVersionInfo();
    const [dbHealth, providerConfigured] = await Promise.all([
      isSupabaseConfigured()
        ? checkSupabaseHealth().catch(() => ({
            configured: true,
            connected: false,
          }))
        : Promise.resolve({ configured: false, connected: true }),
      isFreeFireApiConfiguredAsync().catch(() => false),
    ]);
    res.json({
      ...info,
      dbStatus: dbHealth.configured
        ? dbHealth.connected
          ? 'connected'
          : 'error'
        : 'local_store',
      apiStatus: providerConfigured ? 'configured' : 'unconfigured',
    });
  });

  // Database diagnostic health endpoint (sanitized — never leaks secrets)
  app.get('/api/health/db', async (_req, res) => {
    const diagnostics = await getSupabaseDiagnostics();
    res.json({
      ok: diagnostics.connected,
      ...diagnostics,
    });
  });

  // Public runtime configuration (no secrets, authoritative FLEXY_OOREDOO_NUMBER from env)
  app.get('/api/config/public', async (_req, res) => {
    const [verif, sys, providerConfigured] = await Promise.all([
      getVerificationSettings(),
      getSystemSettings(),
      isFreeFireApiConfiguredAsync(),
    ]);
    const config: PublicAppConfig = {
      paymentMethod: 'flexy_ooredoo',
      flexyOoredooNumber: getFlexyOoredooNumber(),
      verificationMode: 'manual',
      turnstileMode: isTurnstileConfigured() ? 'cloudflare' : 'server-challenge',
      turnstileSiteKey: getTurnstileSiteKey(),
      supabaseEnabled: isSupabaseConfigured(),
      freeFireApiConfigured: providerConfigured,
      googleOAuthConfigured: isGoogleOAuthConfigured(),
      tiktokOAuthConfigured: isTikTokOAuthConfigured(),
      aiAssistantConfigured: isAiAssistantConfigured(),
      humanVerificationEnabled: verif.enabled,
      maintenanceMode: sys.maintenanceMode,
    };
    res.json(config);
  });

  // Public CMS & runtime display settings endpoint (active items only)
  app.get('/api/content/public', async (_req, res) => {
    const [gallery, faqs, websiteContent, verification, system] =
      await Promise.all([
        getCmsGallery(),
        getCmsFaqs(),
        getWebsiteContent(),
        getVerificationSettings(),
        getSystemSettings(),
      ]);
    const payload: PublicContentPayload = {
      gallery: gallery.filter((g) => g.active !== false),
      faqs: faqs.filter((f) => f.active !== false),
      websiteContent,
      verification,
      system,
    };
    res.json(payload);
  });

  // Dedicated public Flexy Ooredoo display configuration endpoint
  app.get('/api/config/flexy', (_req, res) => {
    res.json({
      paymentMethod: 'flexy_ooredoo',
      flexyOoredooNumber: getFlexyOoredooNumber(),
    });
  });

  // Server-persisted, session-bound KRYPTON HUMAN CHECK challenge endpoints
  app.get('/api/auth/challenge', challengeLimiter, async (req, res) => {
    try {
      const verif = await getVerificationSettings();
      const challenge = await createServerHumanChallenge(
        req,
        res,
        verif.allowedChallengeTypes
      );
      res.json({ challenge });
    } catch (err) {
      res.status(503).json({
        error:
          err instanceof Error
            ? err.message
            : 'تعذّر إنشاء تحدي التحقق البشري على الخادم.',
      });
    }
  });

  app.post('/api/auth/challenge/verify', challengeLimiter, async (req, res) => {
    const challengeId =
      typeof req.body?.challengeId === 'string' ? req.body.challengeId : '';
    const challengeKey =
      typeof req.body?.challengeKey === 'string'
        ? req.body.challengeKey
        : undefined;
    const rawAnswer =
      req.body?.answer && typeof req.body.answer === 'object'
        ? (req.body.answer as Record<string, unknown>)
        : {};

    const result = await verifyHumanChallengeAnswer({
      req,
      challengeId,
      challengeKey,
      answer: {
        optionId:
          typeof rawAnswer.optionId === 'string' ? rawAnswer.optionId : undefined,
        selectedIds: Array.isArray(rawAnswer.selectedIds)
          ? rawAnswer.selectedIds.map(String)
          : undefined,
        orderedIds: Array.isArray(rawAnswer.orderedIds)
          ? rawAnswer.orderedIds.map(String)
          : undefined,
        text: typeof rawAnswer.text === 'string' ? rawAnswer.text : undefined,
      },
    });

    if (!result.ok) {
      res.status(result.statusCode).json({
        ok: false,
        status: result.status,
        attemptsRemaining: result.attemptsRemaining,
        locked: result.locked,
        expired: result.expired,
        nextChallengeKey: result.nextChallengeKey,
        error: result.error,
      });
      return;
    }

    res.json({
      ok: true,
      challengeProof: result.challengeProof,
      expiresAt: result.expiresAt,
      expiresInSeconds: result.expiresInSeconds,
    });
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
    req: AuthenticatedRequest,
    res: express.Response
  ) => {
    const sys = await getSystemSettings();
    if (!sys.checkerEnabled) {
      res.status(503).json({
        error: 'خدمة فحص حسابات Free Fire متوقفة مؤقتاً من قبل الإدارة.',
      });
      return;
    }

    const parsed = AccountCheckSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error:
          parsed.error.issues[0]?.message ?? 'معرف UID أو السيرفر غير صالح.',
      });
      return;
    }

    const verif = await getVerificationSettings();
    if (verif.enabled && verif.requireOnUidCheck) {
      const captcha = await verifyHumanCaptcha({
        req,
        challengeProof: parsed.data.challengeProof,
        turnstileToken: parsed.data.turnstileToken,
        remoteIp: getClientIp(req),
      });
      if (!captcha.ok) {
        res.status(400).json({ error: captcha.error });
        return;
      }
    }

    const { uid, region } = parsed.data;
    const actorUserId = req.userRecord?.id ?? null;
    const result = await lookupFreeFireAccount(uid, region);
    if (!result.ok) {
      const failedLog = {
        id: crypto.randomUUID(),
        userId: actorUserId,
        uid,
        region,
        nickname: 'Lookup Failed',
        level: 0,
        success: false,
        errorMessage: result.error,
        checkedAt: new Date().toISOString(),
      };
      if (isSupabaseConfigured()) {
        await persistCheckLogToSupabase(failedLog).catch(() => {});
      } else {
        const db = getDb();
        db.checkLogs.unshift(failedLog);
        if (db.checkLogs.length > 200) db.checkLogs.length = 200;
        saveDb();
      }
      res.status(result.status).json({ error: result.error });
      return;
    }

    const profile = result.profile;
    const logEntry = {
      id: crypto.randomUUID(),
      userId: actorUserId,
      uid: profile.uid,
      region: profile.region,
      nickname: profile.nickname,
      level: profile.level,
      success: true,
      checkedAt: profile.checkedAt,
    };

    if (isSupabaseConfigured()) {
      await persistCheckLogToSupabase(logEntry).catch(() => {});
    } else {
      const db = getDb();
      db.checkLogs.unshift(logEntry);
      if (db.checkLogs.length > 200) {
        db.checkLogs.length = 200;
      }
      saveDb();
    }

    res.json({ profile });
  };

  app.post(
    '/api/freefire/check-account',
    accountCheckLimiter,
    optionalAuth,
    handleFreeFireAccountCheck
  );
  app.post(
    '/api/account/check',
    accountCheckLimiter,
    optionalAuth,
    handleFreeFireAccountCheck
  );

  app.get(
    '/api/account/recent',
    requirePermission('uid_checker'),
    async (_req, res) => {
      if (isSupabaseConfigured()) {
        const recent = await listRecentCheckLogsFromSupabase(25);
        res.json({ recent });
        return;
      }
      const db = getDb();
      res.json({
        recent: db.checkLogs.slice(0, 25),
      });
    }
  );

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

  // Protected proof image retrieval for authorized admin/moderator only
  app.get(
    '/api/proofs/:fileName',
    requirePermission('orders'),
    async (req, res) => {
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
      const [sys, secSettings] = await Promise.all([
        getSystemSettings(),
        getSecuritySettings(),
      ]);
      if (!sys.topupEnabled) {
        res.status(503).json({
          error: 'خدمة شحن الجواهر متوقفة مؤقتاً للصيانة من قبل الإدارة.',
        });
        return;
      }
      const reqIp = getClientIp(req);
      if (reqIp && secSettings.blockedIps.includes(reqIp)) {
        res.status(403).json({ error: 'تم حظر هذا العنوان مؤقتاً من إرسال الطلبات.' });
        return;
      }
      if (secSettings.requireVerifiedEmailForOrders) {
        if (!req.userRecord || !req.userRecord.emailVerified) {
          res.status(403).json({
            error: 'يجب تسجيل الدخول بحساب مؤكد البريد الإلكتروني لإتمام طلبات الشحن.',
          });
          return;
        }
      }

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
      if (await isFreeFireApiConfiguredAsync()) {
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
        userId: req.userRecord?.id ?? null,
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
        const username = (profile.name || emailNorm.split('@')[0]).slice(0, 32);
        const randomHash = hashPassword(crypto.randomBytes(24).toString('hex'));
        const nowIso = new Date().toISOString();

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
              fullName: profile.name || username,
              email: emailNorm,
              phone: '0550000000',
              role: 'user',
              status: 'active',
              passwordHash: randomHash,
              emailVerified: true,
              verificationToken: null,
              verificationExpiresAt: null,
              resetToken: null,
              resetExpiresAt: null,
              authProvider: 'google',
              termsAcceptedAt: nowIso,
              lastLoginAt: nowIso,
              createdAt: nowIso,
            };
            db.users.push(user);
          } else {
            user.emailVerified = true;
            user.lastLoginAt = nowIso;
          }
          saveDb();
          resolvedUser = user;
        }

        if (resolvedUser.status === 'suspended') {
          throw new Error('تم تعليق هذا الحساب من قبل الإدارة.');
        }

        await activatePendingAdminInviteForVerifiedUser(resolvedUser, true);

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
          const nowIso = new Date().toISOString();
          if (!user) {
            user = {
              id: crypto.randomUUID(),
              username: displayName,
              fullName: displayName,
              email: syntheticEmail,
              phone: '0550000000',
              role: 'user',
              status: 'active',
              passwordHash: randomHash,
              emailVerified: true,
              verificationToken: null,
              verificationExpiresAt: null,
              resetToken: null,
              resetExpiresAt: null,
              authProvider: 'tiktok',
              termsAcceptedAt: nowIso,
              lastLoginAt: nowIso,
              createdAt: nowIso,
            };
            db.users.push(user);
            saveDb();
          } else {
            user.lastLoginAt = nowIso;
            saveDb();
          }
          resolvedUser = user;
        }

        if (resolvedUser.status === 'suspended') {
          throw new Error('تم تعليق هذا الحساب من قبل الإدارة.');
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
  // USER AUTHENTICATION (Email-Verified Public Auth + Server Allowlist RBAC)
  // ==================================================
  app.post('/api/auth/register', authLimiter, async (req, res) => {
    const sys = await getSystemSettings();
    if (!sys.registrationEnabled) {
      res.status(403).json({
        error: 'تم إيقاف إنشاء الحسابات الجديدة مؤقتاً من قبل الإدارة.',
      });
      return;
    }

    const parsed = RegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error:
          parsed.error.issues[0]?.message ?? 'بيانات إنشاء الحساب غير صالحة.',
      });
      return;
    }

    const verif = await getVerificationSettings();
    if (verif.enabled && verif.requireOnRegister) {
      const captcha = await verifyHumanCaptcha({
        req,
        challengeProof: parsed.data.challengeProof,
        turnstileToken: parsed.data.turnstileToken,
        remoteIp: getClientIp(req),
      });
      if (!captcha.ok) {
        res.status(400).json({ error: captcha.error });
        return;
      }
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
    const displayFullName = (
      parsed.data.fullName ||
      parsed.data.username ||
      emailNorm.split('@')[0]
    ).trim();
    const usernameValue = (
      parsed.data.username || displayFullName.replace(/\s+/g, '_')
    ).slice(0, 32);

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
    const nowIso = new Date().toISOString();

    const userRecord: StoredUserRecord = {
      id: crypto.randomUUID(),
      username: usernameValue,
      fullName: displayFullName,
      email: emailNorm,
      phone: parsed.data.phone || '0550000000',
      favoriteUid: parsed.data.favoriteUid || undefined,
      role: 'user',
      status: 'active',
      passwordHash: hashPassword(parsed.data.password),
      emailVerified: false,
      verificationToken: hashedVerificationToken,
      verificationExpiresAt,
      resetToken: null,
      resetExpiresAt: null,
      authProvider: 'local',
      termsAcceptedAt: nowIso,
      lastLoginAt: null,
      tokenVersion: 1,
      passwordChangedAt: null,
      createdAt: nowIso,
    };

    const verifyUrl = `${getAppBaseUrl(req)}/?action=verify-email&email=${encodeURIComponent(emailNorm)}&token=${encodeURIComponent(rawVerificationToken)}`;

    const emailResult = await sendEmailWithResend({
      to: emailNorm,
      subject: 'تأكيد حسابك في KRYPTON FF',
      html: `<div style="background:#090D12;color:#F8FAFC;padding:24px;font-family:sans-serif;direction:rtl;"><h2>مرحباً بك في KRYPTON FF</h2><p>لتفعيل حسابك اضغط على الزر التالي أو أدخل رمز التأكيد في الموقع:</p><p style="margin:18px 0;"><a href="${verifyUrl}" style="display:inline-block;background:#18B982;color:#06090D;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:bold;">تأكيد الحساب الآن</a></p><p>رمز تأكيد بريدك الإلكتروني هو:</p><p style="font-size:20px;font-weight:bold;color:#18B982;">${rawVerificationToken}</p></div>`,
      text: `رمز تأكيد حسابك في KRYPTON FF هو: ${rawVerificationToken}\nأو افتح الرابط التالي لتفعيل حسابك مباشرة:\n${verifyUrl}`,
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
      await recordAuditLog({
        actorUserId: created.user.id,
        actorEmail: created.user.email,
        actorRole: 'user',
        action: 'USER_REGISTERED',
        targetType: 'user',
        targetId: created.user.id,
        targetEmail: created.user.email,
        ipAddress: getClientIp(req),
      }).catch(() => {});
      res.status(201).json({
        requiresEmailVerification: true,
        user: await buildPublicUserWithAccess(created.user),
        message:
          'تم إنشاء الحساب وإرسال رمز التحقق ورابط التفعيل إلى بريدك الإلكتروني.',
      });
      return;
    }

    const db = getDb();
    db.users.push(userRecord);
    saveDb();

    await recordAuditLog({
      actorUserId: userRecord.id,
      actorEmail: userRecord.email,
      actorRole: 'user',
      action: 'USER_REGISTERED',
      targetType: 'user',
      targetId: userRecord.id,
      targetEmail: userRecord.email,
      ipAddress: getClientIp(req),
    }).catch(() => {});

    res.status(201).json({
      requiresEmailVerification: true,
      user: await buildPublicUserWithAccess(userRecord),
      message: 'تم إنشاء الحساب وإرسال رمز التحقق ورابط التفعيل إلى بريدك الإلكتروني.',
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
    if (user.status === 'suspended') {
      res.status(403).json({ error: 'تم تعليق هذا الحساب من قبل الإدارة.' });
      return;
    }

    if (user.emailVerified) {
      await activatePendingAdminInviteForVerifiedUser(user, true);
      const token = signAuthToken({
        sub: user.id,
        role: 'user',
        email: user.email,
        tokenVersion: user.tokenVersion ?? 1,
      });
      setSessionCookie(req, res, USER_SESSION_COOKIE, token);
      res.json({ token, user: await buildPublicUserWithAccess(user) });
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

    const nowIso = new Date().toISOString();
    if (isSupabaseConfigured()) {
      const updated = await updateUserInSupabase(user.id, {
        emailVerified: true,
        verificationToken: null,
        verificationExpiresAt: null,
        lastLoginAt: nowIso,
      });
      if (!updated.ok) {
        res.status(500).json({ error: updated.error || 'تعذّر تحديث حالة التحقق.' });
        return;
      }
      user.emailVerified = true;
      user.lastLoginAt = nowIso;
    } else {
      user.emailVerified = true;
      user.verificationToken = null;
      user.verificationExpiresAt = null;
      user.lastLoginAt = nowIso;
      saveDb();
    }

    const adminAccess = await activatePendingAdminInviteForVerifiedUser(user, true);
    await recordAuditLog({
      actorUserId: user.id,
      actorEmail: user.email,
      actorRole: adminAccess ? adminAccess.adminRole : 'user',
      action: adminAccess ? 'ADMIN_ACCESS_ACTIVATED' : 'USER_EMAIL_VERIFIED',
      targetType: adminAccess ? 'admin' : 'user',
      targetId: user.id,
      targetEmail: user.email,
      ipAddress: getClientIp(req),
    }).catch(() => {});

    const token = signAuthToken({
      sub: user.id,
      role: 'user',
      email: user.email,
      tokenVersion: user.tokenVersion ?? 1,
    });
    setSessionCookie(req, res, USER_SESSION_COOKIE, token);

    res.json({
      token,
      user: await buildPublicUserWithAccess(user),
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

    const verifyUrl = `${getAppBaseUrl(req)}/?action=verify-email&email=${encodeURIComponent(emailNorm)}&token=${encodeURIComponent(rawToken)}`;

    const mailRes = await sendEmailWithResend({
      to: emailNorm,
      subject: 'إعادة إرسال رمز تأكيد KRYPTON FF',
      html: `<div style="background:#090D12;color:#F8FAFC;padding:24px;font-family:sans-serif;direction:rtl;"><h2>تأكيد البريد الإلكتروني</h2><p>اضغط على الرابط التالي أو أدخل الرمز في الموقع:</p><p style="margin:18px 0;"><a href="${verifyUrl}" style="display:inline-block;background:#18B982;color:#06090D;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:bold;">تأكيد الحساب الآن</a></p><p>رمز التحقق الجديد هو:</p><p style="font-size:20px;font-weight:bold;color:#18B982;">${rawToken}</p></div>`,
      text: `رمز التحقق الجديد في KRYPTON FF هو: ${rawToken}\nرابط التفعيل المباشر:\n${verifyUrl}`,
    });

    if (!mailRes.ok) {
      res.status(502).json({
        error: `تعذّر إعادة إرسال البريد الإلكتروني: ${mailRes.error || 'خطأ في الإرسال.'}`,
      });
      return;
    }

    res.json({
      message: 'تم إرسال رمز تحقق ورابط تفعيل جديد إلى بريدك الإلكتروني.',
    });
  });

  app.post('/api/auth/login', authLimiter, async (req, res) => {
    const secPreCheck = await getSecuritySettings();
    const clientIp = getClientIp(req);
    if (clientIp && secPreCheck.blockedIps.includes(clientIp)) {
      res.status(403).json({
        error: 'تم حظر عنوان IP الخاص بك من تسجيل الدخول مؤقتاً.',
      });
      return;
    }

    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: 'يرجى إدخال البريد الإلكتروني وكلمة المرور.' });
      return;
    }

    const verif = await getVerificationSettings();
    if (verif.enabled && verif.requireOnLogin) {
      const captcha = await verifyHumanCaptcha({
        req,
        challengeProof: parsed.data.challengeProof,
        turnstileToken: parsed.data.turnstileToken,
        remoteIp: getClientIp(req),
      });
      if (!captcha.ok) {
        res.status(400).json({ error: captcha.error });
        return;
      }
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

    if (userRecord.status === 'suspended') {
      res.status(403).json({
        error: 'تم تعليق هذا الحساب من قبل الإدارة.',
      });
      return;
    }

    if (!userRecord.emailVerified) {
      res.status(403).json({
        error: 'البريد الإلكتروني غير مؤكد بعد. أدخل رمز التحقق أولاً.',
        requiresEmailVerification: true,
      });
      return;
    }

    const nowIso = new Date().toISOString();
    userRecord.lastLoginAt = nowIso;
    if (isSupabaseConfigured()) {
      await updateUserInSupabase(userRecord.id, { lastLoginAt: nowIso }).catch(() => {});
    } else {
      saveDb();
    }

    const adminAccess = await activatePendingAdminInviteForVerifiedUser(
      userRecord,
      true
    );
    await recordAuditLog({
      actorUserId: userRecord.id,
      actorEmail: userRecord.email,
      actorRole: adminAccess ? adminAccess.adminRole : 'user',
      action: adminAccess ? 'ADMIN_SIGN_IN' : 'USER_SIGN_IN',
      targetType: 'session',
      targetId: userRecord.id,
      targetEmail: userRecord.email,
      ipAddress: getClientIp(req),
    }).catch(() => {});

    const secSettings = await getSecuritySettings();
    const ttlSeconds = parsed.data.rememberMe
      ? secSettings.rememberMeDays * 24 * 60 * 60
      : secSettings.sessionDefaultHours * 60 * 60;

    const token = signAuthToken(
      {
        sub: userRecord.id,
        role: 'user',
        email: userRecord.email,
        tokenVersion: userRecord.tokenVersion ?? 1,
      },
      ttlSeconds
    );
    setSessionCookie(req, res, USER_SESSION_COOKIE, token, ttlSeconds);

    res.json({
      token,
      user: await buildPublicUserWithAccess(userRecord),
    });
  });

  app.post('/api/auth/forgot-password', authLimiter, async (req, res) => {
    const parsed = EmailOnlySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'يرجى إدخال بريد إلكتروني صحيح.' });
      return;
    }

    const verif = await getVerificationSettings();
    if (verif.enabled && verif.requireOnForgotPassword) {
      const captcha = await verifyHumanCaptcha({
        req,
        challengeProof: parsed.data.challengeProof,
        turnstileToken: parsed.data.turnstileToken,
        remoteIp: getClientIp(req),
      });
      if (!captcha.ok) {
        res.status(400).json({ error: captcha.error });
        return;
      }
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

    const resetUrl = `${getAppBaseUrl(req)}/?action=reset-password&email=${encodeURIComponent(emailNorm)}&token=${encodeURIComponent(rawResetToken)}`;

    await sendEmailWithResend({
      to: emailNorm,
      subject: 'استعادة كلمة مرور KRYPTON FF',
      html: `<div style="background:#090D12;color:#F8FAFC;padding:24px;font-family:sans-serif;direction:rtl;"><h2>استعادة كلمة المرور</h2><p>اضغط على الرابط التالي أو استخدم رمز الاستعادة في الموقع:</p><p style="margin:18px 0;"><a href="${resetUrl}" style="display:inline-block;background:#22D3EE;color:#06090D;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:bold;">إعادة تعيين كلمة المرور</a></p><p>رمز إعادة تعيين كلمة المرور هو:</p><p style="font-size:20px;font-weight:bold;color:#22D3EE;">${rawResetToken}</p></div>`,
      text: `رمز إعادة تعيين كلمة مرور KRYPTON FF هو: ${rawResetToken}\nرابط إعادة التعيين:\n${resetUrl}`,
    }).catch(() => {});

    res.json({
      message: 'إذا كان البريد مسجلاً لدينا، فقد تم إرسال رمز ورابط استعادة كلمة المرور.',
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
    const nextTokenVersion = (user.tokenVersion ?? 1) + 1;
    const nowIso = new Date().toISOString();

    if (isSupabaseConfigured()) {
      const updated = await updateUserInSupabase(user.id, {
        passwordHash: nextHash,
        resetToken: null,
        resetExpiresAt: null,
        emailVerified: true,
        tokenVersion: nextTokenVersion,
        passwordChangedAt: nowIso,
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
      user.tokenVersion = nextTokenVersion;
      user.passwordChangedAt = nowIso;
      saveDb();
    }

    clearSessionCookie(req, res, USER_SESSION_COOKIE);
    await recordAuditLog({
      actorUserId: user.id,
      actorEmail: user.email,
      actorRole: 'user',
      action: 'USER_PASSWORD_RESET',
      targetType: 'user',
      targetId: user.id,
      targetEmail: user.email,
      ipAddress: getClientIp(req),
    }).catch(() => {});

    res.json({
      message: 'تم تحديث كلمة المرور بنجاح وإلغاء الجلسات السابقة. يمكنك تسجيل الدخول الآن.',
    });
  });

  app.post('/api/auth/logout', optionalAuth, async (req: AuthenticatedRequest, res) => {
    if (req.userRecord) {
      await recordAuditLog({
        actorUserId: req.userRecord.id,
        actorEmail: req.userRecord.email,
        actorRole: req.adminAccess ? req.adminAccess.adminRole : 'user',
        action: 'USER_SIGN_OUT',
        targetType: 'session',
        targetId: req.userRecord.id,
        targetEmail: req.userRecord.email,
        ipAddress: getClientIp(req),
      }).catch(() => {});
    }
    clearSessionCookie(req, res, USER_SESSION_COOKIE);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, async (req: AuthenticatedRequest, res) => {
    const user = await resolveAuthenticatedUser(req);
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
    if (!req.userRecord) {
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

    const user = await resolveAuthenticatedUser(req);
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

      const user = await resolveAuthenticatedUser(req);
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

      const db = getDb();
      const aiSettings = isSupabaseConfigured()
        ? await getAiSettingsFromSupabase()
        : db.aiSettings;

      if (aiSettings.aiEnabled === false) {
        res.status(503).json({
          error: 'مساعد KRYPTON AI متوقف مؤقتاً من قبل الإدارة.',
        });
        return;
      }

      const sessionId =
        parsed.data.sessionId || `ai-${crypto.randomBytes(6).toString('hex')}`;
      const userRecord = req.userRecord
        ? await resolveAuthenticatedUser(req)
        : null;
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
  // PROTECTED MULTI-ADMIN RBAC DASHBOARD ROUTES (EMAIL ALLOWLIST)
  // ==================================================

  app.get(
    '/api/admin/overview',
    requirePermission('overview'),
    async (_req: AuthenticatedRequest, res) => {
      const [supaHealth, providerCfg, verifSettings] = await Promise.all([
        checkSupabaseHealth(),
        resolveActiveProviderConfig(),
        getVerificationSettings(),
      ]);
      const aiMetrics = getAiRuntimeMetrics();

      if (isSupabaseConfigured()) {
        const pkgRes = await fetchAllPackagesFromSupabase();
        const packages =
          pkgRes.ok && pkgRes.packages.length > 0
            ? pkgRes.packages
            : DEFAULT_PACKAGES;
        const pkgMap = new Map(packages.map((p) => [p.id, p]));

        const [
          users,
          allowlist,
          orders,
          recentChecks,
          complaints,
          aiConversations,
          aiSettings,
          auditLogs,
        ] = await Promise.all([
          listAllUsersFromSupabase(500),
          listAdminAllowlistFromSupabase(),
          listAllOrdersInSupabase(pkgMap),
          listRecentCheckLogsFromSupabase(200),
          listAllComplaintsInSupabase(),
          listAiConversationsFromSupabase(80),
          getAiSettingsFromSupabase(),
          listAuditLogsFromSupabase(50),
        ]);

        const aiRequestsTotal = Math.max(
          aiMetrics.requestsTotal,
          aiConversations.reduce(
            (sum, c) =>
              sum + c.turns.filter((t) => t.role === 'user').length,
            0
          )
        );

        const overview: AdminOverviewData = {
          stats: computeOverviewStats({
            users,
            orders,
            checkLogs: recentChecks,
            complaints,
            aiConversationsCount: aiConversations.length,
            aiRequestsTotal,
            providerAvailable: providerCfg.enabled,
          }),
          charts: buildChartsPayload({
            users,
            orders,
            checkLogs: recentChecks,
          }),
          orders,
          packages,
          recentChecks: recentChecks.slice(0, 40),
          complaints,
          aiConversations,
          aiSettings: {
            ...aiSettings,
            metrics: aiMetrics,
          },
          apiProvider: toPublicProviderConfig(providerCfg),
          supabaseConnected: supaHealth.connected,
          recentUsers: buildAdminUserSummaries({
            users,
            orders,
            complaints,
            allowlist,
          }).slice(0, 10),
          recentAuditLogs: auditLogs.slice(0, 15),
          systemHealth: {
            freeFireApi: providerCfg.enabled
              ? providerCfg.lastStatus === 'error'
                ? 'error'
                : 'healthy'
              : 'unconfigured',
            supabase: supaHealth.connected
              ? 'healthy'
              : supaHealth.configured
              ? 'error'
              : 'unconfigured',
            resendMail: process.env.RESEND_API_KEY?.trim()
              ? 'healthy'
              : 'unconfigured',
            aiAssistant: isAiAssistantConfigured() ? 'healthy' : 'unconfigured',
            humanVerification: verifSettings.enabled ? 'active' : 'disabled',
            flexyPayment: getFlexyOoredooNumber() ? 'configured' : 'unconfigured',
          },
        };
        res.json(overview);
        return;
      }

      const db = getDb();
      const aiRequestsTotal = Math.max(
        aiMetrics.requestsTotal,
        db.aiConversations.reduce(
          (sum, c) => sum + c.turns.filter((t) => t.role === 'user').length,
          0
        )
      );
      const overview: AdminOverviewData = {
        stats: computeOverviewStats({
          users: db.users,
          orders: db.orders,
          checkLogs: db.checkLogs,
          complaints: db.complaints,
          aiConversationsCount: db.aiConversations.length,
          aiRequestsTotal,
          providerAvailable: providerCfg.enabled,
        }),
        charts: buildChartsPayload({
          users: db.users,
          orders: db.orders,
          checkLogs: db.checkLogs,
        }),
        orders: db.orders,
        packages: db.packages,
        recentChecks: db.checkLogs.slice(0, 40),
        complaints: db.complaints,
        aiConversations: db.aiConversations,
        aiSettings: {
          ...db.aiSettings,
          metrics: aiMetrics,
        },
        apiProvider: toPublicProviderConfig(providerCfg),
        supabaseConnected: supaHealth.connected,
        recentUsers: buildAdminUserSummaries({
          users: db.users,
          orders: db.orders,
          complaints: db.complaints,
          allowlist: db.adminAllowlist,
        }).slice(0, 10),
        recentAuditLogs: db.adminAuditLogs.slice(0, 15),
        systemHealth: {
          freeFireApi: providerCfg.enabled
            ? providerCfg.lastStatus === 'error'
              ? 'error'
              : 'healthy'
            : 'unconfigured',
          supabase: supaHealth.connected
            ? 'healthy'
            : supaHealth.configured
            ? 'error'
            : 'unconfigured',
          resendMail: process.env.RESEND_API_KEY?.trim()
            ? 'healthy'
            : 'unconfigured',
          aiAssistant: isAiAssistantConfigured() ? 'healthy' : 'unconfigured',
          humanVerification: verifSettings.enabled ? 'active' : 'disabled',
          flexyPayment: getFlexyOoredooNumber() ? 'configured' : 'unconfigured',
        },
      };
      res.json(overview);
    }
  );

  // User Management Endpoints
  app.get(
    '/api/admin/users',
    requirePermission('users'),
    async (_req, res) => {
      if (isSupabaseConfigured()) {
        const [users, orders, complaints, allowlist] = await Promise.all([
          listAllUsersFromSupabase(500),
          listAllOrdersInSupabase(),
          listAllComplaintsInSupabase(),
          listAdminAllowlistFromSupabase(),
        ]);
        res.json({
          users: buildAdminUserSummaries({
            users,
            orders,
            complaints,
            allowlist,
          }),
        });
        return;
      }
      const db = getDb();
      res.json({
        users: buildAdminUserSummaries({
          users: db.users,
          orders: db.orders,
          complaints: db.complaints,
          allowlist: db.adminAllowlist,
        }),
      });
    }
  );

  app.get(
    '/api/admin/users/:id/detail',
    requirePermission('users'),
    async (req, res) => {
      const targetId = String(req.params.id || '');
      if (isSupabaseConfigured()) {
        const [targetUser, orders, complaints, checkLogs, allowlist] =
          await Promise.all([
            findUserByIdFromSupabase(targetId),
            listOrdersByUserInSupabase(targetId),
            listComplaintsByUserInSupabase(targetId),
            listRecentCheckLogsFromSupabase(200),
            listAdminAllowlistFromSupabase(),
          ]);
        if (!targetUser) {
          res.status(404).json({ error: 'المستخدم غير موجود.' });
          return;
        }
        const summary = buildAdminUserSummaries({
          users: [targetUser],
          orders,
          complaints,
          allowlist,
        })[0];
        const userChecks = checkLogs.filter(
          (l) =>
            l.userId === targetUser.id ||
            (targetUser.favoriteUid && l.uid === targetUser.favoriteUid)
        );
        const detail: AdminUserDetail = {
          user: summary,
          orders,
          complaints,
          checkLogs: userChecks,
        };
        res.json(detail);
        return;
      }

      const db = getDb();
      const targetUser = db.users.find((u) => u.id === targetId);
      if (!targetUser) {
        res.status(404).json({ error: 'المستخدم غير موجود.' });
        return;
      }
      const orders = db.orders.filter((o) => o.userId === targetUser.id);
      const complaints = db.complaints.filter((c) => c.userId === targetUser.id);
      const checkLogs = db.checkLogs.filter(
        (l) =>
          l.userId === targetUser.id ||
          (targetUser.favoriteUid && l.uid === targetUser.favoriteUid)
      );
      const summary = buildAdminUserSummaries({
        users: [targetUser],
        orders,
        complaints,
        allowlist: db.adminAllowlist,
      })[0];
      const detail: AdminUserDetail = {
        user: summary,
        orders,
        complaints,
        checkLogs,
      };
      res.json(detail);
    }
  );

  function toSafeCsvCell(value: unknown): string {
    let str = value === null || value === undefined ? '' : String(value);
    if (/^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    return `"${str.replace(/"/g, '""')}"`;
  }

  app.get(
    '/api/admin/export/users',
    requirePermission('users'),
    async (req: AuthenticatedRequest, res) => {
      const format = String(req.query.format || 'csv').toLowerCase();
      const summaries = isSupabaseConfigured()
        ? buildAdminUserSummaries({
            users: await listAllUsersFromSupabase(1000),
            orders: await listAllOrdersInSupabase(),
            complaints: await listAllComplaintsInSupabase(),
            allowlist: await listAdminAllowlistFromSupabase(),
          })
        : (() => {
            const db = getDb();
            return buildAdminUserSummaries({
              users: db.users,
              orders: db.orders,
              complaints: db.complaints,
              allowlist: db.adminAllowlist,
            });
          })();

      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'admin',
        actorRole: req.adminAccess?.adminRole ?? 'admin',
        action: 'USERS_EXPORTED',
        targetType: 'export',
        details: { format, count: summaries.length },
        ipAddress: getClientIp(req),
      });

      if (format === 'json') {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="krypton-users.json"'
        );
        res.send(JSON.stringify({ users: summaries }, null, 2));
        return;
      }

      const header = [
        'id',
        'fullName',
        'username',
        'email',
        'phone',
        'favoriteUid',
        'emailVerified',
        'status',
        'authProvider',
        'adminRole',
        'ordersCount',
        'totalSpentDzd',
        'complaintsCount',
        'createdAt',
        'lastLoginAt',
      ];
      const rows = summaries.map((u) =>
        [
          u.id,
          u.fullName || u.username,
          u.username,
          u.email,
          u.phone,
          u.favoriteUid || '',
          u.emailVerified,
          u.status,
          u.authProvider,
          u.adminRole || 'user',
          u.ordersCount,
          u.totalSpentDzd,
          u.complaintsCount,
          u.createdAt,
          u.lastLoginAt || '',
        ]
          .map(toSafeCsvCell)
          .join(',')
      );
      const csv = `\uFEFF${[header.join(','), ...rows].join('\r\n')}`;
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="krypton-users.csv"'
      );
      res.send(csv);
    }
  );

  app.get(
    '/api/admin/export/orders',
    requirePermission('orders'),
    async (req: AuthenticatedRequest, res) => {
      const format = String(req.query.format || 'csv').toLowerCase();
      const orders = isSupabaseConfigured()
        ? await listAllOrdersInSupabase()
        : getDb().orders;

      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'admin',
        actorRole: req.adminAccess?.adminRole ?? 'admin',
        action: 'ORDERS_EXPORTED',
        targetType: 'export',
        details: { format, count: orders.length },
        ipAddress: getClientIp(req),
      });

      if (format === 'json') {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="krypton-orders.json"'
        );
        res.send(JSON.stringify({ orders }, null, 2));
        return;
      }

      const header = [
        'orderCode',
        'playerUid',
        'playerNickname',
        'region',
        'packageName',
        'totalDiamonds',
        'amountDzd',
        'paymentMethod',
        'paymentReference',
        'customerPhone',
        'status',
        'adminNote',
        'createdAt',
        'updatedAt',
      ];
      const rows = orders.map((o) =>
        [
          o.orderCode,
          o.playerUid,
          o.playerNickname,
          o.region,
          o.packageName,
          o.totalDiamonds,
          o.amountDzd,
          o.paymentMethod,
          o.paymentReference,
          o.customerPhone,
          o.status,
          o.adminNote || '',
          o.createdAt,
          o.updatedAt,
        ]
          .map(toSafeCsvCell)
          .join(',')
      );
      const csv = `\uFEFF${[header.join(','), ...rows].join('\r\n')}`;
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="krypton-orders.csv"'
      );
      res.send(csv);
    }
  );

  app.patch(
    '/api/admin/users/:id/status',
    requirePermission('users'),
    async (req: AuthenticatedRequest, res) => {
      const parsed = UpdateUserStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'حالة الحساب غير صالحة.' });
        return;
      }
      const targetId = String(req.params.id || '');
      if (req.userRecord?.id === targetId) {
        res.status(403).json({ error: 'لا يمكنك تعليق حسابك الشخصي.' });
        return;
      }

      let targetUser: StoredUserRecord | null = null;
      if (isSupabaseConfigured()) {
        targetUser = await findUserByIdFromSupabase(targetId);
        if (!targetUser) {
          res.status(404).json({ error: 'المستخدم غير موجود.' });
          return;
        }
        const resUpdate = await updateUserInSupabase(targetId, {
          status: parsed.data.status,
        });
        if (!resUpdate.ok) {
          res.status(500).json({ error: resUpdate.error || 'تعذّر التحديث.' });
          return;
        }
        targetUser.status = parsed.data.status;
      } else {
        const db = getDb();
        targetUser = db.users.find((u) => u.id === targetId) || null;
        if (!targetUser) {
          res.status(404).json({ error: 'المستخدم غير موجود.' });
          return;
        }
        targetUser.status = parsed.data.status;
        saveDb();
      }

      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'admin',
        actorRole: req.adminAccess?.adminRole ?? 'admin',
        action:
          parsed.data.status === 'suspended'
            ? 'USER_SUSPENDED'
            : 'USER_REACTIVATED',
        targetType: 'user',
        targetId: targetUser.id,
        targetEmail: targetUser.email,
        ipAddress: getClientIp(req),
      });

      res.json({
        user: await buildPublicUserWithAccess(targetUser),
      });
    }
  );

  // Multi-Admin Email Allowlist & Invitations (Super Admin / 'admins' permission)
  app.get(
    '/api/admin/admins',
    requirePermission('admins'),
    async (req: AuthenticatedRequest, res) => {
      const list = isSupabaseConfigured()
        ? await listAdminAllowlistFromSupabase()
        : getDb().adminAllowlist;
      res.json({
        admins: list.map(toPublicAllowlistEntry),
        ownerEmails: getOwnerAdminEmailsFromEnv(),
        currentAdminEmail: req.userRecord?.email ?? null,
        allPermissions: ALL_ADMIN_PERMISSIONS,
        defaultRolePermissions: DEFAULT_ROLE_PERMISSIONS,
      });
    }
  );

  app.post(
    '/api/admin/admins/invite',
    requirePermission('admins'),
    async (req: AuthenticatedRequest, res) => {
      const parsed = InviteAdminSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error:
            parsed.error.issues[0]?.message ?? 'بيانات دعوة المشرف غير صالحة.',
        });
        return;
      }

      const emailNorm = parsed.data.email.toLowerCase();
      if (emailNorm === req.userRecord?.email.toLowerCase()) {
        res.status(400).json({ error: 'لا يمكنك دعوة بريدك الحالي.' });
        return;
      }
      if (
        parsed.data.adminRole === 'super_admin' &&
        req.adminAccess?.adminRole !== 'super_admin'
      ) {
        res.status(403).json({
          error: 'فقط Super Admin يمكنه تعيين مستوى Super Admin.',
        });
        return;
      }

      const existing = isSupabaseConfigured()
        ? await findAdminAllowlistByEmailFromSupabase(emailNorm)
        : getDb().adminAllowlist.find((a) => a.email === emailNorm) || null;

      if (existing && existing.inviteStatus !== 'revoked') {
        res.status(409).json({
          error: 'هذا البريد الإلكتروني مضاف مسبقاً في قائمة الإدارة.',
        });
        return;
      }

      const rawInviteToken = crypto.randomBytes(24).toString('hex');
      const nowIso = new Date().toISOString();
      const expiresIso = new Date(
        Date.now() + 7 * 24 * 60 * 60 * 1000
      ).toISOString();
      const assignedPerms: AdminPermission[] =
        parsed.data.adminRole === 'super_admin'
          ? [...ALL_ADMIN_PERMISSIONS]
          : parsed.data.permissions && parsed.data.permissions.length > 0
          ? parsed.data.permissions
          : [...DEFAULT_ROLE_PERMISSIONS[parsed.data.adminRole]];

      const record: StoredAdminAllowlistRecord = {
        id: existing?.id || crypto.randomUUID(),
        email: emailNorm,
        adminRole: parsed.data.adminRole,
        permissions: assignedPerms,
        inviteStatus: 'pending_invite',
        accountStatus: 'active',
        inviteTokenHash: hashToken(rawInviteToken),
        inviteExpiresAt: expiresIso,
        invitedByEmail: req.userRecord?.email || null,
        addedAt: existing?.addedAt || nowIso,
        acceptedAt: null,
        lastLoginAt: existing?.lastLoginAt || null,
      };

      if (isSupabaseConfigured()) {
        const upserted = await upsertAdminAllowlistInSupabase(record);
        if (!upserted.ok || !upserted.record) {
          res.status(500).json({
            error: upserted.error || 'تعذّر حفظ دعوة المشرف.',
          });
          return;
        }
        Object.assign(record, upserted.record);
      } else {
        const db = getDb();
        if (existing) {
          const idx = db.adminAllowlist.findIndex((a) => a.id === existing.id);
          if (idx >= 0) db.adminAllowlist[idx] = record;
        } else {
          db.adminAllowlist.unshift(record);
        }
        saveDb();
      }

      const inviteUrl = `${getAppBaseUrl(req)}/admin`;
      let emailSent = false;
      if (process.env.RESEND_API_KEY?.trim()) {
        const mailRes = await sendEmailWithResend({
          to: emailNorm,
          subject: 'دعوة انضمام إلى إدارة KRYPTON FF',
          html: `<div style="background:#090D12;color:#F8FAFC;padding:24px;font-family:sans-serif;direction:rtl;"><h2>دعوة إدارية — KRYPTON FF</h2><p>تمت دعوتك بصلاحية <strong>${record.adminRole}</strong> بواسطة ${req.userRecord?.email || 'Super Admin'}.</p><p>قم بإنشاء حساب أو تسجيل الدخول بنفس هذا البريد وتأكيده، ثم افتح لوحة الإدارة عبر الرابط التالي:</p><p><a href="${inviteUrl}" style="color:#18B982;">${inviteUrl}</a></p></div>`,
          text: `تمت دعوتك لإدارة KRYPTON FF بصلاحية ${record.adminRole}. سجّل الدخول وأكّد بريدك الإلكتروني ثم افتح: ${inviteUrl}`,
        });
        emailSent = mailRes.ok;
      }

      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'super_admin',
        actorRole: req.adminAccess?.adminRole ?? 'super_admin',
        action: 'ADMIN_INVITED',
        targetType: 'admin',
        targetId: record.id,
        targetEmail: record.email,
        details: {
          adminRole: record.adminRole,
          permissions: record.permissions,
          emailSent,
        },
        ipAddress: getClientIp(req),
      });

      res.status(201).json({
        entry: toPublicAllowlistEntry(record),
        emailSent,
        message: emailSent
          ? 'تم إرسال دعوة الإدارة إلى البريد الإلكتروني بنجاح.'
          : 'تمت إضافة البريد إلى قائمة الدعوات المعلقة (فعّل RESEND_API_KEY لإرسال البريد تلقائياً).',
      });
    }
  );

  app.post(
    '/api/admin/admins/:id/resend-invite',
    requirePermission('admins'),
    async (req: AuthenticatedRequest, res) => {
      const targetId = String(req.params.id || '');
      const list = isSupabaseConfigured()
        ? await listAdminAllowlistFromSupabase()
        : getDb().adminAllowlist;
      const target = list.find((a) => a.id === targetId);
      if (!target) {
        res.status(404).json({ error: 'سجل المشرف غير موجود.' });
        return;
      }
      if (target.inviteStatus !== 'pending_invite') {
        res.status(400).json({ error: 'الدعوة تم تفعيلها أو إلغاؤها مسبقاً.' });
        return;
      }

      const rawToken = crypto.randomBytes(24).toString('hex');
      target.inviteTokenHash = hashToken(rawToken);
      target.inviteExpiresAt = new Date(
        Date.now() + 7 * 24 * 60 * 60 * 1000
      ).toISOString();

      if (isSupabaseConfigured()) {
        await upsertAdminAllowlistInSupabase(target);
      } else {
        saveDb();
      }

      const inviteUrl = `${getAppBaseUrl(req)}/admin`;
      let emailSent = false;
      if (process.env.RESEND_API_KEY?.trim()) {
        const mailRes = await sendEmailWithResend({
          to: target.email,
          subject: 'تذكير: دعوة إدارة KRYPTON FF',
          html: `<div style="background:#090D12;color:#F8FAFC;padding:24px;font-family:sans-serif;direction:rtl;"><h2>تذكير بالدعوة الإدارية</h2><p>سجّل الدخول ببريدك المؤكد ثم ادخل إلى لوحة الإدارة:</p><p><a href="${inviteUrl}" style="color:#18B982;">${inviteUrl}</a></p></div>`,
        });
        emailSent = mailRes.ok;
      }

      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'super_admin',
        actorRole: req.adminAccess?.adminRole ?? 'super_admin',
        action: 'ADMIN_INVITE_RESENT',
        targetType: 'admin',
        targetId: target.id,
        targetEmail: target.email,
        details: { emailSent },
        ipAddress: getClientIp(req),
      });

      res.json({
        entry: toPublicAllowlistEntry(target),
        emailSent,
        message: emailSent
          ? 'تمت إعادة إرسال الدعوة بالبريد الإلكتروني.'
          : 'تم تجديد صلاحية الدعوة (RESEND_API_KEY غير مفعّل).',
      });
    }
  );

  app.patch(
    '/api/admin/admins/:id',
    requirePermission('admins'),
    async (req: AuthenticatedRequest, res) => {
      const parsed = UpdateAdminSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات تحديث المشرف غير صالحة.' });
        return;
      }

      const targetId = String(req.params.id || '');
      const list = isSupabaseConfigured()
        ? await listAdminAllowlistFromSupabase()
        : getDb().adminAllowlist;
      const target = list.find((a) => a.id === targetId);
      if (!target) {
        res.status(404).json({ error: 'سجل المشرف غير موجود.' });
        return;
      }

      if (target.email === req.userRecord?.email.toLowerCase()) {
        res.status(403).json({
          error: 'لا يمكنك تعديل صلاحياتك أو تعليق حسابك بنفسك.',
        });
        return;
      }

      if (
        (target.adminRole === 'super_admin' ||
          parsed.data.adminRole === 'super_admin') &&
        req.adminAccess?.adminRole !== 'super_admin'
      ) {
        res.status(403).json({
          error: 'فقط Super Admin يمكنه إدارة حسابات Super Admin.',
        });
        return;
      }

      const activeSuperAdmins = list.filter(
        (a) =>
          a.adminRole === 'super_admin' &&
          a.inviteStatus === 'active' &&
          a.accountStatus === 'active'
      );
      const isTargetLastSuperAdmin =
        target.adminRole === 'super_admin' &&
        target.inviteStatus === 'active' &&
        target.accountStatus === 'active' &&
        activeSuperAdmins.length <= 1;

      if (
        isTargetLastSuperAdmin &&
        ((parsed.data.adminRole && parsed.data.adminRole !== 'super_admin') ||
          parsed.data.accountStatus === 'suspended')
      ) {
        res.status(409).json({
          error: 'لا يمكن تعليق أو تخفيض رتبة آخر Super Admin نشط في النظام.',
        });
        return;
      }

      if (parsed.data.adminRole) {
        target.adminRole = parsed.data.adminRole;
        target.permissions =
          parsed.data.adminRole === 'super_admin'
            ? [...ALL_ADMIN_PERMISSIONS]
            : parsed.data.permissions?.length
            ? parsed.data.permissions
            : [...DEFAULT_ROLE_PERMISSIONS[parsed.data.adminRole]];
      } else if (parsed.data.permissions) {
        target.permissions =
          target.adminRole === 'super_admin'
            ? [...ALL_ADMIN_PERMISSIONS]
            : parsed.data.permissions;
      }

      if (parsed.data.accountStatus) {
        target.accountStatus = parsed.data.accountStatus;
      }

      if (isSupabaseConfigured()) {
        const saved = await upsertAdminAllowlistInSupabase(target);
        if (!saved.ok) {
          res.status(500).json({ error: saved.error || 'تعذّر التحديث.' });
          return;
        }
      } else {
        saveDb();
      }

      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'super_admin',
        actorRole: req.adminAccess?.adminRole ?? 'super_admin',
        action: 'ADMIN_UPDATED',
        targetType: 'admin',
        targetId: target.id,
        targetEmail: target.email,
        details: {
          adminRole: target.adminRole,
          accountStatus: target.accountStatus,
          permissions: target.permissions,
        },
        ipAddress: getClientIp(req),
      });

      res.json({ entry: toPublicAllowlistEntry(target) });
    }
  );

  app.delete(
    '/api/admin/admins/:id',
    requirePermission('admins'),
    async (req: AuthenticatedRequest, res) => {
      const targetId = String(req.params.id || '');
      const list = isSupabaseConfigured()
        ? await listAdminAllowlistFromSupabase()
        : getDb().adminAllowlist;
      const target = list.find((a) => a.id === targetId);
      if (!target) {
        res.status(404).json({ error: 'سجل المشرف غير موجود.' });
        return;
      }

      if (target.email === req.userRecord?.email.toLowerCase()) {
        res.status(403).json({
          error: 'لا يمكنك سحب صلاحيات الإدارة من نفسك.',
        });
        return;
      }

      if (
        target.adminRole === 'super_admin' &&
        req.adminAccess?.adminRole !== 'super_admin'
      ) {
        res.status(403).json({
          error: 'فقط Super Admin يمكنه سحب صلاحيات Super Admin.',
        });
        return;
      }

      const activeSuperAdmins = list.filter(
        (a) =>
          a.adminRole === 'super_admin' &&
          a.inviteStatus === 'active' &&
          a.accountStatus === 'active'
      );
      if (
        target.adminRole === 'super_admin' &&
        target.inviteStatus === 'active' &&
        target.accountStatus === 'active' &&
        activeSuperAdmins.length <= 1
      ) {
        res.status(409).json({
          error: 'حماية النظام: لا يمكن حذف أو سحب صلاحيات آخر Super Admin نشط.',
        });
        return;
      }

      if (target.inviteStatus === 'revoked') {
        if (isSupabaseConfigured()) {
          await deleteAdminAllowlistInSupabase(target.id);
        } else {
          const db = getDb();
          db.adminAllowlist = db.adminAllowlist.filter((a) => a.id !== target.id);
          saveDb();
        }
      } else {
        target.inviteStatus = 'revoked';
        target.accountStatus = 'suspended';
        target.inviteTokenHash = null;
        target.inviteExpiresAt = null;
        if (isSupabaseConfigured()) {
          await upsertAdminAllowlistInSupabase(target);
        } else {
          saveDb();
        }
      }

      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'super_admin',
        actorRole: req.adminAccess?.adminRole ?? 'super_admin',
        action: 'ADMIN_PRIVILEGES_REVOKED',
        targetType: 'admin',
        targetId: target.id,
        targetEmail: target.email,
        ipAddress: getClientIp(req),
      });

      res.json({ ok: true });
    }
  );

  // Immutable Activity & Audit Logs (Read-only)
  app.get(
    '/api/admin/logs',
    requirePermission('logs'),
    async (_req, res) => {
      const logs = isSupabaseConfigured()
        ? await listAuditLogsFromSupabase(200)
        : getDb().adminAuditLogs;
      res.json({ logs });
    }
  );

  // CMS & Platform Management Endpoints
  app.get(
    '/api/admin/cms/gallery',
    requirePermission('gallery'),
    async (_req, res) => {
      res.json({ gallery: await getCmsGallery() });
    }
  );

  app.put(
    '/api/admin/cms/gallery',
    requirePermission('gallery'),
    async (req: AuthenticatedRequest, res) => {
      const raw = req.body?.gallery;
      if (!Array.isArray(raw) || raw.length === 0) {
        res.status(400).json({ error: 'قائمة صور المعرض مطلوبة.' });
        return;
      }
      const saved = await saveCmsGallery(raw);
      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'admin',
        actorRole: req.adminAccess?.adminRole ?? 'admin',
        action: 'CMS_GALLERY_UPDATED',
        targetType: 'cms_gallery',
        details: { count: saved.length },
        ipAddress: getClientIp(req),
      });
      res.json({ gallery: saved });
    }
  );

  app.get(
    '/api/admin/cms/faqs',
    requirePermission('faqs'),
    async (_req, res) => {
      res.json({ faqs: await getCmsFaqs() });
    }
  );

  app.put(
    '/api/admin/cms/faqs',
    requirePermission('faqs'),
    async (req: AuthenticatedRequest, res) => {
      const raw = req.body?.faqs;
      if (!Array.isArray(raw) || raw.length === 0) {
        res.status(400).json({ error: 'قائمة الأسئلة الشائعة مطلوبة.' });
        return;
      }
      const saved = await saveCmsFaqs(raw);
      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'admin',
        actorRole: req.adminAccess?.adminRole ?? 'admin',
        action: 'CMS_FAQS_UPDATED',
        targetType: 'cms_faqs',
        details: { count: saved.length },
        ipAddress: getClientIp(req),
      });
      res.json({ faqs: saved });
    }
  );

  app.get(
    '/api/admin/cms/content',
    requirePermission('content'),
    async (_req, res) => {
      res.json({ websiteContent: await getWebsiteContent() });
    }
  );

  app.put(
    '/api/admin/cms/content',
    requirePermission('content'),
    async (req: AuthenticatedRequest, res) => {
      const current = await getWebsiteContent();
      const next = { ...current, ...(req.body?.websiteContent || req.body || {}) };
      const saved = await saveWebsiteContent(next);
      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'admin',
        actorRole: req.adminAccess?.adminRole ?? 'admin',
        action: 'WEBSITE_CONTENT_UPDATED',
        targetType: 'website_content',
        ipAddress: getClientIp(req),
      });
      res.json({ websiteContent: saved });
    }
  );

  app.get(
    '/api/admin/settings/verification',
    requirePermission('verification'),
    async (_req, res) => {
      res.json({ verification: await getVerificationSettings() });
    }
  );

  app.put(
    '/api/admin/settings/verification',
    requirePermission('verification'),
    async (req: AuthenticatedRequest, res) => {
      const current = await getVerificationSettings();
      const body = req.body?.verification || req.body || {};
      const next = {
        ...current,
        ...body,
        enabled:
          typeof body.enabled === 'boolean' ? body.enabled : current.enabled,
      };
      const saved = await saveVerificationSettings(next);
      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'admin',
        actorRole: req.adminAccess?.adminRole ?? 'admin',
        action: 'VERIFICATION_SETTINGS_UPDATED',
        targetType: 'settings',
        details: { enabled: saved.enabled },
        ipAddress: getClientIp(req),
      });
      res.json({ verification: saved });
    }
  );

  app.get(
    '/api/admin/settings/security',
    requirePermission('security'),
    async (_req, res) => {
      res.json({ security: await getSecuritySettings() });
    }
  );

  app.put(
    '/api/admin/settings/security',
    requirePermission('security'),
    async (req: AuthenticatedRequest, res) => {
      const current = await getSecuritySettings();
      const body = req.body?.security || req.body || {};
      const next = { ...current, ...body };
      const saved = await saveSecuritySettings(next);
      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'admin',
        actorRole: req.adminAccess?.adminRole ?? 'admin',
        action: 'SECURITY_SETTINGS_UPDATED',
        targetType: 'settings',
        ipAddress: getClientIp(req),
      });
      res.json({ security: saved });
    }
  );

  app.get(
    '/api/admin/settings/system',
    requirePermission('settings'),
    async (_req, res) => {
      res.json({ system: await getSystemSettings() });
    }
  );

  app.put(
    '/api/admin/settings/system',
    requirePermission('settings'),
    async (req: AuthenticatedRequest, res) => {
      const current = await getSystemSettings();
      const body = req.body?.system || req.body || {};
      const next = { ...current, ...body };
      const saved = await saveSystemSettings(next);
      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'admin',
        actorRole: req.adminAccess?.adminRole ?? 'admin',
        action: 'SYSTEM_SETTINGS_UPDATED',
        targetType: 'settings',
        details: { maintenanceMode: saved.maintenanceMode },
        ipAddress: getClientIp(req),
      });
      res.json({ system: saved });
    }
  );

  app.post(
    '/api/admin/notifications/broadcast',
    requirePermission('notifications'),
    async (req: AuthenticatedRequest, res) => {
      const parsed = BroadcastNotificationSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات الإشعار غير صالحة.' });
        return;
      }

      const db = getDb();
      const users = isSupabaseConfigured()
        ? await listAllUsersFromSupabase(500)
        : db.users;

      const targets =
        parsed.data.target === 'user' && parsed.data.userId
          ? users.filter((u) => u.id === parsed.data.userId)
          : users.filter((u) => u.status !== 'suspended');

      const nowIso = new Date().toISOString();
      let sentCount = 0;

      for (const u of targets) {
        const note: UserNotification = {
          id: crypto.randomUUID(),
          userId: u.id,
          type: 'system_notice',
          title: parsed.data.title,
          body: parsed.data.body,
          read: false,
          createdAt: nowIso,
        };
        if (isSupabaseConfigured()) {
          await persistNotificationToSupabase(note).catch(() => {});
        } else {
          db.notifications.unshift(note);
        }
        sentCount += 1;
      }
      if (!isSupabaseConfigured()) {
        saveDb();
      }

      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'admin',
        actorRole: req.adminAccess?.adminRole ?? 'admin',
        action: 'NOTIFICATION_BROADCAST',
        targetType: 'notification',
        details: { target: parsed.data.target, sentCount },
        ipAddress: getClientIp(req),
      });

      res.json({ ok: true, sentCount });
    }
  );

  // Protected Admin-only Supabase Diagnostic Endpoint
  app.get(
    '/api/admin/supabase-status',
    requirePermission('settings'),
    async (_req, res) => {
      const diagnostics = await getSupabaseDiagnostics();
      res.json(diagnostics);
    }
  );

  // Admin External Free Fire API Provider Management (persisted + SSRF-safe)
  app.get(
    '/api/admin/provider',
    requirePermission('providers'),
    async (req: AuthenticatedRequest, res) => {
      const cfg = await resolveActiveProviderConfig();
      const isSuperAdmin = req.adminAccess?.adminRole === 'super_admin';
      res.json({
        provider: toPublicProviderConfig(cfg, { includeKeyMeta: isSuperAdmin }),
      });
    }
  );

  app.put(
    '/api/admin/provider',
    requirePermission('providers'),
    async (req: AuthenticatedRequest, res) => {
      const parsed = UpdateProviderSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error:
            parsed.error.issues[0]?.message ?? 'بيانات مزود Free Fire API غير صالحة.',
        });
        return;
      }

      const isSuperAdmin = req.adminAccess?.adminRole === 'super_admin';
      if (
        (parsed.data.apiKey !== undefined || parsed.data.clearApiKey) &&
        !isSuperAdmin
      ) {
        res.status(403).json({
          error: 'فقط Super Admin يملك صلاحية تعديل أو حذف مفتاح API.',
        });
        return;
      }

      const updated = await updateActiveProviderConfig(parsed.data);
      if (!updated.ok) {
        res.status(400).json({ error: updated.error });
        return;
      }

      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'admin',
        actorRole: req.adminAccess?.adminRole ?? 'admin',
        action: 'API_PROVIDER_UPDATED',
        targetType: 'provider',
        details: {
          enabled: updated.config.enabled,
          baseUrl: updated.config.baseUrl,
          hasApiKey: updated.config.hasApiKey,
          timeoutMs: updated.config.timeoutMs,
          rateLimitPerMinute: updated.config.rateLimitPerMinute,
          cacheTtlSeconds: updated.config.cacheTtlSeconds,
        },
        ipAddress: getClientIp(req),
      });

      res.json({
        provider: toPublicProviderConfig(updated.config, {
          includeKeyMeta: isSuperAdmin,
        }),
      });
    }
  );

  app.post(
    '/api/admin/provider/test',
    requirePermission('providers'),
    async (req: AuthenticatedRequest, res) => {
      const isSuperAdmin = req.adminAccess?.adminRole === 'super_admin';
      const result = await testActiveProviderConnection();
      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'admin',
        actorRole: req.adminAccess?.adminRole ?? 'admin',
        action: 'PROVIDER_CONNECTION_TESTED',
        targetType: 'provider',
        details: {
          status: result.status,
          statusLabel: result.statusLabel,
          latencyMs: result.latencyMs,
        },
        ipAddress: getClientIp(req),
      });
      res.json({
        provider: toPublicProviderConfig(result.config, {
          includeKeyMeta: isSuperAdmin,
        }),
        test: {
          ok: result.ok,
          status: result.status,
          statusLabel: result.statusLabel,
          httpStatus: result.httpStatus,
          message: result.message,
          capabilities: result.capabilities,
          latencyMs: result.latencyMs,
          testedAt: result.testedAt,
        },
      });
    }
  );

  // Dedicated SUPER_ADMIN-only Free Fire API Key Manager
  app.get(
    '/api/admin/provider/key',
    requireSuperAdmin,
    async (_req, res) => {
      const cfg = await resolveActiveProviderConfig();
      const pub = toPublicProviderConfig(cfg, { includeKeyMeta: true });
      res.json({
        keyStatus: {
          hasApiKey: pub.hasApiKey,
          apiKeyLast4: pub.apiKeyLast4 ?? null,
          apiKeyUpdatedAt: pub.apiKeyUpdatedAt ?? null,
          apiKeyDisabled: Boolean(pub.apiKeyDisabled),
          apiKeySource: pub.apiKeySource ?? 'none',
          lastStatus: pub.lastStatus,
          lastTestedAt: pub.lastTestedAt,
          lastError: pub.lastError,
          lastLatencyMs: pub.lastLatencyMs ?? null,
        },
      });
    }
  );

  app.put(
    '/api/admin/provider/key',
    requireSuperAdmin,
    async (req: AuthenticatedRequest, res) => {
      const parsed = UpdateProviderApiKeySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error:
            parsed.error.issues[0]?.message ?? 'يرجى إدخال مفتاح API صالح.',
        });
        return;
      }

      const updated = await updateActiveProviderConfig({
        apiKey: parsed.data.apiKey,
      });
      if (!updated.ok) {
        res.status(400).json({ error: updated.error });
        return;
      }

      const pub = toPublicProviderConfig(updated.config, {
        includeKeyMeta: true,
      });
      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'super_admin',
        actorRole: 'super_admin',
        action: 'PROVIDER_API_KEY_UPDATED',
        targetType: 'provider_key',
        details: {
          apiKeyLast4: pub.apiKeyLast4 ?? null,
          apiKeySource: pub.apiKeySource,
        },
        ipAddress: getClientIp(req),
      });

      res.json({
        ok: true,
        message: 'تم تشفير وحفظ مفتاح API وتحديث المزود فوراً.',
        provider: pub,
      });
    }
  );

  app.delete(
    '/api/admin/provider/key',
    requireSuperAdmin,
    async (req: AuthenticatedRequest, res) => {
      const updated = await updateActiveProviderConfig({ clearApiKey: true });
      if (!updated.ok) {
        res.status(400).json({ error: updated.error });
        return;
      }

      const pub = toPublicProviderConfig(updated.config, {
        includeKeyMeta: true,
      });
      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'super_admin',
        actorRole: 'super_admin',
        action: 'PROVIDER_API_KEY_DELETED',
        targetType: 'provider_key',
        details: { hasApiKey: false, apiKeyDisabled: true },
        ipAddress: getClientIp(req),
      });

      res.json({
        ok: true,
        message: 'تم حذف/تعطيل مفتاح API بنجاح وإلغاء الكاش المرتبط به.',
        provider: pub,
      });
    }
  );

  app.post(
    '/api/admin/provider/test-key',
    requireSuperAdmin,
    async (req: AuthenticatedRequest, res) => {
      const parsed = TestProviderApiKeySchema.safeParse(req.body || {});
      const draftKey = parsed.success ? parsed.data.apiKey : undefined;
      const result = await testActiveProviderConnection(draftKey);
      const pub = toPublicProviderConfig(result.config, {
        includeKeyMeta: true,
      });

      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'super_admin',
        actorRole: 'super_admin',
        action: 'PROVIDER_API_KEY_TESTED',
        targetType: 'provider_key',
        details: {
          ok: result.ok,
          statusLabel: result.statusLabel,
          httpStatus: result.httpStatus,
          latencyMs: result.latencyMs,
          testedDraftKey: Boolean(draftKey?.trim()),
        },
        ipAddress: getClientIp(req),
      });

      res.json({
        ok: result.ok,
        status: result.status,
        statusLabel: result.statusLabel,
        httpStatus: result.httpStatus,
        message: result.message,
        latencyMs: result.latencyMs,
        testedAt: result.testedAt,
        provider: pub,
      });
    }
  );

  app.patch(
    '/api/admin/orders/:id',
    requirePermission('orders'),
    async (req: AuthenticatedRequest, res) => {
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

      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'admin',
        actorRole: req.adminAccess?.adminRole ?? 'admin',
        action: 'ORDER_STATUS_UPDATED',
        targetType: 'order',
        targetId: order.id,
        details: { orderCode: order.orderCode, status: order.status },
        ipAddress: getClientIp(req),
      });

      res.json({ order });
    }
  );

  app.post(
    '/api/admin/packages',
    requirePermission('payments'),
    async (req: AuthenticatedRequest, res) => {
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
      } else {
        const db = getDb();
        if (db.packages.some((p) => p.id === newPkg.id)) {
          res.status(409).json({ error: 'يوجد باقة بنفس المعرّف مسبقاً.' });
          return;
        }
        db.packages.push(newPkg);
        saveDb();
      }

      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'admin',
        actorRole: req.adminAccess?.adminRole ?? 'admin',
        action: 'PACKAGE_CREATED',
        targetType: 'package',
        targetId: newPkg.id,
        details: { priceDzd: newPkg.priceDzd },
        ipAddress: getClientIp(req),
      });

      res.status(201).json({ package: newPkg });
    }
  );

  app.patch(
    '/api/admin/packages/:id',
    requirePermission('payments'),
    async (req: AuthenticatedRequest, res) => {
      const parsed = UpdatePackageSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات تحديث الباقة غير صالحة.' });
        return;
      }

      const pkgId = String(req.params.id || '');
      let updatedPkg: DiamondPackage | undefined;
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
        updatedPkg = pkg;
      } else {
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
        updatedPkg = pkg;
      }

      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'admin',
        actorRole: req.adminAccess?.adminRole ?? 'admin',
        action: 'PACKAGE_UPDATED',
        targetType: 'package',
        targetId: updatedPkg.id,
        details: { priceDzd: updatedPkg.priceDzd, active: updatedPkg.active },
        ipAddress: getClientIp(req),
      });

      res.json({ package: updatedPkg });
    }
  );

  app.post(
    '/api/admin/complaints/:id/reply',
    requirePermission('orders'),
    async (req: AuthenticatedRequest, res) => {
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
        senderName: req.userRecord?.fullName || req.userRecord?.username || 'KRYPTON Admin',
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

      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'admin',
        actorRole: req.adminAccess?.adminRole ?? 'admin',
        action: 'COMPLAINT_REPLIED',
        targetType: 'complaint',
        targetId: complaint.id,
        targetEmail: complaint.userEmail,
        details: { complaintCode: complaint.complaintCode, status: complaint.status },
        ipAddress: getClientIp(req),
      });

      res.json({ complaint, notification: note });
    }
  );

  app.patch(
    '/api/admin/complaints/:id/status',
    requirePermission('orders'),
    async (req: AuthenticatedRequest, res) => {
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

      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'admin',
        actorRole: req.adminAccess?.adminRole ?? 'admin',
        action: 'COMPLAINT_STATUS_UPDATED',
        targetType: 'complaint',
        targetId: complaint.id,
        details: { status: complaint.status },
        ipAddress: getClientIp(req),
      });

      res.json({ complaint });
    }
  );

  app.patch(
    '/api/admin/ai-settings',
    requirePermission('ai'),
    async (req: AuthenticatedRequest, res) => {
      const parsed = AdminAiSettingsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'إعدادات الذكاء الاصطناعي غير صالحة.' });
        return;
      }

      const aiSettings = isSupabaseConfigured()
        ? await getAiSettingsFromSupabase()
        : getDb().aiSettings;

      if (parsed.data.aiEnabled !== undefined) {
        aiSettings.aiEnabled = parsed.data.aiEnabled;
      }
      if (parsed.data.autoReplyEnabled !== undefined) {
        aiSettings.autoReplyEnabled = parsed.data.autoReplyEnabled;
      }
      if (parsed.data.autoReplyTemplate !== undefined) {
        aiSettings.autoReplyTemplate = parsed.data.autoReplyTemplate;
      }
      if (parsed.data.rateLimitPerMinute !== undefined) {
        aiSettings.rateLimitPerMinute = parsed.data.rateLimitPerMinute;
      }

      if (isSupabaseConfigured()) {
        await persistAppSettingToSupabase('ai_settings', aiSettings);
      } else {
        saveDb();
      }

      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'admin',
        actorRole: req.adminAccess?.adminRole ?? 'admin',
        action: 'AI_SETTINGS_UPDATED',
        targetType: 'ai_settings',
        details: {
          aiEnabled: aiSettings.aiEnabled,
          autoReplyEnabled: aiSettings.autoReplyEnabled,
          rateLimitPerMinute: aiSettings.rateLimitPerMinute,
        },
        ipAddress: getClientIp(req),
      });

      res.json({
        aiSettings: {
          ...aiSettings,
          metrics: getAiRuntimeMetrics(),
        },
      });
    }
  );

  app.post(
    '/api/admin/ai/test',
    requirePermission('ai'),
    async (req: AuthenticatedRequest, res) => {
      const test = await testGeminiConnection();
      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'admin',
        actorRole: req.adminAccess?.adminRole ?? 'admin',
        action: 'AI_CONNECTION_TESTED',
        targetType: 'ai',
        details: { ok: test.ok, model: test.model, latencyMs: test.latencyMs },
        ipAddress: getClientIp(req),
      });
      res.json({
        test,
        metrics: getAiRuntimeMetrics(),
      });
    }
  );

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
