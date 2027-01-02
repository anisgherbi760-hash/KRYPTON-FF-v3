export type GameType = 'freefire' | 'pubg';

export type ServerRegion = 'ME' | 'EU' | 'BR' | 'IND' | 'SG' | 'ID' | 'TH';

export type CheckerRegion = 'AUTO' | 'IND' | 'BD';

export const FREEFIRE_SUPPORTED_REGIONS: { code: CheckerRegion; label: string }[] = [
  { code: 'AUTO', label: 'AUTO — Auto-Detect Region' },
  { code: 'IND', label: 'IND — India' },
  { code: 'BD', label: 'BD — Bangladesh' },
];

export const NFTOKEN_SUPPORTED_REGIONS = FREEFIRE_SUPPORTED_REGIONS;

export type ComplaintCategory =
  | 'account_checker'
  | 'pubg_checker'
  | 'dna_card'
  | 'account_access'
  | 'other';

export type ComplaintStatus = 'new' | 'in_progress' | 'replied' | 'closed';

export type BanCheckStatus = 'Banned' | 'Clean' | 'Unknown';

export interface DnaCardRecord {
  id: string;
  certificateCode: string;
  userId: string;
  userEmail?: string | null;
  game: GameType;
  uid: string;
  nickname: string;
  region: string;
  level?: number | null;
  rank?: string | null;
  guildOrClan?: string | null;
  idempotencyKey: string;
  profileSnapshot?: Record<string, unknown>;
  createdAt: string;
}

export type MusicTrackId = 'cyber_pulse' | 'tactical_night' | 'obsidian_chill';

export interface MusicSettings {
  enabled: boolean;
  trackId: MusicTrackId;
  volume: number;
}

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

export type FreeFireDataSourceTag =
  | 'primary'
  | 'auraffx'
  | 'mobileverso'
  | 'nexff'
  | 'fallback';

export interface FreeFireBrModeStats {
  mode: 'solo' | 'duo' | 'squad';
  matches?: number;
  wins?: number;
  kills?: number;
  deaths?: number;
  headshots?: number;
  headshotKills?: number;
  damage?: number;
  mvps?: number;
  assists?: number;
  top10?: number;
  rank?: string;
  season?: string | number;
  marks?: number;
  survivalTime?: string | number;
  distanceTravelled?: string | number;
  kd?: number;
  winRate?: number;
}

export interface FreeFireCsStats {
  matches?: number;
  wins?: number;
  kills?: number;
  deaths?: number;
  headshots?: number;
  headshotKills?: number;
  damage?: number;
  mvps?: number;
  assists?: number;
  rank?: string;
  maxRank?: string;
  stars?: number;
  season?: string | number;
  marks?: number;
  survivalTime?: string | number;
  distanceTravelled?: string | number;
  kd?: number;
  winRate?: number;
}

export interface FreeFireAccountAge {
  years: number;
  months: number;
  days: number;
  totalDays: number;
  computedFromUtc: string;
}

export interface FreeFireEquippedItem {
  id: string;
  category: string;
  imageUrl: string;
  name?: string;
  rarity?: string;
  typeCode?: string;
  rarityCode?: string;
  source?: FreeFireDataSourceTag;
}

export interface FreeFireDecorationItem {
  id: string;
  category: string;
  name?: string;
  imageUrl?: string;
  rarity?: string;
}

export interface FreeFireBadgeItem {
  id: string;
  name?: string;
  imageUrl?: string;
  rarity?: string;
  count?: number;
}

export interface FreeFireAccountProfile {
  uid: string;
  region: CheckerRegion | ServerRegion;
  accountRegion?: string;
  regionName?: string;
  regionFlag?: string;
  seasonId?: number;
  releaseVersion?: string;
  nickname: string;
  level?: number | null;
  exp?: number;
  likes?: number | null;
  brRank?: string;
  brMaxRank?: string;
  brPoints?: number;
  csRank?: string;
  csMaxRank?: string;
  csStars?: number;
  guildName?: string;
  guildId?: string;
  guildLevel?: number;
  guildMembers?: number;
  guildCapacity?: number;
  guildCaptainId?: string;
  guildCaptainName?: string;
  guildCaptainLevel?: number;
  booyahPassBadges?: number;
  hasBooyahPass?: boolean;
  primeLevel?: number;
  primeBannerUrl?: string;
  titleId?: string;
  titleName?: string;
  creditScore?: number;
  diamondCost?: number;
  accountCreatedAt?: string;
  accountCreatedDate?: string;
  accountCreatedTime?: string;
  accountCreatedTimezone?: string;
  accountCreatedYear?: number;
  lastLogin?: string;
  lastLoginDate?: string;
  lastLoginTime?: string;
  lastLoginTimezone?: string;
  accountAge?: FreeFireAccountAge;
  signature?: string;
  gender?: string;
  characterId?: string;
  characterName?: string;
  characterImageUrl?: string;
  equippedSkills?: string[];
  petName?: string;
  petLevel?: number;
  petExp?: number;
  petId?: string;
  petSkinId?: string;
  petSkillId?: string;
  petImageUrl?: string;
  petSkinImageUrl?: string;
  avatarUrl?: string;
  bannerUrl?: string;
  rankImages?: {
    br?: string;
    cs?: string;
  };
  equippedItems?: FreeFireEquippedItem[];
  emotes?: FreeFireEquippedItem[];
  arrivalAnimations?: FreeFireEquippedItem[];
  badges?: FreeFireBadgeItem[];
  decorations?: FreeFireDecorationItem[];
  valuation?: {
    usd?: string;
    bdt?: string;
    rarityTier?: string;
  };
  brStats?: FreeFireModeStats[];
  brStatistics?: FreeFireBrModeStats[];
  csStatsSummary?: Record<string, string | number>;
  csStatistics?: FreeFireCsStats;
  banStatus: BanCheckStatus;
  banPeriodDays?: number;
  banNote?: string;
  statsNote?: string;
  providerName?: string;
  providerStatus?: ProviderStatusType;
  providerDiagnostics?: LookupProviderDiagnostics;
  supplementaryEnriched?: boolean;
  supplementarySourcesUsed?: Array<'mobileverso' | 'nexff'>;
  fieldSources?: Record<string, FreeFireDataSourceTag>;
  accountType?: string;
  veteranLabel?: string;
  isDeleted?: boolean;
  diamondsSpent?: number;
  passes?: {
    booyahPass?: boolean;
    elitePass?: boolean;
    badges?: number;
    level?: number;
  };
  extraFields?: Record<string, string | number | boolean>;
  cached?: boolean;
  cachedAt?: string;
  dataSource: 'live-api';
  checkedAt: string;
  confidenceScore?: number;
  confidenceLevel?: 'high' | 'medium' | 'low';
  providersMatchedCount?: number;
  isPartial?: boolean;
}

export type LookupErrorCode =
  | 'ACCOUNT_NOT_FOUND'
  | 'PROVIDER_UNAVAILABLE'
  | 'REGION_UNSUPPORTED'
  | 'INVALID_UID'
  | 'TIMEOUT'
  | 'COOLDOWN_ACTIVE'
  | 'MAPPING_ERROR';

export type ProviderStatusType =
  | 'ok'
  | 'degraded'
  | 'unavailable'
  | 'region_unsupported'
  | 'timeout'
  | 'account_not_found'
  | 'invalid_uid'
  | 'disabled';

export interface ProviderAttemptDiagnostic {
  providerId: string;
  providerName: string;
  endpoint: string;
  regionRequested: string;
  uidRequested: string;
  attempt: number;
  maxAttempts: number;
  ok: boolean;
  httpStatus: number;
  errorCode?: LookupErrorCode;
  providerStatus: ProviderStatusType;
  latencyMs: number;
  detail?: string;
}

export interface LookupProviderDiagnostics {
  requestedUid: string;
  requestedRegion: string;
  providerStatus: ProviderStatusType;
  aggregationMode?: 'parallel_aggregate' | 'aggregate' | 'failover';
  activeProviderId?: string;
  activeProviderName?: string;
  servedByProviderId?: string;
  servedByProviderName?: string;
  providersAttempted?: number;
  providersSucceeded?: string[];
  providersMatched?: string[];
  confidenceScore?: number;
  confidenceLevel?: 'high' | 'medium' | 'low';
  usedFallback: boolean;
  errorCode?: LookupErrorCode;
  totalAttempts: number;
  totalLatencyMs: number;
  attempts: ProviderAttemptDiagnostic[];
}

export type ApiRegionCode = CheckerRegion | ServerRegion;

export type FreeFireProviderType = 'nftoken' | 'custom_json' | 'mobileverso' | 'supplementary';

export type ApiHttpMethod = 'GET' | 'POST';

export type ApiAuthType = 'none' | 'bearer' | 'header' | 'query';

export type ApiProviderStatus = 'active' | 'disabled';

export interface ApiRequestParamsConfig {
  uidParam: string;
  regionParam?: string;
  extraParams?: Record<string, string>;
  requestBody?: string;
}

export interface ApiResponseMapping {
  rootDataPath?: string;
  nicknamePath: string;
  uidPath?: string;
  levelPath?: string;
  likesPath?: string;
  regionPath?: string;
  rankPath?: string;
  maxRankPath?: string;
  rankingPointsPath?: string;
  csRankPath?: string;
  csMaxRankPath?: string;
  csPointsPath?: string;
  guildNamePath?: string;
  guildIdPath?: string;
  guildLevelPath?: string;
  guildMembersPath?: string;
  banStatusPath?: string;
  avatarUrlPath?: string;
  bannerUrlPath?: string;
  signaturePath?: string;
  createdAtPath?: string;
  lastLoginAtPath?: string;
  creditScorePath?: string;
}

export type ProviderHealthStatus =
  | 'connected'
  | 'healthy'
  | 'slow'
  | 'auth_failed'
  | 'invalid_response'
  | 'timeout'
  | 'server_error'
  | 'disabled'
  | 'untested';

export type ProviderCircuitState = 'closed' | 'open' | 'half_open';

export interface ProviderFailureLogEntry {
  id: string;
  timestamp: string;
  path?: string;
  endpoint?: string;
  providerId: string;
  providerName: string;
  httpStatus: number;
  errorCode: LookupErrorCode;
  healthStatus: ProviderHealthStatus;
  errorMessage: string;
  latencyMs: number;
  failureCount: number;
  occurrenceCount?: number;
  usedFallback: boolean;
  fallbackProviderId?: string | null;
  fallbackProviderName?: string | null;
  region?: string;
  uidMasked?: string;
  source: 'lookup' | 'test';
  resolved?: boolean;
  resolvedAt?: string | null;
  resolvedBy?: string | null;
}

export interface ProviderQualityBreakdown {
  reliability: number; // 0-35
  dataAccuracy: number; // 0-25
  latency: number; // 0-15
  stability: number; // 0-15
  regionCoverage: number; // 0-10
}

export interface ProviderMonitoringConfig {
  enabled: boolean;
  intervalMinutes: number; // 5..180
  testUid: string;
  lastRunAt: string | null;
  nextRunAt: string | null;
  isRunning?: boolean;
}

export interface ProviderAlertEntry {
  id: string;
  providerId: string;
  providerName: string;
  severity: 'info' | 'warning' | 'critical';
  kind: 'outage' | 'slow' | 'schema_drift' | 'auth_failed' | 'recovered';
  message: string;
  httpStatus?: number | null;
  latencyMs?: number | null;
  acknowledged: boolean;
  createdAt: string;
  acknowledgedAt?: string | null;
}

export interface ProviderDiscoveryFieldCandidate {
  path: string;
  type: 'string' | 'number' | 'boolean' | 'null' | 'array' | 'object';
  sample: string | number | boolean | null;
}

export interface ProviderDiscoveryRequest {
  baseUrl: string;
  endpoint?: string;
  httpMethod: ApiHttpMethod;
  authType: ApiAuthType;
  authParamName?: string;
  apiKey?: string;
  headers?: Record<string, string>;
  uidParam?: string;
  regionParam?: string;
  extraParams?: Record<string, string>;
  testUid: string;
  region: ApiRegionCode;
  timeoutMs?: number;
}

export interface ProviderDiscoveryResult {
  ok: boolean;
  compatible: boolean;
  healthStatus: ProviderHealthStatus;
  statusLabel: string;
  httpStatus: number;
  contentType: string;
  latencyMs: number;
  endpointTested: string;
  message: string;
  diagnosticDetail?: string | null;
  authVerified: boolean;
  regionSupported: boolean;
  discoveredFields: ProviderDiscoveryFieldCandidate[];
  suggestedMapping: ApiResponseMapping;
  missingCoreFields: string[];
  extractedPreview: Record<string, string | number | null>;
  sanitizedResponsePreview: Record<string, unknown> | string | null;
  schemaFingerprint: string | null;
  testedAt: string;
}

export interface ApiProviderPublicConfig {
  id: string;
  isDefault?: boolean;
  priority?: number;
  providerType: FreeFireProviderType;
  name: string;
  baseUrl: string;
  endpoint?: string;
  status: ApiProviderStatus;
  enabled: boolean;
  httpMethod: ApiHttpMethod;
  authType: ApiAuthType;
  authParamName?: string;
  headers: Record<string, string>;
  requestParams: ApiRequestParamsConfig;
  responseMapping: ApiResponseMapping;
  testUid?: string;
  hasApiKey: boolean;
  apiKeyEnvVar?: string | null;
  envKeyConfigured?: boolean;
  envKeyStatus?: 'configured' | 'missing' | 'invalid';
  apiKeyLast4?: string | null;
  apiKeyUpdatedAt?: string | null;
  apiKeyDisabled?: boolean;
  apiKeySource?: 'encrypted_db' | 'env' | 'none';
  userAgent: string;
  supportedRegions: ApiRegionCode[];
  timeoutMs: number;
  retryCount?: number;
  cacheTtlSeconds: number;
  rateLimitPerMinute: number;
  lastStatus: 'untested' | 'ok' | 'degraded' | 'error';
  healthStatus?: ProviderHealthStatus;
  semanticStatus?: SemanticProviderStatus;
  successRate?: number;
  circuitState?: ProviderCircuitState;
  circuitCooldownUntil?: string | null;
  consecutiveFailures?: number;
  timeoutCount?: number;
  autoDisabledAt?: string | null;
  autoDisabledReason?: string | null;
  qualityScore?: number;
  qualityBreakdown?: ProviderQualityBreakdown;
  schemaFingerprint?: string | null;
  lastError: string | null;
  lastTestedAt: string | null;
  lastSuccessAt?: string | null;
  lastHttpStatus?: number | null;
  lastContentType?: string | null;
  lastDiagnosticDetail?: string | null;
  requestsTotal?: number;
  errorsTotal?: number;
  successCount?: number;
  failedCount?: number;
  matchedCount?: number;
  lastLatencyMs?: number | null;
  avgLatencyMs?: number;
  capabilities: string[];
  createdAt?: string;
  updatedAt?: string;
}

export type SemanticProviderStatus =
  | 'WORKING'
  | 'DEGRADED'
  | 'DOWN'
  | 'NOT_CONFIGURED'
  | 'NOT_VERIFIED';

export interface LookupEngineMetrics {
  cacheEntries: number;
  cacheHits: number;
  cacheMisses: number;
  dedupHits: number;
  failoversTriggered: number;
  activeRequests: number;
  queuedRequests: number;
  queueRejections: number;
  peakConcurrency: number;
  rejectedQueueOverflow?: number;
  timeoutCount?: number;
  maxConcurrentPerProvider?: number;
  maxQueuePerProvider?: number;
}

export interface ProviderFieldExtractionItem {
  extracted: boolean;
  value: string | number | null;
  path: string;
}

export interface ProviderDiagnosticsResult {
  ok: boolean;
  status: 'ok' | 'degraded' | 'error';
  healthStatus?: ProviderHealthStatus;
  connectionStatus?: 'connected' | 'timeout' | 'failed';
  authStatus?: 'authenticated' | 'not_required' | 'failed' | 'missing_key';
  jsonParsingOk?: boolean;
  extractionStatus?: {
    uid: ProviderFieldExtractionItem;
    nickname: ProviderFieldExtractionItem;
    region: ProviderFieldExtractionItem;
    level: ProviderFieldExtractionItem;
    likes: ProviderFieldExtractionItem;
  };
  missingFields?: string[];
  statusLabel: string;
  httpStatus: number;
  contentType: string;
  latencyMs: number;
  endpointTested?: string;
  message: string;
  diagnosticDetail?: string | null;
  errorCode?: LookupErrorCode;
  capabilities?: string[];
  validatedFields?: string[];
  sampleMappedFields?: Record<string, string | number | null>;
  sanitizedResponsePreview?: Record<string, unknown> | string | null;
  schemaFingerprint?: string | null;
  testedAt?: string;
}

export interface NexffSupplementaryConfig {
  id: 'nexff-supplementary';
  installed: boolean;
  enabled: boolean;
  name: string;
  baseUrl: string;
  endpoint: string;
  bannerEndpoint: string;
  healthEndpoint: string;
  timeoutMs: number;
  cacheTtlSeconds: number;
  lastStatus: 'untested' | 'ok' | 'degraded' | 'error';
  healthStatus?: 'untested' | 'ok' | 'error';
  lookupStatus?: 'untested' | 'ok' | 'timeout' | 'error';
  cooldownUntil?: string | null;
  lastError: string | null;
  lastTestedAt: string | null;
  lastSuccessAt: string | null;
  lastSyncAt?: string | null;
  lastHttpStatus: number | null;
  lastContentType: string | null;
  lastDiagnosticDetail: string | null;
  requestsTotal: number;
  errorsTotal: number;
  successCount: number;
  failedCount: number;
  lastLatencyMs: number | null;
  avgLatencyMs: number;
  updatedAt: string;
}

export interface MobileVersoSupplementaryConfig {
  id: 'mobileverso-supplementary';
  installed: boolean;
  enabled: boolean;
  name: string;
  baseUrl: string;
  playerPathTemplate: string;
  timeoutMs: number;
  cacheTtlSeconds: number;
  lastStatus: 'untested' | 'ok' | 'degraded' | 'error';
  accessPolicyStatus?: 'allowed' | 'blocked_cloudflare_403' | 'robots_restricted' | 'unknown';
  lastError: string | null;
  lastTestedAt: string | null;
  lastSuccessAt: string | null;
  lastSyncAt: string | null;
  lastHttpStatus: number | null;
  lastContentType: string | null;
  lastDiagnosticDetail: string | null;
  lastLookupOk?: boolean | null;
  lastImageOk?: boolean | null;
  requestsTotal: number;
  errorsTotal: number;
  successCount: number;
  failedCount: number;
  lastLatencyMs: number | null;
  avgLatencyMs: number;
  updatedAt: string;
}

export interface ApiProviderChangeLogEntry {
  id: string;
  action:
    | 'PROVIDER_CREATED'
    | 'PROVIDER_UPDATED'
    | 'PROVIDER_TESTED'
    | 'PROVIDER_ACTIVATED'
    | 'PROVIDER_FALLBACK_SET'
    | 'PROVIDER_PRIORITY_UPDATED'
    | 'PROVIDER_CIRCUIT_RESET'
    | 'PROVIDER_CIRCUIT_TRANSITION'
    | 'PROVIDER_DISCOVERED'
    | 'PROVIDER_MONITORING_UPDATED'
    | 'PROVIDER_ALERT_CREATED'
    | 'PROVIDER_ALERT_ACKED'
    | 'PROVIDER_DISABLED'
    | 'PROVIDER_ENABLED'
    | 'PROVIDER_DELETED'
    | 'PROVIDER_DUPLICATED'
    | 'PROVIDER_REORDERED'
    | 'PROVIDER_FAILOVER_USED'
    | 'NEXFF_SUPPLEMENTARY_UPDATED'
    | 'NEXFF_SUPPLEMENTARY_TESTED'
    | 'NEXFF_SUPPLEMENTARY_ENABLED'
    | 'NEXFF_SUPPLEMENTARY_DISABLED'
    | 'NEXFF_SUPPLEMENTARY_REMOVED'
    | 'NEXFF_SUPPLEMENTARY_RECONNECTED'
    | 'MOBILEVERSO_SUPPLEMENTARY_UPDATED'
    | 'MOBILEVERSO_SUPPLEMENTARY_TESTED'
    | 'MOBILEVERSO_SUPPLEMENTARY_IMAGE_TESTED'
    | 'MOBILEVERSO_SUPPLEMENTARY_ENABLED'
    | 'MOBILEVERSO_SUPPLEMENTARY_DISABLED'
    | 'MOBILEVERSO_SUPPLEMENTARY_REMOVED'
    | 'MOBILEVERSO_SUPPLEMENTARY_RECONNECTED';
  providerId: string;
  providerName: string;
  actorEmail: string;
  details: string;
  httpStatus?: number | null;
  latencyMs?: number | null;
  ok?: boolean;
  createdAt: string;
}

export interface ApiManagerOverview {
  aggregationMode?: 'parallel_aggregate';
  activeProviderId?: string | null;
  fallbackProviderId?: string | null;
  providers: ApiProviderPublicConfig[];
  supplementaryMobileVerso: MobileVersoSupplementaryConfig;
  supplementaryNexff: NexffSupplementaryConfig;
  changeLogs: ApiProviderChangeLogEntry[];
  failureLogs?: ProviderFailureLogEntry[];
  monitoring?: ProviderMonitoringConfig;
  alerts?: ProviderAlertEntry[];
  engineMetrics?: LookupEngineMetrics;
  encryptionConfigured: boolean;
  encryptionSource: 'provider_env' | 'session_fallback' | 'ephemeral';
  quickPresets?: Array<{
    label: string;
    name: string;
    baseUrl: string;
    endpoint: string;
    httpMethod: ApiHttpMethod;
    authType: ApiAuthType;
    regionParam: string;
    supportedRegions: ApiRegionCode[];
  }>;
}

export type AdminRole = 'super_admin' | 'admin' | 'moderator';

export type AdminPermission =
  | 'overview'
  | 'users'
  | 'admins'
  | 'uid_checker'
  | 'complaints'
  | 'dna'
  | 'ai'
  | 'ai_integrations'
  | 'providers'
  | 'api_credentials'
  | 'api_monitoring'
  | 'pubg_providers'
  | 'likes_provider'
  | 'verification'
  | 'gallery'
  | 'faqs'
  | 'content'
  | 'notifications'
  | 'analytics'
  | 'logs'
  | 'security'
  | 'features'
  | 'developer_api_lab'
  | 'settings';

export type AnalyticsTimeframe = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface AccountCheckLog {
  id: string;
  userId?: string | null;
  uid: string;
  region: CheckerRegion | ServerRegion;
  nickname: string;
  level: number;
  success?: boolean;
  errorMessage?: string;
  checkedAt: string;
}

export interface ComplaintAttachment {
  dataUrl: string;
  name: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
}

export interface ComplaintMessage {
  id: string;
  senderRole: 'user' | 'ai' | 'admin';
  senderName: string;
  body: string;
  attachment?: ComplaintAttachment;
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
  type: 'complaint_reply' | 'system_notice';
  title: string;
  body: string;
  complaintCode?: string;
  game?: GameType;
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

export interface AiRuntimeMetrics {
  requestsTotal: number;
  successTotal: number;
  errorsTotal: number;
  avgLatencyMs: number;
  lastLatencyMs: number | null;
  lastError: string | null;
  lastErrorAt: string | null;
  lastTestedAt: string | null;
  lastTestOk: boolean | null;
  model: string;
  externalSuccessTotal?: number;
  externalErrorsTotal?: number;
  fallbackTotal?: number;
  diagnosticTotal?: number;
}

export type AiDataSource =
  | 'verified_local_kb'
  | 'verified_user_db'
  | 'local_diagnostic'
  | 'external_llm'
  | 'local_fallback';

export interface AiClientContext {
  page?: string;
  lastFailedCode?: string;
  lastFailedMessage?: string;
  lastCheckedUid?: string;
  lastRegion?: string;
}

export type KryptonAiIntent =
  | 'identity'
  | 'developer_tech'
  | 'platform_services'
  | 'freefire_game'
  | 'pubg_game'
  | 'account_uid'
  | 'dna_cards'
  | 'general_knowledge'
  | 'technical_programming'
  | 'greeting_chat'
  | 'ambiguous';

export interface KnowledgeBaseItem {
  id: string;
  question: string;
  answer: string;
  category?: string;
  keywords?: string[];
  source?: 'admin' | 'system';
  updatedAt?: string;
  active: boolean;
}

export interface OpenAiCompatibleProviderConfig {
  enabled: boolean;
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface AiSystemSettings {
  aiEnabled: boolean;
  autoReplyEnabled: boolean;
  autoReplyTemplate: string;
  rateLimitPerMinute: number;
  knowledgeBase?: KnowledgeBaseItem[];
  providerConfig?: OpenAiCompatibleProviderConfig;
  metrics?: AiRuntimeMetrics;
}

export type AiIntegrationProviderId = 'openai' | 'anthropic';

export interface AiIntegrationPublicProvider {
  provider: AiIntegrationProviderId;
  label: string;
  enabled: boolean;
  configured: boolean;
  keySource: 'stored_encrypted' | 'env' | 'none';
  envVarName: 'OPENAI_API_KEY' | 'ANTHROPIC_API_KEY';
  envConfigured: boolean;
  model: string;
  defaultModels: string[];
  baseUrl: string;
  timeoutMs: number;
  maxOutputTokens: number;
  temperature: number | null;
  supportsTemperature: boolean;
  lastTestOk: boolean | null;
  lastTestHttpStatus: number | null;
  lastTestLatencyMs: number | null;
  lastTestMessage: string | null;
  lastTestError: string | null;
  lastTestedAt: string | null;
  updatedAt: string;
}

export interface AiIntegrationsOverview {
  defaultProvider: AiIntegrationProviderId;
  fallbackProvider: AiIntegrationProviderId | null;
  automaticFailover: boolean;
  providers: Record<AiIntegrationProviderId, AiIntegrationPublicProvider>;
  encryptionConfigured: boolean;
  encryptionSource: 'provider_env' | 'session_fallback' | 'ephemeral';
}

export interface AiIntegrationTestResult {
  ok: boolean;
  provider: AiIntegrationProviderId;
  model: string;
  httpStatus: number | null;
  latencyMs: number;
  message: string;
  error?: string;
  testedAt: string;
}

export type ApiCredentialServiceType =
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'freefire'
  | 'pubg'
  | 'custom_rest'
  | 'external_website';

export type ApiCredentialAuthMethod =
  | 'none'
  | 'bearer'
  | 'api_key_header'
  | 'query_param';

export type ApiCredentialHttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type ApiCredentialTestClassification =
  | 'valid'
  | 'invalid_key'
  | 'unauthorized'
  | 'forbidden'
  | 'rate_limited'
  | 'timeout'
  | 'provider_unavailable'
  | 'model_not_found'
  | 'network_error';

export interface ApiCredentialPublicRecord {
  id: string;
  name: string;
  serviceType: ApiCredentialServiceType;
  serviceName: string;
  description: string;
  hasStoredKey: boolean;
  envVarName: string | null;
  envConfigured: boolean;
  keySource: 'stored_encrypted' | 'env' | 'none';
  baseUrl: string;
  endpoint: string;
  httpMethod: ApiCredentialHttpMethod;
  authMethod: ApiCredentialAuthMethod;
  authHeader: string;
  authPrefix: string;
  authParamName: string;
  modelName: string | null;
  headers: Record<string, string>;
  queryParams: Record<string, string>;
  jsonBody: string | null;
  responseMapping: Record<string, string>;
  associatedProviderId: string | null;
  associatedService: string | null;
  timeoutMs: number;
  maxRetries: number;
  rateLimitPerMinute: number;
  enabled: boolean;
  status: 'active' | 'disabled';
  lastTestStatus: ApiCredentialTestClassification | null;
  lastTestOk: boolean | null;
  lastTestHttpStatus: number | null;
  lastTestLatencyMs: number | null;
  lastTestMessage: string | null;
  lastTestError: string | null;
  lastTestedAt: string | null;
  lastUsedAt: string | null;
  totalRequests: number;
  totalErrors: number;
  avgLatencyMs: number;
  createdAt: string;
  updatedAt: string;
}

export interface ApiCredentialTestResult {
  ok: boolean;
  credentialId: string;
  classification: ApiCredentialTestClassification;
  httpStatus: number | null;
  latencyMs: number;
  message: string;
  error?: string;
  mappedPreview?: Record<string, unknown>;
  testedAt: string;
}

export interface ApiCredentialsOverview {
  credentials: ApiCredentialPublicRecord[];
  encryptionConfigured: boolean;
  encryptionSource: 'provider_env' | 'session_fallback' | 'ephemeral';
}

export interface ProviderFieldSource {
  providerId: string;
  providerName: string;
  fetchedAt: string;
  latencyMs?: number;
}

export interface ProviderFieldConflict {
  field: string;
  chosenValue: string | number | boolean | null;
  chosenProviderId: string;
  discarded: Array<{
    providerId: string;
    providerName: string;
    value: string | number | boolean | null;
  }>;
  reason: string;
}

export interface AggregatedLookupMeta {
  aggregationMode: 'parallel_aggregate' | 'aggregate' | 'failover';
  requestedRegion: string;
  providersAttempted: number;
  providersSucceeded: Array<{
    providerId: string;
    providerName: string;
    regionSent: string;
    latencyMs: number;
    httpStatus: number;
  }>;
  providersFailed: Array<{
    providerId: string;
    providerName: string;
    regionSent: string;
    errorCode: string;
    httpStatus: number;
    latencyMs: number;
    error: string;
  }>;
  matchedProviderIds?: string[];
  fieldSources: Record<string, ProviderFieldSource>;
  conflictsResolved: ProviderFieldConflict[];
  confidenceScore: number;
  confidenceLevel: 'high' | 'medium' | 'low';
  aggregatedAt: string;
}

export type ProfileThemeId = 'cyber_cyan' | 'neon_purple' | 'emerald_core' | 'solar_gold' | 'crimson_edge';
export type ProfileBackgroundId = 'obsidian_grid' | 'cyber_aurora' | 'emerald_matrix' | 'midnight_nebula' | 'carbon_stealth';

export interface ProfilePrivacySettings {
  showUid: boolean;
  showActivity: boolean;
  showFavorites: boolean;
}

export interface ProfileFavoriteItem {
  id: string;
  title: string;
  category: 'krypton' | 'freefire' | 'pubg' | 'anime' | 'avatar' | 'banner';
  url: string;
  addedAt: string;
}

export interface ProfileActivityStats {
  ffChecksCount: number;
  pubgChecksCount: number;
  dnaCardsCount: number;
  complaintsCount: number;
  totalChecks: number;
}

export interface UserProfileMeta {
  avatarUrl?: string | null;
  previousAvatarUrl?: string | null;
  bio?: string;
  bannerUrl?: string | null;
  previousBannerUrl?: string | null;
  profileBackground?: ProfileBackgroundId;
  profileTheme?: ProfileThemeId;
  privacy?: ProfilePrivacySettings;
  favorites?: ProfileFavoriteItem[];
  updatedAt?: string;
}

export interface AuthUser {
  id: string;
  username: string;
  fullName?: string;
  email: string;
  phone: string;
  favoriteUid?: string;
  avatarUrl?: string | null;
  previousAvatarUrl?: string | null;
  bio?: string;
  bannerUrl?: string | null;
  previousBannerUrl?: string | null;
  profileBackground?: ProfileBackgroundId;
  profileTheme?: ProfileThemeId;
  privacy?: ProfilePrivacySettings;
  favorites?: ProfileFavoriteItem[];
  activityStats?: ProfileActivityStats;
  preferredLanguage?: 'ar' | 'en' | 'fr';
  preferredTheme?: 'dark' | 'light';
  emailVerified: boolean;
  status?: 'active' | 'suspended';
  role: 'user' | 'admin';
  adminRole?: AdminRole | null;
  adminPermissions?: AdminPermission[];
  authProvider: 'local' | 'supabase' | 'google' | 'tiktok' | 'firebase';
  createdAt: string;
  lastLoginAt?: string | null;
}

export interface AdminAllowlistEntry {
  id: string;
  email: string;
  adminRole: AdminRole;
  permissions: AdminPermission[];
  inviteStatus: 'active' | 'pending_invite' | 'revoked';
  accountStatus: 'active' | 'suspended';
  invitedByEmail: string | null;
  addedAt: string;
  acceptedAt: string | null;
  lastLoginAt: string | null;
}

export interface AdminAuditLog {
  id: string;
  actorUserId: string | null;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  targetEmail?: string | null;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
  createdAt: string;
}

export interface AdminUserSummary {
  id: string;
  username: string;
  fullName?: string;
  email: string;
  phone: string;
  favoriteUid?: string;
  avatarUrl?: string | null;
  preferredLanguage?: 'ar' | 'en' | 'fr';
  preferredTheme?: 'dark' | 'light';
  dnaCardsCount: number;
  emailVerified: boolean;
  status: 'active' | 'suspended';
  authProvider: 'local' | 'supabase' | 'google' | 'tiktok' | 'firebase';
  adminRole: AdminRole | null;
  complaintsCount: number;
  createdAt: string;
  lastLoginAt?: string | null;
  lastIpAddress?: string | null;
  lastIpMasked?: string | null;
  lastBrowser?: string | null;
  lastOs?: string | null;
  lastDeviceCategory?: 'mobile' | 'tablet' | 'desktop' | 'bot' | 'unknown' | null;
  lastCountry?: string | null;
  lastRegion?: string | null;
  lastCity?: string | null;
  lastTimezone?: string | null;
  deviceInfoSource?: 'browser_reported';
}

export interface AdminUserActivityItem {
  id: string;
  userId: string | null;
  userEmail: string | null;
  action:
    | 'login_success'
    | 'login_failed'
    | 'logout'
    | 'logout_all'
    | 'freefire_check'
    | 'pubg_check'
    | 'freefire_likes'
    | 'api_error'
    | 'security_event';
  status: 'success' | 'error' | 'blocked' | 'info';
  detail: string | null;
  ipAddress: string | null;
  ipMasked: string;
  ipSource: string;
  browser: string;
  os: string;
  deviceCategory: 'mobile' | 'tablet' | 'desktop' | 'bot' | 'unknown';
  deviceSource: 'browser_reported';
  screenDimensions: string | null;
  country: string | null;
  region: string | null;
  city: string | null;
  timezone: string | null;
  geoSource: string;
  createdAtUtc: string;
}

export interface AdminUserDetail {
  user: AdminUserSummary;
  checkLogs: AccountCheckLog[];
  pubgCheckLogs: PubgCheckLog[];
  complaints: Complaint[];
  dnaCards: DnaCardRecord[];
  recentActivity?: AdminUserActivityItem[];
}

export interface SupabaseDiagnosticStatus {
  configured: boolean;
  connected: boolean;
  status:
    | 'healthy'
    | 'missing_env'
    | 'schema_error'
    | 'auth_or_rls_error'
    | 'connection_error';
  latencyMs: number | null;
  missingEnvVars: string[];
  missingTables: string[];
  storageBucketOk: boolean | null;
  error: string | null;
  details: string | null;
  timestamp: string;
}

export interface AnalyticsSeriesPoint {
  label: string;
  users: number;
  ffChecks: number;
  pubgChecks: number;
  uidChecks: number;
  uidSuccess: number;
  uidFailed: number;
  dnaCards: number;
}

export interface GalleryMediaItem {
  id: string;
  title: string;
  category: 'banners' | 'characters';
  src: string;
  subtitle: string;
  alt: string;
  active: boolean;
}

export type AvatarCategory = 'freefire' | 'pubg' | 'anime' | '3d_cartoon' | 'gaming';

export interface AvatarPresetItem {
  id: string;
  name: string;
  category: AvatarCategory;
  badge: string;
  url: string;
  active: boolean;
}

export interface BannerPresetItem {
  id: string;
  name: string;
  category: 'krypton' | 'freefire' | 'pubg' | 'anime';
  badge: string;
  url: string;
  active: boolean;
}

export interface ProfileSystemSettings {
  defaultBio: string;
  defaultTheme: ProfileThemeId;
  defaultBackground: ProfileBackgroundId;
  defaultAvatarUrl: string;
  defaultBannerUrl: string;
  allowCustomAvatarUpload: boolean;
  allowCustomBannerUpload: boolean;
  allowUsernameChange: boolean;
  maxAvatarSizeMb: number;
  maxBannerSizeMb: number;
}

export interface AvatarUploadLogEntry {
  id: string;
  userId: string;
  userEmail: string;
  kind: 'avatar' | 'banner';
  status: 'success' | 'error';
  reason: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  createdAt: string;
}

export interface AdminAvatarMonitoringData {
  stats: {
    totalUploads: number;
    successCount: number;
    errorCount: number;
    avatarErrors: number;
    bannerErrors: number;
    usersWithCustomAvatar: number;
    usersWithCustomBanner: number;
    localStoredFiles: number;
    localStorageBytes: number;
  };
  recentLogs: AvatarUploadLogEntry[];
  userAvatars: Array<{
    userId: string;
    username: string;
    email: string;
    avatarUrl: string | null;
    bannerUrl: string | null;
    updatedAt: string | null;
  }>;
}

export interface AdminPerformanceStats {
  uptimeSeconds: number;
  memoryRssMb: number;
  memoryHeapUsedMb: number;
  memoryHeapTotalMb: number;
  nodeVersion: string;
  activeAvatarPresets: number;
  activeBannerPresets: number;
  activeGalleryItems: number;
  totalAssetsMb: number;
  storageMode: 'supabase' | 'local';
  timestamp: string;
}

export interface CmsFaqItem {
  id: string;
  active: boolean;
  q: { ar: string; en: string; fr: string };
  a: { ar: string; en: string; fr: string };
}

export interface WebsiteContentConfig {
  heroEyebrow: string;
  heroTitlePrefix: string;
  heroTitleHighlight: string;
  heroSubtitle: string;
  announcementBanner: string;
  announcementEnabled: boolean;
  supportEmail: string;
}

export interface HumanVerificationSettings {
  enabled: boolean;
  requireOnLogin: boolean;
  requireOnRegister: boolean;
  requireOnUidCheck: boolean;
  requireOnForgotPassword: boolean;
  allowedChallengeTypes: KryptonChallengeType[];
}

export interface SecuritySettings {
  maxLoginAttemptsPerMinute: number;
  apiRateLimitPerMinute?: number;
  registerRateLimitPerMinute?: number;
  bruteForceMaxFailures?: number;
  bruteForceLockoutMinutes?: number;
  requireVerifiedEmailForActions: boolean;
  sessionDefaultHours: number;
  rememberMeDays: number;
  blockedIps: string[];
}

export type SecurityEventSeverity = 'low' | 'medium' | 'high' | 'critical';

export type SecurityEventCategory =
  | 'auth_failure'
  | 'auth_success'
  | 'brute_force_block'
  | 'rate_limit'
  | 'csrf_failure'
  | 'unauthorized_admin'
  | 'privilege_escalation'
  | 'idor_attempt'
  | 'blocked_upload'
  | 'ssrf_attempt'
  | 'invalid_input'
  | 'session_revoked'
  | 'ip_blocked'
  | 'vpn_strike'
  | 'account_auto_banned'
  | 'account_unbanned'
  | 'maintenance_toggle';

export interface SecurityEventRecord {
  id: string;
  category: SecurityEventCategory;
  severity: SecurityEventSeverity;
  message: string;
  ipMasked: string;
  rawIpHash?: string;
  method?: string;
  path?: string;
  actorEmail?: string | null;
  userId?: string | null;
  details?: Record<string, unknown>;
  createdAt: string;
}

export interface LoginAttemptRecord {
  id: string;
  userId?: string | null;
  email: string;
  ipAddress: string;
  ipMasked?: string;
  ipSource?: string;
  success: boolean;
  method: 'password' | 'firebase' | 'oauth';
  reason?: string;
  userAgent?: string;
  browser?: string;
  os?: string;
  deviceCategory?: 'mobile' | 'tablet' | 'desktop' | 'bot' | 'unknown';
  deviceSource?: 'browser_reported';
  screenDimensions?: string | null;
  country?: string | null;
  region?: string | null;
  city?: string | null;
  timezone?: string | null;
  geoSource?: string;
  createdAt: string;
}

export interface SecurityAlertRecord {
  id: string;
  title: string;
  description: string;
  severity: SecurityEventSeverity;
  category: SecurityEventCategory;
  ipAddress?: string;
  count: number;
  acknowledged: boolean;
  acknowledgedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SecurityScanCheck {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface SecuritySelfScanResult {
  score: number;
  status: 'secure' | 'attention' | 'critical';
  scannedAt: string;
  checks: SecurityScanCheck[];
}

export interface OffendingIpSummary {
  ip: string;
  blocked: boolean;
  suspiciousCount: number;
  failedLogins: number;
  lastSeenAt: string;
  lastCategory: SecurityEventCategory;
}

export interface SecurityCenterOverview {
  overallStatus: 'secure' | 'elevated' | 'under_attack';
  securityScore: number;
  maintenanceMode: boolean;
  failedLogins24h: number;
  successfulLogins24h: number;
  blockedRequests24h: number;
  suspiciousEvents24h: number;
  activeAlertsCount: number;
  blockedIpsCount: number;
  revokedSessionsCount: number;
  topOffendingIps: OffendingIpSummary[];
  alerts: SecurityAlertRecord[];
  recentEvents: SecurityEventRecord[];
  recentLogins: LoginAttemptRecord[];
  recentActivities?: AdminUserActivityItem[];
  lastScan: SecuritySelfScanResult;
}

export type VpnDetectionProvider =
  | 'proxycheck'
  | 'vpnapi'
  | 'iphub'
  | 'ipinfo'
  | 'ipapi_is';

export type VpnReasonCode =
  | 'VPN'
  | 'PROXY'
  | 'TOR'
  | 'DATACENTER'
  | 'ANONYMIZER'
  | 'MANUAL_BLOCK'
  | 'WHITELISTED'
  | 'PRIVATE_IP'
  | 'ALLOWED'
  | 'ERROR_FAIL_OPEN';

export interface VpnManualBlockEntry {
  ip: string;
  reason: string;
  addedBy?: string;
  createdAt: string;
}

export interface VpnProtectionPublicConfig {
  enabled: boolean;
  blockVpn: boolean;
  blockProxy: boolean;
  blockTor: boolean;
  blockDatacenter: boolean;
  blockAnonymizer: boolean;
  provider: VpnDetectionProvider;
  hasApiKey: boolean;
  apiKeyLast4: string | null;
  apiKeySource: 'encrypted_db' | 'env' | 'none';
  timeoutMs: number;
  cacheTtlSeconds: number;
  maxVpnStrikes: number;
  strikeCooldownMinutes: number;
  whitelistedIps: string[];
  manualBlockedIps: VpnManualBlockEntry[];
  updatedAt: string;
}

export interface VpnStrikeLogItem {
  id: string;
  strikeNumber: number;
  reason: VpnReasonCode;
  detail: string;
  ipMasked: string;
  provider: string;
  eventSource?: 'login' | 'request';
  path?: string;
  method?: string;
  createdAt: string;
}

export interface AccountVpnSecurityRecord {
  userId: string;
  email: string;
  username: string;
  strikes: number;
  lastStrikeAt: string | null;
  lastStrikeIpMasked: string | null;
  lastStrikeReason: VpnReasonCode | null;
  warningPendingAck: boolean;
  warningShownCount: number;
  banned: boolean;
  banReason: string | null;
  bannedAt: string | null;
  bannedBy: 'auto_vpn' | 'admin' | null;
  unbannedAt: string | null;
  unbannedBy: string | null;
  strikeHistory: VpnStrikeLogItem[];
  updatedAt: string;
}

export interface VpnStrikeOutcome {
  action: 'exempt_admin' | 'ignored_unconfirmed' | 'deduplicated' | 'logged' | 'warning' | 'banned';
  strikes: number;
  maxStrikes: number;
  warning: boolean;
  banned: boolean;
  banReason?: string | null;
  bannedAt?: string | null;
  deduplicated?: boolean;
}

export interface VpnDetectionLogEntry {
  id: string;
  ip: string;
  ipMasked: string;
  blocked: boolean;
  reason: VpnReasonCode;
  detail: string;
  provider: string;
  country?: string | null;
  asn?: string | null;
  org?: string | null;
  path?: string;
  method?: string;
  cached?: boolean;
  createdAt: string;
}

export interface VpnProtectionStats {
  totalChecks: number;
  totalBlocked: number;
  vpnBlocked: number;
  proxyBlocked: number;
  torBlocked: number;
  datacenterBlocked: number;
  anonymizerBlocked: number;
  manualBlocked: number;
  allowedCount: number;
  whitelistedCount: number;
  cacheHits: number;
  apiErrors: number;
}

export interface VpnCheckResult {
  ip: string;
  blocked: boolean;
  reason: VpnReasonCode;
  detail: string;
  provider: string;
  country?: string | null;
  asn?: string | null;
  org?: string | null;
  cached: boolean;
  failOpen?: boolean;
  verified?: boolean;
  uncertain?: boolean;
  trustLevel?: 'verified' | 'unconfirmed' | 'blocked';
  recheckAfterMs?: number;
  checkedAt: string;
}

export interface VpnProtectionOverview {
  config: VpnProtectionPublicConfig;
  stats: VpnProtectionStats;
  recentLogs: VpnDetectionLogEntry[];
  cacheSize: number;
  envApiKeyConfigured: boolean;
  trustedProxyHops: number;
  bannedUsersCount: number;
  flaggedUsersCount: number;
}

export interface SystemSettings {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  registrationEnabled: boolean;
  freeFireEnabled: boolean;
  pubgEnabled: boolean;
  checkerEnabled: boolean;
  dnaEnabled: boolean;
  aiEnabled: boolean;
  complaintsEnabled: boolean;
  musicEnabled: boolean;
  defaultMusicTrack: MusicTrackId;
  defaultMusicVolume: number;
  // Central Admin Settings (persisted to Supabase app_settings.system_settings)
  siteName?: string;
  siteTagline?: string;
  defaultLanguage?: 'ar' | 'en' | 'fr';
  defaultTheme?: 'dark' | 'light';
  freeFireTimeoutMs?: number;
  freeFireCacheTtlSeconds?: number;
  freeFireRateLimitPerMin?: number;
  pubgTimeoutMs?: number;
  pubgCacheTtlSeconds?: number;
  pubgRateLimitPerMin?: number;
  globalApiTimeoutMs?: number;
  providerFailoverEnabled?: boolean;
  providerCircuitThreshold?: number;
  maxConcurrentChecks?: number;
  cacheEnabled?: boolean;
  lazyLoadAdminPanels?: boolean;
  reducedMotionDefault?: boolean;
  aiMaxTokens?: number;
  aiTimeoutMs?: number;
  updatedAt?: string;
}

export type FeatureFlagId =
  | 'freefire_ui'
  | 'pubg_ui'
  | 'freefire_checker'
  | 'pubg_checker'
  | 'freefire_likes'
  | 'dna_card'
  | 'gallery'
  | 'ai_assistant'
  | 'complaints';

export type FeatureFlagCategory = 'interface' | 'checker' | 'service' | 'community';

export type FeatureFlagStatus = 'active' | 'disabled' | 'testing';

export interface FeatureFlagConfig {
  id: string;
  label: string;
  description: string;
  category: FeatureFlagCategory;
  status?: FeatureFlagStatus;
  enabled: boolean;
  alertTitle: string;
  alertMessage: string;
  updatedAt: string;
  updatedBy?: string | null;
}

export type FeatureFlagsMap = Record<string, FeatureFlagConfig>;

export interface PublicContentPayload {
  gallery: GalleryMediaItem[];
  faqs: CmsFaqItem[];
  avatarPresets?: AvatarPresetItem[];
  bannerPresets?: BannerPresetItem[];
  profileSettings?: ProfileSystemSettings;
  websiteContent: WebsiteContentConfig;
  verification: HumanVerificationSettings;
  system: SystemSettings;
  featureFlags?: FeatureFlagsMap;
}

export interface PublicAppConfig {
  platformMode: 'dual_checker' | 'account_checker';
  turnstileMode: 'cloudflare';
  turnstileSiteKey: string | null;
  turnstileConfigured?: boolean;
  turnstileTestKeyDetected?: boolean;
  supabaseEnabled: boolean;
  freeFireApiConfigured: boolean;
  activeProviderName?: string;
  activeCheckerRegions?: ApiRegionCode[];
  googleOAuthConfigured: boolean;
  tiktokOAuthConfigured: boolean;
  aiAssistantConfigured: boolean;
  humanVerificationEnabled?: boolean;
  maintenanceMode?: boolean;
  firebaseAuthEnabled?: boolean;
  firebaseProjectId?: string | null;
  pushNotificationsEnabled?: boolean;
  pushVapidConfigured?: boolean;
  pubgApiConfigured?: boolean;
  pubgActiveProviderName?: string | null;
  pubgSupportedRegions?: string[];
  freeFireEnabled: boolean;
  pubgEnabled: boolean;
  dnaEnabled: boolean;
  aiEnabled: boolean;
  complaintsEnabled: boolean;
  musicEnabled: boolean;
  defaultMusicTrack?: MusicTrackId;
  defaultMusicVolume?: number;
  likesApiConfigured?: boolean;
  likesProviderName?: string | null;
  likesSupportedRegions?: ApiRegionCode[];
  likesSupportedCounts?: FreeFireLikesCount[];
  featureFlags?: FeatureFlagsMap;
}

export type KryptonChallengeType =
  | 'image_select'
  | 'color_match'
  | 'size_order'
  | 'pattern_sequence'
  | 'math';

export type ChallengeShape = 'circle' | 'square' | 'triangle' | 'diamond' | 'star';
export type ChallengeIcon = 'gem' | 'shield' | 'flame' | 'zap' | 'crosshair' | 'crown';
export type ChallengeImageKind =
  | 'diamond'
  | 'car'
  | 'shield'
  | 'flame'
  | 'crown'
  | 'parachute';

export interface KryptonChallengeOption {
  id: string;
  label?: string;
  labels?: { ar: string; en: string; fr: string };
  shape?: ChallengeShape;
  color?: string;
  icon?: ChallengeIcon;
  imageKind?: ChallengeImageKind;
  sizePx?: number;
}

export interface ChallengeSequenceToken {
  shape?: ChallengeShape;
  color?: string;
  icon?: ChallengeIcon;
  label?: string;
  isPlaceholder?: boolean;
}

export interface HumanChallenge {
  challengeId: string;
  challengeKey: string;
  type: KryptonChallengeType;
  title: string;
  prompt: string;
  instruction: {
    ar: string;
    en: string;
    fr: string;
  };
  expiresAt: string;
  expiresInSeconds: number;
  maxAttempts: number;
  multiSelect?: boolean;
  orderMode?: 'smallest_to_largest';
  target?: {
    shape?: ChallengeShape;
    color?: string;
    icon?: ChallengeIcon;
    imageKind?: ChallengeImageKind;
    label?: string;
    labels?: { ar: string; en: string; fr: string };
  };
  sequence?: Array<string | ChallengeSequenceToken>;
  options: KryptonChallengeOption[];
}

export type ServiceLiveState = 'ONLINE' | 'DEGRADED' | 'OFFLINE' | 'CHECKING';

export interface ServiceStatusNode {
  id: 'backend' | 'database' | 'auraffx' | 'mobileverso' | 'nexff' | 'pubg';
  name: string;
  role: 'core' | 'primary' | 'supplementary';
  status: ServiceLiveState;
  enabled: boolean;
  configured: boolean;
  endpointLabel?: string;
  latencyMs: number | null;
  httpStatus: number | null;
  healthHttpStatus?: number | null;
  healthStatus?: 'ok' | 'error' | 'untested';
  lookupStatus?: 'ok' | 'timeout' | 'error' | 'blocked' | 'untested';
  lastCheckedAt: string;
  lastConnectedAt: string | null;
  reason: string | null;
  cooldownUntil?: string | null;
  cacheHit?: boolean;
}

export interface AdminSystemStatusReport {
  checkedAt: string;
  cacheHit: boolean;
  uptimeSeconds: number;
  overallPrimaryState: ServiceLiveState;
  backend: ServiceStatusNode;
  database: ServiceStatusNode;
  primaryProvider: ServiceStatusNode;
  supplementaryProviders: ServiceStatusNode[];
  pubgProvider: ServiceStatusNode;
}

export interface AdminOverviewData {
  stats: {
    totalAccountChecks: number;
    successfulAccountChecks: number;
    failedAccountChecks: number;
    totalPubgChecks: number;
    successfulPubgChecks: number;
    failedPubgChecks: number;
    totalDnaCards: number;
    openComplaints: number;
    totalUsers: number;
    activeUsers: number;
    verifiedUsers: number;
    newRegistrations24h: number;
    newRegistrations7d: number;
    aiConversationsCount: number;
    aiRequestsTotal: number;
    providerAvailable: boolean;
    pubgProviderAvailable: boolean;
    successRate: number;
    avgResponseTimeMs: number;
  };
  charts: Record<AnalyticsTimeframe, AnalyticsSeriesPoint[]>;
  recentChecks: AccountCheckLog[];
  pubgChecks: PubgCheckLog[];
  dnaCards: DnaCardRecord[];
  complaints: Complaint[];
  aiConversations: AiConversationRecord[];
  aiSettings: AiSystemSettings;
  aiIntegrations?: AiIntegrationsOverview;
  apiProvider?: ApiProviderPublicConfig;
  pubgProvider?: PubgApiProviderPublicConfig | null;
  systemSettings?: SystemSettings;
  supabaseConnected: boolean;
  recentUsers: AdminUserSummary[];
  recentAuditLogs: AdminAuditLog[];
  liveStatus?: AdminSystemStatusReport;
  systemHealth: {
    freeFireApi: 'healthy' | 'degraded' | 'untested' | 'unconfigured' | 'error';
    pubgApi: 'healthy' | 'degraded' | 'untested' | 'unconfigured' | 'error';
    supabase: 'healthy' | 'unconfigured' | 'error';
    resendMail: 'healthy' | 'unconfigured';
    aiAssistant: 'healthy' | 'unconfigured';
    humanVerification: 'active' | 'disabled';
  };
}

// ==================================================
// PUBG MOBILE ACCOUNT CHECKER & INDEPENDENT PROVIDERS
// ==================================================

export type PubgRegionCode =
  | 'AUTO'
  | 'GLOBAL'
  | 'ME'
  | 'EU'
  | 'ASIA'
  | 'NA'
  | 'KRJP'
  | 'SA'
  | 'TW'
  | 'VN';

export const PUBG_SUPPORTED_REGIONS: { code: PubgRegionCode; label: string }[] = [
  { code: 'AUTO', label: 'AUTO — Auto Detect' },
  { code: 'GLOBAL', label: 'GLOBAL — Global Server' },
  { code: 'ME', label: 'ME — Middle East' },
  { code: 'EU', label: 'EU — Europe' },
  { code: 'ASIA', label: 'ASIA — Asia' },
  { code: 'NA', label: 'NA — North America' },
  { code: 'KRJP', label: 'KRJP — Korea / Japan' },
  { code: 'SA', label: 'SA — South America' },
  { code: 'TW', label: 'TW — Taiwan' },
  { code: 'VN', label: 'VN — Vietnam' },
];

export interface PubgClanInfo {
  id?: string;
  name?: string;
  tag?: string;
  level?: number;
  role?: string;
}

export interface PubgStatistics {
  matches?: number;
  wins?: number;
  kills?: number;
  kd?: number;
  kdRatio?: number;
  winRate?: number;
  headshotRate?: number;
  top10?: number;
  damageAvg?: number;
  avgDamage?: number;
}

export interface PubgAccountProfile {
  game: 'pubg';
  uid: string;
  playerId?: string;
  nickname?: string;
  level?: number;
  rank?: string;
  rankingPoints?: number;
  region?: string;
  clan?: PubgClanInfo;
  statistics?: PubgStatistics;
  avatarUrl?: string;
  providerName: string;
  cached: boolean;
  dataSource: 'live-api';
  checkedAt: string;
  confidenceScore?: number;
  confidenceLevel?: 'high' | 'medium' | 'low';
  providersMatchedCount?: number;
  isPartial?: boolean;
  fieldSources?: Record<string, ProviderFieldSource>;
}

export interface PubgResponseMapping {
  rootDataPath?: string;
  nicknamePath: string;
  uidPath?: string;
  playerIdPath?: string;
  levelPath?: string;
  rankPath?: string;
  rankingPointsPath?: string;
  regionPath?: string;
  clanIdPath?: string;
  clanNamePath?: string;
  clanTagPath?: string;
  clanLevelPath?: string;
  clanRolePath?: string;
  matchesPath?: string;
  winsPath?: string;
  killsPath?: string;
  kdPath?: string;
  kdRatioPath?: string;
  winRatePath?: string;
  headshotRatePath?: string;
  top10Path?: string;
  damageAvgPath?: string;
  avgDamagePath?: string;
  avatarUrlPath?: string;
}

export interface PubgRequestParamsConfig {
  uidParam: string;
  regionParam?: string;
  extraParams?: Record<string, string>;
}

export interface PubgApiProviderPublicConfig {
  id: string;
  game: 'pubg';
  name: string;
  baseUrl: string;
  endpoint: string;
  status: ApiProviderStatus;
  enabled: boolean;
  httpMethod: ApiHttpMethod;
  authType: ApiAuthType;
  authParamName?: string;
  headers: Record<string, string>;
  requestParams: PubgRequestParamsConfig;
  responseMapping: PubgResponseMapping;
  testUid?: string;
  hasApiKey: boolean;
  apiKeyLast4?: string | null;
  apiKeyUpdatedAt?: string | null;
  supportedRegions: PubgRegionCode[];
  timeoutMs: number;
  cacheTtlSeconds: number;
  rateLimitPerMinute: number;
  lastStatus: 'untested' | 'ok' | 'degraded' | 'error';
  lastError: string | null;
  lastTestedAt: string | null;
  lastSuccessAt?: string | null;
  lastHttpStatus?: number | null;
  lastContentType?: string | null;
  lastDiagnosticDetail?: string | null;
  requestsTotal?: number;
  errorsTotal?: number;
  successCount?: number;
  failedCount?: number;
  matchedCount?: number;
  lastLatencyMs?: number | null;
  avgLatencyMs?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface PubgProviderDiagnosticsResult {
  ok: boolean;
  status: 'ok' | 'error';
  statusLabel: string;
  httpStatus: number;
  contentType: string;
  latencyMs: number;
  endpointTested?: string;
  message: string;
  diagnosticDetail?: string | null;
  validatedFields?: string[];
  sampleMappedFields?: Record<string, string | number | null>;
  testedAt?: string;
}

export interface PubgProviderChangeLogEntry {
  id: string;
  game: 'pubg';
  action:
    | 'PUBG_PROVIDER_CREATED'
    | 'PUBG_PROVIDER_UPDATED'
    | 'PUBG_PROVIDER_TESTED'
    | 'PUBG_PROVIDER_ACTIVATED'
    | 'PUBG_PROVIDER_DISABLED'
    | 'PUBG_PROVIDER_ENABLED'
    | 'PUBG_PROVIDER_DELETED';
  providerId: string;
  providerName: string;
  actorEmail: string;
  details: string;
  httpStatus?: number | null;
  latencyMs?: number | null;
  ok?: boolean;
  createdAt: string;
}

export interface PubgProvidersOverview {
  game: 'pubg';
  aggregationMode?: 'parallel_aggregate';
  activeProviderId?: string | null;
  providers: PubgApiProviderPublicConfig[];
  changeLogs: PubgProviderChangeLogEntry[];
  encryptionConfigured: boolean;
  encryptionSource: 'provider_env' | 'session_fallback' | 'ephemeral';
}

export interface PubgCheckLog {
  id: string;
  game: 'pubg';
  providerId?: string | null;
  providerName?: string | null;
  userId?: string | null;
  uid: string;
  region: string;
  nickname: string;
  level: number;
  rank?: string;
  success: boolean;
  errorMessage?: string;
  checkedAt: string;
}

// ==================================================
// FREE FIRE LIKES SERVICE TYPES
// ==================================================

export type FreeFireLikesCount = 25 | 50 | 100;

export interface FreeFireLikesRequestParamsConfig {
  uidParam: string;
  countParam: string;
  regionParam?: string;
  extraParams?: Record<string, string>;
}

export interface FreeFireLikesResponseMapping {
  rootDataPath?: string;
  successPath?: string;
  nicknamePath?: string;
  uidPath?: string;
  regionPath?: string;
  likesBeforePath?: string;
  likesAfterPath?: string;
  likesAddedPath?: string;
  statusPath?: string;
  messagePath?: string;
}

export interface FreeFireLikesProviderPublicConfig {
  enabled: boolean;
  name: string;
  baseUrl: string;
  endpoint: string;
  httpMethod: ApiHttpMethod;
  authType: ApiAuthType;
  authParamName?: string;
  headers: Record<string, string>;
  requestParams: FreeFireLikesRequestParamsConfig;
  responseMapping: FreeFireLikesResponseMapping;
  supportedRegions: ApiRegionCode[];
  timeoutMs: number;
  hasApiKey: boolean;
  apiKeyLast4?: string | null;
  apiKeyUpdatedAt?: string | null;
  source: 'env' | 'encrypted_db' | 'none';
  lastStatus: 'untested' | 'ok' | 'error';
  lastError: string | null;
  lastTestedAt: string | null;
  lastHttpStatus?: number | null;
  lastLatencyMs?: number | null;
  requestsTotal?: number;
  successCount?: number;
  failedCount?: number;
  updatedAt?: string;
}

export interface FreeFireLikesOrderResult {
  id: string;
  uid: string;
  nickname?: string | null;
  region: string;
  countRequested: FreeFireLikesCount;
  likesBefore?: number | null;
  likesAfter?: number | null;
  likesAdded: number;
  status: 'success';
  message: string;
  providerName: string;
  httpStatus: number;
  latencyMs: number;
  deduplicated?: boolean;
  processedAt: string;
}

export interface FreeFireLikesLog {
  id: string;
  userId?: string | null;
  uid: string;
  region: string;
  countRequested: FreeFireLikesCount;
  nickname?: string | null;
  likesBefore?: number | null;
  likesAfter?: number | null;
  likesAdded?: number | null;
  success: boolean;
  errorMessage?: string;
  providerName?: string;
  latencyMs?: number | null;
  createdAt: string;
}

export interface FreeFireLikesTestResult {
  ok: boolean;
  status: 'ok' | 'error';
  httpStatus: number;
  contentType: string;
  latencyMs: number;
  message: string;
  sample?: Record<string, unknown>;
  testedAt: string;
}

export interface FreeFireLikesProviderEntry extends FreeFireLikesProviderPublicConfig {
  id: string;
  lastResponseSummary?: string | null;
  createdAt?: string;
}

export interface FreeFireLikesProvidersOverview {
  providers: FreeFireLikesProviderEntry[];
  logs: FreeFireLikesLog[];
  encryptionConfigured: boolean;
  encryptionSource: 'provider_env' | 'session_fallback' | 'ephemeral';
}

// ==================================================
// KRYPTON FF PUSH NOTIFICATIONS (MANUAL ADMIN FCM)
// ==================================================

export type PushTemplateId =
  | 'krypton_update'
  | 'krypton_maintenance'
  | 'service_restored'
  | 'krypton_news'
  | 'custom_admin';

export interface PushDevicePublicRecord {
  id: string;
  userId: string;
  tokenPreview: string;
  platform: string;
  browser: string;
  isActive: boolean;
  lastFailureReason?: string | null;
  createdAt: string;
  updatedAt: string;
  lastSeenAt: string;
}

export interface PushCampaignRecord {
  id: string;
  campaignKey: string;
  templateId: PushTemplateId;
  title: string;
  body: string;
  imageUrl?: string | null;
  clickUrl?: string | null;
  mode: 'broadcast' | 'test_device' | 'retry';
  sentByEmail: string;
  targetedCount: number;
  successCount: number;
  failureCount: number;
  invalidatedCount: number;
  failedSubscriptionIds?: string[];
  status: 'sent' | 'partial' | 'failed';
  errorSummary?: string | null;
  createdAt: string;
}

export interface PushOverviewResponse {
  stats: {
    totalDevices: number;
    uniqueUsers: number;
    activeDevices: number;
    inactiveDevices: number;
    invalidTokensCount: number;
    campaignsSent: number;
  };
  lastSent: PushCampaignRecord | null;
  history: PushCampaignRecord[];
  configStatus: {
    vapidConfigured: boolean;
    fcmServerConfigured: boolean;
    messagingProjectId: string | null;
  };
}

export interface PublicPushConfig {
  vapidPublicKey: string | null;
  vapidConfigured: boolean;
  fcmServerConfigured: boolean;
  projectId: string | null;
}

// ==================================================
// KRYPTON DEVELOPER API LAB / GATEWAY TYPES
// ==================================================

export type GatewayScope =
  | 'lookup'
  | 'stats'
  | 'like'
  | 'banner'
  | 'pubg'
  | 'freefire:read'
  | 'pubg:read'
  | 'stats:read';

export type GatewayRateLimitWindow = 'minute' | 'hour' | 'day';

export type GatewayKeyStatus = 'active' | 'disabled' | 'revoked' | 'expired';

export interface GatewayKeyRow {
  id: string;
  name: string;
  description?: string;
  keyPrefix: string;
  scopes: GatewayScope[];
  rateLimit?: number; // 0 = unlimited
  rateLimitWindow?: GatewayRateLimitWindow;
  rateLimitPerMinute: number;
  rateLimitUsed?: number;
  rateLimitRemaining?: number;
  rateLimitResetAt?: string | null;
  todayRequests?: number;
  enabled: boolean;
  status: GatewayKeyStatus;
  expiresAt?: string | null;
  revokedAt?: string | null;
  createdAt: string;
  createdBy?: string | null;
  lastUsedAt: string | null;
  totalRequests: number;
  successCount: number;
  failureCount: number;
  avgLatencyMs: number;
}

export interface GatewayRequestLogRow {
  id: string;
  keyId?: string;
  keyPrefix: string;
  endpoint: string;
  method: string;
  status: number;
  success: boolean;
  latencyMs: number;
  errorCode?: string;
  timestamp: string;
}

export interface GatewayDocumentationResponseExample {
  path: string;
  status: number;
  body: Record<string, unknown>;
}

export interface GatewayAnalyticsPayload {
  summary: {
    totalKeys: number;
    activeKeys: number;
    disabledKeys: number;
    revokedKeys: number;
    expiredKeys?: number;
    totalRequests: number;
    totalSuccess: number;
    totalFailures: number;
    successRate: number;
    avgLatencyMs: number;
  };
  keys: GatewayKeyRow[];
  recentLogs: GatewayRequestLogRow[];
  documentation: {
    authHeader: string;
    baseUrl?: string;
    endpoints: Array<{
      method: string;
      path: string;
      scope: string;
      params: string;
      example: string;
    }>;
    errorCodes: Array<{ code: string; status: number; desc: string }>;
    responseExamples?: GatewayDocumentationResponseExample[];
  };
}

export interface DeveloperPortalPayload {
  summary: {
    totalKeys: number;
    activeKeys: number;
    disabledKeys: number;
    revokedKeys: number;
    expiredKeys: number;
    totalRequests: number;
    requestsToday: number;
    currentMinuteUsed: number;
    currentMinuteLimit: number;
    currentMinuteRemaining: number;
    totalSuccess: number;
    totalFailures: number;
    successRate: number;
    avgLatencyMs: number;
  };
  limits: {
    maxKeysPerUser: number;
    maxRateLimitPerMinute: number;
    allowedScopes: GatewayScope[];
  };
  serviceHealth?: {
    freefire: 'operational' | 'degraded';
    pubg: 'operational' | 'provider_unavailable';
    pubgNote?: string;
  };
  storage?: {
    mode: 'supabase_pg' | 'supabase_settings' | 'local_json' | 'memory_only';
    persistent: boolean;
    supabaseConfigured: boolean;
    pgTablesActive: boolean;
    localFileFallback: boolean;
    pepperConfigured: boolean;
    hashingScheme: string;
  };
  keys: GatewayKeyRow[];
  recentLogs: GatewayRequestLogRow[];
  recentErrors: GatewayRequestLogRow[];
  documentation: GatewayAnalyticsPayload['documentation'];
}

export interface GatewayKeyTestResult {
  ok: boolean;
  status: number;
  statusText: string;
  endpoint: string;
  latencyMs: number;
  headers: {
    limit: string | null;
    remaining: string | null;
    reset: string | null;
    retryAfter: string | null;
  };
  data: unknown;
  testedAt: string;
}



