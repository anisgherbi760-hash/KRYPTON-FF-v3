import 'dotenv/config';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import {
  ALL_GATEWAY_SCOPES,
  GatewayPersistenceError,
  PRODUCTION_API_BASE_URL,
  USER_MAX_GATEWAY_KEYS,
  USER_MAX_RATE_LIMIT_PER_MIN,
  authenticateGatewayKeyAsync,
  createGatewayKeyAsync,
  createUserGatewayKeyAsync,
  deleteGatewayKeyAsync,
  deleteUserGatewayKeyAsync,
  getDeveloperPortalDataAsync,
  getGatewayAnalyticsAsync,
  getGatewayDocumentation,
  getGatewayOpenApiSpec,
  getGatewayPostmanCollection,
  getGatewayStorageInfo,
  hydrateGatewayStoreFromSupabase,
  listGatewayKeysAsync,
  listGatewayKeysByOwnerAsync,
  recordGatewayRequestAsync,
  regenerateUserGatewayKeyAsync,
  revokeGatewayKeyAsync,
  revokeUserGatewayKeyAsync,
  updateGatewayKeyAsync,
  updateUserGatewayKeyAsync,
  type GatewayScope,
  type GatewayRateLimitWindow,
} from './server/gateway.ts';
import {
  DEV_GATE_COOKIE,
  DeveloperGatePersistenceError,
  checkGlobalPublicApiIpRateLimit,
  generateNewDeveloperGateCode,
  getDeveloperGateAccessDecision,
  getDeveloperGateAdminOverview,
  getDeveloperGatePublicStatus,
  getPublicApiAccessPolicy,
  hydrateDeveloperGateFromSupabase,
  refreshDeveloperGateFromSupabase,
  revealDeveloperGateCode,
  revokeAllDeveloperGateSessions,
  revokeDeveloperGateCode,
  setCustomDeveloperGateCode,
  signDeveloperGateToken,
  updateDeveloperGateSettings,
  verifyDeveloperGateCodeAttempt,
  verifyDeveloperGateToken,
} from './server/developer-gate.ts';
import {
  getVisitorAnalyticsReport,
  recordVisitorHit,
} from './server/visitorAnalytics.ts';
import {
  assignInitialBannerIfMissing,
  buildChartsPayload,
  buildAdminUserSummaries,
  checkFeatureGate,
  clearProfileMetaCache,
  computeOverviewStats,
  getAllUserProfilesMeta,
  getAvatarPresets,
  getAvatarUploadLogs,
  getBannerPresets,
  getCmsFaqs,
  getCmsGallery,
  getFeatureFlags,
  getProfileSettings,
  getSecuritySettings,
  getSystemSettings,
  getUserProfileMeta,
  getVerificationSettings,
  getWebsiteContent,
  recordAuditLog,
  recordAvatarUploadLog,
  saveAvatarPresets,
  saveBannerPresets,
  saveCmsFaqs,
  saveCmsGallery,
  saveFeatureFlags,
  saveProfileSettings,
  saveSecuritySettings,
  saveSystemSettings,
  saveUserProfileMeta,
  saveVerificationSettings,
  saveWebsiteContent,
  toPublicAllowlistEntry,
  updateSingleFeatureFlag,
} from './server/adminAnalytics.ts';
import {
  buildComplaintAutoReply,
  generateKryptonAdminAiReply,
  generateKryptonAiReply,
  getAiRuntimeMetrics,
  isAiAssistantConfigured,
  testKryptonAiConnection,
  type AdminAiContextReport,
} from './server/ai.ts';
import {
  getAiIntegrationsOverview,
  setDefaultAiIntegrationProvider,
  testAiIntegrationConnection,
  updateAiIntegrationProvider,
  updateAiRoutingSettings,
} from './server/ai-integrations.ts';
import {
  createApiCredential,
  deleteApiCredential,
  duplicateApiCredential,
  getApiCredentialsOverview,
  testApiCredentialById,
  updateApiCredential,
  verifyAndAutoConfigureCredential,
} from './server/credentials.service.ts';
import { sanitizeProviderErrorText } from './server/providers/adapter.ts';
import { aiStylizeAvatar } from './server/avatarStylizer.ts';
import {
  activatePendingAdminInviteForVerifiedUser,
  buildPublicUserWithAccess,
  clearSessionCookie,
  consumeLoginPrecheckToken,
  createLoginPrecheckToken,
  extractUserToken,
  findAllowlistByEmail,
  getTrustedOrigins,
  hashPassword,
  isProductionRuntime,
  isSessionSecretConfigured,
  optionalAuth,
  parseCookieHeader,
  requireAdmin,
  requireAuth,
  requirePermission,
  requireSuperAdmin,
  resolveLiveAdminAccess,
  resolveLiveUserBySub,
  setSessionCookie,
  signAuthToken,
  signOAuthStateToken,
  USER_SESSION_COOKIE,
  verifyAuthToken,
  verifyOAuthStateToken,
  verifyPassword,
  verifySameOriginForCookieMutation,
} from './server/auth.ts';
import {
  getFirebaseProjectId,
  isFirebaseAuthConfigured,
  verifyFirebaseIdToken,
} from './server/firebaseAuth.ts';
import {
  acknowledgeProviderAlertById,
  clearProviderFailureLogs,
  createApiProvider,
  deleteApiProviderById,
  duplicateApiProviderById,
  reorderApiProviders,
  getApiManagerOverview,
  getAvailableCheckerRegions,
  getProviderFailureLogsPaginated,
  getProviderMonitoringOverview,
  isFreeFireApiConfiguredAsync,
  reconnectMobileVersoSupplementaryProvider,
  reconnectNexffSupplementaryProvider,
  removeMobileVersoSupplementaryProvider,
  removeNexffSupplementaryProvider,
  resetActiveProviderConfig,
  resetApiProviderCircuitById,
  resolveActiveProviderConfig,
  resolveProviderFailureLogById,
  runProviderDiscovery,
  runProviderMonitoringSweep,
  setApiProviderStatusById,
  setMobileVersoSupplementaryStatus,
  setNexffSupplementaryStatus,
  startProviderMonitoringScheduler,
  testActiveProviderConnection,
  testAllApiProviders,
  testApiProviderById,
  testMobileVersoSupplementaryConnection,
  testMobileVersoSupplementaryImages,
  testNexffSupplementaryConnection,
  updateActiveProviderConfig,
  updateApiProviderById,
  updateMobileVersoSupplementaryConfig,
  updateNexffSupplementaryConfig,
  updateProviderMonitoringConfig,
} from './server/freefire.ts';
import { unifiedFreeFireLookupService } from './server/providers/unified-lookup.service.ts';
import {
  cleanupInvalidPushSubscriptions,
  getAdminPushOverview,
  getPublicPushConfig,
  listUserPushDevicesMasked,
  retryFailedPushCampaign,
  sendManualAdminPushBroadcast,
  subscribeUserPushDevice,
  unsubscribeUserPushDevice,
} from './server/pushNotifications.ts';
import {
  ALLOWED_LIKES_COUNTS,
  createLikesProvider,
  deleteLikesProviderById,
  getLikesProviderPublicConfig,
  isLikesServiceConfiguredAsync,
  listLikesProvidersOverview,
  listRecentLikesLogs,
  setLikesProviderEnabled,
  submitFreeFireLikesOrder,
  testLikesProviderById,
  testLikesProviderConnection,
  updateLikesProviderById,
  updateLikesProviderConfig,
} from './server/freefire-likes.ts';
import {
  adminTestPubgAccountLookup,
  createPubgProvider,
  deletePubgProviderById,
  getPubgProvidersOverview,
  isPubgApiConfiguredAsync,
  lookupPubgAccount,
  resolveActivePubgProviderConfig,
  setPubgProviderStatusById,
  testAllPubgProviders,
  testPubgProviderById,
  updatePubgProviderById,
} from './server/pubg.ts';
import {
  claimDnaCard,
  getUserDnaCards,
} from './server/economy.ts';
import {
  hashToken,
  secureTokenCompare,
  sendEmailWithResend,
} from './server/mailer.ts';
import { createRateLimiter } from './server/rateLimit.ts';
import {
  fetchExternalBios,
  getExternalBioAdminSources,
  hydrateExternalBioEnabledMap,
  setExternalBioSourceEnabled,
  type ExternalBioSourceId,
} from './server/studioBios.ts';
import {
  acknowledgeSecurityAlertById,
  assertSafeExternalHttpsUrl,
  checkLoginBruteForceGuard,
  containsDangerousActiveContent,
  getSecurityCenterOverview,
  maskIpAddress,
  normalizeIp,
  recordLoginAttempt,
  recordSecurityEvent,
  revokeTokenJti,
  runSecuritySelfScan,
  validateImageMagicBytes,
} from './server/security.ts';
import {
  clearVpnIpCache,
  evaluateIpAccess,
  getVpnProtectionOverview,
  getVpnProtectionState,
  renderAccountBannedHtml,
  renderVpnBlockedHtml,
  resolveTrustedClientIp,
  resolveTrustedProxyHops,
  updateVpnProtectionConfig,
  updateVpnProtectionStateAtomically,
} from './server/vpn-protection.ts';
import {
  buildUserActivityRecord,
  captureClientTelemetry,
  getBufferedUserActivities,
  resolveClientIpInfo,
  type UserActivityAction,
} from './server/clientTelemetry.ts';
import {
  buildAdminSystemStatusReport,
  clearSystemStatusCache,
  defaultProbeHttp,
} from './server/system-status.ts';
import {
  ALL_ADMIN_PERMISSIONS,
  ALL_PROVIDER_REGIONS,
  ALL_PUBG_REGIONS,
  DEFAULT_AI_SETTINGS,
  DEFAULT_ROLE_PERMISSIONS,
  DEFAULT_SYSTEM_SETTINGS,
  getAvatarsDir,
  getDb,
  getOwnerAdminEmailsFromEnv,
  isDesignatedAdminEmail,
  NFTOKEN_CONFIRMED_CHECKER_REGIONS,
  saveDb,
  toPublicProviderConfig,
  toPublicPubgProviderConfig,
  type StoredAdminAllowlistRecord,
  type StoredUserRecord,
} from './server/store.ts';
import {
  checkSupabaseHealth,
  createUserInSupabase,
  deleteAdminAllowlistInSupabase,
  downloadAvatarFromSupabaseStorage,
  findAiConversationBySessionInSupabase,
  findComplaintByIdInSupabase,
  getAiSettingsFromSupabase,
  getSupabaseDiagnostics,
  isSupabaseConfigured,
  listAdminAllowlistFromSupabase,
  listAiConversationsFromSupabase,
  listAllComplaintsInSupabase,
  listAllUsersFromSupabase,
  listAuditLogsFromSupabase,
  listComplaintsByUserInSupabase,
  listDnaCardsInSupabase,
  listNotificationsByUserInSupabase,
  listRecentCheckLogsFromSupabase,
  listUserCheckLogsFromSupabase,
  listRecentPubgCheckLogsFromSupabase,
  listUserActivitiesFromSupabase,
  lookupUserByEmailInSupabase,
  lookupUserByIdInSupabase,
  markNotificationsReadInSupabase,
  persistAiConversationToSupabase,
  getAppSettingFromSupabase,
  getAppSettingStrictFromSupabase,
  invalidateUserCache,
  mergeAppSettingKeyInSupabase,
  persistCheckLogToSupabase,
  persistComplaintToSupabase,
  persistNotificationToSupabase,
  persistPubgCheckLogToSupabase,
  persistUserActivityToSupabase,
  updateAppSettingAtomicallyInSupabase,
  updateUserInSupabase,
  updateUserLastTelemetryInSupabase,
  uploadAvatarToSupabaseStorage,
  upsertAdminAllowlistInSupabase,
  upsertOAuthUserInSupabase,
  withAppSettingLock,
  type SupabaseLookupErrorCode,
} from './server/supabase.ts';
import {
  acknowledgeAccountVpnWarning,
  banAccountManually,
  getAccountVpnRecord,
  isAccountVpnBanned,
  listAccountVpnRecords,
  recordVpnStrikeForAccount,
  unbanAccountManually,
} from './server/vpn-account-bans.ts';
import {
  getTurnstileSiteKey,
  hasTurnstileTestKeyConfigured,
  isTurnstileConfigured,
  verifyHumanCaptcha,
} from './server/turnstile.ts';
import type {
  AccountCheckLog,
  AdminAvatarMonitoringData,
  AdminPerformanceStats,
  AdminPermission,
  AdminRole,
  AiConversationRecord,
  AvatarPresetItem,
  BannerPresetItem,
  Complaint,
  DnaCardRecord,
  LookupProviderDiagnostics,
  ProfileActivityStats,
  ProfileBackgroundId,
  ProfileSystemSettings,
  ProfileThemeId,
  PubgCheckLog,
  PubgRegionCode,
  UserNotification,
  ApiRegionCode,
} from './src/types/krypton.ts';

const PORT = Number(process.env.PORT) || 3000;
const OAUTH_STATE_COOKIE = 'krypton_oauth_state';

const authLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 20,
  keyPrefix: 'auth',
  getMaxRequests: async () => (await getSecuritySettings()).maxLoginAttemptsPerMinute,
});
const registerLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 10,
  keyPrefix: 'register',
  getMaxRequests: async () => (await getSecuritySettings()).registerRateLimitPerMinute ?? 10,
});
const dnaClaimLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 25,
  keyPrefix: 'dna_claim',
  keyByUser: true,
});
const aiLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 25, keyPrefix: 'ai', keyByUser: true });
const aiIntegrationsLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 20, keyPrefix: 'ai_integrations', keyByUser: true });
const checkerIpLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 40, keyPrefix: 'checker_ip' });
const checkerLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 30, keyPrefix: 'checker', keyByUser: true });
const likesIpLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 25, keyPrefix: 'ff_likes_ip' });
const likesLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 15, keyPrefix: 'ff_likes', keyByUser: true });
const pubgCheckerIpLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 40, keyPrefix: 'pubg_checker_ip' });
const pubgCheckerLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 30, keyPrefix: 'pubg_checker', keyByUser: true });
const imageIpLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 120, keyPrefix: 'ff_image_ip' });
const imageUserLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 90, keyPrefix: 'ff_image', keyByUser: true });
const studioBiosLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 30, keyPrefix: 'studio_bios' });
const complaintSubmitLimiter = createRateLimiter({ windowMs: 15 * 60_000, maxRequests: 6, keyPrefix: 'complaint_submit', keyByUser: true });
const pushSubscribeLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 20, keyPrefix: 'push_sub', keyByUser: true });
const developerPortalLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 30, keyPrefix: 'dev_portal', keyByUser: true });
const developerGateAuthLimiter = createRateLimiter({ windowMs: 5 * 60_000, maxRequests: 20, keyPrefix: 'dev_gate_auth' });
const apiGeneralLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 120,
  keyPrefix: 'api_general',
  keyByUser: true,
  getMaxRequests: async () => (await getSecuritySettings()).apiRateLimitPerMinute ?? 120,
});

// ==================================================
// ZOD REQUEST VALIDATION SCHEMAS
// ==================================================

const ApiRegionEnum = z.enum(['AUTO', 'IND', 'BD', 'ME', 'EU', 'BR', 'SG', 'ID', 'TH']);

const FreeFireLikesOrderSchema = z.object({
  uid: z.string().trim().regex(/^\d{6,12}$/),
  count: z.preprocess(
    (v) => Number(v),
    z.union([z.literal(25), z.literal(50), z.literal(100)])
  ),
  region: z.preprocess(
    (v) => (typeof v === 'string' ? v.trim().toUpperCase() : v),
    ApiRegionEnum.default('AUTO')
  ),
  idempotencyKey: z.string().trim().max(80).optional(),
  lang: z.enum(['ar', 'en', 'fr']).optional(),
});

const LikesProviderMutationSchema = z.object({
  enabled: z.boolean().optional(),
  name: z.string().trim().min(2).max(80).optional(),
  baseUrl: z.string().trim().max(400).optional(),
  endpoint: z.string().trim().max(200).optional(),
  apiKey: z.string().max(500).optional(),
  clearApiKey: z.boolean().optional(),
  httpMethod: z.enum(['GET', 'POST']).optional(),
  authType: z.enum(['none', 'bearer', 'header', 'query']).optional(),
  authParamName: z.string().trim().max(64).optional(),
  headers: z.record(z.string(), z.string()).optional(),
  requestParams: z
    .object({
      uidParam: z.string().trim().min(1).max(48).optional(),
      countParam: z.string().trim().min(1).max(48).optional(),
      regionParam: z.string().trim().max(48).optional(),
      extraParams: z.record(z.string(), z.string()).optional(),
    })
    .optional(),
  responseMapping: z
    .object({
      rootDataPath: z.string().trim().max(120).optional(),
      successPath: z.string().trim().max(120).optional(),
      nicknamePath: z.string().trim().max(120).optional(),
      uidPath: z.string().trim().max(120).optional(),
      regionPath: z.string().trim().max(120).optional(),
      likesBeforePath: z.string().trim().max(120).optional(),
      likesAfterPath: z.string().trim().max(120).optional(),
      likesAddedPath: z.string().trim().max(120).optional(),
      statusPath: z.string().trim().max(120).optional(),
      messagePath: z.string().trim().max(120).optional(),
    })
    .optional(),
  supportedRegions: z.array(ApiRegionEnum).min(1).max(12).optional(),
  timeoutMs: z.number().int().min(2000).max(30_000).optional(),
});

const AccountCheckSchema = z.object({
  uid: z.string().trim().regex(/^\d{6,12}$/),
  region: z.preprocess(
    (v) => (typeof v === 'string' ? v.trim().toUpperCase() : v),
    ApiRegionEnum.default('AUTO')
  ),
  turnstileToken: z.string().optional(),
  challengeProof: z.string().optional(),
  lang: z.enum(['ar', 'en', 'fr']).optional(),
});

const ApiProviderMutationSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  baseUrl: z.string().trim().min(8).max(400).optional(),
  endpoint: z.string().trim().max(200).optional(),
  apiKey: z.string().max(500).optional(),
  apiKeyEnvVar: z
    .string()
    .trim()
    .max(64)
    .regex(/^([A-Z][A-Z0-9_]{1,63})?$/, 'Environment variable name must use uppercase letters, digits, and underscores')
    .nullable()
    .optional(),
  clearApiKey: z.boolean().optional(),
  httpMethod: z.enum(['GET', 'POST']).optional(),
  authType: z.enum(['none', 'bearer', 'header', 'query']).optional(),
  authParamName: z.string().trim().max(64).optional(),
  headers: z.record(z.string(), z.string()).optional(),
  requestParams: z
    .object({
      uidParam: z.string().trim().max(48).optional(),
      regionParam: z.string().trim().max(48).optional(),
      extraParams: z.record(z.string(), z.string()).optional(),
      requestBody: z.string().max(4000).optional(),
    })
    .optional(),
  responseMapping: z
    .object({
      rootDataPath: z.string().trim().max(120).optional(),
      nicknamePath: z.string().trim().max(120).optional(),
      uidPath: z.string().trim().max(120).optional(),
      levelPath: z.string().trim().max(120).optional(),
      likesPath: z.string().trim().max(120).optional(),
      regionPath: z.string().trim().max(120).optional(),
      rankPath: z.string().trim().max(120).optional(),
      maxRankPath: z.string().trim().max(120).optional(),
      rankingPointsPath: z.string().trim().max(120).optional(),
      csRankPath: z.string().trim().max(120).optional(),
      csMaxRankPath: z.string().trim().max(120).optional(),
      csPointsPath: z.string().trim().max(120).optional(),
      guildNamePath: z.string().trim().max(120).optional(),
      guildIdPath: z.string().trim().max(120).optional(),
      guildLevelPath: z.string().trim().max(120).optional(),
      guildMembersPath: z.string().trim().max(120).optional(),
      banStatusPath: z.string().trim().max(120).optional(),
      avatarUrlPath: z.string().trim().max(120).optional(),
      bannerUrlPath: z.string().trim().max(120).optional(),
      signaturePath: z.string().trim().max(120).optional(),
      createdAtPath: z.string().trim().max(120).optional(),
      lastLoginAtPath: z.string().trim().max(120).optional(),
      creditScorePath: z.string().trim().max(120).optional(),
    })
    .optional(),
  supportedRegions: z.array(ApiRegionEnum).min(1).max(9).optional(),
  timeoutMs: z.number().min(1500).max(8000).optional(),
  retryCount: z.number().int().min(0).max(3).optional(),
  cacheTtlSeconds: z.number().min(0).max(3600).optional(),
  rateLimitPerMinute: z.number().min(1).max(300).optional(),
  status: z.enum(['active', 'disabled']).optional(),
  enabled: z.boolean().optional(),
  testUid: z
    .string()
    .trim()
    .regex(/^\d{6,12}$/)
    .optional(),
});

const PubgRegionEnum = z.enum(['AUTO', 'GLOBAL', 'ME', 'EU', 'NA', 'ASIA', 'KRJP', 'TW', 'VN']);

const PubgAccountCheckSchema = z.object({
  uid: z.string().trim().regex(/^\d{5,15}$/),
  region: z.preprocess(
    (v) => (typeof v === 'string' ? v.trim().toUpperCase() : v),
    PubgRegionEnum.default('AUTO')
  ),
  turnstileToken: z.string().optional(),
  challengeProof: z.string().optional(),
  lang: z.enum(['ar', 'en', 'fr']).optional(),
});

const PubgProviderMutationSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  baseUrl: z.string().trim().min(8).max(400).optional(),
  endpoint: z.string().trim().max(200).optional(),
  apiKey: z.string().max(500).optional(),
  clearApiKey: z.boolean().optional(),
  httpMethod: z.enum(['GET', 'POST']).optional(),
  authType: z.enum(['none', 'bearer', 'header', 'query']).optional(),
  authParamName: z.string().trim().max(64).optional(),
  headers: z.record(z.string(), z.string()).optional(),
  requestParams: z
    .object({
      uidParam: z.string().trim().max(48).optional(),
      regionParam: z.string().trim().max(48).optional(),
      extraParams: z.record(z.string(), z.string()).optional(),
    })
    .optional(),
  responseMapping: z
    .object({
      rootDataPath: z.string().trim().max(120).optional(),
      nicknamePath: z.string().trim().max(120).optional(),
      playerIdPath: z.string().trim().max(120).optional(),
      levelPath: z.string().trim().max(120).optional(),
      rankPath: z.string().trim().max(120).optional(),
      rankingPointsPath: z.string().trim().max(120).optional(),
      regionPath: z.string().trim().max(120).optional(),
      avatarUrlPath: z.string().trim().max(120).optional(),
      clanNamePath: z.string().trim().max(120).optional(),
      clanIdPath: z.string().trim().max(120).optional(),
      clanTagPath: z.string().trim().max(120).optional(),
      clanLevelPath: z.string().trim().max(120).optional(),
      clanRolePath: z.string().trim().max(120).optional(),
      matchesPath: z.string().trim().max(120).optional(),
      winsPath: z.string().trim().max(120).optional(),
      top10Path: z.string().trim().max(120).optional(),
      killsPath: z.string().trim().max(120).optional(),
      kdRatioPath: z.string().trim().max(120).optional(),
      winRatePath: z.string().trim().max(120).optional(),
      headshotRatePath: z.string().trim().max(120).optional(),
      avgDamagePath: z.string().trim().max(120).optional(),
    })
    .optional(),
  supportedRegions: z.array(PubgRegionEnum).min(1).max(9).optional(),
  timeoutMs: z.number().min(1500).max(30_000).optional(),
  cacheTtlSeconds: z.number().min(0).max(3600).optional(),
  rateLimitPerMinute: z.number().min(1).max(300).optional(),
  status: z.enum(['active', 'disabled']).optional(),
  enabled: z.boolean().optional(),
  testUid: z
    .string()
    .trim()
    .regex(/^\d{5,15}$/)
    .optional(),
});

function respondSupabaseUserError(
  res: express.Response,
  err: { code?: SupabaseLookupErrorCode; error?: string },
  fallbackMessage: string
): void {
  const code = err.code || 'DATABASE_UNAVAILABLE';
  const error =
    code === 'SCHEMA_MISSING_TABLE'
      ? 'جدول المستخدمين (public.users) غير موجود في قاعدة بيانات Supabase. يرجى تشغيل ملف supabase/migrations/20261211_create_public_users.sql في Supabase SQL Editor ثم إعادة المحاولة.'
      : fallbackMessage;
  res.status(503).json({ error, code });
}

function rejectClientRoleOverride(req: Request, res: Response): boolean {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return false;
  }
  const body = req.body as Record<string, unknown>;
  const forbiddenKeys = [
    'role',
    'adminRole',
    'adminPermissions',
    'isAdmin',
    'permissions',
    'ffPoints',
    'pubgPoints',
    'ff_points',
    'pubg_points',
    'referredByUserId',
    'referred_by_user_id',
  ];
  const matchedKeys = forbiddenKeys.filter((k) => k in body);
  if (matchedKeys.length > 0) {
    void recordSecurityEvent({
      category: 'privilege_escalation',
      severity: 'high',
      message: `Blocked browser privilege/balance override payload on ${req.method} ${req.originalUrl}`,
      ip: getClientIp(req),
      method: req.method,
      path: req.originalUrl,
      actorEmail: req.userRecord?.email ?? null,
      userId: req.userRecord?.id ?? null,
      details: { keys: matchedKeys },
    });
    res.status(403).json({
      error: 'لا يُسمح بتحديد أو تعديل الصلاحيات أو الأرصدة من المتصفح.',
    });
    return true;
  }
  return false;
}

const FirebasePrecheckSchema = z.object({
  action: z.enum(['register', 'login', 'forgot_password']),
  email: z.string().trim().email().max(120).optional(),
  fullName: z.string().trim().min(2).max(80).optional(),
  acceptTerms: z.boolean().optional(),
  turnstileToken: z.string().optional(),
  challengeProof: z.string().optional(),
  lang: z.enum(['ar', 'en', 'fr']).optional(),
});

const FirebaseSessionSchema = z.object({
  idToken: z.string().trim().min(20).max(8192),
  fullName: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(25).optional(),
  favoriteUid: z.string().trim().regex(/^\d{6,12}$/).optional(),
  rememberMe: z.boolean().optional(),
  acceptTerms: z.boolean().optional(),
  screenWidth: z.number().int().min(200).max(16384).optional(),
  screenHeight: z.number().int().min(200).max(16384).optional(),
});

const LoginSchema = z.object({
  email: z.string().trim().email().max(120),
  password: z.string().min(1).max(128),
  rememberMe: z.boolean().optional(),
  turnstileToken: z.string().optional(),
  challengeProof: z.string().optional(),
  precheckToken: z.string().optional(),
  lang: z.enum(['ar', 'en', 'fr']).optional(),
  screenWidth: z.number().int().min(200).max(16384).optional(),
  screenHeight: z.number().int().min(200).max(16384).optional(),
});

const ForgotPasswordSchema = z.object({
  email: z.string().trim().email().max(120),
  turnstileToken: z.string().optional(),
  challengeProof: z.string().optional(),
  lang: z.enum(['ar', 'en', 'fr']).optional(),
});

const ResetPasswordSchema = z.object({
  email: z.string().trim().email().max(120),
  token: z.string().trim().min(4).max(128),
  newPassword: z.string().min(8).max(128),
  confirmPassword: z.string().min(8).max(128).optional(),
});

const CreateComplaintSchema = z.object({
  category: z.enum([
    'account_checker',
    'pubg_checker',
    'dna_card',
    'account_access',
    'other',
  ]),
  title: z.string().trim().min(4).max(120),
  orderCode: z.string().trim().max(30).optional(),
  details: z.string().trim().min(10).max(2000),
  attachmentDataUrl: z.string().max(2_400_000).optional(),
  attachmentName: z.string().trim().max(120).optional(),
});

function validateComplaintAttachment(
  rawDataUrl?: string,
  rawName?: string
):
  | { ok: true; attachment?: { dataUrl: string; name: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' } }
  | { ok: false; error: string } {
  if (!rawDataUrl || !rawDataUrl.trim()) {
    return { ok: true };
  }
  const match = rawDataUrl.trim().match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) {
    return {
      ok: false,
      error: 'صيغة الصورة غير مدعومة. المسموح فقط JPG أو PNG أو WEBP (وملفات SVG ممنوعة).',
    };
  }
  const mimeType = match[1] as 'image/jpeg' | 'image/png' | 'image/webp';
  const base64Body = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(base64Body, 'base64');
  if (buffer.length < 16 || buffer.length > 1_500_000) {
    return {
      ok: false,
      error: 'حجم الصورة يجب أن يكون أقل من 1.5 ميجابايت.',
    };
  }
  // Verify magic bytes so renamed non-image/SVG payloads cannot slip through
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  const isWebp =
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  if (
    (mimeType === 'image/jpeg' && !isJpeg) ||
    (mimeType === 'image/png' && !isPng) ||
    (mimeType === 'image/webp' && !isWebp)
  ) {
    return {
      ok: false,
      error: 'محتوى ملف الصورة غير صالح أو لا يطابق الامتداد.',
    };
  }
  const safeName = (rawName || 'attachment')
    .replace(/[^a-zA-Z0-9._\-\u0600-\u06FF ]/g, '_')
    .slice(0, 80);
  return {
    ok: true,
    attachment: {
      dataUrl: `data:${mimeType};base64,${buffer.toString('base64')}`,
      name: safeName || 'attachment',
      mimeType,
    },
  };
}

const ComplaintFollowUpSchema = z.object({
  body: z.string().trim().min(2).max(1500),
});

const AiChatSchema = z.object({
  sessionId: z.string().trim().max(80).optional(),
  message: z.string().trim().min(1).max(1500),
  clientContext: z
    .object({
      page: z.string().trim().max(80).optional(),
      lastFailedCode: z.string().trim().max(64).optional(),
      lastFailedMessage: z.string().trim().max(300).optional(),
      lastCheckedUid: z.string().trim().max(24).optional(),
      lastRegion: z.string().trim().max(16).optional(),
    })
    .optional(),
});

const ClaimDnaCardSchema = z.object({
  game: z.enum(['freefire', 'pubg']),
  uid: z.string().trim().min(4).max(24),
  nickname: z.string().trim().min(1).max(120),
  region: z.string().trim().min(1).max(32),
  level: z.number().int().min(0).max(1000).nullable().optional(),
  rank: z.string().trim().max(80).nullable().optional(),
  guildOrClan: z.string().trim().max(120).nullable().optional(),
  idempotencyKey: z.string().trim().min(8).max(128),
  profileSnapshot: z.record(z.string(), z.unknown()).optional(),
});

// ==================================================
// HELPERS
// ==================================================

function getClientIp(req: Request): string | undefined {
  return resolveClientIpInfo(req).ip ?? undefined;
}

async function recordClientActivity(
  req: Request,
  params: {
    userId?: string | null;
    userEmail?: string | null;
    action: UserActivityAction;
    status: 'success' | 'error' | 'blocked' | 'info';
    detail?: string | null;
    screenWidth?: unknown;
    screenHeight?: unknown;
    skipExternalGeo?: boolean;
    updateUserLastSeen?: StoredUserRecord | null;
  }
) {
  const telemetry = await captureClientTelemetry(req, {
    screenWidth: params.screenWidth,
    screenHeight: params.screenHeight,
    skipExternalGeo: params.skipExternalGeo,
  });
  const record = buildUserActivityRecord({
    userId: params.userId ?? null,
    userEmail: params.userEmail ?? null,
    action: params.action,
    status: params.status,
    detail: params.detail ?? null,
    telemetry,
  });

  if (params.updateUserLastSeen) {
    const u = params.updateUserLastSeen;
    u.lastIpAddress = telemetry.ip;
    u.lastIpSource = telemetry.ipSource;
    u.lastBrowser = telemetry.device.browser;
    u.lastOs = telemetry.device.os;
    u.lastDeviceCategory = telemetry.device.deviceCategory;
    u.lastCountry = telemetry.geo.country;
    u.lastRegion = telemetry.geo.region;
    u.lastCity = telemetry.geo.city;
    u.lastTimezone = telemetry.geo.timezone;
    u.lastGeoSource = telemetry.geo.source;
    if (isSupabaseConfigured()) {
      void updateUserLastTelemetryInSupabase(u.id, {
        lastLoginAt: u.lastLoginAt || telemetry.capturedAtUtc,
        ip: telemetry.ip,
        ipSource: telemetry.ipSource,
        browser: telemetry.device.browser,
        os: telemetry.device.os,
        deviceCategory: telemetry.device.deviceCategory,
        country: telemetry.geo.country,
        region: telemetry.geo.region,
        city: telemetry.geo.city,
        timezone: telemetry.geo.timezone,
        geoSource: telemetry.geo.source,
      });
    } else {
      saveDb();
    }
  }

  if (isSupabaseConfigured()) {
    void persistUserActivityToSupabase(record);
  }
  return { telemetry, record };
}

function getAppBaseUrl(req: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && configured !== 'MY_APP_URL') {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // ignore invalid URL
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
    const netlifyUrl = process.env.DEPLOY_PRIME_URL?.trim() || process.env.URL?.trim();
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
    (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim() ||
    (req.secure ? 'https' : 'http');
  return `${proto}://${host || `localhost:${PORT}`}`;
}

function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

function isTikTokOAuthConfigured(): boolean {
  return Boolean(
    process.env.TIKTOK_CLIENT_KEY?.trim() && process.env.TIKTOK_CLIENT_SECRET?.trim()
  );
}

function escapeHtmlAttr(val: string): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function renderOAuthPopupResultHtml(params: {
  ok: boolean;
  provider: string;
  error?: string;
}): string {
  const payload = JSON.stringify({
    type: params.ok ? 'OAUTH_AUTH_SUCCESS' : 'OAUTH_AUTH_ERROR',
    provider: params.provider,
    error: params.error,
  });

  const safeMsg = params.ok
    ? 'تم تسجيل الدخول بنجاح. جاري العودة إلى KRYPTON FF...'
    : 'تعذّر تسجيل الدخول. يمكنك إغلاق هذه النافذة.';

  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>KRYPTON FF OAuth</title></head>
<body style="background:#171717;color:#FFFFFF;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
  <div style="text-align:center;padding:24px;">
    <p>${safeMsg}</p>
  </div>
  <div id="oauth-result" data-payload="${escapeHtmlAttr(payload)}" hidden></div>
  <script src="/api/security/client/oauth-popup.js" defer></script>
</body>
</html>`;
}

function maskReference(ref: string): string {
  const s = String(ref ?? '');
  return s.length > 4 ? `${'*'.repeat(Math.min(s.length - 4, 8))}${s.slice(-4)}` : '****';
}

function generateCode(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

// FIX: protects against CSV/formula injection (=, +, -, @, tab, CR)
function csvEscape(val: unknown): string {
  let s = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

// FIX: makes async route handlers forward rejected promises to Express error handling
type AnyHandler = (req: Request, res: Response, next: NextFunction) => unknown;
function wrapAsync(fn: AnyHandler): AnyHandler {
  return (req, res, next) => {
    try {
      const out = fn(req, res, next);
      if (out && typeof (out as Promise<unknown>).catch === 'function') {
        (out as Promise<unknown>).catch(next);
      }
    } catch (err) {
      next(err);
    }
  };
}

function patchAsyncRoutes(app: express.Express): void {
  const methods = ['get', 'post', 'put', 'patch', 'delete'] as const;
  for (const m of methods) {
    const original = (app as any)[m].bind(app);
    (app as any)[m] = (...args: any[]) => {
      // app.get('setting') single-arg form must pass through untouched
      if (m === 'get' && args.length === 1) return original(...args);
      return original(
        ...args.map((a) => (typeof a === 'function' && a.length < 4 ? wrapAsync(a) : a))
      );
    };
  }
}

// ==================================================
// EXPRESS APP FACTORY
// ==================================================

export async function createApp(options: { enableFrontend?: boolean } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', resolveTrustedProxyHops());
  patchAsyncRoutes(app);

  // Production HTTPS redirect behind reverse proxy (Vercel / Netlify)
  app.use((req, res, next) => {
    const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const isLocalHost =
      !host ||
      host.startsWith('localhost') ||
      host.startsWith('127.0.0.1') ||
      host.startsWith('[::1]');
    if (
      (process.env.FORCE_HTTPS === 'true' || isProductionRuntime()) &&
      !isLocalHost &&
      forwardedProto === 'http' &&
      (req.method === 'GET' || req.method === 'HEAD')
    ) {
      res.redirect(308, `https://${host}${req.originalUrl}`);
      return;
    }
    next();
  });

  // Security Headers & strict Content-Security-Policy
  const BOOT_SCRIPT_CSP_HASH = "'sha256-6ctNOIXiy6ESkhttYwP8l74zRAQZLzYE+2M1IAc09ZY='";
  app.use((req, res, next) => {
    const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const isHttps = req.secure || forwardedProto === 'https';
    const isStrictProdEnv =
      process.env.VERCEL === '1' ||
      isProductionRuntime() ||
      process.env.STRICT_SECURITY_HEADERS === 'true';

    if (isHttps || isProductionRuntime()) {
      res.setHeader(
        'Strict-Transport-Security',
        'max-age=31536000; includeSubDomains; preload'
      );
    }

    if (isStrictProdEnv) {
      res.setHeader('X-Frame-Options', 'DENY');
    }

    const scriptSrc = isStrictProdEnv
      ? `script-src 'self' ${BOOT_SCRIPT_CSP_HASH} https://challenges.cloudflare.com https://apis.google.com https://www.gstatic.com https://*.gstatic.com`
      : `script-src 'self' ${BOOT_SCRIPT_CSP_HASH} 'unsafe-inline' https://challenges.cloudflare.com https://apis.google.com https://www.gstatic.com https://*.gstatic.com`;

    const frameAncestors = isStrictProdEnv
      ? "frame-ancestors 'none'"
      : "frame-ancestors 'self' https://aistudio.google.com https://*.google.com";

    const cspDirectives = [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "form-action 'self'",
      frameAncestors,
      "img-src 'self' data: blob: https:",
      "media-src 'self' data: blob:",
      "worker-src 'self' blob:",
      "font-src 'self' data: https://fonts.gstatic.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      scriptSrc,
      "frame-src 'self' https://challenges.cloudflare.com https://*.firebaseapp.com https://accounts.google.com",
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.googleapis.com wss://*.googleapis.com https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com https://*.firebaseapp.com https://challenges.cloudflare.com",
      "report-uri /api/security/csp-report",
    ];
    if (isHttps || isStrictProdEnv) {
      cspDirectives.push('upgrade-insecure-requests');
    }

    const cspHeaderName =
      process.env.CSP_REPORT_ONLY === 'true'
        ? 'Content-Security-Policy-Report-Only'
        : 'Content-Security-Policy';
    res.setHeader(cspHeaderName, cspDirectives.join('; '));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      const trusted = getTrustedOrigins(req);
      const host = (req.headers['x-forwarded-host'] || req.headers.host || '')
        .toString()
        .split(',')[0]
        .trim();
      let isAllowed = false;
      try {
        const parsed = new URL(origin);
        if (host && parsed.host === host) {
          isAllowed = true;
        } else if (trusted.has(parsed.origin)) {
          isAllowed = true;
        }
      } catch {
        isAllowed = false;
      }
      if (isAllowed) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Vary', 'Origin');
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization, X-Requested-With, X-API-Key, X-Developer-Gate-Token'
        );
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      }
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '6mb' }));

  // Helper: resolve authenticated user + live RBAC admin exemption (including suspended/banned users)
  async function resolveCallerForVpn(req: Request): Promise<{
    user: StoredUserRecord | null;
    isAdmin: boolean;
  }> {
    try {
      const token = extractUserToken(req);
      if (!token) return { user: null, isAdmin: false };
      const verified = verifyAuthToken(token);
      if (!verified?.sub) return { user: null, isAdmin: false };
      const lookup = await resolveLiveUserBySub(verified.sub);
      if (!lookup.ok || !lookup.user) return { user: null, isAdmin: false };
      const adminAccess = await resolveLiveAdminAccess(lookup.user);
      return { user: lookup.user, isAdmin: Boolean(adminAccess) };
    } catch {
      return { user: null, isAdmin: false };
    }
  }

  async function enforceVpnStrikeAndMaybeBan(params: {
    user: StoredUserRecord;
    isAdmin: boolean;
    verdict: Awaited<ReturnType<typeof evaluateIpAccess>>;
    req: Request;
    attemptKind?: 'login' | 'request';
  }) {
    const vpnState = await getVpnProtectionState({ bypassCache: true });
    const { outcome } = await recordVpnStrikeForAccount({
      userId: params.user.id,
      email: params.user.email,
      username: params.user.username || params.user.fullName || params.user.email,
      isAdmin: params.isAdmin,
      verdict: params.verdict,
      attemptKind: params.attemptKind ?? 'request',
      path: params.req.originalUrl,
      method: params.req.method,
      maxStrikes: vpnState.config.maxVpnStrikes,
      cooldownMinutes: vpnState.config.strikeCooldownMinutes,
    });

    if (outcome.action === 'banned' && !outcome.deduplicated) {
      params.user.status = 'suspended';
      params.user.tokenVersion = (params.user.tokenVersion ?? 1) + 1;
      if (isSupabaseConfigured()) {
        await updateUserInSupabase(params.user.id, {
          status: 'suspended',
          tokenVersion: params.user.tokenVersion,
        }).catch(() => {});
        invalidateUserCache(params.user.id);
      } else {
        saveDb();
      }
      void recordSecurityEvent({
        category: 'account_auto_banned',
        severity: 'critical',
        message: `Auto-banned user ${params.user.email} after ${outcome.strikes}/${outcome.maxStrikes} confirmed VPN/Proxy attempts`,
        ip: params.verdict.ip,
        method: params.req.method,
        path: params.req.originalUrl,
        actorEmail: params.user.email,
        userId: params.user.id,
        details: {
          reason: params.verdict.reason,
          strikes: outcome.strikes,
          maxStrikes: outcome.maxStrikes,
          banReason: outcome.banReason,
          attemptKind: params.attemptKind ?? 'request',
        },
      });
      await recordAuditLog({
        actorUserId: null,
        actorEmail: 'system_vpn_shield',
        actorRole: 'system',
        action: 'ACCOUNT_AUTO_BANNED_VPN',
        targetType: 'user',
        targetId: params.user.id,
        targetEmail: params.user.email,
        details: {
          reason: params.verdict.reason,
          strikes: outcome.strikes,
          maxStrikes: outcome.maxStrikes,
          attemptKind: params.attemptKind ?? 'request',
        },
        ipAddress: params.verdict.ip,
      }).catch(() => {});
    } else if (outcome.action === 'logged' || outcome.action === 'warning') {
      void recordSecurityEvent({
        category: 'vpn_strike',
        severity: outcome.warning ? 'high' : 'medium',
        message: `VPN strike ${outcome.strikes}/${outcome.maxStrikes} recorded for ${params.user.email} (${params.verdict.reason}, source=${params.attemptKind ?? 'request'})`,
        ip: params.verdict.ip,
        method: params.req.method,
        path: params.req.originalUrl,
        actorEmail: params.user.email,
        userId: params.user.id,
        details: {
          reason: params.verdict.reason,
          strikes: outcome.strikes,
          maxStrikes: outcome.maxStrikes,
          warning: outcome.warning,
          attemptKind: params.attemptKind ?? 'request',
        },
      });
    }

    return outcome;
  }

  /**
   * Authoritative server-side check executed AFTER caller identity is verified on login routes
   * (Firebase session, password login, OAuth callback).
   * - Admins verified on the server are 100% exempt (allowed even on VPN, zero strikes).
   * - Banned non-admin users are always rejected even if public.users.status was not synced yet.
   * - Confirmed VPN/Proxy/Tor/Datacenter/Anonymizer logins atomically increment strikes (1 -> 2 -> 3 auto-ban).
   */
  async function enforceLoginVpnAndBanCheck(params: {
    req: Request;
    res: Response;
    userRecord: StoredUserRecord;
    isAdmin: boolean;
  }): Promise<{ blocked: boolean; banned?: boolean }> {
    const { req, res, userRecord, isAdmin } = params;

    if (isAdmin) {
      return { blocked: false };
    }

    const banState = await isAccountVpnBanned(userRecord.id, { bypassCache: true }).catch(() => ({
      banned: false,
      record: null,
    }));
    if (banState.banned) {
      clearSessionCookie(req, res, USER_SESSION_COOKIE);
      res.setHeader('Cache-Control', 'no-store');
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
      return { blocked: true, banned: true };
    }

    const clientIp = resolveTrustedClientIp(req);
    const verdict = await evaluateIpAccess({
      ip: clientIp,
      path: req.originalUrl,
      method: req.method,
    });

    if (!verdict.blocked) {
      return { blocked: false };
    }

    const strikeOutcome = await enforceVpnStrikeAndMaybeBan({
      user: userRecord,
      isAdmin: false,
      verdict,
      req,
      attemptKind: 'login',
    });

    clearSessionCookie(req, res, USER_SESSION_COOKIE);
    res.setHeader('Cache-Control', 'no-store');

    if (strikeOutcome.banned) {
      res.status(403).json({
        ok: false,
        banned: true,
        blocked: true,
        errorCode: 'ACCOUNT_BANNED',
        error: 'YOU ARE BANNED',
        banReason: strikeOutcome.banReason || 'تم حظر حسابك تلقائياً لتكرار استخدام VPN/Proxy.',
        bannedAt: strikeOutcome.bannedAt || null,
        vpnStrikes: strikeOutcome.strikes,
        maxStrikes: strikeOutcome.maxStrikes,
      });
      return { blocked: true, banned: true };
    }

    res.status(403).json({
      ok: false,
      errorCode: 'VPN_OR_PROXY_DETECTED',
      title: 'VPN DETECTED',
      message: 'يرجى إيقاف تشغيل VPN للتمكن من الدخول إلى KRYPTON FF.',
      description: 'Please disable your VPN or Proxy connection to access KRYPTON FF.',
      reason: verdict.reason,
      detail: verdict.detail,
      ipMasked: maskIpAddress(verdict.ip),
      blocked: true,
      verified: true,
      vpnStrike: strikeOutcome,
      error: 'يرجى إيقاف تشغيل VPN للتمكن من الدخول إلى KRYPTON FF.',
    });
    return { blocked: true, banned: false };
  }

  // Global Server-Side VPN, Proxy, Tor, Datacenter & Anonymizer Protection
  const VPN_STATIC_EXT_RE =
    /\.(?:css|js|mjs|map|png|jpe?g|webp|gif|svg|ico|mp4|webm|woff2?|ttf|otf)$/i;
  app.use(async (req, res, next) => {
    try {
      const reqPath = req.path || '/';
      // Exempt container health check, logout, /api/v1/* developer API routes, docs & CSP-safe static client guard scripts so developer bots/apps and blocked/banned pages remain interactive
      if (
        reqPath === '/api/health' ||
        reqPath === '/api/auth/logout' ||
        reqPath.startsWith('/api/v1/') ||
        reqPath === '/api/developer/docs' ||
        reqPath.startsWith('/api/security/client/')
      ) {
        next();
        return;
      }
      // Exempt admin VPN recovery controls (still strictly RBAC-protected by requireAdmin + requirePermission('security'))
      if (reqPath.startsWith('/api/admin/vpn-protection')) {
        next();
        return;
      }
      // For non-API requests, exempt static media/bundle assets only; enforce on all HTML/SPA routes
      if (
        !reqPath.startsWith('/api/') &&
        (reqPath.startsWith('/assets/') ||
          reqPath.startsWith('/.well-known/') ||
          reqPath === '/manifest.webmanifest' ||
          reqPath === '/sw.js' ||
          reqPath === '/robots.txt' ||
          reqPath === '/sitemap.xml' ||
          reqPath === '/llms.txt' ||
          reqPath === '/favicon.ico' ||
          reqPath === '/favicon.svg' ||
          VPN_STATIC_EXT_RE.test(reqPath))
      ) {
        next();
        return;
      }

      const caller = await resolveCallerForVpn(req);
      // 1. Live RBAC-verified admins are strictly exempt from VPN blocks and strikes
      if (caller.isAdmin) {
        (req as Request & { __vpnAdminExempt?: boolean }).__vpnAdminExempt = true;
        next();
        return;
      }

      const isApiReq = reqPath.startsWith('/api/');
      const acceptHeader = String(req.headers.accept || '').toLowerCase();
      const wantsHtml =
        !isApiReq &&
        (req.method === 'GET' || req.method === 'HEAD') &&
        (acceptHeader.includes('text/html') || !acceptHeader.includes('application/json'));

      // 2. Banned non-admin accounts are blocked on ALL protected API endpoints AND HTML navigation routes
      if (caller.user && reqPath !== '/api/security/access-check') {
        const banState = await isAccountVpnBanned(caller.user.id, { bypassCache: true });
        if (banState.banned) {
          res.setHeader('Cache-Control', 'no-store');
          if (!isApiReq && wantsHtml) {
            res.status(403).type('html').send(renderAccountBannedHtml());
            return;
          }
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

      // Allow credential/token verification routes to identify the caller FIRST so:
      // - Verified Admins can sign in even while on VPN (never anonymously blocked)
      // - Non-admin users are atomically charged login strikes (1 -> 2 -> 3 auto-ban)
      if (
        reqPath === '/api/auth/firebase/precheck' ||
        reqPath === '/api/auth/firebase/session' ||
        reqPath === '/api/auth/login' ||
        reqPath.startsWith('/api/auth/oauth/')
      ) {
        next();
        return;
      }

      const clientIp = resolveTrustedClientIp(req);
      const verdict = await evaluateIpAccess({
        ip: clientIp,
        path: req.originalUrl,
        method: req.method,
      });
      (req as Request & { __vpnVerdict?: typeof verdict }).__vpnVerdict = verdict;

      if (verdict.blocked) {
        let strikeOutcome: Awaited<ReturnType<typeof enforceVpnStrikeAndMaybeBan>> | null = null;
        if (caller.user) {
          strikeOutcome = await enforceVpnStrikeAndMaybeBan({
            user: caller.user,
            isAdmin: false,
            verdict,
            req,
            attemptKind: 'request',
          });
        }

        if (strikeOutcome?.banned) {
          clearSessionCookie(req, res, USER_SESSION_COOKIE);
          res.setHeader('Cache-Control', 'no-store');
          if (!isApiReq && wantsHtml) {
            res.status(403).type('html').send(renderAccountBannedHtml());
            return;
          }
          res.status(403).json({
            ok: false,
            banned: true,
            blocked: true,
            errorCode: 'ACCOUNT_BANNED',
            error: 'YOU ARE BANNED',
            banReason: strikeOutcome.banReason || 'تم حظر حسابك تلقائياً لتكرار استخدام VPN/Proxy.',
            bannedAt: strikeOutcome.bannedAt || null,
            vpnStrikes: strikeOutcome.strikes,
            maxStrikes: strikeOutcome.maxStrikes,
          });
          return;
        }

        void recordSecurityEvent({
          category: 'ip_blocked',
          severity: 'medium',
          message: `VPN/Proxy shield blocked ${verdict.reason} request on ${req.method} ${req.originalUrl}`,
          ip: clientIp,
          method: req.method,
          path: req.originalUrl,
          actorEmail: caller.user?.email,
          userId: caller.user?.id,
        });

        res.setHeader('Cache-Control', 'no-store');
        if (!wantsHtml) {
          res.status(403).json({
            ok: false,
            errorCode: 'VPN_OR_PROXY_DETECTED',
            title: 'VPN DETECTED',
            message: 'يرجى إيقاف تشغيل VPN للتمكن من الدخول إلى KRYPTON FF.',
            description: 'Please disable your VPN or Proxy connection to access KRYPTON FF.',
            reason: verdict.reason,
            detail: verdict.detail,
            ipMasked: maskIpAddress(verdict.ip),
            blocked: true,
            verified: true,
            vpnStrike: strikeOutcome || undefined,
            error: 'يرجى إيقاف تشغيل VPN للتمكن من الدخول إلى KRYPTON FF.',
          });
          return;
        }
        res.status(403).type('html').send(renderVpnBlockedHtml(verdict));
        return;
      }
    } catch {
      // Fail open on unexpected middleware errors to protect legitimate users
    }
    next();
  });

  // IP Blocklist Enforcement for API routes
  app.use('/api', async (req, res, next) => {
    if (req.path === '/health' || req.path.startsWith('/security/client/')) {
      next();
      return;
    }
    try {
      const ip = normalizeIp(getClientIp(req));
      if (ip && ip !== 'unknown') {
        const sec = await getSecuritySettings();
        if (Array.isArray(sec.blockedIps) && sec.blockedIps.includes(ip)) {
          void recordSecurityEvent({
            category: 'ip_blocked',
            severity: 'medium',
            message: `Blocked request from banned IP on ${req.method} ${req.originalUrl}`,
            ip,
            method: req.method,
            path: req.originalUrl,
          });
          res.status(403).json({
            error: 'تم حظر الوصول من عنوان الشبكة هذا من قبل الإدارة.',
          });
          return;
        }
      }
    } catch {
      // fail open if settings lookup itself fails transiently
    }
    next();
  });

  // --------------------------------------------------
  // HEALTH & PUBLIC CONFIG
  // --------------------------------------------------

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'krypton-ff', timestamp: new Date().toISOString() });
  });

  app.get('/api/security/access-check', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    const isAdminExempt = Boolean(
      (req as Request & { __vpnAdminExempt?: boolean }).__vpnAdminExempt
    );
    const caller = isAdminExempt ? { user: null, isAdmin: true } : await resolveCallerForVpn(req);

    if (caller.isAdmin) {
      res.json({
        ok: true,
        allowed: true,
        blocked: false,
        adminExempt: true,
        verified: true,
        trustLevel: 'verified',
        reason: 'ALLOWED',
        recheckAfterMs: 300_000,
      });
      return;
    }

    let pendingWarning: {
      strikes: number;
      maxStrikes: number;
      lastStrikeAt: string | null;
      lastStrikeReason: string | null;
    } | null = null;

    if (caller.user) {
      const [rec, vpnState] = await Promise.all([
        getAccountVpnRecord(caller.user.id, { bypassCache: true, includeHistory: false }),
        getVpnProtectionState(),
      ]);
      if (rec?.banned) {
        res.status(403).json({
          ok: false,
          allowed: false,
          blocked: true,
          banned: true,
          errorCode: 'ACCOUNT_BANNED',
          error: 'YOU ARE BANNED',
          banReason: rec.banReason || 'تم حظر هذا الحساب لمخالفة سياسة الأمان.',
          bannedAt: rec.bannedAt,
          vpnStrikes: rec.strikes,
          maxStrikes: vpnState.config.maxVpnStrikes,
        });
        return;
      }
      if (rec?.warningPendingAck) {
        pendingWarning = {
          strikes: rec.strikes,
          maxStrikes: vpnState.config.maxVpnStrikes,
          lastStrikeAt: rec.lastStrikeAt,
          lastStrikeReason: rec.lastStrikeReason,
        };
      }
    }

    const cachedVerdict = (
      req as Request & {
        __vpnVerdict?: Awaited<ReturnType<typeof evaluateIpAccess>>;
      }
    ).__vpnVerdict;
    const verdict =
      cachedVerdict ??
      (await evaluateIpAccess({
        ip: resolveTrustedClientIp(req),
        path: req.originalUrl,
        method: req.method,
      }));

    res.json({
      ok: true,
      allowed: !verdict.blocked,
      blocked: Boolean(verdict.blocked),
      verified: verdict.verified !== false && !verdict.failOpen && !verdict.uncertain,
      trustLevel: verdict.trustLevel || (verdict.failOpen || verdict.uncertain ? 'unconfirmed' : 'verified'),
      reason: verdict.reason,
      ipMasked: maskIpAddress(verdict.ip),
      vpnWarning: pendingWarning,
      recheckAfterMs: verdict.recheckAfterMs ?? (verdict.failOpen ? 15_000 : 300_000),
    });
  });

  app.post('/api/security/vpn-warning/ack', requireAuth, async (req, res) => {
    if (!req.userRecord) {
      res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
      return;
    }
    const cleared = await acknowledgeAccountVpnWarning(req.userRecord.id);
    res.json({ ok: true, cleared });
  });

  app.post(
    '/api/security/csp-report',
    express.json({
      type: ['application/csp-report', 'application/reports+json', 'application/json'],
      limit: '64kb',
    }),
    (req, res) => {
      try {
        const raw = (req.body || {}) as Record<string, unknown>;
        const report =
          (raw['csp-report'] as Record<string, unknown> | undefined) ||
          (Array.isArray(raw) && raw[0] && typeof raw[0] === 'object'
            ? ((raw[0] as Record<string, unknown>).body as Record<string, unknown> | undefined)
            : raw);
        const violatedDirective = String(
          report?.['violated-directive'] || report?.['effective-directive'] || report?.effectiveDirective || ''
        ).slice(0, 120);
        const blockedUri = String(report?.['blocked-uri'] || report?.blockedURL || '').slice(0, 200);
        if (violatedDirective || blockedUri) {
          void recordSecurityEvent({
            category: 'invalid_input',
            severity: 'low',
            message: `CSP violation reported: ${violatedDirective || 'unknown'} (${blockedUri || 'inline'})`,
            ip: resolveTrustedClientIp(req),
            method: 'POST',
            path: '/api/security/csp-report',
            details: { violatedDirective, blockedUri },
          });
        }
      } catch {
        // Ignore malformed CSP violation reports safely
      }
      res.status(204).end();
    }
  );

  // External CSP-compliant helper scripts for server-rendered HTML pages (no inline JS)
  const GUARD_ACTIONS_CLIENT_JS = `(function () {
  var retryBtn = document.querySelector('[data-action="retry-access-check"]');
  if (retryBtn) {
    retryBtn.addEventListener('click', async function () {
      var statusEl = document.getElementById('retry-status');
      retryBtn.disabled = true;
      if (statusEl) statusEl.textContent = '';
      try {
        var res = await fetch('/api/security/access-check', { cache: 'no-store' });
        if (res.ok) {
          var data = await res.json().catch(function () { return {}; });
          if (data && data.allowed && !data.blocked) {
            window.location.reload();
            return;
          }
        }
        if (statusEl) {
          statusEl.textContent = 'لا يزال اتصال VPN أو Proxy مفعلاً. يرجى إيقافه ثم المحاولة مرة أخرى.';
        }
      } catch (_err) {
        if (statusEl) statusEl.textContent = 'تعذّر التحقق من الاتصال. يرجى المحاولة مجدداً.';
      } finally {
        retryBtn.disabled = false;
      }
    });
  }

  var signOutBtn = document.querySelector('[data-action="signout-banned"]');
  if (signOutBtn) {
    signOutBtn.addEventListener('click', async function () {
      signOutBtn.disabled = true;
      try {
        await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
      } catch (_err) {
        // Ignore network errors and navigate back to home
      } finally {
        window.location.href = '/';
      }
    });
  }
})();
`;

  const OAUTH_POPUP_CLIENT_JS = `(function () {
  var el = document.getElementById('oauth-result');
  if (!el) return;
  try {
    var raw = el.getAttribute('data-payload');
    var data = raw ? JSON.parse(raw) : null;
    if (data && window.opener) {
      try {
        window.opener.postMessage(data, window.location.origin);
      } catch (_e) {}
    }
  } catch (_e) {}
  window.close();
})();
`;

  app.get('/api/security/client/guard-actions.js', (_req, res) => {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(GUARD_ACTIONS_CLIENT_JS);
  });

  app.get('/api/security/client/oauth-popup.js', (_req, res) => {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(OAUTH_POPUP_CLIENT_JS);
  });

  app.use('/api', (req, res, next) => {
    const isBinaryAvatarAsset =
      (req.path.startsWith('/avatars/') &&
        req.path !== '/avatars/presets' &&
        req.path !== '/avatars/library') ||
      req.path === '/tiktok/avatar';
    const isClientSecurityScript = req.path.startsWith('/security/client/');
    if (!isBinaryAvatarAsset && !isClientSecurityScript) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }
    next();
  });

  app.use('/api', apiGeneralLimiter);

  const TIKTOK_HANDLE = 'pixo.ff55';
  const TIKTOK_PROFILE_URL = `https://www.tiktok.com/@${TIKTOK_HANDLE}`;
  const TIKTOK_FALLBACK_DISPLAY_NAME = '𝙋𝙄𝙓𝙊  𝙁𝙁 ❶';
  const TIKTOK_LOCAL_FALLBACK_AVATAR = path.resolve(
    process.cwd(),
    'public/assets/aistudio/tiktok-pixo-avatar.jpg'
  );
  const TIKTOK_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
  let tiktokProfileCache: {
    displayName: string;
    avatarSourceUrl: string | null;
    fetchedAt: number;
  } | null = null;
  let tiktokAvatarBytesCache: {
    buffer: Buffer;
    contentType: string;
    fetchedAt: number;
  } | null = null;

  function isAllowedTikTokCdnUrl(rawUrl: string): boolean {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:') return false;
      const host = parsed.hostname.toLowerCase();
      return (
        host.endsWith('.tiktokcdn.com') ||
        host.endsWith('.tiktokcdn-eu.com') ||
        host.endsWith('.tiktokcdn-us.com') ||
        host.endsWith('.byteimg.com')
      );
    } catch {
      return false;
    }
  }

  async function resolveTikTokProfileLive(): Promise<{
    displayName: string;
    avatarSourceUrl: string | null;
  }> {
    const now = Date.now();
    if (tiktokProfileCache && now - tiktokProfileCache.fetchedAt < TIKTOK_CACHE_TTL_MS) {
      return {
        displayName: tiktokProfileCache.displayName,
        avatarSourceUrl: tiktokProfileCache.avatarSourceUrl,
      };
    }

    let displayName = TIKTOK_FALLBACK_DISPLAY_NAME;
    let avatarSourceUrl: string | null = null;
    try {
      const resp = await fetch(TIKTOK_PROFILE_URL, {
        method: 'GET',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: AbortSignal.timeout(5000),
      });
      if (resp.ok) {
        const html = await resp.text();
        const nickMatch = html.match(/"nickname":"((?:\\.|[^"\\])+)"/);
        if (nickMatch?.[1]) {
          try {
            const parsedNick = JSON.parse(`"${nickMatch[1]}"`);
            if (typeof parsedNick === 'string' && parsedNick.trim()) {
              displayName = parsedNick.trim();
            }
          } catch {
            // keep fallback display name
          }
        }
        const avatarMatch =
          html.match(/"avatarLarger":"((?:\\.|[^"\\])+)"/) ||
          html.match(/"avatarMedium":"((?:\\.|[^"\\])+)"/);
        if (avatarMatch?.[1]) {
          try {
            const decodedUrl = JSON.parse(`"${avatarMatch[1]}"`);
            if (typeof decodedUrl === 'string' && isAllowedTikTokCdnUrl(decodedUrl)) {
              avatarSourceUrl = decodedUrl;
            }
          } catch {
            avatarSourceUrl = null;
          }
        }
      }
    } catch {
      // Fall back to cached or local verified HD avatar file
    }

    tiktokProfileCache = {
      displayName,
      avatarSourceUrl,
      fetchedAt: now,
    };
    return { displayName, avatarSourceUrl };
  }

  app.get('/api/tiktok/profile', async (_req, res) => {
    const profile = await resolveTikTokProfileLive();
    res.json({
      ok: true,
      username: `@${TIKTOK_HANDLE}`,
      displayName: profile.displayName,
      avatarUrl: '/api/tiktok/avatar',
      profileUrl: TIKTOK_PROFILE_URL,
      source: profile.avatarSourceUrl ? 'live' : 'cached-local',
    });
  });

  app.get('/api/tiktok/avatar', async (_req, res) => {
    const now = Date.now();
    if (
      tiktokAvatarBytesCache &&
      now - tiktokAvatarBytesCache.fetchedAt < TIKTOK_CACHE_TTL_MS
    ) {
      res.setHeader('Content-Type', tiktokAvatarBytesCache.contentType);
      res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(tiktokAvatarBytesCache.buffer);
      return;
    }

    const profile = await resolveTikTokProfileLive();
    if (profile.avatarSourceUrl && isAllowedTikTokCdnUrl(profile.avatarSourceUrl)) {
      try {
        const imgResp = await fetch(profile.avatarSourceUrl, {
          method: 'GET',
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            Referer: 'https://www.tiktok.com/',
          },
          signal: AbortSignal.timeout(5000),
        });
        const ct = String(imgResp.headers.get('content-type') || '').toLowerCase();
        if (
          imgResp.ok &&
          (ct.startsWith('image/jpeg') ||
            ct.startsWith('image/png') ||
            ct.startsWith('image/webp'))
        ) {
          const arrayBuf = await imgResp.arrayBuffer();
          if (arrayBuf.byteLength > 0 && arrayBuf.byteLength <= 2 * 1024 * 1024) {
            const buffer = Buffer.from(arrayBuf);
            const cleanType = ct.split(';')[0].trim();
            tiktokAvatarBytesCache = { buffer, contentType: cleanType, fetchedAt: now };
            res.setHeader('Content-Type', cleanType);
            res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.send(buffer);
            return;
          }
        }
      } catch {
        // fall through to local verified HD avatar file
      }
    }

    if (fs.existsSync(TIKTOK_LOCAL_FALLBACK_AVATAR)) {
      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.sendFile(TIKTOK_LOCAL_FALLBACK_AVATAR);
      return;
    }

    res.status(404).end();
  });

  app.get('/api/config/public', optionalAuth, async (req, res) => {
    const [
      ffConfigured,
      activeProvider,
      availableCheckerRegions,
      likesConfig,
      pubgConfigured,
      activePubgProvider,
      verif,
      sys,
      featureFlags,
    ] = await Promise.all([
      isFreeFireApiConfiguredAsync(),
      resolveActiveProviderConfig(),
      getAvailableCheckerRegions(),
      isLikesServiceConfiguredAsync(),
      isPubgApiConfiguredAsync(),
      resolveActivePubgProviderConfig(),
      getVerificationSettings(),
      getSystemSettings(),
      getFeatureFlags(),
    ]);
    const isFlagActive = (flag?: { enabled: boolean; status?: string }) =>
      flag ? flag.enabled !== false && (!flag.status || flag.status === 'active') : true;
    const ffUiEnabled = sys.freeFireEnabled && isFlagActive(featureFlags.freefire_ui);
    const pubgUiEnabled = sys.pubgEnabled && isFlagActive(featureFlags.pubg_ui);
    const dnaEnabled = sys.dnaEnabled && isFlagActive(featureFlags.dna_card);
    const aiEnabled = sys.aiEnabled && isFlagActive(featureFlags.ai_assistant);
    const complaintsEnabled = sys.complaintsEnabled && isFlagActive(featureFlags.complaints);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.json({
      platformMode: 'dual_checker',
      turnstileMode: 'cloudflare',
      turnstileSiteKey: getTurnstileSiteKey(),
      turnstileConfigured: isTurnstileConfigured(),
      turnstileTestKeyDetected: hasTurnstileTestKeyConfigured(),
      supabaseEnabled: isSupabaseConfigured(),
      freeFireApiConfigured: ffConfigured,
      activeProviderName: req.adminAccess ? activeProvider.name : null,
      activeCheckerRegions:
        availableCheckerRegions.length > 0
          ? availableCheckerRegions
          : NFTOKEN_CONFIRMED_CHECKER_REGIONS,
      likesApiConfigured: likesConfig.configured,
      likesProviderName: req.adminAccess ? likesConfig.providerName : null,
      likesSupportedRegions: likesConfig.supportedRegions,
      likesSupportedCounts: [...ALLOWED_LIKES_COUNTS],
      pubgApiConfigured: pubgConfigured,
      pubgActiveProviderName: req.adminAccess ? (activePubgProvider?.name ?? null) : null,
      pubgSupportedRegions:
        Array.isArray(activePubgProvider?.supportedRegions) &&
        activePubgProvider.supportedRegions.length > 0
          ? activePubgProvider.supportedRegions
          : ALL_PUBG_REGIONS,
      googleOAuthConfigured: isGoogleOAuthConfigured(),
      tiktokOAuthConfigured: isTikTokOAuthConfigured(),
      aiAssistantConfigured: isAiAssistantConfigured(),
      humanVerificationEnabled: verif.enabled,
      maintenanceMode: sys.maintenanceMode,
      firebaseAuthEnabled: isFirebaseAuthConfigured(),
      firebaseProjectId: getFirebaseProjectId() || null,
      pushNotificationsEnabled: getPublicPushConfig().vapidConfigured && getPublicPushConfig().fcmServerConfigured,
      pushVapidConfigured: getPublicPushConfig().vapidConfigured,
      freeFireEnabled: ffUiEnabled,
      pubgEnabled: pubgUiEnabled,
      dnaEnabled,
      aiEnabled,
      complaintsEnabled,
      musicEnabled: false,
      defaultMusicTrack: sys.defaultMusicTrack,
      defaultMusicVolume: sys.defaultMusicVolume,
      featureFlags,
    });
  });

  function sanitizeProfileForClient<T extends object>(
    profile: T | undefined,
    isAdmin: boolean
  ): T | undefined {
    if (!profile || isAdmin) return profile;
    const cloned = { ...profile } as Record<string, unknown>;
    delete cloned.providerName;
    delete cloned.providerId;
    delete cloned.providerSource;
    delete cloned.source;
    delete cloned.primarySource;
    delete cloned.sources;
    delete cloned.usedFallback;
    delete cloned.supplementarySourcesUsed;
    delete cloned.supplementaryEnriched;
    delete cloned.fieldSources;
    delete cloned.providerDiagnostics;
    delete cloned.rawProviderResponse;
    for (const key of ['equippedItems', 'emotes', 'arrivalAnimations']) {
      if (Array.isArray(cloned[key])) {
        cloned[key] = (cloned[key] as Array<Record<string, unknown>>).map((item) => {
          if (!item || typeof item !== 'object') return item;
          const rest = { ...item };
          delete rest.source;
          return rest;
        });
      }
    }
    return cloned as T;
  }

  function sanitizeDiagnosticsForClient(
    diag: LookupProviderDiagnostics | undefined,
    isAdmin: boolean
  ): LookupProviderDiagnostics | undefined {
    if (!diag) return undefined;
    if (!isAdmin) return undefined;
    return diag;
  }

  function sanitizeErrorMessageForClient(
    msg: string | undefined,
    isAdmin: boolean
  ): string | undefined {
    if (!msg || isAdmin) return msg;
    const cleaned = msg
      .replace(/https?:\/\/[^\s)]+/gi, '[service]')
      .replace(
        /\b(AuraFFX|DevYasinX|MobileVerso|NexFF|NFTOKEN|Supplementary(?:\s+Provider)?|generic-provider|GameSkinbo|Jinix6|ansh-ff-api|free-ff-api)\b/gi,
        'KRYPTON'
      )
      .replace(/\s*\([^)]*(?:AuraFFX|DevYasinX|MobileVerso|NexFF|NFTOKEN|Supplementary|GameSkinbo|→|،)[^)]*\)/gi, '')
      .replace(/(بجميع مزوّدي الفحص|جميع مزوّدي الفحص|من المزوّدات المتاحة|مزوّد الإعجابات)\s*\([^)]*\)/g, '$1')
      .replace(/مزوّدات [^()]*\(TIMEOUT\)/g, 'الخادم (TIMEOUT)')
      .trim();
    return cleaned || 'تعذر الحصول على بيانات الحساب حالياً، يرجى المحاولة لاحقاً.';
  }

  app.get('/api/content/public', async (_req, res) => {
    const [
      gallery,
      faqs,
      avatarPresets,
      bannerPresets,
      profileSettings,
      websiteContent,
      verification,
      system,
      featureFlags,
    ] = await Promise.all([
      getCmsGallery(),
      getCmsFaqs(),
      getAvatarPresets(),
      getBannerPresets(),
      getProfileSettings(),
      getWebsiteContent(),
      getVerificationSettings(),
      getSystemSettings(),
      getFeatureFlags(),
    ]);
    const isMaintenanceActive = system.maintenanceMode === true;
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.json({
      gallery: gallery.filter((g) => g.active !== false),
      faqs: faqs.filter((f) => f.active !== false),
      avatarPresets: avatarPresets.filter((p) => p.active !== false),
      bannerPresets: bannerPresets.filter((b) => b.active !== false),
      profileSettings,
      websiteContent,
      verification,
      system: {
        ...system,
        freeFireEnabled:
          system.freeFireEnabled &&
          (featureFlags.freefire_ui?.enabled ?? true) &&
          (!featureFlags.freefire_ui?.status || featureFlags.freefire_ui.status === 'active'),
        pubgEnabled:
          system.pubgEnabled &&
          (featureFlags.pubg_ui?.enabled ?? true) &&
          (!featureFlags.pubg_ui?.status || featureFlags.pubg_ui.status === 'active'),
        dnaEnabled:
          system.dnaEnabled &&
          (featureFlags.dna_card?.enabled ?? true) &&
          (!featureFlags.dna_card?.status || featureFlags.dna_card.status === 'active'),
        aiEnabled:
          system.aiEnabled &&
          (featureFlags.ai_assistant?.enabled ?? true) &&
          (!featureFlags.ai_assistant?.status || featureFlags.ai_assistant.status === 'active'),
        complaintsEnabled:
          system.complaintsEnabled &&
          (featureFlags.complaints?.enabled ?? true) &&
          (!featureFlags.complaints?.status || featureFlags.complaints.status === 'active'),
        maintenanceMode: isMaintenanceActive,
        maintenanceMessage: isMaintenanceActive ? system.maintenanceMessage : '',
        musicEnabled: false,
      },
      featureFlags,
    });
  });

  app.get('/api/studio/bios', studioBiosLimiter, async (req, res) => {
    try {
      const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
      const langFilter =
        req.query.lang === 'ar' || req.query.lang === 'en' ? req.query.lang : 'all';
      const allowedCategories = new Set(['pro', 'clan', 'luxury', 'short', 'esports']);
      const categoryFilter =
        typeof req.query.category === 'string' && allowedCategories.has(req.query.category)
          ? req.query.category
          : 'all';
      const allowedSources = new Set(['pal-stu', 'freefirestylecode', 'github-ffbio']);
      const sourceFilter =
        typeof req.query.source === 'string' && allowedSources.has(req.query.source)
          ? req.query.source
          : 'all';

      if (isSupabaseConfigured()) {
        const storedSources = await getAppSettingFromSupabase<Partial<Record<ExternalBioSourceId, boolean>> | null>(
          'studio_bio_sources',
          null
        ).catch(() => null);
        if (storedSources) {
          hydrateExternalBioEnabledMap(storedSources);
        }
      }

      const payload = await fetchExternalBios({ forceRefresh });
      const items = payload.items
        .filter((item) => {
          if (langFilter !== 'all' && item.lang !== langFilter) return false;
          if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
          if (sourceFilter !== 'all' && item.sourceId !== sourceFilter) return false;
          return true;
        })
        .map((item) => ({
          ...item,
          sourceName: '',
          sourceUrl: '',
        }));

      res.setHeader(
        'Cache-Control',
        forceRefresh ? 'no-store' : 'public, max-age=180, stale-while-revalidate=600'
      );
      res.json({
        items,
        totalAvailable: payload.items.length,
        fetchedAt: payload.fetchedAt,
        cached: payload.cached,
        stale: payload.stale,
      });
    } catch {
      res.status(502).json({
        error: 'Failed to load bio library.',
        items: [],
        totalAvailable: 0,
      });
    }
  });

  app.get('/api/admin/studio/bios', requirePermission('features'), async (req, res) => {
    try {
      if (isSupabaseConfigured()) {
        const storedSources = await getAppSettingFromSupabase<Partial<Record<ExternalBioSourceId, boolean>> | null>(
          'studio_bio_sources',
          null
        ).catch(() => null);
        if (storedSources) {
          hydrateExternalBioEnabledMap(storedSources);
        }
      }
      const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
      if (forceRefresh) {
        await fetchExternalBios({ forceRefresh: true });
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json(getExternalBioAdminSources());
    } catch {
      res.status(500).json({ error: 'تعذّر جلب حالة مصادر البايوهات.' });
    }
  });

  app.patch('/api/admin/studio/bios/:id', requirePermission('features'), async (req, res) => {
    const allowedIds = new Set<ExternalBioSourceId>(['pal-stu', 'freefirestylecode', 'github-ffbio']);
    const rawId = String(req.params.id || '') as ExternalBioSourceId;
    if (!allowedIds.has(rawId)) {
      res.status(400).json({ error: 'معرّف المصدر غير صالح.' });
      return;
    }
    if (typeof req.body?.enabled !== 'boolean') {
      res.status(400).json({ error: 'قيمة التفعيل يجب أن تكون boolean (true/false).' });
      return;
    }
    const enabled = req.body.enabled;
    await withAppSettingLock('studio_bio_sources', async () => {
      if (isSupabaseConfigured()) {
        const merged = await mergeAppSettingKeyInSupabase<boolean>(
          'studio_bio_sources',
          rawId,
          enabled
        ).catch(() => null);
        if (merged?.ok && merged.value) {
          hydrateExternalBioEnabledMap(merged.value as Partial<Record<ExternalBioSourceId, boolean>>);
        } else {
          setExternalBioSourceEnabled(rawId, enabled);
        }
      } else {
        setExternalBioSourceEnabled(rawId, enabled);
      }
    });
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: enabled ? 'BIO_SOURCE_ENABLED' : 'BIO_SOURCE_DISABLED',
      targetType: 'studio_bio_source',
      targetId: rawId,
      details: { enabled },
      ipAddress: getClientIp(req),
    });
    res.json(getExternalBioAdminSources());
  });

  // --------------------------------------------------
  // FREE FIRE LIKES SERVICE & ASSET/CHECKER ENDPOINTS
  // --------------------------------------------------

  app.post('/api/freefire/likes', likesIpLimiter, requireAuth, likesLimiter, async (req, res) => {
    const isAdminReq = Boolean(req.adminAccess);
    const sys = await getSystemSettings();
    if (sys.maintenanceMode && !isAdminReq) {
      res.status(503).json({
        error: sys.maintenanceMessage || 'المنصة في وضع الصيانة المجدولة حالياً.',
        maintenanceMode: true,
      });
      return;
    }
    const gate = await checkFeatureGate(['freefire_ui', 'freefire_likes'], isAdminReq);
    if (!gate.allowed) {
      res.status(gate.status).json({
        error: gate.error,
        featureDisabled: true,
        featureId: gate.featureId,
        alertTitle: gate.alertTitle,
        alertMessage: gate.alertMessage,
      });
      return;
    }
    if (!sys.freeFireEnabled && !isAdminReq) {
      res.status(503).json({
        error: 'خدمة زيادة إعجابات Free Fire متوقفة مؤقتاً من قبل الإدارة.',
        featureDisabled: true,
        featureId: 'freefire_likes',
        alertTitle: 'غير متوفر حالياً',
        alertMessage: 'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.',
      });
      return;
    }

    const parsed = FreeFireLikesOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'تحقق من معرّف اللاعب (UID من 6 إلى 12 رقماً) واختر 25 أو 50 أو 100 إعجاباً فقط.',
      });
      return;
    }

    const wantsProgressStream =
      req.headers['x-krypton-progress'] === '1' ||
      String(req.headers.accept || '').includes('application/x-ndjson');

    const emitEvent = (payload: Record<string, unknown>) => {
      if (!wantsProgressStream || res.writableEnded) return;
      res.write(`${JSON.stringify(payload)}\n`);
    };

    if (wantsProgressStream) {
      res.status(200);
      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      emitEvent({ type: 'progress', stage: 'connecting', percent: 15 });
    }

    const outcome = await submitFreeFireLikesOrder({
      uid: parsed.data.uid,
      count: parsed.data.count,
      region: parsed.data.region,
      userId: req.userRecord?.id ?? null,
      idempotencyKey: parsed.data.idempotencyKey,
      onProgress: (stage, percent) => {
        emitEvent({ type: 'progress', stage, percent });
      },
    });

    if (!outcome.ok) {
      void recordClientActivity(req, {
        userId: req.userRecord?.id ?? null,
        userEmail: req.userRecord?.email ?? null,
        action: 'api_error',
        status: 'error',
        detail: `Free Fire likes failed for UID ${parsed.data.uid} (${outcome.status})`,
        skipExternalGeo: true,
      });
      const sanitizedError = sanitizeErrorMessageForClient(outcome.error, Boolean(req.adminAccess));
      if (wantsProgressStream) {
        emitEvent({
          type: 'error',
          status: outcome.status,
          error: sanitizedError,
          retryAfterSec: outcome.retryAfterSec,
          diagnosticDetail: req.adminAccess ? outcome.diagnosticDetail : undefined,
        });
        res.end();
        return;
      }
      if (outcome.retryAfterSec) {
        res.setHeader('Retry-After', String(outcome.retryAfterSec));
      }
      res.status(outcome.status).json({
        ok: false,
        error: sanitizedError,
        retryAfterSec: outcome.retryAfterSec,
        diagnosticDetail: req.adminAccess ? outcome.diagnosticDetail : undefined,
      });
      return;
    }

    const sanitizedResult = outcome.result
      ? {
          ...outcome.result,
          providerName: req.adminAccess ? outcome.result.providerName : undefined,
        }
      : undefined;

    if (wantsProgressStream) {
      emitEvent({
        type: 'result',
        stage: 'completed',
        percent: 100,
        result: sanitizedResult,
      });
      res.end();
      return;
    }

    void recordClientActivity(req, {
      userId: req.userRecord?.id ?? null,
      userEmail: req.userRecord?.email ?? null,
      action: 'freefire_likes',
      status: 'success',
      detail: `Free Fire likes submitted for UID ${parsed.data.uid} (count=${parsed.data.count})`,
      skipExternalGeo: true,
    });

    res.json({ ok: true, result: sanitizedResult });
  });

  app.get('/api/info', checkerIpLimiter, requireAuth, checkerLimiter, async (req, res) => {
    const isAdminReq = Boolean(req.adminAccess);
    const sys = await getSystemSettings();
    if (sys.maintenanceMode && !isAdminReq) {
      res.status(503).json({
        ok: false,
        errorCode: 'PROVIDER_UNAVAILABLE',
        error: sys.maintenanceMessage || 'المنصة في وضع الصيانة المجدولة حالياً.',
        maintenanceMode: true,
      });
      return;
    }
    const gate = await checkFeatureGate(['freefire_ui', 'freefire_checker'], isAdminReq);
    if (!gate.allowed) {
      res.status(gate.status).json({
        ok: false,
        errorCode: 'PROVIDER_UNAVAILABLE',
        error: gate.error,
        featureDisabled: true,
        featureId: gate.featureId,
        alertTitle: gate.alertTitle,
        alertMessage: gate.alertMessage,
      });
      return;
    }
    if (!sys.freeFireEnabled && !isAdminReq) {
      res.status(503).json({
        ok: false,
        errorCode: 'PROVIDER_UNAVAILABLE',
        error: 'قسم فحص حسابات Free Fire متوقف مؤقتاً من قبل الإدارة.',
        featureDisabled: true,
        featureId: 'freefire_checker',
        alertTitle: 'غير متوفر حالياً',
        alertMessage: 'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.',
      });
      return;
    }

    const rawUid = typeof req.query.uid === 'string' ? req.query.uid.trim() : '';
    const rawRegion =
      typeof req.query.region === 'string' && req.query.region.trim()
        ? req.query.region.trim().toUpperCase()
        : 'AUTO';

    if (!/^\d{6,12}$/.test(rawUid)) {
      res.status(400).json({
        ok: false,
        errorCode: 'INVALID_UID',
        error: 'أدخل معرف Free Fire UID صحيح (6 إلى 12 رقماً).',
        ...(isAdminReq
          ? {
              providerStatus: 'invalid_uid',
              providerDiagnostics: {
                requestedUid: rawUid,
                requestedRegion: rawRegion,
                providerStatus: 'invalid_uid',
                usedFallback: false,
                errorCode: 'INVALID_UID',
                totalAttempts: 0,
                totalLatencyMs: 0,
                attempts: [],
              },
            }
          : {}),
      });
      return;
    }

    const regionParsed = ApiRegionEnum.safeParse(rawRegion);
    if (!regionParsed.success) {
      res.status(400).json({
        ok: false,
        errorCode: 'REGION_UNSUPPORTED',
        error: `المنطقة (${rawRegion}) غير مدعومة. المناطق المدعومة: ${ApiRegionEnum.options.join(', ')}.`,
        ...(isAdminReq
          ? {
              providerStatus: 'region_unsupported',
              providerDiagnostics: {
                requestedUid: rawUid,
                requestedRegion: rawRegion,
                providerStatus: 'region_unsupported',
                usedFallback: false,
                errorCode: 'REGION_UNSUPPORTED',
                totalAttempts: 0,
                totalLatencyMs: 0,
                attempts: [],
              },
            }
          : {}),
      });
      return;
    }

    const result = await unifiedFreeFireLookupService.lookupAccount(rawUid, regionParsed.data, {
      requestPath: '/api/info',
    });
    const isAdmin = Boolean(req.adminAccess);
    if (!result.ok) {
      void recordClientActivity(req, {
        userId: req.userRecord?.id ?? null,
        userEmail: req.userRecord?.email ?? null,
        action: 'api_error',
        status: 'error',
        detail: `Free Fire /api/info failed for UID ${rawUid} [${result.errorCode}]`,
        skipExternalGeo: true,
      });
      const isUserSafeError =
        result.errorCode === 'INVALID_UID' ||
        result.errorCode === 'REGION_UNSUPPORTED' ||
        result.errorCode === 'ACCOUNT_NOT_FOUND';
      res.status(result.status).json({
        ok: false,
        errorCode: result.errorCode,
        error:
          isAdmin || isUserSafeError
            ? sanitizeErrorMessageForClient(result.error, isAdmin)
            : 'تعذر الحصول على بيانات الحساب حالياً، يرجى المحاولة لاحقاً.',
        ...(isAdmin
          ? {
              providerStatus: result.providerStatus,
              httpStatus: result.httpStatus ?? result.status,
              contentType: result.contentType,
              diagnosticDetail: result.diagnosticDetail,
              providerDiagnostics: sanitizeDiagnosticsForClient(result.providerDiagnostics, true),
            }
          : {}),
      });
      return;
    }

    void recordClientActivity(req, {
      userId: req.userRecord?.id ?? null,
      userEmail: req.userRecord?.email ?? null,
      action: 'freefire_check',
      status: 'success',
      detail: `Free Fire /api/info UID ${rawUid} (${regionParsed.data})`,
      skipExternalGeo: true,
    });

    res.json({
      ok: true,
      cached: Boolean(result.cached),
      cachedAt: result.cachedAt,
      profile: sanitizeProfileForClient(result.profile, isAdmin),
      ...(isAdmin
        ? {
            providerStatus: result.providerStatus,
            usedFallback: Boolean(result.usedFallback),
            providerDiagnostics: sanitizeDiagnosticsForClient(result.providerDiagnostics, true),
          }
        : {}),
    });
  });

  // Independent public Free Fire Likes service endpoints
  app.get('/api/likes/status', async (_req, res) => {
    const [likesConfig, sys, flags] = await Promise.all([
      isLikesServiceConfiguredAsync(),
      getSystemSettings(),
      getFeatureFlags(),
    ]);
    const featureEnabled =
      sys.freeFireEnabled &&
      (flags.freefire_ui?.enabled ?? true) &&
      (!flags.freefire_ui?.status || flags.freefire_ui.status === 'active') &&
      (flags.freefire_likes?.enabled ?? true) &&
      (!flags.freefire_likes?.status || flags.freefire_likes.status === 'active');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json({
      enabled: featureEnabled,
      configured: likesConfig.configured,
      supportedRegions: likesConfig.supportedRegions,
      supportedCounts: [...ALLOWED_LIKES_COUNTS],
    });
  });

  app.post('/api/likes/send', likesIpLimiter, requireAuth, likesLimiter, async (req, res) => {
    const isAdminReq = Boolean(req.adminAccess);
    const sys = await getSystemSettings();
    if (sys.maintenanceMode && !isAdminReq) {
      res.status(503).json({
        ok: false,
        error: sys.maintenanceMessage || 'المنصة في وضع الصيانة المجدولة حالياً.',
        maintenanceMode: true,
      });
      return;
    }
    const gate = await checkFeatureGate(['freefire_ui', 'freefire_likes'], isAdminReq);
    if (!gate.allowed) {
      res.status(gate.status).json({
        ok: false,
        error: gate.error,
        featureDisabled: true,
        featureId: gate.featureId,
        alertTitle: gate.alertTitle,
        alertMessage: gate.alertMessage,
      });
      return;
    }
    const parsed = FreeFireLikesOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: 'تحقق من معرّف اللاعب (UID من 6 إلى 12 رقماً) واختر 25 أو 50 أو 100 إعجاباً فقط.',
      });
      return;
    }
    const outcome = await submitFreeFireLikesOrder({
      uid: parsed.data.uid,
      count: parsed.data.count,
      region: parsed.data.region,
      userId: req.userRecord?.id ?? null,
      idempotencyKey: parsed.data.idempotencyKey,
    });
    if (!outcome.ok) {
      if (outcome.retryAfterSec) {
        res.setHeader('Retry-After', String(outcome.retryAfterSec));
      }
      res.status(outcome.status).json({
        ok: false,
        error: sanitizeErrorMessageForClient(outcome.error, isAdminReq),
        retryAfterSec: outcome.retryAfterSec,
      });
      return;
    }
    const safeOrder = isAdminReq
      ? outcome.result
      : { ...outcome.result, providerName: 'KRYPTON' };
    res.json({ ok: true, order: safeOrder });
  });

  const freeFireCooldownMap = new Map<string, number>();
  const FREE_FIRE_COOLDOWN_SECONDS = 30;

  app.post(
    '/api/freefire/check-account',
    checkerIpLimiter,
    (req, res, next) => {
      const parsed = AccountCheckSchema.safeParse(req.body);
      if (!parsed.success) {
        const rawUid = typeof req.body?.uid === 'string' ? req.body.uid.trim() : '';
        const rawRegion =
          typeof req.body?.region === 'string' ? req.body.region.trim().toUpperCase() : 'AUTO';
        const isUidBad = !/^\d{6,12}$/.test(rawUid);
        const errorCode = isUidBad ? 'INVALID_UID' : 'REGION_UNSUPPORTED';
        const providerStatus = isUidBad ? 'invalid_uid' : 'region_unsupported';
        res.status(400).json({
          errorCode,
          error: isUidBad
            ? 'أدخل معرف Free Fire UID صحيح (6 إلى 12 رقماً).'
            : `المنطقة (${rawRegion}) غير مدعومة حالياً.`,
        });
        return;
      }
      next();
    },
    requireAuth,
    checkerLimiter,
    async (req, res) => {
      const isAdminReq = Boolean(req.adminAccess);
      const isSuperAdmin = req.adminAccess?.adminRole === 'super_admin';
      const userId = req.userRecord?.id || req.userRecord?.email;

      const sys = await getSystemSettings();
      if (sys.maintenanceMode && !isAdminReq) {
        res.status(503).json({
          error: sys.maintenanceMessage || 'المنصة في وضع الصيانة المجدولة حالياً.',
          errorCode: 'PROVIDER_UNAVAILABLE',
          maintenanceMode: true,
        });
        return;
      }
      const gate = await checkFeatureGate(['freefire_ui', 'freefire_checker'], isAdminReq);
      if (!gate.allowed) {
        res.status(gate.status).json({
          error: gate.error,
          errorCode: 'PROVIDER_UNAVAILABLE',
          featureDisabled: true,
          featureId: gate.featureId,
          alertTitle: gate.alertTitle,
          alertMessage: gate.alertMessage,
        });
        return;
      }
      if (!sys.freeFireEnabled && !isAdminReq) {
        res.status(503).json({
          error: 'قسم فحص حسابات Free Fire متوقف مؤقتاً من قبل الإدارة.',
          errorCode: 'PROVIDER_UNAVAILABLE',
          featureDisabled: true,
          featureId: 'freefire_checker',
          alertTitle: 'غير متوفر حالياً',
          alertMessage: 'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.',
        });
        return;
      }

      if (userId && !isSuperAdmin) {
        const lastCheck = freeFireCooldownMap.get(userId) || 0;
        const now = Date.now();
        const elapsedSec = Math.floor((now - lastCheck) / 1000);
        if (elapsedSec < FREE_FIRE_COOLDOWN_SECONDS) {
          const retryAfter = FREE_FIRE_COOLDOWN_SECONDS - elapsedSec;
          res.setHeader('Retry-After', String(retryAfter));
          res.status(429).json({
            error: 'يرجى الانتظار قبل إجراء فحص جديد',
            errorCode: 'COOLDOWN_ACTIVE',
            retryAfter,
          });
          return;
        }
        freeFireCooldownMap.set(userId, now);
      }

    const parsed = AccountCheckSchema.safeParse(req.body);
    if (!parsed.success) {
      const rawUid = typeof req.body?.uid === 'string' ? req.body.uid.trim() : '';
      const rawRegion =
        typeof req.body?.region === 'string' ? req.body.region.trim().toUpperCase() : 'AUTO';
      const isUidBad = !/^\d{6,12}$/.test(rawUid);
      const errorCode = isUidBad ? 'INVALID_UID' : 'REGION_UNSUPPORTED';
      const providerStatus = isUidBad ? 'invalid_uid' : 'region_unsupported';
      res.status(400).json({
        errorCode,
        error: isUidBad
          ? 'أدخل معرف Free Fire UID صحيح (6 إلى 12 رقماً).'
          : `المنطقة (${rawRegion}) غير مدعومة حالياً.`,
        ...(isAdminReq
          ? {
              providerStatus,
              providerDiagnostics: {
                requestedUid: rawUid,
                requestedRegion: rawRegion,
                providerStatus,
                usedFallback: false,
                errorCode,
                totalAttempts: 0,
                totalLatencyMs: 0,
                attempts: [],
              },
            }
          : {}),
      });
      return;
    }

    const wantsProgressStream =
      req.headers['x-krypton-progress'] === '1' ||
      String(req.headers.accept || '').includes('application/x-ndjson');

    const emitEvent = (payload: Record<string, unknown>) => {
      if (!wantsProgressStream || res.writableEnded) return;
      res.write(`${JSON.stringify(payload)}\n`);
    };

    if (wantsProgressStream) {
      res.status(200);
      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      emitEvent({ type: 'progress', stage: 'connecting', percent: 25 });
    }

    const { uid, region } = parsed.data;
    const result = await unifiedFreeFireLookupService.lookupAccount(uid, region, {
      requestPath: '/api/freefire/check-account',
      onProgress: (stage) => {
        emitEvent({
          type: 'progress',
          stage,
          percent: stage === 'fetching' ? 55 : 85,
        });
      },
      onPartialResult: wantsProgressStream
        ? (ev) => {
            emitEvent({
              type: 'partial',
              stage: 'processing',
              percent: ev.isInitial ? 72 : 88,
              isInitial: ev.isInitial,
              profile: sanitizeProfileForClient(ev.profile, isAdminReq),
              ...(isAdminReq
                ? {
                    confidenceScore: ev.confidenceScore,
                    confidenceLevel: ev.confidenceLevel,
                  }
                : {}),
            });
          }
        : undefined,
    });

    const logEntry: AccountCheckLog = {
      id: crypto.randomUUID(),
      userId: req.userRecord?.id ?? null,
      uid,
      region,
      nickname: result.ok ? result.profile.nickname : 'Lookup Failed',
      level: result.ok ? result.profile.level ?? 0 : 0,
      success: result.ok,
      errorMessage: result.ok ? undefined : `[${result.errorCode}] ${result.error}`,
      checkedAt: new Date().toISOString(),
    };

    if (isSupabaseConfigured()) {
      await persistCheckLogToSupabase(logEntry).catch(() => {});
    } else {
      const db = getDb();
      db.checkLogs.unshift(logEntry);
      if (db.checkLogs.length > 500) db.checkLogs.length = 500;
      saveDb();
    }

    void recordClientActivity(req, {
      userId: req.userRecord?.id ?? null,
      userEmail: req.userRecord?.email ?? null,
      action: result.ok ? 'freefire_check' : 'api_error',
      status: result.ok ? 'success' : 'error',
      detail: result.ok
        ? `Free Fire UID ${uid} (${region}) checked`
        : `Free Fire UID ${uid} (${region}) failed [${result.errorCode}]`,
      skipExternalGeo: true,
    });

    const isAdmin = Boolean(req.adminAccess);

    if (!result.ok) {
      const genericFailMessage = 'تعذر الحصول على بيانات الحساب حالياً، يرجى المحاولة لاحقاً.';
      const sanitizedError = isAdmin
        ? result.error
        : result.errorCode === 'INVALID_UID' ||
          result.errorCode === 'REGION_UNSUPPORTED' ||
          result.errorCode === 'ACCOUNT_NOT_FOUND'
        ? sanitizeErrorMessageForClient(result.error, false)
        : genericFailMessage;
      const sanitizedDiagnostics = sanitizeDiagnosticsForClient(result.providerDiagnostics, isAdmin);
      if (wantsProgressStream) {
        emitEvent({
          type: 'error',
          status: result.status,
          error: sanitizedError,
          errorCode: result.errorCode,
          ...(isAdmin ? { providerStatus: result.providerStatus, providerDiagnostics: sanitizedDiagnostics, httpStatus: result.httpStatus ?? result.status, contentType: result.contentType } : {}),
        });
        res.end();
        return;
      }
      res.status(result.status).json({
        error: sanitizedError,
        errorCode: result.errorCode,
        ...(isAdmin ? { providerStatus: result.providerStatus, providerDiagnostics: sanitizedDiagnostics, httpStatus: result.httpStatus ?? result.status, contentType: result.contentType } : {}),
      });
      return;
    }

    const sanitizedProfile = sanitizeProfileForClient(result.profile, isAdmin);
    const sanitizedDiagnostics = sanitizeDiagnosticsForClient(result.providerDiagnostics, isAdmin);

    if (wantsProgressStream) {
      emitEvent({
        type: 'result',
        stage: 'completed',
        percent: 100,
        cached: Boolean(result.cached),
        cachedAt: result.cachedAt,
        profile: sanitizedProfile,
        ...(isAdmin ? { providerStatus: result.providerStatus, providerDiagnostics: sanitizedDiagnostics } : {}),
      });
      res.end();
      return;
    }

    res.json({
      profile: sanitizedProfile,
      cached: Boolean(result.cached),
      cachedAt: result.cachedAt,
      ...(isAdmin ? { providerStatus: result.providerStatus, usedFallback: Boolean(result.usedFallback), providerDiagnostics: sanitizedDiagnostics } : {}),
    });
  });

  app.get('/api/freefire/check-history', requireAuth, async (req, res) => {
    const userId = req.userRecord?.id;
    if (!userId) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const rawLimit = Number(req.query.limit ?? 20);
    const limit = Number.isFinite(rawLimit)
      ? Math.min(Math.max(Math.floor(rawLimit), 1), 30)
      : 20;

    if (isSupabaseConfigured()) {
      const logs = await listUserCheckLogsFromSupabase(userId, limit).catch(() => []);
      res.json({ logs });
      return;
    }

    const db = getDb();
    const logs = db.checkLogs
      .filter((entry) => entry.userId === userId)
      .slice(0, limit);
    res.json({ logs });
  });

  app.get('/api/freefire/image', imageIpLimiter, requireAuth, imageUserLimiter, async (req, res) => {
    const kindParam = typeof req.query.kind === 'string' ? req.query.kind : undefined;
    const kind = kindParam === 'avatar' || kindParam === 'banner' ? kindParam : undefined;
    const uid =
      typeof req.query.uid === 'string' && /^\d{6,12}$/.test(req.query.uid)
        ? req.query.uid
        : undefined;
    const regionParam =
      typeof req.query.region === 'string'
        ? req.query.region.trim().toUpperCase()
        : undefined;
    const regionParse = ApiRegionEnum.safeParse(regionParam);
    const region = regionParse.success ? regionParse.data : undefined;

    if (!kind || !uid) {
      res.status(400).json({ error: 'Invalid image request parameters.' });
      return;
    }

    const img = await unifiedFreeFireLookupService.fetchImage({ kind, uid, region });
    if (!img.ok) {
      res.status(img.status).json({ error: img.error });
      return;
    }

    res.setHeader('Content-Type', img.contentType);
    res.setHeader('Cache-Control', img.cacheControl || 'public, max-age=1800');
    res.send(img.buffer);
  });

  // --------------------------------------------------
  // PUBG MOBILE ACCOUNT CHECKER (STRICTLY ISOLATED FROM FREE FIRE)
  // --------------------------------------------------

  app.post('/api/pubg/check-account', pubgCheckerIpLimiter, requireAuth, pubgCheckerLimiter, async (req, res) => {
    const isAdminReq = Boolean(req.adminAccess);
    const sys = await getSystemSettings();
    if (sys.maintenanceMode && !isAdminReq) {
      res.status(503).json({
        error: sys.maintenanceMessage || 'المنصة في وضع الصيانة المجدولة حالياً.',
        maintenanceMode: true,
      });
      return;
    }
    const gate = await checkFeatureGate(['pubg_ui', 'pubg_checker'], isAdminReq);
    if (!gate.allowed) {
      res.status(gate.status).json({
        error: gate.error,
        featureDisabled: true,
        featureId: gate.featureId,
        alertTitle: gate.alertTitle,
        alertMessage: gate.alertMessage,
      });
      return;
    }
    if (!sys.pubgEnabled && !isAdminReq) {
      res.status(503).json({
        error: 'قسم فحص حسابات PUBG Mobile متوقف مؤقتاً من قبل الإدارة.',
        featureDisabled: true,
        featureId: 'pubg_checker',
        alertTitle: 'غير متوفر حالياً',
        alertMessage: 'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.',
      });
      return;
    }

    const parsed = PubgAccountCheckSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'أدخل معرف PUBG Mobile Player ID صحيح (5 إلى 15 رقماً).',
      });
      return;
    }

    const wantsProgressStream =
      req.headers['x-krypton-progress'] === '1' ||
      String(req.headers.accept || '').includes('application/x-ndjson');

    const emitEvent = (payload: Record<string, unknown>) => {
      if (!wantsProgressStream || res.writableEnded) return;
      res.write(`${JSON.stringify(payload)}\n`);
    };

    if (wantsProgressStream) {
      res.status(200);
      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      emitEvent({ type: 'progress', stage: 'connecting', percent: 25 });
    }

    const { uid, region } = parsed.data;
    const result = await lookupPubgAccount(uid, region as PubgRegionCode, {
      onProgress: (stage) => {
        emitEvent({
          type: 'progress',
          stage,
          percent: stage === 'fetching' ? 55 : 85,
        });
      },
      onPartialResult: wantsProgressStream
        ? (ev) => {
            emitEvent({
              type: 'partial',
              stage: 'processing',
              percent: ev.isInitial ? 72 : 88,
              isInitial: ev.isInitial,
              profile: sanitizeProfileForClient(ev.profile, isAdminReq),
              ...(isAdminReq
                ? {
                    confidenceScore: ev.confidenceScore,
                    confidenceLevel: ev.confidenceLevel,
                  }
                : {}),
            });
          }
        : undefined,
    });

    const logEntry: PubgCheckLog = {
      id: crypto.randomUUID(),
      game: 'pubg',
      userId: req.userRecord?.id ?? null,
      uid,
      region: (result.ok && result.profile.region ? result.profile.region : region) as string,
      nickname: result.ok ? result.profile.nickname || 'Unknown' : 'Lookup Failed',
      level: result.ok ? result.profile.level ?? 0 : 0,
      providerId: result.providerId ?? null,
      providerName: result.ok ? result.profile.providerName ?? null : result.providerName ?? null,
      success: result.ok,
      errorMessage: result.ok ? undefined : result.error,
      checkedAt: new Date().toISOString(),
    };

    if (isSupabaseConfigured()) {
      await persistPubgCheckLogToSupabase(logEntry).catch(() => {});
    } else {
      const db = getDb();
      db.pubgCheckLogs.unshift(logEntry);
      if (db.pubgCheckLogs.length > 500) db.pubgCheckLogs.length = 500;
      saveDb();
    }

    void recordClientActivity(req, {
      userId: req.userRecord?.id ?? null,
      userEmail: req.userRecord?.email ?? null,
      action: result.ok ? 'pubg_check' : 'api_error',
      status: result.ok ? 'success' : 'error',
      detail: result.ok
        ? `PUBG UID ${uid} (${region}) checked`
        : `PUBG UID ${uid} (${region}) failed (${result.status})`,
      skipExternalGeo: true,
    });

    const isAdmin = Boolean(req.adminAccess);

    if (!result.ok) {
      const sanitizedError = sanitizeErrorMessageForClient(result.error, isAdmin);
      if (wantsProgressStream) {
        emitEvent({
          type: 'error',
          status: result.status,
          error: sanitizedError,
          ...(isAdmin
            ? {
                httpStatus: result.httpStatus ?? result.status,
                contentType: result.contentType,
              }
            : {}),
        });
        res.end();
        return;
      }
      res.status(result.status).json({
        error: sanitizedError,
        ...(isAdmin
          ? {
              httpStatus: result.httpStatus ?? result.status,
              contentType: result.contentType,
            }
          : {}),
      });
      return;
    }

    const sanitizedProfile = sanitizeProfileForClient(result.profile, isAdmin);

    if (wantsProgressStream) {
      emitEvent({
        type: 'result',
        stage: 'completed',
        percent: 100,
        profile: sanitizedProfile,
      });
      res.end();
      return;
    }

    res.json({ profile: sanitizedProfile });
  });

  // --------------------------------------------------
  // KRYPTON DNA CARDS (FREE)
  // --------------------------------------------------

  app.get('/api/dna/cards', requireAuth, async (req, res) => {
    if (!req.userRecord) {
      res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
      return;
    }
    const cards = await getUserDnaCards(req.userRecord.id);
    res.json({ cards });
  });

  app.post('/api/dna/claim', requireAuth, dnaClaimLimiter, async (req, res) => {
    if (!req.userRecord) {
      res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
      return;
    }
    if (rejectClientRoleOverride(req, res)) return;

    const isAdminReq = Boolean(req.adminAccess);
    const sys = await getSystemSettings();
    if (sys.maintenanceMode && !isAdminReq) {
      res.status(503).json({
        error: sys.maintenanceMessage || 'المنصة في وضع الصيانة المجدولة حالياً.',
        maintenanceMode: true,
      });
      return;
    }
    const gate = await checkFeatureGate(['dna_card'], isAdminReq);
    if (!gate.allowed) {
      res.status(gate.status).json({
        error: gate.error,
        featureDisabled: true,
        featureId: gate.featureId,
        alertTitle: gate.alertTitle,
        alertMessage: gate.alertMessage,
      });
      return;
    }
    if (!sys.dnaEnabled && !isAdminReq) {
      res.status(503).json({
        error: 'قسم بطاقات KRYPTON DNA متوقف مؤقتاً من قبل الإدارة.',
        featureDisabled: true,
        featureId: 'dna_card',
        alertTitle: 'غير متوفر حالياً',
        alertMessage: 'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.',
      });
      return;
    }

    const sec = await getSecuritySettings();
    if (sec.requireVerifiedEmailForActions && !req.userRecord.emailVerified) {
      res.status(403).json({
        error: 'يتطلب إنشاء بطاقة DNA حساباً مؤكداً بالبريد الإلكتروني.',
      });
      return;
    }

    const parsed = ClaimDnaCardSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'بيانات بطاقة KRYPTON DNA غير مكتملة.' });
      return;
    }

    if (parsed.data.game === 'freefire' && !sys.freeFireEnabled && !req.adminAccess) {
      res.status(503).json({ error: 'قسم Free Fire متوقف مؤقتاً من قبل الإدارة.' });
      return;
    }
    if (parsed.data.game === 'pubg' && !sys.pubgEnabled && !req.adminAccess) {
      res.status(503).json({ error: 'قسم PUBG Mobile متوقف مؤقتاً من قبل الإدارة.' });
      return;
    }

    const result = await claimDnaCard({
      userId: req.userRecord.id,
      userEmail: req.userRecord.email,
      game: parsed.data.game,
      uid: parsed.data.uid,
      nickname: parsed.data.nickname,
      region: parsed.data.region,
      level: parsed.data.level ?? null,
      rank: parsed.data.rank ?? null,
      guildOrClan: parsed.data.guildOrClan ?? null,
      idempotencyKey: parsed.data.idempotencyKey,
      profileSnapshot: parsed.data.profileSnapshot,
    });

    if (!result.ok) {
      res.status(result.status ?? 400).json({
        error: result.error,
      });
      return;
    }

    res.status(result.idempotentReplay ? 200 : 201).json({
      ok: true,
      idempotentReplay: Boolean(result.idempotentReplay),
      card: result.card,
    });
  });

  app.get('/api/avatars/presets', async (_req, res) => {
    const avatars = await getAvatarPresets();
    res.json({ avatars: avatars.filter((a) => a.active !== false) });
  });

  app.get('/api/avatars/library', async (_req, res) => {
    const [avatars, banners, profileSettings] = await Promise.all([
      getAvatarPresets(),
      getBannerPresets(),
      getProfileSettings(),
    ]);
    res.json({
      avatars: avatars.filter((a) => a.active !== false),
      banners: banners.filter((b) => b.active !== false),
      profileSettings,
    });
  });

  app.get('/api/avatars/:fileName', async (req, res) => {
    const fileName = String(req.params.fileName || '').trim();
    if (!/^[a-zA-Z0-9._-]+$/.test(fileName) || fileName.includes('..')) {
      res.status(400).json({ error: 'Invalid avatar filename.' });
      return;
    }

    const ext = path.extname(fileName).toLowerCase();
    const mimeMap: Record<string, string> = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
    };
    const contentType = mimeMap[ext];
    if (!contentType) {
      res.status(400).json({ error: 'Unsupported avatar file type.' });
      return;
    }

    const sendImageBuffer = (buf: Buffer) => {
      const etag = `"${crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16)}"`;
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', 'inline');
      res.setHeader('Content-Type', contentType);
      res.setHeader('ETag', etag);
      res.setHeader('Cache-Control', 'public, max-age=3600, must-revalidate');
      if (req.headers['if-none-match'] === etag) {
        res.status(304).end();
        return;
      }
      res.send(buf);
    };

    try {
      const avatarsDir = path.resolve(getAvatarsDir());
      const targetPath = path.resolve(avatarsDir, fileName);
      if (targetPath.startsWith(avatarsDir + path.sep) && fs.existsSync(targetPath)) {
        const buf = fs.readFileSync(targetPath);
        sendImageBuffer(buf);
        return;
      }
    } catch {
      // Fall through to Supabase Storage on read-only serverless runtimes
    }

    if (isSupabaseConfigured()) {
      const downloaded = await downloadAvatarFromSupabaseStorage(fileName);
      if (downloaded) {
        sendImageBuffer(downloaded.buffer);
        return;
      }
    }

    res.status(404).json({ error: 'Avatar image not found.' });
  });

  // --------------------------------------------------
  // AUTHENTICATION & OAUTH
  // --------------------------------------------------

  app.post('/api/auth/firebase/precheck', authLimiter, async (req, res) => {
    if (rejectClientRoleOverride(req, res)) return;
    const parsed = FirebasePrecheckSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'يرجى التحقق من صحة البيانات المدخلة.',
      });
      return;
    }

    const { action, email, acceptTerms, turnstileToken, challengeProof, lang } = parsed.data;

    if (action === 'register') {
      await new Promise<void>((resolve, reject) => {
        void registerLimiter(req, res, (err) => (err ? reject(err) : resolve()));
      });
      if (res.headersSent) return;
      const sys = await getSystemSettings();
      if (sys.maintenanceMode) {
        res.status(503).json({ error: sys.maintenanceMessage || 'التسجيل متوقف مؤقتاً للصيانة.' });
        return;
      }
      if (!sys.registrationEnabled) {
        res.status(403).json({ error: 'التسجيل مغلق مؤقتاً من قبل الإدارة.' });
        return;
      }
      if (!acceptTerms) {
        res.status(400).json({ error: 'يجب الموافقة على الشروط والأحكام لإنشاء الحساب.' });
        return;
      }
      if (email) {
        const emailNorm = email.trim().toLowerCase();
        let existing: StoredUserRecord | null = null;
        if (isSupabaseConfigured()) {
          const lookup = await lookupUserByEmailInSupabase(emailNorm);
          if (!lookup.ok) {
            respondSupabaseUserError(
              res,
              lookup,
              'تعذّر الاتصال بقاعدة البيانات للتحقق من البريد الإلكتروني. يرجى المحاولة بعد قليل.'
            );
            return;
          }
          existing = lookup.user;
        } else {
          existing = getDb().users.find((u) => u.email.toLowerCase() === emailNorm) ?? null;
        }
        if (existing) {
          const banState = await isAccountVpnBanned(existing.id, { bypassCache: true }).catch(() => ({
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
              banReason: banState.record?.banReason || null,
              bannedAt: banState.record?.bannedAt || null,
              vpnStrikes: banState.record?.strikes ?? 0,
            });
            return;
          }
          if (existing.status === 'suspended') {
            res.status(403).json({ error: 'تم تعليق هذا الحساب مؤقتاً من قبل الإدارة.' });
            return;
          }
          if (existing.emailVerified) {
            res.status(409).json({ error: 'يوجد حساب مسجّل بهذا البريد الإلكتروني مسبقاً.' });
            return;
          }
        }
      }
    }

    const verif = await getVerificationSettings();
    const shouldVerifyCaptcha =
      verif.enabled &&
      ((action === 'register' && verif.requireOnRegister) ||
        (action === 'login' && verif.requireOnLogin) ||
        (action === 'forgot_password' && verif.requireOnForgotPassword));

    if (shouldVerifyCaptcha) {
      const captchaCheck = await verifyHumanCaptcha({
        req,
        turnstileToken,
        challengeProof,
        remoteIp: getClientIp(req),
        expectedAction: action,
        lang,
      });
      if (!captchaCheck.ok) {
        res.status(captchaCheck.status ?? 403).json({ error: captchaCheck.error });
        return;
      }
    }

    const precheckToken =
      action === 'login' && email ? createLoginPrecheckToken(email) : undefined;
    res.json({ ok: true, ...(precheckToken ? { precheckToken } : {}) });
  });

  app.post('/api/auth/firebase/session', authLimiter, async (req, res) => {
    try {
      if (rejectClientRoleOverride(req, res)) return;

      if (!isFirebaseAuthConfigured()) {
        res.status(503).json({ error: 'خدمة مصادقة Firebase غير مضبوطة على الخادم.' });
        return;
      }

      const parsed = FirebaseSessionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'بيانات جلسة Firebase غير صالحة أو مفقودة.' });
        return;
      }

      const verified = await verifyFirebaseIdToken(parsed.data.idToken);
      if (!verified.ok) {
        res.status(verified.status).json({ error: verified.error, code: verified.code });
        return;
      }

      if (!verified.data.emailVerified) {
        res.status(403).json({
          requiresEmailVerification: true,
          error:
            'لم يتم تأكيد البريد الإلكتروني بعد. يرجى فتح بريدك والضغط على رابط التأكيد ثم الضغط على Check Verification.',
        });
        return;
      }

      const emailNorm = verified.data.email.trim().toLowerCase();
      const nowIso = new Date().toISOString();
      const isOwnerAdmin = isDesignatedAdminEmail(emailNorm);

      let userRecord: StoredUserRecord | null = null;
      if (isSupabaseConfigured()) {
        const lookup = await lookupUserByEmailInSupabase(emailNorm);
        if (!lookup.ok) {
          respondSupabaseUserError(
            res,
            lookup,
            'تعذّر الاتصال بقاعدة البيانات لإتمام تسجيل الدخول. يرجى المحاولة بعد قليل.'
          );
          return;
        }
        userRecord = lookup.user;
      } else {
        userRecord = getDb().users.find((u) => u.email.toLowerCase() === emailNorm) ?? null;
      }

      if (userRecord) {
        const preAdminAccess = isOwnerAdmin
          ? true
          : Boolean(await resolveLiveAdminAccess(userRecord));
        const loginVpnGuard = await enforceLoginVpnAndBanCheck({
          req,
          res,
          userRecord,
          isAdmin: preAdminAccess,
        });
        if (loginVpnGuard.blocked) {
          return;
        }
        if (userRecord.status === 'suspended') {
          res.status(403).json({ error: 'تم تعليق هذا الحساب مؤقتاً من قبل الإدارة.' });
          return;
        }

        const nextProvider =
          userRecord.authProvider === 'google' || userRecord.authProvider === 'tiktok'
            ? userRecord.authProvider
            : 'firebase';

        userRecord.emailVerified = true;
        userRecord.verificationToken = null;
        userRecord.verificationExpiresAt = null;
        userRecord.lastLoginAt = nowIso;
        userRecord.authProvider = nextProvider;
        if (
          parsed.data.fullName &&
          (!userRecord.fullName || userRecord.fullName === emailNorm.split('@')[0])
        ) {
          userRecord.fullName = parsed.data.fullName;
          userRecord.username = parsed.data.fullName;
        }
        if (parsed.data.favoriteUid && !userRecord.favoriteUid) {
          userRecord.favoriteUid = parsed.data.favoriteUid;
        }
        if (parsed.data.phone && (!userRecord.phone || userRecord.phone === '0550000000')) {
          userRecord.phone = parsed.data.phone;
        }

        const activeAdminAccess = await activatePendingAdminInviteForVerifiedUser(
          userRecord,
          true
        );
        const desiredRole: 'user' | 'admin' =
          isOwnerAdmin || Boolean(activeAdminAccess) ? 'admin' : 'user';
        userRecord.role = desiredRole;

        if (isSupabaseConfigured()) {
          const upd = await updateUserInSupabase(userRecord.id, {
            emailVerified: true,
            verificationToken: null,
            verificationExpiresAt: null,
            lastLoginAt: nowIso,
            authProvider: nextProvider,
            role: desiredRole,
            fullName: userRecord.fullName,
            username: userRecord.username,
            favoriteUid: userRecord.favoriteUid,
            phone: userRecord.phone,
          });
          if (!upd.ok) {
            console.error('[auth/firebase/session] updateUserInSupabase warning:', upd.error);
            if (upd.code === 'SCHEMA_MISSING_TABLE') {
              respondSupabaseUserError(
                res,
                upd,
                'تعذّر تحديث بيانات الحساب في قاعدة البيانات.'
              );
              return;
            }
          }
        } else {
          saveDb();
        }
      } else {
        const sys = await getSystemSettings();
        if (!sys.registrationEnabled) {
          res.status(403).json({ error: 'التسجيل مغلق مؤقتاً من قبل الإدارة.' });
          return;
        }

        const resolvedName =
          parsed.data.fullName?.trim() ||
          verified.data.displayName?.trim() ||
          emailNorm.split('@')[0] ||
          'KRYPTON Player';

        const allowlistEntry = await findAllowlistByEmail(emailNorm);
        const hasValidAdminInvite = Boolean(
          allowlistEntry &&
            allowlistEntry.inviteStatus !== 'revoked' &&
            allowlistEntry.accountStatus !== 'suspended' &&
            (allowlistEntry.inviteStatus === 'active' ||
              !allowlistEntry.inviteExpiresAt ||
              new Date(allowlistEntry.inviteExpiresAt).getTime() >= Date.now())
        );
        const assignedRole: 'user' | 'admin' =
          isOwnerAdmin || hasValidAdminInvite ? 'admin' : 'user';

        // Block brand-new non-admin signups from confirmed VPN/Proxy IPs
        if (assignedRole !== 'admin') {
          const signupVerdict = await evaluateIpAccess({
            ip: resolveTrustedClientIp(req),
            path: req.originalUrl,
            method: req.method,
          });
          if (signupVerdict.blocked) {
            res.setHeader('Cache-Control', 'no-store');
            res.status(403).json({
              ok: false,
              errorCode: 'VPN_OR_PROXY_DETECTED',
              title: 'VPN DETECTED',
              message: 'يرجى إيقاف تشغيل VPN للتمكن من الدخول إلى KRYPTON FF.',
              description: 'Please disable your VPN or Proxy connection to access KRYPTON FF.',
              reason: signupVerdict.reason,
              detail: signupVerdict.detail,
              ipMasked: maskIpAddress(signupVerdict.ip),
              blocked: true,
              verified: true,
              error: 'يرجى إيقاف تشغيل VPN للتمكن من الدخول إلى KRYPTON FF.',
            });
            return;
          }
        }

        const newUserId = crypto.randomUUID();
        const newUserRecord: StoredUserRecord = {
          id: newUserId,
          username: resolvedName.slice(0, 80),
          fullName: resolvedName.slice(0, 80),
          email: emailNorm,
          phone: parsed.data.phone?.trim() || '',
          favoriteUid: parsed.data.favoriteUid || undefined,
          role: assignedRole,
          status: 'active',
          passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
          emailVerified: true,
          verificationToken: null,
          verificationExpiresAt: null,
          resetToken: null,
          resetExpiresAt: null,
          authProvider: 'firebase',
          termsAcceptedAt: nowIso,
          lastLoginAt: nowIso,
          tokenVersion: 1,
          passwordChangedAt: null,
          createdAt: nowIso,
        };

        if (isSupabaseConfigured()) {
          const created = await createUserInSupabase(newUserRecord);
          if (!created.ok) {
            if (created.conflict) {
              res.status(409).json({ error: created.error });
              return;
            }
            respondSupabaseUserError(
              res,
              created,
              'تعذّر حفظ بيانات الحساب في قاعدة البيانات. يرجى المحاولة بعد قليل.'
            );
            return;
          }
          userRecord = created.user;
        } else {
          const db = getDb();
          db.users.push(newUserRecord);
          saveDb();
          userRecord = newUserRecord;
        }

        await activatePendingAdminInviteForVerifiedUser(userRecord, true);
        await assignInitialBannerIfMissing(userRecord.id).catch(() => null);

        await recordAuditLog({
          actorUserId: userRecord.id,
          actorEmail: userRecord.email,
          actorRole: assignedRole,
          action: 'USER_REGISTERED',
          targetType: 'user',
          targetId: userRecord.id,
          targetEmail: userRecord.email,
          details: { method: 'firebase_email_link', assignedRole },
          ipAddress: getClientIp(req),
        }).catch(() => {});
      }

      const publicUser = await buildPublicUserWithAccess(userRecord);
      const sec = await getSecuritySettings();
      const maxAgeSec = parsed.data.rememberMe
        ? (sec.rememberMeDays || 30) * 86_400
        : (sec.sessionDefaultHours || 24) * 3600;

      const token = signAuthToken(
        {
          sub: userRecord.id,
          role: publicUser.role,
          email: userRecord.email,
          tokenVersion: userRecord.tokenVersion ?? 1,
        },
        maxAgeSec
      );

      setSessionCookie(req, res, USER_SESSION_COOKIE, token, maxAgeSec);

      const { telemetry: fbTelemetry } = await recordClientActivity(req, {
        userId: userRecord.id,
        userEmail: userRecord.email,
        action: 'login_success',
        status: 'success',
        detail: 'Authenticated via Firebase',
        screenWidth: parsed.data.screenWidth,
        screenHeight: parsed.data.screenHeight,
        updateUserLastSeen: userRecord,
      });

      await recordLoginAttempt({
        email: userRecord.email,
        ip: fbTelemetry.ip,
        ipSource: fbTelemetry.ipSource,
        success: true,
        method: 'firebase',
        userAgent: fbTelemetry.device.userAgent || undefined,
        browser: fbTelemetry.device.browser,
        os: fbTelemetry.device.os,
        deviceCategory: fbTelemetry.device.deviceCategory,
        screenDimensions: fbTelemetry.device.screenDimensions,
        country: fbTelemetry.geo.country,
        region: fbTelemetry.geo.region,
        city: fbTelemetry.geo.city,
        timezone: fbTelemetry.geo.timezone,
        geoSource: fbTelemetry.geo.source,
        userId: userRecord.id,
        settings: sec,
      }).catch(() => {});

      if (publicUser.role === 'admin') {
        await recordAuditLog({
          actorUserId: userRecord.id,
          actorEmail: userRecord.email,
          actorRole: publicUser.adminRole || 'admin',
          action: 'ADMIN_LOGIN',
          targetType: 'session',
          details: { method: 'firebase_auth_verified_session' },
          ipAddress: getClientIp(req),
        }).catch(() => {});
      }

      res.json({
        token,
        user: publicUser,
        message: 'تم تأكيد البريد الإلكتروني وتفعيل الجلسة بنجاح.',
      });
    } catch (err) {
      console.error('[auth/firebase/session] Unexpected error:', {
        name: err instanceof Error ? err.name : typeof err,
        message: err instanceof Error ? err.message : String(err),
      });
      res.status(500).json({
        error: 'حدث خطأ غير متوقع في خادم مصادقة Firebase. يرجى المحاولة مرة أخرى.',
      });
    }
  });

  app.post('/api/auth/register', authLimiter, (req, res) => {
    if (rejectClientRoleOverride(req, res)) return;
    res.status(410).json({
      error:
        'تم استبدال نظام OTP بنظام Firebase Email Verification. يرجى تحديث الصفحة للتسجيل عبر Firebase.',
    });
  });

  app.post('/api/auth/verify-email', authLimiter, (_req, res) => {
    res.status(410).json({
      error:
        'تم إلغاء التحقق عبر الرمز المكوّن من 6 أرقام. استخدم رابط التأكيد المرسل من Firebase Authentication.',
    });
  });

  app.post('/api/auth/resend-verification', authLimiter, (_req, res) => {
    res.status(410).json({
      error:
        'تُدار إعادة إرسال رابط التحقق مباشرة عبر Firebase Authentication من نافذة التفعيل.',
    });
  });

  app.post('/api/auth/login', authLimiter, async (req, res) => {
    if (rejectClientRoleOverride(req, res)) return;
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'أدخل البريد الإلكتروني وكلمة المرور بشكل صحيح.' });
      return;
    }

    const emailNorm = parsed.data.email.trim().toLowerCase();
    const clientIp = getClientIp(req);
    const sec = await getSecuritySettings();
    const bruteCheck = checkLoginBruteForceGuard({
      ip: clientIp,
      email: emailNorm,
      settings: sec,
    });
    if (!bruteCheck.allowed) {
      res.setHeader('Retry-After', String(bruteCheck.retryAfterSec));
      res.status(429).json({ error: bruteCheck.error });
      return;
    }

    const verif = await getVerificationSettings();
    if (verif.enabled && verif.requireOnLogin) {
      const hasValidPrecheck = consumeLoginPrecheckToken(
        parsed.data.precheckToken,
        emailNorm
      );
      if (!hasValidPrecheck) {
        const captchaCheck = await verifyHumanCaptcha({
          req,
          turnstileToken: parsed.data.turnstileToken,
          challengeProof: parsed.data.challengeProof,
          remoteIp: clientIp,
          expectedAction: 'login',
          lang: parsed.data.lang,
        });
        if (!captchaCheck.ok) {
          res.status(captchaCheck.status ?? 403).json({ error: captchaCheck.error });
          return;
        }
      }
    }

    let userRecord: StoredUserRecord | null = null;
    if (isSupabaseConfigured()) {
      const lookup = await lookupUserByEmailInSupabase(emailNorm);
      if (!lookup.ok) {
        respondSupabaseUserError(
          res,
          lookup,
          'تعذّر الاتصال بقاعدة البيانات للتحقق من الحساب. يرجى المحاولة بعد قليل.'
        );
        return;
      }
      userRecord = lookup.user;
    } else {
      userRecord = getDb().users.find((u) => u.email.toLowerCase() === emailNorm) ?? null;
    }

    if (!userRecord || !verifyPassword(parsed.data.password, userRecord.passwordHash)) {
      const failReason = userRecord ? 'wrong_password' : 'account_not_found';
      const { telemetry: failTelemetry } = await recordClientActivity(req, {
        userId: userRecord?.id ?? null,
        userEmail: emailNorm,
        action: 'login_failed',
        status: 'blocked',
        detail: `Password login failed (${failReason})`,
        screenWidth: parsed.data.screenWidth,
        screenHeight: parsed.data.screenHeight,
        skipExternalGeo: true,
      });
      await recordLoginAttempt({
        email: emailNorm,
        ip: failTelemetry.ip,
        ipSource: failTelemetry.ipSource,
        success: false,
        method: 'password',
        reason: failReason,
        userAgent: failTelemetry.device.userAgent || undefined,
        browser: failTelemetry.device.browser,
        os: failTelemetry.device.os,
        deviceCategory: failTelemetry.device.deviceCategory,
        screenDimensions: failTelemetry.device.screenDimensions,
        country: failTelemetry.geo.country,
        region: failTelemetry.geo.region,
        city: failTelemetry.geo.city,
        timezone: failTelemetry.geo.timezone,
        geoSource: failTelemetry.geo.source,
        userId: userRecord?.id ?? null,
        settings: sec,
      }).catch(() => {});
      res.status(401).json({ error: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' });
      return;
    }

    const preLoginAdmin =
      (userRecord.emailVerified && isDesignatedAdminEmail(emailNorm)) ||
      Boolean(await resolveLiveAdminAccess(userRecord));
    const loginVpnGuard = await enforceLoginVpnAndBanCheck({
      req,
      res,
      userRecord,
      isAdmin: preLoginAdmin,
    });
    if (loginVpnGuard.blocked) {
      return;
    }

    if (userRecord.status === 'suspended') {
      const { telemetry: suspTelemetry } = await recordClientActivity(req, {
        userId: userRecord.id,
        userEmail: emailNorm,
        action: 'login_failed',
        status: 'blocked',
        detail: 'Password login blocked (account_suspended)',
        screenWidth: parsed.data.screenWidth,
        screenHeight: parsed.data.screenHeight,
        skipExternalGeo: true,
      });
      await recordLoginAttempt({
        email: emailNorm,
        ip: suspTelemetry.ip,
        ipSource: suspTelemetry.ipSource,
        success: false,
        method: 'password',
        reason: 'account_suspended',
        userAgent: suspTelemetry.device.userAgent || undefined,
        browser: suspTelemetry.device.browser,
        os: suspTelemetry.device.os,
        deviceCategory: suspTelemetry.device.deviceCategory,
        screenDimensions: suspTelemetry.device.screenDimensions,
        country: suspTelemetry.geo.country,
        region: suspTelemetry.geo.region,
        city: suspTelemetry.geo.city,
        timezone: suspTelemetry.geo.timezone,
        geoSource: suspTelemetry.geo.source,
        userId: userRecord.id,
        settings: sec,
      }).catch(() => {});
      res.status(403).json({ error: 'تم تعليق هذا الحساب مؤقتاً من قبل الإدارة.' });
      return;
    }

    if (!userRecord.emailVerified) {
      res.status(403).json({
        requiresEmailVerification: true,
        error: 'يرجى تأكيد بريدك الإلكتروني عبر رابط التفعيل قبل تسجيل الدخول.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const activeAdminAccess = await activatePendingAdminInviteForVerifiedUser(
      userRecord,
      true
    );
    const desiredRole: 'user' | 'admin' =
      isDesignatedAdminEmail(emailNorm) || Boolean(activeAdminAccess) ? 'admin' : 'user';
    userRecord.lastLoginAt = nowIso;
    userRecord.role = desiredRole;
    if (isSupabaseConfigured()) {
      const upd = await updateUserInSupabase(userRecord.id, {
        lastLoginAt: nowIso,
        role: desiredRole,
      });
      if (!upd.ok) {
        console.error('[auth/login] updateUserInSupabase warning:', upd.error);
      }
    } else {
      saveDb();
    }

    const publicUser = await buildPublicUserWithAccess(userRecord);
    const maxAgeSec = parsed.data.rememberMe
      ? (sec.rememberMeDays || 30) * 86_400
      : (sec.sessionDefaultHours || 24) * 3600;

    const token = signAuthToken(
      {
        sub: userRecord.id,
        role: publicUser.role,
        email: userRecord.email,
        tokenVersion: userRecord.tokenVersion ?? 1,
      },
      maxAgeSec
    );

    setSessionCookie(req, res, USER_SESSION_COOKIE, token, maxAgeSec);

    const { telemetry: loginTelemetry } = await recordClientActivity(req, {
      userId: userRecord.id,
      userEmail: userRecord.email,
      action: 'login_success',
      status: 'success',
      detail: 'Authenticated via password',
      screenWidth: parsed.data.screenWidth,
      screenHeight: parsed.data.screenHeight,
      updateUserLastSeen: userRecord,
    });

    await recordLoginAttempt({
      email: userRecord.email,
      ip: loginTelemetry.ip,
      ipSource: loginTelemetry.ipSource,
      success: true,
      method: 'password',
      userAgent: loginTelemetry.device.userAgent || undefined,
      browser: loginTelemetry.device.browser,
      os: loginTelemetry.device.os,
      deviceCategory: loginTelemetry.device.deviceCategory,
      screenDimensions: loginTelemetry.device.screenDimensions,
      country: loginTelemetry.geo.country,
      region: loginTelemetry.geo.region,
      city: loginTelemetry.geo.city,
      timezone: loginTelemetry.geo.timezone,
      geoSource: loginTelemetry.geo.source,
      userId: userRecord.id,
      settings: sec,
    }).catch(() => {});

    if (publicUser.role === 'admin') {
      await recordAuditLog({
        actorUserId: userRecord.id,
        actorEmail: userRecord.email,
        actorRole: publicUser.adminRole || 'admin',
        action: 'ADMIN_LOGIN',
        targetType: 'session',
        ipAddress: clientIp,
      }).catch(() => {});
    }

    res.json({ token, user: publicUser });
  });

  app.post('/api/auth/forgot-password', authLimiter, async (req, res) => {
    if (rejectClientRoleOverride(req, res)) return;
    const parsed = ForgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'أدخل بريداً إلكترونياً صالحاً.' });
      return;
    }

    const verif = await getVerificationSettings();
    if (verif.enabled && verif.requireOnForgotPassword) {
      const captchaCheck = await verifyHumanCaptcha({
        req,
        turnstileToken: parsed.data.turnstileToken,
        challengeProof: parsed.data.challengeProof,
        remoteIp: getClientIp(req),
        expectedAction: 'forgot_password',
        lang: parsed.data.lang,
      });
      if (!captchaCheck.ok) {
        res.status(captchaCheck.status ?? 403).json({ error: captchaCheck.error });
        return;
      }
    }

    const genericMessage =
      'إذا كان البريد مسجلاً لدينا، فقد تم إرسال رمز استعادة كلمة المرور.';

    const emailNorm = parsed.data.email.trim().toLowerCase();
    let userRecord: StoredUserRecord | null = null;
    if (isSupabaseConfigured()) {
      const lookup = await lookupUserByEmailInSupabase(emailNorm);
      if (!lookup.ok) {
        respondSupabaseUserError(
          res,
          lookup,
          'تعذّر الاتصال بقاعدة البيانات للتحقق من البريد الإلكتروني. يرجى المحاولة بعد قليل.'
        );
        return;
      }
      userRecord = lookup.user;
    } else {
      userRecord = getDb().users.find((u) => u.email.toLowerCase() === emailNorm) ?? null;
    }

    if (!userRecord) {
      res.json({ message: genericMessage });
      return;
    }

    const rawReset = crypto.randomBytes(16).toString('hex');
    const hashedReset = hashToken(rawReset);
    const resetExpiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();

    userRecord.resetToken = hashedReset;
    userRecord.resetExpiresAt = resetExpiresAt;
    if (isSupabaseConfigured()) {
      await updateUserInSupabase(userRecord.id, {
        resetToken: hashedReset,
        resetExpiresAt,
      });
    } else {
      saveDb();
    }

    const resetUrl = `${getAppBaseUrl(req)}/?action=reset-password&email=${encodeURIComponent(
      emailNorm
    )}&token=${encodeURIComponent(rawReset)}`;

    // FIX: a mail failure must not reveal whether the account exists
    try {
      await sendEmailWithResend({
        to: emailNorm,
        subject: 'استعادة كلمة مرور حسابك في KRYPTON FF',
        html: `<div style="background:#171717;color:#FFFFFF;padding:24px;font-family:sans-serif;direction:rtl;"><h2>استعادة كلمة المرور</h2><p><a href="${resetUrl}" style="display:inline-block;background:#D4AF37;color:#171717;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:bold;">إعادة تعيين كلمة المرور</a></p><p>رمز الاستعادة الخاص بك (صالح لمدة ساعة):</p><p style="font-size:20px;font-weight:bold;color:#D4AF37;">${rawReset}</p></div>`,
        text: `رمز استعادة كلمة المرور: ${rawReset}\n${resetUrl}`,
      });
    } catch (err) {
      console.error('Failed to send reset email:', err);
    }

    res.json({ message: genericMessage });
  });

  app.post('/api/auth/reset-password', authLimiter, async (req, res) => {
    if (rejectClientRoleOverride(req, res)) return;
    const parsed = ResetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'أدخل البريد الإلكتروني ورمز الاستعادة وكلمة مرور جديدة (8 أحرف على الأقل).',
      });
      return;
    }
    if (
      parsed.data.confirmPassword !== undefined &&
      parsed.data.newPassword !== parsed.data.confirmPassword
    ) {
      res.status(400).json({ error: 'كلمتا المرور غير متطابقتين.' });
      return;
    }

    const emailNorm = parsed.data.email.trim().toLowerCase();
    let userRecord: StoredUserRecord | null = null;
    if (isSupabaseConfigured()) {
      const lookup = await lookupUserByEmailInSupabase(emailNorm);
      if (!lookup.ok) {
        respondSupabaseUserError(
          res,
          lookup,
          'تعذّر الاتصال بقاعدة البيانات للتحقق من الحساب. يرجى المحاولة بعد قليل.'
        );
        return;
      }
      userRecord = lookup.user;
    } else {
      userRecord = getDb().users.find((u) => u.email.toLowerCase() === emailNorm) ?? null;
    }

    if (!userRecord || !userRecord.resetToken) {
      res.status(400).json({ error: 'رمز الاستعادة غير صالح.' });
      return;
    }

    if (
      userRecord.resetExpiresAt &&
      new Date(userRecord.resetExpiresAt).getTime() < Date.now()
    ) {
      res.status(410).json({ error: 'انتهت صلاحية رمز الاستعادة.' });
      return;
    }

    if (!secureTokenCompare(parsed.data.token, userRecord.resetToken)) {
      res.status(400).json({ error: 'رمز الاستعادة غير صحيح.' });
      return;
    }

    const nowIso = new Date().toISOString();
    userRecord.passwordHash = hashPassword(parsed.data.newPassword);
    userRecord.resetToken = null;
    userRecord.resetExpiresAt = null;
    userRecord.tokenVersion = (userRecord.tokenVersion ?? 1) + 1;
    userRecord.passwordChangedAt = nowIso;

    if (isSupabaseConfigured()) {
      await updateUserInSupabase(userRecord.id, {
        passwordHash: userRecord.passwordHash,
        resetToken: null,
        resetExpiresAt: null,
        tokenVersion: userRecord.tokenVersion,
        passwordChangedAt: nowIso,
      });
    } else {
      saveDb();
    }

    res.json({ message: 'تم تحديث كلمة المرور بنجاح. يمكنك تسجيل الدخول الآن.' });
  });

  app.post('/api/auth/logout', (req, res) => {
    const usesBearer = Boolean(req.headers.authorization?.startsWith('Bearer '));
    const hasCookie = Boolean(parseCookieHeader(req.headers.cookie, USER_SESSION_COOKIE));
    if (hasCookie && !usesBearer && !verifySameOriginForCookieMutation(req)) {
      void recordSecurityEvent({
        category: 'csrf_failure',
        severity: 'medium',
        message: 'Blocked cross-origin logout CSRF attempt',
        ip: getClientIp(req),
        method: req.method,
        path: req.originalUrl,
      });
      res.status(403).json({ error: 'فشل التحقق من مصدر الطلب (CSRF).' });
      return;
    }
    const token = extractUserToken(req);
    let loggedOutUserId: string | null = null;
    let loggedOutEmail: string | null = null;
    if (token) {
      const verified = verifyAuthToken(token);
      if (verified?.jti) {
        revokeTokenJti(verified.jti, verified.exp);
      }
      if (verified) {
        loggedOutUserId = verified.sub || null;
        loggedOutEmail = verified.email || null;
      }
    }
    void recordClientActivity(req, {
      userId: loggedOutUserId,
      userEmail: loggedOutEmail,
      action: 'logout',
      status: 'info',
      detail: 'User signed out',
      skipExternalGeo: true,
    });
    clearSessionCookie(req, res, USER_SESSION_COOKIE);
    res.json({ ok: true });
  });

  app.post('/api/auth/logout-all', requireAuth, async (req, res) => {
    if (!req.userRecord) {
      res.status(401).json({ error: 'غير مصرح.' });
      return;
    }
    req.userRecord.tokenVersion = (req.userRecord.tokenVersion ?? 1) + 1;
    if (req.auth?.jti) {
      revokeTokenJti(req.auth.jti, req.auth.exp);
    }
    if (isSupabaseConfigured()) {
      await updateUserInSupabase(req.userRecord.id, {
        tokenVersion: req.userRecord.tokenVersion,
      });
    } else {
      saveDb();
    }
    clearSessionCookie(req, res, USER_SESSION_COOKIE);
    void recordClientActivity(req, {
      userId: req.userRecord.id,
      userEmail: req.userRecord.email,
      action: 'logout_all',
      status: 'info',
      detail: 'User revoked all active sessions',
      skipExternalGeo: true,
    });
    await recordSecurityEvent({
      category: 'session_revoked',
      severity: 'low',
      message: `User ${req.userRecord.email} revoked all active sessions`,
      ip: getClientIp(req),
      actorEmail: req.userRecord.email,
      userId: req.userRecord.id,
    });
    res.json({ ok: true });
  });

  const ACTIVITY_STATS_TTL_MS = 45_000;
  const activityStatsCache = new Map<
    string,
    { stats: ProfileActivityStats; expiresAt: number }
  >();
  const activityStatsInFlight = new Map<string, Promise<ProfileActivityStats>>();

  async function computeUserActivityStats(userId: string): Promise<ProfileActivityStats> {
    const now = Date.now();
    const cached = activityStatsCache.get(userId);
    if (cached && cached.expiresAt > now) {
      return cached.stats;
    }
    const existing = activityStatsInFlight.get(userId);
    if (existing) {
      return existing;
    }

    const flight = (async (): Promise<ProfileActivityStats> => {
      try {
        if (isSupabaseConfigured()) {
          const [ffLogs, pubgLogs, dnaCards, complaints] = await Promise.all([
            listRecentCheckLogsFromSupabase(200).catch(() => []),
            listRecentPubgCheckLogsFromSupabase(200).catch(() => []),
            listDnaCardsInSupabase({ userId, limit: 100 }).catch(() => []),
            listComplaintsByUserInSupabase(userId).catch(() => []),
          ]);
          const ffChecksCount = ffLogs.filter((l) => l.userId === userId).length;
          const pubgChecksCount = pubgLogs.filter((l) => l.userId === userId).length;
          const stats: ProfileActivityStats = {
            ffChecksCount,
            pubgChecksCount,
            dnaCardsCount: dnaCards.length,
            complaintsCount: complaints.length,
            totalChecks: ffChecksCount + pubgChecksCount,
          };
          activityStatsCache.set(userId, {
            stats,
            expiresAt: Date.now() + ACTIVITY_STATS_TTL_MS,
          });
          return stats;
        }
        const db = getDb();
        const ffChecksCount = db.checkLogs.filter((l) => l.userId === userId).length;
        const pubgChecksCount = db.pubgCheckLogs.filter((l) => l.userId === userId).length;
        const dnaCardsCount = db.dnaCards.filter((c) => c.userId === userId).length;
        const complaintsCount = db.complaints.filter((c) => c.userId === userId).length;
        const stats: ProfileActivityStats = {
          ffChecksCount,
          pubgChecksCount,
          dnaCardsCount,
          complaintsCount,
          totalChecks: ffChecksCount + pubgChecksCount,
        };
        activityStatsCache.set(userId, {
          stats,
          expiresAt: Date.now() + ACTIVITY_STATS_TTL_MS,
        });
        return stats;
      } catch {
        return {
          ffChecksCount: 0,
          pubgChecksCount: 0,
          dnaCardsCount: 0,
          complaintsCount: 0,
          totalChecks: 0,
        };
      } finally {
        activityStatsInFlight.delete(userId);
      }
    })();

    activityStatsInFlight.set(userId, flight);
    return flight;
  }

  app.get('/api/auth/session', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    try {
      const token = extractUserToken(req);
      if (!token) {
        res.json({ ok: true, authenticated: false, user: null, clearToken: false });
        return;
      }

      const verified = verifyAuthToken(token);
      if (!verified || !verified.sub) {
        res.json({ ok: true, authenticated: false, user: null, clearToken: true });
        return;
      }

      const lookup = await resolveLiveUserBySub(verified.sub);
      if (!lookup.ok || !lookup.user) {
        res.json({
          ok: true,
          authenticated: false,
          user: null,
          clearToken: lookup.ok && !lookup.user,
        });
        return;
      }

      const userRecord = lookup.user;
      const adminAccess = await resolveLiveAdminAccess(userRecord);
      if (!adminAccess) {
        const banState = await isAccountVpnBanned(userRecord.id, { bypassCache: true }).catch(
          () => ({ banned: false, record: null })
        );
        if (banState.banned) {
          res.json({
            ok: false,
            authenticated: false,
            banned: true,
            user: null,
            banReason: banState.record?.banReason || 'تم حظر هذا الحساب لمخالفة سياسة الأمان.',
            bannedAt: banState.record?.bannedAt || null,
            vpnStrikes: banState.record?.strikes ?? 0,
            clearToken: false,
          });
          return;
        }
      }

      if (
        (verified.tokenVersion ?? 1) !== (userRecord.tokenVersion ?? 1) ||
        userRecord.status === 'suspended' ||
        !userRecord.emailVerified
      ) {
        res.json({ ok: true, authenticated: false, user: null, clearToken: true });
        return;
      }

      const [user, rawStats] = await Promise.all([
        buildPublicUserWithAccess(userRecord, adminAccess ?? null),
        computeUserActivityStats(userRecord.id),
      ]);

      res.json({
        ok: true,
        authenticated: true,
        user: {
          ...user,
          activityStats: rawStats,
        },
      });
    } catch {
      res.json({ ok: true, authenticated: false, user: null, clearToken: false });
    }
  });

  app.get('/api/auth/me', requireAuth, async (req, res) => {
    if (!req.userRecord) {
      res.status(401).json({ error: 'غير مصرح.' });
      return;
    }
    const userId = req.userRecord.id;
    const [user, rawStats] = await Promise.all([
      buildPublicUserWithAccess(req.userRecord, req.adminAccess ?? null),
      computeUserActivityStats(userId),
    ]);
    res.json({
      user: {
        ...user,
        activityStats: rawStats,
      },
    });
  });

  app.get('/api/user/profile', requireAuth, async (req, res) => {
    if (!req.userRecord) {
      res.status(401).json({ error: 'غير مصرح.' });
      return;
    }
    const userId = req.userRecord.id;
    const [user, rawStats] = await Promise.all([
      buildPublicUserWithAccess(req.userRecord, req.adminAccess ?? null),
      computeUserActivityStats(userId),
    ]);
    res.json({
      user: {
        ...user,
        activityStats: rawStats,
      },
    });
  });

  const SafeMediaUrlSchema = z
    .string()
    .trim()
    .max(512)
    .refine(
      (v) =>
        v === '' ||
        ((v.startsWith('/api/avatars/') ||
          v.startsWith('/assets/') ||
          v.startsWith('https://')) &&
          !/\.svg(\?|#|$)/i.test(v)),
      { message: 'رابط الصورة غير آمن أو غير مدعوم.' }
    );

  const UpdateProfileSchema = z.object({
    username: z
      .string()
      .trim()
      .min(3, { message: 'اسم المستخدم يجب أن يكون 3 أحرف على الأقل.' })
      .max(24, { message: 'اسم المستخدم يجب ألا يتجاوز 24 حرفاً.' })
      .regex(/^[a-zA-Z0-9._\u0600-\u06FF -]+$/, {
        message: 'اسم المستخدم يحتوي على رموز غير مسموحة.',
      })
      .optional(),
    fullName: z.string().trim().min(1).max(60).optional(),
    bio: z.string().trim().max(240, { message: 'الوصف الشخصي يجب ألا يتجاوز 240 حرفاً.' }).optional(),
    favoriteUid: z
      .string()
      .trim()
      .refine((v) => v === '' || /^\d{6,12}$/.test(v), {
        message: 'معرّف اللاعب (UID) غير صالح.',
      })
      .optional(),
    preferredLanguage: z.enum(['ar', 'en', 'fr']).optional(),
    preferredTheme: z.enum(['dark', 'light']).optional(),
    avatarUrl: SafeMediaUrlSchema.optional(),
    bannerUrl: SafeMediaUrlSchema.optional(),
    profileBackground: z
      .enum(['obsidian_grid', 'cyber_aurora', 'emerald_matrix', 'midnight_nebula', 'carbon_stealth'])
      .optional(),
    profileTheme: z
      .enum(['cyber_cyan', 'neon_purple', 'emerald_core', 'solar_gold', 'crimson_edge'])
      .optional(),
    privacy: z
      .object({
        showUid: z.boolean(),
        showActivity: z.boolean(),
        showFavorites: z.boolean(),
      })
      .optional(),
    favorites: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(80),
          title: z.string().trim().min(1).max(80),
          category: z.enum(['krypton', 'freefire', 'pubg', 'anime', 'avatar', 'banner']),
          url: SafeMediaUrlSchema.refine((v) => v.length > 0),
          addedAt: z.string().trim().max(40),
        })
      )
      .max(24)
      .optional(),
  });

  app.put('/api/user/profile', requireAuth, async (req, res) => {
    if (rejectClientRoleOverride(req, res)) return;
    if (!req.userRecord) {
      res.status(401).json({ error: 'غير مصرح.' });
      return;
    }

    const parsed = UpdateProfileSchema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'بيانات الملف الشخصي غير صالحة.',
      });
      return;
    }

    const {
      username,
      fullName,
      bio,
      favoriteUid,
      preferredLanguage,
      preferredTheme,
      avatarUrl,
      bannerUrl,
      profileBackground,
      profileTheme,
      privacy,
      favorites,
    } = parsed.data;

    const profileSettings = await getProfileSettings();
    if (
      typeof username === 'string' &&
      username !== req.userRecord.username &&
      profileSettings.allowUsernameChange === false
    ) {
      res.status(403).json({ error: 'تغيير اسم المستخدم معطّل حالياً من قبل الإدارة.' });
      return;
    }

    const prevSnapshot = {
      fullName: req.userRecord.fullName,
      username: req.userRecord.username,
      favoriteUid: req.userRecord.favoriteUid,
      preferredLanguage: req.userRecord.preferredLanguage,
      preferredTheme: req.userRecord.preferredTheme,
      avatarUrl: req.userRecord.avatarUrl,
      previousAvatarUrl: req.userRecord.previousAvatarUrl,
    };

    if (typeof username === 'string' && username.length >= 3) {
      req.userRecord.username = username;
      req.userRecord.fullName = fullName || username;
    } else if (typeof fullName === 'string' && fullName.length > 0) {
      req.userRecord.fullName = fullName;
    }

    if (favoriteUid !== undefined) {
      req.userRecord.favoriteUid = favoriteUid || undefined;
    }

    if (preferredLanguage) {
      req.userRecord.preferredLanguage = preferredLanguage;
    }

    if (preferredTheme) {
      req.userRecord.preferredTheme = preferredTheme;
    }

    if (typeof avatarUrl === 'string') {
      const nextAvatar = avatarUrl || null;
      if (req.userRecord.avatarUrl && req.userRecord.avatarUrl !== nextAvatar) {
        req.userRecord.previousAvatarUrl = req.userRecord.avatarUrl;
      }
      req.userRecord.avatarUrl = nextAvatar;
    }

    if (isSupabaseConfigured()) {
      const upd = await updateUserInSupabase(req.userRecord.id, {
        fullName: req.userRecord.fullName,
        username: req.userRecord.username,
        favoriteUid: req.userRecord.favoriteUid,
        avatarUrl: req.userRecord.avatarUrl,
        previousAvatarUrl: req.userRecord.previousAvatarUrl,
        preferredLanguage: req.userRecord.preferredLanguage || undefined,
        preferredTheme: req.userRecord.preferredTheme || undefined,
      });
      if (!upd.ok) {
        Object.assign(req.userRecord, prevSnapshot);
        res.status(503).json({
          error:
            upd.error ||
            'تعذّر حفظ بيانات الملف الشخصي في قاعدة البيانات. يرجى المحاولة مجدداً.',
        });
        return;
      }
    } else {
      saveDb();
    }

    // Persist extended profile metadata safely (including avatarUrl/previousAvatarUrl fallback)
    if (
      typeof avatarUrl === 'string' ||
      bio !== undefined ||
      bannerUrl !== undefined ||
      profileBackground !== undefined ||
      profileTheme !== undefined ||
      privacy !== undefined ||
      favorites !== undefined
    ) {
      const currentMeta = await getUserProfileMeta(req.userRecord.id);
      const nextBanner = bannerUrl !== undefined ? bannerUrl || null : currentMeta.bannerUrl ?? null;
      const previousBannerUrl =
        bannerUrl !== undefined && currentMeta.bannerUrl && currentMeta.bannerUrl !== nextBanner
          ? currentMeta.bannerUrl
          : currentMeta.previousBannerUrl ?? null;
      await saveUserProfileMeta(req.userRecord.id, {
        avatarUrl:
          typeof avatarUrl === 'string'
            ? req.userRecord.avatarUrl ?? null
            : currentMeta.avatarUrl,
        previousAvatarUrl:
          typeof avatarUrl === 'string'
            ? req.userRecord.previousAvatarUrl ?? null
            : currentMeta.previousAvatarUrl,
        bio: bio !== undefined ? bio : currentMeta.bio ?? '',
        bannerUrl: nextBanner,
        previousBannerUrl,
        profileBackground: (profileBackground || currentMeta.profileBackground || 'obsidian_grid') as ProfileBackgroundId,
        profileTheme: (profileTheme || currentMeta.profileTheme || 'cyber_cyan') as ProfileThemeId,
        privacy: privacy || currentMeta.privacy,
        favorites: favorites !== undefined ? favorites : currentMeta.favorites,
      });
    }

    const [publicUser, activityStats] = await Promise.all([
      buildPublicUserWithAccess(req.userRecord),
      computeUserActivityStats(req.userRecord.id),
    ]);
    res.json({ ok: true, user: { ...publicUser, activityStats } });
  });

  app.post('/api/user/profile/reset', requireAuth, async (req, res) => {
    if (!req.userRecord) {
      res.status(401).json({ error: 'غير مصرح.' });
      return;
    }
    const defaults = await getProfileSettings();
    const prevAvatar = req.userRecord.avatarUrl ?? null;
    if (prevAvatar && prevAvatar !== defaults.defaultAvatarUrl) {
      req.userRecord.previousAvatarUrl = prevAvatar;
    }
    req.userRecord.avatarUrl = defaults.defaultAvatarUrl || null;

    if (isSupabaseConfigured()) {
      await updateUserInSupabase(req.userRecord.id, {
        avatarUrl: req.userRecord.avatarUrl,
        previousAvatarUrl: req.userRecord.previousAvatarUrl,
      }).catch(() => {});
    } else {
      saveDb();
    }

    const currentMeta = await getUserProfileMeta(req.userRecord.id);
    await saveUserProfileMeta(req.userRecord.id, {
      avatarUrl: req.userRecord.avatarUrl,
      previousAvatarUrl: req.userRecord.previousAvatarUrl ?? currentMeta.previousAvatarUrl ?? null,
      bio: defaults.defaultBio || '',
      previousBannerUrl: currentMeta.bannerUrl ?? null,
      bannerUrl: defaults.defaultBannerUrl || null,
      profileBackground: defaults.defaultBackground || 'obsidian_grid',
      profileTheme: defaults.defaultTheme || 'cyber_cyan',
      privacy: {
        showUid: true,
        showActivity: true,
        showFavorites: true,
      },
      favorites: currentMeta.favorites || [],
    });

    const [publicUser, activityStats] = await Promise.all([
      buildPublicUserWithAccess(req.userRecord),
      computeUserActivityStats(req.userRecord.id),
    ]);
    res.json({ ok: true, user: { ...publicUser, activityStats } });
  });

  app.post('/api/user/avatar', requireAuth, async (req, res) => {
    if (!req.userRecord) {
      res.status(401).json({ error: 'غير مصرح.' });
      return;
    }

    const profileSettings = await getProfileSettings();
    if (profileSettings.allowCustomAvatarUpload === false) {
      await recordAvatarUploadLog({
        userId: req.userRecord.id,
        userEmail: req.userRecord.email,
        kind: 'avatar',
        status: 'error',
        reason: 'Custom avatar uploads disabled by admin',
      });
      res.status(403).json({ error: 'رفع الصور الشخصية المخصصة معطّل مؤقتاً من قبل الإدارة.' });
      return;
    }

    const dataUrl =
      typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
    if (!dataUrl) {
      res.status(400).json({ error: 'يرجى اختيار ملف صورة للملف الشخصي.' });
      return;
    }

    const match = dataUrl.match(
      /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/
    );
    if (!match) {
      void recordSecurityEvent({
        category: 'blocked_upload',
        severity: 'medium',
        message: `Blocked invalid avatar format from ${req.userRecord.email}`,
        ip: getClientIp(req),
        actorEmail: req.userRecord.email,
        userId: req.userRecord.id,
      });
      await recordAvatarUploadLog({
        userId: req.userRecord.id,
        userEmail: req.userRecord.email,
        kind: 'avatar',
        status: 'error',
        reason: 'Unsupported MIME type or invalid data URL',
      });
      res.status(400).json({
        error: 'صيغة الصورة غير مدعومة. الصيغ المسموحة: PNG, JPG, WEBP, GIF.',
      });
      return;
    }

    const mime = match[1].toLowerCase();
    const base64Data = match[2];
    const buffer = Buffer.from(base64Data, 'base64');

    const maxMb = Math.min(5, Math.max(1, Number(profileSettings.maxAvatarSizeMb) || 3));
    const maxBytes = maxMb * 1024 * 1024;
    if (buffer.byteLength > maxBytes) {
      await recordAvatarUploadLog({
        userId: req.userRecord.id,
        userEmail: req.userRecord.email,
        kind: 'avatar',
        status: 'error',
        reason: `File too large (${Math.round(buffer.byteLength / 1024)}KB > ${maxMb}MB)`,
        mimeType: mime,
        sizeBytes: buffer.byteLength,
      });
      res.status(400).json({
        error: `حجم الصورة كبير جداً. الحد الأقصى المسموح به هو ${maxMb} ميجابايت.`,
      });
      return;
    }

    if (
      buffer.byteLength < 12 ||
      !validateImageMagicBytes(buffer, mime) ||
      containsDangerousActiveContent(buffer)
    ) {
      void recordSecurityEvent({
        category: 'blocked_upload',
        severity: 'high',
        message: `Blocked forged or dangerous avatar payload (${mime}) from ${req.userRecord.email}`,
        ip: getClientIp(req),
        actorEmail: req.userRecord.email,
        userId: req.userRecord.id,
      });
      await recordAvatarUploadLog({
        userId: req.userRecord.id,
        userEmail: req.userRecord.email,
        kind: 'avatar',
        status: 'error',
        reason: 'Invalid image magic bytes or active content detected',
        mimeType: mime,
        sizeBytes: buffer.byteLength,
      });
      res.status(400).json({
        error: 'ملف الصورة غير صالح أو محتواه لا يطابق صيغة صورة حقيقية.',
      });
      return;
    }

    const extMap: Record<string, string> = {
      'image/png': 'png',
      'image/jpeg': 'jpg',
      'image/jpg': 'jpg',
      'image/webp': 'webp',
      'image/gif': 'gif',
    };
    const ext = extMap[mime] || 'png';
    const fileName = `avatar_${crypto.randomBytes(8).toString('hex')}_${Date.now()}.${ext}`;
    const avatarUrl = `/api/avatars/${fileName}`;

    if (isSupabaseConfigured()) {
      const uploaded = await uploadAvatarToSupabaseStorage(
        fileName,
        buffer,
        mime === 'image/jpg' ? 'image/jpeg' : mime
      );
      if (!uploaded) {
        await recordAvatarUploadLog({
          userId: req.userRecord.id,
          userEmail: req.userRecord.email,
          kind: 'avatar',
          status: 'error',
          reason: 'Supabase Storage upload failed',
          mimeType: mime,
          sizeBytes: buffer.byteLength,
        });
        res.status(500).json({
          error: 'تعذّر حفظ الصورة في التخزين السحابي. يرجى المحاولة لاحقاً.',
        });
        return;
      }
      if (!isProductionRuntime()) {
        try {
          const avatarsDir = path.resolve(getAvatarsDir());
          const targetPath = path.resolve(avatarsDir, fileName);
          if (targetPath.startsWith(avatarsDir + path.sep)) {
            fs.writeFileSync(targetPath, buffer);
          }
        } catch {
          // Non-fatal in dev when cloud upload already succeeded
        }
      }
    } else {
      try {
        const avatarsDir = path.resolve(getAvatarsDir());
        const targetPath = path.resolve(avatarsDir, fileName);
        if (!targetPath.startsWith(avatarsDir + path.sep)) {
          res.status(400).json({ error: 'Invalid upload destination.' });
          return;
        }
        fs.writeFileSync(targetPath, buffer);
      } catch {
        res.status(503).json({
          error: 'التخزين السحابي غير مفعّل لحفظ الصور على الخادم السحابي. يرجى ضبط Supabase Storage.',
        });
        return;
      }
    }

    const prevAvatar = req.userRecord.avatarUrl ?? null;
    const prevPreviousAvatar = req.userRecord.previousAvatarUrl ?? null;
    if (req.userRecord.avatarUrl && req.userRecord.avatarUrl !== avatarUrl) {
      req.userRecord.previousAvatarUrl = req.userRecord.avatarUrl;
    }
    req.userRecord.avatarUrl = avatarUrl;

    if (isSupabaseConfigured()) {
      const upd = await updateUserInSupabase(req.userRecord.id, {
        avatarUrl,
        previousAvatarUrl: req.userRecord.previousAvatarUrl,
      });
      if (!upd.ok) {
        req.userRecord.avatarUrl = prevAvatar;
        req.userRecord.previousAvatarUrl = prevPreviousAvatar;
        await recordAvatarUploadLog({
          userId: req.userRecord.id,
          userEmail: req.userRecord.email,
          kind: 'avatar',
          status: 'error',
          reason: 'Database update failed after upload',
          mimeType: mime,
          sizeBytes: buffer.byteLength,
        });
        res.status(503).json({
          error: upd.error || 'تعذّر ربط الصورة الشخصية بحسابك في قاعدة البيانات.',
        });
        return;
      }
    } else {
      saveDb();
    }

    const currentMeta = await getUserProfileMeta(req.userRecord.id);
    await saveUserProfileMeta(req.userRecord.id, {
      ...currentMeta,
      avatarUrl,
      previousAvatarUrl: req.userRecord.previousAvatarUrl ?? null,
    });

    await recordAvatarUploadLog({
      userId: req.userRecord.id,
      userEmail: req.userRecord.email,
      kind: 'avatar',
      status: 'success',
      mimeType: mime,
      sizeBytes: buffer.byteLength,
    });

    const publicUser = await buildPublicUserWithAccess(req.userRecord);
    res.json({ ok: true, avatarUrl, user: publicUser });
  });

  app.post('/api/user/banner', requireAuth, async (req, res) => {
    if (!req.userRecord) {
      res.status(401).json({ error: 'غير مصرح.' });
      return;
    }

    const profileSettings = await getProfileSettings();
    if (profileSettings.allowCustomBannerUpload === false) {
      res.status(403).json({ error: 'رفع غلاف مخصص معطّل حالياً من قبل الإدارة.' });
      return;
    }

    const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
    const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      await recordAvatarUploadLog({
        userId: req.userRecord.id,
        userEmail: req.userRecord.email,
        kind: 'banner',
        status: 'error',
        reason: 'Unsupported banner format',
      });
      res.status(400).json({ error: 'صيغة الغلاف غير مدعومة. الصيغ المسموحة: PNG, JPG, WEBP.' });
      return;
    }

    const mime = match[1].toLowerCase();
    const buffer = Buffer.from(match[2], 'base64');
    const maxMb = Math.min(5, Math.max(1, Number(profileSettings.maxBannerSizeMb) || 4));
    if (buffer.byteLength > maxMb * 1024 * 1024) {
      await recordAvatarUploadLog({
        userId: req.userRecord.id,
        userEmail: req.userRecord.email,
        kind: 'banner',
        status: 'error',
        reason: `Banner too large (${Math.round(buffer.byteLength / 1024)}KB > ${maxMb}MB)`,
        mimeType: mime,
        sizeBytes: buffer.byteLength,
      });
      res.status(400).json({ error: `حجم الغلاف كبير جداً. الحد الأقصى هو ${maxMb} ميجابايت.` });
      return;
    }

    if (
      buffer.byteLength < 12 ||
      !validateImageMagicBytes(buffer, mime) ||
      containsDangerousActiveContent(buffer)
    ) {
      await recordAvatarUploadLog({
        userId: req.userRecord.id,
        userEmail: req.userRecord.email,
        kind: 'banner',
        status: 'error',
        reason: 'Invalid banner magic bytes or dangerous payload',
        mimeType: mime,
        sizeBytes: buffer.byteLength,
      });
      res.status(400).json({ error: 'ملف الغلاف غير صالح أو تالف.' });
      return;
    }

    const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
    const fileName = `banner_${crypto.randomBytes(8).toString('hex')}_${Date.now()}.${ext}`;
    const bannerUrl = `/api/avatars/${fileName}`;

    if (isSupabaseConfigured()) {
      const uploaded = await uploadAvatarToSupabaseStorage(
        fileName,
        buffer,
        mime === 'image/jpg' ? 'image/jpeg' : mime
      );
      if (!uploaded) {
        await recordAvatarUploadLog({
          userId: req.userRecord.id,
          userEmail: req.userRecord.email,
          kind: 'banner',
          status: 'error',
          reason: 'Supabase Storage banner upload failed',
          mimeType: mime,
          sizeBytes: buffer.byteLength,
        });
        res.status(500).json({ error: 'تعذّر حفظ صورة الغلاف في التخزين السحابي.' });
        return;
      }
      if (!isProductionRuntime()) {
        try {
          const avatarsDir = path.resolve(getAvatarsDir());
          const targetPath = path.resolve(avatarsDir, fileName);
          if (targetPath.startsWith(avatarsDir + path.sep)) {
            fs.writeFileSync(targetPath, buffer);
          }
        } catch {
          // Non-fatal when cloud upload already succeeded
        }
      }
    } else {
      try {
        const avatarsDir = path.resolve(getAvatarsDir());
        const targetPath = path.resolve(avatarsDir, fileName);
        if (!targetPath.startsWith(avatarsDir + path.sep)) {
          res.status(400).json({ error: 'Invalid upload destination.' });
          return;
        }
        fs.writeFileSync(targetPath, buffer);
      } catch {
        res.status(503).json({
          error: 'التخزين السحابي غير مفعّل لحفظ الغلاف على الخادم السحابي. يرجى ضبط Supabase Storage.',
        });
        return;
      }
    }

    const currentMeta = await getUserProfileMeta(req.userRecord.id);
    await saveUserProfileMeta(req.userRecord.id, {
      ...currentMeta,
      previousBannerUrl: currentMeta.bannerUrl || null,
      bannerUrl,
    });

    await recordAvatarUploadLog({
      userId: req.userRecord.id,
      userEmail: req.userRecord.email,
      kind: 'banner',
      status: 'success',
      mimeType: mime,
      sizeBytes: buffer.byteLength,
    });

    const publicUser = await buildPublicUserWithAccess(req.userRecord);
    res.json({ ok: true, bannerUrl, user: publicUser });
  });

  app.post('/api/user/banner/revert', requireAuth, async (req, res) => {
    if (!req.userRecord) {
      res.status(401).json({ error: 'غير مصرح.' });
      return;
    }
    const currentMeta = await getUserProfileMeta(req.userRecord.id);
    if (!currentMeta.previousBannerUrl) {
      res.status(400).json({ error: 'لا يوجد غلاف سابق للاستعادة.' });
      return;
    }
    const nextBanner = currentMeta.previousBannerUrl;
    await saveUserProfileMeta(req.userRecord.id, {
      ...currentMeta,
      bannerUrl: nextBanner,
      previousBannerUrl: currentMeta.bannerUrl || null,
    });
    const publicUser = await buildPublicUserWithAccess(req.userRecord);
    res.json({ ok: true, bannerUrl: nextBanner, user: publicUser });
  });

  // Stylize user avatar using AI (Gemini 3.1 Flash Lite Image) or Curated Stylized Avatar
  app.post('/api/user/avatar/stylize', requireAuth, async (req, res) => {
    if (!req.userRecord) {
      res.status(401).json({ error: 'غير مصرح.' });
      return;
    }

    const rawStyle = String(req.body?.style || '3d_cartoon').toLowerCase();
    const style: '3d_cartoon' | 'anime' | 'gaming' =
      rawStyle === 'anime' || rawStyle === 'gaming' ? rawStyle : '3d_cartoon';
    const inputDataUrl =
      typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';

    let sourceBuffer: Buffer | null = null;
    let sourceMime = 'image/jpeg';

    if (inputDataUrl && inputDataUrl.startsWith('data:image/')) {
      const match = inputDataUrl.match(
        /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/
      );
      if (match) {
        const candidateMime = match[1].toLowerCase();
        const candidateBuf = Buffer.from(match[2], 'base64');
        if (
          candidateBuf.byteLength <= 3 * 1024 * 1024 &&
          validateImageMagicBytes(candidateBuf, candidateMime) &&
          !containsDangerousActiveContent(candidateBuf)
        ) {
          sourceMime = candidateMime;
          sourceBuffer = candidateBuf;
        }
      }
    } else if (req.userRecord.avatarUrl) {
      const currentUrl = req.userRecord.avatarUrl;
      if (currentUrl.startsWith('/api/avatars/')) {
        const fileName = path.basename(currentUrl);
        const ext = path.extname(fileName).toLowerCase();
        sourceMime =
          ext === '.png'
            ? 'image/png'
            : ext === '.webp'
            ? 'image/webp'
            : 'image/jpeg';
        const avatarsDir = path.resolve(getAvatarsDir());
        const filePath = path.resolve(avatarsDir, fileName);
        if (filePath.startsWith(avatarsDir + path.sep) && fs.existsSync(filePath)) {
          sourceBuffer = fs.readFileSync(filePath);
        } else if (isSupabaseConfigured()) {
          const downloaded = await downloadAvatarFromSupabaseStorage(fileName);
          if (downloaded) {
            sourceBuffer = downloaded.buffer;
          }
        }
      }
    }

    const prevAvatar = req.userRecord.avatarUrl ?? null;
    const prevPreviousAvatar = req.userRecord.previousAvatarUrl ?? null;

    // Preserve previous avatar before transformation
    if (req.userRecord.avatarUrl) {
      req.userRecord.previousAvatarUrl = req.userRecord.avatarUrl;
    }

    let finalAvatarUrl: string | null = null;

    if (sourceBuffer) {
      const aiResult = await aiStylizeAvatar({
        imageBuffer: sourceBuffer,
        mimeType: sourceMime,
        style,
      });

      if (aiResult.ok && aiResult.dataUrl) {
        const match = aiResult.dataUrl.match(
          /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/
        );
        if (match) {
          const outMime = match[1].toLowerCase();
          const outBuf = Buffer.from(match[2], 'base64');
          if (validateImageMagicBytes(outBuf, outMime) && !containsDangerousActiveContent(outBuf)) {
            const outExt = outMime.includes('png') ? 'png' : 'jpg';
            const fileName = `avatar_stylized_${crypto.randomBytes(8).toString('hex')}_${Date.now()}.${outExt}`;
            if (isSupabaseConfigured()) {
              const uploaded = await uploadAvatarToSupabaseStorage(
                fileName,
                outBuf,
                outMime === 'image/jpg' ? 'image/jpeg' : outMime
              );
              if (uploaded) {
                finalAvatarUrl = uploaded;
              }
              if (!isProductionRuntime()) {
                const avatarsDir = path.resolve(getAvatarsDir());
                const targetPath = path.resolve(avatarsDir, fileName);
                if (targetPath.startsWith(avatarsDir + path.sep)) {
                  fs.writeFileSync(targetPath, outBuf);
                }
              }
            } else {
              const avatarsDir = path.resolve(getAvatarsDir());
              const targetPath = path.resolve(avatarsDir, fileName);
              if (targetPath.startsWith(avatarsDir + path.sep)) {
                fs.writeFileSync(targetPath, outBuf);
                finalAvatarUrl = `/api/avatars/${fileName}`;
              }
            }
          }
        }
      }
    }

    if (!finalAvatarUrl) {
      if (style === 'anime') {
        finalAvatarUrl = '/assets/aistudio/Satoru_Gojo_a52b09f9.jpeg';
      } else if (style === 'gaming') {
        finalAvatarUrl = '/assets/aistudio/Game_Streamer_9920a294.jpeg';
      } else {
        finalAvatarUrl = '/assets/aistudio/Itachi_bb1e8553.jpeg';
      }
    }

    req.userRecord.avatarUrl = finalAvatarUrl;

    if (isSupabaseConfigured()) {
      const upd = await updateUserInSupabase(req.userRecord.id, {
        avatarUrl: finalAvatarUrl,
        previousAvatarUrl: req.userRecord.previousAvatarUrl,
      });
      if (!upd.ok) {
        req.userRecord.avatarUrl = prevAvatar;
        req.userRecord.previousAvatarUrl = prevPreviousAvatar;
        res.status(503).json({
          error: upd.error || 'تعذّر حفظ الصورة المحوّلة في قاعدة البيانات.',
        });
        return;
      }
    } else {
      saveDb();
    }

    const stylizeMeta = await getUserProfileMeta(req.userRecord.id);
    await saveUserProfileMeta(req.userRecord.id, {
      ...stylizeMeta,
      avatarUrl: finalAvatarUrl,
      previousAvatarUrl: req.userRecord.previousAvatarUrl ?? null,
    });

    const publicUser = await buildPublicUserWithAccess(req.userRecord);
    res.json({
      ok: true,
      avatarUrl: finalAvatarUrl,
      user: publicUser,
      stylizedStyle: style,
    });
  });

  // Revert avatar to previous image
  app.post('/api/user/avatar/revert', requireAuth, async (req, res) => {
    if (!req.userRecord) {
      res.status(401).json({ error: 'غير مصرح.' });
      return;
    }

    const revertMeta = await getUserProfileMeta(req.userRecord.id);
    const effectiveCurrent =
      revertMeta.avatarUrl !== undefined ? revertMeta.avatarUrl : req.userRecord.avatarUrl ?? null;
    const effectivePrevious =
      revertMeta.previousAvatarUrl !== undefined
        ? revertMeta.previousAvatarUrl
        : req.userRecord.previousAvatarUrl ?? null;

    if (!effectivePrevious) {
      res.status(400).json({ error: 'لا توجد صورة سابقة للاستعادة.' });
      return;
    }

    const currentAvatar = effectiveCurrent;
    const prevPreviousAvatar = effectivePrevious;
    req.userRecord.avatarUrl = prevPreviousAvatar;
    req.userRecord.previousAvatarUrl = currentAvatar;

    if (isSupabaseConfigured()) {
      const upd = await updateUserInSupabase(req.userRecord.id, {
        avatarUrl: req.userRecord.avatarUrl,
        previousAvatarUrl: req.userRecord.previousAvatarUrl,
      });
      if (!upd.ok) {
        req.userRecord.avatarUrl = currentAvatar;
        req.userRecord.previousAvatarUrl = prevPreviousAvatar;
        res.status(503).json({
          error: upd.error || 'تعذّر استعادة الصورة السابقة في قاعدة البيانات.',
        });
        return;
      }
    } else {
      saveDb();
    }

    await saveUserProfileMeta(req.userRecord.id, {
      ...revertMeta,
      avatarUrl: req.userRecord.avatarUrl,
      previousAvatarUrl: req.userRecord.previousAvatarUrl ?? null,
    });

    const publicUser = await buildPublicUserWithAccess(req.userRecord);
    res.json({
      ok: true,
      avatarUrl: req.userRecord.avatarUrl,
      user: publicUser,
    });
  });

  // OAuth (Google & TikTok)
  app.get('/api/auth/oauth/:provider/url', (req, res) => {
    const provider = String(req.params.provider || '').toLowerCase();
    const state = crypto.randomBytes(20).toString('hex');
    const signedState = signOAuthStateToken(provider, state, 600);
    setSessionCookie(req, res, OAUTH_STATE_COOKIE, signedState, 600);
    const redirectUri = `${getAppBaseUrl(req)}/api/auth/oauth/${provider}/callback`;

    if (provider === 'google') {
      if (!isGoogleOAuthConfigured()) {
        res.status(503).json({ error: 'تسجيل الدخول عبر Google غير مضبوط حالياً على الخادم.' });
        return;
      }
      const params = new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        state,
        prompt: 'select_account',
      });
      res.json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` });
      return;
    }

    if (provider === 'tiktok') {
      if (!isTikTokOAuthConfigured()) {
        res.status(503).json({ error: 'تسجيل الدخول عبر TikTok غير مضبوط حالياً على الخادم.' });
        return;
      }
      const params = new URLSearchParams({
        client_key: process.env.TIKTOK_CLIENT_KEY!.trim(),
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'user.info.basic',
        state,
      });
      res.json({ url: `https://www.tiktok.com/v2/auth/authorize/?${params.toString()}` });
      return;
    }

    res.status(400).json({ error: 'Unsupported OAuth provider.' });
  });

  app.get('/api/auth/oauth/:provider/callback', async (req, res) => {
    const provider = String(req.params.provider || '').toLowerCase();
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const stateCookie = parseCookieHeader(req.headers.cookie, OAUTH_STATE_COOKIE);
    clearSessionCookie(req, res, OAUTH_STATE_COOKIE);

    const stateValid = Boolean(
      code && state && stateCookie && verifyOAuthStateToken(stateCookie, provider, state)
    );
    if (!stateValid) {
      res
        .status(400)
        .setHeader('Content-Type', 'text/html; charset=utf-8')
        .send(
          renderOAuthPopupResultHtml({
            ok: false,
            provider,
            error: 'فشل التحقق من حالة OAuth.',
          })
        );
      return;
    }

    try {
      const redirectUri = `${getAppBaseUrl(req)}/api/auth/oauth/${provider}/callback`;
      let email = '';
      let username = '';

      if (provider === 'google') {
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            code,
            client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
            client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
            redirect_uri: redirectUri,
            grant_type: 'authorization_code',
          }),
          signal: AbortSignal.timeout(10_000),
        });
        const tokenData = (await tokenRes.json()) as { access_token?: string };
        if (!tokenRes.ok || !tokenData.access_token) {
          throw new Error('Google token exchange failed.');
        }
        const userRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
          signal: AbortSignal.timeout(10_000),
        });
        const profile = (await userRes.json()) as {
          email?: string;
          name?: string;
          verified_email?: boolean;
        };
        if (!profile.email) {
          throw new Error('Google profile email missing.');
        }
        // FIX: never trust an unverified Google email (prevents admin-invite hijacking)
        if (profile.verified_email !== true) {
          throw new Error('Google email is not verified.');
        }
        email = profile.email.toLowerCase();
        username = profile.name || email.split('@')[0];
      } else if (provider === 'tiktok') {
        const tokenRes = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_key: process.env.TIKTOK_CLIENT_KEY!.trim(),
            client_secret: process.env.TIKTOK_CLIENT_SECRET!.trim(),
            code,
            grant_type: 'authorization_code',
            redirect_uri: redirectUri,
          }),
          signal: AbortSignal.timeout(10_000),
        });
        const tokenData = (await tokenRes.json()) as {
          access_token?: string;
          open_id?: string;
        };
        if (!tokenRes.ok || !tokenData.access_token) {
          throw new Error('TikTok token exchange failed.');
        }
        const openId = tokenData.open_id || crypto.randomBytes(6).toString('hex');
        email = `tiktok_${openId}@oauth.krypton-ff.local`;
        username = `TikTok_${openId.slice(0, 8)}`;
      } else {
        throw new Error('Unsupported provider.');
      }

      const randomPwHash = hashPassword(crypto.randomBytes(24).toString('hex'));
      let userRecord: StoredUserRecord;
      if (isSupabaseConfigured()) {
        const upserted = await upsertOAuthUserInSupabase({
          id: crypto.randomUUID(),
          email,
          username,
          authProvider: provider === 'tiktok' ? 'tiktok' : 'google',
          passwordHash: randomPwHash,
        });
        if (!upserted.ok) throw new Error(upserted.error);
        userRecord = upserted.user;
      } else {
        const db = getDb();
        let existing = db.users.find((u) => u.email.toLowerCase() === email);
        const nowIso = new Date().toISOString();
        if (!existing) {
          const oauthUserId = crypto.randomUUID();
          existing = {
            id: oauthUserId,
            username,
            fullName: username,
            email,
            phone: '',
            role: 'user',
            status: 'active',
            passwordHash: randomPwHash,
            emailVerified: true,
            verificationToken: null,
            verificationExpiresAt: null,
            resetToken: null,
            resetExpiresAt: null,
            authProvider: provider === 'tiktok' ? 'tiktok' : 'google',
            termsAcceptedAt: nowIso,
            lastLoginAt: nowIso,
            tokenVersion: 1,
            createdAt: nowIso,
          };
          db.users.push(existing);
        } else {
          existing.emailVerified = true;
          existing.lastLoginAt = nowIso;
        }
        saveDb();
        userRecord = existing;
      }

      // Check persistent VPN ban status + admin exemption + VPN strike counting on OAuth login
      const oauthIsAdmin =
        isDesignatedAdminEmail(email) ||
        Boolean(await resolveLiveAdminAccess(userRecord));
      if (!oauthIsAdmin) {
        const banState = await isAccountVpnBanned(userRecord.id, { bypassCache: true }).catch(() => ({
          banned: false,
          record: null,
        }));
        if (banState.banned) {
          throw new Error('YOU ARE BANNED');
        }
        const oauthVerdict = await evaluateIpAccess({
          ip: resolveTrustedClientIp(req),
          path: req.originalUrl,
          method: req.method,
        });
        if (oauthVerdict.blocked) {
          const strikeOutcome = await enforceVpnStrikeAndMaybeBan({
            user: userRecord,
            isAdmin: false,
            verdict: oauthVerdict,
            req,
            attemptKind: 'login',
          });
          if (strikeOutcome.banned) {
            throw new Error('YOU ARE BANNED');
          }
          throw new Error('يرجى إيقاف تشغيل VPN للتمكن من الدخول إلى KRYPTON FF.');
        }
      }
      if (userRecord.status === 'suspended' && !oauthIsAdmin) {
        throw new Error('تم تعليق هذا الحساب مؤقتاً من قبل الإدارة.');
      }

      const activeAdminAccess = await activatePendingAdminInviteForVerifiedUser(
        userRecord,
        true
      );
      const desiredRole: 'user' | 'admin' =
        isDesignatedAdminEmail(email) || Boolean(activeAdminAccess) ? 'admin' : 'user';
      if (userRecord.role !== desiredRole) {
        userRecord.role = desiredRole;
        if (isSupabaseConfigured()) {
          await updateUserInSupabase(userRecord.id, { role: desiredRole }).catch(() => {});
        } else {
          saveDb();
        }
      }
      await assignInitialBannerIfMissing(userRecord.id).catch(() => null);
      const publicUser = await buildPublicUserWithAccess(userRecord);

      // FIX: use the same configurable session lifetime as the other login routes
      const sec = await getSecuritySettings();
      const maxAgeSec = (sec.sessionDefaultHours || 24) * 3600;
      const sessionToken = signAuthToken(
        {
          sub: userRecord.id,
          role: publicUser.role,
          email: userRecord.email,
          tokenVersion: userRecord.tokenVersion ?? 1,
        },
        maxAgeSec
      );
      setSessionCookie(req, res, USER_SESSION_COOKIE, sessionToken, maxAgeSec);

      const { telemetry: oauthTelemetry } = await recordClientActivity(req, {
        userId: userRecord.id,
        userEmail: userRecord.email,
        action: 'login_success',
        status: 'success',
        detail: `Authenticated via ${provider} OAuth`,
        updateUserLastSeen: userRecord,
      });

      await recordLoginAttempt({
        email: userRecord.email,
        ip: oauthTelemetry.ip,
        ipSource: oauthTelemetry.ipSource,
        success: true,
        method: 'oauth',
        userAgent: oauthTelemetry.device.userAgent || undefined,
        browser: oauthTelemetry.device.browser,
        os: oauthTelemetry.device.os,
        deviceCategory: oauthTelemetry.device.deviceCategory,
        country: oauthTelemetry.geo.country,
        region: oauthTelemetry.geo.region,
        city: oauthTelemetry.geo.city,
        timezone: oauthTelemetry.geo.timezone,
        geoSource: oauthTelemetry.geo.source,
        userId: userRecord.id,
        settings: sec,
      }).catch(() => {});

      res
        .setHeader('Content-Type', 'text/html; charset=utf-8')
        .send(renderOAuthPopupResultHtml({ ok: true, provider }));
    } catch (err) {
      void recordClientActivity(req, {
        action: 'login_failed',
        status: 'error',
        detail: `OAuth ${provider} login failed`,
        skipExternalGeo: true,
      });
      res
        .status(500)
        .setHeader('Content-Type', 'text/html; charset=utf-8')
        .send(
          renderOAuthPopupResultHtml({
            ok: false,
            provider,
            error: err instanceof Error ? err.message : 'OAuth authentication failed.',
          })
        );
    }
  });

  // --------------------------------------------------
  // COMPLAINTS & USER NOTIFICATIONS
  // --------------------------------------------------

  app.post('/api/complaints', requireAuth, complaintSubmitLimiter, async (req, res) => {
    if (!req.userRecord) {
      res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
      return;
    }

    const isAdminReq = Boolean(req.adminAccess);
    const sys = await getSystemSettings();
    if (sys.maintenanceMode && !isAdminReq) {
      res.status(503).json({
        error: sys.maintenanceMessage || 'المنصة في وضع الصيانة المجدولة حالياً.',
        maintenanceMode: true,
      });
      return;
    }
    const gate = await checkFeatureGate(['complaints'], isAdminReq);
    if (!gate.allowed) {
      res.status(gate.status).json({
        error: gate.error,
        featureDisabled: true,
        featureId: gate.featureId,
        alertTitle: gate.alertTitle,
        alertMessage: gate.alertMessage,
      });
      return;
    }
    if (!sys.complaintsEnabled && !isAdminReq) {
      res.status(503).json({
        error: 'قسم الشكاوى والدعم معطّل مؤقتاً من قبل الإدارة.',
        featureDisabled: true,
        featureId: 'complaints',
        alertTitle: 'غير متوفر حالياً',
        alertMessage: 'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.',
      });
      return;
    }

    const parsed = CreateComplaintSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'يرجى كتابة عنوان وتفاصيل الشكوى بشكل صحيح.',
      });
      return;
    }

    const attachmentCheck = validateComplaintAttachment(
      parsed.data.attachmentDataUrl,
      parsed.data.attachmentName
    );
    if (!attachmentCheck.ok) {
      res.status(400).json({ error: attachmentCheck.error });
      return;
    }

    // Prevent rapid duplicate ticket spam with identical title inside 2 minutes
    const recentMine = isSupabaseConfigured()
      ? await listComplaintsByUserInSupabase(req.userRecord.id).catch(() => [])
      : getDb().complaints.filter((c) => c.userId === req.userRecord!.id);
    const duplicate = recentMine.find(
      (c) =>
        c.title.trim().toLowerCase() === parsed.data.title.trim().toLowerCase() &&
        Date.now() - new Date(c.createdAt).getTime() < 2 * 60_000
    );
    if (duplicate) {
      res.status(429).json({
        error: `تم إرسال بلاغ مشابه قبل قليل برقم المتابعة ${duplicate.complaintCode}. يرجى انتظار دقيقتين قبل إعادة الإرسال.`,
      });
      return;
    }

    const aiSettings = isSupabaseConfigured()
      ? await getAiSettingsFromSupabase()
      : getDb().aiSettings;

    const now = new Date().toISOString();
    const complaint: Complaint = {
      id: crypto.randomUUID(),
      complaintCode: generateCode('CMP'),
      userId: req.userRecord.id,
      userEmail: req.userRecord.email,
      userName: req.userRecord.fullName || req.userRecord.username,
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
          senderName: req.userRecord.fullName || req.userRecord.username,
          body: parsed.data.details,
          ...(attachmentCheck.attachment ? { attachment: attachmentCheck.attachment } : {}),
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    if (aiSettings.autoReplyEnabled) {
      const autoReplyText = buildComplaintAutoReply(complaint, aiSettings.autoReplyTemplate);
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

  app.get('/api/complaints/my', requireAuth, async (req, res) => {
    if (!req.userRecord) {
      res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    try {
      const complaints = isSupabaseConfigured()
        ? await listComplaintsByUserInSupabase(req.userRecord.id)
        : getDb().complaints.filter((c) => c.userId === req.userRecord!.id);
      res.json({ complaints });
    } catch (err) {
      console.error('GET /api/complaints/my failed:', err);
      res.status(500).json({ error: 'تعذّر تحميل الشكاوى حالياً.' });
    }
  });

  app.post('/api/complaints/:id/messages', requireAuth, async (req, res) => {
    if (!req.userRecord) {
      res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
      return;
    }
    const parsed = ComplaintFollowUpSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'أدخل نص الرسالة أولاً.' });
      return;
    }

    const complaintId = String(req.params.id || '');
    const db = getDb();
    const complaint = isSupabaseConfigured()
      ? await findComplaintByIdInSupabase(complaintId)
      : db.complaints.find((c) => c.id === complaintId) ?? null;

    if (!complaint) {
      res.status(404).json({ error: 'الشكوى غير موجودة.' });
      return;
    }
    if (complaint.userId !== req.userRecord.id) {
      await recordSecurityEvent({
        category: 'idor_attempt',
        severity: 'high',
        message: `Blocked unauthorized complaint reply access attempt (complaintId=${complaintId})`,
        ip: getClientIp(req),
        method: req.method,
        path: req.originalUrl,
        actorEmail: req.userRecord.email,
        userId: req.userRecord.id,
      });
      res.status(404).json({ error: 'الشكوى غير موجودة.' });
      return;
    }

    const now = new Date().toISOString();
    complaint.messages.push({
      id: crypto.randomUUID(),
      senderRole: 'user',
      senderName: req.userRecord.fullName || req.userRecord.username,
      body: parsed.data.body,
      createdAt: now,
    });
    complaint.updatedAt = now;
    if (complaint.status === 'closed') {
      complaint.status = 'in_progress';
    }

    if (isSupabaseConfigured()) {
      await persistComplaintToSupabase(complaint);
    } else {
      saveDb();
    }

    res.json({ complaint });
  });

  app.get('/api/notifications/my', requireAuth, async (req, res) => {
    if (!req.userRecord) {
      res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    try {
      const notifications = isSupabaseConfigured()
        ? await listNotificationsByUserInSupabase(req.userRecord.id)
        : getDb().notifications.filter((n) => n.userId === req.userRecord!.id);
      const unreadCount = notifications.filter((n) => !n.read).length;
      res.json({ notifications, unreadCount });
    } catch (err) {
      console.error('GET /api/notifications/my failed:', err);
      res.status(500).json({ error: 'تعذّر تحميل الإشعارات حالياً.' });
    }
  });

  app.post('/api/notifications/read', requireAuth, async (req, res) => {
    if (!req.userRecord) {
      res.status(401).json({ error: 'يجب تسجيل الدخول أولاً.' });
      return;
    }
    const notificationId =
      typeof req.body?.notificationId === 'string' ? req.body.notificationId : null;

    if (isSupabaseConfigured()) {
      await markNotificationsReadInSupabase(req.userRecord.id, notificationId);
    } else {
      const db = getDb();
      for (const n of db.notifications) {
        if (n.userId === req.userRecord.id && (!notificationId || n.id === notificationId)) {
          n.read = true;
        }
      }
      for (const c of db.complaints) {
        if (c.userId === req.userRecord.id) {
          c.unreadByUser = false;
        }
      }
      saveDb();
    }
    res.json({ ok: true });
  });

  // --------------------------------------------------
  // KRYPTON AI CHAT
  // --------------------------------------------------

  app.post('/api/ai/chat', aiLimiter, optionalAuth, async (req, res) => {
    const isAdminReq = Boolean(req.adminAccess);
    const sys = await getSystemSettings();
    if (sys.maintenanceMode && !isAdminReq) {
      res.status(503).json({
        error: sys.maintenanceMessage || 'المنصة في وضع الصيانة المجدولة حالياً.',
        maintenanceMode: true,
      });
      return;
    }
    const gate = await checkFeatureGate(['ai_assistant'], isAdminReq);
    if (!gate.allowed) {
      res.status(gate.status).json({
        error: gate.error,
        featureDisabled: true,
        featureId: gate.featureId,
        alertTitle: gate.alertTitle,
        alertMessage: gate.alertMessage,
      });
      return;
    }

    const aiSettings = isSupabaseConfigured()
      ? await getAiSettingsFromSupabase()
      : getDb().aiSettings;

    if ((!sys.aiEnabled || !aiSettings.aiEnabled) && !isAdminReq) {
      res.status(503).json({
        error: 'مساعد KRYPTON AI معطّل مؤقتاً من قبل الإدارة.',
        featureDisabled: true,
        featureId: 'ai_assistant',
        alertTitle: 'غير متوفر حالياً',
        alertMessage: 'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.',
      });
      return;
    }

    const parsed = AiChatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'اكتب رسالتك للمساعد أولاً.' });
      return;
    }

    let sessionId = parsed.data.sessionId || crypto.randomUUID();
    const db = getDb();

    let convo: AiConversationRecord | null = isSupabaseConfigured()
      ? await findAiConversationBySessionInSupabase(sessionId)
      : db.aiConversations.find((c) => c.sessionId === sessionId) ?? null;

    // Strict per-user memory isolation: never reuse a session belonging to a different user
    const currentUserId = req.userRecord?.id ?? null;
    if (convo && convo.userId && convo.userId !== currentUserId) {
      convo = null;
      sessionId = crypto.randomUUID();
    }

    const existingTurns = convo?.turns || [];

    let userComplaints: Complaint[] = [];
    if (req.userRecord) {
      userComplaints = isSupabaseConfigured()
        ? await listComplaintsByUserInSupabase(req.userRecord.id)
        : db.complaints.filter((c) => c.userId === req.userRecord!.id);
    }

    const aiRes = await generateKryptonAiReply({
      message: parsed.data.message,
      history: existingTurns,
      clientContext: parsed.data.clientContext,
      userContext: {
        signedIn: Boolean(req.userRecord),
        username: req.userRecord?.fullName || req.userRecord?.username,
        complaints: userComplaints,
      },
      knowledgeBase: aiSettings.knowledgeBase,
      providerConfig: aiSettings.providerConfig,
    });

    if (!aiRes.ok) {
      res.status(aiRes.status).json({ error: aiRes.error });
      return;
    }

    const now = new Date().toISOString();
    const nextTurns = [
      ...existingTurns,
      { role: 'user' as const, text: parsed.data.message, createdAt: now },
      {
        role: 'assistant' as const,
        text: aiRes.reply,
        createdAt: new Date(Date.now() + 100).toISOString(),
      },
    ].slice(-40);

    if (!convo) {
      convo = {
        id: crypto.randomUUID(),
        sessionId,
        userId: req.userRecord?.id ?? null,
        userEmail: req.userRecord?.email ?? null,
        turns: nextTurns,
        escalatedToAdmin: aiRes.escalateSuggested,
        updatedAt: now,
      };
      if (!isSupabaseConfigured()) {
        db.aiConversations.unshift(convo);
      }
    } else {
      convo.turns = nextTurns;
      convo.escalatedToAdmin = convo.escalatedToAdmin || aiRes.escalateSuggested;
      convo.updatedAt = now;
    }

    if (isSupabaseConfigured()) {
      await persistAiConversationToSupabase(convo).catch(() => {});
    } else {
      saveDb();
    }

    res.json({
      sessionId,
      reply: aiRes.reply,
      escalateSuggested: aiRes.escalateSuggested,
      dataSource: aiRes.dataSource,
      verifiedFacts: aiRes.verifiedFacts,
      diagnosis: aiRes.diagnosis,
      suggestions: aiRes.suggestions,
      usedFallback: aiRes.usedFallback,
    });
  });

  // --------------------------------------------------
  // ADMIN DASHBOARD ROUTES (/api/admin/*)
  // --------------------------------------------------

  app.use('/api/admin', requireAdmin);

  app.get('/api/admin/overview', requirePermission('overview'), async (_req, res) => {
    const db = getDb();
    const [
      users,
      recentChecks,
      pubgChecks,
      dnaCards,
      complaints,
      aiConversations,
      aiSettings,
      providerCfg,
      pubgProviderCfg,
      allowlist,
      auditLogs,
      verifSettings,
      systemSettings,
      ffConfigured,
      pubgConfigured,
      supabaseHealth,
      profilesMeta,
    ] = await Promise.all([
      isSupabaseConfigured() ? listAllUsersFromSupabase(500) : Promise.resolve(db.users),
      isSupabaseConfigured() ? listRecentCheckLogsFromSupabase(250) : Promise.resolve(db.checkLogs),
      isSupabaseConfigured()
        ? listRecentPubgCheckLogsFromSupabase(250)
        : Promise.resolve(db.pubgCheckLogs),
      isSupabaseConfigured()
        ? listDnaCardsInSupabase({ limit: 300 })
        : Promise.resolve(db.dnaCards.slice(0, 300)),
      isSupabaseConfigured() ? listAllComplaintsInSupabase() : Promise.resolve(db.complaints),
      isSupabaseConfigured()
        ? listAiConversationsFromSupabase(60)
        : Promise.resolve(db.aiConversations),
      isSupabaseConfigured() ? getAiSettingsFromSupabase() : Promise.resolve(db.aiSettings),
      resolveActiveProviderConfig(),
      resolveActivePubgProviderConfig(),
      isSupabaseConfigured()
        ? listAdminAllowlistFromSupabase()
        : Promise.resolve(db.adminAllowlist),
      isSupabaseConfigured()
        ? listAuditLogsFromSupabase(100)
        : Promise.resolve(db.adminAuditLogs),
      getVerificationSettings(),
      getSystemSettings(),
      isFreeFireApiConfiguredAsync(),
      isPubgApiConfiguredAsync(),
      isSupabaseConfigured()
        ? checkSupabaseHealth()
        : Promise.resolve({ connected: false, latencyMs: null, error: null }),
      getAllUserProfilesMeta({ bypassCache: true }),
    ]);

    const supabaseConnected = Boolean(supabaseHealth?.connected);
    const lastSuccessfulAuraCheck = recentChecks.find(
      (c) => c.success !== false && Boolean(c.checkedAt)
    );

    const liveStatus = await buildAdminSystemStatusReport(
      {
        getApiManagerOverview,
        getActivePubgProvider: async () =>
          pubgProviderCfg ? toPublicPubgProviderConfig(pubgProviderCfg) : null,
        isFreeFireConfigured: () => Promise.resolve(ffConfigured),
        isPubgConfigured: () => Promise.resolve(pubgConfigured),
        isSupabaseConfigured,
        checkDatabase: async () => {
          if (!isSupabaseConfigured()) {
            return {
              connected: true,
              latencyMs: 0,
              reason: null,
              label: 'local-store',
            };
          }
          return {
            connected: supabaseConnected,
            latencyMs: supabaseHealth.latencyMs ?? null,
            reason: supabaseHealth.error || null,
            label: 'supabase',
          };
        },
        probeHttp: defaultProbeHttp,
        lastSuccessfulAuraCheckAt: lastSuccessfulAuraCheck?.checkedAt || null,
      },
      { live: false }
    );

    const aiMetrics = getAiRuntimeMetrics();
    const [apiManager, aiIntegrations] = await Promise.all([
      getApiManagerOverview().catch(() => null),
      getAiIntegrationsOverview().catch(() => undefined),
    ]);
    const testedProviders = (apiManager?.providers || []).filter(
      (p) => (p.avgLatencyMs ?? 0) > 0 || (p.lastLatencyMs ?? 0) > 0
    );
    const avgResponseTimeMs =
      testedProviders.length > 0
        ? Math.round(
            testedProviders.reduce(
              (acc, p) => acc + ((p.avgLatencyMs && p.avgLatencyMs > 0 ? p.avgLatencyMs : p.lastLatencyMs) || 0),
              0
            ) / testedProviders.length
          )
        : liveStatus.primaryProvider.latencyMs ?? 0;

    const stats = computeOverviewStats({
      users,
      checkLogs: recentChecks,
      pubgCheckLogs: pubgChecks,
      dnaCardsCount: dnaCards.length,
      complaints,
      aiConversationsCount: aiConversations.length,
      aiRequestsTotal: aiMetrics.requestsTotal,
      providerAvailable: liveStatus.primaryProvider.status === 'ONLINE',
      pubgProviderAvailable: liveStatus.pubgProvider.status === 'ONLINE',
      avgResponseTimeMs,
    });

    const charts = buildChartsPayload({
      users,
      checkLogs: recentChecks,
      pubgCheckLogs: pubgChecks,
      dnaCards,
    });

    const recentUsers = buildAdminUserSummaries({
      users: users.slice(0, 50),
      complaints,
      allowlist,
      dnaCards,
      profilesMeta,
    });

    res.json({
      stats,
      charts,
      recentChecks,
      pubgChecks,
      dnaCards,
      complaints,
      aiConversations,
      aiSettings: {
        ...aiSettings,
        providerConfig: aiSettings.providerConfig
          ? {
              ...aiSettings.providerConfig,
              apiKey: aiSettings.providerConfig.apiKey
                ? maskReference(aiSettings.providerConfig.apiKey)
                : '',
            }
          : undefined,
        metrics: aiMetrics,
      },
      aiIntegrations,
      apiProvider: toPublicProviderConfig(providerCfg, { includeKeyMeta: true }),
      pubgProvider: pubgProviderCfg
        ? toPublicPubgProviderConfig(pubgProviderCfg)
        : null,
      systemSettings,
      supabaseConnected,
      recentUsers,
      recentAuditLogs: auditLogs,
      liveStatus,
      systemHealth: {
        freeFireApi:
          liveStatus.primaryProvider.status === 'ONLINE'
            ? 'healthy'
            : liveStatus.primaryProvider.status === 'DEGRADED'
            ? 'degraded'
            : liveStatus.primaryProvider.status === 'CHECKING'
            ? 'untested'
            : !ffConfigured
            ? 'unconfigured'
            : 'error',
        pubgApi:
          liveStatus.pubgProvider.status === 'ONLINE'
            ? 'healthy'
            : liveStatus.pubgProvider.status === 'DEGRADED'
            ? 'degraded'
            : !pubgConfigured || !pubgProviderCfg
            ? 'unconfigured'
            : liveStatus.pubgProvider.status === 'CHECKING'
            ? 'untested'
            : 'error',
        supabase: !isSupabaseConfigured()
          ? 'unconfigured'
          : supabaseConnected
          ? 'healthy'
          : 'error',
        resendMail: process.env.RESEND_API_KEY?.trim() ? 'healthy' : 'unconfigured',
        aiAssistant: isAiAssistantConfigured() ? 'healthy' : 'unconfigured',
        humanVerification: verifSettings.enabled ? 'active' : 'disabled',
      },
    });
  });

  // Independent Live Service & Provider Status Check
  app.get('/api/admin/system-status', requirePermission('overview'), async (req, res) => {
    const live = String(req.query.live || '').toLowerCase() === 'true';
    const db = getDb();
    const recentChecks = isSupabaseConfigured()
      ? await listRecentCheckLogsFromSupabase(20).catch(() => db.checkLogs.slice(0, 20))
      : db.checkLogs.slice(0, 20);
    const lastSuccessfulAuraCheck = recentChecks.find(
      (c) => c.success !== false && Boolean(c.checkedAt)
    );

    const report = await buildAdminSystemStatusReport(
      {
        getApiManagerOverview,
        getActivePubgProvider: async () => {
          const p = await resolveActivePubgProviderConfig();
          return p ? toPublicPubgProviderConfig(p) : null;
        },
        isFreeFireConfigured: isFreeFireApiConfiguredAsync,
        isPubgConfigured: isPubgApiConfiguredAsync,
        isSupabaseConfigured,
        checkDatabase: async () => {
          if (!isSupabaseConfigured()) {
            try {
              const current = getDb();
              return {
                connected: Array.isArray(current.users),
                latencyMs: 0,
                reason: null,
                label: 'local-store',
              };
            } catch (err) {
              return {
                connected: false,
                latencyMs: null,
                reason: err instanceof Error ? err.message : 'Local store read error',
                label: 'local-store',
              };
            }
          }
          const h = await checkSupabaseHealth();
          return {
            connected: h.connected,
            latencyMs: h.latencyMs ?? null,
            reason: h.error || null,
            label: 'supabase',
          };
        },
        probeHttp: defaultProbeHttp,
        lastSuccessfulAuraCheckAt: lastSuccessfulAuraCheck?.checkedAt || null,
      },
      { live }
    );

    res.json(report);
  });

  // Admin: Users (cursor-based pagination, default 25, max 100)
  app.get('/api/admin/users', requirePermission('users'), async (req, res) => {
    const db = getDb();
    const [users, complaints, allowlist, dnaCards] = await Promise.all([
      isSupabaseConfigured() ? listAllUsersFromSupabase(500) : Promise.resolve(db.users),
      isSupabaseConfigured() ? listAllComplaintsInSupabase() : Promise.resolve(db.complaints),
      isSupabaseConfigured()
        ? listAdminAllowlistFromSupabase()
        : Promise.resolve(db.adminAllowlist),
      isSupabaseConfigured()
        ? listDnaCardsInSupabase({ limit: 500 })
        : Promise.resolve(db.dnaCards),
    ]);
    let summaries = buildAdminUserSummaries({
      users,
      complaints,
      allowlist,
      dnaCards,
      profilesMeta: await getAllUserProfilesMeta({ bypassCache: true }),
    }).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.id.localeCompare(b.id));

    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    if (search) {
      summaries = summaries.filter((u) =>
        `${u.username} ${u.fullName || ''} ${u.email} ${u.phone || ''} ${u.favoriteUid || ''}`
          .toLowerCase()
          .includes(search)
      );
    }
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : '';
    if (statusFilter === 'active' || statusFilter === 'suspended') {
      summaries = summaries.filter((u) => u.status === statusFilter);
    }

    const total = summaries.length;
    const rawLimit = Number(req.query.limit);
    const limit = Math.min(100, Math.max(1, Number.isFinite(rawLimit) && rawLimit > 0 ? Math.round(rawLimit) : 25));
    const cursor = typeof req.query.cursor === 'string' ? req.query.cursor.trim() : '';
    let startIdx = 0;
    if (cursor) {
      const idx = summaries.findIndex((u) => u.id === cursor);
      if (idx >= 0) startIdx = idx + 1;
    }
    const page = summaries.slice(startIdx, startIdx + limit);
    const hasMore = startIdx + limit < total;
    const nextCursor = hasMore && page.length > 0 ? page[page.length - 1].id : null;

    res.json({ users: page, items: page, nextCursor, hasMore, total });
  });

  app.get('/api/admin/users/:id/detail', requirePermission('users'), async (req, res) => {
    const userId = String(req.params.id || '');
    const db = getDb();
    let user: StoredUserRecord | null = null;
    if (isSupabaseConfigured()) {
      const lookup = await lookupUserByIdInSupabase(userId);
      if (!lookup.ok) {
        respondSupabaseUserError(
          res,
          lookup,
          'تعذّر الاتصال بقاعدة البيانات لجلب بيانات المستخدم.'
        );
        return;
      }
      user = lookup.user;
    } else {
      user = db.users.find((u) => u.id === userId) ?? null;
    }

    if (!user) {
      res.status(404).json({ error: 'المستخدم غير موجود.' });
      return;
    }

    const [complaints, checkLogs, pubgCheckLogs, dnaCards, allowlist] =
      await Promise.all([
        isSupabaseConfigured()
          ? listComplaintsByUserInSupabase(userId)
          : Promise.resolve(db.complaints.filter((c) => c.userId === userId)),
        isSupabaseConfigured()
          ? listRecentCheckLogsFromSupabase(200).then((logs) =>
              logs.filter((l) => l.userId === userId)
            )
          : Promise.resolve(db.checkLogs.filter((l) => l.userId === userId)),
        isSupabaseConfigured()
          ? listRecentPubgCheckLogsFromSupabase(200).then((logs) =>
              logs.filter((l) => l.userId === userId)
            )
          : Promise.resolve(db.pubgCheckLogs.filter((l) => l.userId === userId)),
        isSupabaseConfigured()
          ? listDnaCardsInSupabase({ userId, limit: 100 })
          : Promise.resolve(db.dnaCards.filter((d) => d.userId === userId)),
        isSupabaseConfigured()
          ? listAdminAllowlistFromSupabase()
          : Promise.resolve(db.adminAllowlist),
      ]);

    const [summary] = buildAdminUserSummaries({
      users: [user],
      complaints,
      allowlist,
      dnaCards,
      profilesMeta: await getAllUserProfilesMeta({ bypassCache: true }),
    });

    const remoteActivity = isSupabaseConfigured()
      ? await listUserActivitiesFromSupabase({ userId, limit: 50 }).catch(() => null)
      : null;
    const recentActivity =
      remoteActivity ?? getBufferedUserActivities(150).filter((a) => a.userId === userId).slice(0, 50);

    res.json({
      user: summary,
      checkLogs,
      pubgCheckLogs,
      complaints,
      dnaCards,
      recentActivity,
    });
  });

  app.patch('/api/admin/users/:id/status', requirePermission('users'), async (req, res) => {
    const userId = String(req.params.id || '').trim();
    const statusSchema = z.object({
      status: z.enum(['active', 'suspended']),
    });
    const parsedStatus = statusSchema.safeParse(req.body);
    if (!userId || !parsedStatus.success) {
      res.status(400).json({ error: 'حالة الحساب المطلوبة غير صالحة.' });
      return;
    }
    const nextStatus = parsedStatus.data.status;
    const db = getDb();
    let user: StoredUserRecord | null = null;
    if (isSupabaseConfigured()) {
      const lookup = await lookupUserByIdInSupabase(userId);
      if (!lookup.ok) {
        respondSupabaseUserError(
          res,
          lookup,
          'تعذّر الاتصال بقاعدة البيانات للتحقق من المستخدم.'
        );
        return;
      }
      user = lookup.user;
    } else {
      user = db.users.find((u) => u.id === userId) ?? null;
    }

    if (!user) {
      res.status(404).json({ error: 'المستخدم غير موجود.' });
      return;
    }

    if (user.id === req.userRecord?.id && nextStatus === 'suspended') {
      res.status(400).json({ error: 'لا يمكنك تعليق حسابك الشخصي.' });
      return;
    }

    user.status = nextStatus;
    user.tokenVersion = (user.tokenVersion ?? 1) + 1;
    if (isSupabaseConfigured()) {
      await updateUserInSupabase(user.id, {
        status: nextStatus,
        tokenVersion: user.tokenVersion,
      });
      invalidateUserCache(user.id);
    } else {
      saveDb();
    }
    if (nextStatus === 'active') {
      await unbanAccountManually({
        userId: user.id,
        adminEmail: req.userRecord?.email ?? 'admin',
        resetStrikes: true,
      }).catch(() => {});
    }

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: nextStatus === 'suspended' ? 'USER_SUSPENDED' : 'USER_REACTIVATED',
      targetType: 'user',
      targetId: user.id,
      targetEmail: user.email,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, status: nextStatus });
  });

  // Admin: Allowlist & RBAC (Super Admin Only)
  app.get('/api/admin/admins', requireSuperAdmin, async (_req, res) => {
    const admins = isSupabaseConfigured()
      ? await listAdminAllowlistFromSupabase()
      : getDb().adminAllowlist;
    res.json({
      admins: admins.map(toPublicAllowlistEntry),
      ownerEmails: getOwnerAdminEmailsFromEnv(),
      allPermissions: ALL_ADMIN_PERMISSIONS,
      defaultRolePermissions: DEFAULT_ROLE_PERMISSIONS,
    });
  });

  app.post('/api/admin/admins/invite', requireSuperAdmin, async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const adminRole = (['super_admin', 'admin', 'moderator'].includes(req.body?.adminRole)
      ? req.body.adminRole
      : 'admin') as AdminRole;

    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'أدخل بريداً إلكترونياً صالحاً.' });
      return;
    }

    const requestedPerms = Array.isArray(req.body?.permissions)
      ? (req.body.permissions.filter((p: unknown) =>
          ALL_ADMIN_PERMISSIONS.includes(p as AdminPermission)
        ) as AdminPermission[])
      : DEFAULT_ROLE_PERMISSIONS[adminRole];

    const permissions =
      adminRole === 'super_admin'
        ? [...ALL_ADMIN_PERMISSIONS]
        : requestedPerms.length > 0
        ? requestedPerms
        : [...DEFAULT_ROLE_PERMISSIONS[adminRole]];

    let existingUser: StoredUserRecord | null = null;
    if (isSupabaseConfigured()) {
      const lookup = await lookupUserByEmailInSupabase(email);
      if (!lookup.ok) {
        respondSupabaseUserError(
          res,
          lookup,
          'تعذّر الاتصال بقاعدة البيانات للتحقق من حالة حساب المدعو.'
        );
        return;
      }
      existingUser = lookup.user;
    } else {
      existingUser = getDb().users.find((u) => u.email.toLowerCase() === email) ?? null;
    }

    const now = new Date().toISOString();
    const isAlreadyVerified = Boolean(existingUser?.emailVerified);
    const rawInviteToken = crypto.randomBytes(16).toString('hex');

    const entry: StoredAdminAllowlistRecord = {
      id: crypto.randomUUID(),
      email,
      adminRole,
      permissions,
      inviteStatus: isAlreadyVerified ? 'active' : 'pending_invite',
      accountStatus: 'active',
      invitedByEmail: req.userRecord?.email || 'super_admin',
      addedAt: now,
      acceptedAt: isAlreadyVerified ? now : null,
      lastLoginAt: null,
      inviteTokenHash: isAlreadyVerified ? null : hashToken(rawInviteToken),
      inviteExpiresAt: isAlreadyVerified
        ? null
        : new Date(Date.now() + 7 * 86_400_000).toISOString(),
    };

    if (isSupabaseConfigured()) {
      const upserted = await upsertAdminAllowlistInSupabase(entry);
      if (!upserted.ok) {
        res.status(500).json({ error: upserted.error });
        return;
      }
    } else {
      const db = getDb();
      const idx = db.adminAllowlist.findIndex((a) => a.email.toLowerCase() === email);
      if (idx >= 0) {
        db.adminAllowlist[idx] = {
          ...db.adminAllowlist[idx],
          ...entry,
          id: db.adminAllowlist[idx].id,
        };
      } else {
        db.adminAllowlist.unshift(entry);
      }
      saveDb();
    }

    if (existingUser && isAlreadyVerified && existingUser.role !== 'admin') {
      existingUser.role = 'admin';
      if (isSupabaseConfigured()) {
        await updateUserInSupabase(existingUser.id, { role: 'admin' }).catch(() => {});
      } else {
        saveDb();
      }
    }

    if (!isAlreadyVerified && process.env.RESEND_API_KEY?.trim()) {
      await sendEmailWithResend({
        to: email,
        subject: 'دعوة إدارية إلى لوحة تحكم KRYPTON FF',
        html: `<div style="background:#171717;color:#FFFFFF;padding:24px;font-family:sans-serif;direction:rtl;"><h2>دعوة انضمام للإدارة</h2><p>تمت دعوتك بصلاحية <strong style="color:#D4AF37;">${adminRole}</strong> على منصة KRYPTON FF.</p><p>سجّل حسابك أو أكّد بريدك الإلكتروني للدخول إلى لوحة الإدارة.</p></div>`,
      }).catch(() => {});
    }

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'super_admin',
      actorRole: 'super_admin',
      action: 'ADMIN_INVITED',
      targetType: 'admin_allowlist',
      targetEmail: email,
      details: { adminRole, permissions },
      ipAddress: getClientIp(req),
    });

    res.status(201).json({
      message: isAlreadyVerified
        ? `تم منح صلاحيات ${adminRole} للمستخدم ${email} وتفعيلها فوراً.`
        : `تمت دعوة ${email} بنجاح (سيتم التفعيل تلقائياً عند تأكيد بريده).`,
    });
  });

  app.post('/api/admin/admins/:id/resend-invite', requireSuperAdmin, async (req, res) => {
    const id = String(req.params.id || '');
    const list = isSupabaseConfigured()
      ? await listAdminAllowlistFromSupabase()
      : getDb().adminAllowlist;
    const entry = list.find((a) => a.id === id);
    if (!entry) {
      res.status(404).json({ error: 'السجل غير موجود.' });
      return;
    }

    if (process.env.RESEND_API_KEY?.trim()) {
      await sendEmailWithResend({
        to: entry.email,
        subject: 'تذكير: دعوة الإدارة في KRYPTON FF',
        html: `<div style="background:#171717;color:#FFFFFF;padding:24px;font-family:sans-serif;direction:rtl;"><h2>تذكير بدعوة الإدارة</h2><p>بريدك (${entry.email}) مدعو بصلاحية ${entry.adminRole}. أنشئ أو فعّل حسابك بنفس البريد للدخول.</p></div>`,
      }).catch(() => {});
    }

    res.json({ message: `تمت إعادة إرسال الدعوة إلى ${entry.email}.` });
  });

  app.patch('/api/admin/admins/:id', requireSuperAdmin, async (req, res) => {
    const id = String(req.params.id || '');
    const db = getDb();
    const list = isSupabaseConfigured()
      ? await listAdminAllowlistFromSupabase()
      : db.adminAllowlist;
    const entry = list.find((a) => a.id === id);
    if (!entry) {
      res.status(404).json({ error: 'المشرف غير موجود.' });
      return;
    }

    const ownerEmails = getOwnerAdminEmailsFromEnv();
    if (
      ownerEmails.includes(entry.email.toLowerCase()) &&
      (req.body?.accountStatus === 'suspended' ||
        (req.body?.adminRole && req.body.adminRole !== 'super_admin'))
    ) {
      res.status(400).json({
        error: 'لا يمكن تعليق أو تخفيض صلاحية المالك الأساسي المعرف في البيئة.',
      });
      return;
    }

    if (
      req.body?.adminRole &&
      ['super_admin', 'admin', 'moderator'].includes(req.body.adminRole)
    ) {
      entry.adminRole = req.body.adminRole;
      if (entry.adminRole === 'super_admin') {
        entry.permissions = [...ALL_ADMIN_PERMISSIONS];
      }
    }
    if (Array.isArray(req.body?.permissions) && entry.adminRole !== 'super_admin') {
      entry.permissions = req.body.permissions.filter((p: unknown) =>
        ALL_ADMIN_PERMISSIONS.includes(p as AdminPermission)
      );
    }
    if (req.body?.accountStatus === 'active' || req.body?.accountStatus === 'suspended') {
      entry.accountStatus = req.body.accountStatus;
    }

    if (isSupabaseConfigured()) {
      const saved = await upsertAdminAllowlistInSupabase(entry);
      if (!saved.ok) {
        res.status(500).json({ error: saved.error });
        return;
      }
    } else {
      saveDb();
    }

    const targetUserLookup = isSupabaseConfigured()
      ? await lookupUserByEmailInSupabase(entry.email.toLowerCase())
      : {
          ok: true as const,
          user:
            db.users.find((u) => u.email.toLowerCase() === entry.email.toLowerCase()) ??
            null,
        };
    if (targetUserLookup.ok && targetUserLookup.user) {
      const targetUser = targetUserLookup.user;
      const shouldBeAdmin =
        isDesignatedAdminEmail(entry.email) ||
        (targetUser.emailVerified &&
          entry.inviteStatus === 'active' &&
          entry.accountStatus === 'active');
      const nextUserRole: 'user' | 'admin' = shouldBeAdmin ? 'admin' : 'user';
      const roleChanged = targetUser.role !== nextUserRole;
      const bumpTokenVersion = entry.accountStatus === 'suspended';
      if (roleChanged || bumpTokenVersion) {
        targetUser.role = nextUserRole;
        if (bumpTokenVersion) {
          targetUser.tokenVersion = (targetUser.tokenVersion ?? 1) + 1;
        }
        if (isSupabaseConfigured()) {
          await updateUserInSupabase(targetUser.id, {
            role: nextUserRole,
            ...(bumpTokenVersion ? { tokenVersion: targetUser.tokenVersion } : {}),
          }).catch(() => {});
        } else {
          saveDb();
        }
      }
    }

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'super_admin',
      actorRole: 'super_admin',
      action: 'ADMIN_UPDATED',
      targetType: 'admin_allowlist',
      targetId: entry.id,
      targetEmail: entry.email,
      details: { adminRole: entry.adminRole, accountStatus: entry.accountStatus },
      ipAddress: getClientIp(req),
    });

    res.json({ admin: toPublicAllowlistEntry(entry) });
  });

  app.delete('/api/admin/admins/:id', requireSuperAdmin, async (req, res) => {
    const id = String(req.params.id || '');
    const db = getDb();
    const list = isSupabaseConfigured()
      ? await listAdminAllowlistFromSupabase()
      : db.adminAllowlist;
    const entry = list.find((a) => a.id === id);
    if (!entry) {
      res.status(404).json({ error: 'المشرف غير موجود.' });
      return;
    }
    if (getOwnerAdminEmailsFromEnv().includes(entry.email.toLowerCase())) {
      res.status(400).json({ error: 'لا يمكن حذف المالك الأساسي للمنصة.' });
      return;
    }

    if (isSupabaseConfigured()) {
      const del = await deleteAdminAllowlistInSupabase(id);
      if (!del.ok) {
        res.status(500).json({ error: del.error });
        return;
      }
    } else {
      db.adminAllowlist = db.adminAllowlist.filter((a) => a.id !== id);
      saveDb();
    }

    const revokedUserLookup = isSupabaseConfigured()
      ? await lookupUserByEmailInSupabase(entry.email.toLowerCase())
      : {
          ok: true as const,
          user:
            db.users.find((u) => u.email.toLowerCase() === entry.email.toLowerCase()) ??
            null,
        };
    if (revokedUserLookup.ok && revokedUserLookup.user && !isDesignatedAdminEmail(entry.email)) {
      const revokedUser = revokedUserLookup.user;
      revokedUser.role = 'user';
      revokedUser.tokenVersion = (revokedUser.tokenVersion ?? 1) + 1;
      if (isSupabaseConfigured()) {
        await updateUserInSupabase(revokedUser.id, {
          role: 'user',
          tokenVersion: revokedUser.tokenVersion,
        }).catch(() => {});
      } else {
        saveDb();
      }
    }

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'super_admin',
      actorRole: 'super_admin',
      action: 'ADMIN_REVOKED',
      targetType: 'admin_allowlist',
      targetId: entry.id,
      targetEmail: entry.email,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true });
  });

  // Admin: KRYPTON DNA Cards
  app.get('/api/admin/dna', requirePermission('dna'), async (req, res) => {
    const gameParam = req.query.game === 'freefire' || req.query.game === 'pubg' ? req.query.game : undefined;
    const db = getDb();
    const dnaCards: DnaCardRecord[] = isSupabaseConfigured()
      ? await listDnaCardsInSupabase({ game: gameParam, limit: 300 })
      : db.dnaCards
          .filter((c) => (!gameParam ? true : c.game === gameParam))
          .slice(0, 300);
    res.json({ dnaCards });
  });

  // Admin: Complaints (cursor-based pagination, default 25, max 100)
  app.get('/api/admin/complaints', requirePermission('complaints'), async (req, res) => {
    const db = getDb();
    let list = isSupabaseConfigured()
      ? await listAllComplaintsInSupabase()
      : [...db.complaints];
    list.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.id.localeCompare(b.id));

    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    if (search) {
      list = list.filter((c) =>
        `${c.complaintCode} ${c.title || ''} ${c.details || ''} ${c.userEmail} ${c.userName || ''} ${c.category || ''}`
          .toLowerCase()
          .includes(search)
      );
    }
    const status = typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : '';
    if (status && ['new', 'in_progress', 'replied', 'closed'].includes(status)) {
      list = list.filter((c) => c.status === status);
    }

    const total = list.length;
    const rawLimit = Number(req.query.limit);
    const limit = Math.min(100, Math.max(1, Number.isFinite(rawLimit) && rawLimit > 0 ? Math.round(rawLimit) : 25));
    const cursor = typeof req.query.cursor === 'string' ? req.query.cursor.trim() : '';
    let startIdx = 0;
    if (cursor) {
      const idx = list.findIndex((c) => c.id === cursor);
      if (idx >= 0) startIdx = idx + 1;
    }
    const page = list.slice(startIdx, startIdx + limit);
    const hasMore = startIdx + limit < total;
    const nextCursor = hasMore && page.length > 0 ? page[page.length - 1].id : null;

    res.json({ complaints: page, items: page, nextCursor, hasMore, total });
  });

  app.post('/api/admin/complaints/:id/reply', requirePermission('complaints'), async (req, res) => {
    const complaintId = String(req.params.id || '');
    const reply = String(req.body?.reply ?? '').trim();
    const nextStatus = ['new', 'in_progress', 'replied', 'closed'].includes(req.body?.status)
      ? req.body.status
      : 'replied';

    if (reply.length < 2) {
      res.status(400).json({ error: 'أدخل نص الرد أولاً.' });
      return;
    }

    const db = getDb();
    const complaint = isSupabaseConfigured()
      ? await findComplaintByIdInSupabase(complaintId)
      : db.complaints.find((c) => c.id === complaintId) ?? null;

    if (!complaint) {
      res.status(404).json({ error: 'الشكوى غير موجودة.' });
      return;
    }

    const now = new Date().toISOString();
    complaint.messages.push({
      id: crypto.randomUUID(),
      senderRole: 'admin',
      senderName: req.userRecord?.fullName || req.userRecord?.username || 'KRYPTON Admin',
      body: reply,
      createdAt: now,
    });
    complaint.status = nextStatus;
    complaint.unreadByUser = true;
    complaint.updatedAt = now;

    const note: UserNotification = {
      id: crypto.randomUUID(),
      userId: complaint.userId,
      type: 'complaint_reply',
      title: `رد الإدارة على الشكوى ${complaint.complaintCode}`,
      body: reply.slice(0, 180),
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
      details: { complaintCode: complaint.complaintCode, status: nextStatus },
      ipAddress: getClientIp(req),
    });

    res.json({ complaint });
  });

  app.patch('/api/admin/complaints/:id/status', requirePermission('complaints'), async (req, res) => {
    const complaintId = String(req.params.id || '');
    const status = req.body?.status;
    if (!['new', 'in_progress', 'replied', 'closed'].includes(status)) {
      res.status(400).json({ error: 'حالة الشكوى غير صالحة.' });
      return;
    }

    const db = getDb();
    const complaint = isSupabaseConfigured()
      ? await findComplaintByIdInSupabase(complaintId)
      : db.complaints.find((c) => c.id === complaintId) ?? null;

    if (!complaint) {
      res.status(404).json({ error: 'الشكوى غير موجودة.' });
      return;
    }

    complaint.status = status;
    complaint.updatedAt = new Date().toISOString();
    if (isSupabaseConfigured()) {
      await persistComplaintToSupabase(complaint);
    } else {
      saveDb();
    }

    res.json({ complaint });
  });

  // Admin: AI Settings, Knowledge Base & Test
  app.patch('/api/admin/ai-settings', requirePermission('ai'), async (req, res) => {
    const db = getDb();

    let validatedBaseUrlOverride: string | null = null;
    if (typeof req.body?.providerConfig?.baseUrl === 'string' && req.body.providerConfig.baseUrl.trim()) {
      const candidateUrl = req.body.providerConfig.baseUrl.trim();
      const urlCheck = await assertSafeExternalHttpsUrl(candidateUrl);
      if (!urlCheck.valid) {
        await recordSecurityEvent({
          category: 'ssrf_attempt',
          severity: 'high',
          message: `Blocked unsafe AI provider URL update: ${urlCheck.error}`,
          ip: getClientIp(req),
          method: req.method,
          path: req.originalUrl,
          actorEmail: req.userRecord?.email ?? null,
          userId: req.userRecord?.id ?? null,
          details: { candidateUrl },
        });
        res.status(400).json({ error: urlCheck.error });
        return;
      }
      validatedBaseUrlOverride = urlCheck.normalizedBase;
    }

    const applyAiSettingsPatch = (current: typeof DEFAULT_AI_SETTINGS) => {
      const normalized = {
        ...DEFAULT_AI_SETTINGS,
        ...(current || {}),
      };
      const baseUrl =
        validatedBaseUrlOverride ??
        normalized.providerConfig?.baseUrl ??
        'https://api.openai.com/v1';
      const nextProviderConfig = req.body?.providerConfig
        ? {
            enabled:
              typeof req.body.providerConfig.enabled === 'boolean'
                ? req.body.providerConfig.enabled
                : normalized.providerConfig?.enabled ?? false,
            baseUrl,
            apiKey:
              typeof req.body.providerConfig.apiKey === 'string' &&
              req.body.providerConfig.apiKey.trim() &&
              !req.body.providerConfig.apiKey.includes('****')
                ? req.body.providerConfig.apiKey.trim()
                : normalized.providerConfig?.apiKey ?? '',
            model:
              typeof req.body.providerConfig.model === 'string' &&
              req.body.providerConfig.model.trim()
                ? req.body.providerConfig.model.trim().slice(0, 100)
                : normalized.providerConfig?.model ?? 'gpt-4o-mini',
          }
        : normalized.providerConfig;

      return {
        aiEnabled:
          typeof req.body?.aiEnabled === 'boolean' ? req.body.aiEnabled : normalized.aiEnabled,
        autoReplyEnabled:
          typeof req.body?.autoReplyEnabled === 'boolean'
            ? req.body.autoReplyEnabled
            : normalized.autoReplyEnabled,
        autoReplyTemplate:
          typeof req.body?.autoReplyTemplate === 'string' && req.body.autoReplyTemplate.trim()
            ? req.body.autoReplyTemplate.trim().slice(0, 1000)
            : normalized.autoReplyTemplate,
        rateLimitPerMinute:
          typeof req.body?.rateLimitPerMinute === 'number' && req.body.rateLimitPerMinute >= 1
            ? Math.min(200, Math.round(req.body.rateLimitPerMinute))
            : normalized.rateLimitPerMinute,
        knowledgeBase: Array.isArray(req.body?.knowledgeBase)
          ? req.body.knowledgeBase
          : normalized.knowledgeBase,
        providerConfig: nextProviderConfig,
      };
    };

    let next: typeof DEFAULT_AI_SETTINGS;
    if (isSupabaseConfigured()) {
      const saved = await updateAppSettingAtomicallyInSupabase(
        'ai_settings',
        DEFAULT_AI_SETTINGS,
        (current) => applyAiSettingsPatch(current)
      );
      if (!saved.ok) {
        res.status(500).json({ error: saved.error || 'تعذّر حفظ إعدادات الذكاء الاصطناعي في قاعدة البيانات.' });
        return;
      }
      next = saved.value;
      db.aiSettings = next;
    } else {
      next = await withAppSettingLock('ai_settings', async () => {
        const updated = applyAiSettingsPatch(db.aiSettings);
        db.aiSettings = updated;
        saveDb();
        return updated;
      });
    }

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'AI_SETTINGS_UPDATED',
      targetType: 'ai_settings',
      details: {
        aiEnabled: next.aiEnabled,
        providerEnabled: Boolean(next.providerConfig?.enabled),
        providerBaseUrl: next.providerConfig?.baseUrl,
      },
      ipAddress: getClientIp(req),
    });

    res.json({
      aiSettings: {
        ...next,
        providerConfig: next.providerConfig
          ? {
              ...next.providerConfig,
              apiKey: next.providerConfig.apiKey
                ? maskReference(next.providerConfig.apiKey)
                : '',
            }
          : undefined,
        metrics: getAiRuntimeMetrics(),
      },
    });
  });

  app.get('/api/admin/ai/kb', requirePermission('ai'), async (_req, res) => {
    const db = getDb();
    let current = db.aiSettings;
    if (isSupabaseConfigured()) {
      const strict = await getAppSettingStrictFromSupabase<typeof DEFAULT_AI_SETTINGS>('ai_settings');
      current =
        strict.ok && strict.found && strict.value
          ? { ...DEFAULT_AI_SETTINGS, ...strict.value }
          : await getAiSettingsFromSupabase();
    }
    res.json({ knowledgeBase: current.knowledgeBase || [] });
  });

  app.post('/api/admin/ai/kb', requirePermission('ai'), async (req, res) => {
    const rawKeywords = req.body?.keywords;
    const keywords: string[] = Array.isArray(rawKeywords)
      ? rawKeywords.map((k) => String(k).trim()).filter(Boolean)
      : typeof rawKeywords === 'string'
      ? rawKeywords
          .split(',')
          .map((k) => k.trim())
          .filter(Boolean)
      : [];

    const newItem = {
      id: `kb-${crypto.randomBytes(4).toString('hex')}`,
      question: String(req.body?.question || '').trim(),
      answer: String(req.body?.answer || '').trim(),
      category: String(req.body?.category || 'general').trim(),
      keywords,
      source: 'admin' as const,
      updatedAt: new Date().toISOString(),
      active: req.body?.active !== false,
    };

    if (!newItem.question || !newItem.answer) {
      res.status(400).json({ error: 'Question and answer are required.' });
      return;
    }

    const db = getDb();
    let next: typeof DEFAULT_AI_SETTINGS;
    if (isSupabaseConfigured()) {
      const saved = await updateAppSettingAtomicallyInSupabase(
        'ai_settings',
        DEFAULT_AI_SETTINGS,
        (current) => {
          const normalized = { ...DEFAULT_AI_SETTINGS, ...(current || {}) };
          const kb = Array.isArray(normalized.knowledgeBase) ? [...normalized.knowledgeBase] : [];
          kb.push(newItem);
          return { ...normalized, knowledgeBase: kb };
        }
      );
      if (!saved.ok) {
        res.status(500).json({ error: saved.error || 'تعذّر حفظ قاعدة المعرفة في قاعدة البيانات.' });
        return;
      }
      next = saved.value;
      db.aiSettings = next;
    } else {
      next = await withAppSettingLock('ai_settings', async () => {
        const kb = Array.isArray(db.aiSettings.knowledgeBase) ? [...db.aiSettings.knowledgeBase] : [];
        kb.push(newItem);
        const updated = { ...db.aiSettings, knowledgeBase: kb };
        db.aiSettings = updated;
        saveDb();
        return updated;
      });
    }

    res.status(201).json({ item: newItem, knowledgeBase: next.knowledgeBase || [] });
  });

  app.put('/api/admin/ai/kb/:id', requirePermission('ai'), async (req, res) => {
    const id = String(req.params.id || '');
    const db = getDb();
    let notFound = false;
    let updatedItem: NonNullable<typeof DEFAULT_AI_SETTINGS.knowledgeBase>[number] | null = null;

    const applyUpdate = (current: typeof DEFAULT_AI_SETTINGS) => {
      notFound = false;
      updatedItem = null;
      const normalized = { ...DEFAULT_AI_SETTINGS, ...(current || {}) };
      const kb = Array.isArray(normalized.knowledgeBase) ? [...normalized.knowledgeBase] : [];
      const idx = kb.findIndex((i) => i.id === id);
      if (idx === -1) {
        notFound = true;
        return normalized;
      }
      const rawKeywords = req.body?.keywords;
      const nextKeywords =
        rawKeywords === undefined
          ? kb[idx].keywords
          : Array.isArray(rawKeywords)
          ? rawKeywords.map((k) => String(k).trim()).filter(Boolean)
          : typeof rawKeywords === 'string'
          ? rawKeywords
              .split(',')
              .map((k) => k.trim())
              .filter(Boolean)
          : kb[idx].keywords;

      const updated = {
        ...kb[idx],
        question: req.body?.question !== undefined ? String(req.body.question).trim() : kb[idx].question,
        answer: req.body?.answer !== undefined ? String(req.body.answer).trim() : kb[idx].answer,
        category: req.body?.category !== undefined ? String(req.body.category).trim() : kb[idx].category,
        keywords: nextKeywords,
        source: 'admin' as const,
        updatedAt: new Date().toISOString(),
        active: req.body?.active !== undefined ? Boolean(req.body.active) : kb[idx].active,
      };
      kb[idx] = updated;
      updatedItem = updated;
      return { ...normalized, knowledgeBase: kb };
    };

    let next: typeof DEFAULT_AI_SETTINGS;
    if (isSupabaseConfigured()) {
      const saved = await updateAppSettingAtomicallyInSupabase(
        'ai_settings',
        DEFAULT_AI_SETTINGS,
        (current) => applyUpdate(current)
      );
      if (notFound) {
        res.status(404).json({ error: 'Knowledge base item not found.' });
        return;
      }
      if (!saved.ok) {
        res.status(500).json({ error: saved.error || 'تعذّر تحديث قاعدة المعرفة في قاعدة البيانات.' });
        return;
      }
      next = saved.value;
      db.aiSettings = next;
    } else {
      next = await withAppSettingLock('ai_settings', async () => {
        const updated = applyUpdate(db.aiSettings);
        if (!notFound) {
          db.aiSettings = updated;
          saveDb();
        }
        return updated;
      });
      if (notFound) {
        res.status(404).json({ error: 'Knowledge base item not found.' });
        return;
      }
    }

    res.json({ item: updatedItem, knowledgeBase: next.knowledgeBase || [] });
  });

  app.delete('/api/admin/ai/kb/:id', requirePermission('ai'), async (req, res) => {
    const id = String(req.params.id || '');
    const db = getDb();
    let next: typeof DEFAULT_AI_SETTINGS;
    if (isSupabaseConfigured()) {
      const saved = await updateAppSettingAtomicallyInSupabase(
        'ai_settings',
        DEFAULT_AI_SETTINGS,
        (current) => {
          const normalized = { ...DEFAULT_AI_SETTINGS, ...(current || {}) };
          const kb = Array.isArray(normalized.knowledgeBase) ? [...normalized.knowledgeBase] : [];
          return { ...normalized, knowledgeBase: kb.filter((i) => i.id !== id) };
        }
      );
      if (!saved.ok) {
        res.status(500).json({ error: saved.error || 'تعذّر حذف العنصر من قاعدة المعرفة في قاعدة البيانات.' });
        return;
      }
      next = saved.value;
      db.aiSettings = next;
    } else {
      next = await withAppSettingLock('ai_settings', async () => {
        const kb = Array.isArray(db.aiSettings.knowledgeBase) ? [...db.aiSettings.knowledgeBase] : [];
        const updated = { ...db.aiSettings, knowledgeBase: kb.filter((i) => i.id !== id) };
        db.aiSettings = updated;
        saveDb();
        return updated;
      });
    }

    res.json({ ok: true, knowledgeBase: next.knowledgeBase || [] });
  });

  app.post('/api/admin/ai/test', requirePermission('ai'), async (req, res) => {
    const db = getDb();
    const current = isSupabaseConfigured() ? await getAiSettingsFromSupabase() : db.aiSettings;
    const test = await testKryptonAiConnection(current.providerConfig);
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'AI_CONNECTION_TESTED',
      targetType: 'ai',
      details: { ok: test.ok, model: test.model, latencyMs: test.latencyMs },
      ipAddress: getClientIp(req),
    });
    res.json({ test, metrics: getAiRuntimeMetrics() });
  });

  // Admin: AI Integrations (OpenAI ChatGPT & Anthropic Claude)
  const AiIntegrationProviderParamSchema = z.enum(['openai', 'anthropic']);
  const AiIntegrationUpdateSchema = z
    .object({
      enabled: z.boolean().optional(),
      apiKey: z.string().trim().min(8).max(512).optional(),
      clearApiKey: z.boolean().optional(),
      model: z.string().trim().min(2).max(120).optional(),
      baseUrl: z.string().trim().url().max(300).optional(),
      timeoutMs: z.number().int().min(3000).max(60000).optional(),
      maxOutputTokens: z.number().int().min(64).max(8192).optional(),
      temperature: z.number().min(0).max(2).nullable().optional(),
    })
    .strict();

  app.get('/api/admin/ai-integrations', requirePermission('ai_integrations'), aiIntegrationsLimiter, async (_req, res) => {
    const overview = await getAiIntegrationsOverview();
    res.json({ integrations: overview });
  });

  app.put('/api/admin/ai-integrations/providers/:provider', requirePermission('ai_integrations'), aiIntegrationsLimiter, async (req, res) => {
    const provParsed = AiIntegrationProviderParamSchema.safeParse(String(req.params.provider || '').trim().toLowerCase());
    if (!provParsed.success) {
      res.status(400).json({ error: 'Invalid AI provider. Expected "openai" or "anthropic".' });
      return;
    }
    const bodyParsed = AiIntegrationUpdateSchema.safeParse(req.body);
    if (!bodyParsed.success) {
      res.status(400).json({
        error: 'Invalid AI integration settings.',
        details: bodyParsed.error.issues.slice(0, 4).map((i) => `${i.path.join('.')}: ${i.message}`),
      });
      return;
    }
    const updated = await updateAiIntegrationProvider(provParsed.data, bodyParsed.data);
    if (!updated.ok) {
      res.status(400).json({ error: updated.error });
      return;
    }

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'AI_INTEGRATION_UPDATED',
      targetType: 'ai_integration',
      targetId: provParsed.data,
      details: {
        provider: provParsed.data,
        enabled: updated.overview.providers[provParsed.data].enabled,
        model: updated.overview.providers[provParsed.data].model,
        configured: updated.overview.providers[provParsed.data].configured,
        keyCleared: Boolean(bodyParsed.data.clearApiKey),
        keyUpdated: Boolean(bodyParsed.data.apiKey),
      },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, integrations: updated.overview });
  });

  app.post('/api/admin/ai-integrations/providers/:provider/test', requirePermission('ai_integrations'), aiIntegrationsLimiter, async (req, res) => {
    const provParsed = AiIntegrationProviderParamSchema.safeParse(String(req.params.provider || '').trim().toLowerCase());
    if (!provParsed.success) {
      res.status(400).json({ error: 'Invalid AI provider. Expected "openai" or "anthropic".' });
      return;
    }
    const draftSchema = z
      .object({
        apiKey: z.string().trim().min(8).max(512).optional(),
        model: z.string().trim().min(2).max(120).optional(),
        baseUrl: z.string().trim().url().max(300).optional(),
      })
      .strict();
    const draftParsed = draftSchema.safeParse(req.body || {});
    if (!draftParsed.success) {
      res.status(400).json({ error: 'Invalid test parameters.' });
      return;
    }

    const result = await testAiIntegrationConnection(provParsed.data, {
      draftApiKey: draftParsed.data.apiKey,
      draftModel: draftParsed.data.model,
      draftBaseUrl: draftParsed.data.baseUrl,
    });

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'AI_INTEGRATION_TESTED',
      targetType: 'ai_integration',
      targetId: provParsed.data,
      details: {
        provider: provParsed.data,
        ok: result.test.ok,
        httpStatus: result.test.httpStatus,
        latencyMs: result.test.latencyMs,
        model: result.test.model,
      },
      ipAddress: getClientIp(req),
    });

    res.json({ test: result.test, integrations: result.overview });
  });

  app.post('/api/admin/ai-integrations/default', requirePermission('ai_integrations'), aiIntegrationsLimiter, async (req, res) => {
    const parsed = z.object({ provider: AiIntegrationProviderParamSchema }).strict().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid default provider. Expected "openai" or "anthropic".' });
      return;
    }
    const updated = await setDefaultAiIntegrationProvider(parsed.data.provider);
    if (!updated.ok) {
      res.status(400).json({ error: updated.error });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'AI_INTEGRATION_DEFAULT_CHANGED',
      targetType: 'ai_integration',
      targetId: parsed.data.provider,
      details: { defaultProvider: parsed.data.provider },
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true, integrations: updated.overview });
  });

  app.post('/api/admin/ai-integrations/routing', requirePermission('ai_integrations'), aiIntegrationsLimiter, async (req, res) => {
    const schema = z
      .object({
        defaultProvider: AiIntegrationProviderParamSchema.optional(),
        fallbackProvider: AiIntegrationProviderParamSchema.nullable().optional(),
        automaticFailover: z.boolean().optional(),
      })
      .strict();
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid AI routing settings.' });
      return;
    }
    const updated = await updateAiRoutingSettings(parsed.data);
    if (!updated.ok) {
      res.status(400).json({ error: updated.error });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'AI_ROUTING_UPDATED',
      targetType: 'ai_integration',
      details: {
        defaultProvider: updated.overview.defaultProvider,
        fallbackProvider: updated.overview.fallbackProvider,
        automaticFailover: updated.overview.automaticFailover,
      },
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true, integrations: updated.overview });
  });

  // Admin: Encrypted API Credentials Manager & Custom REST API Builder
  const CredentialServiceTypeSchema = z.enum([
    'openai',
    'anthropic',
    'gemini',
    'freefire',
    'pubg',
    'custom_rest',
    'external_website',
  ]);
  const CredentialAuthMethodSchema = z.enum(['none', 'bearer', 'api_key_header', 'query_param']);
  const CredentialHttpMethodSchema = z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);
  const CredentialStringRecordSchema = z.record(z.string().max(120), z.string().max(1000)).optional();
  const CredentialCreateSchema = z
    .object({
      name: z.string().trim().min(2).max(120),
      serviceType: CredentialServiceTypeSchema,
      serviceName: z.string().trim().max(120).optional(),
      description: z.string().trim().max(400).optional(),
      apiKey: z.string().trim().max(1024).nullable().optional(),
      clearApiKey: z.boolean().optional(),
      envVarName: z.string().trim().max(64).nullable().optional(),
      baseUrl: z.string().trim().url().max(400),
      endpoint: z.string().trim().max(300).optional(),
      httpMethod: CredentialHttpMethodSchema.optional(),
      authMethod: CredentialAuthMethodSchema.optional(),
      authHeader: z.string().trim().max(80).optional(),
      authPrefix: z.string().max(40).optional(),
      authParamName: z.string().trim().max(60).optional(),
      modelName: z.string().trim().max(120).nullable().optional(),
      headers: CredentialStringRecordSchema,
      queryParams: CredentialStringRecordSchema,
      jsonBody: z.string().max(8000).nullable().optional(),
      responseMapping: CredentialStringRecordSchema,
      associatedProviderId: z.string().trim().max(120).nullable().optional(),
      associatedService: z.string().trim().max(120).nullable().optional(),
      timeoutMs: z.number().int().min(1500).max(30000).optional(),
      maxRetries: z.number().int().min(0).max(3).optional(),
      rateLimitPerMinute: z.number().int().min(1).max(600).optional(),
      enabled: z.boolean().optional(),
    })
    .strict();

  app.post('/api/admin/credentials/verify-autoconfig', requirePermission('api_credentials'), aiIntegrationsLimiter, async (req, res) => {
    const schema = z
      .object({
        name: z.string().trim().min(2).max(100),
        serviceType: z.enum(['openai', 'anthropic', 'gemini', 'freefire', 'pubg', 'custom_rest', 'external_website']),
        apiKey: z.string().trim().min(4).max(1024),
        baseUrl: z.string().trim().optional(),
        endpoint: z.string().trim().optional(),
      })
      .strict();
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid verification payload. Name, serviceType, and apiKey are required.' });
      return;
    }
    const result = await verifyAndAutoConfigureCredential(parsed.data);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.get('/api/admin/credentials', requirePermission('api_credentials'), aiIntegrationsLimiter, async (_req, res) => {
    const overview = await getApiCredentialsOverview();
    res.json(overview);
  });

  app.post('/api/admin/credentials', requirePermission('api_credentials'), aiIntegrationsLimiter, async (req, res) => {
    const parsed = CredentialCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid API credential configuration.',
        details: parsed.error.issues.slice(0, 4).map((i) => `${i.path.join('.')}: ${i.message}`),
      });
      return;
    }
    const created = await createApiCredential(parsed.data);
    if (!created.ok) {
      res.status(400).json({ error: created.error });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'API_CREDENTIAL_CREATED',
      targetType: 'api_credential',
      targetId: created.credential.id,
      details: {
        name: created.credential.name,
        serviceType: created.credential.serviceType,
        hasStoredKey: created.credential.hasStoredKey,
        envVarName: created.credential.envVarName,
      },
      ipAddress: getClientIp(req),
    });
    res.status(201).json({ ok: true, credential: created.credential, ...created.overview });
  });

  app.put('/api/admin/credentials/:id', requirePermission('api_credentials'), aiIntegrationsLimiter, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const parsed = CredentialCreateSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid API credential update payload.' });
      return;
    }
    const updated = await updateApiCredential(id, parsed.data);
    if (!updated.ok) {
      res.status(updated.notFound ? 404 : 400).json({ error: updated.error });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'API_CREDENTIAL_UPDATED',
      targetType: 'api_credential',
      targetId: id,
      details: {
        name: updated.credential.name,
        enabled: updated.credential.enabled,
        keyUpdated: Boolean(parsed.data.apiKey),
        keyCleared: Boolean(parsed.data.clearApiKey),
      },
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true, credential: updated.credential, ...updated.overview });
  });

  app.post('/api/admin/credentials/:id/rotate', requirePermission('api_credentials'), aiIntegrationsLimiter, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const parsed = z.object({ apiKey: z.string().trim().min(6).max(1024) }).strict().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'A valid new API key is required for rotation.' });
      return;
    }
    const updated = await updateApiCredential(id, { apiKey: parsed.data.apiKey });
    if (!updated.ok) {
      res.status(updated.notFound ? 404 : 400).json({ error: updated.error });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'API_CREDENTIAL_ROTATED',
      targetType: 'api_credential',
      targetId: id,
      details: { name: updated.credential.name },
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true, credential: updated.credential, ...updated.overview });
  });

  app.post('/api/admin/credentials/:id/duplicate', requirePermission('api_credentials'), aiIntegrationsLimiter, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const duplicated = await duplicateApiCredential(id);
    if (!duplicated.ok) {
      res.status(duplicated.notFound ? 404 : 400).json({ error: duplicated.error });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'API_CREDENTIAL_DUPLICATED',
      targetType: 'api_credential',
      targetId: duplicated.credential.id,
      details: { sourceId: id, name: duplicated.credential.name },
      ipAddress: getClientIp(req),
    });
    res.status(201).json({ ok: true, credential: duplicated.credential, ...duplicated.overview });
  });

  app.patch('/api/admin/credentials/:id/status', requirePermission('api_credentials'), aiIntegrationsLimiter, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const parsed = z.object({ enabled: z.boolean() }).strict().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Boolean enabled flag is required.' });
      return;
    }
    const updated = await updateApiCredential(id, { enabled: parsed.data.enabled });
    if (!updated.ok) {
      res.status(updated.notFound ? 404 : 400).json({ error: updated.error });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: parsed.data.enabled ? 'API_CREDENTIAL_ENABLED' : 'API_CREDENTIAL_DISABLED',
      targetType: 'api_credential',
      targetId: id,
      details: { name: updated.credential.name },
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true, credential: updated.credential, ...updated.overview });
  });

  app.post('/api/admin/credentials/:id/test', requirePermission('api_credentials'), aiIntegrationsLimiter, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const result = await testApiCredentialById(id);
    if (!result.ok) {
      res.status(result.notFound ? 404 : 400).json({ error: result.error });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'API_CREDENTIAL_TESTED',
      targetType: 'api_credential',
      targetId: id,
      details: {
        ok: result.test.ok,
        classification: result.test.classification,
        httpStatus: result.test.httpStatus,
        latencyMs: result.test.latencyMs,
      },
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true, test: result.test, ...result.overview });
  });

  app.delete('/api/admin/credentials/:id', requirePermission('api_credentials'), aiIntegrationsLimiter, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const deleted = await deleteApiCredential(id);
    if (!deleted.ok) {
      res.status(deleted.notFound ? 404 : 400).json({ error: deleted.error });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'API_CREDENTIAL_DELETED',
      targetType: 'api_credential',
      targetId: id,
      details: { unlinkedServices: deleted.unlinkedServices },
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true, unlinkedServices: deleted.unlinkedServices, ...deleted.overview });
  });

  const AdminAiChatSchema = z.object({
    message: z.string().trim().min(1).max(3000),
    provider: z.enum(['auto', 'openai', 'anthropic']).optional(),
    history: z
      .array(
        z.object({
          role: z.enum(['user', 'assistant']),
          text: z.string().max(3000),
          createdAt: z.string().optional(),
        })
      )
      .max(20)
      .optional(),
  });

  app.post('/api/admin/ai/chat', requirePermission('ai'), aiLimiter, async (req, res) => {
    const bodyParsed = AdminAiChatSchema.safeParse(req.body);
    if (!bodyParsed.success) {
      res.status(400).json({ error: 'Message is required (max 3000 chars).' });
      return;
    }

    const db = getDb();
    const [current, sys, apiManager, pubgManager, failuresPage] = await Promise.all([
      isSupabaseConfigured() ? getAiSettingsFromSupabase() : Promise.resolve(db.aiSettings),
      getSystemSettings(),
      getApiManagerOverview().catch(() => null),
      getPubgProvidersOverview().catch(() => null),
      getProviderFailureLogsPaginated({ limit: 15, status: 'open' }).catch(() => ({
        items: [],
        total: 0,
        hasMore: false,
        nextCursor: null,
      })),
    ]);
    const metrics = getAiRuntimeMetrics();
    const message = bodyParsed.data.message;
    const history = (bodyParsed.data.history || []).map((t) => ({
      role: t.role,
      text: t.text,
      createdAt: t.createdAt || new Date().toISOString(),
    }));

    const ffProviders = (apiManager?.providers || []).map((p) => ({
      name: p.name,
      role: p.enabled && p.status === 'active' ? ('primary' as const) : ('standby' as const),
      status: p.status,
      healthStatus: p.healthStatus,
      lastHttpStatus: p.lastHttpStatus,
      lastLatencyMs: p.lastLatencyMs,
      lastError: p.lastError ? sanitizeProviderErrorText(p.lastError) : null,
    }));

    const pubgProviders = (pubgManager?.providers || []).map((p) => ({
      name: p.name,
      role: p.enabled && p.status === 'active' ? ('primary' as const) : ('standby' as const),
      status: p.status,
      lastHttpStatus: p.lastHttpStatus,
      lastLatencyMs: p.lastLatencyMs,
      lastError: p.lastError ? sanitizeProviderErrorText(p.lastError) : null,
    }));

    const recentErrors: AdminAiContextReport['recentErrors'] = failuresPage.items.map((f) => ({
      provider: f.providerName || f.providerId,
      httpStatus: f.httpStatus,
      code: f.errorCode || f.healthStatus,
      error: sanitizeProviderErrorText(f.errorMessage),
      time: f.timestamp,
    }));
    if (metrics.lastError) {
      recentErrors.unshift({
        provider: 'KRYPTON AI',
        error: sanitizeProviderErrorText(metrics.lastError),
        time: metrics.lastErrorAt || new Date().toISOString(),
      });
    }

    const activeAlerts = (db.securityAlerts || []).filter((a) => !a.acknowledged);
    const failedAuth24h = (db.loginAttempts || []).filter(
      (l) => !l.success && Date.now() - Date.parse(l.createdAt) < 24 * 60 * 60 * 1000
    ).length;

    const adminContext: AdminAiContextReport = {
      systemHealth: {
        maintenanceMode: sys.maintenanceMode,
        aiEnabled: sys.aiEnabled && current.aiEnabled,
        activeProvidersCount:
          ffProviders.filter((p) => p.status === 'active').length +
          pubgProviders.filter((p) => p.status === 'active').length,
        databaseMode: isSupabaseConfigured() ? 'supabase' : 'local',
        metrics,
      },
      freeFireProviders: ffProviders,
      pubgProviders,
      recentErrors: recentErrors.slice(0, 15),
      recentSecurityAlerts: activeAlerts.slice(0, 10).map((a) => ({
        severity: a.severity,
        category: a.title,
        message: sanitizeProviderErrorText(a.description),
        time: a.createdAt,
      })),
      failedApiRequests: failuresPage.total || (metrics.externalErrorsTotal || 0),
      authFailures24h: failedAuth24h,
      databaseWarnings: isSupabaseConfigured() ? [] : ['Running on local JSON DB state'],
      securityAlertsCount: activeAlerts.length,
    };

    const replyRes = await generateKryptonAdminAiReply({
      message,
      history,
      adminContext,
      providerOverride: bodyParsed.data.provider || 'auto',
      providerConfig: current.providerConfig,
    });

    if (!replyRes.ok) {
      res.status(replyRes.status).json({ error: replyRes.error });
      return;
    }

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'AI_ADMIN_CHAT_USED',
      targetType: 'ai',
      details: {
        querySnippet: message.slice(0, 100),
        severity: replyRes.severity,
        providerUsed: replyRes.providerUsed,
        modelUsed: replyRes.modelUsed,
      },
      ipAddress: getClientIp(req),
    });

    res.json({
      reply: replyRes.reply,
      severity: replyRes.severity,
      suggestedFixes: replyRes.suggestedFixes,
      dataSource: replyRes.dataSource,
      providerUsed: replyRes.providerUsed,
      modelUsed: replyRes.modelUsed,
      httpStatus: replyRes.httpStatus,
      latencyMs: replyRes.latencyMs,
      llmError: replyRes.llmError,
    });
  });

  // Admin: Advanced API Manager (Super Admin Only for provider configuration, keys & switching)
  app.get('/api/admin/api-manager', requireSuperAdmin, async (_req, res) => {
    const manager = await getApiManagerOverview();
    res.json({
      manager: {
        ...manager,
        quickPresets: [
          {
            label: 'AuraFFX (DevYasinX)',
            name: 'AuraFFX (DevYasinX) FF API',
            baseUrl: 'https://auraffxserverinfocheckerapi.onrender.com',
            endpoint: '/api/player',
            httpMethod: 'GET',
            authType: 'none',
            regionParam: '',
            supportedRegions: ['AUTO', 'IND', 'BD', 'ME', 'BR', 'SG', 'ID', 'TH', 'EU'],
          },
          {
            label: 'NFTOKEN',
            name: 'NFTOKEN API',
            baseUrl: 'https://api2.nftoken.info',
            endpoint: '/player-info',
            httpMethod: 'GET',
            authType: 'none',
            regionParam: 'region',
            supportedRegions: ['AUTO', 'IND', 'BD'],
          },
          {
            label: 'mobileVerso',
            name: 'mobileVerso',
            baseUrl: 'https://mobileverso.com.br',
            endpoint: '/en/freefire/player/{uid}',
            httpMethod: 'GET',
            authType: 'none',
            regionParam: '',
            supportedRegions: ['AUTO', 'BR', 'ME', 'IND', 'EU', 'SG', 'ID', 'TH'],
          },
          {
            label: 'Supplementary (NexFF)',
            name: 'Supplementary Provider',
            baseUrl: 'https://nexff.vercel.app',
            endpoint: '/api/freefire/get',
            httpMethod: 'GET',
            authType: 'none',
            regionParam: 'region',
            supportedRegions: ['AUTO', 'ME', 'IND', 'BD', 'BR', 'SG', 'ID', 'TH', 'EU'],
          },
          {
            label: 'FreeFire Profile API',
            name: 'FreeFire Profile API',
            baseUrl: 'https://freefire-profile-api.example.com',
            endpoint: '/api/v1/profile',
            httpMethod: 'GET',
            authType: 'header',
            authParamName: 'X-API-Key',
            apiKeyEnvVar: 'FREEFIRE_PROFILE_API_KEY',
            regionParam: 'region',
            status: 'disabled',
            supportedRegions: ['AUTO', 'ME', 'IND', 'BD', 'BR', 'SG', 'ID', 'TH', 'EU'],
            responseMapping: {
              rootDataPath: 'profile',
              uidPath: 'uid',
              nicknamePath: 'nickname',
              regionPath: 'region',
              levelPath: 'level',
              likesPath: 'likes',
            },
          },
        ],
      },
    });
  });

  app.post('/api/admin/api-manager/providers', requireSuperAdmin, async (req, res) => {
    const parsed = ApiProviderMutationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'بيانات مزود API غير صالحة. تحقق من الاسم والرابط والإعدادات.',
        details: parsed.error.issues.slice(0, 4).map((i) => `${i.path.join('.')}: ${i.message}`),
      });
      return;
    }
    const actor = req.userRecord?.email ?? 'super_admin';
    const created = await createApiProvider(parsed.data, actor);
    if (!created.ok) {
      res.status(400).json({ error: created.error });
      return;
    }

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'API_PROVIDER_CREATED',
      targetType: 'api_provider',
      targetId: created.provider.id,
      details: {
        name: created.provider.name,
        baseUrl: created.provider.baseUrl,
        endpoint: created.provider.endpoint,
        authType: created.provider.authType,
        hasApiKey: created.provider.hasApiKey,
      },
      ipAddress: getClientIp(req),
    });

    res.status(201).json({
      provider: created.provider,
      manager: created.overview,
    });
  });

  app.put('/api/admin/api-manager/providers/:id', requireSuperAdmin, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const parsed = ApiProviderMutationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'بيانات تحديث مزود API غير صالحة.',
        details: parsed.error.issues.slice(0, 4).map((i) => `${i.path.join('.')}: ${i.message}`),
      });
      return;
    }
    const actor = req.userRecord?.email ?? 'super_admin';
    const updated = await updateApiProviderById(id, parsed.data, actor);
    if (!updated.ok) {
      res.status(400).json({ error: updated.error });
      return;
    }

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'API_PROVIDER_UPDATED',
      targetType: 'api_provider',
      targetId: updated.provider.id,
      details: {
        name: updated.provider.name,
        baseUrl: updated.provider.baseUrl,
        endpoint: updated.provider.endpoint,
        authType: updated.provider.authType,
        hasApiKey: updated.provider.hasApiKey,
        status: updated.provider.status,
      },
      ipAddress: getClientIp(req),
    });

    res.json({
      provider: updated.provider,
      manager: updated.overview,
    });
  });

  app.delete('/api/admin/api-manager/providers/:id', requireSuperAdmin, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const actor = req.userRecord?.email ?? 'super_admin';
    const deleted = await deleteApiProviderById(id, actor);
    if (!deleted.ok) {
      res.status(deleted.notFound ? 404 : 400).json({ error: deleted.error });
      return;
    }

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'API_PROVIDER_DELETED',
      targetType: 'api_provider',
      targetId: id,
      details: { clearedFallback: Boolean(deleted.clearedFallback) },
      ipAddress: getClientIp(req),
    });

    res.json({
      ok: true,
      clearedFallback: Boolean(deleted.clearedFallback),
      manager: deleted.overview,
    });
  });

  app.post('/api/admin/api-manager/providers/:id/duplicate', requireSuperAdmin, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const actor = req.userRecord?.email ?? 'super_admin';
    const dup = await duplicateApiProviderById(id, actor);
    if (!dup.ok) {
      res.status(dup.notFound ? 404 : 400).json({ error: dup.error });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'API_PROVIDER_DUPLICATED',
      targetType: 'api_provider',
      targetId: dup.provider.id,
      details: { sourceId: id, name: dup.provider.name },
      ipAddress: getClientIp(req),
    });
    res.status(201).json({ ok: true, provider: dup.provider, manager: dup.overview });
  });

  app.post('/api/admin/api-manager/providers/:id/reorder', requireSuperAdmin, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const parsed = z.object({ direction: z.enum(['up', 'down']) }).strict().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Direction must be "up" or "down".' });
      return;
    }
    const actor = req.userRecord?.email ?? 'super_admin';
    const reordered = await reorderApiProviders(id, parsed.data.direction, actor);
    if (!reordered.ok) {
      res.status(reordered.notFound ? 404 : 400).json({ error: reordered.error });
      return;
    }
    res.json({ ok: true, manager: reordered.overview });
  });

  app.post('/api/admin/api-manager/aggregate-test', requireSuperAdmin, async (req, res) => {
    const parsed = z
      .object({
        uid: z.string().trim().regex(/^\d{6,12}$/, 'Valid Free Fire UID (6-12 digits) required'),
        region: z
          .enum(['AUTO', 'IND', 'SG', 'BR', 'ME', 'BD', 'ID', 'TH', 'EU'])
          .optional(),
      })
      .strict()
      .safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid UID or region for aggregate test.' });
      return;
    }
    const agg = await unifiedFreeFireLookupService.aggregateLookup(
      parsed.data.uid,
      parsed.data.region || 'AUTO',
      { bypassCache: true, retryCount: 1 }
    );
    res.json(agg);
  });

  app.post('/api/admin/api-manager/test-all', requireSuperAdmin, async (req, res) => {
    const actor = req.userRecord?.email ?? 'super_admin';
    const testUid =
      typeof req.body?.testUid === 'string' && /^\d{6,12}$/.test(req.body.testUid.trim())
        ? req.body.testUid.trim()
        : undefined;
    const regionParse = ApiRegionEnum.safeParse(
      typeof req.body?.region === 'string' ? req.body.region.trim().toUpperCase() : undefined
    );
    const bulk = await testAllApiProviders({
      testUid,
      region: regionParse.success ? regionParse.data : undefined,
      actorEmail: actor,
    });
    res.json({
      ok: true,
      results: bulk.results,
      manager: bulk.overview,
    });
  });

  app.post('/api/admin/api-manager/providers/:id/test', requireSuperAdmin, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const actor = req.userRecord?.email ?? 'super_admin';
    const hasDraft = req.body && typeof req.body.draft === 'object' && req.body.draft !== null;
    let draftInput: z.infer<typeof ApiProviderMutationSchema> | undefined;

    if (hasDraft) {
      const draftParsed = ApiProviderMutationSchema.safeParse(req.body.draft);
      if (!draftParsed.success) {
        res.status(400).json({ error: 'بيانات المسودة للاختبار غير صالحة.' });
        return;
      }
      draftInput = draftParsed.data;
    }

    const testUid =
      typeof req.body?.testUid === 'string' && /^\d{6,12}$/.test(req.body.testUid.trim())
        ? req.body.testUid.trim()
        : undefined;
    const regionParse = ApiRegionEnum.safeParse(
      typeof req.body?.region === 'string' ? req.body.region.trim().toUpperCase() : undefined
    );

    const tested = await testApiProviderById(id, {
      draft: draftInput,
      testUid,
      region: regionParse.success ? regionParse.data : undefined,
      actorEmail: actor,
    });

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'API_PROVIDER_TESTED',
      targetType: 'api_provider',
      targetId: id,
      details: {
        ok: tested.test.ok,
        httpStatus: tested.test.httpStatus,
        latencyMs: tested.test.latencyMs,
        statusLabel: tested.test.statusLabel,
      },
      ipAddress: getClientIp(req),
    });

    res.json({
      provider: toPublicProviderConfig(tested.provider, { includeKeyMeta: true }),
      test: tested.test,
      manager: tested.overview,
    });
  });

  app.post('/api/admin/api-manager/providers/:id/activate', requireSuperAdmin, async (_req, res) => {
    res.status(410).json({
      error:
        'تم إلغاء مفهوم المزود الأساسي (Primary Provider) نهائياً. جميع مزودي Free Fire المفعّلين يعملون بالتوازي كأنداد متساوين.',
      code: 'PRIMARY_PROVIDER_REMOVED',
    });
  });

  app.post('/api/admin/api-manager/providers/:id/status', requireSuperAdmin, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const status = req.body?.status === 'disabled' ? 'disabled' : req.body?.status === 'active' ? 'active' : null;
    if (!status) {
      res.status(400).json({ error: 'Invalid status. Expected "active" or "disabled".' });
      return;
    }
    const actor = req.userRecord?.email ?? 'super_admin';
    const updated = await setApiProviderStatusById(id, status, actor);
    if (!updated.ok) {
      res.status(400).json({ error: updated.error });
      return;
    }

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: status === 'disabled' ? 'API_PROVIDER_DISABLED' : 'API_PROVIDER_ENABLED',
      targetType: 'api_provider',
      targetId: id,
      ipAddress: getClientIp(req),
    });

    res.json({
      ok: true,
      provider: updated.provider,
      manager: updated.overview,
    });
  });

  app.put('/api/admin/api-manager/fallback', requireSuperAdmin, async (_req, res) => {
    res.status(410).json({
      error:
        'تم إلغاء مفهوم المزود الاحتياطي (Backup/Fallback Provider) نهائياً. جميع المزودين المفعّلين يُستعلم منهم بالتوازي.',
      code: 'FALLBACK_PROVIDER_REMOVED',
    });
  });

  app.put('/api/admin/api-manager/priority', requireSuperAdmin, async (_req, res) => {
    res.status(410).json({
      error:
        'تم إلغاء ترتيب الأولوية الثابت للمزودين. جميع المزودين المفعّلين يعملون كأنداد متساوين.',
      code: 'FIXED_PRIORITY_REMOVED',
    });
  });

  app.post('/api/admin/api-manager/providers/:id/reset-circuit', requireSuperAdmin, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const actor = req.userRecord?.email ?? 'super_admin';
    const reset = await resetApiProviderCircuitById(id, actor);
    if (!reset.ok) {
      res.status(404).json({ error: reset.error });
      return;
    }

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'API_PROVIDER_CIRCUIT_RESET',
      targetType: 'api_provider',
      targetId: id,
      ipAddress: getClientIp(req),
    });

    res.json({
      ok: true,
      provider: reset.provider,
      manager: reset.overview,
    });
  });

  app.get('/api/admin/api-manager/failures', requireSuperAdmin, async (req, res) => {
    const providerId = typeof req.query.providerId === 'string' ? req.query.providerId : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const resolvedParam =
      req.query.resolved === 'open' || req.query.resolved === 'resolved'
        ? req.query.resolved
        : 'all';
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const from = typeof req.query.from === 'string' ? req.query.from : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to : undefined;
    const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : undefined;
    const rawLimit = Number(req.query.limit);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(100, rawLimit) : 25;

    const paged = await getProviderFailureLogsPaginated({
      providerId,
      status,
      resolved: resolvedParam,
      search,
      from,
      to,
      cursor,
      limit,
    });
    res.json({ ok: true, ...paged });
  });

  app.patch('/api/admin/api-manager/failures/:id/resolve', requireSuperAdmin, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const resolved = req.body?.resolved !== false;
    const actor = req.userRecord?.email ?? 'super_admin';
    const result = await resolveProviderFailureLogById(id, resolved, actor);
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.json({ ok: true, entry: result.entry, manager: result.overview });
  });

  app.get('/api/admin/error-logs', requirePermission('logs'), async (req, res) => {
    const providerId = typeof req.query.providerId === 'string' ? req.query.providerId : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const resolvedParam =
      req.query.resolved === 'open' || req.query.resolved === 'resolved'
        ? req.query.resolved
        : 'all';
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const from = typeof req.query.from === 'string' ? req.query.from : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to : undefined;
    const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : undefined;
    const rawLimit = Number(req.query.limit);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(100, rawLimit) : 25;

    const paged = await getProviderFailureLogsPaginated({
      providerId,
      status,
      resolved: resolvedParam,
      search,
      from,
      to,
      cursor,
      limit,
    });
    res.json({ ok: true, ...paged });
  });

  app.patch('/api/admin/error-logs/:id/resolve', requirePermission('logs'), async (req, res) => {
    const id = String(req.params.id || '').trim();
    const resolved = req.body?.resolved !== false;
    const actor = req.userRecord?.email ?? 'admin';
    const result = await resolveProviderFailureLogById(id, resolved, actor);
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: resolved ? 'ERROR_LOG_RESOLVED' : 'ERROR_LOG_REOPENED',
      targetType: 'error_log',
      targetId: id,
      details: { providerId: result.entry.providerId, resolved },
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true, entry: result.entry });
  });

  app.delete('/api/admin/api-manager/failures/resolved', requireSuperAdmin, async (req, res) => {
    const actor = req.userRecord?.email ?? 'super_admin';
    const cleared = await clearProviderFailureLogs(actor, { resolvedOnly: true });
    if (!cleared.ok) {
      res.status(400).json({ error: cleared.error });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'API_PROVIDER_FAILURE_LOGS_CLEARED_RESOLVED',
      targetType: 'api_provider',
      targetId: 'failure-logs',
      details: { resolvedOnly: true, clearedCount: cleared.clearedCount },
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true, clearedCount: cleared.clearedCount, manager: cleared.overview });
  });

  app.delete('/api/admin/api-manager/failures', requireSuperAdmin, async (req, res) => {
    const actor = req.userRecord?.email ?? 'super_admin';
    const resolvedOnly = req.query.resolvedOnly === 'true' || req.query.resolvedOnly === '1';
    const cleared = await clearProviderFailureLogs(actor, { resolvedOnly });
    if (!cleared.ok) {
      res.status(400).json({ error: cleared.error });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: resolvedOnly ? 'API_PROVIDER_FAILURE_LOGS_CLEARED_RESOLVED' : 'API_PROVIDER_FAILURE_LOGS_CLEARED',
      targetType: 'api_provider',
      targetId: 'failure-logs',
      details: { resolvedOnly, clearedCount: cleared.clearedCount },
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true, clearedCount: cleared.clearedCount, manager: cleared.overview });
  });

  app.post('/api/admin/api-manager/discover', requireSuperAdmin, async (req, res) => {
    const schema = z.object({
      baseUrl: z.string().trim().min(4).max(300),
      endpoint: z.string().trim().max(300).optional(),
      httpMethod: z.enum(['GET', 'POST']).default('GET'),
      authType: z.enum(['none', 'bearer', 'header', 'query']).default('none'),
      authParamName: z.string().trim().max(80).optional(),
      apiKey: z.string().trim().max(500).optional(),
      headers: z.record(z.string(), z.string().max(500)).optional(),
      uidParam: z.string().trim().max(80).optional(),
      regionParam: z.string().trim().max(80).optional(),
      extraParams: z.record(z.string(), z.string().max(300)).optional(),
      testUid: z.string().trim().regex(/^\d{6,15}$/),
      region: z.string().trim().min(2).max(16).default('AUTO'),
      timeoutMs: z.number().finite().min(1500).max(15000).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'بيانات اكتشاف المزوّد غير صالحة. تحقق من الرابط وUID الاختباري.',
        details: parsed.error.issues.slice(0, 4).map((i) => `${i.path.join('.')}: ${i.message}`),
      });
      return;
    }

    const actor = req.userRecord?.email ?? 'super_admin';
    const result = await runProviderDiscovery(
      {
        baseUrl: parsed.data.baseUrl,
        endpoint: parsed.data.endpoint,
        httpMethod: parsed.data.httpMethod,
        authType: parsed.data.authType,
        authParamName: parsed.data.authParamName,
        apiKey: parsed.data.apiKey,
        headers: parsed.data.headers,
        uidParam: parsed.data.uidParam,
        regionParam: parsed.data.regionParam,
        extraParams: parsed.data.extraParams,
        testUid: parsed.data.testUid,
        region: parsed.data.region as ApiRegionCode,
        timeoutMs: parsed.data.timeoutMs,
      },
      actor
    );

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'API_PROVIDER_DISCOVERED',
      targetType: 'api_provider',
      targetId: 'discovery',
      details: {
        baseUrl: parsed.data.baseUrl,
        compatible: result.compatible,
        httpStatus: result.httpStatus,
        latencyMs: result.latencyMs,
        fieldCount: result.discoveredFields.length,
      },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: result.ok, discovery: result });
  });

  app.get('/api/admin/api-manager/monitoring', requireSuperAdmin, async (_req, res) => {
    const overview = await getProviderMonitoringOverview();
    res.json({ ok: true, ...overview });
  });

  app.put('/api/admin/api-manager/monitoring', requireSuperAdmin, async (req, res) => {
    const schema = z.object({
      enabled: z.boolean().optional(),
      intervalMinutes: z.number().finite().min(5).max(180).optional(),
      testUid: z.string().trim().regex(/^\d{6,15}$/).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'إعدادات المراقبة التلقائية غير صالحة (الفاصل 5–180 دقيقة وUID صحيح).' });
      return;
    }
    const actor = req.userRecord?.email ?? 'super_admin';
    const updated = await updateProviderMonitoringConfig(parsed.data, actor);
    if (!updated.ok) {
      res.status(400).json({ error: updated.error });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'API_PROVIDER_MONITORING_UPDATED',
      targetType: 'api_provider',
      targetId: 'monitoring',
      details: {
        enabled: updated.monitoring.enabled,
        intervalMinutes: updated.monitoring.intervalMinutes,
      },
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true, monitoring: updated.monitoring, manager: updated.overview });
  });

  app.post('/api/admin/api-manager/monitoring/run', requireSuperAdmin, async (req, res) => {
    const actor = req.userRecord?.email ?? 'super_admin';
    const run = await runProviderMonitoringSweep({ manual: true, actorEmail: actor });
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'API_PROVIDER_MONITORING_RUN',
      targetType: 'api_provider',
      targetId: 'monitoring',
      details: { checkedCount: run.checkedCount, skipped: Boolean(run.skipped) },
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true, checkedCount: run.checkedCount, skipped: run.skipped, results: run.results, manager: run.overview });
  });

  app.post('/api/admin/api-manager/alerts/:id/ack', requireSuperAdmin, async (req, res) => {
    const alertId = String(req.params.id || '').trim();
    const actor = req.userRecord?.email ?? 'super_admin';
    const acked = await acknowledgeProviderAlertById(alertId, actor);
    if (!acked.ok) {
      res.status(404).json({ error: acked.error });
      return;
    }
    res.json({ ok: true, manager: acked.overview });
  });

  app.post(
    '/api/admin/api-manager/providers/:id/test-account',
    requireSuperAdmin,
    checkerLimiter,
    async (req, res) => {
      const id = String(req.params.id || '').trim();
      const schema = z.object({
        uid: z.string().trim().regex(/^\d{6,12}$/),
        region: z.preprocess(
          (v) => (typeof v === 'string' ? v.trim().toUpperCase() : v),
          ApiRegionEnum.default('AUTO')
        ),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'أدخل معرف Free Fire UID صحيح (6 إلى 12 رقماً).' });
        return;
      }

      const result = await unifiedFreeFireLookupService.testTargetedAccount({
        providerId: id,
        uid: parsed.data.uid,
        region: parsed.data.region,
      });

      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'super_admin',
        actorRole: 'super_admin',
        action: 'PROVIDER_TEST_ACCOUNT',
        targetType: 'api_provider',
        targetId: id,
        details: {
          uid: parsed.data.uid,
          region: parsed.data.region,
          ok: result.ok,
          httpStatus: result.httpStatus ?? (result.ok ? 200 : result.status),
        },
        ipAddress: getClientIp(req),
      });

      if (!result.ok) {
        res.status(result.status).json({
          ok: false,
          error: result.error,
          httpStatus: result.httpStatus ?? result.status,
          contentType: result.contentType ?? 'unknown',
          diagnosticDetail: result.diagnosticDetail ?? result.error,
          latencyMs: result.latencyMs ?? 0,
        });
        return;
      }

      res.json({
        ok: true,
        profile: result.profile,
        httpStatus: result.httpStatus ?? 200,
        contentType: result.contentType ?? 'application/json',
        latencyMs: result.latencyMs ?? 0,
      });
    }
  );

  // Admin: Optional NexFF Supplementary Engine Lifecycle (Super Admin Only — Never Primary)
  const NexffMutationSchema = z.object({
    enabled: z.boolean().optional(),
    name: z.string().trim().min(2).max(80).optional(),
    baseUrl: z.string().trim().min(8).max(300).optional(),
    endpoint: z.string().trim().min(1).max(160).optional(),
    bannerEndpoint: z.string().trim().min(1).max(160).optional(),
    healthEndpoint: z.string().trim().min(1).max(160).optional(),
    timeoutMs: z.number().int().min(1500).max(20000).optional(),
    cacheTtlSeconds: z.number().int().min(0).max(3600).optional(),
  });

  app.put('/api/admin/api-manager/nexff', requireSuperAdmin, async (req, res) => {
    const parsed = NexffMutationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'بيانات إعدادات NexFF الإضافية غير صالحة.',
        details: parsed.error.issues.slice(0, 4).map((i) => `${i.path.join('.')}: ${i.message}`),
      });
      return;
    }
    const actor = req.userRecord?.email ?? 'super_admin';
    const updated = await updateNexffSupplementaryConfig(parsed.data, actor);
    if (!updated.ok) {
      res.status(400).json({ error: updated.error });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'NEXFF_SUPPLEMENTARY_UPDATED',
      targetType: 'api_provider',
      targetId: 'nexff-supplementary',
      details: {
        enabled: updated.supplementaryNexff.enabled,
        baseUrl: updated.supplementaryNexff.baseUrl,
        timeoutMs: updated.supplementaryNexff.timeoutMs,
      },
      ipAddress: getClientIp(req),
    });
    res.json({
      ok: true,
      supplementaryNexff: updated.supplementaryNexff,
      manager: updated.overview,
    });
  });

  app.post('/api/admin/api-manager/nexff/status', requireSuperAdmin, async (req, res) => {
    if (typeof req.body?.enabled !== 'boolean') {
      res.status(400).json({ error: 'Expected boolean "enabled" property.' });
      return;
    }
    const actor = req.userRecord?.email ?? 'super_admin';
    const updated = await setNexffSupplementaryStatus(req.body.enabled, actor);
    if (!updated.ok) {
      res.status(400).json({ error: updated.error });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: req.body.enabled ? 'NEXFF_SUPPLEMENTARY_ENABLED' : 'NEXFF_SUPPLEMENTARY_DISABLED',
      targetType: 'api_provider',
      targetId: 'nexff-supplementary',
      ipAddress: getClientIp(req),
    });
    res.json({
      ok: true,
      supplementaryNexff: updated.supplementaryNexff,
      manager: updated.overview,
    });
  });

  app.post('/api/admin/api-manager/nexff/test', requireSuperAdmin, async (req, res) => {
    const actor = req.userRecord?.email ?? 'super_admin';
    let draftInput: z.infer<typeof NexffMutationSchema> | undefined;
    if (req.body && typeof req.body.draft === 'object' && req.body.draft !== null) {
      const draftParsed = NexffMutationSchema.safeParse(req.body.draft);
      if (!draftParsed.success) {
        res.status(400).json({ error: 'بيانات مسودة اختبار NexFF غير صالحة.' });
        return;
      }
      draftInput = draftParsed.data;
    }
    const testUid =
      typeof req.body?.testUid === 'string' && /^\d{6,12}$/.test(req.body.testUid.trim())
        ? req.body.testUid.trim()
        : undefined;
    const regionParse = ApiRegionEnum.safeParse(
      typeof req.body?.region === 'string' ? req.body.region.trim().toUpperCase() : undefined
    );

    const tested = await testNexffSupplementaryConnection({
      draft: draftInput,
      testUid,
      region: regionParse.success ? regionParse.data : undefined,
      actorEmail: actor,
    });

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'NEXFF_SUPPLEMENTARY_TESTED',
      targetType: 'api_provider',
      targetId: 'nexff-supplementary',
      details: {
        ok: tested.test.ok,
        httpStatus: tested.test.httpStatus,
        latencyMs: tested.test.latencyMs,
      },
      ipAddress: getClientIp(req),
    });

    res.json({
      supplementaryNexff: tested.supplementaryNexff,
      test: tested.test,
      manager: tested.overview,
    });
  });

  app.delete('/api/admin/api-manager/nexff', requireSuperAdmin, async (req, res) => {
    const actor = req.userRecord?.email ?? 'super_admin';
    const removed = await removeNexffSupplementaryProvider(actor);
    if (!removed.ok) {
      res.status(400).json({ error: removed.error });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'NEXFF_SUPPLEMENTARY_REMOVED',
      targetType: 'api_provider',
      targetId: 'nexff-supplementary',
      ipAddress: getClientIp(req),
    });
    res.json({
      ok: true,
      supplementaryNexff: removed.supplementaryNexff,
      manager: removed.overview,
    });
  });

  app.post('/api/admin/api-manager/nexff/reconnect', requireSuperAdmin, async (req, res) => {
    const parsed = NexffMutationSchema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: 'بيانات إعادة ربط NexFF غير صالحة.' });
      return;
    }
    const actor = req.userRecord?.email ?? 'super_admin';
    const reconnected = await reconnectNexffSupplementaryProvider(parsed.data, actor);
    if (!reconnected.ok) {
      res.status(400).json({ error: reconnected.error });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'NEXFF_SUPPLEMENTARY_RECONNECTED',
      targetType: 'api_provider',
      targetId: 'nexff-supplementary',
      ipAddress: getClientIp(req),
    });
    res.json({
      ok: true,
      supplementaryNexff: reconnected.supplementaryNexff,
      manager: reconnected.overview,
    });
  });

  // Super Admin: MobileVerso Supplementary Provider Controls (Priority 2 — independent of AuraFFX & NexFF)
  const MobileVersoMutationSchema = z.object({
    enabled: z.boolean().optional(),
    name: z.string().trim().min(2).max(80).optional(),
    baseUrl: z.string().trim().url().max(300).optional(),
    playerPathTemplate: z.string().trim().max(180).optional(),
    timeoutMs: z.number().finite().min(1500).max(20000).optional(),
    cacheTtlSeconds: z.number().finite().min(0).max(7200).optional(),
  });

  app.put('/api/admin/api-manager/mobileverso', requireSuperAdmin, async (req, res) => {
    const parsed = MobileVersoMutationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'بيانات إعدادات MobileVerso غير صالحة.' });
      return;
    }
    const actor = req.userRecord?.email ?? 'super_admin';
    const updated = await updateMobileVersoSupplementaryConfig(parsed.data, actor);
    if (!updated.ok) {
      res.status(400).json({ error: updated.error });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'MOBILEVERSO_SUPPLEMENTARY_UPDATED',
      targetType: 'api_provider',
      targetId: 'mobileverso-supplementary',
      details: {
        enabled: updated.supplementaryMobileVerso.enabled,
        baseUrl: updated.supplementaryMobileVerso.baseUrl,
        timeoutMs: updated.supplementaryMobileVerso.timeoutMs,
      },
      ipAddress: getClientIp(req),
    });
    res.json({
      ok: true,
      supplementaryMobileVerso: updated.supplementaryMobileVerso,
      manager: updated.overview,
    });
  });

  app.post('/api/admin/api-manager/mobileverso/status', requireSuperAdmin, async (req, res) => {
    if (typeof req.body?.enabled !== 'boolean') {
      res.status(400).json({ error: 'Expected boolean "enabled" property.' });
      return;
    }
    const actor = req.userRecord?.email ?? 'super_admin';
    const updated = await setMobileVersoSupplementaryStatus(req.body.enabled, actor);
    if (!updated.ok) {
      res.status(400).json({ error: updated.error });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: req.body.enabled
        ? 'MOBILEVERSO_SUPPLEMENTARY_ENABLED'
        : 'MOBILEVERSO_SUPPLEMENTARY_DISABLED',
      targetType: 'api_provider',
      targetId: 'mobileverso-supplementary',
      ipAddress: getClientIp(req),
    });
    res.json({
      ok: true,
      supplementaryMobileVerso: updated.supplementaryMobileVerso,
      manager: updated.overview,
    });
  });

  app.post('/api/admin/api-manager/mobileverso/test', requireSuperAdmin, async (req, res) => {
    const actor = req.userRecord?.email ?? 'super_admin';
    let draftInput: z.infer<typeof MobileVersoMutationSchema> | undefined;
    if (req.body && typeof req.body.draft === 'object' && req.body.draft !== null) {
      const draftParsed = MobileVersoMutationSchema.safeParse(req.body.draft);
      if (!draftParsed.success) {
        res.status(400).json({ error: 'بيانات مسودة اختبار MobileVerso غير صالحة.' });
        return;
      }
      draftInput = draftParsed.data;
    }
    const testUid =
      typeof req.body?.testUid === 'string' && /^\d{6,12}$/.test(req.body.testUid.trim())
        ? req.body.testUid.trim()
        : undefined;

    const tested = await testMobileVersoSupplementaryConnection({
      draft: draftInput,
      testUid,
      actorEmail: actor,
    });

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'MOBILEVERSO_SUPPLEMENTARY_TESTED',
      targetType: 'api_provider',
      targetId: 'mobileverso-supplementary',
      details: {
        ok: tested.test.ok,
        httpStatus: tested.test.httpStatus,
        latencyMs: tested.test.latencyMs,
      },
      ipAddress: getClientIp(req),
    });

    res.json({
      supplementaryMobileVerso: tested.supplementaryMobileVerso,
      test: tested.test,
      manager: tested.overview,
    });
  });

  app.post('/api/admin/api-manager/mobileverso/test-image', requireSuperAdmin, async (req, res) => {
    const actor = req.userRecord?.email ?? 'super_admin';
    const testUid =
      typeof req.body?.testUid === 'string' && /^\d{6,12}$/.test(req.body.testUid.trim())
        ? req.body.testUid.trim()
        : undefined;

    const tested = await testMobileVersoSupplementaryImages({
      testUid,
      actorEmail: actor,
    });

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'MOBILEVERSO_SUPPLEMENTARY_IMAGE_TESTED',
      targetType: 'api_provider',
      targetId: 'mobileverso-supplementary',
      details: {
        ok: tested.imageTest.ok,
        httpStatus: tested.imageTest.httpStatus,
        imagesChecked: tested.imageTest.imagesChecked,
        imagesReachable: tested.imageTest.imagesReachable,
      },
      ipAddress: getClientIp(req),
    });

    res.json({
      supplementaryMobileVerso: tested.supplementaryMobileVerso,
      imageTest: tested.imageTest,
      manager: tested.overview,
    });
  });

  app.delete('/api/admin/api-manager/mobileverso', requireSuperAdmin, async (req, res) => {
    const actor = req.userRecord?.email ?? 'super_admin';
    const removed = await removeMobileVersoSupplementaryProvider(actor);
    if (!removed.ok) {
      res.status(400).json({ error: removed.error });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'MOBILEVERSO_SUPPLEMENTARY_REMOVED',
      targetType: 'api_provider',
      targetId: 'mobileverso-supplementary',
      ipAddress: getClientIp(req),
    });
    res.json({
      ok: true,
      supplementaryMobileVerso: removed.supplementaryMobileVerso,
      manager: removed.overview,
    });
  });

  app.post('/api/admin/api-manager/mobileverso/reconnect', requireSuperAdmin, async (req, res) => {
    const parsed = MobileVersoMutationSchema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: 'بيانات إعادة ربط MobileVerso غير صالحة.' });
      return;
    }
    const actor = req.userRecord?.email ?? 'super_admin';
    const reconnected = await reconnectMobileVersoSupplementaryProvider(parsed.data, actor);
    if (!reconnected.ok) {
      res.status(400).json({ error: reconnected.error });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'MOBILEVERSO_SUPPLEMENTARY_RECONNECTED',
      targetType: 'api_provider',
      targetId: 'mobileverso-supplementary',
      ipAddress: getClientIp(req),
    });
    res.json({
      ok: true,
      supplementaryMobileVerso: reconnected.supplementaryMobileVerso,
      manager: reconnected.overview,
    });
  });

  // Admin: Free Fire Likes Provider Configuration & Logs (Super Admin Only)
  app.get('/api/admin/likes-provider', requireSuperAdmin, async (_req, res) => {
    const [provider, logs] = await Promise.all([
      getLikesProviderPublicConfig(),
      listRecentLikesLogs(50),
    ]);
    res.json({ provider, logs });
  });

  app.put('/api/admin/likes-provider', requireSuperAdmin, async (req, res) => {
    const parsed = LikesProviderMutationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'بيانات مزوّد الإعجابات غير صالحة. تحقق من الرابط والحقول المطلوبة.',
        details: parsed.error.issues.slice(0, 4).map((i) => `${i.path.join('.')}: ${i.message}`),
      });
      return;
    }

    const updated = await updateLikesProviderConfig(parsed.data);
    if (!updated.ok) {
      res.status(400).json({ error: updated.error });
      return;
    }

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'super_admin',
      actorRole: 'super_admin',
      action: 'LIKES_PROVIDER_UPDATED',
      targetType: 'likes_provider',
      targetId: 'freefire-likes',
      details: {
        enabled: updated.config.enabled,
        name: updated.config.name,
        baseUrl: updated.config.baseUrl,
        endpoint: updated.config.endpoint,
        hasApiKey: updated.config.hasApiKey,
      },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, provider: updated.config });
  });

  app.post('/api/admin/likes-provider/test', requireSuperAdmin, async (req, res) => {
    const uid =
      typeof req.body?.uid === 'string' && /^\d{6,12}$/.test(req.body.uid.trim())
        ? req.body.uid.trim()
        : undefined;
    const count =
      req.body?.count === 25 || req.body?.count === 50 || req.body?.count === 100
        ? req.body.count
        : 25;
    const region =
      typeof req.body?.region === 'string' ? req.body.region.trim().toUpperCase() : 'AUTO';

    const test = await testLikesProviderConnection({ uid, count, region });
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'super_admin',
      actorRole: 'super_admin',
      action: 'LIKES_PROVIDER_TESTED',
      targetType: 'likes_provider',
      targetId: 'freefire-likes',
      details: { ok: test.ok, httpStatus: test.httpStatus, latencyMs: test.latencyMs },
      ipAddress: getClientIp(req),
    });

    const provider = await getLikesProviderPublicConfig();
    res.json({ test, provider });
  });

  app.get('/api/admin/likes-logs', requireSuperAdmin, async (_req, res) => {
    const logs = await listRecentLikesLogs(100);
    res.json({ logs });
  });

  // Admin: Independent Multi-Provider Likes Registry (Super Admin Only, Isolated from Checker Providers)
  app.get('/api/admin/likes-providers', requireSuperAdmin, async (_req, res) => {
    const overview = await listLikesProvidersOverview(80);
    res.json({ manager: overview });
  });

  app.post('/api/admin/likes-providers', requireSuperAdmin, async (req, res) => {
    const parsed = LikesProviderMutationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'بيانات مزوّد الإعجابات غير صالحة. تحقق من الرابط والحقول المطلوبة.',
        details: parsed.error.issues.slice(0, 4).map((i) => `${i.path.join('.')}: ${i.message}`),
      });
      return;
    }
    const created = await createLikesProvider(parsed.data);
    if (!created.ok) {
      res.status(400).json({ error: created.error });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'super_admin',
      actorRole: 'super_admin',
      action: 'LIKES_PROVIDER_CREATED',
      targetType: 'likes_provider',
      targetId: created.provider.id,
      details: { name: created.provider.name, enabled: created.provider.enabled },
      ipAddress: getClientIp(req),
    });
    res.status(201).json({ ok: true, provider: created.provider });
  });

  app.put('/api/admin/likes-providers/:id', requireSuperAdmin, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const parsed = LikesProviderMutationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'بيانات تحديث مزوّد الإعجابات غير صالحة.',
        details: parsed.error.issues.slice(0, 4).map((i) => `${i.path.join('.')}: ${i.message}`),
      });
      return;
    }
    const updated = await updateLikesProviderById(id, parsed.data);
    if (!updated.ok) {
      res.status(updated.status ?? 400).json({ error: updated.error });
      return;
    }
    res.json({ ok: true, provider: updated.provider });
  });

  app.patch('/api/admin/likes-providers/:id/toggle', requireSuperAdmin, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const enabled = Boolean(req.body?.enabled);
    const updated = await setLikesProviderEnabled(id, enabled);
    if (!updated.ok) {
      res.status(updated.status ?? 400).json({ error: updated.error });
      return;
    }
    res.json({ ok: true, provider: updated.provider });
  });

  app.delete('/api/admin/likes-providers/:id', requireSuperAdmin, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const deleted = await deleteLikesProviderById(id);
    if (!deleted.ok) {
      res.status(deleted.status ?? 400).json({ error: deleted.error });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'super_admin',
      actorRole: 'super_admin',
      action: 'LIKES_PROVIDER_DELETED',
      targetType: 'likes_provider',
      targetId: id,
      details: { id },
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true });
  });

  app.post('/api/admin/likes-providers/:id/test', requireSuperAdmin, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const uid =
      typeof req.body?.uid === 'string' && /^\d{6,12}$/.test(req.body.uid.trim())
        ? req.body.uid.trim()
        : undefined;
    const count =
      req.body?.count === 25 || req.body?.count === 50 || req.body?.count === 100
        ? req.body.count
        : 25;
    const region =
      typeof req.body?.region === 'string' ? req.body.region.trim().toUpperCase() : 'AUTO';
    const result = await testLikesProviderById(id, { uid, count, region });
    res.json(result);
  });

  // Admin: PUBG API Providers Management (Super Admin Only, Strictly Isolated from Free Fire)
  app.get('/api/admin/pubg-providers', requireSuperAdmin, async (_req, res) => {
    const overview = await getPubgProvidersOverview();
    res.json({ manager: overview });
  });

  app.post('/api/admin/pubg-providers', requireSuperAdmin, async (req, res) => {
    const parsed = PubgProviderMutationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'بيانات مزود PUBG API غير صالحة. تحقق من الاسم والرابط والإعدادات.',
        details: parsed.error.issues.slice(0, 4).map((i) => `${i.path.join('.')}: ${i.message}`),
      });
      return;
    }
    const actor = req.userRecord?.email ?? 'super_admin';
    const created = await createPubgProvider(parsed.data, actor);
    if (!created.ok) {
      res.status(400).json({ error: created.error });
      return;
    }

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'PUBG_API_PROVIDER_CREATED',
      targetType: 'pubg_api_provider',
      targetId: created.provider.id,
      details: {
        name: created.provider.name,
        baseUrl: created.provider.baseUrl,
        endpoint: created.provider.endpoint,
        authType: created.provider.authType,
        hasApiKey: created.provider.hasApiKey,
      },
      ipAddress: getClientIp(req),
    });

    res.status(201).json({
      provider: created.provider,
      manager: created.overview,
    });
  });

  app.put('/api/admin/pubg-providers/:id', requireSuperAdmin, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const parsed = PubgProviderMutationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'بيانات تحديث مزود PUBG API غير صالحة.',
        details: parsed.error.issues.slice(0, 4).map((i) => `${i.path.join('.')}: ${i.message}`),
      });
      return;
    }
    const actor = req.userRecord?.email ?? 'super_admin';
    const updated = await updatePubgProviderById(id, parsed.data, actor);
    if (!updated.ok) {
      res.status(400).json({ error: updated.error });
      return;
    }

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'PUBG_API_PROVIDER_UPDATED',
      targetType: 'pubg_api_provider',
      targetId: updated.provider.id,
      details: {
        name: updated.provider.name,
        baseUrl: updated.provider.baseUrl,
        endpoint: updated.provider.endpoint,
        authType: updated.provider.authType,
        hasApiKey: updated.provider.hasApiKey,
        status: updated.provider.status,
      },
      ipAddress: getClientIp(req),
    });

    res.json({
      provider: updated.provider,
      manager: updated.overview,
    });
  });

  app.delete('/api/admin/pubg-providers/:id', requireSuperAdmin, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const actor = req.userRecord?.email ?? 'super_admin';
    const deleted = await deletePubgProviderById(id, actor);
    if (!deleted.ok) {
      res.status(deleted.notFound ? 404 : 400).json({ error: deleted.error });
      return;
    }

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'PUBG_API_PROVIDER_DELETED',
      targetType: 'pubg_api_provider',
      targetId: id,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, manager: deleted.overview });
  });

  app.post('/api/admin/pubg-providers/:id/status', requireSuperAdmin, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const status = req.body?.status === 'disabled' ? 'disabled' : req.body?.status === 'active' ? 'active' : null;
    if (!status) {
      res.status(400).json({ error: 'Invalid status. Expected "active" or "disabled".' });
      return;
    }
    const actor = req.userRecord?.email ?? 'super_admin';
    const updated = await setPubgProviderStatusById(id, status, actor);
    if (!updated.ok) {
      res.status(400).json({ error: updated.error });
      return;
    }

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: status === 'disabled' ? 'PUBG_API_PROVIDER_DISABLED' : 'PUBG_API_PROVIDER_ENABLED',
      targetType: 'pubg_api_provider',
      targetId: id,
      ipAddress: getClientIp(req),
    });

    res.json({
      ok: true,
      provider: updated.provider,
      manager: updated.overview,
    });
  });

  app.post('/api/admin/pubg-providers/test-all', requireSuperAdmin, async (req, res) => {
    const actor = req.userRecord?.email ?? 'super_admin';
    const testUid =
      typeof req.body?.testUid === 'string' && /^\d{5,15}$/.test(req.body.testUid.trim())
        ? req.body.testUid.trim()
        : undefined;
    const regionParse = PubgRegionEnum.safeParse(
      typeof req.body?.region === 'string' ? req.body.region.trim().toUpperCase() : undefined
    );
    const bulk = await testAllPubgProviders({
      testUid,
      region: regionParse.success ? regionParse.data : undefined,
      actorEmail: actor,
    });
    res.json({
      ok: true,
      results: bulk.results,
      manager: bulk.overview,
    });
  });

  app.post('/api/admin/pubg-providers/:id/activate', requireSuperAdmin, async (_req, res) => {
    res.status(410).json({
      error:
        'تم إلغاء مفهوم المزود الأساسي (Primary Provider) لمزودي PUBG نهائياً. جميع المزودين المفعّلين يعملون بالتوازي كأنداد متساوين.',
      code: 'PUBG_PRIMARY_PROVIDER_REMOVED',
    });
  });

  app.post('/api/admin/pubg-providers/:id/test', requireSuperAdmin, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const actor = req.userRecord?.email ?? 'super_admin';
    const hasDraft = req.body && typeof req.body.draft === 'object' && req.body.draft !== null;
    let draftInput: z.infer<typeof PubgProviderMutationSchema> | undefined;

    if (hasDraft) {
      const draftParsed = PubgProviderMutationSchema.safeParse(req.body.draft);
      if (!draftParsed.success) {
        res.status(400).json({ error: 'بيانات المسودة للاختبار غير صالحة.' });
        return;
      }
      draftInput = draftParsed.data;
    }

    const testUid =
      typeof req.body?.testUid === 'string' && /^\d{5,15}$/.test(req.body.testUid.trim())
        ? req.body.testUid.trim()
        : undefined;
    const regionParse = PubgRegionEnum.safeParse(
      typeof req.body?.region === 'string' ? req.body.region.trim().toUpperCase() : undefined
    );

    const tested = await testPubgProviderById(id, {
      draft: draftInput,
      testUid,
      region: regionParse.success ? regionParse.data : undefined,
      actorEmail: actor,
    });

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'PUBG_API_PROVIDER_TESTED',
      targetType: 'pubg_api_provider',
      targetId: id,
      details: {
        ok: tested.test.ok,
        httpStatus: tested.test.httpStatus,
        latencyMs: tested.test.latencyMs,
        statusLabel: tested.test.statusLabel,
      },
      ipAddress: getClientIp(req),
    });

    res.json({
      provider: tested.provider ? toPublicPubgProviderConfig(tested.provider) : null,
      test: tested.test,
      manager: tested.overview,
    });
  });

  app.post(
    '/api/admin/pubg-providers/:id/test-account',
    requireSuperAdmin,
    pubgCheckerLimiter,
    async (req, res) => {
      const id = String(req.params.id || '').trim();
      const schema = z.object({
        uid: z.string().trim().regex(/^\d{5,15}$/),
        region: z.preprocess(
          (v) => (typeof v === 'string' ? v.trim().toUpperCase() : v),
          PubgRegionEnum.default('AUTO')
        ),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'أدخل معرف PUBG Mobile Player ID صحيح (5 إلى 15 رقماً).' });
        return;
      }

      const result = await adminTestPubgAccountLookup({
        providerId: id,
        uid: parsed.data.uid,
        region: parsed.data.region,
      });

      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'super_admin',
        actorRole: 'super_admin',
        action: 'PUBG_PROVIDER_TEST_ACCOUNT',
        targetType: 'pubg_api_provider',
        targetId: id,
        details: {
          uid: parsed.data.uid,
          region: parsed.data.region,
          ok: result.ok,
          httpStatus: result.httpStatus ?? (result.ok ? 200 : result.status),
        },
        ipAddress: getClientIp(req),
      });

      if (!result.ok) {
        res.status(result.status).json({
          ok: false,
          error: result.error,
          httpStatus: result.httpStatus ?? result.status,
          contentType: result.contentType ?? 'unknown',
          diagnosticDetail: result.diagnosticDetail ?? result.error,
          latencyMs: result.latencyMs ?? 0,
        });
        return;
      }

      res.json({
        ok: true,
        profile: result.profile,
        httpStatus: result.httpStatus ?? 200,
        contentType: result.contentType ?? 'application/json',
        latencyMs: result.latencyMs ?? 0,
      });
    }
  );

  // Legacy Admin Provider routes (synchronized with active provider, Super Admin only)
  app.put('/api/admin/provider', requireSuperAdmin, async (req, res) => {
    const updated = await updateActiveProviderConfig({
      baseUrl: typeof req.body?.baseUrl === 'string' ? req.body.baseUrl : undefined,
      enabled: typeof req.body?.enabled === 'boolean' ? req.body.enabled : undefined,
      timeoutMs:
        typeof req.body?.timeoutMs === 'number'
          ? Math.min(30_000, Math.max(1500, req.body.timeoutMs))
          : undefined,
      rateLimitPerMinute:
        typeof req.body?.rateLimitPerMinute === 'number'
          ? Math.min(300, Math.max(1, req.body.rateLimitPerMinute))
          : undefined,
      cacheTtlSeconds:
        typeof req.body?.cacheTtlSeconds === 'number'
          ? Math.min(3600, Math.max(0, req.body.cacheTtlSeconds))
          : undefined,
      supportedRegions: Array.isArray(req.body?.supportedRegions)
        ? req.body.supportedRegions.filter((r: unknown) =>
            ALL_PROVIDER_REGIONS.includes(r as (typeof ALL_PROVIDER_REGIONS)[number])
          )
        : undefined,
    });

    if (!updated.ok) {
      res.status(400).json({ error: updated.error });
      return;
    }

    const pub = toPublicProviderConfig(updated.config, { includeKeyMeta: true });
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'super_admin',
      actorRole: 'super_admin',
      action: 'PROVIDER_UPDATED',
      targetType: 'provider',
      details: {
        id: pub.id,
        enabled: pub.enabled,
        baseUrl: pub.baseUrl,
        cacheTtlSeconds: pub.cacheTtlSeconds,
        timeoutMs: pub.timeoutMs,
      },
      ipAddress: getClientIp(req),
    });

    res.json({ provider: pub });
  });

  app.post('/api/admin/provider/reset', requireSuperAdmin, async (req, res) => {
    const resetRes = await resetActiveProviderConfig();
    if (!resetRes.ok) {
      res.status(500).json({ error: resetRes.error || 'Failed to reset provider.' });
      return;
    }
    const pub = toPublicProviderConfig(resetRes.config, { includeKeyMeta: true });
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'super_admin',
      actorRole: 'super_admin',
      action: 'PROVIDER_RESET',
      targetType: 'provider',
      details: { baseUrl: pub.baseUrl, endpoint: pub.endpoint || '' },
      ipAddress: getClientIp(req),
    });
    res.json({ provider: pub });
  });

  app.delete('/api/admin/provider/key', requireSuperAdmin, async (req, res) => {
    const updated = await updateActiveProviderConfig({ clearApiKey: true });
    if (!updated.ok) {
      res.status(400).json({ error: updated.error });
      return;
    }
    const pub = toPublicProviderConfig(updated.config, { includeKeyMeta: true });
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'super_admin',
      actorRole: 'super_admin',
      action: 'PROVIDER_API_KEY_DELETED',
      targetType: 'provider_key',
      ipAddress: getClientIp(req),
    });
    res.json({ provider: pub });
  });

  app.post('/api/admin/provider/test', requireSuperAdmin, async (req, res) => {
    const result = await testActiveProviderConnection({
      baseUrl: typeof req.body?.baseUrl === 'string' ? req.body.baseUrl : undefined,
      endpoint: typeof req.body?.endpoint === 'string' ? req.body.endpoint : undefined,
      apiKey: typeof req.body?.apiKey === 'string' ? req.body.apiKey : undefined,
      enabled: typeof req.body?.enabled === 'boolean' ? req.body.enabled : undefined,
      timeoutMs: typeof req.body?.timeoutMs === 'number' ? req.body.timeoutMs : undefined,
    });
    res.json({
      provider: toPublicProviderConfig(result.config, { includeKeyMeta: true }),
      test: {
        ok: result.ok,
        status: result.status,
        statusLabel: result.statusLabel,
        httpStatus: result.httpStatus,
        contentType: result.contentType,
        endpointTested: result.endpointTested,
        message: result.message,
        diagnosticDetail: result.diagnosticDetail,
        capabilities: result.capabilities,
        validatedFields: result.validatedFields,
        sampleMappedFields: result.sampleMappedFields,
        latencyMs: result.latencyMs,
        testedAt: result.testedAt,
      },
    });
  });

  app.post(
    '/api/admin/provider/test-account',
    requireSuperAdmin,
    checkerLimiter,
    async (req, res) => {
      const schema = z.object({
        uid: z.string().trim().regex(/^\d{6,12}$/),
        region: z.preprocess(
          (v) => (typeof v === 'string' ? v.trim().toUpperCase() : v),
          ApiRegionEnum.default('AUTO')
        ),
        baseUrl: z.string().optional(),
        endpoint: z.string().optional(),
        timeoutMs: z.number().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error:
            'أدخل معرف Free Fire UID صحيح (6 إلى 12 رقماً) واختر منطقة مدعومة.',
        });
        return;
      }

      const { uid, region, baseUrl, endpoint, timeoutMs } = parsed.data;
      const hasDraft = Boolean(baseUrl !== undefined || endpoint !== undefined);
      const result = await unifiedFreeFireLookupService.testTargetedAccount({
        uid,
        region,
        draft: hasDraft ? { baseUrl, endpoint, enabled: true, timeoutMs } : undefined,
      });

      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'super_admin',
        actorRole: 'super_admin',
        action: 'PROVIDER_TEST_ACCOUNT',
        targetType: 'provider',
        details: {
          uid,
          region,
          ok: result.ok,
          httpStatus: result.httpStatus ?? (result.ok ? 200 : result.status),
        },
        ipAddress: getClientIp(req),
      });

      if (!result.ok) {
        res.status(result.status).json({
          ok: false,
          error: result.error,
          httpStatus: result.httpStatus ?? result.status,
          contentType: result.contentType ?? 'unknown',
          diagnosticDetail: result.diagnosticDetail ?? result.error,
          latencyMs: result.latencyMs ?? 0,
        });
        return;
      }

      res.json({
        ok: true,
        profile: result.profile,
        httpStatus: result.httpStatus ?? 200,
        contentType: result.contentType ?? 'application/json',
        latencyMs: result.latencyMs ?? 0,
      });
    }
  );

  // Admin: Settings & CMS
  app.get('/api/admin/settings/verification', requirePermission('verification'), async (_req, res) => {
    res.json({ verification: await getVerificationSettings() });
  });
  app.put('/api/admin/settings/verification', requirePermission('verification'), async (req, res) => {
    const next = await saveVerificationSettings(req.body?.verification || {});
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'VERIFICATION_SETTINGS_UPDATED',
      targetType: 'settings',
      ipAddress: getClientIp(req),
    });
    res.json({ verification: next });
  });

  app.get('/api/admin/settings/security', requirePermission('security'), async (_req, res) => {
    res.json({ security: await getSecuritySettings() });
  });
  app.put('/api/admin/settings/security', requirePermission('security'), async (req, res) => {
    const next = await saveSecuritySettings(req.body?.security || {});
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'SECURITY_POLICY_UPDATED',
      targetType: 'security_settings',
      details: {
        apiRateLimitPerMinute: next.apiRateLimitPerMinute,
        maxLoginAttemptsPerMinute: next.maxLoginAttemptsPerMinute,
        bruteForceMaxFailures: next.bruteForceMaxFailures,
        blockedIpsCount: next.blockedIps.length,
      },
      ipAddress: getClientIp(req),
    });
    res.json({ security: next });
  });

  // Admin: Security Center Telemetry, Scan, Alerts, Session Revocation & IP Actions
  app.get('/api/admin/security/overview', requirePermission('security'), async (_req, res) => {
    const [securitySettings, systemSettings] = await Promise.all([
      getSecuritySettings(),
      getSystemSettings(),
    ]);
    const overviewData = await getSecurityCenterOverview({
      securitySettings,
      maintenanceMode: Boolean(systemSettings.maintenanceMode),
      sessionSecretConfigured: isSessionSecretConfigured(),
      turnstileConfigured: isTurnstileConfigured(),
      turnstileTestKey: hasTurnstileTestKeyConfigured(),
      firebaseConfigured: isFirebaseAuthConfigured(),
      supabaseConfigured: isSupabaseConfigured(),
    });
    const remoteActivities = isSupabaseConfigured()
      ? await listUserActivitiesFromSupabase({ limit: 80 }).catch(() => null)
      : null;
    const recentActivities = remoteActivities ?? getBufferedUserActivities(80);
    res.json({
      overview: { ...overviewData, recentActivities },
      security: securitySettings,
    });
  });

  app.post('/api/admin/security/scan', requirePermission('security'), async (req, res) => {
    const [securitySettings, systemSettings] = await Promise.all([
      getSecuritySettings(),
      getSystemSettings(),
    ]);
    const scan = await runSecuritySelfScan({
      sessionSecretConfigured: isSessionSecretConfigured(),
      turnstileConfigured: isTurnstileConfigured(),
      turnstileTestKey: hasTurnstileTestKeyConfigured(),
      firebaseConfigured: isFirebaseAuthConfigured(),
      supabaseConfigured: isSupabaseConfigured(),
      securitySettings,
      maintenanceMode: Boolean(systemSettings.maintenanceMode),
    });
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'SECURITY_SELF_SCAN_EXECUTED',
      targetType: 'security',
      details: { score: scan.score, status: scan.status },
      ipAddress: getClientIp(req),
    });
    res.json({ scan });
  });

  app.post('/api/admin/security/alerts/:id/acknowledge', requirePermission('security'), async (req, res) => {
    const alertId = String(req.params.id || '').trim();
    const ok = await acknowledgeSecurityAlertById(alertId);
    if (!ok) {
      res.status(404).json({ error: 'التنبيه الأمني غير موجود.' });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'SECURITY_ALERT_ACKNOWLEDGED',
      targetType: 'security_alert',
      targetId: alertId,
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true });
  });

  app.post('/api/admin/security/revoke-user-sessions', requirePermission('security'), async (req, res) => {
    const schema = z.object({
      emailOrUserId: z.string().trim().min(3).max(120),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'أدخل البريد الإلكتروني أو معرف المستخدم المراد إنهاء جلساته.' });
      return;
    }
    const needle = parsed.data.emailOrUserId.toLowerCase();
    let targetUser: StoredUserRecord | null = null;
    if (isSupabaseConfigured()) {
      const byEmail = needle.includes('@')
        ? await lookupUserByEmailInSupabase(needle)
        : await lookupUserByIdInSupabase(parsed.data.emailOrUserId);
      if (byEmail.ok) targetUser = byEmail.user;
    } else {
      const db = getDb();
      targetUser =
        db.users.find(
          (u) => u.email.toLowerCase() === needle || u.id === parsed.data.emailOrUserId
        ) ?? null;
    }

    if (!targetUser) {
      res.status(404).json({ error: 'لم يتم العثور على الحساب المطلوب.' });
      return;
    }

    targetUser.tokenVersion = (targetUser.tokenVersion ?? 1) + 1;
    if (isSupabaseConfigured()) {
      await updateUserInSupabase(targetUser.id, { tokenVersion: targetUser.tokenVersion });
    } else {
      saveDb();
    }

    await recordSecurityEvent({
      category: 'session_revoked',
      severity: 'medium',
      message: `Admin revoked all active sessions for ${targetUser.email}`,
      ip: getClientIp(req),
      method: req.method,
      path: req.originalUrl,
      actorEmail: req.userRecord?.email ?? 'admin',
      userId: targetUser.id,
    });

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'USER_SESSIONS_REVOKED',
      targetType: 'user',
      targetId: targetUser.id,
      targetEmail: targetUser.email,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, email: targetUser.email, tokenVersion: targetUser.tokenVersion });
  });

  app.post('/api/admin/security/ip-block', requirePermission('security'), async (req, res) => {
    const schema = z.object({
      ip: z.string().trim().min(3).max(64),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'عنوان IP غير صالح.' });
      return;
    }
    const cleanIp = normalizeIp(parsed.data.ip);
    const currentIp = normalizeIp(getClientIp(req));
    if (cleanIp === currentIp) {
      res.status(400).json({ error: 'لا يمكنك حظر عنوان IP الخاص بجلستك الإدارية الحالية.' });
      return;
    }
    const current = await getSecuritySettings();
    const nextBlocked = Array.from(new Set([...current.blockedIps, cleanIp]));
    const saved = await saveSecuritySettings({ ...current, blockedIps: nextBlocked });

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'SECURITY_IP_BLOCKED',
      targetType: 'ip',
      targetId: cleanIp,
      ipAddress: getClientIp(req),
    });
    res.json({ security: saved });
  });

  app.delete('/api/admin/security/ip-block/:ip', requirePermission('security'), async (req, res) => {
    const targetIp = normalizeIp(decodeURIComponent(String(req.params.ip || '')));
    const current = await getSecuritySettings();
    const saved = await saveSecuritySettings({
      ...current,
      blockedIps: current.blockedIps.filter((ip) => ip !== targetIp),
    });

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'SECURITY_IP_UNBLOCKED',
      targetType: 'ip',
      targetId: targetIp,
      ipAddress: getClientIp(req),
    });
    res.json({ security: saved });
  });

  // Admin: VPN, Proxy, Tor, Datacenter & Anonymizer Protection
  const vpnProviderSchema = z.enum(['proxycheck', 'vpnapi', 'iphub', 'ipinfo', 'ipapi_is']);

  app.get('/api/admin/vpn-protection', requirePermission('security'), async (_req, res) => {
    const overview = await getVpnProtectionOverview({ bypassCache: true });
    res.json({ vpnProtection: overview });
  });

  app.put('/api/admin/vpn-protection/config', requirePermission('security'), async (req, res) => {
    const schema = z.object({
      enabled: z.boolean().optional(),
      blockVpn: z.boolean().optional(),
      blockProxy: z.boolean().optional(),
      blockTor: z.boolean().optional(),
      blockDatacenter: z.boolean().optional(),
      blockAnonymizer: z.boolean().optional(),
      provider: vpnProviderSchema.optional(),
      apiKey: z.string().max(300).optional(),
      clearApiKey: z.boolean().optional(),
      timeoutMs: z.number().int().min(1500).max(6000).optional(),
      cacheTtlSeconds: z.number().int().min(60).max(86400).optional(),
      maxVpnStrikes: z.number().int().min(2).max(10).optional(),
      strikeCooldownMinutes: z.number().int().min(1).max(120).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid VPN protection configuration payload.' });
      return;
    }

    const updatedConfig = await updateVpnProtectionConfig(parsed.data);
    const overview = await getVpnProtectionOverview();

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'VPN_PROTECTION_CONFIG_UPDATED',
      targetType: 'vpn_protection',
      details: {
        enabled: updatedConfig.enabled,
        provider: updatedConfig.provider,
        blockVpn: updatedConfig.blockVpn,
        blockProxy: updatedConfig.blockProxy,
        blockTor: updatedConfig.blockTor,
        blockDatacenter: updatedConfig.blockDatacenter,
        blockAnonymizer: updatedConfig.blockAnonymizer,
        apiKeyUpdated: Boolean(parsed.data.apiKey?.trim()),
        apiKeyCleared: Boolean(parsed.data.clearApiKey),
      },
      ipAddress: getClientIp(req),
    });

    res.json({ vpnProtection: overview });
  });

  app.post('/api/admin/vpn-protection/whitelist', requirePermission('security'), async (req, res) => {
    const schema = z.object({
      ip: z.string().trim().min(3).max(64),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid IP address.' });
      return;
    }
    const cleanIp = normalizeIp(parsed.data.ip);
    if (net.isIP(cleanIp) === 0) {
      res.status(400).json({ error: 'Invalid IPv4 or IPv6 address format.' });
      return;
    }

    await updateVpnProtectionStateAtomically((state) => {
      state.config.whitelistedIps = Array.from(new Set([...state.config.whitelistedIps, cleanIp]));
      state.config.manualBlockedIps = state.config.manualBlockedIps.filter((e) => e.ip !== cleanIp);
      return state;
    });
    clearVpnIpCache();

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'VPN_WHITELIST_ADDED',
      targetType: 'ip',
      targetId: cleanIp,
      ipAddress: getClientIp(req),
    });

    res.json({ vpnProtection: await getVpnProtectionOverview() });
  });

  app.delete('/api/admin/vpn-protection/whitelist/:ip', requirePermission('security'), async (req, res) => {
    const cleanIp = normalizeIp(decodeURIComponent(String(req.params.ip || '')));
    if (net.isIP(cleanIp) === 0) {
      res.status(400).json({ error: 'Invalid IPv4 or IPv6 address format.' });
      return;
    }
    await updateVpnProtectionStateAtomically((state) => {
      state.config.whitelistedIps = state.config.whitelistedIps.filter((ip) => ip !== cleanIp);
      return state;
    });
    clearVpnIpCache();

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'VPN_WHITELIST_REMOVED',
      targetType: 'ip',
      targetId: cleanIp,
      ipAddress: getClientIp(req),
    });

    res.json({ vpnProtection: await getVpnProtectionOverview() });
  });

  app.post('/api/admin/vpn-protection/blocklist', requirePermission('security'), async (req, res) => {
    const schema = z.object({
      ip: z.string().trim().min(3).max(64),
      reason: z.string().trim().min(2).max(200).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid IP address and optional reason.' });
      return;
    }
    const cleanIp = normalizeIp(parsed.data.ip);
    if (net.isIP(cleanIp) === 0) {
      res.status(400).json({ error: 'Invalid IPv4 or IPv6 address format.' });
      return;
    }
    const currentIp = normalizeIp(resolveTrustedClientIp(req));
    if (cleanIp === currentIp) {
      res.status(400).json({ error: 'You cannot manually block your own current admin IP.' });
      return;
    }

    const reason = parsed.data.reason || 'Manually blocked by administrator';
    await updateVpnProtectionStateAtomically((state) => {
      state.config.whitelistedIps = state.config.whitelistedIps.filter((ip) => ip !== cleanIp);
      state.config.manualBlockedIps = [
        {
          ip: cleanIp,
          reason,
          addedBy: req.userRecord?.email ?? 'admin',
          createdAt: new Date().toISOString(),
        },
        ...state.config.manualBlockedIps.filter((e) => e.ip !== cleanIp),
      ];
      return state;
    });
    clearVpnIpCache();

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'VPN_MANUAL_IP_BLOCKED',
      targetType: 'ip',
      targetId: cleanIp,
      details: { reason },
      ipAddress: getClientIp(req),
    });

    res.json({ vpnProtection: await getVpnProtectionOverview() });
  });

  app.delete('/api/admin/vpn-protection/blocklist/:ip', requirePermission('security'), async (req, res) => {
    const cleanIp = normalizeIp(decodeURIComponent(String(req.params.ip || '')));
    if (net.isIP(cleanIp) === 0) {
      res.status(400).json({ error: 'Invalid IPv4 or IPv6 address format.' });
      return;
    }
    await updateVpnProtectionStateAtomically((state) => {
      state.config.manualBlockedIps = state.config.manualBlockedIps.filter((e) => e.ip !== cleanIp);
      return state;
    });
    clearVpnIpCache();

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'VPN_MANUAL_IP_UNBLOCKED',
      targetType: 'ip',
      targetId: cleanIp,
      ipAddress: getClientIp(req),
    });

    res.json({ vpnProtection: await getVpnProtectionOverview() });
  });

  app.post('/api/admin/vpn-protection/test-ip', requirePermission('security'), async (req, res) => {
    const schema = z.object({
      ip: z.string().trim().min(3).max(64),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid IP address to test.' });
      return;
    }
    const cleanIp = normalizeIp(parsed.data.ip);
    if (net.isIP(cleanIp) === 0) {
      res.status(400).json({ error: 'Invalid IPv4 or IPv6 address format.' });
      return;
    }
    const verdict = await evaluateIpAccess({
      ip: cleanIp,
      dryRun: true,
      bypassCache: true,
      path: '/admin/test-ip',
      method: 'TEST',
    });
    res.json({ result: verdict });
  });

  app.post('/api/admin/vpn-protection/cache/clear', requirePermission('security'), async (req, res) => {
    const clearedEntries = clearVpnIpCache();
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'VPN_CACHE_CLEARED',
      targetType: 'vpn_protection',
      details: { clearedEntries },
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true, clearedEntries, vpnProtection: await getVpnProtectionOverview() });
  });

  // Admin: Account VPN Strikes & Ban Management
  app.get('/api/admin/vpn-protection/accounts', requirePermission('security'), async (req, res) => {
    const rawFilter = String(req.query.filter || 'all').toLowerCase();
    const filter: 'all' | 'banned' | 'flagged' =
      rawFilter === 'banned' ? 'banned' : rawFilter === 'flagged' ? 'flagged' : 'all';
    const search = typeof req.query.search === 'string' ? req.query.search.slice(0, 120) : '';
    const data = await listAccountVpnRecords({ filter, search });
    res.setHeader('Cache-Control', 'no-store');
    res.json(data);
  });

  app.post('/api/admin/vpn-protection/accounts/:userId/ban', requirePermission('security'), async (req, res) => {
    const userId = String(req.params.userId || '').trim();
    const schema = z.object({
      reason: z.string().trim().min(2).max(260).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!userId || !parsed.success) {
      res.status(400).json({ error: 'بيانات الحظر غير صالحة.' });
      return;
    }

    const lookup = await resolveLiveUserBySub(userId);
    if (!lookup.ok || !lookup.user) {
      res.status(404).json({ error: 'المستخدم غير موجود.' });
      return;
    }
    const targetUser = lookup.user;
    if (targetUser.id === req.userRecord?.id) {
      res.status(400).json({ error: 'لا يمكنك حظر حسابك الشخصي.' });
      return;
    }
    const targetAdminAccess = await resolveLiveAdminAccess(targetUser);
    const result = await banAccountManually({
      userId: targetUser.id,
      email: targetUser.email,
      username: targetUser.username || targetUser.fullName || targetUser.email,
      reason: parsed.data.reason || 'تم الحظر يدوياً من لوحة إدارة الأمان.',
      adminEmail: req.userRecord?.email ?? 'admin',
      isTargetAdmin: Boolean(targetAdminAccess),
    });
    if (!result.ok) {
      res.status(403).json({ error: result.error });
      return;
    }

    targetUser.status = 'suspended';
    targetUser.tokenVersion = (targetUser.tokenVersion ?? 1) + 1;
    if (isSupabaseConfigured()) {
      await updateUserInSupabase(targetUser.id, {
        status: 'suspended',
        tokenVersion: targetUser.tokenVersion,
      });
      invalidateUserCache(targetUser.id);
    } else {
      saveDb();
    }

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'USER_BANNED_SECURITY',
      targetType: 'user',
      targetId: targetUser.id,
      targetEmail: targetUser.email,
      details: { reason: result.record.banReason },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, record: result.record });
  });

  app.post('/api/admin/vpn-protection/accounts/:userId/unban', requirePermission('security'), async (req, res) => {
    const userId = String(req.params.userId || '').trim();
    const schema = z.object({
      resetStrikes: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body ?? {});
    if (!userId || !parsed.success) {
      res.status(400).json({ error: 'بيانات رفع الحظر غير صالحة.' });
      return;
    }

    const result = await unbanAccountManually({
      userId,
      adminEmail: req.userRecord?.email ?? 'admin',
      resetStrikes: parsed.data.resetStrikes !== false,
    });

    const lookup = await resolveLiveUserBySub(userId);
    if (lookup.ok && lookup.user) {
      lookup.user.status = 'active';
      lookup.user.tokenVersion = (lookup.user.tokenVersion ?? 1) + 1;
      if (isSupabaseConfigured()) {
        await updateUserInSupabase(lookup.user.id, {
          status: 'active',
          tokenVersion: lookup.user.tokenVersion,
        });
        invalidateUserCache(lookup.user.id);
      } else {
        saveDb();
      }
    }

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'USER_UNBANNED_VPN',
      targetType: 'user',
      targetId: userId,
      targetEmail: result.record?.email ?? (lookup.ok ? lookup.user?.email : undefined) ?? undefined,
      details: { resetStrikes: parsed.data.resetStrikes !== false },
      ipAddress: getClientIp(req),
    });
    void recordSecurityEvent({
      category: 'account_unbanned',
      severity: 'low',
      message: `Admin ${req.userRecord?.email ?? 'admin'} lifted ban for user ${result.record?.email ?? userId}`,
      ip: getClientIp(req),
      method: req.method,
      path: req.originalUrl,
      actorEmail: req.userRecord?.email ?? 'admin',
      userId,
    });

    res.json({ ok: true, record: result.record });
  });

  app.post('/api/admin/security/maintenance', requirePermission('security'), async (req, res) => {
    const schema = z.object({
      enabled: z.boolean(),
      message: z.string().trim().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'معاملات وضع الصيانة غير صالحة.' });
      return;
    }
    const current = await getSystemSettings();
    const next = await saveSystemSettings({
      ...current,
      maintenanceMode: parsed.data.enabled,
      ...(parsed.data.message ? { maintenanceMessage: parsed.data.message } : {}),
    });
    clearSystemStatusCache();

    await recordSecurityEvent({
      category: 'maintenance_toggle',
      severity: 'medium',
      message: `Emergency maintenance mode ${parsed.data.enabled ? 'ENABLED' : 'DISABLED'} by admin`,
      ip: getClientIp(req),
      method: req.method,
      path: req.originalUrl,
      actorEmail: req.userRecord?.email ?? 'admin',
      userId: req.userRecord?.id ?? null,
    });

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: parsed.data.enabled ? 'MAINTENANCE_MODE_ENABLED' : 'MAINTENANCE_MODE_DISABLED',
      targetType: 'system_settings',
      ipAddress: getClientIp(req),
    });
    res.json({ system: next });
  });

  const SystemSettingsPatchSchema = z
    .object({
      maintenanceMode: z.boolean().optional(),
      maintenanceMessage: z.string().trim().min(1).max(500).optional(),
      registrationEnabled: z.boolean().optional(),
      freeFireEnabled: z.boolean().optional(),
      pubgEnabled: z.boolean().optional(),
      checkerEnabled: z.boolean().optional(),
      dnaEnabled: z.boolean().optional(),
      aiEnabled: z.boolean().optional(),
      complaintsEnabled: z.boolean().optional(),
      musicEnabled: z.boolean().optional(),
      defaultMusicTrack: z.enum(['cyber_pulse', 'tactical_night', 'obsidian_chill']).optional(),
      defaultMusicVolume: z.number().min(0).max(1).optional(),
      siteName: z.string().trim().min(1).max(80).optional(),
      siteTagline: z.string().trim().min(1).max(160).optional(),
      defaultLanguage: z.enum(['ar', 'en', 'fr']).optional(),
      defaultTheme: z.enum(['dark', 'light']).optional(),
      freeFireTimeoutMs: z.number().int().min(1500).max(30000).optional(),
      freeFireCacheTtlSeconds: z.number().int().min(0).max(3600).optional(),
      freeFireRateLimitPerMin: z.number().int().min(5).max(300).optional(),
      pubgTimeoutMs: z.number().int().min(1500).max(30000).optional(),
      pubgCacheTtlSeconds: z.number().int().min(0).max(3600).optional(),
      pubgRateLimitPerMin: z.number().int().min(5).max(300).optional(),
      globalApiTimeoutMs: z.number().int().min(2000).max(45000).optional(),
      providerFailoverEnabled: z.boolean().optional(),
      providerCircuitThreshold: z.number().int().min(1).max(20).optional(),
      maxConcurrentChecks: z.number().int().min(1).max(25).optional(),
      cacheEnabled: z.boolean().optional(),
      lazyLoadAdminPanels: z.boolean().optional(),
      reducedMotionDefault: z.boolean().optional(),
      aiMaxTokens: z.number().int().min(128).max(4096).optional(),
      aiTimeoutMs: z.number().int().min(3000).max(60000).optional(),
      updatedAt: z.string().optional(),
    })
    .strip();

  app.get('/api/admin/settings/system', requirePermission('settings'), async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const system = await getSystemSettings();
    res.json({
      system,
      supabaseConfigured: isSupabaseConfigured(),
    });
  });

  app.put('/api/admin/settings/system', requirePermission('settings'), async (req, res) => {
    const rawIncoming =
      req.body?.system && typeof req.body.system === 'object' ? req.body.system : {};
    const parsed = SystemSettingsPatchSchema.safeParse(rawIncoming);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid system settings values.',
        details: parsed.error.issues.slice(0, 6).map((i) => `${i.path.join('.')}: ${i.message}`),
      });
      return;
    }
    try {
      const current = await getSystemSettings();
      const incoming = parsed.data;
      const changedKeys = Object.keys(incoming).filter(
        (k) =>
          k !== 'updatedAt' &&
          (incoming as Record<string, unknown>)[k] !==
            (current as unknown as Record<string, unknown>)[k]
      );
      const next = await saveSystemSettings({ ...current, ...incoming });
      const flagPairs: Array<[keyof typeof next, string]> = [
        ['freeFireEnabled', 'freefire_ui'],
        ['pubgEnabled', 'pubg_ui'],
        ['dnaEnabled', 'dna_card'],
        ['aiEnabled', 'ai_assistant'],
        ['complaintsEnabled', 'complaints'],
      ];
      for (const [sysKey, flagId] of flagPairs) {
        if (Object.prototype.hasOwnProperty.call(incoming, sysKey) && typeof next[sysKey] === 'boolean') {
          await updateSingleFeatureFlag(
            flagId,
            { enabled: Boolean(next[sysKey]) },
            req.userRecord?.email ?? 'admin'
          );
        }
      }
      clearSystemStatusCache();
      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'admin',
        actorRole: req.adminAccess?.adminRole ?? 'admin',
        action: 'SYSTEM_SETTINGS_UPDATED',
        targetType: 'system_settings',
        details: { maintenanceMode: next.maintenanceMode, changedKeys },
        ipAddress: getClientIp(req),
      });
      res.json({
        system: next,
        supabaseConfigured: isSupabaseConfigured(),
        changedKeys,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to persist system settings.',
      });
    }
  });

  app.post('/api/admin/settings/system/reset', requirePermission('settings'), async (req, res) => {
    try {
      const next = await saveSystemSettings({ ...DEFAULT_SYSTEM_SETTINGS });
      clearSystemStatusCache();
      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'admin',
        actorRole: req.adminAccess?.adminRole ?? 'admin',
        action: 'SYSTEM_SETTINGS_RESET',
        targetType: 'system_settings',
        details: { resetToDefaults: true },
        ipAddress: getClientIp(req),
      });
      res.json({
        system: next,
        supabaseConfigured: isSupabaseConfigured(),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to reset system settings.',
      });
    }
  });

  // --------------------------------------------------
  // ADMIN FEATURE & SERVICE FLAGS MANAGEMENT
  // --------------------------------------------------

  const FeatureFlagPatchSchema = z.object({
    status: z.enum(['active', 'disabled', 'testing']).optional(),
    enabled: z.boolean().optional(),
    label: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().min(1).max(320).optional(),
    category: z.enum(['interface', 'checker', 'service', 'community']).optional(),
    alertTitle: z.string().trim().min(1).max(120).optional(),
    alertMessage: z.string().trim().min(1).max(400).optional(),
  });

  const syncSystemBooleansFromFeatures = async (
    flags: Record<string, { enabled: boolean; status?: string }>
  ) => {
    const sys = await getSystemSettings();
    const isActive = (entry?: { enabled: boolean; status?: string }) =>
      Boolean(entry && entry.enabled !== false && (!entry.status || entry.status === 'active'));
    const patch: Partial<typeof sys> = {};
    if (flags.freefire_ui) patch.freeFireEnabled = isActive(flags.freefire_ui);
    if (flags.pubg_ui) patch.pubgEnabled = isActive(flags.pubg_ui);
    if (flags.dna_card) patch.dnaEnabled = isActive(flags.dna_card);
    if (flags.ai_assistant) patch.aiEnabled = isActive(flags.ai_assistant);
    if (flags.complaints) patch.complaintsEnabled = isActive(flags.complaints);
    if (Object.keys(patch).length > 0) {
      await saveSystemSettings({ ...sys, ...patch });
    }
    clearSystemStatusCache();
  };

  app.get('/api/admin/features', requirePermission('features'), async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const [flags, allLogs] = await Promise.all([
      getFeatureFlags(),
      isSupabaseConfigured()
        ? listAuditLogsFromSupabase(100)
        : Promise.resolve(getDb().adminAuditLogs),
    ]);
    const featureAuditLogs = allLogs
      .filter((entry) => entry.targetType === 'feature_flag')
      .slice(0, 30);
    res.json({ featureFlags: flags, auditLogs: featureAuditLogs });
  });

  app.put('/api/admin/features/:id', requirePermission('features'), async (req, res) => {
    const featureId = String(req.params.id || '').trim().toLowerCase();
    if (!/^[a-z0-9_-]{2,48}$/.test(featureId)) {
      res.status(400).json({
        error: 'معرّف الميزة غير صالح (استخدم أحرف إنجليزية صغيرة أو أرقام أو _ أو - فقط).',
      });
      return;
    }
    const parsed = FeatureFlagPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'بيانات الميزة غير صالحة.',
      });
      return;
    }

    try {
      const { flags, updated, previousStatus } = await updateSingleFeatureFlag(
        featureId,
        parsed.data,
        req.userRecord?.email ?? 'admin'
      );
      await syncSystemBooleansFromFeatures(flags);
      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'admin',
        actorRole: req.adminAccess?.adminRole ?? 'admin',
        action: 'FEATURE_FLAG_UPDATED',
        targetType: 'feature_flag',
        targetId: featureId,
        details: {
          previousStatus,
          newStatus: updated.status || (updated.enabled ? 'active' : 'disabled'),
          enabled: updated.enabled,
          alertTitle: updated.alertTitle,
          category: updated.category,
        },
        ipAddress: getClientIp(req),
      });
      res.setHeader('Cache-Control', 'no-store');
      res.json({ featureFlag: updated, featureFlags: flags });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'تعذّر حفظ إعدادات الميزة.';
      const status = (err as { status?: number })?.status || 500;
      res.status(status).json({ error: message });
    }
  });

  app.put('/api/admin/features', requirePermission('features'), async (req, res) => {
    const incoming = req.body?.featureFlags;
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
      res.status(400).json({ error: 'صيغة قائمة الميزات غير صالحة.' });
      return;
    }
    try {
      const saved = await saveFeatureFlags(incoming, req.userRecord?.email ?? 'admin');
      await syncSystemBooleansFromFeatures(saved);
      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email ?? 'admin',
        actorRole: req.adminAccess?.adminRole ?? 'admin',
        action: 'FEATURE_FLAGS_BULK_UPDATED',
        targetType: 'feature_flag',
        details: {
          count: Object.keys(saved).length,
          disabled: Object.values(saved)
            .filter((f) => !f.enabled || (f.status && f.status !== 'active'))
            .map((f) => ({ id: f.id, status: f.status || 'disabled' })),
        },
        ipAddress: getClientIp(req),
      });
      res.setHeader('Cache-Control', 'no-store');
      res.json({ featureFlags: saved });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'تعذّر حفظ قائمة الميزات.';
      const status = (err as { status?: number })?.status || 500;
      res.status(status).json({ error: message });
    }
  });

  app.get('/api/admin/cms/gallery', requirePermission('gallery'), async (_req, res) => {
    res.json({ gallery: await getCmsGallery() });
  });
  app.put('/api/admin/cms/gallery', requirePermission('gallery'), async (req, res) => {
    const items = Array.isArray(req.body?.gallery) ? req.body.gallery : [];
    const saved = await saveCmsGallery(items);
    res.json({ gallery: saved });
  });

  app.get('/api/admin/cms/avatars', requirePermission('gallery'), async (_req, res) => {
    res.json({ avatars: await getAvatarPresets() });
  });
  app.put('/api/admin/cms/avatars', requirePermission('gallery'), async (req, res) => {
    const rawItems = Array.isArray(req.body?.avatars) ? req.body.avatars : [];
    const schema = z.object({
      id: z.string().trim().min(1).max(64),
      name: z.string().trim().min(1).max(80),
      category: z.enum(['freefire', 'pubg', 'anime', '3d_cartoon', 'gaming']).default('freefire'),
      badge: z.string().trim().min(1).max(30).default('Avatar'),
      url: z
        .string()
        .trim()
        .min(1)
        .max(512)
        .refine(
          (v) =>
            (v.startsWith('/assets/') ||
              v.startsWith('/api/avatars/') ||
              v.startsWith('https://')) &&
            !/\.svg(\?|#|$)/i.test(v),
          { message: 'رابط الصورة الرمزية غير آمن.' }
        ),
      active: z.boolean().default(true),
    });
    const sanitized: AvatarPresetItem[] = [];
    for (const item of rawItems) {
      const parsed = schema.safeParse(item);
      if (parsed.success) {
        sanitized.push({
          id: parsed.data.id,
          name: parsed.data.name,
          category: parsed.data.category,
          badge: parsed.data.badge,
          url: parsed.data.url,
          active: parsed.data.active,
        });
      }
    }
    if (sanitized.length === 0) {
      res.status(400).json({ error: 'يجب توفر صورة رمزية صالحة واحدة على الأقل.' });
      return;
    }
    const saved = await saveAvatarPresets(sanitized);
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'CMS_AVATAR_PRESETS_UPDATED',
      targetType: 'cms',
      details: { total: saved.length, active: saved.filter((a) => a.active).length },
      ipAddress: getClientIp(req),
    });
    res.json({ avatars: saved });
  });

  app.get('/api/admin/cms/banners', requirePermission('gallery'), async (_req, res) => {
    res.json({ banners: await getBannerPresets() });
  });
  app.put('/api/admin/cms/banners', requirePermission('gallery'), async (req, res) => {
    const rawItems = Array.isArray(req.body?.banners) ? req.body.banners : [];
    const schema = z.object({
      id: z.string().trim().min(1).max(64),
      name: z.string().trim().min(1).max(80),
      category: z.enum(['krypton', 'freefire', 'pubg', 'anime']).default('krypton'),
      badge: z.string().trim().min(1).max(30).default('Banner'),
      url: z
        .string()
        .trim()
        .min(1)
        .max(512)
        .refine(
          (v) =>
            (v.startsWith('/assets/') ||
              v.startsWith('/api/avatars/') ||
              v.startsWith('https://')) &&
            !/\.svg(\?|#|$)/i.test(v),
          { message: 'رابط الغلاف غير آمن.' }
        ),
      active: z.boolean().default(true),
    });
    const sanitized: BannerPresetItem[] = [];
    for (const item of rawItems) {
      const parsed = schema.safeParse(item);
      if (parsed.success) {
        sanitized.push(parsed.data);
      }
    }
    if (sanitized.length === 0) {
      res.status(400).json({ error: 'يجب توفر صورة غلاف صالحة واحدة على الأقل.' });
      return;
    }
    const saved = await saveBannerPresets(sanitized);
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'CMS_BANNERS_UPDATED',
      targetType: 'settings',
      details: {
        totalCount: saved.length,
        activeCount: saved.filter((b) => b.active).length,
      },
      ipAddress: getClientIp(req),
    }).catch(() => {});
    res.json({ banners: saved });
  });

  app.get('/api/admin/profile-settings', requirePermission('gallery'), async (_req, res) => {
    res.json({ settings: await getProfileSettings() });
  });
  app.put('/api/admin/profile-settings', requirePermission('gallery'), async (req, res) => {
    const schema = z.object({
      defaultBio: z.string().trim().max(240).optional(),
      defaultTheme: z
        .enum(['cyber_cyan', 'neon_purple', 'emerald_core', 'solar_gold', 'crimson_edge'])
        .optional(),
      defaultBackground: z
        .enum(['obsidian_grid', 'cyber_aurora', 'emerald_matrix', 'midnight_nebula', 'carbon_stealth'])
        .optional(),
      defaultAvatarUrl: SafeMediaUrlSchema.optional(),
      defaultBannerUrl: SafeMediaUrlSchema.optional(),
      allowCustomAvatarUpload: z.boolean().optional(),
      allowCustomBannerUpload: z.boolean().optional(),
      allowUsernameChange: z.boolean().optional(),
      maxAvatarSizeMb: z.number().min(1).max(5).optional(),
      maxBannerSizeMb: z.number().min(1).max(5).optional(),
    });
    const parsed = schema.safeParse(req.body?.settings || req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'إعدادات الملف الشخصي غير صالحة.' });
      return;
    }
    const saved: ProfileSystemSettings = await saveProfileSettings(parsed.data);
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email ?? 'admin',
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'PROFILE_SETTINGS_UPDATED',
      targetType: 'settings',
      details: {
        allowCustomAvatarUpload: saved.allowCustomAvatarUpload,
        allowCustomBannerUpload: saved.allowCustomBannerUpload,
        maxAvatarSizeMb: saved.maxAvatarSizeMb,
      },
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true, settings: saved });
  });

  app.get('/api/admin/avatars/monitoring', requirePermission('gallery'), async (_req, res) => {
    const [logs, metaMap, users] = await Promise.all([
      getAvatarUploadLogs(),
      getAllUserProfilesMeta({ bypassCache: true }),
      isSupabaseConfigured()
        ? listAllUsersFromSupabase().catch(() => [])
        : Promise.resolve(getDb().users),
    ]);

    let localStoredFiles = 0;
    let localStorageBytes = 0;
    try {
      const avatarsDir = path.resolve(getAvatarsDir());
      if (fs.existsSync(avatarsDir)) {
        for (const f of fs.readdirSync(avatarsDir)) {
          const stat = fs.statSync(path.join(avatarsDir, f));
          if (stat.isFile()) {
            localStoredFiles += 1;
            localStorageBytes += stat.size;
          }
        }
      }
    } catch {
      // Ignore fs inspection errors
    }

    const userAvatars = users
      .map((u) => {
        const meta = metaMap[u.id] || {};
        const resolvedAvatar =
          meta.avatarUrl !== undefined ? meta.avatarUrl : u.avatarUrl || null;
        return {
          userId: u.id,
          username: u.username,
          email: u.email,
          avatarUrl: resolvedAvatar,
          bannerUrl: meta.bannerUrl || null,
          updatedAt: meta.updatedAt || null,
        };
      })
      .filter((u) => Boolean(u.avatarUrl || u.bannerUrl))
      .slice(0, 60);

    const monitoring: AdminAvatarMonitoringData = {
      stats: {
        totalUploads: logs.length,
        successCount: logs.filter((l) => l.status === 'success').length,
        errorCount: logs.filter((l) => l.status === 'error').length,
        avatarErrors: logs.filter((l) => l.status === 'error' && l.kind === 'avatar').length,
        bannerErrors: logs.filter((l) => l.status === 'error' && l.kind === 'banner').length,
        usersWithCustomAvatar: users.filter((u) => {
          const meta = metaMap[u.id] || {};
          const av = meta.avatarUrl !== undefined ? meta.avatarUrl : u.avatarUrl || '';
          return String(av || '').startsWith('/api/avatars/');
        }).length,
        usersWithCustomBanner: Object.values(metaMap).filter((m) => (m?.bannerUrl || '').startsWith('/api/avatars/')).length,
        localStoredFiles,
        localStorageBytes,
      },
      recentLogs: logs.slice(0, 40),
      userAvatars,
    };

    res.json(monitoring);
  });

  app.delete('/api/admin/users/:id/avatar', requirePermission('gallery'), async (req, res) => {
    const userId = String(req.params.id || '').trim();
    if (!userId) {
      res.status(400).json({ error: 'User ID required.' });
      return;
    }
    const defaults = await getProfileSettings();
    const nextDefault = defaults.defaultAvatarUrl || null;
    if (isSupabaseConfigured()) {
      await updateUserInSupabase(userId, { avatarUrl: nextDefault }).catch(() => {});
    } else {
      const target = getDb().users.find((u) => u.id === userId);
      if (target) {
        target.avatarUrl = nextDefault;
        saveDb();
      }
    }
    const currentMeta = await getUserProfileMeta(userId);
    await saveUserProfileMeta(userId, {
      ...currentMeta,
      avatarUrl: nextDefault,
      bannerUrl: currentMeta.bannerUrl,
    });
    clearProfileMetaCache();
    res.json({ ok: true, avatarUrl: nextDefault });
  });

  app.get('/api/admin/performance', requirePermission('overview'), async (_req, res) => {
    const [avatars, banners, gallery] = await Promise.all([
      getAvatarPresets(),
      getBannerPresets(),
      getCmsGallery(),
    ]);
    let totalAssetBytes = 0;
    const scanDir = (dir: string) => {
      try {
        if (!fs.existsSync(dir)) return;
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) scanDir(full);
          else if (entry.isFile()) totalAssetBytes += fs.statSync(full).size;
        }
      } catch {
        // Ignore fs errors
      }
    };
    scanDir(path.resolve(process.cwd(), 'public', 'assets'));
    const mem = process.memoryUsage();
    const perf: AdminPerformanceStats = {
      uptimeSeconds: Math.round(process.uptime()),
      memoryRssMb: Math.round((mem.rss / (1024 * 1024)) * 10) / 10,
      memoryHeapUsedMb: Math.round((mem.heapUsed / (1024 * 1024)) * 10) / 10,
      memoryHeapTotalMb: Math.round((mem.heapTotal / (1024 * 1024)) * 10) / 10,
      nodeVersion: process.version,
      activeAvatarPresets: avatars.filter((a) => a.active).length,
      activeBannerPresets: banners.filter((b) => b.active).length,
      activeGalleryItems: gallery.filter((g) => g.active).length,
      totalAssetsMb: Math.round((totalAssetBytes / (1024 * 1024)) * 100) / 100,
      storageMode: isSupabaseConfigured() ? 'supabase' : 'local',
      timestamp: new Date().toISOString(),
    };
    res.json(perf);
  });

  app.get('/api/admin/cms/faqs', requirePermission('faqs'), async (_req, res) => {
    res.json({ faqs: await getCmsFaqs() });
  });
  app.put('/api/admin/cms/faqs', requirePermission('faqs'), async (req, res) => {
    const items = Array.isArray(req.body?.faqs) ? req.body.faqs : [];
    const saved = await saveCmsFaqs(items);
    res.json({ faqs: saved });
  });

  app.get('/api/admin/cms/content', requirePermission('content'), async (_req, res) => {
    res.json({ websiteContent: await getWebsiteContent() });
  });
  app.put('/api/admin/cms/content', requirePermission('content'), async (req, res) => {
    const saved = await saveWebsiteContent(req.body?.websiteContent || {});
    res.json({ websiteContent: saved });
  });

  app.get('/api/admin/logs', requirePermission('logs'), async (_req, res) => {
    const logs = isSupabaseConfigured()
      ? await listAuditLogsFromSupabase(200)
      : getDb().adminAuditLogs;
    res.json({ logs });
  });

  app.post(
    '/api/admin/notifications/broadcast',
    requirePermission('notifications'),
    async (req, res) => {
      const target = req.body?.target === 'user' ? 'user' : 'all';
      const userId = typeof req.body?.userId === 'string' ? req.body.userId.trim() : '';
      const title = String(req.body?.title ?? '').trim();
      const body = String(req.body?.body ?? '').trim();

      if (title.length < 2 || body.length < 2) {
        res.status(400).json({ error: 'أدخل عنوان ونص الإشعار.' });
        return;
      }

      const db = getDb();
      const users = isSupabaseConfigured() ? await listAllUsersFromSupabase(500) : db.users;

      const recipients =
        target === 'user'
          ? users.filter((u) => u.id === userId)
          : users.filter((u) => u.status !== 'suspended');

      const now = new Date().toISOString();
      const notes: UserNotification[] = recipients.map((u) => ({
        id: crypto.randomUUID(),
        userId: u.id,
        type: 'system_notice',
        title,
        body,
        read: false,
        createdAt: now,
      }));

      if (isSupabaseConfigured()) {
        await Promise.all(notes.map((n) => persistNotificationToSupabase(n)));
      } else {
        db.notifications.unshift(...notes);
        saveDb();
      }

      res.json({ sentCount: notes.length });
    }
  );

  // ===========================================================================
  // KRYPTON FF PUSH NOTIFICATIONS (Manual Admin Broadcasts & Device Opt-In)
  // ===========================================================================

  app.get('/api/push/config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getPublicPushConfig());
  });

  app.get('/api/push/my-devices', requireAuth, async (req, res) => {
    const userId = req.userRecord?.id;
    if (!userId) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const devices = await listUserPushDevicesMasked(userId);
    res.json({ devices });
  });

  app.post('/api/push/subscribe', requireAuth, pushSubscribeLimiter, async (req, res) => {
    const userId = req.userRecord?.id;
    if (!userId) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const schema = z.object({
      fcmToken: z.string().trim().min(20).max(4096),
      platform: z.string().trim().max(48).optional(),
      browser: z.string().trim().max(64).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'بيانات اشتراك الإشعارات غير صالحة.' });
      return;
    }
    const result = await subscribeUserPushDevice({
      userId,
      fcmToken: parsed.data.fcmToken,
      platform: parsed.data.platform,
      browser: parsed.data.browser,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error || 'تعذّر تفعيل الإشعارات.' });
      return;
    }
    const devices = await listUserPushDevicesMasked(userId);
    res.json({
      ok: true,
      device: result.device,
      deduplicated: Boolean(result.deduplicated),
      devices,
    });
  });

  app.post('/api/push/unsubscribe', requireAuth, async (req, res) => {
    const userId = req.userRecord?.id;
    if (!userId) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const schema = z.object({
      fcmToken: z.string().trim().max(4096).optional(),
      subscriptionId: z.string().trim().max(120).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: 'معرف الاشتراك غير صالح.' });
      return;
    }
    const result = await unsubscribeUserPushDevice({
      userId,
      fcmToken: parsed.data.fcmToken,
      subscriptionId: parsed.data.subscriptionId,
    });
    if (!result.ok) {
      res.status(500).json({ error: result.error || 'تعذّر إلغاء اشتراك الإشعارات.' });
      return;
    }
    const devices = await listUserPushDevicesMasked(userId);
    res.json({ ok: true, deactivatedCount: result.deactivatedCount, devices });
  });

  app.get('/api/admin/push/overview', requirePermission('notifications'), async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(await getAdminPushOverview());
  });

  app.post('/api/admin/push/send', requirePermission('notifications'), async (req, res) => {
    const schema = z.object({
      title: z.string().trim().min(2).max(100),
      body: z.string().trim().min(2).max(500),
      templateId: z
        .enum([
          'krypton_update',
          'krypton_maintenance',
          'service_restored',
          'krypton_news',
          'custom_admin',
        ])
        .optional(),
      imageUrl: z.string().trim().max(500).nullable().optional(),
      clickUrl: z.string().trim().max(400).nullable().optional(),
      mode: z.enum(['broadcast', 'test_device']).optional(),
      allowDuplicate: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'يرجى التحقق من عنوان ونص وروابط الإشعار قبل الإرسال.' });
      return;
    }

    const actorId = req.userRecord?.id || '';
    const actorEmail = req.userRecord?.email || 'admin';
    const result = await sendManualAdminPushBroadcast({
      actorUserId: actorId,
      actorEmail,
      title: parsed.data.title,
      body: parsed.data.body,
      templateId: parsed.data.templateId,
      imageUrl: parsed.data.imageUrl,
      clickUrl: parsed.data.clickUrl,
      mode: parsed.data.mode || 'broadcast',
      allowDuplicate: Boolean(parsed.data.allowDuplicate),
    });

    if (!result.ok) {
      res.status(result.status).json({
        error: result.error,
        missingSetup: result.missingSetup,
      });
      return;
    }

    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail,
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action:
        result.campaign.mode === 'test_device'
          ? 'PUSH_NOTIFICATION_TEST_SENT'
          : 'PUSH_NOTIFICATION_BROADCAST_SENT',
      targetType: 'push_campaign',
      targetId: result.campaign.id,
      details: {
        title: result.campaign.title,
        targetedCount: result.campaign.targetedCount,
        successCount: result.campaign.successCount,
        failureCount: result.campaign.failureCount,
        invalidatedCount: result.campaign.invalidatedCount,
      },
      ipAddress: getClientIp(req),
    });

    res.json({
      ok: true,
      campaign: result.campaign,
      batchesSent: result.batchesSent,
      overview: await getAdminPushOverview(),
    });
  });

  app.post('/api/admin/push/retry-failed', requirePermission('notifications'), async (req, res) => {
    const schema = z.object({
      campaignId: z.string().trim().min(4).max(120),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'معرف الحملة غير صالح.' });
      return;
    }
    const actorEmail = req.userRecord?.email || 'admin';
    const result = await retryFailedPushCampaign({
      campaignId: parsed.data.campaignId,
      actorUserId: req.userRecord?.id || '',
      actorEmail,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({
      ok: true,
      campaign: result.campaign,
      overview: await getAdminPushOverview(),
    });
  });

  app.delete('/api/admin/push/invalid-tokens', requirePermission('notifications'), async (req, res) => {
    const actorEmail = req.userRecord?.email || 'admin';
    const cleaned = await cleanupInvalidPushSubscriptions();
    if (!cleaned.ok) {
      res.status(500).json({ error: cleaned.error || 'تعذّر تنظيف التوكنات المعطلة.' });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail,
      actorRole: req.adminAccess?.adminRole ?? 'admin',
      action: 'PUSH_INVALID_TOKENS_CLEANED',
      targetType: 'push_subscriptions',
      details: { removedCount: cleaned.removedCount },
      ipAddress: getClientIp(req),
    });
    res.json({
      ok: true,
      removedCount: cleaned.removedCount,
      overview: await getAdminPushOverview(),
    });
  });

  app.get('/api/admin/supabase-status', requirePermission('overview'), async (_req, res) => {
    res.json(await getSupabaseDiagnostics());
  });

  // ===========================================================================
  // Visitor Analytics (Privacy-safe HMAC-SHA256 hashed IP, 30-day deduplication)
  // ===========================================================================
  app.post('/api/analytics/visit', (req, res) => {
    try {
      const trustedIp = resolveTrustedClientIp(req);
      const outcome = recordVisitorHit(trustedIp || 'unknown');
      res.status(200).json({
        ok: true,
        countedAsUnique: outcome.countedAsUnique,
        isNewVisitor: outcome.isNewVisitor,
      });
    } catch {
      res.status(200).json({ ok: false });
    }
  });

  app.get('/api/admin/visitors/analytics', requirePermission('overview'), (_req, res) => {
    res.json(getVisitorAnalyticsReport());
  });

  // ===========================================================================
  // KRYPTON API Gateway (v1 Unified API with API Keys, Scopes & Rate Limiting)
  // ===========================================================================
  const extractGatewayApiKey = (req: Request): string | null => {
    const headerKey = req.headers['x-api-key'];
    if (typeof headerKey === 'string' && headerKey.trim()) return headerKey.trim();
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
      return authHeader.slice(7).trim();
    }
    return null;
  };

  const formatKeyConfigZodError = (err: z.ZodError, fallbackMessage: string) => ({
    error: fallbackMessage,
    errorCode: 'INVALID_API_KEY_CONFIG',
    issues: err.issues.map((issue) => ({
      path: issue.path.join('.') || 'body',
      message: issue.message,
    })),
    details: err.format(),
  });

  const authorizePublicGatewayRequest = async (
    req: Request,
    res: Response,
    requiredScope: GatewayScope
  ): Promise<
    | { ok: true; keyId: string; keyPrefix: string; ownerUserId: string | null }
    | { ok: false }
  > => {
    const globalLimit = checkGlobalPublicApiIpRateLimit(getClientIp(req));
    res.setHeader('X-RateLimit-Limit', String(globalLimit.limit));
    res.setHeader('X-RateLimit-Remaining', String(globalLimit.remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(globalLimit.resetAtMs / 1000)));
    if (!globalLimit.allowed) {
      if (globalLimit.retryAfterSec) {
        res.setHeader('Retry-After', String(globalLimit.retryAfterSec));
      }
      res.status(429).json({
        ok: false,
        errorCode: 'GLOBAL_RATE_LIMIT_EXCEEDED',
        error: 'Global IP rate limit exceeded. Please retry shortly.',
      });
      return { ok: false };
    }

    const suppliedKey = extractGatewayApiKey(req);
    const policy = getPublicApiAccessPolicy();
    if (policy.mode === 'open' && !suppliedKey) {
      return { ok: true, keyId: 'public', keyPrefix: 'public_open', ownerUserId: null };
    }

    const auth = await authenticateGatewayKeyAsync(suppliedKey, requiredScope);
    if (!auth.ok) {
      if (auth.retryAfterSec) {
        res.setHeader('Retry-After', String(auth.retryAfterSec));
        res.setHeader('X-RateLimit-Remaining', '0');
      }
      res.status(auth.status).json({ ok: false, errorCode: auth.errorCode, error: auth.error });
      return { ok: false };
    }
    res.setHeader('X-RateLimit-Limit', String(auth.rateLimit.limit));
    res.setHeader('X-RateLimit-Remaining', String(auth.rateLimit.remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(auth.rateLimit.resetAtMs / 1000)));
    return {
      ok: true,
      keyId: auth.key.id,
      keyPrefix: auth.key.keyPrefix,
      ownerUserId: auth.key.ownerUserId ?? null,
    };
  };

  app.get('/api/v1/health', async (req, res) => {
    const started = Date.now();
    const auth = await authorizePublicGatewayRequest(req, res, 'stats:read');
    if (!auth.ok) return;
    const latencyMs = Date.now() - started;
    await recordGatewayRequestAsync({
      keyId: auth.keyId,
      keyPrefix: auth.keyPrefix,
      ownerUserId: auth.ownerUserId,
      endpoint: '/api/v1/health',
      method: 'GET',
      status: 200,
      success: true,
      latencyMs,
    });
    res.json({
      ok: true,
      version: '1.0',
      service: 'KRYPTON API Gateway',
      timestamp: new Date().toISOString(),
      latencyMs,
    });
  });

  app.get('/api/v1/freefire/account', async (req, res) => {
    const started = Date.now();
    const auth = await authorizePublicGatewayRequest(req, res, 'freefire:read');
    if (!auth.ok) return;

    const uid = typeof req.query.uid === 'string' ? req.query.uid.trim() : '';
    const regionRaw = typeof req.query.region === 'string' ? req.query.region.trim().toUpperCase() : 'AUTO';
    if (!/^\d{6,12}$/.test(uid)) {
      const latencyMs = Date.now() - started;
      await recordGatewayRequestAsync({
        keyId: auth.keyId,
        keyPrefix: auth.keyPrefix,
        ownerUserId: auth.ownerUserId,
        endpoint: '/api/v1/freefire/account',
        method: 'GET',
        status: 400,
        success: false,
        latencyMs,
        errorCode: 'INVALID_UID',
      });
      res.status(400).json({
        ok: false,
        errorCode: 'INVALID_UID',
        error: 'Provide a valid 6-12 digit Free Fire UID.',
      });
      return;
    }

    const regionParsed = AccountCheckSchema.safeParse({ uid, region: regionRaw });
    if (!regionParsed.success) {
      const latencyMs = Date.now() - started;
      await recordGatewayRequestAsync({
        keyId: auth.keyId,
        keyPrefix: auth.keyPrefix,
        ownerUserId: auth.ownerUserId,
        endpoint: '/api/v1/freefire/account',
        method: 'GET',
        status: 400,
        success: false,
        latencyMs,
        errorCode: 'REGION_UNSUPPORTED',
      });
      res.status(400).json({
        ok: false,
        errorCode: 'REGION_UNSUPPORTED',
        error: `Region "${regionRaw}" is not supported.`,
      });
      return;
    }

    const result = await unifiedFreeFireLookupService.lookupAccount(uid, regionParsed.data.region, {
      requestPath: '/api/v1/freefire/account',
    });
    const latencyMs = Date.now() - started;
    if (!result.ok) {
      await recordGatewayRequestAsync({
        keyId: auth.keyId,
        keyPrefix: auth.keyPrefix,
        ownerUserId: auth.ownerUserId,
        endpoint: '/api/v1/freefire/account',
        method: 'GET',
        status: result.status,
        success: false,
        latencyMs,
        errorCode: result.errorCode,
      });
      res.status(result.status).json({
        ok: false,
        errorCode: result.errorCode,
        error: sanitizeErrorMessageForClient(result.error, false),
        meta: { latencyMs, game: 'freefire' },
      });
      return;
    }

    await recordGatewayRequestAsync({
      keyId: auth.keyId,
      keyPrefix: auth.keyPrefix,
      ownerUserId: auth.ownerUserId,
      endpoint: '/api/v1/freefire/account',
      method: 'GET',
      status: 200,
      success: true,
      latencyMs,
    });
    res.json({
      ok: true,
      game: 'freefire',
      data: sanitizeProfileForClient(result.profile, false),
      meta: {
        latencyMs,
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.get('/api/v1/pubg/account', async (req, res) => {
    const started = Date.now();
    const auth = await authorizePublicGatewayRequest(req, res, 'pubg:read');
    if (!auth.ok) return;

    const uid = typeof req.query.uid === 'string' ? req.query.uid.trim() : '';
    const regionRaw =
      typeof req.query.region === 'string' && req.query.region.trim()
        ? req.query.region.trim().toUpperCase()
        : 'GLOBAL';
    if (!uid || uid.length < 2 || uid.length > 32) {
      const latencyMs = Date.now() - started;
      await recordGatewayRequestAsync({
        keyId: auth.keyId,
        keyPrefix: auth.keyPrefix,
        ownerUserId: auth.ownerUserId,
        endpoint: '/api/v1/pubg/account',
        method: 'GET',
        status: 400,
        success: false,
        latencyMs,
        errorCode: 'INVALID_UID',
      });
      res.status(400).json({
        ok: false,
        errorCode: 'INVALID_UID',
        error: 'Provide a valid PUBG player UID or ID.',
      });
      return;
    }

    const result = await lookupPubgAccount(uid, regionRaw as PubgRegionCode);
    const latencyMs = Date.now() - started;
    if (!result.ok) {
      await recordGatewayRequestAsync({
        keyId: auth.keyId,
        keyPrefix: auth.keyPrefix,
        ownerUserId: auth.ownerUserId,
        endpoint: '/api/v1/pubg/account',
        method: 'GET',
        status: result.status,
        success: false,
        latencyMs,
        errorCode: 'PROVIDER_UNAVAILABLE',
      });
      res.status(result.status).json({
        ok: false,
        errorCode: 'PROVIDER_UNAVAILABLE',
        error: sanitizeErrorMessageForClient(result.error, false),
        meta: { latencyMs, game: 'pubg' },
      });
      return;
    }

    await recordGatewayRequestAsync({
      keyId: auth.keyId,
      keyPrefix: auth.keyPrefix,
      ownerUserId: auth.ownerUserId,
      endpoint: '/api/v1/pubg/account',
      method: 'GET',
      status: 200,
      success: true,
      latencyMs,
    });
    res.json({
      ok: true,
      game: 'pubg',
      data: result.profile,
      meta: {
        latencyMs,
        timestamp: new Date().toISOString(),
      },
    });
  });

  // Developer API Lab Management (RBAC: developer_api_lab permission)
  app.get('/api/admin/gateway', requirePermission('developer_api_lab'), async (_req, res) => {
    try {
      res.json(await getGatewayAnalyticsAsync());
    } catch (err) {
      if (err instanceof GatewayPersistenceError) {
        res.status(err.status).json({ errorCode: err.code, error: err.message });
        return;
      }
      res.status(500).json({ error: 'Unable to load API gateway analytics.' });
    }
  });

  app.get('/api/admin/gateway/keys', requirePermission('developer_api_lab'), async (_req, res) => {
    try {
      res.json({ keys: await listGatewayKeysAsync() });
    } catch (err) {
      if (err instanceof GatewayPersistenceError) {
        res.status(err.status).json({ errorCode: err.code, error: err.message });
        return;
      }
      res.status(500).json({ error: 'Unable to load API keys.' });
    }
  });

  const CreateGatewayKeySchema = z.object({
    name: z.string().trim().min(1).max(80),
    description: z.string().trim().max(200).optional(),
    scopes: z.array(z.enum(['lookup', 'stats', 'like', 'banner', 'pubg', 'freefire:read', 'pubg:read', 'stats:read'])).min(1),
    rateLimit: z.number().int().min(0).max(100000).optional(),
    rateLimitPerMinute: z.number().int().min(0).max(100000).optional(),
    rateLimitWindow: z.enum(['minute', 'hour', 'day']).default('minute').optional(),
    expiresAt: z.string().trim().max(64).nullable().optional(),
  });

  app.post('/api/admin/gateway/keys', requirePermission('developer_api_lab'), async (req, res) => {
    const parsed = CreateGatewayKeySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json(formatKeyConfigZodError(parsed.error, 'Invalid API key configuration.'));
      return;
    }
    let created: Awaited<ReturnType<typeof createGatewayKeyAsync>>;
    try {
      const effectiveLimit = parsed.data.rateLimit !== undefined ? parsed.data.rateLimit : parsed.data.rateLimitPerMinute;
      created = await createGatewayKeyAsync({
        name: parsed.data.name,
        description: parsed.data.description,
        scopes: parsed.data.scopes as GatewayScope[],
        rateLimit: effectiveLimit,
        rateLimitPerMinute: effectiveLimit,
        rateLimitWindow: (parsed.data.rateLimitWindow || 'minute') as GatewayRateLimitWindow,
        expiresAt: parsed.data.expiresAt ?? null,
        createdBy: req.userRecord?.email ?? req.userRecord?.id ?? null,
      });
    } catch (err) {
      if (err instanceof GatewayPersistenceError) {
        res.status(err.status).json({ errorCode: err.code, error: err.message });
        return;
      }
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid API key configuration.',
      });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email || 'admin',
      actorRole: req.adminAccess?.adminRole || 'admin',
      action: 'gateway_key_created',
      targetType: 'api_gateway_key',
      targetId: created.key.id,
      details: {
        name: created.key.name,
        keyPrefix: created.key.keyPrefix,
        scopes: created.key.scopes,
        rateLimitPerMinute: created.key.rateLimitPerMinute,
        expiresAt: created.key.expiresAt,
      },
    }).catch(() => {});
    res.status(201).json({
      key: created.key,
      plaintextKey: created.plaintextKey,
      note: 'Store this key securely now — it will never be displayed again.',
    });
  });

  const UpdateGatewayKeySchema = z.object({
    name: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().max(200).optional(),
    enabled: z.boolean().optional(),
    scopes: z
      .array(z.enum(['lookup', 'stats', 'like', 'banner', 'pubg', 'freefire:read', 'pubg:read', 'stats:read']))
      .min(1)
      .optional(),
    rateLimit: z.number().int().min(0).max(100000).optional(),
    rateLimitPerMinute: z.number().int().min(0).max(100000).optional(),
    rateLimitWindow: z.enum(['minute', 'hour', 'day']).optional(),
    expiresAt: z.string().trim().max(64).nullable().optional(),
  });

  app.patch('/api/admin/gateway/keys/:id', requirePermission('developer_api_lab'), async (req, res) => {
    const parsed = UpdateGatewayKeySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json(formatKeyConfigZodError(parsed.error, 'Invalid update payload.'));
      return;
    }
    let updated: Awaited<ReturnType<typeof updateGatewayKeyAsync>>;
    try {
      const effectiveLimit =
        parsed.data.rateLimit !== undefined ? parsed.data.rateLimit : parsed.data.rateLimitPerMinute;
      updated = await updateGatewayKeyAsync(req.params.id, {
        ...parsed.data,
        rateLimit: effectiveLimit,
        rateLimitPerMinute: effectiveLimit,
        rateLimitWindow: parsed.data.rateLimitWindow as GatewayRateLimitWindow | undefined,
        scopes: parsed.data.scopes as GatewayScope[] | undefined,
      });
    } catch (err) {
      if (err instanceof GatewayPersistenceError) {
        res.status(err.status).json({ errorCode: err.code, error: err.message });
        return;
      }
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid update payload.',
      });
      return;
    }
    if (!updated) {
      res.status(404).json({ error: 'API key not found or already revoked.' });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email || 'admin',
      actorRole: req.adminAccess?.adminRole || 'admin',
      action: 'gateway_key_updated',
      targetType: 'api_gateway_key',
      targetId: updated.id,
      details: {
        name: updated.name,
        keyPrefix: updated.keyPrefix,
        enabled: updated.enabled,
        rateLimitPerMinute: updated.rateLimitPerMinute,
        expiresAt: updated.expiresAt,
      },
    }).catch(() => {});
    res.json({ key: updated, availableScopes: ALL_GATEWAY_SCOPES });
  });

  app.post('/api/admin/gateway/keys/:id/revoke', requirePermission('developer_api_lab'), async (req, res) => {
    let revoked: Awaited<ReturnType<typeof revokeGatewayKeyAsync>>;
    try {
      revoked = await revokeGatewayKeyAsync(req.params.id);
    } catch (err) {
      if (err instanceof GatewayPersistenceError) {
        res.status(err.status).json({ errorCode: err.code, error: err.message });
        return;
      }
      res.status(500).json({ error: 'Unable to revoke API key.' });
      return;
    }
    if (!revoked) {
      res.status(404).json({ error: 'API key not found.' });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email || 'admin',
      actorRole: req.adminAccess?.adminRole || 'admin',
      action: 'gateway_key_revoked',
      targetType: 'api_gateway_key',
      targetId: revoked.id,
      details: { name: revoked.name, keyPrefix: revoked.keyPrefix },
    }).catch(() => {});
    res.json({ key: revoked });
  });

  app.delete('/api/admin/gateway/keys/:id', requirePermission('developer_api_lab'), async (req, res) => {
    let target: Awaited<ReturnType<typeof listGatewayKeysAsync>>[number] | undefined;
    let removed = false;
    try {
      target = (await listGatewayKeysAsync()).find((k) => k.id === req.params.id);
      removed = await deleteGatewayKeyAsync(req.params.id);
    } catch (err) {
      if (err instanceof GatewayPersistenceError) {
        res.status(err.status).json({ errorCode: err.code, error: err.message });
        return;
      }
      res.status(500).json({ error: 'Unable to delete API key.' });
      return;
    }
    if (!removed) {
      res.status(404).json({ error: 'API key not found.' });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: req.userRecord?.email || 'admin',
      actorRole: req.adminAccess?.adminRole || 'admin',
      action: 'gateway_key_deleted',
      targetType: 'api_gateway_key',
      targetId: req.params.id,
      details: { name: target?.name || null, keyPrefix: target?.keyPrefix || null },
    }).catch(() => {});
    res.json({ ok: true });
  });

  const GatewayKeyTestSchema = z.object({
    apiKey: z.string().trim().min(4).max(200),
    endpoint: z.enum(['/api/v1/freefire/account', '/api/v1/pubg/account', '/api/v1/health']),
    uid: z.string().trim().max(32).optional(),
    region: z.string().trim().max(16).optional(),
  });

  app.post('/api/admin/gateway/test', requirePermission('developer_api_lab'), async (req, res) => {
    const parsed = GatewayKeyTestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid API test payload.' });
      return;
    }

    const { apiKey, endpoint, uid, region } = parsed.data;
    const params = new URLSearchParams();
    if (endpoint === '/api/v1/freefire/account') {
      if (uid) params.set('uid', uid);
      params.set('region', (region || 'AUTO').toUpperCase());
    } else if (endpoint === '/api/v1/pubg/account') {
      if (uid) params.set('uid', uid);
      params.set('region', (region || 'GLOBAL').toUpperCase());
    }
    const queryStr = params.toString();
    const targetPath = queryStr ? `${endpoint}?${queryStr}` : endpoint;
    const maskedPrefix = apiKey.slice(0, 14);
    const startedAt = Date.now();

    const executeLocalGatewayCall = async (): Promise<globalThis.Response> => {
      const localPort = req.socket?.localPort;
      if (localPort && localPort > 0 && !process.env.VERCEL) {
        try {
          return await fetch(`http://127.0.0.1:${localPort}${targetPath}`, {
            method: 'GET',
            headers: { 'X-API-Key': apiKey },
            signal: AbortSignal.timeout(15_000),
          });
        } catch {
          // Fall through to isolated loopback listener bound to this Express app
        }
      }
      const tempServer = http.createServer(app);
      await new Promise<void>((resolve, reject) => {
        tempServer.once('error', reject);
        tempServer.listen(0, '127.0.0.1', () => resolve());
      });
      try {
        const addr = tempServer.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        if (!port) throw new Error('Unable to bind loopback test port.');
        return await fetch(`http://127.0.0.1:${port}${targetPath}`, {
          method: 'GET',
          headers: { 'X-API-Key': apiKey },
          signal: AbortSignal.timeout(15_000),
        });
      } finally {
        await new Promise<void>((resolve) => tempServer.close(() => resolve()));
      }
    };

    try {
      const upstreamRes = await executeLocalGatewayCall();
      const latencyMs = Date.now() - startedAt;
      const rawText = await upstreamRes.text();
      let parsedBody: unknown = rawText;
      try {
        parsedBody = JSON.parse(rawText);
      } catch {
        // Keep raw text when response is not JSON
      }

      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: req.userRecord?.email || 'admin',
        actorRole: req.adminAccess?.adminRole || 'admin',
        action: 'gateway_key_tested',
        targetType: 'api_gateway_key',
        targetId: maskedPrefix,
        details: {
          keyPrefix: maskedPrefix,
          endpoint,
          status: upstreamRes.status,
          ok: upstreamRes.ok,
          latencyMs,
        },
      }).catch(() => {});

      res.json({
        ok: upstreamRes.ok,
        status: upstreamRes.status,
        statusText: upstreamRes.statusText,
        endpoint: targetPath,
        latencyMs,
        headers: {
          limit: upstreamRes.headers.get('x-ratelimit-limit'),
          remaining: upstreamRes.headers.get('x-ratelimit-remaining'),
          reset: upstreamRes.headers.get('x-ratelimit-reset'),
          retryAfter: upstreamRes.headers.get('retry-after'),
        },
        data: parsedBody,
        testedAt: new Date().toISOString(),
      });
    } catch (err) {
      const latencyMs = Date.now() - startedAt;
      res.status(502).json({
        ok: false,
        status: 502,
        statusText: 'Bad Gateway',
        endpoint: targetPath,
        latencyMs,
        headers: { limit: null, remaining: null, reset: null, retryAfter: null },
        data: {
          ok: false,
          errorCode: 'GATEWAY_TEST_FAILED',
          error: err instanceof Error ? err.message : 'Failed to execute gateway test request.',
        },
        testedAt: new Date().toISOString(),
      });
    }
  });

  // ==================================================
  // DEVELOPER PORTAL ACCESS GATE (Backend Enforced)
  // ==================================================
  const extractDeveloperGateToken = (req: Request): string | null => {
    const fromCookie = parseCookieHeader(req.headers.cookie, DEV_GATE_COOKIE);
    if (fromCookie) return fromCookie;
    const fromHeader = req.headers['x-developer-gate-token'];
    if (typeof fromHeader === 'string' && fromHeader.trim()) {
      return fromHeader.trim();
    }
    return null;
  };

  const requireDeveloperGate = (req: Request, res: Response, next: NextFunction): void => {
    void (async () => {
      await refreshDeveloperGateFromSupabase();
      const decision = getDeveloperGateAccessDecision();
      if (decision === 'open') {
        next();
        return;
      }
      if (decision === 'locked_closed') {
        res.setHeader('Cache-Control', 'no-store');
        res.status(403).json({
          ok: false,
          errorCode: 'DEV_GATE_DISABLED_LOCKED',
          gateRequired: true,
          lockedClosed: true,
          error: 'Developer Portal is locked closed while the access gate is disabled.',
        });
        return;
      }
      const token = extractDeveloperGateToken(req);
      if (!verifyDeveloperGateToken(token)) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(403).json({
          ok: false,
          errorCode: 'DEV_GATE_REQUIRED',
          gateRequired: true,
          error: 'Developer Portal access code authentication is required.',
        });
        return;
      }
      next();
    })().catch(next);
  };

  app.get('/api/developer/gate/status', async (req, res) => {
    await refreshDeveloperGateFromSupabase();
    const status = getDeveloperGatePublicStatus();
    const decision = getDeveloperGateAccessDecision();
    const token = extractDeveloperGateToken(req);
    const authenticated =
      decision === 'open' || (decision === 'gate_required' && verifyDeveloperGateToken(token));
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      ...status,
      authenticated,
    });
  });

  const DeveloperGateAuthSchema = z.object({
    code: z.string().trim().min(1).max(128),
  });

  app.post('/api/developer/gate/authenticate', developerGateAuthLimiter, optionalAuth, async (req, res) => {
    const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
    if (
      secFetchSite === 'cross-site' ||
      (req.headers.origin && !verifySameOriginForCookieMutation(req))
    ) {
      res.status(403).json({ ok: false, errorCode: 'CSRF_ORIGIN_DENIED', error: 'Invalid request origin.' });
      return;
    }
    const parsed = DeveloperGateAuthSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, errorCode: 'DEV_GATE_INVALID_CODE', error: 'Please enter a Developer Access Code.' });
      return;
    }
    await refreshDeveloperGateFromSupabase();
    const result = await verifyDeveloperGateCodeAttempt(parsed.data.code, {
      ip: getClientIp(req),
      userId: req.userRecord?.id ?? null,
      email: req.userRecord?.email ?? null,
    });
    if (!result.ok) {
      if (result.retryAfterSec) {
        res.setHeader('Retry-After', String(result.retryAfterSec));
      }
      res.status(result.status).json({
        ok: false,
        errorCode: result.errorCode,
        error: result.error,
        retryAfterSec: result.retryAfterSec,
        remainingAttempts: result.remainingAttempts,
      });
      return;
    }
    const ttlSeconds = result.ttlSeconds || 7200;
    const sessionVersion = result.sessionVersion || 1;
    const signedToken = signDeveloperGateToken(sessionVersion, ttlSeconds);
    setSessionCookie(req, res, DEV_GATE_COOKIE, signedToken, ttlSeconds);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      authenticated: true,
      expiresInSeconds: ttlSeconds,
      gateToken: signedToken,
    });
  });

  app.post('/api/developer/gate/logout', (req, res) => {
    const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
    if (
      secFetchSite === 'cross-site' ||
      (req.headers.origin && !verifySameOriginForCookieMutation(req))
    ) {
      res.status(403).json({ ok: false, errorCode: 'CSRF_ORIGIN_DENIED', error: 'Invalid request origin.' });
      return;
    }
    clearSessionCookie(req, res, DEV_GATE_COOKIE);
    res.json({ ok: true, authenticated: false });
  });

  // Super Admin ONLY: Developer Portal Security Management
  app.get('/api/admin/security/developer-portal', requireSuperAdmin, async (_req, res) => {
    await refreshDeveloperGateFromSupabase();
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, security: getDeveloperGateAdminOverview() });
  });

  app.get('/api/admin/security/developer-portal/code/reveal', requireSuperAdmin, async (req, res) => {
    await refreshDeveloperGateFromSupabase();
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    const result = revealDeveloperGateCode();
    const actor = req.userRecord?.email || req.userRecord?.id || 'super_admin';
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'developer_portal_code_revealed',
      targetType: 'developer_portal_security',
      targetId: 'global',
      details: {
        ok: result.ok,
        revealable: result.revealable,
        errorCode: result.errorCode ?? null,
      },
      ipAddress: getClientIp(req),
    }).catch(() => {});

    if (!result.ok) {
      const status =
        result.errorCode === 'NOT_CONFIGURED' || result.errorCode === 'CODE_REVOKED' ? 404 : 409;
      res.status(status).json({
        ok: false,
        revealable: false,
        errorCode: result.errorCode,
        error: result.error || 'Unable to reveal access code.',
      });
      return;
    }

    res.json({
      ok: true,
      accessCode: result.accessCode,
      revealable: true,
      codeSetAt: result.codeSetAt,
      codeUpdatedBy: result.codeUpdatedBy,
    });
  });

  const UpdateDevPortalSecuritySchema = z.object({
    enabled: z.boolean().optional(),
    disabledBehavior: z.enum(['locked', 'open']).optional(),
    usageMode: z.enum(['multi', 'single']).optional(),
    expiresAt: z.string().trim().max(64).nullable().optional(),
    maxAttempts: z.number().int().min(1).max(50).optional(),
    lockoutMinutes: z.number().int().min(1).max(180).optional(),
    sessionTtlMinutes: z.number().int().min(5).max(1440).optional(),
    apiAccessPolicy: z
      .object({
        mode: z.enum(['api_key_required', 'open']).optional(),
        globalIpRateLimitEnabled: z.boolean().optional(),
        globalIpRateLimitMax: z.number().int().min(5).max(10000).optional(),
        globalIpRateLimitWindowSec: z.number().int().min(10).max(3600).optional(),
      })
      .optional(),
  });

  app.patch('/api/admin/security/developer-portal', requireSuperAdmin, async (req, res) => {
    const parsed = UpdateDevPortalSecuritySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid developer portal security settings.' });
      return;
    }
    try {
      const actor = req.userRecord?.email || req.userRecord?.id || 'super_admin';
      const security = await updateDeveloperGateSettings(parsed.data, actor);
      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: actor,
        actorRole: 'super_admin',
        action: 'developer_portal_security_updated',
        targetType: 'developer_portal_security',
        targetId: 'global',
        details: {
          enabled: security.enabled,
          disabledBehavior: security.disabledBehavior,
          usageMode: security.usageMode,
          expiresAt: security.expiresAt,
          maxAttempts: security.maxAttempts,
          lockoutMinutes: security.lockoutMinutes,
          sessionTtlMinutes: security.sessionTtlMinutes,
          apiAccessPolicy: security.apiAccessPolicy,
        },
        ipAddress: getClientIp(req),
      }).catch(() => {});
      res.json({ ok: true, security });
    } catch (err) {
      if (err instanceof DeveloperGatePersistenceError) {
        res.status(err.status).json({ errorCode: err.code, error: err.message });
        return;
      }
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update settings.' });
    }
  });

  const DevPortalCodeOptsSchema = z.object({
    usageMode: z.enum(['multi', 'single']).optional(),
    expiresAt: z.string().trim().max(64).nullable().optional(),
  });

  app.post('/api/admin/security/developer-portal/code/generate', requireSuperAdmin, async (req, res) => {
    const parsed = DevPortalCodeOptsSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid access code options.' });
      return;
    }
    try {
      const actor = req.userRecord?.email || req.userRecord?.id || 'super_admin';
      const generated = await generateNewDeveloperGateCode(parsed.data, actor);
      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: actor,
        actorRole: 'super_admin',
        action: 'developer_portal_code_generated',
        targetType: 'developer_portal_security',
        targetId: 'global',
        details: {
          usageMode: generated.overview.usageMode,
          expiresAt: generated.overview.expiresAt,
          sessionVersion: generated.overview.sessionVersion,
        },
        ipAddress: getClientIp(req),
      }).catch(() => {});
      res.setHeader('Cache-Control', 'no-store');
      res.status(201).json({
        ok: true,
        accessCode: generated.accessCode,
        security: generated.overview,
        note: 'Displayed once only. All previous developer portal sessions have been revoked.',
      });
    } catch (err) {
      if (err instanceof DeveloperGatePersistenceError) {
        res.status(err.status).json({ errorCode: err.code, error: err.message });
        return;
      }
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to generate access code.' });
    }
  });

  const SetCustomDevPortalCodeSchema = z.object({
    code: z.string().trim().min(6).max(128),
    usageMode: z.enum(['multi', 'single']).optional(),
    expiresAt: z.string().trim().max(64).nullable().optional(),
  });

  app.post('/api/admin/security/developer-portal/code/set', requireSuperAdmin, async (req, res) => {
    const parsed = SetCustomDevPortalCodeSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Access code must be between 6 and 128 characters.' });
      return;
    }
    try {
      const actor = req.userRecord?.email || req.userRecord?.id || 'super_admin';
      const security = await setCustomDeveloperGateCode(
        parsed.data.code,
        { usageMode: parsed.data.usageMode, expiresAt: parsed.data.expiresAt },
        actor
      );
      await recordAuditLog({
        actorUserId: req.userRecord?.id ?? null,
        actorEmail: actor,
        actorRole: 'super_admin',
        action: 'developer_portal_code_changed',
        targetType: 'developer_portal_security',
        targetId: 'global',
        details: {
          usageMode: security.usageMode,
          expiresAt: security.expiresAt,
          sessionVersion: security.sessionVersion,
        },
        ipAddress: getClientIp(req),
      }).catch(() => {});
      res.setHeader('Cache-Control', 'no-store');
      res.json({ ok: true, security });
    } catch (err) {
      if (err instanceof DeveloperGatePersistenceError) {
        res.status(err.status).json({ errorCode: err.code, error: err.message });
        return;
      }
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to update access code.' });
    }
  });

  app.post('/api/admin/security/developer-portal/code/revoke', requireSuperAdmin, async (req, res) => {
    const actor = req.userRecord?.email || req.userRecord?.id || 'super_admin';
    let security: Awaited<ReturnType<typeof revokeDeveloperGateCode>>;
    try {
      security = await revokeDeveloperGateCode(actor);
    } catch (err) {
      if (err instanceof DeveloperGatePersistenceError) {
        res.status(err.status).json({ errorCode: err.code, error: err.message });
        return;
      }
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to revoke access code.' });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'developer_portal_code_revoked',
      targetType: 'developer_portal_security',
      targetId: 'global',
      details: { sessionVersion: security.sessionVersion },
      ipAddress: getClientIp(req),
    }).catch(() => {});
    res.json({ ok: true, security });
  });

  app.post('/api/admin/security/developer-portal/sessions/revoke', requireSuperAdmin, async (req, res) => {
    const actor = req.userRecord?.email || req.userRecord?.id || 'super_admin';
    let security: Awaited<ReturnType<typeof revokeAllDeveloperGateSessions>>;
    try {
      security = await revokeAllDeveloperGateSessions(actor);
    } catch (err) {
      if (err instanceof DeveloperGatePersistenceError) {
        res.status(err.status).json({ errorCode: err.code, error: err.message });
        return;
      }
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to revoke developer portal sessions.' });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord?.id ?? null,
      actorEmail: actor,
      actorRole: 'super_admin',
      action: 'developer_portal_sessions_revoked',
      targetType: 'developer_portal_security',
      targetId: 'global',
      details: { sessionVersion: security.sessionVersion },
      ipAddress: getClientIp(req),
    }).catch(() => {});
    res.json({ ok: true, security });
  });

  const DeveloperPlaygroundTestSchema = z.object({
    apiKey: z.string().trim().max(200).optional(),
    authMethod: z.enum(['x-api-key', 'bearer']).optional(),
    endpoint: z.enum(['/api/v1/freefire/account', '/api/v1/pubg/account', '/api/v1/health']),
    uid: z.string().trim().max(32).optional(),
    region: z.string().trim().max(16).optional(),
    queryParams: z.record(z.string(), z.string().max(100)).optional(),
  });

  // Live API Tester (Gate-protected — forwards caller's X-API-Key or Bearer token to /api/v1/*)
  app.post('/api/developer/test', requireDeveloperGate, developerPortalLimiter, async (req, res) => {
    const parsed = DeveloperPlaygroundTestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid API test payload.' });
      return;
    }
    const { endpoint, uid, region, queryParams } = parsed.data;
    const authMethod = parsed.data.authMethod || 'x-api-key';
    const apiKey = (parsed.data.apiKey || '').trim();
    const policy = getPublicApiAccessPolicy();
    if (!apiKey && policy.mode !== 'open') {
      res.status(400).json({
        ok: false,
        errorCode: 'MISSING_API_KEY',
        error: 'Provide an API key to test this endpoint.',
      });
      return;
    }

    const params = new URLSearchParams();
    if (endpoint === '/api/v1/freefire/account') {
      if (uid) params.set('uid', uid);
      params.set('region', (region || 'AUTO').toUpperCase());
    } else if (endpoint === '/api/v1/pubg/account') {
      if (uid) params.set('uid', uid);
      params.set('region', (region || 'GLOBAL').toUpperCase());
    }
    if (queryParams && typeof queryParams === 'object') {
      const reserved = new Set(['api_key', 'apikey', 'key', 'token', 'access_token']);
      let added = 0;
      for (const [k, v] of Object.entries(queryParams)) {
        if (added >= 8) break;
        const cleanKey = k.trim();
        if (!/^[a-zA-Z0-9_-]{1,32}$/.test(cleanKey)) continue;
        if (reserved.has(cleanKey.toLowerCase())) continue;
        if (!params.has(cleanKey) && v.trim()) {
          params.set(cleanKey, v.trim());
          added += 1;
        }
      }
    }
    const queryStr = params.toString();
    const targetPath = queryStr ? `${endpoint}?${queryStr}` : endpoint;
    const startedAt = Date.now();
    const forwardHeaders: Record<string, string> = {};
    if (apiKey) {
      if (authMethod === 'bearer') {
        forwardHeaders.Authorization = `Bearer ${apiKey}`;
      } else {
        forwardHeaders['X-API-Key'] = apiKey;
      }
    }

    const executeLocalGatewayCall = async (): Promise<globalThis.Response> => {
      const localPort = req.socket?.localPort;
      if (localPort && localPort > 0 && !process.env.VERCEL) {
        try {
          return await fetch(`http://127.0.0.1:${localPort}${targetPath}`, {
            method: 'GET',
            headers: forwardHeaders,
            signal: AbortSignal.timeout(15_000),
          });
        } catch {
          // Fall through to isolated loopback listener bound to this Express app
        }
      }
      const tempServer = http.createServer(app);
      await new Promise<void>((resolve, reject) => {
        tempServer.once('error', reject);
        tempServer.listen(0, '127.0.0.1', () => resolve());
      });
      try {
        const addr = tempServer.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        if (!port) throw new Error('Unable to bind loopback test port.');
        return await fetch(`http://127.0.0.1:${port}${targetPath}`, {
          method: 'GET',
          headers: forwardHeaders,
          signal: AbortSignal.timeout(15_000),
        });
      } finally {
        await new Promise<void>((resolve) => tempServer.close(() => resolve()));
      }
    };

    try {
      const upstreamRes = await executeLocalGatewayCall();
      const latencyMs = Date.now() - startedAt;
      const rawText = await upstreamRes.text();
      let parsedBody: unknown = rawText;
      try {
        parsedBody = JSON.parse(rawText);
      } catch {
        // Keep raw text when response is not JSON
      }
      res.json({
        ok: upstreamRes.ok,
        status: upstreamRes.status,
        statusText: upstreamRes.statusText,
        endpoint: targetPath,
        authMethod,
        latencyMs,
        headers: {
          limit: upstreamRes.headers.get('x-ratelimit-limit'),
          remaining: upstreamRes.headers.get('x-ratelimit-remaining'),
          reset: upstreamRes.headers.get('x-ratelimit-reset'),
          retryAfter: upstreamRes.headers.get('retry-after'),
        },
        data: parsedBody,
        testedAt: new Date().toISOString(),
      });
    } catch (err) {
      const latencyMs = Date.now() - startedAt;
      res.status(502).json({
        ok: false,
        status: 502,
        statusText: 'Bad Gateway',
        endpoint: targetPath,
        authMethod,
        latencyMs,
        headers: { limit: null, remaining: null, reset: null, retryAfter: null },
        data: {
          ok: false,
          errorCode: 'GATEWAY_TEST_FAILED',
          error: err instanceof Error ? err.message : 'Failed to execute gateway test request.',
        },
        testedAt: new Date().toISOString(),
      });
    }
  });

  // Gate-Protected Developer Portal Documentation (no keys or private logs returned)
  app.get('/api/developer/docs', requireDeveloperGate, async (_req, res) => {
    const pubgConfigured = await isPubgApiConfiguredAsync();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      documentation: getGatewayDocumentation(),
      baseUrl: PRODUCTION_API_BASE_URL,
      storage: getGatewayStorageInfo(),
      apiAccessMode: getPublicApiAccessPolicy().mode,
      serviceHealth: {
        freefire: 'operational',
        pubg: pubgConfigured ? 'operational' : 'provider_unavailable',
        pubgNote: pubgConfigured
          ? undefined
          : 'PUBG Mobile lookup requires an active provider configured in the admin panel.',
      },
      limits: {
        maxKeysPerUser: USER_MAX_GATEWAY_KEYS,
        maxRateLimitPerMinute: USER_MAX_RATE_LIMIT_PER_MIN,
        allowedScopes: ALL_GATEWAY_SCOPES,
      },
    });
  });

  app.get('/api/developer/openapi.json', requireDeveloperGate, async (_req, res) => {
    const pubgConfigured = await isPubgApiConfiguredAsync();
    res.setHeader('Cache-Control', 'no-store');
    res.json(getGatewayOpenApiSpec(PRODUCTION_API_BASE_URL, { pubgAvailable: pubgConfigured }));
  });

  app.get('/api/developer/postman.json', requireDeveloperGate, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getGatewayPostmanCollection(PRODUCTION_API_BASE_URL));
  });

  app.get('/api/developer/status', requireDeveloperGate, developerPortalLimiter, async (_req, res) => {
    const started = Date.now();
    const pubgConfigured = await isPubgApiConfiguredAsync();
    const storage = getGatewayStorageInfo();
    const policy = getPublicApiAccessPolicy();
    const latencyMs = Date.now() - started;
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      baseUrl: PRODUCTION_API_BASE_URL,
      checkedAt: new Date().toISOString(),
      latencyMs,
      apiAccessPolicy: policy,
      storage,
      services: {
        apiGateway: { status: 'operational', note: 'REST JSON gateway active' },
        freefireApi: { status: 'operational', note: 'GET /api/v1/freefire/account' },
        pubgApi: {
          status: pubgConfigured ? 'operational' : 'provider_unavailable',
          note: pubgConfigured
            ? 'GET /api/v1/pubg/account'
            : 'No active PUBG Mobile provider configured (returns HTTP 503 PROVIDER_UNAVAILABLE).',
        },
        authentication: {
          status: 'operational',
          note:
            policy.mode === 'open'
              ? 'Open access enabled by Super Admin (keys still verified if provided)'
              : 'API key required via X-API-Key or Authorization: Bearer',
        },
        rateLimiting: {
          status: policy.globalIpRateLimitEnabled ? 'operational' : 'degraded',
          note: policy.globalIpRateLimitEnabled
            ? `Per-key limit + Global IP limit (${policy.globalIpRateLimitMax}/${policy.globalIpRateLimitWindowSec}s)`
            : 'Per-key rate limit active (global IP limit disabled)',
        },
        database: {
          status: storage.persistent ? 'operational' : 'degraded',
          note: `Backend mode: ${storage.mode}`,
        },
      },
    });
  });

  // Authenticated User Developer Portal (Gate + Strict ownerUserId isolation — IDOR safe)
  app.get('/api/developer/overview', requireDeveloperGate, requireAuth, developerPortalLimiter, async (req, res) => {
    if (!req.userRecord?.id) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const [portal, pubgConfigured] = await Promise.all([
      getDeveloperPortalDataAsync(req.userRecord.id),
      isPubgApiConfiguredAsync(),
    ]);
    res.json({
      ...portal,
      serviceHealth: {
        freefire: 'operational',
        pubg: pubgConfigured ? 'operational' : 'provider_unavailable',
        pubgNote: pubgConfigured
          ? undefined
          : 'PUBG Mobile lookup requires an active provider configured in the admin panel.',
      },
    });
  });

  const CreateDeveloperKeySchema = z.object({
    name: z.string().trim().min(1, 'اسم التطبيق / المفتاح مطلوب').max(80),
    description: z.string().trim().max(200).optional(),
    scopes: z.array(z.enum(['lookup', 'stats', 'like', 'banner', 'pubg', 'freefire:read', 'pubg:read', 'stats:read'])).min(1, 'حدد صلاحية واحدة على الأقل'),
    rateLimit: z.number().int().min(0).max(100000).optional(),
    rateLimitPerMinute: z.number().int().min(0).max(100000).optional(),
    rateLimitWindow: z.enum(['minute', 'hour', 'day']).default('minute').optional(),
    expiresAt: z.string().trim().max(64).nullable().optional(),
  });

  app.post('/api/developer/keys', requireDeveloperGate, requireAuth, developerPortalLimiter, async (req, res) => {
    if (!req.userRecord?.id) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const parsed = CreateDeveloperKeySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json(formatKeyConfigZodError(parsed.error, 'Invalid API key configuration.'));
      return;
    }
    const effectiveLimit =
      parsed.data.rateLimit !== undefined ? parsed.data.rateLimit : parsed.data.rateLimitPerMinute;
    let created: Awaited<ReturnType<typeof createUserGatewayKeyAsync>>;
    try {
      created = await createUserGatewayKeyAsync(req.userRecord.id, {
        name: parsed.data.name,
        description: parsed.data.description,
        scopes: parsed.data.scopes as GatewayScope[],
        rateLimit: effectiveLimit,
        rateLimitPerMinute: effectiveLimit,
        rateLimitWindow: (parsed.data.rateLimitWindow || 'minute') as GatewayRateLimitWindow,
        expiresAt: parsed.data.expiresAt ?? null,
        createdBy: req.userRecord.email || req.userRecord.id,
      });
    } catch (err) {
      if (err instanceof GatewayPersistenceError) {
        res.status(err.status).json({ errorCode: err.code, error: err.message });
        return;
      }
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to create API key.',
      });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord.id,
      actorEmail: req.userRecord.email || 'user',
      actorRole: req.userRecord.role || 'user',
      action: 'developer_key_created',
      targetType: 'api_gateway_key',
      targetId: created.key.id,
      details: {
        name: created.key.name,
        keyPrefix: created.key.keyPrefix,
        scopes: created.key.scopes,
        rateLimit: created.key.rateLimit,
        rateLimitWindow: created.key.rateLimitWindow,
        rateLimitPerMinute: created.key.rateLimitPerMinute,
        expiresAt: created.key.expiresAt,
      },
    }).catch(() => {});
    res.status(201).json({
      key: created.key,
      plaintextKey: created.plaintextKey,
      note: 'Store this key securely now — it will never be displayed again.',
    });
  });

  const UpdateDeveloperKeySchema = z.object({
    name: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().max(200).optional(),
    enabled: z.boolean().optional(),
    scopes: z.array(z.enum(['lookup', 'stats', 'like', 'banner', 'pubg', 'freefire:read', 'pubg:read', 'stats:read'])).min(1).optional(),
    rateLimit: z.number().int().min(0).max(100000).optional(),
    rateLimitPerMinute: z.number().int().min(0).max(100000).optional(),
    rateLimitWindow: z.enum(['minute', 'hour', 'day']).optional(),
    expiresAt: z.string().trim().max(64).nullable().optional(),
  });

  app.patch('/api/developer/keys/:id', requireDeveloperGate, requireAuth, developerPortalLimiter, async (req, res) => {
    if (!req.userRecord?.id) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const parsed = UpdateDeveloperKeySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json(formatKeyConfigZodError(parsed.error, 'Invalid API key update payload.'));
      return;
    }
    let updated: Awaited<ReturnType<typeof updateUserGatewayKeyAsync>>;
    try {
      const effectiveLimit =
        parsed.data.rateLimit !== undefined ? parsed.data.rateLimit : parsed.data.rateLimitPerMinute;
      updated = await updateUserGatewayKeyAsync(req.params.id, req.userRecord.id, {
        ...parsed.data,
        rateLimit: effectiveLimit,
        rateLimitPerMinute: effectiveLimit,
        rateLimitWindow: parsed.data.rateLimitWindow as GatewayRateLimitWindow | undefined,
        scopes: parsed.data.scopes as GatewayScope[] | undefined,
      });
    } catch (err) {
      if (err instanceof GatewayPersistenceError) {
        res.status(err.status).json({ errorCode: err.code, error: err.message });
        return;
      }
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid update payload.',
      });
      return;
    }
    if (!updated) {
      res.status(404).json({ error: 'API key not found.' });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord.id,
      actorEmail: req.userRecord.email || 'user',
      actorRole: req.userRecord.role || 'user',
      action: 'developer_key_updated',
      targetType: 'api_gateway_key',
      targetId: updated.id,
      details: {
        name: updated.name,
        keyPrefix: updated.keyPrefix,
        enabled: updated.enabled,
        rateLimitPerMinute: updated.rateLimitPerMinute,
        expiresAt: updated.expiresAt,
      },
    }).catch(() => {});
    res.json({ key: updated });
  });

  app.post('/api/developer/keys/:id/revoke', requireDeveloperGate, requireAuth, developerPortalLimiter, async (req, res) => {
    if (!req.userRecord?.id) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    let revoked: Awaited<ReturnType<typeof revokeUserGatewayKeyAsync>>;
    try {
      revoked = await revokeUserGatewayKeyAsync(req.params.id, req.userRecord.id);
    } catch (err) {
      if (err instanceof GatewayPersistenceError) {
        res.status(err.status).json({ errorCode: err.code, error: err.message });
        return;
      }
      res.status(500).json({ error: 'Unable to revoke API key.' });
      return;
    }
    if (!revoked) {
      res.status(404).json({ error: 'API key not found.' });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord.id,
      actorEmail: req.userRecord.email || 'user',
      actorRole: req.userRecord.role || 'user',
      action: 'developer_key_revoked',
      targetType: 'api_gateway_key',
      targetId: revoked.id,
      details: { name: revoked.name, keyPrefix: revoked.keyPrefix },
    }).catch(() => {});
    res.json({ key: revoked });
  });

  const RegenerateDeveloperKeySchema = z.object({
    expiresAt: z.string().trim().max(64).nullable().optional(),
  });

  app.post('/api/developer/keys/:id/regenerate', requireDeveloperGate, requireAuth, developerPortalLimiter, async (req, res) => {
    if (!req.userRecord?.id) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const parsed = RegenerateDeveloperKeySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json(formatKeyConfigZodError(parsed.error, 'Invalid regeneration options.'));
      return;
    }
    let regenerated: Awaited<ReturnType<typeof regenerateUserGatewayKeyAsync>>;
    try {
      regenerated = await regenerateUserGatewayKeyAsync(req.params.id, req.userRecord.id, {
        expiresAt: parsed.data.expiresAt,
      });
    } catch (err) {
      if (err instanceof GatewayPersistenceError) {
        res.status(err.status).json({ errorCode: err.code, error: err.message });
        return;
      }
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to regenerate API key.',
      });
      return;
    }
    if (!regenerated) {
      res.status(404).json({ error: 'API key not found.' });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord.id,
      actorEmail: req.userRecord.email || 'user',
      actorRole: req.userRecord.role || 'user',
      action: 'developer_key_regenerated',
      targetType: 'api_gateway_key',
      targetId: regenerated.key.id,
      details: {
        previousKeyId: regenerated.previousKey.id,
        previousKeyPrefix: regenerated.previousKey.keyPrefix,
        newKeyPrefix: regenerated.key.keyPrefix,
      },
    }).catch(() => {});
    res.json({
      previousKey: regenerated.previousKey,
      key: regenerated.key,
      plaintextKey: regenerated.plaintextKey,
      note: 'Previous key has been revoked immediately. Store your new key securely.',
    });
  });

  app.delete('/api/developer/keys/:id', requireDeveloperGate, requireAuth, developerPortalLimiter, async (req, res) => {
    if (!req.userRecord?.id) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    let ownedTarget: Awaited<ReturnType<typeof listGatewayKeysByOwnerAsync>>[number] | undefined;
    let removed = false;
    try {
      ownedTarget = (await listGatewayKeysByOwnerAsync(req.userRecord.id)).find((k) => k.id === req.params.id);
      if (!ownedTarget) {
        res.status(404).json({ error: 'API key not found.' });
        return;
      }
      removed = await deleteUserGatewayKeyAsync(req.params.id, req.userRecord.id);
    } catch (err) {
      if (err instanceof GatewayPersistenceError) {
        res.status(err.status).json({ errorCode: err.code, error: err.message });
        return;
      }
      res.status(500).json({ error: 'Unable to delete API key.' });
      return;
    }
    if (!removed) {
      res.status(404).json({ error: 'API key not found.' });
      return;
    }
    await recordAuditLog({
      actorUserId: req.userRecord.id,
      actorEmail: req.userRecord.email || 'user',
      actorRole: req.userRecord.role || 'user',
      action: 'developer_key_deleted',
      targetType: 'api_gateway_key',
      targetId: req.params.id,
      details: { name: ownedTarget.name, keyPrefix: ownedTarget.keyPrefix },
    }).catch(() => {});
    res.json({ ok: true });
  });

  // Admin: Exports
  app.get('/api/admin/export/users', requirePermission('users'), async (req, res) => {
    const format = String(req.query.format || 'json').toLowerCase();
    const db = getDb();
    const [users, complaints, allowlist, dnaCards] = await Promise.all([
      isSupabaseConfigured() ? listAllUsersFromSupabase(500) : Promise.resolve(db.users),
      isSupabaseConfigured() ? listAllComplaintsInSupabase() : Promise.resolve(db.complaints),
      isSupabaseConfigured()
        ? listAdminAllowlistFromSupabase()
        : Promise.resolve(db.adminAllowlist),
      isSupabaseConfigured()
        ? listDnaCardsInSupabase({ limit: 500 })
        : Promise.resolve(db.dnaCards),
    ]);
    const summaries = buildAdminUserSummaries({
      users,
      complaints,
      allowlist,
      dnaCards,
      profilesMeta: await getAllUserProfilesMeta({ bypassCache: true }),
    });

    if (format === 'csv') {
      const headers = [
        'id',
        'username',
        'email',
        'phone',
        'favoriteUid',
        'status',
        'emailVerified',
        'dnaCardsCount',
        'createdAt',
      ];
      const rows = summaries.map((u) =>
        [
          u.id,
          u.username,
          u.email,
          u.phone,
          u.favoriteUid || '',
          u.status,
          u.emailVerified,
          u.dnaCardsCount,
          u.createdAt,
        ]
          .map(csvEscape)
          .join(',')
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="krypton-users.csv"');
      res.send([headers.join(','), ...rows].join('\n'));
      return;
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="krypton-users.json"');
    res.json(summaries);
  });

  // API 404 & Error Handlers
  // FIX: '/api/*' breaks on Express 5 (path-to-regexp v8); a plain '/api' prefix works on 4 and 5
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  app.use('/api', (err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const statusCandidate =
      typeof (err as { status?: unknown })?.status === 'number'
        ? (err as { status: number }).status
        : typeof (err as { statusCode?: unknown })?.statusCode === 'number'
        ? (err as { statusCode: number }).statusCode
        : 500;
    const isJsonSyntaxError =
      err instanceof SyntaxError &&
      ((err as { type?: string }).type === 'entity.parse.failed' ||
        statusCandidate === 400);
    const status = isJsonSyntaxError
      ? 400
      : statusCandidate >= 400 && statusCandidate < 600
      ? statusCandidate
      : 500;

    console.error(`[API Error] ${req.method} ${req.originalUrl} -> ${status}:`, {
      name: err instanceof Error ? err.name : typeof err,
      message: err instanceof Error ? err.message : String(err),
    });

    if (res.headersSent) return;
    res.status(status).json({
      error: isJsonSyntaxError
        ? 'تنسيق بيانات الطلب (JSON) غير صالح.'
        : status >= 500
        ? 'حدث خطأ داخلي في الخادم. يرجى المحاولة مرة أخرى.'
        : status === 413
        ? 'حجم البيانات المرسلة يتجاوز الحد المسموح به.'
        : err instanceof Error && err.message && !isProductionRuntime()
        ? err.message
        : 'تعذّر تنفيذ الطلب.',
    });
  });

  // Server-side guard for direct /admin route navigation
  app.use('/admin', optionalAuth, (req, res, next) => {
    if (!req.userRecord || !req.userRecord.emailVerified || !req.adminAccess) {
      void recordSecurityEvent({
        category: 'unauthorized_admin',
        severity: 'high',
        message: `Blocked direct /admin route navigation without verified admin access`,
        ip: getClientIp(req),
        method: req.method,
        path: req.originalUrl,
        actorEmail: req.userRecord?.email ?? null,
        userId: req.userRecord?.id ?? null,
      });
      res.status(403).json({
        error: 'غير مصرح لك بالوصول إلى لوحة تحكم الإدارة.',
      });
      return;
    }
    next();
  });

  // Frontend Vite Dev Middleware or Static Dist
  const enableFrontend = options.enableFrontend ?? (!process.env.VERCEL && !process.env.NETLIFY);
  if (enableFrontend) {
    const publicDir = path.resolve(process.cwd(), 'public');
    const distDir = path.resolve(process.cwd(), 'dist');
    const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

    const resolveStaticAsset = (fileName: string) => {
      const distCandidate = path.join(distDir, fileName);
      if (isProd && fs.existsSync(distCandidate)) return distCandidate;
      const pubCandidate = path.join(publicDir, fileName);
      return fs.existsSync(pubCandidate) ? pubCandidate : null;
    };

    app.get('/robots.txt', (_req, res, next) => {
      const file = resolveStaticAsset('robots.txt');
      if (!file) {
        next();
        return;
      }
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.sendFile(file);
    });

    app.get('/sitemap.xml', (_req, res, next) => {
      const file = resolveStaticAsset('sitemap.xml');
      if (!file) {
        next();
        return;
      }
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.sendFile(file);
    });

    app.get('/llms.txt', (_req, res, next) => {
      const file = resolveStaticAsset('llms.txt');
      if (!file) {
        next();
        return;
      }
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.sendFile(file);
    });

    app.get('/.well-known/ard.json', (_req, res, next) => {
      const file = resolveStaticAsset('.well-known/ard.json');
      if (!file) {
        next();
        return;
      }
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.sendFile(file);
    });

    app.get(/^\/(?:pwa-.*\.png|apple-touch-icon\.png|favicon\.(?:ico|svg))$/, (req, res, next) => {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      next();
    });

    app.get('/manifest.webmanifest', (_req, res, next) => {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      next();
    });

    app.use('/assets', (req, res, next) => {
      if (/\.(?:mp4|webm|webp|avif|png|jpe?g|svg|woff2?)$/i.test(req.path)) {
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
      next();
    });

    if (!isProd) {
      if (process.env.ENABLE_HMR !== 'true') {
        app.get('/@vite/client', (_req, res) => {
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          res.send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if (typeof document !== 'undefined') {
  document.querySelectorAll('style[data-vite-dev-id]').forEach((el) => {
    sheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute('data-vite-dev-id'), el);
  });
}
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id) || typeof document === 'undefined') return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (typeof document === 'undefined') return;
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll(\`link[rel="stylesheet"][data-vite-dev-id="\${CSS.escape(id)}"]\`).forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const parsed = new URL(url, 'http://vite.dev');
  return \`\${pathname}?\${queryToInject}\${parsed.search ? '&' + parsed.search.slice(1) : ''}\${parsed.hash || ''}\`;
}
export class ErrorOverlay extends HTMLElement {}
`);
        });
      }
      const vitePkg = 'vite';
      const { createServer: createViteServer } = await import(vitePkg);
      const vite = await createViteServer({
        server: { middlewareMode: true, hmr: false, allowedHosts: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      app.use(
        express.static(distDir, {
          etag: true,
          setHeaders(res, filePath) {
            const normalized = filePath.replace(/\\/g, '/');
            if (normalized.endsWith('/index.html') || normalized.endsWith('/sw.js') || normalized.endsWith('/registerSW.js')) {
              res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            } else if (normalized.endsWith('/manifest.webmanifest')) {
              res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
              res.setHeader('Cache-Control', 'public, max-age=86400');
            } else if (
              normalized.includes('/assets/') ||
              /\/(?:pwa-.*\.png|apple-touch-icon\.png|favicon\.(?:ico|svg))$/.test(normalized)
            ) {
              res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            } else {
              res.setHeader('Cache-Control', 'public, max-age=3600');
            }
          },
        })
      );
      // FIX: app.get('*') breaks on Express 5; a pathless middleware works on both versions
      app.use((req, res, next) => {
        if (req.method !== 'GET' || req.path.startsWith('/api')) {
          next();
          return;
        }
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  return app;
}

// Start standalone HTTP server when executed directly (dev / node server.ts)
const isDirectExecution = (() => {
  if (process.env.VERCEL || process.env.NETLIFY) return false;
  if (!process.argv[1]) return false;
  try {
    if (typeof import.meta !== 'undefined' && typeof import.meta.url === 'string') {
      return path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
    }
  } catch {
    return false;
  }
  return false;
})();

if (isDirectExecution) {
  process.on('unhandledRejection', (reason) => {
    console.error('UNHANDLED REJECTION:', reason);
  });
  process.on('uncaughtException', (err) => {
    console.error('UNCAUGHT EXCEPTION:', err);
  });

  createApp({ enableFrontend: true })
    .then((app) => {
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`KRYPTON FF server listening on http://0.0.0.0:${PORT}`);
        startProviderMonitoringScheduler();
        void hydrateGatewayStoreFromSupabase().catch(() => {});
        void hydrateDeveloperGateFromSupabase().catch(() => {});
      });
    })
    .catch((err) => {
      console.error('Failed to start KRYPTON FF server:', err);
      process.exit(1);
    });
}