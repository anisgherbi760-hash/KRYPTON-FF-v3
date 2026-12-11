import fs from 'fs';
import os from 'os';
import path from 'path';
import type {
  AccountCheckLog,
  AdminAllowlistEntry,
  AdminAuditLog,
  AdminPermission,
  AdminRole,
  AiConversationRecord,
  AiSystemSettings,
  ApiProviderPublicConfig,
  CmsFaqItem,
  Complaint,
  DiamondPackage,
  FreeFireProviderType,
  GalleryMediaItem,
  HumanVerificationSettings,
  KryptonChallengeType,
  SecuritySettings,
  ServerRegion,
  SystemSettings,
  TopUpOrder,
  UserNotification,
  WebsiteContentConfig,
} from '../src/types/krypton.ts';
import {
  decryptSecret,
  encryptSecret,
  extractApiKeyLast4,
} from './crypto.ts';

export interface StoredApiProviderConfig extends ApiProviderPublicConfig {
  apiKey: string | null;
  encryptedApiKey?: string | null;
  useEnvApiKeyFallback?: boolean;
}

export interface StoredUserRecord {
  id: string;
  username: string;
  fullName?: string;
  email: string;
  phone: string;
  favoriteUid?: string;
  role: 'user' | 'admin';
  status: 'active' | 'suspended';
  passwordHash: string;
  emailVerified: boolean;
  verificationToken: string | null;
  verificationExpiresAt: string | null;
  resetToken: string | null;
  resetExpiresAt: string | null;
  authProvider: 'local' | 'supabase' | 'google' | 'tiktok' | 'firebase';
  termsAcceptedAt?: string | null;
  lastLoginAt?: string | null;
  tokenVersion?: number;
  passwordChangedAt?: string | null;
  createdAt: string;
}

export interface StoredAdminAllowlistRecord extends AdminAllowlistEntry {
  inviteTokenHash: string | null;
  inviteExpiresAt: string | null;
}

export type HumanChallengeStatus =
  | 'active'
  | 'verified'
  | 'locked'
  | 'expired'
  | 'revoked'
  | 'used';

export interface StoredHumanChallengeRecord {
  id: string;
  sessionId: string;
  challengeType: KryptonChallengeType;
  challengeKeyHash?: string | null;
  correctAnswerJson: string;
  status: HumanChallengeStatus;
  attempts: number;
  maxAttempts: number;
  proofTokenHash: string | null;
  expiresAt: string;
  verifiedAt: string | null;
  usedAt: string | null;
  createdAt: string;
}

export interface KryptonDatabase {
  adminPasswordHash: string | null;
  packages: DiamondPackage[];
  users: StoredUserRecord[];
  adminAllowlist: StoredAdminAllowlistRecord[];
  adminAuditLogs: AdminAuditLog[];
  orders: TopUpOrder[];
  checkLogs: AccountCheckLog[];
  complaints: Complaint[];
  notifications: UserNotification[];
  aiConversations: AiConversationRecord[];
  aiSettings: AiSystemSettings;
  apiProvider: StoredApiProviderConfig;
  humanChallenges: StoredHumanChallengeRecord[];
  siteGallery: GalleryMediaItem[];
  siteFaqs: CmsFaqItem[];
  websiteContent: WebsiteContentConfig;
  verificationSettings: HumanVerificationSettings;
  securitySettings: SecuritySettings;
  systemSettings: SystemSettings;
}

export const ALL_ADMIN_PERMISSIONS: AdminPermission[] = [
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
];

export const DEFAULT_ROLE_PERMISSIONS: Record<AdminRole, AdminPermission[]> = {
  super_admin: [...ALL_ADMIN_PERMISSIONS],
  admin: [
    'overview',
    'users',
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
  ],
  moderator: ['overview', 'users', 'uid_checker', 'orders', 'notifications'],
};

function isProductionRuntime(): boolean {
  return Boolean(
    process.env.NODE_ENV === 'production' ||
      process.env.VERCEL ||
      process.env.NETLIFY
  );
}

function resolveDataDir(): string {
  const customDir = process.env.DATA_DIR?.trim();
  if (customDir) return path.resolve(customDir);
  if (
    process.env.VERCEL ||
    process.env.NETLIFY ||
    process.env.AWS_LAMBDA_FUNCTION_NAME
  ) {
    return path.resolve(os.tmpdir(), 'krypton-ff-data');
  }
  return path.resolve(process.cwd(), 'data');
}

const DATA_DIR = resolveDataDir();
const PROOFS_DIR = path.resolve(DATA_DIR, 'proofs');
const DB_FILE = path.resolve(DATA_DIR, 'krypton-db.json');

export const ALL_REGIONS: ServerRegion[] = ['ME', 'EU', 'BR', 'IND', 'SG', 'ID', 'TH'];

export const DEFAULT_PACKAGES: DiamondPackage[] = [
  {
    id: 'ff-100',
    name: '100 Diamonds',
    category: 'diamonds',
    diamonds: 100,
    bonusDiamonds: 0,
    priceDzd: 270,
    popular: true,
    deliveryEta: 'Manual Verification (5–15 min)',
    active: true,
  },
  {
    id: 'ff-310',
    name: '310 + 31 Diamonds',
    category: 'diamonds',
    diamonds: 310,
    bonusDiamonds: 31,
    priceDzd: 790,
    deliveryEta: 'Manual Verification (5–15 min)',
    active: true,
  },
  {
    id: 'ff-520',
    name: '520 + 52 Diamonds',
    category: 'diamonds',
    diamonds: 520,
    bonusDiamonds: 52,
    priceDzd: 1290,
    popular: true,
    deliveryEta: 'Manual Verification (5–15 min)',
    active: true,
  },
  {
    id: 'ff-1060',
    name: '1,060 + 106 Diamonds',
    category: 'diamonds',
    diamonds: 1060,
    bonusDiamonds: 106,
    priceDzd: 2490,
    deliveryEta: 'Manual Verification (5–20 min)',
    active: true,
  },
  {
    id: 'ff-2180',
    name: '2,180 + 218 Diamonds',
    category: 'diamonds',
    diamonds: 2180,
    bonusDiamonds: 218,
    priceDzd: 4890,
    deliveryEta: 'Manual Verification (5–20 min)',
    active: true,
  },
  {
    id: 'ff-5600',
    name: '5,600 + 560 Diamonds',
    category: 'diamonds',
    diamonds: 5600,
    bonusDiamonds: 560,
    priceDzd: 11900,
    deliveryEta: 'Manual Verification (10–30 min)',
    active: true,
  },
  {
    id: 'ff-weekly',
    name: 'Weekly Membership',
    category: 'membership',
    diamonds: 450,
    bonusDiamonds: 0,
    priceDzd: 430,
    deliveryEta: 'Manual Verification (5–15 min)',
    active: true,
  },
  {
    id: 'ff-monthly',
    name: 'Monthly Membership',
    category: 'membership',
    diamonds: 2600,
    bonusDiamonds: 0,
    priceDzd: 2050,
    deliveryEta: 'Manual Verification (5–20 min)',
    active: true,
  },
  {
    id: 'ff-booyah',
    name: 'Booyah Pass Card',
    category: 'pass',
    diamonds: 500,
    bonusDiamonds: 0,
    priceDzd: 1090,
    deliveryEta: 'Manual Verification (5–15 min)',
    active: true,
  },
];

export const DEFAULT_AI_SETTINGS: AiSystemSettings = {
  aiEnabled: true,
  autoReplyEnabled: true,
  autoReplyTemplate:
    'مرحباً {name}، استلمنا شكواك حول "{title}" وتم تسجيلها برقم {code}.',
  rateLimitPerMinute: 25,
};

export const DEFAULT_GALLERY_ITEMS: GalleryMediaItem[] = [
  {
    id: 'ff-hero-banner',
    title: 'Garena Free Fire Tactical Key Art',
    category: 'banners',
    src: '/assets/freefire/ff_hero_bg.jpg',
    subtitle: 'Official Battle Royale Arena Panorama',
    alt: 'Garena Free Fire tactical battle royale arena key art banner',
    active: true,
  },
  {
    id: 'ff-event-1',
    title: 'Free Fire World Series & Championship',
    category: 'banners',
    src: '/assets/freefire/ff_event_1.jpg',
    subtitle: 'Official Seasonal Drop-Zone Key Visual',
    alt: 'Free Fire World Series championship seasonal drop-zone visual',
    active: true,
  },
  {
    id: 'ff-esports',
    title: 'Free Fire Esports Main Stage',
    category: 'banners',
    src: '/assets/freefire/ff_esports_bg.jpg',
    subtitle: 'Official Global Tournament Backdrop',
    alt: 'Free Fire global esports tournament main stage arena backdrop',
    active: true,
  },
  {
    id: 'ff-event-3',
    title: 'Booyah Day Battlegrounds',
    category: 'banners',
    src: '/assets/freefire/ff_event_3.jpg',
    subtitle: 'Official Promotional Artwork',
    alt: 'Free Fire Booyah Day battlegrounds promotional banner artwork',
    active: true,
  },
  {
    id: 'ff-event-4',
    title: 'Squad Tactical Assault',
    category: 'banners',
    src: '/assets/freefire/ff_event_4.jpg',
    subtitle: 'Official Free Fire Wallpaper',
    alt: 'Free Fire tactical squad assault official high-resolution wallpaper',
    active: true,
  },
  {
    id: 'ff-promo-2025',
    title: 'Free Fire Reloaded Showcase',
    category: 'banners',
    src: '/assets/freefire/ff_promo_2025.jpg',
    subtitle: 'Official Campaign Artwork',
    alt: 'Free Fire Reloaded official seasonal campaign showcase banner',
    active: true,
  },
  {
    id: 'ff-char-1',
    title: 'Free Fire Operative I',
    category: 'characters',
    src: '/assets/freefire/ff_char_1.png',
    subtitle: 'Official Character Render',
    alt: 'Official Free Fire Operative I tactical character render',
    active: true,
  },
  {
    id: 'ff-char-2',
    title: 'Free Fire Operative II',
    category: 'characters',
    src: '/assets/freefire/ff_char_2.png',
    subtitle: 'Official Character Render',
    alt: 'Official Free Fire Operative II character portrait render',
    active: true,
  },
  {
    id: 'ff-char-3',
    title: 'Free Fire Operative III',
    category: 'characters',
    src: '/assets/freefire/ff_char_3.png',
    subtitle: 'Official Character Render',
    alt: 'Official Free Fire Operative III character portrait render',
    active: true,
  },
  {
    id: 'ff-char-4',
    title: 'Free Fire Operative IV',
    category: 'characters',
    src: '/assets/freefire/ff_char_4.png',
    subtitle: 'Official Character Render',
    alt: 'Official Free Fire Operative IV character portrait render',
    active: true,
  },
];

export const DEFAULT_FAQS: CmsFaqItem[] = [
  {
    id: 'faq-password',
    active: true,
    q: {
      en: 'Do I ever need to enter my Free Fire password or OTP?',
      ar: 'هل أحتاج يوماً لإدخال كلمة مرور حساب Free Fire أو رمز OTP؟',
      fr: 'Dois-je saisir mon mot de passe Free Fire ou un code OTP ?',
    },
    a: {
      en: 'No. KRYPTON FF never asks for your Free Fire password, Facebook/Google game login, or OTP. Only your public Free Fire Player UID (6 to 12 digits) is used.',
      ar: 'لا أبداً. منصة KRYPTON FF لا تطلب كلمة مرور Free Fire أو حساب فيسبوك/جوجل للعبة أو رمز OTP. نستخدم فقط معرف اللاعب العام UID (من 6 إلى 12 رقماً).',
      fr: 'Non. KRYPTON FF ne demande jamais votre mot de passe Free Fire, connexion Facebook/Google du jeu ou code OTP. Seul votre UID public Free Fire (6 à 12 chiffres) est utilisé.',
    },
  },
  {
    id: 'faq-flexy',
    active: true,
    q: {
      en: 'How does Flexy Ooredoo payment work?',
      ar: 'كيف تعمل طريقة الدفع عبر Flexy Ooredoo؟',
      fr: 'Comment fonctionne le paiement via Flexy Ooredoo ?',
    },
    a: {
      en: 'Select your Free Fire Diamond pack (starting at 100 Diamonds for 270 DZD), transfer the exact DZD amount via Flexy Ooredoo to our merchant number, and submit your transaction reference or receipt screenshot. Our team manually verifies every payment before approving and delivering diamonds.',
      ar: 'اختر باقة جواهر Free Fire (ابتداءً من 100 جوهرة بسعر 270 DZD)، ثم حوّل المبلغ الدقيق عبر Flexy Ooredoo إلى رقم التاجر الرسمي، وأرسل مرجع التحويل أو لقطة الإثبات. يقوم فريق الإدارة بمراجعة كل طلب يدوياً قبل التأكيد وشحن الجواهر.',
      fr: 'Sélectionnez votre pack de diamants Free Fire (à partir de 100 Diamants pour 270 DZD), transférez le montant exact en DZD via Flexy Ooredoo vers notre ligne officielle, puis envoyez votre référence ou capture de preuve. Notre équipe vérifie chaque transfert manuellement avant validation.',
    },
  },
  {
    id: 'faq-complaints',
    active: true,
    q: {
      en: 'How do complaints, AI auto-replies, and notifications work?',
      ar: 'كيف تعمل الشكاوى والردود الآلية والإشعارات؟',
      fr: 'Comment fonctionnent les réclamations, réponses IA et notifications ?',
    },
    a: {
      en: 'Registered players can submit a complaint from the Complaints section. Your complaint is saved to the database with a CMP-XXXXXX tracking code and receives an immediate KRYPTON AI receipt message while waiting for Admin review and reply with a notification to your account.',
      ar: 'يمكن للاعبين المسجلين إرسال شكوى من قسم الشكاوى. يتم حفظ الشكوى في قاعدة البيانات برقم متابعة CMP-XXXXXX مع رد استلام فوري من KRYPTON AI، وعندما يرد المشرف يصلك إشعار مباشر داخل حسابك.',
      fr: 'Les joueurs connectés peuvent déposer une réclamation depuis la section Réclamations. Elle est enregistrée avec un code CMP-XXXXXX et reçoit un accusé instantané de KRYPTON AI en attendant la réponse de l’équipe accompagnée d’une notification sur votre compte.',
    },
  },
  {
    id: 'faq-apk',
    active: true,
    q: {
      en: 'Can I compile KRYPTON FF into an Android APK?',
      ar: 'هل يمكنني بناء تطبيق KRYPTON FF بصيغة Android APK؟',
      fr: 'Puis-je compiler KRYPTON FF en application Android APK ?',
    },
    a: {
      en: 'Yes. The repository includes Capacitor Android configuration, Gradle sync scripts, and build instructions in README.md so you can compile an installable Android APK using Android Studio.',
      ar: 'نعم. يتضمن المشروع إعدادات Capacitor Android وسكربتات Gradle وتعليمات البناء في README.md لإنشاء ملف Android APK قابل للتثبيت عبر Android Studio.',
      fr: 'Oui. Le projet inclut la configuration Capacitor Android, les scripts Gradle et les instructions dans README.md pour compiler un APK installable via Android Studio.',
    },
  },
];

export const DEFAULT_WEBSITE_CONTENT: WebsiteContentConfig = {
  heroEyebrow: 'Algeria · Free Fire Account & Top-Up Hub',
  heroTitlePrefix: 'UNLOCK YOUR',
  heroTitleHighlight: 'GAMING IDENTITY',
  heroSubtitle:
    'Your ultimate Free Fire account information and diamond top-up platform in Algeria. Inspect player stats by UID and top up diamonds in DZD with Flexy Ooredoo manual verification.',
  announcementBanner: '',
  announcementEnabled: false,
  supportEmail: 'support@krypton-ff.dz',
};

export const DEFAULT_VERIFICATION_SETTINGS: HumanVerificationSettings = {
  enabled: true,
  requireOnLogin: true,
  requireOnRegister: true,
  requireOnUidCheck: true,
  requireOnForgotPassword: true,
  allowedChallengeTypes: [
    'image_select',
    'color_match',
    'size_order',
    'pattern_sequence',
    'math',
  ],
};

export const DEFAULT_SECURITY_SETTINGS: SecuritySettings = {
  maxLoginAttemptsPerMinute: 20,
  requireVerifiedEmailForOrders: false,
  sessionDefaultHours: 24,
  rememberMeDays: 30,
  blockedIps: [],
};

export const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  maintenanceMode: false,
  maintenanceMessage:
    'المنصة في وضع الصيانة المجدولة حالياً. سنعود خلال دقائق.',
  registrationEnabled: true,
  topupEnabled: true,
  checkerEnabled: true,
};

export const FREE_FIRE_COMMUNITY_BASE_URL =
  'https://developers.freefirecommunity.com/api/v1';
export const FREE_FIRE_COMMUNITY_ENDPOINT = '/info';
export const FREE_FIRE_COMMUNITY_REGION = 'sg';
export const FREE_FIRE_COMMUNITY_USER_AGENT =
  'KRYPTON-FF-Client/1.0 (+https://krypton-ff.dz)';

export function inferProviderTypeAndEndpoint(
  rawBaseUrl: string,
  rawEndpoint?: string | null
): {
  providerType: FreeFireProviderType;
  endpoint: string;
} {
  const cleanBase = rawBaseUrl.trim().replace(/\/+$/, '');
  let cleanEndpoint = (rawEndpoint ?? '').trim();
  if (cleanEndpoint && !cleanEndpoint.startsWith('/')) {
    cleanEndpoint = `/${cleanEndpoint}`;
  }

  let hostname = '';
  let pathname = '';
  if (cleanBase) {
    try {
      const parsed = new URL(cleanBase);
      hostname = parsed.hostname.toLowerCase();
      pathname = parsed.pathname || '';
    } catch {
      // Ignore parse error; validation catches invalid URLs
    }
  }

  const isGex =
    hostname.includes('gex-ff-backend') ||
    cleanEndpoint.startsWith('/api/freefire/info') ||
    pathname.startsWith('/api/freefire/');

  if (isGex) {
    return {
      providerType: 'gex',
      endpoint: cleanEndpoint || '/api/freefire/info',
    };
  }

  if (hostname.includes('freefirecommunity.com')) {
    return {
      providerType: 'custom',
      endpoint: cleanEndpoint || FREE_FIRE_COMMUNITY_ENDPOINT,
    };
  }

  if (!cleanEndpoint && hostname.includes('gameskinbo.com') && (pathname === '' || pathname === '/')) {
    cleanEndpoint = '/ff-info/get';
  }

  return {
    providerType: cleanBase ? 'custom' : 'custom',
    endpoint: cleanEndpoint,
  };
}

export function getEnvProviderConfig(): StoredApiProviderConfig {
  const envUrl = process.env.FREE_FIRE_API_URL?.trim() || '';
  const envEndpoint = process.env.FREE_FIRE_API_ENDPOINT?.trim() || '';
  const envKey = process.env.FREE_FIRE_API_KEY?.trim() || null;
  const rawEnvUa = process.env.FREE_FIRE_API_USER_AGENT?.trim() || '';
  const envUa =
    rawEnvUa.length >= 10 &&
    !/\b(curl|axios|node-fetch|python|bot)\b/i.test(rawEnvUa)
      ? rawEnvUa
      : FREE_FIRE_COMMUNITY_USER_AGENT;

  let baseUrl = FREE_FIRE_COMMUNITY_BASE_URL;
  let endpoint = envEndpoint || FREE_FIRE_COMMUNITY_ENDPOINT;
  let providerType: FreeFireProviderType = 'custom';
  let name = 'Free Fire Community API';
  let enabled = Boolean(envKey);

  if (envUrl) {
    try {
      const parsed = new URL(envUrl);
      if (parsed.protocol === 'https:') {
        const inferred = inferProviderTypeAndEndpoint(envUrl, envEndpoint);
        providerType = inferred.providerType;
        endpoint = inferred.endpoint;
        if (providerType === 'gex' && parsed.hostname.toLowerCase().includes('gex-ff-backend')) {
          baseUrl = parsed.origin;
          name = 'GEX FF API';
          enabled = true;
        } else if (parsed.hostname.toLowerCase().includes('freefirecommunity.com')) {
          baseUrl = envUrl.replace(/\/+$/, '');
          name = 'Free Fire Community API';
          enabled = Boolean(envKey);
        } else {
          baseUrl = envUrl.replace(/\/+$/, '');
          name = parsed.hostname;
          enabled = true;
        }
      } else {
        baseUrl = '';
        enabled = false;
      }
    } catch {
      baseUrl = '';
      enabled = false;
    }
  }

  return {
    providerType,
    name,
    baseUrl,
    endpoint,
    enabled,
    apiKey: envKey,
    encryptedApiKey: envKey ? encryptSecret(envKey) : null,
    useEnvApiKeyFallback: true,
    hasApiKey: Boolean(envKey),
    apiKeyLast4: extractApiKeyLast4(envKey),
    apiKeyUpdatedAt: null,
    apiKeyDisabled: false,
    apiKeySource: envKey ? 'env' : 'none',
    userAgent: envUa,
    supportedRegions: [...ALL_REGIONS],
    timeoutMs: 8000,
    cacheTtlSeconds: 60,
    rateLimitPerMinute: 25,
    lastStatus: 'untested',
    lastError: null,
    lastTestedAt: null,
    lastHttpStatus: null,
    lastContentType: null,
    lastDiagnosticDetail: null,
    requestsTotal: 0,
    errorsTotal: 0,
    lastLatencyMs: null,
    avgLatencyMs: 0,
    capabilities: enabled ? ['playerInfo'] : [],
  };
}

export function toPublicProviderConfig(
  cfg: StoredApiProviderConfig,
  options: { includeKeyMeta?: boolean } = {}
): ApiProviderPublicConfig {
  const {
    apiKey,
    encryptedApiKey: _encryptedApiKey,
    useEnvApiKeyFallback,
    ...rest
  } = cfg;
  const allowEnvFallback = useEnvApiKeyFallback !== false;
  const effectiveKey =
    apiKey?.trim() ||
    (allowEnvFallback ? process.env.FREE_FIRE_API_KEY?.trim() : '') ||
    '';
  const source: ApiProviderPublicConfig['apiKeySource'] = apiKey?.trim()
    ? 'encrypted_db'
    : allowEnvFallback && process.env.FREE_FIRE_API_KEY?.trim()
    ? 'env'
    : 'none';

  return {
    ...rest,
    endpoint: rest.endpoint || '',
    rateLimitPerMinute: Number(rest.rateLimitPerMinute) || 25,
    hasApiKey: Boolean(effectiveKey),
    apiKeyDisabled: !allowEnvFallback && !apiKey?.trim(),
    apiKeySource: source,
    apiKeyLast4: options.includeKeyMeta
      ? cfg.apiKeyLast4 ?? extractApiKeyLast4(effectiveKey)
      : undefined,
    apiKeyUpdatedAt: options.includeKeyMeta
      ? cfg.apiKeyUpdatedAt ?? null
      : undefined,
  };
}

export function getOwnerAdminEmailsFromEnv(): string[] {
  const adminEnv = process.env.ADMIN_EMAIL?.trim() || '';
  const ownerEnv = process.env.OWNER_ADMIN_EMAIL?.trim() || '';
  const resolvedOwnerEnv =
    ownerEnv && ownerEnv.toLowerCase() !== 'admin@krypton-ff.dz' ? ownerEnv : '';
  const raw = adminEnv || resolvedOwnerEnv || 'anisgherbi760@gmail.com';
  const emails = raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter((e) => Boolean(e) && e.includes('@'));
  return emails.length > 0 ? emails : ['anisgherbi760@gmail.com'];
}

export function isDesignatedAdminEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  return getOwnerAdminEmailsFromEnv().includes(normalized);
}

export function createSeedAllowlistFromEnv(): StoredAdminAllowlistRecord[] {
  const now = new Date().toISOString();
  return getOwnerAdminEmailsFromEnv().map((email, idx) => ({
    id: `owner-seed-${idx + 1}`,
    email,
    adminRole: 'super_admin',
    permissions: [...DEFAULT_ROLE_PERMISSIONS.super_admin],
    inviteStatus: 'active',
    accountStatus: 'active',
    invitedByEmail: 'system-env',
    addedAt: now,
    acceptedAt: now,
    lastLoginAt: null,
    inviteTokenHash: null,
    inviteExpiresAt: null,
  }));
}

function createInitialDb(): KryptonDatabase {
  return {
    adminPasswordHash: null,
    packages: DEFAULT_PACKAGES,
    users: [],
    adminAllowlist: createSeedAllowlistFromEnv(),
    adminAuditLogs: [],
    orders: [],
    checkLogs: [],
    complaints: [],
    notifications: [],
    aiConversations: [],
    aiSettings: { ...DEFAULT_AI_SETTINGS },
    apiProvider: getEnvProviderConfig(),
    humanChallenges: [],
    siteGallery: DEFAULT_GALLERY_ITEMS,
    siteFaqs: DEFAULT_FAQS,
    websiteContent: DEFAULT_WEBSITE_CONTENT,
    verificationSettings: DEFAULT_VERIFICATION_SETTINGS,
    securitySettings: DEFAULT_SECURITY_SETTINGS,
    systemSettings: DEFAULT_SYSTEM_SETTINGS,
  };
}

let dbCache: KryptonDatabase | null = null;

export function ensureDataDirs(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(PROOFS_DIR)) {
    fs.mkdirSync(PROOFS_DIR, { recursive: true });
  }
}

export function getProofsDir(): string {
  ensureDataDirs();
  return PROOFS_DIR;
}

export function getDb(): KryptonDatabase {
  if (dbCache) {
    return dbCache;
  }
  if (isProductionRuntime()) {
    dbCache = createInitialDb();
    return dbCache;
  }

  ensureDataDirs();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<KryptonDatabase>;

      const existingPackages =
        Array.isArray(parsed.packages) && parsed.packages.length > 0
          ? parsed.packages
          : DEFAULT_PACKAGES;

      const normalizedUsers: StoredUserRecord[] = Array.isArray(parsed.users)
        ? parsed.users.map((u) => ({
            ...u,
            fullName: u.fullName ?? u.username,
            role: u.role === 'admin' ? ('admin' as const) : ('user' as const),
            status: u.status === 'suspended' ? 'suspended' : 'active',
            emailVerified: Boolean(u.emailVerified ?? true),
            verificationToken: u.verificationToken ?? null,
            verificationExpiresAt: u.verificationExpiresAt ?? null,
            resetToken: u.resetToken ?? null,
            resetExpiresAt: u.resetExpiresAt ?? null,
            termsAcceptedAt: u.termsAcceptedAt ?? u.createdAt ?? null,
            lastLoginAt: u.lastLoginAt ?? null,
            tokenVersion: Number(u.tokenVersion ?? 1) || 1,
            passwordChangedAt: u.passwordChangedAt ?? null,
            authProvider: u.authProvider ?? 'local',
          }))
        : [];

      const existingAllowlist: StoredAdminAllowlistRecord[] = Array.isArray(
        parsed.adminAllowlist
      )
        ? parsed.adminAllowlist
        : [];

      // Ensure env-configured owner admin email is always present if allowlist has no matching active super_admin
      for (const ownerEmail of getOwnerAdminEmailsFromEnv()) {
        const match = existingAllowlist.find((a) => a.email === ownerEmail);
        if (!match) {
          const now = new Date().toISOString();
          existingAllowlist.unshift({
            id: `owner-env-${ownerEmail}`,
            email: ownerEmail,
            adminRole: 'super_admin',
            permissions: [...DEFAULT_ROLE_PERMISSIONS.super_admin],
            inviteStatus: 'active',
            accountStatus: 'active',
            invitedByEmail: 'system-env',
            addedAt: now,
            acceptedAt: now,
            lastLoginAt: null,
            inviteTokenHash: null,
            inviteExpiresAt: null,
          });
        }
      }

      dbCache = {
        adminPasswordHash: parsed.adminPasswordHash ?? null,
        packages: existingPackages,
        users: normalizedUsers,
        adminAllowlist: existingAllowlist,
        adminAuditLogs: Array.isArray(parsed.adminAuditLogs)
          ? parsed.adminAuditLogs
          : [],
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        checkLogs: Array.isArray(parsed.checkLogs)
          ? parsed.checkLogs.map((c) => ({
              ...c,
              success: c.success !== false,
            }))
          : [],
        complaints: Array.isArray(parsed.complaints) ? parsed.complaints : [],
        notifications: Array.isArray(parsed.notifications)
          ? parsed.notifications
          : [],
        aiConversations: Array.isArray(parsed.aiConversations)
          ? parsed.aiConversations
          : [],
        aiSettings: {
          ...DEFAULT_AI_SETTINGS,
          ...(parsed.aiSettings || {}),
        },
        apiProvider: parsed.apiProvider
          ? (() => {
              const savedProv = parsed.apiProvider as StoredApiProviderConfig;
              const envProv = getEnvProviderConfig();
              const resolvedBaseUrl =
                typeof savedProv.baseUrl === 'string' && savedProv.baseUrl.trim()
                  ? savedProv.baseUrl.trim()
                  : envProv.baseUrl;
              const inferred = inferProviderTypeAndEndpoint(
                resolvedBaseUrl,
                savedProv.endpoint ?? envProv.endpoint
              );
              const allowEnv = savedProv.useEnvApiKeyFallback !== false;
              const decrypted =
                decryptSecret(savedProv.encryptedApiKey) ||
                decryptSecret(savedProv.apiKey) ||
                (allowEnv ? process.env.FREE_FIRE_API_KEY?.trim() || null : null);
              return {
                ...envProv,
                ...savedProv,
                baseUrl: resolvedBaseUrl,
                endpoint: inferred.endpoint,
                providerType: inferred.providerType,
                useEnvApiKeyFallback: allowEnv,
                apiKey: decrypted,
                encryptedApiKey: decrypted ? encryptSecret(decrypted) : null,
                apiKeyLast4:
                  savedProv.apiKeyLast4 ?? extractApiKeyLast4(decrypted),
                apiKeyDisabled: !allowEnv && !decrypted,
                hasApiKey: Boolean(decrypted),
              };
            })()
          : getEnvProviderConfig(),
        humanChallenges: Array.isArray(parsed.humanChallenges)
          ? parsed.humanChallenges
          : [],
        siteGallery:
          Array.isArray(parsed.siteGallery) && parsed.siteGallery.length > 0
            ? parsed.siteGallery
            : DEFAULT_GALLERY_ITEMS,
        siteFaqs:
          Array.isArray(parsed.siteFaqs) && parsed.siteFaqs.length > 0
            ? parsed.siteFaqs
            : DEFAULT_FAQS,
        websiteContent: {
          ...DEFAULT_WEBSITE_CONTENT,
          ...(parsed.websiteContent || {}),
        },
        verificationSettings: {
          ...DEFAULT_VERIFICATION_SETTINGS,
          ...(parsed.verificationSettings || {}),
          allowedChallengeTypes: Array.isArray(
            parsed.verificationSettings?.allowedChallengeTypes
          )
            ? parsed.verificationSettings.allowedChallengeTypes.filter((t): t is KryptonChallengeType =>
                [
                  'image_select',
                  'color_match',
                  'size_order',
                  'pattern_sequence',
                  'math',
                ].includes(String(t))
              )
            : DEFAULT_VERIFICATION_SETTINGS.allowedChallengeTypes,
        },
        securitySettings: {
          ...DEFAULT_SECURITY_SETTINGS,
          ...(parsed.securitySettings || {}),
        },
        systemSettings: {
          ...DEFAULT_SYSTEM_SETTINGS,
          ...(parsed.systemSettings || {}),
        },
      };
      return dbCache;
    } catch {
      dbCache = createInitialDb();
      saveDb();
      return dbCache;
    }
  }
  dbCache = createInitialDb();
  saveDb();
  return dbCache;
}

export function saveDb(): void {
  if (!dbCache) return;
  if (isProductionRuntime()) return;
  ensureDataDirs();
  const tmpPath = `${DB_FILE}.tmp`;
  const prov = dbCache.apiProvider;
  const encryptedProvKey = prov?.apiKey ? encryptSecret(prov.apiKey) : null;
  const persistable: KryptonDatabase = {
    ...dbCache,
    apiProvider: {
      ...prov,
      apiKey: null,
      encryptedApiKey: encryptedProvKey,
      apiKeyLast4: prov?.apiKeyLast4 ?? extractApiKeyLast4(prov?.apiKey),
      hasApiKey: Boolean(prov?.apiKey),
    },
    users: dbCache.users,
  };
  fs.writeFileSync(tmpPath, JSON.stringify(persistable, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_FILE);
}

