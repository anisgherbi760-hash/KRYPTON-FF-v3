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
  AiIntegrationProviderId,
  ApiCredentialPublicRecord,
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
  AvatarUploadLogEntry,
  BannerPresetItem,
  CheckerRegion,
  CmsFaqItem,
  Complaint,
  DnaCardRecord,
  FeatureFlagsMap,
  FreeFireLikesLog,
  FreeFireLikesProviderPublicConfig,
  FreeFireProviderType,
  GalleryMediaItem,
  HumanVerificationSettings,
  KryptonChallengeType,
  LoginAttemptRecord,
  MobileVersoSupplementaryConfig,
  NexffSupplementaryConfig,
  ProviderAlertEntry,
  ProviderFailureLogEntry,
  ProviderHealthStatus,
  ProviderMonitoringConfig,
  PubgApiProviderPublicConfig,
  PubgCheckLog,
  PubgProviderChangeLogEntry,
  PubgRegionCode,
  PubgRequestParamsConfig,
  PubgResponseMapping,
  PushCampaignRecord,
  SecurityAlertRecord,
  SecurityEventRecord,
  SecuritySelfScanResult,
  SecuritySettings,
  ServerRegion,
  SystemSettings,
  ProfileSystemSettings,
  UserNotification,
  UserProfileMeta,
  WebsiteContentConfig,
} from '../src/types/krypton.ts';
import {
  ALLOWED_FF_PROVIDER_IDS,
  AURAFFX_FF_PROVIDER_ID,
  FREEFIRE_PROFILE_API_PROVIDER_ID,
  INFOFF_PROVIDER_ID,
  MOBILEVERSO_FF_PROVIDER_ID,
  REMOVED_LEGACY_FF_PROVIDER_IDS,
  SUPPLEMENTARY_FF_PROVIDER_ID,
  getAuraFfProviderPreset,
  getFreeFireProfileApiPreset,
  getInfoFfProviderPreset,
  getMobileVersoProviderPreset,
  getNftokenProviderPreset,
  getSupplementaryProviderPreset,
} from './providers/external-presets.ts';
import { getDefaultMobileVersoConfig } from './providers/mobileverso-provider.ts';
import { getDefaultNexffConfig } from './providers/nexff-provider.ts';

export interface StoredApiProviderConfig extends ApiProviderPublicConfig {
  apiKey: string | null;
  encryptedApiKey?: string | null;
  useEnvApiKeyFallback?: boolean;
}

export interface StoredApiProvidersRegistry {
  activeProviderId: string;
  fallbackProviderId: string | null;
  providers: StoredApiProviderConfig[];
  supplementaryMobileVerso: MobileVersoSupplementaryConfig;
  supplementaryNexff: NexffSupplementaryConfig;
  changeLogs: ApiProviderChangeLogEntry[];
  failureLogs?: ProviderFailureLogEntry[];
  monitoring?: ProviderMonitoringConfig;
  alerts?: ProviderAlertEntry[];
  registryInitialized?: boolean;
  profileApiSeeded?: boolean;
  aggregationMode?: 'parallel_aggregate' | 'aggregate' | 'failover';
}

export interface StoredAiIntegrationProvider {
  provider: AiIntegrationProviderId;
  enabled: boolean;
  encryptedApiKey: string | null;
  model: string;
  baseUrl: string;
  timeoutMs?: number;
  maxOutputTokens?: number;
  temperature?: number | null;
  lastTestOk: boolean | null;
  lastTestHttpStatus: number | null;
  lastTestLatencyMs: number | null;
  lastTestMessage: string | null;
  lastTestError: string | null;
  lastTestedAt: string | null;
  updatedAt: string;
}

export interface StoredAiIntegrationsRegistry {
  defaultProvider: AiIntegrationProviderId;
  fallbackProvider?: AiIntegrationProviderId | null;
  automaticFailover?: boolean;
  providers: Record<AiIntegrationProviderId, StoredAiIntegrationProvider>;
}

export interface StoredApiCredentialRecord
  extends Omit<ApiCredentialPublicRecord, 'hasStoredKey' | 'envConfigured' | 'keySource'> {
  encryptedApiKey: string | null;
}

export interface StoredPubgProviderConfig extends PubgApiProviderPublicConfig {
  apiKey: string | null;
  encryptedApiKey?: string | null;
}

export interface StoredPubgProvidersRegistry {
  activeProviderId: string | null;
  aggregationMode?: 'parallel_aggregate';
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
  lastIpAddress?: string | null;
  lastIpSource?: string | null;
  lastBrowser?: string | null;
  lastOs?: string | null;
  lastDeviceCategory?: 'mobile' | 'tablet' | 'desktop' | 'bot' | 'unknown' | null;
  lastCountry?: string | null;
  lastRegion?: string | null;
  lastCity?: string | null;
  lastTimezone?: string | null;
  lastGeoSource?: string | null;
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
  users: StoredUserRecord[];
  adminAllowlist: StoredAdminAllowlistRecord[];
  adminAuditLogs: AdminAuditLog[];
  checkLogs: AccountCheckLog[];
  pubgCheckLogs: PubgCheckLog[];
  dnaCards: DnaCardRecord[];
  complaints: Complaint[];
  notifications: UserNotification[];
  aiConversations: AiConversationRecord[];
  aiSettings: AiSystemSettings;
  aiIntegrations?: StoredAiIntegrationsRegistry;
  apiCredentials?: StoredApiCredentialRecord[];
  apiProvider: StoredApiProviderConfig;
  apiProvidersRegistry: StoredApiProvidersRegistry;
  pubgProvidersRegistry: StoredPubgProvidersRegistry;
  humanChallenges: StoredHumanChallengeRecord[];
  siteGallery: GalleryMediaItem[];
  avatarPresets: AvatarPresetItem[];
  bannerPresets?: BannerPresetItem[];
  userProfilesMeta?: Record<string, UserProfileMeta>;
  profileSettings?: ProfileSystemSettings;
  avatarUploadLogs?: AvatarUploadLogEntry[];
  siteFaqs: CmsFaqItem[];
  websiteContent: WebsiteContentConfig;
  verificationSettings: HumanVerificationSettings;
  securitySettings: SecuritySettings;
  systemSettings: SystemSettings;
  featureFlags?: FeatureFlagsMap;
  securityEvents: SecurityEventRecord[];
  loginAttempts: LoginAttemptRecord[];
  securityAlerts: SecurityAlertRecord[];
  lastSecurityScan: SecuritySelfScanResult | null;
  likesProvider?: (FreeFireLikesProviderPublicConfig & { apiKey: string | null; encryptedApiKey?: string | null }) | null;
  likesLogs?: FreeFireLikesLog[];
  pushSubscriptions?: StoredPushSubscriptionRecord[];
  pushNotificationCampaigns?: PushCampaignRecord[];
  vpnProtection?: unknown;
}

export interface StoredPushSubscriptionRecord {
  id: string;
  userId: string;
  fcmToken: string;
  platform: string;
  browser: string;
  isActive: boolean;
  lastFailureReason?: string | null;
  createdAt: string;
  updatedAt: string;
  lastSeenAt: string;
}

export const ALL_ADMIN_PERMISSIONS: AdminPermission[] = [
  'overview',
  'users',
  'admins',
  'uid_checker',
  'complaints',
  'dna',
  'ai',
  'ai_integrations',
  'providers',
  'api_credentials',
  'api_monitoring',
  'pubg_providers',
  'likes_provider',
  'verification',
  'gallery',
  'faqs',
  'content',
  'notifications',
  'analytics',
  'logs',
  'security',
  'features',
  'developer_api_lab',
  'settings',
];

export const DEFAULT_ROLE_PERMISSIONS: Record<AdminRole, AdminPermission[]> = {
  super_admin: [...ALL_ADMIN_PERMISSIONS],
  admin: [
    'overview',
    'users',
    'uid_checker',
    'complaints',
    'dna',
    'ai',
    'ai_integrations',
    'providers',
    'api_credentials',
    'api_monitoring',
    'pubg_providers',
    'likes_provider',
    'verification',
    'gallery',
    'faqs',
    'content',
    'notifications',
    'analytics',
    'logs',
    'security',
    'features',
    'developer_api_lab',
    'settings',
  ],
  moderator: [
    'overview',
    'users',
    'uid_checker',
    'complaints',
    'dna',
    'notifications',
  ],
};

export function normalizeAdminPermissions(raw: unknown): AdminPermission[] {
  const validSet = new Set<AdminPermission>(ALL_ADMIN_PERMISSIONS);
  const input = Array.isArray(raw) ? raw : [];
  const normalized = new Set<AdminPermission>();
  for (const item of input) {
    const val = String(item || '').trim();
    if (val === 'orders') {
      normalized.add('complaints');
      continue;
    }
    if (val === 'payments' || val === 'points' || val === 'referrals') {
      continue;
    }
    if (validSet.has(val as AdminPermission)) {
      normalized.add(val as AdminPermission);
    }
  }
  return Array.from(normalized);
}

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
const AVATARS_DIR = path.resolve(DATA_DIR, 'avatars');
const DB_FILE = path.resolve(DATA_DIR, 'krypton-db.json');

export const ALL_REGIONS: ServerRegion[] = ['ME', 'EU', 'BR', 'IND', 'SG', 'ID', 'TH'];

export const DEFAULT_AI_SETTINGS: AiSystemSettings = {
  aiEnabled: true,
  autoReplyEnabled: true,
  autoReplyTemplate:
    'مرحباً {name}، استلمنا شكواك حول "{title}" وتم تسجيلها برقم {code}.',
  rateLimitPerMinute: 25,
  knowledgeBase: [
    {
      id: 'kb-checker-ff',
      question: 'ماذا يقدم فاحص حسابات Free Fire UID؟ / How does Free Fire UID checker work?',
      answer:
        'يتيح فاحص حسابات Free Fire عرض الإحصائيات والبيانات العامة الفورية للاعب (المستوى، اللايكات، الرتب، الكلان، وحالة الحظر) مجاناً (0 نقاط) باستخدام معرّف اللاعب (UID من 6 إلى 12 رقماً)، دون طلب كلمة مرور أو OTP نهائياً.',
      category: 'checker',
      keywords: ['فاحص', 'فحص', 'فري فاير', 'uid', 'free fire', 'checker', 'account'],
      source: 'system',
      active: true,
    },
    {
      id: 'kb-checker-pubg',
      question: 'كيف أفحص حساب PUBG Mobile؟ / How does PUBG account checker work?',
      answer:
        'انتقل إلى قسم PUBG Mobile المستقل (/pubg)، أدخل Player ID الخاص باللاعب واختر السيرفر لعرض الاسم والمستوى والرتبة ونقاط التصنيف والكلان وإحصائيات القتال الحقيقية مباشرة من المزود المفعّل.',
      category: 'pubg',
      keywords: ['ببجي', 'pubg', 'فحص ببجي', 'player id', 'clan', 'kd'],
      source: 'system',
      active: true,
    },
    {
      id: 'kb-dna-cards',
      question: 'ما هي بطاقة KRYPTON DNA وكيف أنشئها؟ / What is a KRYPTON DNA Card?',
      answer:
        'بطاقة KRYPTON DNA هي بطاقة هوية رقمية عالية الدقة (PNG) يتم توليدها مجاناً بالكامل بعد فحص أي حساب حقيقي في Free Fire أو PUBG، بدون أي نقاط أو رسوم.',
      category: 'dna',
      keywords: ['dna', 'بطاقة', 'بطاقة هوية', 'صورة', 'توليد', 'كارد', 'مجانية', 'card'],
      source: 'system',
      active: true,
    },
    {
      id: 'kb-music-settings',
      question: 'أين أجد التحكم في موسيقى الخلفية؟ / Where are background music controls?',
      answer:
        'توجد إعدادات موسيقى الخلفية (تشغيل/إيقاف، مستوى الصوت، واختيار المقطع) حصرياً داخل صفحة إعدادات الحساب، ولا تظهر أبداً على بطاقات DNA.',
      category: 'platform',
      keywords: ['موسيقى', 'صوت', 'اغنية', 'اعدادات', 'music', 'audio', 'settings'],
      source: 'system',
      active: true,
    },
    {
      id: 'kb-complaints',
      question: 'كيف أرسل وأتابع شكواي؟ / How to submit and track complaints?',
      answer:
        'يمكن للمستخدمين المسجلين إرسال الشكاوى في قسم الدعم والشكاوى واستلام رمز CMP-XXXXXX للمتابعة مع إشعار فوري عند رد الإدارة.',
      category: 'support',
      keywords: ['شكوى', 'شكاوي', 'تتبع', 'cmp', 'complaints', 'support'],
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
  // PUBG Mobile
  {
    id: 'pubg_helmet',
    name: 'PUBG Level 3 Helmet',
    category: 'pubg',
    badge: 'PUBG Mobile',
    url: '/assets/aistudio/6226f295-a2d7-4c88-8900-aaa2e7f466c5_64910f75.jpeg',
    active: true,
  },
  {
    id: 'pubg_lion_hero',
    name: 'PUBG Mobile Lion Hero',
    category: 'pubg',
    badge: 'PUBG Mobile',
    url: '/assets/aistudio/8c4de604-fef3-46a8-8a20-c4d8edd2075b_c7c26f3b.jpeg',
    active: true,
  },
  {
    id: 'pubg_shinobi_collab',
    name: 'PUBG Mobile x Shinobi',
    category: 'pubg',
    badge: 'PUBG Mobile',
    url: '/assets/aistudio/a44dc621-22ef-45a5-85c1-97ea35424b4f_658b4056.jpeg',
    active: true,
  },
  // Anime
  {
    id: 'anime_itachi',
    name: 'Itachi Uchiha',
    category: 'anime',
    badge: 'Anime',
    url: '/assets/aistudio/Itachi_bb1e8553.jpeg',
    active: true,
  },
  {
    id: 'anime_gojo',
    name: 'Satoru Gojo',
    category: 'anime',
    badge: 'Anime',
    url: '/assets/aistudio/Satoru_Gojo_a52b09f9.jpeg',
    active: true,
  },
  {
    id: 'anime_minato',
    name: 'Minato Namikaze',
    category: 'anime',
    badge: 'Anime',
    url: '/assets/aistudio/Minato_105ca85e.jpeg',
    active: true,
  },
  // KRYPTON AI & Regional
  {
    id: 'krypton_ai_bot',
    name: 'KRYPTON Red Bot',
    category: 'gaming',
    badge: 'KRYPTON AI',
    url: '/assets/aistudio/Game_Streamer_9920a294.jpeg',
    active: true,
  },
  {
    id: 'region_brazil',
    name: 'Brazil Server (BR)',
    category: 'gaming',
    badge: 'BR Region',
    url: '/assets/aistudio/Brazil_7485a678.jpeg',
    active: true,
  },
];

export const DEFAULT_BANNER_PRESETS: BannerPresetItem[] = [
  {
    id: 'krypton-banner-ember-grid',
    name: 'KRYPTON Ember Grid',
    category: 'krypton',
    badge: 'KRYPTON FF',
    url: '/assets/banners/krypton_ember_grid.jpg',
    active: true,
  },
  {
    id: 'krypton-banner-cyber-phoenix',
    name: 'KRYPTON Cyber Phoenix',
    category: 'krypton',
    badge: 'KRYPTON FF',
    url: '/assets/banners/krypton_cyber_phoenix.jpg',
    active: true,
  },
  {
    id: 'krypton-banner-tactical-core',
    name: 'KRYPTON Tactical Core',
    category: 'krypton',
    badge: 'KRYPTON FF',
    url: '/assets/banners/krypton_tactical_core.jpg',
    active: true,
  },
  {
    id: 'krypton-banner-inferno-wave',
    name: 'KRYPTON Inferno Wave',
    category: 'krypton',
    badge: 'KRYPTON FF',
    url: '/assets/banners/krypton_inferno_wave.jpg',
    active: true,
  },
  {
    id: 'ff-banner-hero',
    name: 'Free Fire Arena',
    category: 'freefire',
    badge: 'Free Fire',
    url: '/assets/freefire/ff_hero_bg.jpg',
    active: true,
  },
  {
    id: 'ff-banner-esports',
    name: 'FF Esports Stage',
    category: 'freefire',
    badge: 'Free Fire',
    url: '/assets/freefire/ff_esports_bg.jpg',
    active: true,
  },
  {
    id: 'ff-banner-event-1',
    name: 'World Series Drop',
    category: 'freefire',
    badge: 'Free Fire',
    url: '/assets/freefire/ff_event_1.jpg',
    active: true,
  },
  {
    id: 'ff-banner-event-3',
    name: 'Booyah Day',
    category: 'freefire',
    badge: 'Free Fire',
    url: '/assets/freefire/ff_event_3.jpg',
    active: true,
  },
  {
    id: 'ff-banner-event-4',
    name: 'Squad Tactical Assault',
    category: 'freefire',
    badge: 'Free Fire',
    url: '/assets/freefire/ff_event_4.jpg',
    active: true,
  },
  {
    id: 'ff-banner-promo',
    name: 'Free Fire Reloaded',
    category: 'freefire',
    badge: 'Free Fire',
    url: '/assets/freefire/ff_promo_2025.jpg',
    active: true,
  },
  {
    id: 'pubg-banner-1',
    name: 'Erangel Frontline',
    category: 'pubg',
    badge: 'PUBG Mobile',
    url: '/assets/pubg/pubg_official_1.jpg',
    active: true,
  },
  {
    id: 'pubg-banner-2',
    name: 'PUBG Squad Drop',
    category: 'pubg',
    badge: 'PUBG Mobile',
    url: '/assets/pubg/pubg_official_2.jpg',
    active: true,
  },
  {
    id: 'pubg-banner-keyart',
    name: 'PUBG Battlegrounds Key Art',
    category: 'pubg',
    badge: 'PUBG Mobile',
    url: '/assets/pubg/pubg_official_keyart.jpg',
    active: true,
  },
];

export const DEFAULT_PROFILE_SETTINGS: ProfileSystemSettings = {
  defaultBio: '',
  defaultTheme: 'cyber_cyan',
  defaultBackground: 'obsidian_grid',
  defaultAvatarUrl: '/assets/aistudio/Game_Streamer_9920a294.jpeg',
  defaultBannerUrl: '/assets/banners/krypton_ember_grid.jpg',
  allowCustomAvatarUpload: true,
  allowCustomBannerUpload: true,
  allowUsernameChange: true,
  maxAvatarSizeMb: 3,
  maxBannerSizeMb: 4,
};

export const DEFAULT_FAQS: CmsFaqItem[] = [
  {
    id: 'faq-password',
    active: true,
    q: {
      en: 'Do I ever need to enter my Free Fire or PUBG Mobile password?',
      ar: 'هل أحتاج لإدخال كلمة مرور حساب Free Fire أو PUBG Mobile؟',
      fr: 'Dois-je saisir mon mot de passe Free Fire ou PUBG Mobile ?',
    },
    a: {
      en: 'No. KRYPTON FF never asks for your game password, Facebook/Google login, or OTP. Only your public Player UID is required.',
      ar: 'لا أبداً. منصة KRYPTON FF لا تطلب كلمة مرور اللعبة أو تسجيل الدخول الاجتماعي أو رمز OTP. يكفي فقط معرف اللاعب العام (UID).',
      fr: 'Non. KRYPTON FF ne demande jamais votre mot de passe ni votre code OTP. Seul votre UID public est requis.',
    },
  },
  {
    id: 'faq-dual-games',
    active: true,
    q: {
      en: 'How are Free Fire, PUBG Mobile (/pubg), Likes, and KRYPTON DNA connected?',
      ar: 'كيف يعمل فحص Free Fire وPUBG Mobile وزيادة الإعجابات وبطاقات KRYPTON DNA؟',
      fr: 'Comment fonctionnent les vérificateurs Free Fire, PUBG (/pubg), les Likes et KRYPTON DNA ?',
    },
    a: {
      en: 'Each game has its own dedicated checker and API provider. After checking a Free Fire UID or PUBG Player ID, you can generate a KRYPTON DNA Card for free or send Free Fire Likes (25 / 50 / 100) right inside the checker.',
      ar: 'لكل لعبة نظام فحص ومزوّد API مستقل تماماً. وبعد فحص حساب Free Fire أو PUBG يمكنك إنشاء بطاقة KRYPTON DNA مجاناً بالكامل أو استخدام زر زيادة الإعجابات (25 / 50 / 100) مباشرة داخل صفحة فحص Free Fire.',
      fr: 'Chaque jeu possède son propre vérificateur et fournisseur API. Après vérification, vous pouvez générer gratuitement une carte KRYPTON DNA ou envoyer des Likes Free Fire (25 / 50 / 100).',
    },
  },
  {
    id: 'faq-dna-free',
    active: true,
    q: {
      en: 'Is KRYPTON DNA Card generation completely free?',
      ar: 'هل إنشاء بطاقة KRYPTON DNA مجاني بالكامل؟',
      fr: 'La création de la carte KRYPTON DNA est-elle gratuite ?',
    },
    a: {
      en: 'Yes. KRYPTON DNA Cards are 100% free with no points or referrals required—just look up any player profile and generate or export your high-resolution PNG card.',
      ar: 'نعم، إنشاء بطاقات KRYPTON DNA مجاني 100% ولا يتطلب أي نقاط أو إحالات. افحص أي حساب وأنشئ بطاقتك عالية الدقة وحمّلها بصيغة PNG مباشرة.',
      fr: 'Oui. Les cartes KRYPTON DNA sont 100 % gratuites sans points ni parrainage : vérifiez un profil et exportez votre carte en PNG haute résolution.',
    },
  },
  {
    id: 'faq-complaints',
    active: true,
    q: {
      en: 'How can I contact support if an account lookup or likes order fails?',
      ar: 'كيف أتواصل مع الدعم الفني عند وجود مشكلة في الفحص أو طلب الإعجابات؟',
      fr: 'Comment contacter le support en cas de problème ?',
    },
    a: {
      en: 'Signed-in players can submit a support ticket from the Complaints section with a CMP-XXXXXX tracking code and receive live notifications when an Admin replies.',
      ar: 'يمكنك إرسال تذكرة من قسم الشكاوى والدعم برقم متابعة CMP-XXXXXX وسيصلك إشعار مباشر فور رد فريق الإدارة.',
      fr: 'Les joueurs connectés peuvent ouvrir un ticket avec code CMP-XXXXXX et recevoir une notification dès la réponse de l’admin.',
    },
  },
];

export const DEFAULT_WEBSITE_CONTENT: WebsiteContentConfig = {
  heroEyebrow: 'KRYPTON FF · فحص حسابات الألعاب والهوية الرقمية',
  heroTitlePrefix: 'اكتشف هوية حسابك في',
  heroTitleHighlight: 'Free Fire & PUBG Mobile',
  heroSubtitle:
    'منصة KRYPTON FF المتخصصة في فحص حسابات Free Fire وPUBG Mobile عبر معرّف اللاعب (UID)، إنشاء بطاقات KRYPTON DNA الاحترافية، وزيادة إعجابات Free Fire (25 / 50 / 100) بأمان كامل بدون كلمة مرور.',
  announcementBanner: '',
  announcementEnabled: false,
  supportEmail: 'support@krypton-ff.dz',
};

export const DEFAULT_VERIFICATION_SETTINGS: HumanVerificationSettings = {
  enabled: true,
  requireOnLogin: true,
  requireOnRegister: true,
  requireOnUidCheck: false,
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
  requireVerifiedEmailForActions: false,
  sessionDefaultHours: 24,
  rememberMeDays: 30,
  blockedIps: [],
};

export const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  maintenanceMode: false,
  maintenanceMessage:
    'المنصة في وضع الصيانة المجدولة حالياً. سنعود خلال دقائق.',
  registrationEnabled: true,
  freeFireEnabled: true,
  pubgEnabled: true,
  checkerEnabled: true,
  dnaEnabled: true,
  aiEnabled: true,
  complaintsEnabled: true,
  musicEnabled: false,
  defaultMusicTrack: 'cyber_pulse',
  defaultMusicVolume: 0.25,
  siteName: 'KRYPTON FF',
  siteTagline: 'Free Fire & PUBG Account Intelligence',
  defaultLanguage: 'ar',
  defaultTheme: 'dark',
  freeFireTimeoutMs: 8000,
  freeFireCacheTtlSeconds: 300,
  freeFireRateLimitPerMin: 30,
  pubgTimeoutMs: 8000,
  pubgCacheTtlSeconds: 300,
  pubgRateLimitPerMin: 30,
  globalApiTimeoutMs: 12000,
  providerFailoverEnabled: true,
  providerCircuitThreshold: 3,
  maxConcurrentChecks: 5,
  cacheEnabled: true,
  lazyLoadAdminPanels: true,
  reducedMotionDefault: false,
  aiMaxTokens: 1024,
  aiTimeoutMs: 15000,
};

export const DEFAULT_ALERT_TITLE = 'غير متوفر حالياً';
export const DEFAULT_ALERT_MESSAGE = 'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.';

export const DEFAULT_FEATURE_FLAGS: FeatureFlagsMap = {
  freefire_ui: {
    id: 'freefire_ui',
    label: 'واجهة Free Fire',
    description: 'تتحكم في إتاحة قسم وواجهة Free Fire الكاملة للمستخدمين.',
    category: 'interface',
    status: 'active',
    enabled: true,
    alertTitle: DEFAULT_ALERT_TITLE,
    alertMessage: DEFAULT_ALERT_MESSAGE,
    updatedAt: new Date(0).toISOString(),
  },
  pubg_ui: {
    id: 'pubg_ui',
    label: 'واجهة PUBG',
    description: 'تتحكم في إتاحة صفحة وواجهة PUBG Mobile الكاملة (/pubg).',
    category: 'interface',
    status: 'active',
    enabled: true,
    alertTitle: DEFAULT_ALERT_TITLE,
    alertMessage: DEFAULT_ALERT_MESSAGE,
    updatedAt: new Date(0).toISOString(),
  },
  freefire_checker: {
    id: 'freefire_checker',
    label: 'فحص حسابات Free Fire',
    description: 'فحص معلومات حسابات Free Fire الحقيقية عبر معرّف اللاعب UID.',
    category: 'checker',
    status: 'active',
    enabled: true,
    alertTitle: DEFAULT_ALERT_TITLE,
    alertMessage: DEFAULT_ALERT_MESSAGE,
    updatedAt: new Date(0).toISOString(),
  },
  pubg_checker: {
    id: 'pubg_checker',
    label: 'فحص حسابات PUBG',
    description: 'فحص معلومات حسابات PUBG Mobile عبر Player ID.',
    category: 'checker',
    status: 'active',
    enabled: true,
    alertTitle: DEFAULT_ALERT_TITLE,
    alertMessage: DEFAULT_ALERT_MESSAGE,
    updatedAt: new Date(0).toISOString(),
  },
  freefire_likes: {
    id: 'freefire_likes',
    label: 'خدمة زيادة الإعجابات',
    description: 'إرسال إعجابات Free Fire الحقيقية للحسابات عبر الخادم.',
    category: 'service',
    status: 'active',
    enabled: true,
    alertTitle: DEFAULT_ALERT_TITLE,
    alertMessage: DEFAULT_ALERT_MESSAGE,
    updatedAt: new Date(0).toISOString(),
  },
  dna_card: {
    id: 'dna_card',
    label: 'بطاقة DNA',
    description: 'إنشاء ومشاركة بطاقات الهوية الاحترافية KRYPTON DNA للاعبين.',
    category: 'service',
    status: 'active',
    enabled: true,
    alertTitle: DEFAULT_ALERT_TITLE,
    alertMessage: DEFAULT_ALERT_MESSAGE,
    updatedAt: new Date(0).toISOString(),
  },
  gallery: {
    id: 'gallery',
    label: 'مكتبة الصور والخلفيات',
    description: 'عرض مكتبة الصور والأعمال الفنية والخلفيات في الموقع.',
    category: 'community',
    status: 'active',
    enabled: true,
    alertTitle: DEFAULT_ALERT_TITLE,
    alertMessage: DEFAULT_ALERT_MESSAGE,
    updatedAt: new Date(0).toISOString(),
  },
  ai_assistant: {
    id: 'ai_assistant',
    label: 'مساعد KRYPTON AI',
    description: 'المساعد الذكي للمنصة وتشخيص الأخطاء والإجابة عن الاستفسارات.',
    category: 'service',
    status: 'active',
    enabled: true,
    alertTitle: DEFAULT_ALERT_TITLE,
    alertMessage: DEFAULT_ALERT_MESSAGE,
    updatedAt: new Date(0).toISOString(),
  },
  complaints: {
    id: 'complaints',
    label: 'قسم الشكاوى والدعم',
    description: 'تقديم التذاكر والشكاوى ومتابعة ردود الإدارة.',
    category: 'community',
    status: 'active',
    enabled: true,
    alertTitle: DEFAULT_ALERT_TITLE,
    alertMessage: DEFAULT_ALERT_MESSAGE,
    updatedAt: new Date(0).toISOString(),
  },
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
  if (host === 'mobileverso.com.br' || host.endsWith('.mobileverso.com.br')) {
    return {
      providerType: 'mobileverso',
      endpoint: cleanEp ? (cleanEp.startsWith('/') ? cleanEp : `/${cleanEp}`) : '/en/freefire/player/{uid}',
    };
  }
  if (host === 'nexff.vercel.app' || host.endsWith('.nexff.vercel.app')) {
    return {
      providerType: 'supplementary',
      endpoint: cleanEp ? (cleanEp.startsWith('/') ? cleanEp : `/${cleanEp}`) : '/api/freefire/get',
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
    isDefault: false,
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
    retryCount: 1,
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
    matchedCount: 0,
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
  const isDefaultNftoken = safeId === NFTOKEN_PROVIDER_ID || safeId === 'nftoken-native';
  const isInfoFfUnconfigured =
    safeId === INFOFF_PROVIDER_ID &&
    !(typeof raw?.baseUrl === 'string' && raw.baseUrl.trim());
  const rawBaseInput = isInfoFfUnconfigured
    ? ''
    : typeof raw?.baseUrl === 'string' && raw.baseUrl.trim()
    ? raw.baseUrl.trim().replace(/\/+$/, '')
    : envDefault.baseUrl;
  const isLegacyNftokenDomain = /https?:\/\/api\.nftoken\.com\.br/i.test(rawBaseInput);
  const rawBaseUrl = isLegacyNftokenDomain ? NFTOKEN_BASE_URL : rawBaseInput;
  const rawEndpointInput =
    typeof raw?.endpoint === 'string' && raw.endpoint.trim()
      ? raw.endpoint.trim()
      : envDefault.endpoint || NFTOKEN_ENDPOINT;
  const normalizedEndpoint =
    isLegacyNftokenDomain || rawEndpointInput === '/freefire/player/{uid}'
      ? NFTOKEN_ENDPOINT
      : rawEndpointInput.startsWith('/')
      ? rawEndpointInput
      : `/${rawEndpointInput}`;

  const inferred = inferProviderTypeAndEndpoint(rawBaseUrl, normalizedEndpoint);
  const providerType: FreeFireProviderType =
    raw?.providerType === 'nftoken' && rawBaseUrl === NFTOKEN_BASE_URL
      ? 'nftoken'
      : raw?.providerType === 'mobileverso'
      ? 'mobileverso'
      : raw?.providerType === 'supplementary'
      ? 'supplementary'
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
      ...(typeof reqParamsRaw.requestBody === 'string' && reqParamsRaw.requestBody.trim()
        ? { requestBody: reqParamsRaw.requestBody.trim().slice(0, 4000) }
        : {}),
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
    apiKeyEnvVar:
      typeof raw?.apiKeyEnvVar === 'string' && /^[A-Z][A-Z0-9_]{1,63}$/.test(raw.apiKeyEnvVar.trim())
        ? raw.apiKeyEnvVar.trim()
        : null,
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
        ? Math.min(8000, Math.max(1500, Math.round(raw.timeoutMs)))
        : 8000,
    retryCount:
      typeof raw?.retryCount === 'number' && Number.isFinite(raw.retryCount)
        ? Math.min(3, Math.max(0, Math.round(raw.retryCount)))
        : 1,
    cacheTtlSeconds:
      typeof raw?.cacheTtlSeconds === 'number' && Number.isFinite(raw.cacheTtlSeconds)
        ? Math.min(3600, Math.max(0, Math.round(raw.cacheTtlSeconds)))
        : 300,
    rateLimitPerMinute:
      typeof raw?.rateLimitPerMinute === 'number' && Number.isFinite(raw.rateLimitPerMinute)
        ? Math.min(300, Math.max(1, Math.round(raw.rateLimitPerMinute)))
        : 30,
    priority:
      typeof raw?.priority === 'number' && Number.isFinite(raw.priority)
        ? Math.min(999, Math.max(0, Math.round(raw.priority)))
        : undefined,
    lastStatus:
      raw?.lastStatus === 'ok' ||
      raw?.lastStatus === 'degraded' ||
      raw?.lastStatus === 'error'
        ? raw.lastStatus
        : 'untested',
    healthStatus: (() => {
      const validHealth = new Set<ProviderHealthStatus>([
        'connected',
        'healthy',
        'slow',
        'auth_failed',
        'invalid_response',
        'timeout',
        'server_error',
        'disabled',
        'untested',
      ]);
      if (raw?.healthStatus && validHealth.has(raw.healthStatus)) {
        return raw.healthStatus;
      }
      if (raw?.status === 'disabled' || raw?.enabled === false) return 'disabled';
      if (raw?.lastStatus === 'ok') return 'healthy';
      if (raw?.lastStatus === 'error') return 'server_error';
      return 'untested';
    })(),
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
    matchedCount: Number(raw?.matchedCount ?? 0) || 0,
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
  const auraffxProv = normalizeStoredProviderConfig(getAuraFfProviderPreset());
  const nftokenProv = normalizeStoredProviderConfig(
    seedProvider ? { ...seedProvider, id: NFTOKEN_PROVIDER_ID, isDefault: false } : undefined,
    getEnvProviderConfig()
  );
  const mobileversoProv = normalizeStoredProviderConfig(getMobileVersoProviderPreset());
  const supplementaryProv = normalizeStoredProviderConfig(getSupplementaryProviderPreset());
  const profileApiProv = normalizeStoredProviderConfig(getFreeFireProfileApiPreset());
  const infoFfProv = normalizeStoredProviderConfig(getInfoFfProviderPreset());
  return {
    activeProviderId: AURAFFX_FF_PROVIDER_ID,
    fallbackProviderId: NFTOKEN_PROVIDER_ID,
    providers: [
      { ...auraffxProv, priority: 1 },
      { ...nftokenProv, priority: 2 },
      { ...mobileversoProv, priority: 3 },
      { ...supplementaryProv, priority: 4 },
      { ...profileApiProv, priority: 5 },
      { ...infoFfProv, priority: 6 },
    ],
    supplementaryMobileVerso: getDefaultMobileVersoConfig(),
    supplementaryNexff: getDefaultNexffConfig(),
    changeLogs: [],
    failureLogs: [],
    monitoring: {
      enabled: false,
      intervalMinutes: 15,
      testUid: '1633864660',
      lastRunAt: null,
      nextRunAt: null,
    },
    alerts: [],
    registryInitialized: true,
    profileApiSeeded: true,
  };
}

export function normalizeStoredProvidersRegistry(
  raw: Partial<StoredApiProvidersRegistry> | null | undefined,
  legacySingleProvider?: Partial<StoredApiProviderConfig>
): StoredApiProvidersRegistry {
  const rawList = Array.isArray(raw?.providers) ? raw.providers : [];
  const providers: StoredApiProviderConfig[] = [];
  const seenIds = new Set<string>();

  // Strictly purge removed legacy providers (gameskinbo, ansh, jinix6, freefire-community, etc.)
  // while retaining the 4 approved providers and any valid custom providers.
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const rawId = String(item.id || '').trim();
    if (!rawId) continue;
    const rawType = String((item as { providerType?: string }).providerType || '').trim();
    const rawBase = String((item as { baseUrl?: string }).baseUrl || '').toLowerCase();
    const isRemovedLegacy =
      REMOVED_LEGACY_FF_PROVIDER_IDS.has(rawId) ||
      rawType === 'gameskinbo' ||
      rawBase.includes('gameskinbo.com') ||
      rawBase.includes('ansh-ff-api.vercel.app') ||
      rawBase.includes('free-ff-api-src-5plp.onrender.com');
    if (isRemovedLegacy) {
      continue;
    }
    const norm = normalizeStoredProviderConfig(item);
    if (!seenIds.has(norm.id)) {
      seenIds.add(norm.id);
      providers.push(norm);
    }
  }

  const isInitialized = Boolean(raw?.registryInitialized);

  // Only seed missing default providers on uninitialized registries (or when registry is completely empty)
  if (!isInitialized || providers.length === 0) {
    const auraPreset = normalizeStoredProviderConfig(getAuraFfProviderPreset());
    const nftokenPreset = normalizeStoredProviderConfig(
      legacySingleProvider && ALLOWED_FF_PROVIDER_IDS.has(legacySingleProvider.id || '')
        ? legacySingleProvider
        : getNftokenProviderPreset()
    );
    const mvPreset = normalizeStoredProviderConfig(getMobileVersoProviderPreset());
    const suppPreset = normalizeStoredProviderConfig(getSupplementaryProviderPreset());
    const profileApiPreset = normalizeStoredProviderConfig(getFreeFireProfileApiPreset());

    if (!seenIds.has(AURAFFX_FF_PROVIDER_ID)) {
      providers.push({ ...auraPreset, priority: 1 });
      seenIds.add(AURAFFX_FF_PROVIDER_ID);
    }
    if (!seenIds.has(NFTOKEN_PROVIDER_ID) && !seenIds.has('nftoken-default')) {
      providers.push({ ...nftokenPreset, priority: 2 });
      seenIds.add(NFTOKEN_PROVIDER_ID);
    }
    if (!seenIds.has(MOBILEVERSO_FF_PROVIDER_ID) && !seenIds.has('mobileverso-supplementary')) {
      providers.push({ ...mvPreset, priority: 3 });
      seenIds.add(MOBILEVERSO_FF_PROVIDER_ID);
    }
    if (
      !seenIds.has(SUPPLEMENTARY_FF_PROVIDER_ID) &&
      !seenIds.has('nexff-supplementary') &&
      !seenIds.has('nexff-default')
    ) {
      providers.push({ ...suppPreset, priority: 4 });
      seenIds.add(SUPPLEMENTARY_FF_PROVIDER_ID);
    }
    if (!seenIds.has(FREEFIRE_PROFILE_API_PROVIDER_ID)) {
      providers.push({ ...profileApiPreset, priority: 5 });
      seenIds.add(FREEFIRE_PROFILE_API_PROVIDER_ID);
    }
  } else if (!raw?.profileApiSeeded && !seenIds.has(FREEFIRE_PROFILE_API_PROVIDER_ID)) {
    const profileApiPreset = normalizeStoredProviderConfig(getFreeFireProfileApiPreset());
    providers.push({ ...profileApiPreset, priority: providers.length + 1 });
    seenIds.add(FREEFIRE_PROFILE_API_PROVIDER_ID);
  }

  const rawActive = typeof raw?.activeProviderId === 'string' ? raw.activeProviderId : '';
  const activeProviderId =
    rawActive && seenIds.has(rawActive)
      ? rawActive
      : seenIds.has(AURAFFX_FF_PROVIDER_ID)
      ? AURAFFX_FF_PROVIDER_ID
      : seenIds.has(NFTOKEN_PROVIDER_ID)
      ? NFTOKEN_PROVIDER_ID
      : providers[0].id;

  const hasExplicitFallback =
    raw !== null &&
    raw !== undefined &&
    Object.prototype.hasOwnProperty.call(raw, 'fallbackProviderId');
  const rawFallback =
    typeof raw?.fallbackProviderId === 'string' ? raw.fallbackProviderId : '';
  const fallbackProviderId =
    rawFallback && rawFallback !== activeProviderId && seenIds.has(rawFallback)
      ? rawFallback
      : isInitialized && hasExplicitFallback && raw?.fallbackProviderId === null
      ? null
      : providers.find((p) => p.id !== activeProviderId)?.id ?? null;

  const changeLogs = Array.isArray(raw?.changeLogs)
    ? raw.changeLogs.slice(0, 200)
    : [];
  const failureLogs = Array.isArray(raw?.failureLogs)
    ? raw.failureLogs.slice(0, 250)
    : [];

  // Ensure every provider has a deterministic priority number
  const normalizedProviders = providers.map((prov, index) => ({
    ...prov,
    priority:
      typeof prov.priority === 'number' && Number.isFinite(prov.priority)
        ? prov.priority
        : index + 1,
  }));

  const supplementaryMobileVerso = getDefaultMobileVersoConfig(
    raw?.supplementaryMobileVerso
  );
  const supplementaryNexff = getDefaultNexffConfig(raw?.supplementaryNexff);

  const rawMon = (raw as Partial<StoredApiProvidersRegistry> | undefined)?.monitoring;
  const monitoring: ProviderMonitoringConfig = {
    enabled: Boolean(rawMon?.enabled),
    intervalMinutes: Math.min(
      180,
      Math.max(5, Math.round(Number(rawMon?.intervalMinutes) || 15))
    ),
    testUid:
      typeof rawMon?.testUid === 'string' && /^\d{6,15}$/.test(rawMon.testUid.trim())
        ? rawMon.testUid.trim()
        : '1633864660',
    lastRunAt: typeof rawMon?.lastRunAt === 'string' ? rawMon.lastRunAt : null,
    nextRunAt: typeof rawMon?.nextRunAt === 'string' ? rawMon.nextRunAt : null,
  };
  const rawAlerts = (raw as Partial<StoredApiProvidersRegistry> | undefined)?.alerts;
  const alerts: ProviderAlertEntry[] = Array.isArray(rawAlerts)
    ? rawAlerts.slice(0, 50)
    : [];

  return {
    activeProviderId,
    fallbackProviderId,
    providers: normalizedProviders,
    supplementaryMobileVerso,
    supplementaryNexff,
    changeLogs,
    failureLogs,
    monitoring,
    alerts,
    registryInitialized: true,
    profileApiSeeded: true,
    aggregationMode: 'parallel_aggregate',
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

  const envVarName =
    typeof rest.apiKeyEnvVar === 'string' && /^[A-Z][A-Z0-9_]{1,63}$/.test(rest.apiKeyEnvVar)
      ? rest.apiKeyEnvVar
      : null;
  const rawEnvVarInvalid =
    typeof cfg.apiKeyEnvVar === 'string' &&
    cfg.apiKeyEnvVar.trim().length > 0 &&
    !/^[A-Z][A-Z0-9_]{1,63}$/.test(cfg.apiKeyEnvVar.trim());
  const envKeyConfigured = Boolean(envVarName && process.env[envVarName]?.trim());
  const hasEncryptedKey = Boolean(encryptedApiKey);
  const hasApiKey = hasEncryptedKey || envKeyConfigured || Boolean(rest.hasApiKey);
  const envKeyStatus: 'configured' | 'missing' | 'invalid' | undefined = rawEnvVarInvalid
    ? 'invalid'
    : envVarName
    ? envKeyConfigured
      ? 'configured'
      : 'missing'
    : hasEncryptedKey
    ? 'configured'
    : rest.authType !== 'none'
    ? 'missing'
    : undefined;
  const successCount = Number(rest.successCount ?? 0);
  const failedCount = Number(rest.failedCount ?? 0);
  const totalAttempts = successCount + failedCount;
  const successRate =
    totalAttempts > 0 ? Math.round((successCount / totalAttempts) * 100) : 0;

  return {
    ...rest,
    apiKeyEnvVar: envVarName,
    envKeyConfigured,
    envKeyStatus,
    hasApiKey,
    apiKeyDisabled: rest.authType === 'none' && !hasApiKey,
    apiKeySource: hasEncryptedKey ? 'encrypted_db' : envKeyConfigured ? 'env' : 'none',
    apiKeyLast4: hasEncryptedKey ? rest.apiKeyLast4 ?? '••••' : null,
    apiKeyUpdatedAt: hasApiKey ? rest.apiKeyUpdatedAt ?? null : null,
    lastSuccessAt: rest.lastSuccessAt ?? null,
    successCount,
    failedCount,
    matchedCount: Number(rest.matchedCount ?? 0) || 0,
    successRate,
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
    matchedCount: Number(raw?.matchedCount ?? 0) || 0,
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
    aggregationMode: 'parallel_aggregate',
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
    aggregationMode: 'parallel_aggregate',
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
    matchedCount: Number(rest.matchedCount ?? 0) || 0,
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
    users: [],
    adminAllowlist: createSeedAllowlistFromEnv(),
    adminAuditLogs: [],
    checkLogs: [],
    pubgCheckLogs: [],
    dnaCards: [],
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
    featureFlags: DEFAULT_FEATURE_FLAGS,
    securityEvents: [],
    loginAttempts: [],
    securityAlerts: [],
    lastSecurityScan: null,
    pushSubscriptions: [],
    pushNotificationCampaigns: [],
  };
}

let dbCache: KryptonDatabase | null = null;

export function isWritableLocalFs(): boolean {
  return !process.env.VERCEL && !process.env.NETLIFY && !process.env.AWS_LAMBDA_FUNCTION_NAME;
}

export function ensureDataDirs(): void {
  if (!isWritableLocalFs()) return;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(AVATARS_DIR)) {
      fs.mkdirSync(AVATARS_DIR, { recursive: true });
    }
  } catch {
    // Read-only filesystem fallback: callers fall back to cloud storage
  }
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
      const parsed = JSON.parse(raw) as Partial<KryptonDatabase> & {
        systemSettings?: Partial<SystemSettings>;
        securitySettings?: Partial<SecuritySettings> & { requireVerifiedEmailForOrders?: boolean };
      };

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
        ? parsed.adminAllowlist.map((entry) => ({
            ...entry,
            permissions: normalizeAdminPermissions(entry.permissions),
          }))
        : [];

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

      const rawSys = (parsed.systemSettings || {}) as Record<string, unknown>;
      const mergedSystemSettings: SystemSettings = {
        ...DEFAULT_SYSTEM_SETTINGS,
        ...(rawSys as Partial<SystemSettings>),
        maintenanceMode:
          typeof rawSys.maintenanceMode === 'boolean'
            ? rawSys.maintenanceMode
            : String(rawSys.maintenanceMode).trim().toLowerCase() === 'true',
        freeFireEnabled:
          typeof rawSys.freeFireEnabled === 'boolean'
            ? rawSys.freeFireEnabled
            : typeof rawSys.checkerEnabled === 'boolean'
            ? rawSys.checkerEnabled
            : DEFAULT_SYSTEM_SETTINGS.freeFireEnabled,
        checkerEnabled:
          typeof rawSys.freeFireEnabled === 'boolean'
            ? rawSys.freeFireEnabled
            : typeof rawSys.checkerEnabled === 'boolean'
            ? rawSys.checkerEnabled
            : DEFAULT_SYSTEM_SETTINGS.checkerEnabled,
      };

      const rawSec = (parsed.securitySettings || {}) as Record<string, unknown>;
      const mergedSecuritySettings: SecuritySettings = {
        ...DEFAULT_SECURITY_SETTINGS,
        ...(rawSec as Partial<SecuritySettings>),
        requireVerifiedEmailForActions:
          typeof rawSec.requireVerifiedEmailForActions === 'boolean'
            ? rawSec.requireVerifiedEmailForActions
            : Boolean(rawSec.requireVerifiedEmailForOrders),
      };

      const normalizedRegistry = normalizeStoredProvidersRegistry(
        parsed.apiProvidersRegistry as Partial<StoredApiProvidersRegistry> | undefined,
        parsed.apiProvider as Partial<StoredApiProviderConfig> | undefined
      );
      const rawSingle = parsed.apiProvider as Partial<StoredApiProviderConfig> | undefined;
      const isLegacyRemovedSingle = Boolean(
        rawSingle &&
          (REMOVED_LEGACY_FF_PROVIDER_IDS.has(String(rawSingle.id || '')) ||
            String(rawSingle.providerType || '') === 'gameskinbo')
      );
      const safeSingleProvider =
        rawSingle && !isLegacyRemovedSingle
          ? normalizeStoredProviderConfig(rawSingle, getEnvProviderConfig())
          : normalizedRegistry.providers.find(
              (p) => p.id === normalizedRegistry.activeProviderId
            ) || getEnvProviderConfig();

      dbCache = {
        adminPasswordHash: parsed.adminPasswordHash ?? null,
        users: normalizedUsers,
        adminAllowlist: existingAllowlist,
        adminAuditLogs: Array.isArray(parsed.adminAuditLogs)
          ? parsed.adminAuditLogs
          : [],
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
        dnaCards: Array.isArray(parsed.dnaCards) ? parsed.dnaCards : [],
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
        aiIntegrations:
          parsed.aiIntegrations && typeof parsed.aiIntegrations === 'object'
            ? (parsed.aiIntegrations as StoredAiIntegrationsRegistry)
            : undefined,
        apiCredentials: Array.isArray(parsed.apiCredentials)
          ? (parsed.apiCredentials as StoredApiCredentialRecord[])
          : [],
        apiProvider: safeSingleProvider,
        apiProvidersRegistry: normalizedRegistry,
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
        securitySettings: mergedSecuritySettings,
        systemSettings: mergedSystemSettings,
        featureFlags:
          parsed.featureFlags && typeof parsed.featureFlags === 'object'
            ? { ...DEFAULT_FEATURE_FLAGS, ...parsed.featureFlags }
            : { ...DEFAULT_FEATURE_FLAGS },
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
        likesProvider: parsed.likesProvider ?? null,
        likesLogs: Array.isArray(parsed.likesLogs) ? parsed.likesLogs.slice(0, 200) : [],
        pushSubscriptions: Array.isArray(parsed.pushSubscriptions)
          ? parsed.pushSubscriptions
          : [],
        pushNotificationCampaigns: Array.isArray(parsed.pushNotificationCampaigns)
          ? parsed.pushNotificationCampaigns.slice(0, 200)
          : [],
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
    likesProvider: dbCache.likesProvider
      ? { ...dbCache.likesProvider, apiKey: null }
      : null,
    users: dbCache.users,
  };
  fs.writeFileSync(tmpPath, JSON.stringify(persistable, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_FILE);
}

