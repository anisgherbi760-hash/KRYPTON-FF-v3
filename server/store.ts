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
  ApiAuthType,
  ApiHttpMethod,
  ApiProviderChangeLogEntry,
  ApiProviderPublicConfig,
  ApiProviderStatus,
  ApiRegionCode,
  ApiRequestParamsConfig,
  ApiResponseMapping,
  AvatarPresetItem,
  CheckerRegion,
  CmsFaqItem,
  Complaint,
  DiamondPackage,
  FreeFireProviderType,
  GalleryMediaItem,
  HumanVerificationSettings,
  KryptonChallengeType,
  LoginAttemptRecord,
  PubgApiProviderPublicConfig,
  PubgCheckLog,
  PubgProviderChangeLogEntry,
  PubgRegionCode,
  PubgRequestParamsConfig,
  PubgResponseMapping,
  SecurityAlertRecord,
  SecurityEventRecord,
  SecuritySelfScanResult,
  SecuritySettings,
  ServerRegion,
  SystemSettings,
  TopUpOrder,
  UserNotification,
  WebsiteContentConfig,
} from '../src/types/krypton.ts';

export interface StoredApiProviderConfig extends ApiProviderPublicConfig {
  apiKey: string | null;
  encryptedApiKey?: string | null;
  useEnvApiKeyFallback?: boolean;
}

export interface StoredApiProvidersRegistry {
  activeProviderId: string;
  fallbackProviderId: string | null;
  providers: StoredApiProviderConfig[];
  changeLogs: ApiProviderChangeLogEntry[];
}

export interface StoredPubgProviderConfig extends PubgApiProviderPublicConfig {
  apiKey: string | null;
  encryptedApiKey?: string | null;
}

export interface StoredPubgProvidersRegistry {
  activeProviderId: string | null;
  providers: StoredPubgProviderConfig[];
  changeLogs: PubgProviderChangeLogEntry[];
}

export interface StoredUserRecord {
  id: string;
  username: string;
  fullName?: string;
  email: string;
  phone: string;
  favoriteUid?: string;
  avatarUrl?: string | null;
  previousAvatarUrl?: string | null;
  preferredLanguage?: 'ar' | 'en' | 'fr' | null;
  preferredTheme?: 'dark' | 'light' | null;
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
  pubgCheckLogs: PubgCheckLog[];
  complaints: Complaint[];
  notifications: UserNotification[];
  aiConversations: AiConversationRecord[];
  aiSettings: AiSystemSettings;
  apiProvider: StoredApiProviderConfig;
  apiProvidersRegistry: StoredApiProvidersRegistry;
  pubgProvidersRegistry: StoredPubgProvidersRegistry;
  humanChallenges: StoredHumanChallengeRecord[];
  siteGallery: GalleryMediaItem[];
  avatarPresets: AvatarPresetItem[];
  siteFaqs: CmsFaqItem[];
  websiteContent: WebsiteContentConfig;
  verificationSettings: HumanVerificationSettings;
  securitySettings: SecuritySettings;
  systemSettings: SystemSettings;
  securityEvents: SecurityEventRecord[];
  loginAttempts: LoginAttemptRecord[];
  securityAlerts: SecurityAlertRecord[];
  lastSecurityScan: SecuritySelfScanResult | null;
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
  'pubg_providers',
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
const AVATARS_DIR = path.resolve(DATA_DIR, 'avatars');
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
  knowledgeBase: [
    {
      id: 'kb-flexy',
      question: 'كيفاش نشحن 100 جوهرة عبر Flexy Ooredoo؟ / How to pay via Flexy Ooredoo?',
      answer:
        'اختر باقة الجواهر (مثل 100 جوهرة بـ 270 د.ج)، ثم حوّل المبلغ عبر فليكسي أوريدو إلى رقم التاجر الرسمي، وأدخل رقم التحويل أو إيصال الدفع في قسم الدفع فليكسي. يقوم المدير بمراجعة الدفع يدوياً وتأكيد الشحن.',
      category: 'payment',
      keywords: ['فليكسي', 'اوريدو', 'دفع', 'تحويل', 'ايصال', 'flexy', 'ooredoo', 'payment'],
      source: 'system',
      active: true,
    },
    {
      id: 'kb-prices',
      question: 'ما هي أسعار باقات جواهر Free Fire بالدينار الجزائري؟ / What are Free Fire prices in DZD?',
      answer:
        'أسعار باقات Free Fire الرسمية: 100 جوهرة = 270 د.ج، 310+31 جوهرة = 790 د.ج، 520+52 جوهرة = 1,290 د.ج، 1,060+106 جوهرة = 2,490 د.ج، 2,180+218 جوهرة = 4,890 د.ج، 5,600+560 جوهرة = 11,900 د.ج، بطاقة الأسبوع = 430 د.ج، بطاقة الشهر = 2,050 د.ج، وبويّاه باس = 1,090 د.ج.',
      category: 'topup',
      keywords: ['اسعار', 'سعر', 'باقات', 'جواهر', 'دينار', 'dzd', 'prices', 'packs'],
      source: 'system',
      active: true,
    },
    {
      id: 'kb-checker',
      question: 'ماذا يقدم فاحص حسابات Free Fire UID؟ / How does UID checker work?',
      answer:
        'يتيح فاحص حسابات Free Fire عرض المعلومات والإحصائيات العامة المتاحة للاعب فوراً باستخدام معرّف اللاعب (UID المكوّن من 6 إلى 12 رقماً) والسيرفر، دون طلب كلمة مرور الحساب أو رمز OTP نهائياً.',
      category: 'checker',
      keywords: ['فاحص', 'فحص', 'uid', 'كلمه مرور', 'otp', 'checker', 'account'],
      source: 'system',
      active: true,
    },
    {
      id: 'kb-complaints',
      question: 'كيف أتابع شكواي أو طلبي؟ / How to track complaints or orders?',
      answer:
        'يمكنك متابعة طلباتك عبر رمز KFF-XXXXXX في قسم الدفع فليكسي، ومتابعة شكاويك برقم CMP-XXXXXX في قسم الشكاوى مع إشعارات فورية عند رد الإدارة.',
      category: 'support',
      keywords: ['شكوى', 'شكاوي', 'طلب', 'تتبع', 'kff', 'cmp', 'complaints', 'orders'],
      source: 'system',
      active: true,
    },
  ],
  providerConfig: {
    enabled: false,
    baseUrl: 'https://api.openai.com/v1',
    apiKey: '',
    model: 'gpt-4o-mini',
  },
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

export const DEFAULT_AVATAR_PRESETS: AvatarPresetItem[] = [
  {
    id: 'phoenix',
    name: 'Phoenix Neon',
    category: '3d_cartoon',
    badge: '3D Cartoon',
    url: '/assets/cartoon/cartoon_phoenix_avatar.jpg',
    active: true,
  },
  {
    id: 'cyberblade',
    name: 'Cyber Blade',
    category: '3d_cartoon',
    badge: '3D Cartoon',
    url: '/assets/cartoon/cartoon_cyberblade_avatar.jpg',
    active: true,
  },
  {
    id: 'ghost',
    name: 'Elite Ghost',
    category: '3d_cartoon',
    badge: '3D Cartoon',
    url: '/assets/cartoon/cartoon_ghost_avatar.jpg',
    active: true,
  },
  {
    id: 'viper',
    name: 'Viper SpecOps',
    category: '3d_cartoon',
    badge: '3D Cartoon',
    url: '/assets/cartoon/cartoon_viper_avatar.jpg',
    active: true,
  },
  {
    id: 'valkyrie',
    name: 'Valkyrie Striker',
    category: '3d_cartoon',
    badge: '3D Cartoon',
    url: '/assets/cartoon/cartoon_valkyrie_avatar.jpg',
    active: true,
  },
  {
    id: 'booyah',
    name: 'Booyah Champion',
    category: '3d_cartoon',
    badge: '3D Cartoon',
    url: '/assets/cartoon/cartoon_booyah_avatar.jpg',
    active: true,
  },
  {
    id: 'anime_ninja',
    name: 'Shinobi Flame',
    category: 'anime',
    badge: 'Anime',
    url: '/assets/cartoon/anime_ninja_avatar.jpg',
    active: true,
  },
  {
    id: 'anime_cyber',
    name: 'Cyber Valkyrie',
    category: 'anime',
    badge: 'Anime',
    url: '/assets/cartoon/anime_cyber_avatar.jpg',
    active: true,
  },
  {
    id: 'gaming_mecha',
    name: 'Mecha Cyborg',
    category: 'gaming',
    badge: 'Gaming',
    url: '/assets/cartoon/gaming_mecha_avatar.jpg',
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
  apiRateLimitPerMinute: 120,
  registerRateLimitPerMinute: 10,
  bruteForceMaxFailures: 6,
  bruteForceLockoutMinutes: 15,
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

export const NFTOKEN_PROVIDER_ID = 'nftoken-default';
export const NFTOKEN_PROVIDER_NAME = 'NFTOKEN API';
export const NFTOKEN_BASE_URL = 'https://api2.nftoken.info';
export const NFTOKEN_ENDPOINT = '/player-info';
export const NFTOKEN_USER_AGENT =
  'KRYPTON-FF-Client/1.0 (+https://krypton-ff.dz)';
export const NFTOKEN_CONFIRMED_CHECKER_REGIONS: CheckerRegion[] = [
  'AUTO',
  'IND',
  'BD',
];
export const ALL_PROVIDER_REGIONS: ApiRegionCode[] = [
  'AUTO',
  'IND',
  'BD',
  'ME',
  'EU',
  'BR',
  'SG',
  'ID',
  'TH',
];

export const DEFAULT_NFTOKEN_RESPONSE_MAPPING: ApiResponseMapping = {
  rootDataPath: '',
  nicknamePath: 'basicInfo.nickname',
  uidPath: 'basicInfo.accountId',
  levelPath: 'basicInfo.level',
  likesPath: 'basicInfo.liked',
  regionPath: 'basicInfo.region',
  rankPath: 'basicInfo.rank',
  maxRankPath: 'basicInfo.maxRank',
  rankingPointsPath: 'basicInfo.rankingPoints',
  csRankPath: 'basicInfo.csRank',
  csMaxRankPath: 'basicInfo.csMaxRank',
  csPointsPath: 'basicInfo.csRankingPoints',
  guildNamePath: 'clanBasicInfo.clanName',
  guildIdPath: 'clanBasicInfo.clanId',
  guildLevelPath: 'clanBasicInfo.clanLevel',
  guildMembersPath: 'clanBasicInfo.memberNum',
  banStatusPath: 'isBanned',
  avatarUrlPath: 'mediaInfo.avatarUrl',
  bannerUrlPath: 'mediaInfo.bannerUrl',
  signaturePath: 'socialInfo.signature',
  createdAtPath: 'basicInfo.createAt',
  lastLoginAtPath: 'basicInfo.lastLoginAt',
  creditScorePath: 'creditScoreInfo.creditScore',
};

const RESERVED_SECRET_HEADER_RE =
  /^(authorization|x-api-key|api-key|apikey|x-auth-token|cookie|set-cookie)$/i;

export function sanitizeProviderHeadersForStore(
  raw: Record<string, unknown> | null | undefined
): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const cleaned: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    const key = String(k || '').trim();
    const val = String(v ?? '').trim();
    if (!key || !val) continue;
    if (/[\r\n\0]/.test(key) || /[\r\n\0]/.test(val)) continue;
    if (RESERVED_SECRET_HEADER_RE.test(key)) continue;
    if (key.length > 80 || val.length > 500) continue;
    cleaned[key] = val;
    if (Object.keys(cleaned).length >= 20) break;
  }
  return cleaned;
}

export function sanitizeStringRecordForStore(
  raw: Record<string, unknown> | null | undefined
): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const cleaned: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    const key = String(k || '').trim();
    const val = String(v ?? '').trim();
    if (!key) continue;
    if (/[\r\n\0]/.test(key) || /[\r\n\0]/.test(val)) continue;
    if (key.length > 80 || val.length > 300) continue;
    cleaned[key] = val;
    if (Object.keys(cleaned).length >= 25) break;
  }
  return cleaned;
}

export function inferProviderTypeAndEndpoint(
  rawBaseUrl: string,
  rawEndpoint?: string | null
): {
  providerType: FreeFireProviderType;
  endpoint: string;
} {
  let host = '';
  try {
    host = new URL(rawBaseUrl.trim()).hostname.toLowerCase();
  } catch {
    host = '';
  }
  const cleanEp = (rawEndpoint || '').trim();
  if (host === 'api2.nftoken.info' && (!cleanEp || cleanEp === NFTOKEN_ENDPOINT)) {
    return {
      providerType: 'nftoken',
      endpoint: NFTOKEN_ENDPOINT,
    };
  }
  return {
    providerType: 'custom_json',
    endpoint: cleanEp ? (cleanEp.startsWith('/') ? cleanEp : `/${cleanEp}`) : '/player-info',
  };
}

export function getEnvProviderConfig(): StoredApiProviderConfig {
  const now = new Date().toISOString();
  return {
    id: NFTOKEN_PROVIDER_ID,
    isDefault: true,
    providerType: 'nftoken',
    name: NFTOKEN_PROVIDER_NAME,
    baseUrl: NFTOKEN_BASE_URL,
    endpoint: NFTOKEN_ENDPOINT,
    status: 'active',
    enabled: true,
    httpMethod: 'GET',
    authType: 'none',
    authParamName: '',
    headers: {},
    requestParams: {
      uidParam: 'uid',
      regionParam: 'region',
      extraParams: {},
    },
    responseMapping: { ...DEFAULT_NFTOKEN_RESPONSE_MAPPING },
    testUid: '338277714',
    apiKey: null,
    encryptedApiKey: null,
    useEnvApiKeyFallback: false,
    hasApiKey: false,
    apiKeyLast4: null,
    apiKeyUpdatedAt: null,
    apiKeyDisabled: true,
    apiKeySource: 'none',
    userAgent: NFTOKEN_USER_AGENT,
    supportedRegions: [...NFTOKEN_CONFIRMED_CHECKER_REGIONS],
    timeoutMs: 8000,
    cacheTtlSeconds: 300,
    rateLimitPerMinute: 30,
    lastStatus: 'untested',
    lastError: null,
    lastTestedAt: null,
    lastSuccessAt: null,
    lastHttpStatus: null,
    lastContentType: null,
    lastDiagnosticDetail: null,
    requestsTotal: 0,
    errorsTotal: 0,
    successCount: 0,
    failedCount: 0,
    lastLatencyMs: null,
    avgLatencyMs: 0,
    capabilities: ['playerInfo', 'bannerImage', 'avatarImage', 'keyless'],
    createdAt: now,
    updatedAt: now,
  };
}

export function normalizeStoredProviderConfig(
  raw: Partial<StoredApiProviderConfig> | null | undefined,
  fallbackBase?: StoredApiProviderConfig
): StoredApiProviderConfig {
  const envDefault = fallbackBase || getEnvProviderConfig();
  const safeId =
    typeof raw?.id === 'string' && raw.id.trim()
      ? raw.id.trim().slice(0, 64)
      : envDefault.id;
  const isDefaultNftoken = safeId === NFTOKEN_PROVIDER_ID;
  const rawBaseUrl =
    typeof raw?.baseUrl === 'string' && raw.baseUrl.trim()
      ? raw.baseUrl.trim().replace(/\/+$/, '')
      : envDefault.baseUrl;
  const rawEndpoint =
    typeof raw?.endpoint === 'string' && raw.endpoint.trim()
      ? raw.endpoint.trim()
      : envDefault.endpoint || NFTOKEN_ENDPOINT;
  const normalizedEndpoint = rawEndpoint.startsWith('/')
    ? rawEndpoint
    : `/${rawEndpoint}`;

  const inferred = inferProviderTypeAndEndpoint(rawBaseUrl, normalizedEndpoint);
  const providerType: FreeFireProviderType =
    raw?.providerType === 'nftoken' && rawBaseUrl === NFTOKEN_BASE_URL
      ? 'nftoken'
      : raw?.providerType === 'custom_json'
      ? 'custom_json'
      : inferred.providerType;

  const status: ApiProviderStatus =
    raw?.status === 'disabled' || raw?.enabled === false ? 'disabled' : 'active';
  const httpMethod: ApiHttpMethod = raw?.httpMethod === 'POST' ? 'POST' : 'GET';
  const authType: ApiAuthType =
    raw?.authType === 'bearer' ||
    raw?.authType === 'header' ||
    raw?.authType === 'query' ||
    raw?.authType === 'none'
      ? raw.authType
      : 'none';

  const regionsRaw = Array.isArray(raw?.supportedRegions)
    ? raw.supportedRegions.filter((r): r is ApiRegionCode =>
        ALL_PROVIDER_REGIONS.includes(r as ApiRegionCode)
      )
    : [];
  const supportedRegions: ApiRegionCode[] =
    regionsRaw.length > 0
      ? regionsRaw
      : isDefaultNftoken
      ? [...NFTOKEN_CONFIRMED_CHECKER_REGIONS]
      : ['AUTO', 'IND', 'BD'];

  const encryptedApiKey =
    typeof raw?.encryptedApiKey === 'string' && raw.encryptedApiKey.trim()
      ? raw.encryptedApiKey.trim()
      : null;
  const hasApiKey = Boolean(encryptedApiKey);

  const reqParamsRaw = (raw?.requestParams || {}) as Partial<ApiRequestParamsConfig>;
  const mapRaw = (raw?.responseMapping || {}) as Partial<ApiResponseMapping>;

  return {
    id: safeId,
    isDefault: Boolean(raw?.isDefault ?? isDefaultNftoken),
    providerType,
    name:
      typeof raw?.name === 'string' && raw.name.trim()
        ? raw.name.trim().slice(0, 80)
        : envDefault.name,
    baseUrl: rawBaseUrl,
    endpoint: normalizedEndpoint,
    status,
    enabled: status === 'active',
    httpMethod,
    authType,
    authParamName:
      typeof raw?.authParamName === 'string' ? raw.authParamName.trim().slice(0, 64) : '',
    headers: sanitizeProviderHeadersForStore(
      raw?.headers as Record<string, unknown> | undefined
    ),
    requestParams: {
      uidParam:
        typeof reqParamsRaw.uidParam === 'string' && reqParamsRaw.uidParam.trim()
          ? reqParamsRaw.uidParam.trim().slice(0, 48)
          : 'uid',
      regionParam:
        typeof reqParamsRaw.regionParam === 'string'
          ? reqParamsRaw.regionParam.trim().slice(0, 48)
          : 'region',
      extraParams: sanitizeStringRecordForStore(
        reqParamsRaw.extraParams as Record<string, unknown> | undefined
      ),
    },
    responseMapping: {
      rootDataPath:
        typeof mapRaw.rootDataPath === 'string' ? mapRaw.rootDataPath.trim() : '',
      nicknamePath:
        typeof mapRaw.nicknamePath === 'string' && mapRaw.nicknamePath.trim()
          ? mapRaw.nicknamePath.trim()
          : DEFAULT_NFTOKEN_RESPONSE_MAPPING.nicknamePath,
      uidPath:
        typeof mapRaw.uidPath === 'string'
          ? mapRaw.uidPath.trim()
          : DEFAULT_NFTOKEN_RESPONSE_MAPPING.uidPath,
      levelPath:
        typeof mapRaw.levelPath === 'string'
          ? mapRaw.levelPath.trim()
          : DEFAULT_NFTOKEN_RESPONSE_MAPPING.levelPath,
      likesPath:
        typeof mapRaw.likesPath === 'string'
          ? mapRaw.likesPath.trim()
          : DEFAULT_NFTOKEN_RESPONSE_MAPPING.likesPath,
      regionPath:
        typeof mapRaw.regionPath === 'string'
          ? mapRaw.regionPath.trim()
          : DEFAULT_NFTOKEN_RESPONSE_MAPPING.regionPath,
      rankPath:
        typeof mapRaw.rankPath === 'string'
          ? mapRaw.rankPath.trim()
          : DEFAULT_NFTOKEN_RESPONSE_MAPPING.rankPath,
      maxRankPath:
        typeof mapRaw.maxRankPath === 'string'
          ? mapRaw.maxRankPath.trim()
          : DEFAULT_NFTOKEN_RESPONSE_MAPPING.maxRankPath,
      rankingPointsPath:
        typeof mapRaw.rankingPointsPath === 'string'
          ? mapRaw.rankingPointsPath.trim()
          : DEFAULT_NFTOKEN_RESPONSE_MAPPING.rankingPointsPath,
      csRankPath:
        typeof mapRaw.csRankPath === 'string'
          ? mapRaw.csRankPath.trim()
          : DEFAULT_NFTOKEN_RESPONSE_MAPPING.csRankPath,
      csMaxRankPath:
        typeof mapRaw.csMaxRankPath === 'string'
          ? mapRaw.csMaxRankPath.trim()
          : DEFAULT_NFTOKEN_RESPONSE_MAPPING.csMaxRankPath,
      csPointsPath:
        typeof mapRaw.csPointsPath === 'string'
          ? mapRaw.csPointsPath.trim()
          : DEFAULT_NFTOKEN_RESPONSE_MAPPING.csPointsPath,
      guildNamePath:
        typeof mapRaw.guildNamePath === 'string'
          ? mapRaw.guildNamePath.trim()
          : DEFAULT_NFTOKEN_RESPONSE_MAPPING.guildNamePath,
      guildIdPath:
        typeof mapRaw.guildIdPath === 'string'
          ? mapRaw.guildIdPath.trim()
          : DEFAULT_NFTOKEN_RESPONSE_MAPPING.guildIdPath,
      guildLevelPath:
        typeof mapRaw.guildLevelPath === 'string'
          ? mapRaw.guildLevelPath.trim()
          : DEFAULT_NFTOKEN_RESPONSE_MAPPING.guildLevelPath,
      guildMembersPath:
        typeof mapRaw.guildMembersPath === 'string'
          ? mapRaw.guildMembersPath.trim()
          : DEFAULT_NFTOKEN_RESPONSE_MAPPING.guildMembersPath,
      banStatusPath:
        typeof mapRaw.banStatusPath === 'string'
          ? mapRaw.banStatusPath.trim()
          : DEFAULT_NFTOKEN_RESPONSE_MAPPING.banStatusPath,
      avatarUrlPath:
        typeof mapRaw.avatarUrlPath === 'string'
          ? mapRaw.avatarUrlPath.trim()
          : DEFAULT_NFTOKEN_RESPONSE_MAPPING.avatarUrlPath,
      bannerUrlPath:
        typeof mapRaw.bannerUrlPath === 'string'
          ? mapRaw.bannerUrlPath.trim()
          : DEFAULT_NFTOKEN_RESPONSE_MAPPING.bannerUrlPath,
      signaturePath:
        typeof mapRaw.signaturePath === 'string'
          ? mapRaw.signaturePath.trim()
          : DEFAULT_NFTOKEN_RESPONSE_MAPPING.signaturePath,
      createdAtPath:
        typeof mapRaw.createdAtPath === 'string'
          ? mapRaw.createdAtPath.trim()
          : DEFAULT_NFTOKEN_RESPONSE_MAPPING.createdAtPath,
      lastLoginAtPath:
        typeof mapRaw.lastLoginAtPath === 'string'
          ? mapRaw.lastLoginAtPath.trim()
          : DEFAULT_NFTOKEN_RESPONSE_MAPPING.lastLoginAtPath,
      creditScorePath:
        typeof mapRaw.creditScorePath === 'string'
          ? mapRaw.creditScorePath.trim()
          : DEFAULT_NFTOKEN_RESPONSE_MAPPING.creditScorePath,
    },
    testUid:
      typeof raw?.testUid === 'string' && /^\d{6,12}$/.test(raw.testUid.trim())
        ? raw.testUid.trim()
        : '338277714',
    apiKey: null,
    encryptedApiKey,
    useEnvApiKeyFallback: false,
    hasApiKey,
    apiKeyLast4: hasApiKey ? raw?.apiKeyLast4 ?? '••••' : null,
    apiKeyUpdatedAt: hasApiKey ? raw?.apiKeyUpdatedAt ?? null : null,
    apiKeyDisabled: authType === 'none' && !hasApiKey,
    apiKeySource: hasApiKey ? 'encrypted_db' : 'none',
    userAgent:
      typeof raw?.userAgent === 'string' && raw.userAgent.trim()
        ? raw.userAgent.trim().slice(0, 120)
        : NFTOKEN_USER_AGENT,
    supportedRegions,
    timeoutMs:
      typeof raw?.timeoutMs === 'number' && Number.isFinite(raw.timeoutMs)
        ? Math.min(30_000, Math.max(1500, Math.round(raw.timeoutMs)))
        : 8000,
    cacheTtlSeconds:
      typeof raw?.cacheTtlSeconds === 'number' && Number.isFinite(raw.cacheTtlSeconds)
        ? Math.min(3600, Math.max(0, Math.round(raw.cacheTtlSeconds)))
        : 300,
    rateLimitPerMinute:
      typeof raw?.rateLimitPerMinute === 'number' && Number.isFinite(raw.rateLimitPerMinute)
        ? Math.min(300, Math.max(1, Math.round(raw.rateLimitPerMinute)))
        : 30,
    lastStatus:
      raw?.lastStatus === 'ok' ||
      raw?.lastStatus === 'degraded' ||
      raw?.lastStatus === 'error'
        ? raw.lastStatus
        : 'untested',
    lastError: raw?.lastError ?? null,
    lastTestedAt: raw?.lastTestedAt ?? null,
    lastSuccessAt: raw?.lastSuccessAt ?? null,
    lastHttpStatus: raw?.lastHttpStatus ?? null,
    lastContentType: raw?.lastContentType ?? null,
    lastDiagnosticDetail: raw?.lastDiagnosticDetail ?? null,
    requestsTotal: Number(raw?.requestsTotal ?? 0) || 0,
    errorsTotal: Number(raw?.errorsTotal ?? 0) || 0,
    successCount: Number(raw?.successCount ?? 0) || 0,
    failedCount: Number(raw?.failedCount ?? 0) || 0,
    lastLatencyMs:
      typeof raw?.lastLatencyMs === 'number' ? raw.lastLatencyMs : null,
    avgLatencyMs: Number(raw?.avgLatencyMs ?? 0) || 0,
    capabilities: Array.isArray(raw?.capabilities)
      ? raw.capabilities.map((c) => String(c))
      : providerType === 'nftoken'
      ? ['playerInfo', 'bannerImage', 'avatarImage', 'keyless']
      : ['playerInfo', 'customJson'],
    createdAt: raw?.createdAt ?? envDefault.createdAt,
    updatedAt: raw?.updatedAt ?? envDefault.updatedAt,
  };
}

export function createDefaultProvidersRegistry(
  seedProvider?: Partial<StoredApiProviderConfig>
): StoredApiProvidersRegistry {
  const defaultProv = normalizeStoredProviderConfig(
    seedProvider ? { ...seedProvider, id: NFTOKEN_PROVIDER_ID, isDefault: true } : undefined,
    getEnvProviderConfig()
  );
  return {
    activeProviderId: defaultProv.id,
    fallbackProviderId: null,
    providers: [defaultProv],
    changeLogs: [],
  };
}

export function normalizeStoredProvidersRegistry(
  raw: Partial<StoredApiProvidersRegistry> | null | undefined,
  legacySingleProvider?: Partial<StoredApiProviderConfig>
): StoredApiProvidersRegistry {
  const rawList = Array.isArray(raw?.providers) ? raw.providers : [];
  const providers: StoredApiProviderConfig[] = [];
  const seenIds = new Set<string>();

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const norm = normalizeStoredProviderConfig(item);
    if (!seenIds.has(norm.id)) {
      seenIds.add(norm.id);
      providers.push(norm);
    }
  }

  if (providers.length === 0) {
    return createDefaultProvidersRegistry(legacySingleProvider);
  }

  const activeProviderId =
    typeof raw?.activeProviderId === 'string' &&
    seenIds.has(raw.activeProviderId)
      ? raw.activeProviderId
      : providers[0].id;

  const fallbackProviderId =
    typeof raw?.fallbackProviderId === 'string' &&
    raw.fallbackProviderId !== activeProviderId &&
    seenIds.has(raw.fallbackProviderId)
      ? raw.fallbackProviderId
      : null;

  const changeLogs = Array.isArray(raw?.changeLogs)
    ? raw.changeLogs.slice(0, 200)
    : [];

  return {
    activeProviderId,
    fallbackProviderId,
    providers,
    changeLogs,
  };
}

export function sanitizeProviderForPersistence(
  cfg: StoredApiProviderConfig
): StoredApiProviderConfig {
  const norm = normalizeStoredProviderConfig(cfg);
  return {
    ...norm,
    // Plaintext secret is NEVER persisted; only AES-256-GCM encryptedApiKey is stored.
    apiKey: null,
    useEnvApiKeyFallback: false,
  };
}

export function toPublicProviderConfig(
  cfg: StoredApiProviderConfig,
  _options: { includeKeyMeta?: boolean } = {}
): ApiProviderPublicConfig {
  const norm = normalizeStoredProviderConfig(cfg);
  const {
    apiKey: _apiKey,
    encryptedApiKey,
    useEnvApiKeyFallback: _useEnvApiKeyFallback,
    ...rest
  } = norm;

  const hasApiKey = Boolean(encryptedApiKey || rest.hasApiKey);
  return {
    ...rest,
    hasApiKey,
    apiKeyDisabled: rest.authType === 'none' && !hasApiKey,
    apiKeySource: hasApiKey ? 'encrypted_db' : 'none',
    apiKeyLast4: hasApiKey ? rest.apiKeyLast4 ?? '••••' : null,
    apiKeyUpdatedAt: hasApiKey ? rest.apiKeyUpdatedAt ?? null : null,
    lastSuccessAt: rest.lastSuccessAt ?? null,
    successCount: Number(rest.successCount ?? 0),
    failedCount: Number(rest.failedCount ?? 0),
  };
}

// ==================================================
// PUBG MOBILE PROVIDERS REGISTRY (STRICTLY ISOLATED)
// ==================================================

export const ALL_PUBG_REGIONS: PubgRegionCode[] = [
  'AUTO',
  'GLOBAL',
  'ME',
  'EU',
  'ASIA',
  'NA',
  'KRJP',
  'SA',
];

export const DEFAULT_PUBG_RESPONSE_MAPPING: PubgResponseMapping = {
  rootDataPath: '',
  nicknamePath: 'nickname',
  uidPath: 'uid',
  levelPath: 'level',
  rankPath: 'rank',
  rankingPointsPath: 'rankingPoints',
  regionPath: 'region',
  clanNamePath: 'clan.name',
  clanTagPath: 'clan.tag',
  clanLevelPath: 'clan.level',
  matchesPath: 'statistics.matches',
  winsPath: 'statistics.wins',
  killsPath: 'statistics.kills',
  kdPath: 'statistics.kd',
  winRatePath: 'statistics.winRate',
  headshotRatePath: 'statistics.headshotRate',
  top10Path: 'statistics.top10',
  damageAvgPath: 'statistics.damageAvg',
  avatarUrlPath: 'avatarUrl',
};

export function normalizeStoredPubgProviderConfig(
  raw: Partial<StoredPubgProviderConfig> | null | undefined
): StoredPubgProviderConfig {
  const now = new Date().toISOString();
  const safeId =
    typeof raw?.id === 'string' && raw.id.trim()
      ? raw.id.trim().slice(0, 64)
      : `pubg-prov-${Date.now()}`;
  const rawBaseUrl =
    typeof raw?.baseUrl === 'string' && raw.baseUrl.trim()
      ? raw.baseUrl.trim().replace(/\/+$/, '')
      : 'https://api.example.com';
  const rawEndpoint =
    typeof raw?.endpoint === 'string' && raw.endpoint.trim()
      ? raw.endpoint.trim()
      : '/player';
  const normalizedEndpoint = rawEndpoint.startsWith('/') ? rawEndpoint : `/${rawEndpoint}`;

  const status: ApiProviderStatus =
    raw?.status === 'disabled' || raw?.enabled === false ? 'disabled' : 'active';
  const httpMethod: ApiHttpMethod = raw?.httpMethod === 'POST' ? 'POST' : 'GET';
  const authType: ApiAuthType =
    raw?.authType === 'bearer' ||
    raw?.authType === 'header' ||
    raw?.authType === 'query' ||
    raw?.authType === 'none'
      ? raw.authType
      : 'none';

  const regionsRaw = Array.isArray(raw?.supportedRegions)
    ? raw.supportedRegions.filter((r): r is PubgRegionCode =>
        ALL_PUBG_REGIONS.includes(r as PubgRegionCode)
      )
    : [];
  const supportedRegions: PubgRegionCode[] =
    regionsRaw.length > 0 ? regionsRaw : ['AUTO', 'GLOBAL', 'ME', 'EU'];

  const encryptedApiKey =
    typeof raw?.encryptedApiKey === 'string' && raw.encryptedApiKey.trim()
      ? raw.encryptedApiKey.trim()
      : null;
  const hasApiKey = Boolean(encryptedApiKey);

  const reqParamsRaw = (raw?.requestParams || {}) as Partial<PubgRequestParamsConfig>;
  const mapRaw = (raw?.responseMapping || {}) as Partial<PubgResponseMapping>;
  const mapField = (val: unknown, fallback: string) =>
    typeof val === 'string' ? val.trim() : fallback;

  return {
    id: safeId,
    game: 'pubg',
    name:
      typeof raw?.name === 'string' && raw.name.trim()
        ? raw.name.trim().slice(0, 80)
        : 'PUBG API Provider',
    baseUrl: rawBaseUrl,
    endpoint: normalizedEndpoint,
    status,
    enabled: status === 'active',
    httpMethod,
    authType,
    authParamName:
      typeof raw?.authParamName === 'string' ? raw.authParamName.trim().slice(0, 64) : '',
    headers: sanitizeProviderHeadersForStore(
      raw?.headers as Record<string, unknown> | undefined
    ),
    requestParams: {
      uidParam:
        typeof reqParamsRaw.uidParam === 'string' && reqParamsRaw.uidParam.trim()
          ? reqParamsRaw.uidParam.trim().slice(0, 48)
          : 'uid',
      regionParam:
        typeof reqParamsRaw.regionParam === 'string'
          ? reqParamsRaw.regionParam.trim().slice(0, 48)
          : 'region',
      extraParams: sanitizeStringRecordForStore(
        reqParamsRaw.extraParams as Record<string, unknown> | undefined
      ),
    },
    responseMapping: {
      rootDataPath: mapField(mapRaw.rootDataPath, DEFAULT_PUBG_RESPONSE_MAPPING.rootDataPath || ''),
      nicknamePath:
        typeof mapRaw.nicknamePath === 'string' && mapRaw.nicknamePath.trim()
          ? mapRaw.nicknamePath.trim()
          : DEFAULT_PUBG_RESPONSE_MAPPING.nicknamePath,
      uidPath: mapField(mapRaw.uidPath, DEFAULT_PUBG_RESPONSE_MAPPING.uidPath || 'uid'),
      levelPath: mapField(mapRaw.levelPath, DEFAULT_PUBG_RESPONSE_MAPPING.levelPath || 'level'),
      rankPath: mapField(mapRaw.rankPath, DEFAULT_PUBG_RESPONSE_MAPPING.rankPath || 'rank'),
      rankingPointsPath: mapField(
        mapRaw.rankingPointsPath,
        DEFAULT_PUBG_RESPONSE_MAPPING.rankingPointsPath || 'rankingPoints'
      ),
      regionPath: mapField(mapRaw.regionPath, DEFAULT_PUBG_RESPONSE_MAPPING.regionPath || 'region'),
      clanNamePath: mapField(
        mapRaw.clanNamePath,
        DEFAULT_PUBG_RESPONSE_MAPPING.clanNamePath || 'clan.name'
      ),
      clanTagPath: mapField(
        mapRaw.clanTagPath,
        DEFAULT_PUBG_RESPONSE_MAPPING.clanTagPath || 'clan.tag'
      ),
      clanLevelPath: mapField(
        mapRaw.clanLevelPath,
        DEFAULT_PUBG_RESPONSE_MAPPING.clanLevelPath || 'clan.level'
      ),
      matchesPath: mapField(
        mapRaw.matchesPath,
        DEFAULT_PUBG_RESPONSE_MAPPING.matchesPath || 'statistics.matches'
      ),
      winsPath: mapField(
        mapRaw.winsPath,
        DEFAULT_PUBG_RESPONSE_MAPPING.winsPath || 'statistics.wins'
      ),
      killsPath: mapField(
        mapRaw.killsPath,
        DEFAULT_PUBG_RESPONSE_MAPPING.killsPath || 'statistics.kills'
      ),
      kdPath: mapField(mapRaw.kdPath, DEFAULT_PUBG_RESPONSE_MAPPING.kdPath || 'statistics.kd'),
      winRatePath: mapField(
        mapRaw.winRatePath,
        DEFAULT_PUBG_RESPONSE_MAPPING.winRatePath || 'statistics.winRate'
      ),
      headshotRatePath: mapField(
        mapRaw.headshotRatePath,
        DEFAULT_PUBG_RESPONSE_MAPPING.headshotRatePath || 'statistics.headshotRate'
      ),
      top10Path: mapField(
        mapRaw.top10Path,
        DEFAULT_PUBG_RESPONSE_MAPPING.top10Path || 'statistics.top10'
      ),
      damageAvgPath: mapField(
        mapRaw.damageAvgPath,
        DEFAULT_PUBG_RESPONSE_MAPPING.damageAvgPath || 'statistics.damageAvg'
      ),
      avatarUrlPath: mapField(
        mapRaw.avatarUrlPath,
        DEFAULT_PUBG_RESPONSE_MAPPING.avatarUrlPath || 'avatarUrl'
      ),
    },
    testUid:
      typeof raw?.testUid === 'string' && /^\d{5,15}$/.test(raw.testUid.trim())
        ? raw.testUid.trim()
        : '5123456789',
    apiKey: null,
    encryptedApiKey,
    hasApiKey,
    apiKeyLast4: hasApiKey ? raw?.apiKeyLast4 ?? '••••' : null,
    apiKeyUpdatedAt: hasApiKey ? raw?.apiKeyUpdatedAt ?? null : null,
    supportedRegions,
    timeoutMs:
      typeof raw?.timeoutMs === 'number' && Number.isFinite(raw.timeoutMs)
        ? Math.min(30_000, Math.max(1500, Math.round(raw.timeoutMs)))
        : 8000,
    cacheTtlSeconds:
      typeof raw?.cacheTtlSeconds === 'number' && Number.isFinite(raw.cacheTtlSeconds)
        ? Math.min(3600, Math.max(0, Math.round(raw.cacheTtlSeconds)))
        : 300,
    rateLimitPerMinute:
      typeof raw?.rateLimitPerMinute === 'number' && Number.isFinite(raw.rateLimitPerMinute)
        ? Math.min(300, Math.max(1, Math.round(raw.rateLimitPerMinute)))
        : 30,
    lastStatus:
      raw?.lastStatus === 'ok' ||
      raw?.lastStatus === 'degraded' ||
      raw?.lastStatus === 'error'
        ? raw.lastStatus
        : 'untested',
    lastError: raw?.lastError ?? null,
    lastTestedAt: raw?.lastTestedAt ?? null,
    lastSuccessAt: raw?.lastSuccessAt ?? null,
    lastHttpStatus: raw?.lastHttpStatus ?? null,
    lastContentType: raw?.lastContentType ?? null,
    lastDiagnosticDetail: raw?.lastDiagnosticDetail ?? null,
    requestsTotal: Number(raw?.requestsTotal ?? 0) || 0,
    errorsTotal: Number(raw?.errorsTotal ?? 0) || 0,
    successCount: Number(raw?.successCount ?? 0) || 0,
    failedCount: Number(raw?.failedCount ?? 0) || 0,
    lastLatencyMs: typeof raw?.lastLatencyMs === 'number' ? raw.lastLatencyMs : null,
    avgLatencyMs: Number(raw?.avgLatencyMs ?? 0) || 0,
    createdAt: raw?.createdAt ?? now,
    updatedAt: raw?.updatedAt ?? now,
  };
}

export function createDefaultPubgProvidersRegistry(): StoredPubgProvidersRegistry {
  // Never pre-seed fake/mock PUBG API providers. Admin configures & tests real PUBG API providers.
  return {
    activeProviderId: null,
    providers: [],
    changeLogs: [],
  };
}

export function normalizeStoredPubgProvidersRegistry(
  raw: Partial<StoredPubgProvidersRegistry> | null | undefined
): StoredPubgProvidersRegistry {
  const rawList = Array.isArray(raw?.providers) ? raw.providers : [];
  const providers: StoredPubgProviderConfig[] = [];
  const seenIds = new Set<string>();

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const norm = normalizeStoredPubgProviderConfig(item);
    if (!seenIds.has(norm.id)) {
      seenIds.add(norm.id);
      providers.push(norm);
    }
  }

  const activeProviderId =
    typeof raw?.activeProviderId === 'string' && seenIds.has(raw.activeProviderId)
      ? raw.activeProviderId
      : null;

  const changeLogs = Array.isArray(raw?.changeLogs)
    ? raw.changeLogs.slice(0, 200)
    : [];

  return {
    activeProviderId,
    providers,
    changeLogs,
  };
}

export function sanitizePubgProviderForPersistence(
  cfg: StoredPubgProviderConfig
): StoredPubgProviderConfig {
  const norm = normalizeStoredPubgProviderConfig(cfg);
  return {
    ...norm,
    // Plaintext secret is NEVER persisted; only encryptedApiKey is stored.
    apiKey: null,
  };
}

export function toPublicPubgProviderConfig(
  cfg: StoredPubgProviderConfig
): PubgApiProviderPublicConfig {
  const norm = normalizeStoredPubgProviderConfig(cfg);
  const { apiKey: _apiKey, encryptedApiKey, ...rest } = norm;
  const hasApiKey = Boolean(encryptedApiKey || rest.hasApiKey);
  return {
    ...rest,
    hasApiKey,
    apiKeyLast4: hasApiKey ? rest.apiKeyLast4 ?? '••••' : null,
    apiKeyUpdatedAt: hasApiKey ? rest.apiKeyUpdatedAt ?? null : null,
    lastSuccessAt: rest.lastSuccessAt ?? null,
    successCount: Number(rest.successCount ?? 0),
    failedCount: Number(rest.failedCount ?? 0),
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
    pubgCheckLogs: [],
    complaints: [],
    notifications: [],
    aiConversations: [],
    aiSettings: { ...DEFAULT_AI_SETTINGS },
    apiProvider: getEnvProviderConfig(),
    apiProvidersRegistry: createDefaultProvidersRegistry(),
    pubgProvidersRegistry: createDefaultPubgProvidersRegistry(),
    humanChallenges: [],
    siteGallery: DEFAULT_GALLERY_ITEMS,
    avatarPresets: DEFAULT_AVATAR_PRESETS,
    siteFaqs: DEFAULT_FAQS,
    websiteContent: DEFAULT_WEBSITE_CONTENT,
    verificationSettings: DEFAULT_VERIFICATION_SETTINGS,
    securitySettings: DEFAULT_SECURITY_SETTINGS,
    systemSettings: DEFAULT_SYSTEM_SETTINGS,
    securityEvents: [],
    loginAttempts: [],
    securityAlerts: [],
    lastSecurityScan: null,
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
  if (!fs.existsSync(AVATARS_DIR)) {
    fs.mkdirSync(AVATARS_DIR, { recursive: true });
  }
}

export function getProofsDir(): string {
  ensureDataDirs();
  return PROOFS_DIR;
}

export function getAvatarsDir(): string {
  ensureDataDirs();
  return AVATARS_DIR;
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
        pubgCheckLogs: Array.isArray(parsed.pubgCheckLogs)
          ? parsed.pubgCheckLogs.map((c) => ({
              ...c,
              game: 'pubg' as const,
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
        apiProvider: normalizeStoredProviderConfig(
          parsed.apiProvider as Partial<StoredApiProviderConfig> | undefined,
          getEnvProviderConfig()
        ),
        apiProvidersRegistry: normalizeStoredProvidersRegistry(
          parsed.apiProvidersRegistry as Partial<StoredApiProvidersRegistry> | undefined,
          parsed.apiProvider as Partial<StoredApiProviderConfig> | undefined
        ),
        pubgProvidersRegistry: normalizeStoredPubgProvidersRegistry(
          parsed.pubgProvidersRegistry as Partial<StoredPubgProvidersRegistry> | undefined
        ),
        humanChallenges: Array.isArray(parsed.humanChallenges)
          ? parsed.humanChallenges
          : [],
        siteGallery:
          Array.isArray(parsed.siteGallery) && parsed.siteGallery.length > 0
            ? parsed.siteGallery
            : DEFAULT_GALLERY_ITEMS,
        avatarPresets:
          Array.isArray(parsed.avatarPresets) && parsed.avatarPresets.length > 0
            ? parsed.avatarPresets
            : DEFAULT_AVATAR_PRESETS,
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
        securityEvents: Array.isArray(parsed.securityEvents)
          ? parsed.securityEvents.slice(0, 500)
          : [],
        loginAttempts: Array.isArray(parsed.loginAttempts)
          ? parsed.loginAttempts.slice(0, 500)
          : [],
        securityAlerts: Array.isArray(parsed.securityAlerts)
          ? parsed.securityAlerts.slice(0, 200)
          : [],
        lastSecurityScan: parsed.lastSecurityScan ?? null,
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
  const reg = normalizeStoredProvidersRegistry(
    dbCache.apiProvidersRegistry,
    dbCache.apiProvider
  );
  const pubgReg = normalizeStoredPubgProvidersRegistry(
    dbCache.pubgProvidersRegistry
  );
  const active =
    reg.providers.find((p) => p.id === reg.activeProviderId) || reg.providers[0];
  const persistable: KryptonDatabase = {
    ...dbCache,
    apiProvider: sanitizeProviderForPersistence(active),
    apiProvidersRegistry: {
      ...reg,
      providers: reg.providers.map(sanitizeProviderForPersistence),
      changeLogs: reg.changeLogs.slice(0, 200),
    },
    pubgProvidersRegistry: {
      ...pubgReg,
      providers: pubgReg.providers.map(sanitizePubgProviderForPersistence),
      changeLogs: pubgReg.changeLogs.slice(0, 200),
    },
    users: dbCache.users,
  };
  fs.writeFileSync(tmpPath, JSON.stringify(persistable, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_FILE);
}

