import type { StoredApiProviderConfig } from '../store.ts';

/**
 * The 4 Official & Supported Free Fire API Providers in KRYPTON FF:
 *
 * 1. AuraFFX (DevYasinX) FF API (https://github.com/devyasinx/free-fire-uid-checker-api)
 *    - Render Base URL: https://auraffxserverinfocheckerapi.onrender.com
 *    - Verified endpoint: GET /api/player?uid={uid}
 *    - Health endpoint: GET /health
 *
 * 2. NFTOKEN
 *    - Official Base URL: https://api2.nftoken.info
 *    - Verified endpoint: GET /player-info?uid={uid}&region={IND|BD}
 *    - Native provider adapter with direct binary image streaming & account parsing
 *
 * 3. mobileVerso
 *    - Official Base URL: https://mobileverso.com.br
 *    - Verified endpoint: GET /en/freefire/player/{uid}
 *    - Comprehensive parser for full profile stats, items, emotes, badges, and exact dates
 *
 * 4. Supplementary Provider (NexFF)
 *    - Official Base URL: https://nexff.vercel.app
 *    - Verified endpoint: GET /api/freefire/get?uid={uid}
 *    - Specialized in high-res outfit badges, weapon icons, and avatar banners
 */

export const AURAFFX_FF_PROVIDER_ID = 'auraffx-ff-api';
export const NFTOKEN_PROVIDER_ID = 'nftoken-native';
export const MOBILEVERSO_FF_PROVIDER_ID = 'mobileverso-provider';
export const SUPPLEMENTARY_FF_PROVIDER_ID = 'supplementary-provider';
export const FREEFIRE_PROFILE_API_PROVIDER_ID = 'freefire-profile-api';
export const INFOFF_PROVIDER_ID = 'infoff-provider';

// Allowed Free Fire provider IDs set for strict validation & cleanup
export const ALLOWED_FF_PROVIDER_IDS = new Set<string>([
  AURAFFX_FF_PROVIDER_ID,
  NFTOKEN_PROVIDER_ID,
  'nftoken-default',
  MOBILEVERSO_FF_PROVIDER_ID,
  'mobileverso-supplementary',
  SUPPLEMENTARY_FF_PROVIDER_ID,
  'nexff-supplementary',
  'nexff-default',
  FREEFIRE_PROFILE_API_PROVIDER_ID,
  INFOFF_PROVIDER_ID,
]);

// Explicitly purged legacy provider IDs
export const REMOVED_LEGACY_FF_PROVIDER_IDS = new Set<string>([
  'gameskinbo-ff-api',
  'ansh-ff-api',
  'jinix6-free-ff-api',
  'freefire-community-api',
]);

export function getAuraFfProviderPreset(): Partial<StoredApiProviderConfig> {
  const envBase = process.env.AURAFFX_FF_API_BASE_URL?.trim();
  const baseUrl =
    envBase && /^https:\/\//i.test(envBase)
      ? envBase.replace(/\/+$/, '')
      : 'https://auraffxserverinfocheckerapi.onrender.com';
  const now = new Date().toISOString();

  return {
    id: AURAFFX_FF_PROVIDER_ID,
    isDefault: true,
    providerType: 'custom_json',
    name: 'AuraFFX (DevYasinX) FF API',
    baseUrl,
    endpoint: '/api/player',
    status: 'active',
    enabled: true,
    httpMethod: 'GET',
    authType: 'none',
    authParamName: '',
    headers: {},
    requestParams: {
      uidParam: 'uid',
      regionParam: '',
      extraParams: {},
    },
    responseMapping: {
      rootDataPath: '',
      nicknamePath: 'name',
      uidPath: 'uid',
      levelPath: 'level',
      likesPath: 'likes',
      regionPath: 'region',
      rankPath: 'br_rank',
      maxRankPath: 'br_max_rank',
      rankingPointsPath: 'br_rank_point',
      csRankPath: 'cs_rank',
      csMaxRankPath: 'cs_max_rank',
      csPointsPath: 'cs_points',
      guildNamePath: 'guild_name',
      guildIdPath: 'guild_id',
      guildLevelPath: 'guild_level',
      guildMembersPath: 'guild_members',
      banStatusPath: '',
      avatarUrlPath: '',
      bannerUrlPath: '',
      signaturePath: 'signature',
      createdAtPath: 'created_at',
      lastLoginAtPath: 'last_login',
      creditScorePath: 'credit_score',
    },
    testUid: '1633864660',
    supportedRegions: ['AUTO', 'IND', 'BD', 'ME', 'BR', 'SG', 'ID', 'TH', 'EU'],
    timeoutMs: 8000,
    retryCount: 1,
    cacheTtlSeconds: 300,
    rateLimitPerMinute: 20,
    lastStatus: 'untested',
    capabilities: ['playerInfo', 'multiRegion', 'keyless'],
    priority: 1,
    createdAt: now,
    updatedAt: now,
  };
}

export function getNftokenProviderPreset(
  seedProvider?: Partial<StoredApiProviderConfig>
): Partial<StoredApiProviderConfig> {
  const envBase = process.env.NFTOKEN_BASE_URL?.trim();
  const baseUrl =
    seedProvider?.baseUrl ||
    (envBase && /^https:\/\//i.test(envBase)
      ? envBase.replace(/\/+$/, '')
      : 'https://api2.nftoken.info');
  const now = new Date().toISOString();

  return {
    id: NFTOKEN_PROVIDER_ID,
    isDefault: false,
    providerType: 'nftoken',
    name: 'NFTOKEN',
    baseUrl,
    endpoint: '/player-info',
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
    testUid: '338277714',
    supportedRegions: ['AUTO', 'IND', 'BD'],
    timeoutMs: 8000,
    retryCount: 1,
    cacheTtlSeconds: 300,
    rateLimitPerMinute: 60,
    lastStatus: 'untested',
    capabilities: ['playerInfo', 'bannerImage', 'avatarImage', 'keyless'],
    priority: 2,
    createdAt: now,
    updatedAt: now,
  };
}

export function getMobileVersoProviderPreset(): Partial<StoredApiProviderConfig> {
  const envBase = process.env.MOBILEVERSO_FF_API_BASE_URL?.trim();
  const baseUrl =
    envBase && /^https:\/\//i.test(envBase)
      ? envBase.replace(/\/+$/, '')
      : 'https://mobileverso.com.br';
  const now = new Date().toISOString();

  return {
    id: MOBILEVERSO_FF_PROVIDER_ID,
    isDefault: false,
    providerType: 'mobileverso',
    name: 'mobileVerso',
    baseUrl,
    endpoint: '/en/freefire/player/{uid}',
    status: 'active',
    enabled: true,
    httpMethod: 'GET',
    authType: 'none',
    authParamName: '',
    headers: {},
    requestParams: {
      uidParam: 'uid',
      regionParam: '',
      extraParams: {},
    },
    testUid: '1633864660',
    supportedRegions: ['AUTO', 'BR', 'ME', 'IND', 'EU', 'SG', 'ID', 'TH'],
    timeoutMs: 8000,
    retryCount: 1,
    cacheTtlSeconds: 300,
    rateLimitPerMinute: 30,
    lastStatus: 'untested',
    capabilities: ['playerInfo', 'bannerImage', 'avatarImage', 'multiRegion', 'keyless'],
    priority: 3,
    createdAt: now,
    updatedAt: now,
  };
}

export function getSupplementaryProviderPreset(): Partial<StoredApiProviderConfig> {
  const envBase =
    process.env.NEXFF_BASE_URL?.trim() ||
    process.env.SUPPLEMENTARY_FF_API_BASE_URL?.trim();
  const baseUrl =
    envBase && /^https:\/\//i.test(envBase)
      ? envBase.replace(/\/+$/, '')
      : 'https://nexff.vercel.app';
  const now = new Date().toISOString();

  return {
    id: SUPPLEMENTARY_FF_PROVIDER_ID,
    isDefault: false,
    providerType: 'supplementary',
    name: 'Supplementary Provider',
    baseUrl,
    endpoint: '/api/freefire/get',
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
    testUid: '1633864660',
    supportedRegions: ['AUTO', 'ME', 'IND', 'BD', 'BR', 'SG', 'ID', 'TH', 'EU'],
    timeoutMs: 8000,
    retryCount: 1,
    cacheTtlSeconds: 300,
    rateLimitPerMinute: 30,
    lastStatus: 'untested',
    capabilities: ['playerInfo', 'bannerImage', 'avatarImage', 'multiRegion', 'customJson'],
    priority: 4,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Official FreeFire Profile API preset based on https://github.com/itsgoharrehman/freefire-like-api
 * Strictly limited to profile lookup ONLY (GET /api/v1/profile).
 * Automated likes (/api/v1/like), guest token capture, and cron refresh endpoints are intentionally excluded.
 * Remains disabled by default until configured with a valid deployed Base URL + API key and verified via Admin Test.
 */
export function getFreeFireProfileApiPreset(): Partial<StoredApiProviderConfig> {
  const envBase = process.env.FREEFIRE_PROFILE_API_BASE_URL?.trim();
  const baseUrl =
    envBase && /^https:\/\//i.test(envBase)
      ? envBase.replace(/\/+$/, '')
      : 'https://freefire-profile-api.example.com';
  const now = new Date().toISOString();

  return {
    id: FREEFIRE_PROFILE_API_PROVIDER_ID,
    isDefault: false,
    providerType: 'custom_json',
    name: 'FreeFire Profile API',
    baseUrl,
    endpoint: '/api/v1/profile',
    status: 'disabled',
    enabled: false,
    httpMethod: 'GET',
    authType: 'header',
    authParamName: 'X-API-Key',
    apiKeyEnvVar: 'FREEFIRE_PROFILE_API_KEY',
    headers: {},
    requestParams: {
      uidParam: 'uid',
      regionParam: 'region',
      extraParams: {},
    },
    responseMapping: {
      rootDataPath: 'profile',
      uidPath: 'uid',
      nicknamePath: 'nickname',
      regionPath: 'region',
      levelPath: 'level',
      likesPath: 'likes',
    },
    testUid: '1633864660',
    supportedRegions: ['AUTO', 'ME', 'IND', 'BD', 'BR', 'SG', 'ID', 'TH', 'EU'],
    timeoutMs: 8000,
    retryCount: 1,
    cacheTtlSeconds: 300,
    rateLimitPerMinute: 30,
    lastStatus: 'untested',
    capabilities: ['playerInfo', 'multiRegion', 'customJson', 'profileOnly'],
    priority: 5,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * InfoFF preset (candidate reference: https://github.com/RamonMods/InfoFF).
 * Audit note: repository is not publicly indexed on GitHub and no live host/schema
 * was publicly verifiable at integration time. Disabled by default until an operator
 * supplies a verified HTTPS baseUrl (INFOFF_API_BASE_URL) & endpoint (INFOFF_API_ENDPOINT)
 * and passes live verification in Admin API Manager.
 * Never hardcoded as Primary; automated likes are strictly excluded.
 */
export function getInfoFfProviderPreset(): Partial<StoredApiProviderConfig> {
  const envBase = process.env.INFOFF_API_BASE_URL?.trim();
  const baseUrl =
    envBase && /^https:\/\//i.test(envBase)
      ? envBase.replace(/\/+$/, '')
      : '';
  const endpoint = process.env.INFOFF_API_ENDPOINT?.trim() || '/api/info';
  const now = new Date().toISOString();

  return {
    id: INFOFF_PROVIDER_ID,
    isDefault: false,
    providerType: 'custom_json',
    name: 'InfoFF (Configurable)',
    baseUrl,
    endpoint,
    status: 'disabled',
    enabled: false,
    httpMethod: 'GET',
    authType: 'none',
    authParamName: '',
    headers: {},
    requestParams: {
      uidParam: 'uid',
      regionParam: 'region',
      extraParams: {},
    },
    testUid: '1633864660',
    supportedRegions: ['AUTO', 'ME', 'IND', 'BD', 'BR', 'SG', 'ID', 'TH', 'EU'],
    timeoutMs: 8000,
    retryCount: 1,
    cacheTtlSeconds: 300,
    rateLimitPerMinute: 30,
    lastStatus: 'untested',
    capabilities: ['playerInfo', 'multiRegion', 'customJson'],
    priority: 6,
    createdAt: now,
    updatedAt: now,
  };
}
