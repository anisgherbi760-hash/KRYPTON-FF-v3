export type ServerRegion = 'ME' | 'EU' | 'BR' | 'IND' | 'SG' | 'ID' | 'TH';

export type PaymentMethodId = 'flexy_ooredoo';

export type OrderStatus =
  | 'awaiting_verification'
  | 'completed'
  | 'rejected';

export type ComplaintCategory =
  | 'payment_verification'
  | 'diamond_delivery'
  | 'account_checker'
  | 'account_access'
  | 'other';

export type ComplaintStatus = 'new' | 'in_progress' | 'replied' | 'closed';

export type BanCheckStatus = 'Banned' | 'Clean' | 'Unknown';

export interface FreeFireModeStats {
  mode: 'solo' | 'duo' | 'squad';
  matches?: number;
  wins?: number;
  kills?: number;
  top10?: number;
  headshots?: number;
  damage?: number;
  kd?: number;
  winRate?: number;
}

export interface FreeFireEquippedItem {
  id: string;
  category: string;
  imageUrl: string;
}

export interface FreeFireAccountProfile {
  uid: string;
  region: ServerRegion;
  accountRegion?: string;
  seasonId?: number;
  nickname: string;
  level: number;
  exp?: number;
  likes?: number;
  brRank?: string;
  brMaxRank?: string;
  brPoints?: number;
  csRank?: string;
  csMaxRank?: string;
  csStars?: number;
  guildName?: string;
  guildLevel?: number;
  guildMembers?: number;
  guildCapacity?: number;
  booyahPassBadges?: number;
  hasBooyahPass?: boolean;
  creditScore?: number;
  diamondCost?: number;
  accountCreatedAt?: string;
  accountCreatedYear?: number;
  lastLogin?: string;
  signature?: string;
  characterName?: string;
  petName?: string;
  petLevel?: number;
  petExp?: number;
  petId?: string;
  avatarUrl?: string;
  bannerUrl?: string;
  equippedItems?: FreeFireEquippedItem[];
  brStats?: FreeFireModeStats[];
  csStatsSummary?: Record<string, string | number>;
  banStatus: BanCheckStatus;
  banPeriodDays?: number;
  banNote?: string;
  statsNote?: string;
  providerName?: string;
  cached?: boolean;
  dataSource: 'live-api';
  checkedAt: string;
}

export type FreeFireProviderType = 'gex' | 'custom';

export interface ApiProviderPublicConfig {
  providerType: FreeFireProviderType;
  name: string;
  baseUrl: string;
  enabled: boolean;
  hasApiKey: boolean;
  userAgent: string;
  supportedRegions: ServerRegion[];
  timeoutMs: number;
  cacheTtlSeconds: number;
  lastStatus: 'untested' | 'ok' | 'degraded' | 'error';
  lastError: string | null;
  lastTestedAt: string | null;
  capabilities: string[];
}

export interface AccountCheckLog {
  id: string;
  uid: string;
  region: ServerRegion;
  nickname: string;
  level: number;
  checkedAt: string;
}

export interface DiamondPackage {
  id: string;
  name: string;
  category: 'diamonds' | 'membership' | 'pass';
  diamonds: number;
  bonusDiamonds: number;
  priceDzd: number;
  popular?: boolean;
  deliveryEta: string;
  active: boolean;
}

export interface DiamondPackagesResponse {
  packages: DiamondPackage[];
  source: 'supabase' | 'local-store' | 'fallback';
  fallbackUsed: boolean;
  dbError?: string;
}

export interface TopUpOrder {
  id: string;
  orderCode: string;
  userId: string | null;
  playerUid: string;
  playerNickname: string;
  region: ServerRegion;
  packageId: string;
  packageName: string;
  totalDiamonds: number;
  amountDzd: number;
  paymentMethod: PaymentMethodId;
  paymentReference: string;
  proofFileName?: string;
  proofUrl?: string;
  customerPhone: string;
  status: OrderStatus;
  adminNote?: string;
  verifiedByAdminAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ComplaintMessage {
  id: string;
  senderRole: 'user' | 'ai' | 'admin';
  senderName: string;
  body: string;
  createdAt: string;
}

export interface Complaint {
  id: string;
  complaintCode: string;
  userId: string;
  userEmail: string;
  userName: string;
  category: ComplaintCategory;
  title: string;
  details: string;
  orderCode?: string;
  status: ComplaintStatus;
  aiAutoReplied: boolean;
  escalatedToAdmin: boolean;
  unreadByUser: boolean;
  messages: ComplaintMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface UserNotification {
  id: string;
  userId: string;
  type: 'complaint_reply' | 'order_update';
  title: string;
  body: string;
  complaintCode?: string;
  orderCode?: string;
  read: boolean;
  createdAt: string;
}

export interface AiConversationTurn {
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
}

export interface AiConversationRecord {
  id: string;
  sessionId: string;
  userId: string | null;
  userEmail: string | null;
  turns: AiConversationTurn[];
  escalatedToAdmin: boolean;
  updatedAt: string;
}

export interface AiSystemSettings {
  autoReplyEnabled: boolean;
  autoReplyTemplate: string;
}

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  phone: string;
  favoriteUid?: string;
  emailVerified: boolean;
  role: 'user' | 'admin';
  authProvider: 'local' | 'supabase' | 'google' | 'tiktok';
  createdAt: string;
}

export interface PublicAppConfig {
  paymentMethod: 'flexy_ooredoo';
  flexyOoredooNumber: string;
  verificationMode: 'manual';
  turnstileMode: 'cloudflare' | 'server-challenge';
  turnstileSiteKey: string | null;
  supabaseEnabled: boolean;
  freeFireApiConfigured: boolean;
  googleOAuthConfigured: boolean;
  tiktokOAuthConfigured: boolean;
  aiAssistantConfigured: boolean;
}

export type KryptonChallengeType =
  | 'math'
  | 'color_match'
  | 'odd_one_out'
  | 'sequence'
  | 'pattern_match';

export type ChallengeShape = 'circle' | 'square' | 'triangle' | 'diamond' | 'star';
export type ChallengeIcon = 'gem' | 'shield' | 'flame' | 'zap' | 'crosshair' | 'crown';

export interface KryptonChallengeOption {
  id: string;
  label?: string;
  shape?: ChallengeShape;
  color?: string;
  icon?: ChallengeIcon;
}

export interface HumanChallenge {
  challengeId: string;
  prompt: string;
  token: string;
  type: KryptonChallengeType;
  title: string;
  instruction: {
    ar: string;
    en: string;
    fr: string;
  };
  target?: {
    shape?: ChallengeShape;
    color?: string;
    icon?: ChallengeIcon;
    label?: string;
  };
  sequence?: string[];
  options: KryptonChallengeOption[];
}

export interface AdminOverviewData {
  stats: {
    totalOrders: number;
    pendingOrders: number;
    completedOrders: number;
    totalRevenueDzd: number;
    totalAccountChecks: number;
    openComplaints: number;
    verifiedUsers: number;
    aiConversationsCount: number;
  };
  orders: TopUpOrder[];
  packages: DiamondPackage[];
  recentChecks: AccountCheckLog[];
  complaints: Complaint[];
  aiConversations: AiConversationRecord[];
  aiSettings: AiSystemSettings;
  apiProvider?: ApiProviderPublicConfig;
  supabaseConnected: boolean;
}
