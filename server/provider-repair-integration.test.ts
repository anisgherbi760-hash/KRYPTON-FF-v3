import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, test } from 'node:test';

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'krypton-repair-integration-'));
process.env.DATA_DIR = tempDataDir;
process.env.SESSION_SECRET = 'krypton-repair-test-session-secret-32chars';
process.env.PROVIDER_ENCRYPTION_SECRET = 'krypton-repair-test-enc-key-2026-xyz';
process.env.ADMIN_EMAIL = 'superadmin@krypton-repair.test';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';

const { createApp } = await import('../server.ts');
const { signAuthToken } = await import('./auth.ts');
const {
  clearProviderCache,
  createApiProvider,
  deleteApiProviderById,
  getApiManagerOverview,
  getProviderFailureLogs,
  lookupFreeFireAccount,
  setApiProviderStatusById,
  testApiProviderById,
  updateApiProviderById,
} = await import('./freefire.ts');
const {
  canAttemptProviderCircuit,
  clearInFlightLookups,
  getProviderCircuitSnapshot,
  recordProviderCircuitOutcome,
  resetProviderCircuit,
  resetProviderRateLimits,
} = await import('./providers/adapter.ts');
const { FREEFIRE_PROFILE_API_PROVIDER_ID } = await import('./providers/external-presets.ts');
const {
  clearGenericProviderCache,
  lookupGenericProviderAccount,
  testGenericProviderConnection,
} = await import('./providers/generic-provider.ts');
const { buildCandidateRoots, normalizeProviderRegionCode } = await import(
  './provider-aggregation.service.ts'
);
const { createDefaultProvidersRegistry, getDb, saveDb } = await import('./store.ts');
import type { StoredApiProviderConfig } from './store.ts';

let appServer: http.Server;
let appBaseUrl = '';

const superAdminId = 'rep-super-1';
const subAdminId = 'rep-sub-2';
const regularUserId = 'rep-user-3';
let superAdminToken = '';
let subAdminToken = '';
let regularUserToken = '';

function resetRegistryAndUsers() {
  const db = getDb();
  const now = new Date().toISOString();
  db.apiProvidersRegistry = createDefaultProvidersRegistry();
  db.users = [
    {
      id: superAdminId,
      username: 'repsuper',
      fullName: 'Repair Super Admin',
      email: 'superadmin@krypton-repair.test',
      phone: '0550001001',
      role: 'admin',
      status: 'active',
      passwordHash: 'hash',
      emailVerified: true,
      verificationToken: null,
      verificationExpiresAt: null,
      resetToken: null,
      resetExpiresAt: null,
      authProvider: 'local',
      tokenVersion: 1,
      createdAt: now,
    },
    {
      id: subAdminId,
      username: 'repsub',
      fullName: 'Repair Sub Admin',
      email: 'subadmin@krypton-repair.test',
      phone: '0550001002',
      role: 'admin',
      status: 'active',
      passwordHash: 'hash',
      emailVerified: true,
      verificationToken: null,
      verificationExpiresAt: null,
      resetToken: null,
      resetExpiresAt: null,
      authProvider: 'local',
      tokenVersion: 1,
      createdAt: now,
    },
    {
      id: regularUserId,
      username: 'repuser',
      fullName: 'Repair Regular User',
      email: 'user@krypton-repair.test',
      phone: '0550001003',
      role: 'user',
      status: 'active',
      passwordHash: 'hash',
      emailVerified: true,
      verificationToken: null,
      verificationExpiresAt: null,
      resetToken: null,
      resetExpiresAt: null,
      authProvider: 'local',
      tokenVersion: 1,
      createdAt: now,
    },
  ];
  db.adminAllowlist = [
    {
      id: 'adm-rep-sub',
      email: 'subadmin@krypton-repair.test',
      adminRole: 'admin',
      permissions: ['overview', 'providers'],
      inviteStatus: 'active',
      accountStatus: 'active',
      invitedByEmail: 'superadmin@krypton-repair.test',
      addedAt: now,
      acceptedAt: now,
      lastLoginAt: null,
      inviteTokenHash: null,
      inviteExpiresAt: null,
    },
  ];
  saveDb();
}

function makeCustomProvider(
  id: string,
  overrides: Partial<StoredApiProviderConfig> = {}
): StoredApiProviderConfig {
  return {
    id,
    providerType: 'custom_json',
    name: `Custom-${id}`,
    baseUrl: `https://${id}.example.test`,
    endpoint: '/api/v1/profile',
    apiKey: null,
    httpMethod: 'GET',
    authType: 'none',
    hasApiKey: false,
    userAgent: 'KryptonFF-IntegrationTest/1.0',
    headers: {},
    requestParams: { uidParam: 'uid', regionParam: 'region', extraParams: {} },
    responseMapping: {
      rootDataPath: '',
      nicknamePath: 'nickname',
      uidPath: 'uid',
      levelPath: 'level',
      likesPath: 'likes',
      regionPath: 'region',
      rankPath: 'brRank',
      csRankPath: 'csRank',
      guildNamePath: 'guildName',
      banStatusPath: 'isBanned',
    },
    timeoutMs: 1500,
    cacheTtlSeconds: 0,
    rateLimitPerMinute: 120,
    priority: 1,
    supportedRegions: ['AUTO', 'IND', 'ME', 'BD', 'EU', 'BR', 'ID', 'TH', 'SG'],
    enabled: true,
    status: 'active',
    lastStatus: 'ok',
    lastError: null,
    lastTestedAt: null,
    lastSuccessAt: null,
    lastHttpStatus: 200,
    lastLatencyMs: 50,
    avgLatencyMs: 50,
    requestsTotal: 0,
    successCount: 0,
    failedCount: 0,
    errorsTotal: 0,
    matchedCount: 0,
    capabilities: ['profile_lookup'],
    testUid: '123456789',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

before(async () => {
  resetRegistryAndUsers();

  superAdminToken = signAuthToken(
    { sub: superAdminId, role: 'admin', email: 'superadmin@krypton-repair.test', tokenVersion: 1 },
    3600
  );
  subAdminToken = signAuthToken(
    { sub: subAdminId, role: 'admin', email: 'subadmin@krypton-repair.test', tokenVersion: 1 },
    3600
  );
  regularUserToken = signAuthToken(
    { sub: regularUserId, role: 'user', email: 'user@krypton-repair.test', tokenVersion: 1 },
    3600
  );

  const app = await createApp({ enableFrontend: false });
  appServer = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => appServer.once('listening', resolve));
  const addr = appServer.address();
  if (addr && typeof addr === 'object') {
    appBaseUrl = `http://127.0.0.1:${addr.port}`;
  }
});

beforeEach(() => {
  resetRegistryAndUsers();
  resetProviderCircuit();
  resetProviderRateLimits();
  clearInFlightLookups();
  clearProviderCache();
  clearGenericProviderCache();
});

after(async () => {
  resetProviderCircuit();
  resetProviderRateLimits();
  clearInFlightLookups();
  clearProviderCache();
  clearGenericProviderCache();
  if (appServer) {
    await new Promise<void>((resolve) => appServer.close(() => resolve()));
  }
  fs.rmSync(tempDataDir, { recursive: true, force: true });
});

test('1. Candidate root unwrapping & Generic JSON direct + nested wrapper parsing', async () => {
  const roots = buildCandidateRoots({
    status: 'success',
    data: {
      profile: {
        basicInfo: {
          uid: '123456789',
          nickname: 'DeepNestedHero',
          level: 81,
          likes: 12000,
          region: 'INDIA',
        },
      },
    },
  });
  assert.ok(roots.some((r) => r.nickname === 'DeepNestedHero'));

  const wrapperPayloads = [
    { name: 'direct', payload: { uid: '111222333', nickname: 'DirectAce', region: 'IND', level: 60, likes: 4100 } },
    { name: 'data', payload: { data: { uid: '111222333', nickname: 'DataAce', region: 'INDIA', level: 61, likes: 4200 } } },
    { name: 'profile', payload: { status: 'success', profile: { uid: '111222333', nickname: 'ProfileAce', region: 'MENA', level: 62, likes: 4300 } } },
    { name: 'result', payload: { result: { uid: '111222333', nickname: 'ResultAce', region: 'IND', level: 63, likes: 4400 } } },
    { name: 'player', payload: { player: { uid: '111222333', nickname: 'PlayerAce', region: 'IND', level: 64, likes: 4500 } } },
    { name: 'response', payload: { response: { uid: '111222333', nickname: 'ResponseAce', region: 'IND', level: 65, likes: 4600 } } },
    { name: 'player_info', payload: { player_info: { uid: '111222333', nickname: 'PlayerInfoAce', region: 'IND', level: 66, likes: 4700 } } },
    { name: 'basicInfo', payload: { basicInfo: { accountId: '111222333', nickname: 'BasicInfoAce', region: 'IND', level: 67, liked: 4800 } } },
  ];

  for (const item of wrapperPayloads) {
    const cfg = makeCustomProvider(`wrap-${item.name}`);
    const res = await lookupGenericProviderAccount('111222333', 'AUTO', cfg, {
      bypassCache: true,
      fetchImpl: async () =>
        new Response(JSON.stringify(item.payload), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    });
    assert.equal(res.ok, true, `Expected ${item.name} wrapper to parse cleanly`);
    if (res.ok) {
      assert.equal(res.profile.uid, '111222333');
      assert.ok(res.profile.nickname.endsWith('Ace'));
    }
  }
});

test('2. Region normalization (INDIA -> IND, MENA -> ME) & POST requestBody template substitution', async () => {
  assert.equal(normalizeProviderRegionCode('INDIA'), 'IND');
  assert.equal(normalizeProviderRegionCode('MENA'), 'ME');
  assert.equal(normalizeProviderRegionCode('europe'), 'EU');

  let capturedMethod = '';
  let capturedBody = '';
  let capturedHeader = '';

  const postProvider = makeCustomProvider('post-template', {
    httpMethod: 'POST',
    endpoint: '/v2/player/{{uid}}',
    authType: 'header',
    authParamName: 'X-API-Key',
    apiKey: 'secret_post_key_99',
    requestParams: {
      uidParam: 'uid',
      regionParam: 'region',
      extraParams: {},
      requestBody: '{"playerId":"{{uid}}","serverRegion":"{{region}}","mode":"profile"}',
    },
    responseMapping: {
      rootDataPath: 'data.player',
      nicknamePath: 'name',
      uidPath: 'id',
      levelPath: 'lvl',
      likesPath: 'hearts',
      regionPath: 'srv',
    },
  });

  const res = await lookupGenericProviderAccount('987654321', 'IND', postProvider, {
    bypassCache: true,
    fetchImpl: async (url, init) => {
      capturedMethod = init?.method || 'GET';
      capturedBody = String(init?.body || '');
      const hdrs = new Headers(init?.headers);
      capturedHeader = hdrs.get('x-api-key') || '';
      assert.ok(String(url).includes('/v2/player/987654321'));
      return new Response(
        JSON.stringify({
          data: {
            player: {
              id: '987654321',
              name: 'PostTemplateUser',
              lvl: 77,
              hearts: 8900,
              srv: 'INDIA',
            },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    },
  });

  assert.equal(capturedMethod, 'POST');
  assert.equal(capturedHeader, 'secret_post_key_99');
  assert.deepEqual(JSON.parse(capturedBody), {
    playerId: '987654321',
    serverRegion: 'IND',
    mode: 'profile',
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.profile.nickname, 'PostTemplateUser');
    assert.equal(res.profile.region, 'IND');
    assert.equal(res.profile.level, 77);
    assert.equal(res.profile.likes, 8900);
  }
});

test('3. Missing nickname / invalid mapping is rejected cleanly (no UID fake nickname fallback)', async () => {
  const missingNickCfg = makeCustomProvider('missing-nick', {
    responseMapping: {
      rootDataPath: '',
      nicknamePath: 'customNickField',
      uidPath: 'uid',
      levelPath: 'level',
      likesPath: 'likes',
      regionPath: 'region',
    },
  });

  const lookupRes = await lookupGenericProviderAccount('555666777', 'AUTO', missingNickCfg, {
    bypassCache: true,
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          uid: '555666777',
          nickname: 'ShouldNotUseDefaultWhenExplicitCustomPathFails',
          level: 44,
          likes: 300,
          region: 'IND',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      ),
  });
  assert.equal(lookupRes.ok, false);
  if (!lookupRes.ok) {
    assert.equal(lookupRes.status, 502);
    assert.equal(lookupRes.errorCode, 'PROVIDER_UNAVAILABLE');
  }

  const testRes = await testGenericProviderConnection(missingNickCfg, {
    testUid: '555666777',
    fetchImpl: async () =>
      new Response(
        JSON.stringify({ uid: '555666777', level: 44, likes: 300, region: 'IND' }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      ),
  });
  assert.equal(testRes.ok, false);
  assert.equal(testRes.jsonParsingOk, true);
  assert.equal(testRes.extractionStatus?.nickname.extracted, false);
  assert.ok(testRes.missingFields?.includes('nickname'));
});

test('4. HTTP 400 / 401 / 403 / 404 / 429 Retry-After / 503 / Timeout / HTML / Empty / Invalid JSON handling', async () => {
  const cfg = makeCustomProvider('err-matrix');

  // Invalid UID -> 400
  const invalidUidRes = await lookupFreeFireAccount('bad-uid!', 'AUTO');
  assert.equal(invalidUidRes.ok, false);
  if (!invalidUidRes.ok) {
    assert.equal(invalidUidRes.status, 400);
    assert.equal(invalidUidRes.errorCode, 'INVALID_UID');
  }

  // 401 Unauthorized
  const res401 = await testGenericProviderConnection(cfg, {
    testUid: '123456789',
    fetchImpl: async () =>
      new Response(JSON.stringify({ error: 'Invalid API key' }), {
        status: 401,
        headers: { 'content-type': 'application/json' },
      }),
  });
  assert.equal(res401.ok, false);
  assert.equal(res401.httpStatus, 401);
  assert.equal(res401.authStatus, 'failed');

  // 403 Forbidden
  const res403 = await testGenericProviderConnection(cfg, {
    testUid: '123456789',
    fetchImpl: async () =>
      new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403,
        headers: { 'content-type': 'application/json' },
      }),
  });
  assert.equal(res403.ok, false);
  assert.equal(res403.httpStatus, 403);
  assert.equal(res403.authStatus, 'failed');

  // 404 Not Found
  const res404 = await lookupGenericProviderAccount('123456789', 'AUTO', cfg, {
    bypassCache: true,
    fetchImpl: async () =>
      new Response(JSON.stringify({ error: 'Player not found' }), {
        status: 404,
        headers: { 'content-type': 'application/json' },
      }),
  });
  assert.equal(res404.ok, false);
  if (!res404.ok) {
    assert.equal(res404.errorCode, 'ACCOUNT_NOT_FOUND');
    assert.equal(res404.httpStatus, 404);
  }

  // 429 Rate Limit with Retry-After
  const res429 = await testGenericProviderConnection(cfg, {
    testUid: '123456789',
    fetchImpl: async () =>
      new Response(JSON.stringify({ message: 'Too Many Requests' }), {
        status: 429,
        headers: { 'content-type': 'application/json', 'retry-after': '45' },
      }),
  });
  assert.equal(res429.ok, false);
  assert.equal(res429.httpStatus, 429);
  assert.ok(res429.diagnosticDetail?.includes('45') || res429.message.includes('45'));

  // 503 Unavailable
  const res503 = await testGenericProviderConnection(cfg, {
    testUid: '123456789',
    fetchImpl: async () =>
      new Response(JSON.stringify({ error: 'Service Unavailable' }), {
        status: 503,
        headers: { 'content-type': 'application/json' },
      }),
  });
  assert.equal(res503.ok, false);
  assert.equal(res503.httpStatus, 503);

  // Timeout (504)
  const fastTimeoutCfg = makeCustomProvider('err-timeout', { timeoutMs: 200 });
  const resTimeout = await testGenericProviderConnection(fastTimeoutCfg, {
    testUid: '123456789',
    fetchImpl: (_url, init) =>
      new Promise((_resolve, reject) => {
        const signal = init?.signal;
        if (signal) {
          signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        }
      }),
  });
  assert.equal(resTimeout.ok, false);
  assert.equal(resTimeout.httpStatus, 504);

  // HTML Response
  const resHtml = await testGenericProviderConnection(cfg, {
    testUid: '123456789',
    fetchImpl: async () =>
      new Response('<!DOCTYPE html><html><body>Cloudflare Challenge</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      }),
  });
  assert.equal(resHtml.ok, false);
  assert.equal(resHtml.jsonParsingOk, false);

  // Empty Body
  const resEmpty = await testGenericProviderConnection(cfg, {
    testUid: '123456789',
    fetchImpl: async () =>
      new Response('   ', { status: 200, headers: { 'content-type': 'application/json' } }),
  });
  assert.equal(resEmpty.ok, false);
  assert.equal(resEmpty.jsonParsingOk, false);

  // Invalid JSON
  const resBadJson = await testGenericProviderConnection(cfg, {
    testUid: '123456789',
    fetchImpl: async () =>
      new Response('{broken_json:', { status: 200, headers: { 'content-type': 'application/json' } }),
  });
  assert.equal(resBadJson.ok, false);
  assert.equal(resBadJson.jsonParsingOk, false);
});

test('5. Parallel multi-provider fault isolation & non-destructive field merge (valid values preserved against null/empty)', async () => {
  const db = getDb();
  const p1 = makeCustomProvider('peer-alpha', { name: 'Alpha Peer', baseUrl: 'https://alpha.example.test' });
  const p2 = makeCustomProvider('peer-beta', { name: 'Beta Peer', baseUrl: 'https://beta.example.test' });
  const p3 = makeCustomProvider('peer-gamma', { name: 'Gamma Failing', baseUrl: 'https://gamma.example.test' });
  db.apiProvidersRegistry.providers = [p1, p2, p3];
  db.apiProvidersRegistry.activeProviderId = p1.id;
  saveDb();

  const res = await lookupFreeFireAccount('222333444', 'AUTO', {
    bypassCache: true,
    skipImageLiveProbe: true,
    retryCount: 0,
    fetchImpl: async (input) => {
      const host = new URL(String(input)).hostname;
      if (host === 'alpha.example.test') {
        return new Response(
          JSON.stringify({
            uid: '222333444',
            nickname: 'AlphaStriker',
            region: 'INDIA',
            level: 74,
            likes: null,
            guildName: 'ALPHA_CLAN',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (host === 'beta.example.test') {
        return new Response(
          JSON.stringify({
            profile: {
              uid: '222333444',
              nickname: 'AlphaStriker',
              region: '',
              level: 0,
              likes: 18500,
              brRank: 'Grandmaster',
              csRank: 'Heroic',
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ error: 'Upstream crashed' }), {
        status: 503,
        headers: { 'content-type': 'application/json' },
      });
    },
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.profile.nickname, 'AlphaStriker');
    assert.equal(res.profile.region, 'IND');
    assert.equal(res.profile.level, 74);
    assert.equal(res.profile.likes, 18500);
    assert.equal(res.profile.guildName, 'ALPHA_CLAN');
    assert.equal(res.profile.brRank, 'Grandmaster');
    assert.equal(res.providerDiagnostics.totalAttempts, 3);
    assert.ok(res.providerDiagnostics.attempts.some((a) => a.providerId === p3.id && !a.ok));
  }
});

test('6. FreeFire Profile API seeded disabled by default, zero automated likes, works cleanly via GET /api/v1/profile + X-API-Key when enabled', async () => {
  const overview = await getApiManagerOverview();
  const profileApi = overview.providers.find((p) => p.id === FREEFIRE_PROFILE_API_PROVIDER_ID);
  assert.ok(profileApi, 'FreeFire Profile API preset must be seeded');
  assert.equal(profileApi.enabled, false);
  assert.equal(profileApi.status, 'disabled');
  assert.equal(profileApi.endpoint, '/api/v1/profile');
  assert.equal(profileApi.authType, 'header');

  // Verify no automated like endpoints or cron routes exist in external presets or server routes (ignoring comments)
  const presetsSrc = fs
    .readFileSync(path.join(process.cwd(), 'server/providers/external-presets.ts'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  const serverSrc = fs
    .readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  assert.equal(/\/api\/v1\/like|\/api\/v1\/cron\/refresh/i.test(presetsSrc), false);
  assert.equal(/\/api\/v1\/like|\/api\/v1\/cron\/refresh/i.test(serverSrc), false);

  // When disabled, lookup must NOT call it
  let profileApiCalledWhileDisabled = false;
  await lookupFreeFireAccount('777888999', 'AUTO', {
    bypassCache: true,
    skipImageLiveProbe: true,
    fetchImpl: async (input) => {
      if (String(input).includes('/api/v1/profile')) {
        profileApiCalledWhileDisabled = true;
      }
      return new Response(JSON.stringify({ error: 'unused' }), { status: 404 });
    },
  });
  assert.equal(profileApiCalledWhileDisabled, false);

  // Configure API key & enable it
  const updated = await updateApiProviderById(
    FREEFIRE_PROFILE_API_PROVIDER_ID,
    {
      baseUrl: 'https://ff-profile.example.test',
      apiKey: 'ff_profile_secret_key_123',
      enabled: true,
      status: 'active',
    },
    'superadmin@krypton-repair.test',
    { skipDnsCheck: true }
  );
  assert.equal(updated.ok, true);

  // Missing API key scenario fails cleanly
  const db = getDb();
  const storedNoKey = db.apiProvidersRegistry.providers.find(
    (p: StoredApiProviderConfig) => p.id === FREEFIRE_PROFILE_API_PROVIDER_ID
  )!;
  const noKeyClone: StoredApiProviderConfig = {
    ...storedNoKey,
    apiKey: null,
    encryptedApiKey: null,
    apiKeyEnvVar: 'NON_EXISTENT_PROFILE_API_KEY',
  };
  const missingKeyDiag = await testGenericProviderConnection(noKeyClone, {
    testUid: '777888999',
    fetchImpl: async () => new Response('', { status: 500 }),
  });
  assert.equal(missingKeyDiag.ok, false);
  assert.equal(missingKeyDiag.authStatus, 'missing_key');

  // Test enabled FreeFire Profile API via GET /api/v1/profile with X-API-Key
  let capturedApiKeyHeader = '';
  let capturedUrl = '';
  const diag = await testApiProviderById(FREEFIRE_PROFILE_API_PROVIDER_ID, {
    testUid: '777888999',
    region: 'IND',
    fetchImpl: async (input, init) => {
      capturedUrl = String(input);
      capturedApiKeyHeader = new Headers(init?.headers).get('x-api-key') || '';
      return new Response(
        JSON.stringify({
          status: 'success',
          profile: {
            uid: '777888999',
            nickname: 'ProfileApiLegend',
            region: 'INDIA',
            level: 79,
            likes: 34500,
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    },
  });

  assert.equal(diag.test.ok, true);
  assert.equal(capturedApiKeyHeader, 'ff_profile_secret_key_123');
  assert.ok(capturedUrl.includes('/api/v1/profile'));
  assert.equal(diag.test.connectionStatus, 'connected');
  assert.equal(diag.test.authStatus, 'authenticated');
  assert.equal(diag.test.jsonParsingOk, true);
  assert.equal(diag.test.extractionStatus?.uid.extracted, true);
  assert.equal(diag.test.extractionStatus?.nickname.extracted, true);
  assert.equal(diag.test.extractionStatus?.region.extracted, true);
  assert.equal(diag.test.extractionStatus?.level.extracted, true);
  assert.equal(diag.test.extractionStatus?.likes.extracted, true);
  assert.equal(diag.test.sampleMappedFields?.region, 'IND');

  // Test 401 / 404 / 503 on FreeFire Profile API
  for (const code of [401, 404, 503] as const) {
    const errDiag = await testApiProviderById(FREEFIRE_PROFILE_API_PROVIDER_ID, {
      testUid: '777888999',
      fetchImpl: async () =>
        new Response(JSON.stringify({ error: `HTTP ${code}` }), {
          status: code,
          headers: { 'content-type': 'application/json' },
        }),
    });
    assert.equal(errDiag.test.ok, false);
    assert.equal(errDiag.test.httpStatus, code);
  }
});

test('7. Admin CRUD, duplicate rejection, key preservation/clear, DB reload persistence & RBAC', async () => {
  // RBAC: regular user and sub-admin cannot read or mutate
  const userRes = await fetch(`${appBaseUrl}/api/admin/api-manager`, {
    headers: { Authorization: `Bearer ${regularUserToken}` },
  });
  assert.equal(userRes.status, 403);

  const subRes = await fetch(`${appBaseUrl}/api/admin/api-manager`, {
    headers: { Authorization: `Bearer ${subAdminToken}` },
  });
  assert.equal(subRes.status, 403);

  // Create custom provider
  const created = await createApiProvider(
    {
      name: 'KeyVault Provider',
      baseUrl: 'https://vault.example.test',
      endpoint: '/v1/profile',
      httpMethod: 'GET',
      authType: 'bearer',
      apiKey: 'initial_super_secret_token_001',
      status: 'active',
      enabled: true,
    },
    'superadmin@krypton-repair.test',
    { skipDnsCheck: true }
  );
  assert.equal(created.ok, true);
  if (!created.ok) return;

  assert.equal(created.provider.hasApiKey, true);
  assert.equal('apiKey' in created.provider ? (created.provider as Record<string, unknown>).apiKey : undefined, undefined);

  // Duplicate rejection
  const dup = await createApiProvider(
    {
      name: 'KeyVault Provider',
      baseUrl: 'https://vault.example.test',
      endpoint: '/v1/profile',
      httpMethod: 'GET',
      authType: 'none',
    },
    'superadmin@krypton-repair.test',
    { skipDnsCheck: true }
  );
  assert.equal(dup.ok, false);

  // Update with blank apiKey must preserve existing stored key
  const updatedBlank = await updateApiProviderById(
    created.provider.id,
    { timeoutMs: 2200, apiKey: '' },
    'superadmin@krypton-repair.test',
    { skipDnsCheck: true }
  );
  assert.equal(updatedBlank.ok, true);
  if (updatedBlank.ok) {
    assert.equal(updatedBlank.provider.hasApiKey, true);
    assert.equal(updatedBlank.provider.timeoutMs, 2200);
  }

  // Simulate DB reload & verify persisted settings and key survival
  clearProviderCache();
  const overviewAfterReload = await getApiManagerOverview();
  const reloaded = overviewAfterReload.providers.find((p) => p.id === created.provider.id);
  assert.ok(reloaded);
  assert.equal(reloaded.hasApiKey, true);
  assert.equal(reloaded.timeoutMs, 2200);

  // Update with new key -> key changes; clearApiKey -> clears key
  const updatedNewKey = await updateApiProviderById(
    created.provider.id,
    { apiKey: 'rotated_secret_token_002' },
    'superadmin@krypton-repair.test',
    { skipDnsCheck: true }
  );
  assert.equal(updatedNewKey.ok, true);

  const clearedKey = await updateApiProviderById(
    created.provider.id,
    { authType: 'none', clearApiKey: true },
    'superadmin@krypton-repair.test',
    { skipDnsCheck: true }
  );
  assert.equal(clearedKey.ok, true);
  if (clearedKey.ok) {
    assert.equal(clearedKey.provider.hasApiKey, false);
  }

  // Delete provider cleanly
  const deleted = await deleteApiProviderById(created.provider.id, 'superadmin@krypton-repair.test');
  assert.equal(deleted.ok, true);
});

test('8. Error Logs: occurrenceCount, endpoint tracking, clear resolved vs clear all preserves provider health', async () => {
  const created = await createApiProvider(
    {
      name: 'LogVerifyProvider',
      baseUrl: 'https://logverify.example.test',
      endpoint: '/api/check',
      httpMethod: 'GET',
      authType: 'none',
      status: 'active',
      enabled: true,
    },
    'superadmin@krypton-repair.test',
    { skipDnsCheck: true }
  );
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const provId = created.provider.id;

  // Trigger two identical 503 failures to verify occurrenceCount coalescing & endpoint recording
  for (let i = 0; i < 2; i++) {
    await testApiProviderById(provId, {
      testUid: '123456789',
      fetchImpl: async () =>
        new Response(JSON.stringify({ error: 'Upstream down' }), {
          status: 503,
          headers: { 'content-type': 'application/json' },
        }),
    });
  }

  const logsBefore = await getProviderFailureLogs({ providerId: provId });
  assert.ok(logsBefore.length >= 1);
  const logEntry = logsBefore[0];
  assert.equal(logEntry.occurrenceCount, 2);
  assert.ok(logEntry.endpoint?.includes('/api/check'));

  // Add a resolved log directly to test DELETE /failures/resolved
  const db = getDb();
  if (!db.apiProvidersRegistry.failureLogs) {
    db.apiProvidersRegistry.failureLogs = [];
  }
  db.apiProvidersRegistry.failureLogs.push({
    id: 'resolved-log-test-1',
    providerId: provId,
    providerName: 'LogVerifyProvider',
    endpoint: 'https://logverify.example.test/api/check',
    httpStatus: 504,
    errorCode: 'TIMEOUT',
    healthStatus: 'timeout',
    errorMessage: 'Old resolved timeout',
    latencyMs: 1500,
    failureCount: 1,
    occurrenceCount: 1,
    usedFallback: false,
    source: 'test',
    resolved: true,
    timestamp: new Date().toISOString(),
  });
  saveDb();

  // Clear ONLY resolved logs via HTTP endpoint
  const resClearResolved = await fetch(`${appBaseUrl}/api/admin/api-manager/failures/resolved`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${superAdminToken}` },
  });
  assert.equal(resClearResolved.status, 200);
  const resolvedBody = (await resClearResolved.json()) as { ok: boolean; clearedCount: number };
  assert.equal(resolvedBody.ok, true);
  assert.equal(resolvedBody.clearedCount, 1);

  const logsAfterResolved = await getProviderFailureLogs({ providerId: provId });
  assert.equal(logsAfterResolved.some((l) => l.id === 'resolved-log-test-1'), false);
  assert.equal(logsAfterResolved.some((l) => l.id === logEntry.id), true);

  // Confirm provider is in error state before clearing all logs
  const overviewPreClear = await getApiManagerOverview();
  const provPreClear = overviewPreClear.providers.find((p) => p.id === provId)!;
  assert.equal(provPreClear.lastStatus, 'error');

  // Clear ALL logs -> MUST NOT reset provider lastStatus or healthStatus
  const resClearAll = await fetch(`${appBaseUrl}/api/admin/api-manager/failures`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${superAdminToken}` },
  });
  assert.equal(resClearAll.status, 200);

  const logsAfterAll = await getProviderFailureLogs({ providerId: provId });
  assert.equal(logsAfterAll.length, 0);

  const overviewPostClear = await getApiManagerOverview();
  const provPostClear = overviewPostClear.providers.find((p) => p.id === provId)!;
  assert.equal(provPostClear.lastStatus, 'error', 'Clearing logs must NOT mask or reset failing provider status');
});

test('9. Circuit Breaker state transitions (Healthy -> Unavailable -> Degraded -> Healthy) & transition logs', async () => {
  const created = await createApiProvider(
    {
      name: 'CircuitProbeProvider',
      baseUrl: 'https://circuitprobe.example.test',
      endpoint: '/api/player',
      httpMethod: 'GET',
      authType: 'none',
      status: 'active',
      enabled: true,
    },
    'superadmin@krypton-repair.test',
    { skipDnsCheck: true }
  );
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const provId = created.provider.id;

  // 3 consecutive failures -> closed -> open (Unavailable)
  const baseNow = Date.now();
  recordProviderCircuitOutcome(provId, { ok: false, upstreamOutage: true, httpStatus: 503 }, { nowMs: baseNow });
  recordProviderCircuitOutcome(provId, { ok: false, upstreamOutage: true, httpStatus: 503 }, { nowMs: baseNow + 10 });
  recordProviderCircuitOutcome(provId, { ok: false, upstreamOutage: true, httpStatus: 503 }, { nowMs: baseNow + 20 });

  const openSnap = getProviderCircuitSnapshot(provId, baseNow + 25);
  assert.equal(openSnap.circuitState, 'open');

  // Advance past cooldown -> half_open (Degraded)
  const attemptAfterCooldown = canAttemptProviderCircuit(provId, baseNow + 40_000);
  assert.equal(attemptAfterCooldown.allowed, true);
  const halfOpenSnap = getProviderCircuitSnapshot(provId, baseNow + 40_000);
  assert.equal(halfOpenSnap.circuitState, 'half_open');

  // Success during half_open -> closed (Healthy)
  recordProviderCircuitOutcome(provId, { ok: true, httpStatus: 200 }, { nowMs: baseNow + 40_050 });
  const closedSnap = getProviderCircuitSnapshot(provId, baseNow + 40_060);
  assert.equal(closedSnap.circuitState, 'closed');

  // Flush circuit transitions via status update & inspect changeLogs
  await setApiProviderStatusById(provId, 'active', 'superadmin@krypton-repair.test');
  const overview = await getApiManagerOverview();
  const transitionLogs = overview.changeLogs.filter(
    (entry) => entry.providerId === provId && entry.action === 'PROVIDER_CIRCUIT_TRANSITION'
  );
  assert.ok(transitionLogs.length >= 3, 'Expected Unavailable, Degraded, and Healthy circuit transition logs');
  assert.ok(transitionLogs.some((t) => t.details.includes('Unavailable')));
  assert.ok(transitionLogs.some((t) => t.details.includes('Degraded')));
  assert.ok(transitionLogs.some((t) => t.details.includes('Healthy')));
});
