import type { StoredApiProviderConfig } from '../store.ts';

/**
 * Verified Free Fire external API adapters based on real repository inspection & live endpoint checks:
 *
 * 1. devyasinx/free-fire-uid-checker-api (https://github.com/devyasinx/free-fire-uid-checker-api)
 *    - Documented Render base URL: https://auraffxserverinfocheckerapi.onrender.com (override via AURAFFX_FF_API_BASE_URL)
 *    - Verified endpoint: GET /api/player?uid={uid}
 *    - Health endpoint: GET /health
 *    - Live verified (2026-12-18): Returned real player profiles across ME (608823917, 320653047, 437144862, 15441490),
 *      IND (1633864660), BD (2579249340, 949587293, 3514787412), BR (3049658523), VN (338277714).
 *
 * 2. GameSkinbo Web Checker (https://gameskinbo.com/free_fire_id_checker, documented in Orvex-Research/api.info.freefire)
 *    - Documented base URL: https://gameskinbo.com (override via GAMESKINBO_FF_API_BASE_URL)
 *    - Verified handshake: GET /api/csrf-token -> POST /api/ff_id_checker/session -> POST /api/ff_id_checker
 *    - Live verified (2026-12-18): Returned real player profiles across ME (437144862), IND (1633864660, 2000000001),
 *      BD (2579249340), BR (3049658523). Keyless, ~5 req/min rate limit per IP.
 *
 * 3. Ansh-Zubair/ansh-ff-api (https://github.com/Ansh-Zubair/ansh-ff-api)
 *    - Documented Vercel base URL: https://ansh-ff-api.vercel.app (override via ANSH_FF_API_BASE_URL)
 *    - Verified endpoint: GET /info?uid={uid}&region={region}
 *    - Notes: Public deployment currently has accounts: 0 (HTTP 503 "No accounts"); retained for self-hosted overrides.
 *
 * 4. jinix6/free-ff-api (https://github.com/jinix6/free-ff-api, source: 0xMe/FreeFire-Api)
 *    - Documented Render base URL: https://free-ff-api-src-5plp.onrender.com (override via FREE_FF_API_BASE_URL)
 *    - Verified endpoint: GET /api/v1/account?region={region}&uid={uid}
 *    - Notes: Public Render instance currently returns 404 no-server; retained for self-hosted overrides.
 */

export const AURAFFX_FF_PROVIDER_ID = 'auraffx-ff-api';
export const GAMESKINBO_FF_PROVIDER_ID = 'gameskinbo-ff-api';
export const FREEFIRE_COMMUNITY_PROVIDER_ID = 'freefire-community-api';
export const ANSH_FF_PROVIDER_ID = 'ansh-ff-api';
export const JINIX6_FF_PROVIDER_ID = 'jinix6-free-ff-api';

/**
 * 5. Free Fire Community Official ID Checker (https://developers.freefirecommunity.com/ar/id-checker)
 *    - Verified endpoint: GET https://developers.freefirecommunity.com/api/v1/info?region={region}&uid={uid}
 *    - Authentication: Header `x-api-key: ffc_...` (requires paid/developer API key; set via Admin Panel or FREEFIRE_COMMUNITY_API_KEY)
 *    - Edge firewall requirement: Custom User-Agent >= 10 chars without curl/python/axios/node-fetch/postman/bot substrings
 *    - Live verified (2026-12-29): Returns HTTP 401 AUTH_001 JSON when no key is supplied — confirms live endpoint.
 */
export function getFreeFireCommunityProviderPreset(): Partial<StoredApiProviderConfig> {
  const envBase = process.env.FREEFIRE_COMMUNITY_API_BASE_URL?.trim();
  const baseUrl =
    envBase && /^https:\/\//i.test(envBase)
      ? envBase.replace(/\/+$/, '')
      : 'https://developers.freefirecommunity.com';
  const envKey = process.env.FREEFIRE_COMMUNITY_API_KEY?.trim() || '';
  const hasEnvKey = envKey.length > 0;
  const now = new Date().toISOString();

  return {
    id: FREEFIRE_COMMUNITY_PROVIDER_ID,
    isDefault: false,
    providerType: 'custom_json',
    name: 'Free Fire Community ID Checker (Official API Key)',
    baseUrl,
    endpoint: '/api/v1/info',
    status: hasEnvKey ? 'active' : 'disabled',
    enabled: hasEnvKey,
    httpMethod: 'GET',
    authType: 'header',
    authParamName: 'x-api-key',
    apiKeyEnvVar: 'FREEFIRE_COMMUNITY_API_KEY',
    userAgent: 'KryptonFFPlatform/3.1 (+https://krypton-ff.vercel.app)',
    headers: {},
    requestParams: {
      uidParam: 'uid',
      regionParam: 'region',
      extraParams: {},
    },
    responseMapping: {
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
      avatarUrlPath: '',
      bannerUrlPath: '',
      signaturePath: 'socialInfo.signature',
      createdAtPath: 'basicInfo.createAt',
      lastLoginAtPath: 'basicInfo.lastLoginAt',
      creditScorePath: 'creditScoreInfo.creditScore',
    },
    testUid: '1633864660',
    supportedRegions: ['IND', 'SG', 'BR', 'ME', 'BD', 'ID', 'TH', 'EU'],
    timeoutMs: 8000,
    retryCount: 1,
    cacheTtlSeconds: 300,
    rateLimitPerMinute: 30,
    lastStatus: 'untested',
    lastError: hasEnvKey
      ? null
      : 'يتطلب مفتاح API رسمي (ffc_...) من https://developers.freefirecommunity.com/ar/id-checker',
    capabilities: ['playerInfo', 'multiRegion', 'customJson'],
    createdAt: now,
    updatedAt: now,
  };
}

export function getAuraFfProviderPreset(): Partial<StoredApiProviderConfig> {
  const envBase = process.env.AURAFFX_FF_API_BASE_URL?.trim();
  const baseUrl =
    envBase && /^https:\/\//i.test(envBase)
      ? envBase.replace(/\/+$/, '')
      : 'https://auraffxserverinfocheckerapi.onrender.com';
  const now = new Date().toISOString();

  return {
    id: AURAFFX_FF_PROVIDER_ID,
    isDefault: false,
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
    createdAt: now,
    updatedAt: now,
  };
}

export function getGameskinboFfProviderPreset(): Partial<StoredApiProviderConfig> {
  const envBase = process.env.GAMESKINBO_FF_API_BASE_URL?.trim();
  const baseUrl =
    envBase && /^https:\/\//i.test(envBase)
      ? envBase.replace(/\/+$/, '')
      : 'https://gameskinbo.com';
  const now = new Date().toISOString();

  return {
    id: GAMESKINBO_FF_PROVIDER_ID,
    isDefault: false,
    providerType: 'gameskinbo',
    name: 'GameSkinbo FF Checker',
    baseUrl,
    endpoint: '/api/ff_id_checker',
    status: 'active',
    enabled: true,
    httpMethod: 'POST',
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
    retryCount: 0,
    cacheTtlSeconds: 300,
    rateLimitPerMinute: 12,
    lastStatus: 'untested',
    capabilities: ['playerInfo', 'multiRegion', 'keyless'],
    createdAt: now,
    updatedAt: now,
  };
}

export function getAnshFfProviderPreset(): Partial<StoredApiProviderConfig> {
  const envBase = process.env.ANSH_FF_API_BASE_URL?.trim();
  const baseUrl =
    envBase && /^https:\/\//i.test(envBase)
      ? envBase.replace(/\/+$/, '')
      : 'https://ansh-ff-api.vercel.app';
  const now = new Date().toISOString();

  return {
    id: ANSH_FF_PROVIDER_ID,
    isDefault: false,
    providerType: 'custom_json',
    name: 'Ansh-Zubair FF API',
    baseUrl,
    endpoint: '/info',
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
    responseMapping: {
      rootDataPath: '',
      nicknamePath: 'nickname',
      uidPath: 'uid',
      levelPath: 'level',
      likesPath: 'likes',
      regionPath: 'region',
      rankPath: 'br_rank',
      maxRankPath: 'br_max_rank',
      rankingPointsPath: 'ranking_points',
      csRankPath: 'cs_rank',
      csMaxRankPath: 'cs_max_rank',
      csPointsPath: 'cs_points',
      guildNamePath: 'guild.name',
      guildIdPath: 'guild.id',
      guildLevelPath: 'guild.level',
      guildMembersPath: 'guild.members',
      banStatusPath: 'banned',
      avatarUrlPath: '',
      bannerUrlPath: '',
      signaturePath: 'bio',
      createdAtPath: 'created_date',
      lastLoginAtPath: 'last_login',
      creditScorePath: 'honor_score',
    },
    testUid: '1633864660',
    supportedRegions: ['IND', 'ME', 'BD', 'BR', 'SG', 'ID', 'TH'],
    timeoutMs: 8000,
    retryCount: 0,
    cacheTtlSeconds: 300,
    rateLimitPerMinute: 30,
    lastStatus: 'untested',
    capabilities: ['playerInfo', 'customJson', 'multiRegion', 'keyless'],
    createdAt: now,
    updatedAt: now,
  };
}

export function getJinix6FfProviderPreset(): Partial<StoredApiProviderConfig> {
  const envBase = process.env.FREE_FF_API_BASE_URL?.trim();
  const baseUrl =
    envBase && /^https:\/\//i.test(envBase)
      ? envBase.replace(/\/+$/, '')
      : 'https://free-ff-api-src-5plp.onrender.com';
  const now = new Date().toISOString();

  return {
    id: JINIX6_FF_PROVIDER_ID,
    isDefault: false,
    providerType: 'custom_json',
    name: 'Jinix6 Free FF API',
    baseUrl,
    endpoint: '/api/v1/account',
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
    responseMapping: {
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
      avatarUrlPath: '',
      bannerUrlPath: '',
      signaturePath: 'socialInfo.signature',
      createdAtPath: 'basicInfo.createAt',
      lastLoginAtPath: 'basicInfo.lastLoginAt',
      creditScorePath: 'creditScoreInfo.creditScore',
    },
    testUid: '1633864660',
    supportedRegions: ['IND', 'ME', 'BD', 'BR', 'SG', 'ID', 'TH'],
    timeoutMs: 8000,
    retryCount: 0,
    cacheTtlSeconds: 300,
    rateLimitPerMinute: 30,
    lastStatus: 'untested',
    capabilities: ['playerInfo', 'customJson', 'multiRegion', 'keyless'],
    createdAt: now,
    updatedAt: now,
  };
}
