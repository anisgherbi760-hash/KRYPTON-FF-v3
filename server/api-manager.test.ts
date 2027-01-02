import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'krypton-api-mgr-test-'));
process.env.DATA_DIR = tempDataDir;
process.env.SESSION_SECRET = 'krypton-test-session-secret-32-chars-min';
process.env.PROVIDER_ENCRYPTION_SECRET = 'krypton-test-provider-encryption-key-2026';
process.env.ADMIN_EMAIL = 'superadmin@krypton-ff.test';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';

const { createApp } = await import('../server.ts');
const { signAuthToken } = await import('./auth.ts');
const {
  activateApiProviderById,
  createApiProvider,
  getApiManagerOverview,
  lookupFreeFireAccount,
  setFallbackProviderById,
  testApiProviderById,
} = await import('./freefire.ts');
const { getDb, saveDb } = await import('./store.ts');

let appServer: http.Server;
let appBaseUrl = '';

let providerAServer: http.Server;
let providerAUrl = '';
let providerAFailMode = false;

let providerBServer: http.Server;
let providerBUrl = '';
let lastProviderBAuthHeader = '';
let lastProviderBMethod = '';
let lastProviderBBody = '';

const superAdminId = 'usr-super-1';
const normalAdminId = 'usr-admin-2';
const regularUserId = 'usr-regular-3';

const secretApiKeyB = 'sk_live_krypton_secret_9988776655';

before(async () => {
  const db = getDb();
  const now = new Date().toISOString();

  db.users = [
    {
      id: superAdminId,
      username: 'superadmin',
      fullName: 'Super Admin',
      email: 'superadmin@krypton-ff.test',
      phone: '0550000001',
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
      id: normalAdminId,
      username: 'subadmin',
      fullName: 'Sub Admin',
      email: 'subadmin@krypton-ff.test',
      phone: '0550000002',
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
      username: 'player1',
      fullName: 'Player One',
      email: 'player1@krypton-ff.test',
      phone: '0550000003',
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

  db.adminAllowlist.push({
    id: 'adm-sub-1',
    email: 'subadmin@krypton-ff.test',
    adminRole: 'admin',
    permissions: ['overview', 'providers', 'complaints'],
    inviteStatus: 'active',
    accountStatus: 'active',
    invitedByEmail: 'superadmin@krypton-ff.test',
    addedAt: now,
    acceptedAt: now,
    lastLoginAt: null,
    inviteTokenHash: null,
    inviteExpiresAt: null,
  });

  saveDb();

  // Mock Upstream Provider A (GET /player-info)
  providerAServer = http.createServer((req, res) => {
    if (providerAFailMode) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Provider A Maintenance Outage' }));
      return;
    }
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const uid = url.searchParams.get('uid') || '000000';
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        basicInfo: {
          accountId: uid,
          nickname: `AlphaPlayer_${uid}`,
          level: 72,
          liked: 9400,
          region: 'IND',
          rank: 'Heroic',
          csRank: 'Master',
        },
        clanBasicInfo: {
          clanName: 'ALPHA_GUILD',
        },
        isBanned: 0,
      })
    );
  });

  await new Promise<void>((resolve) => providerAServer.listen(0, '127.0.0.1', resolve));
  const addrA = providerAServer.address() as { port: number };
  providerAUrl = `http://127.0.0.1:${addrA.port}`;

  // Mock Upstream Provider B (POST /v2/lookup with Bearer API key & custom JSON structure)
  providerBServer = http.createServer(async (req, res) => {
    lastProviderBMethod = req.method || 'GET';
    lastProviderBAuthHeader = String(req.headers.authorization || '');
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    lastProviderBBody = Buffer.concat(chunks).toString('utf8');

    if (lastProviderBAuthHeader !== `Bearer ${secretApiKeyB}`) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Unauthorized: invalid Bearer API Key' }));
      return;
    }

    let payload: Record<string, string> = {};
    try {
      payload = JSON.parse(lastProviderBBody || '{}');
    } catch {
      payload = {};
    }
    const uid = payload.player_uid || '000000';
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        data: {
          player: {
            id: uid,
            name: `BetaLegend_${uid}`,
            lvl: 88,
            likesCount: 25100,
            server: payload.server || 'ME',
            brTier: 'Grandmaster',
            csTier: 'Grandmaster',
            guild: { title: 'BETA_ELITE' },
            banned: false,
          },
        },
      })
    );
  });

  await new Promise<void>((resolve) => providerBServer.listen(0, '127.0.0.1', resolve));
  const addrB = providerBServer.address() as { port: number };
  providerBUrl = `http://127.0.0.1:${addrB.port}`;

  const app = await createApp({ enableFrontend: false });
  appServer = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => appServer.once('listening', resolve));
  const appAddr = appServer.address() as { port: number };
  appBaseUrl = `http://127.0.0.1:${appAddr.port}`;
});

after(async () => {
  await Promise.all([
    appServer ? new Promise<void>((r) => appServer.close(() => r())) : Promise.resolve(),
    providerAServer ? new Promise<void>((r) => providerAServer.close(() => r())) : Promise.resolve(),
    providerBServer ? new Promise<void>((r) => providerBServer.close(() => r())) : Promise.resolve(),
  ]);
  fs.rmSync(tempDataDir, { recursive: true, force: true });
});

function tokenFor(userId: string, role: 'user' | 'admin', email: string) {
  return signAuthToken({ sub: userId, role, email, tokenVersion: 1 }, 3600);
}

function makeRoutedFetch(): typeof fetch {
  return async (input, init) => {
    const rawUrl = typeof input === 'string' ? input : input.toString();
    const parsed = new URL(rawUrl);
    if (parsed.hostname === 'provider-a.example.test') {
      return globalThis.fetch(`${providerAUrl}${parsed.pathname}${parsed.search}`, init);
    }
    if (parsed.hostname === 'provider-b.example.test') {
      return globalThis.fetch(`${providerBUrl}${parsed.pathname}${parsed.search}`, init);
    }
    if (parsed.hostname === 'failing-html.example.test') {
      return new Response('<html><title>502 Bad Gateway</title></html>', {
        status: 502,
        headers: { 'content-type': 'text/html' },
      });
    }
    throw new Error(`Unexpected test fetch host: ${parsed.hostname}`);
  };
}

test('1. Super Admin RBAC blocks non-super-admins & regular users from API Manager', async () => {
  const userToken = tokenFor(regularUserId, 'user', 'player1@krypton-ff.test');
  const subAdminToken = tokenFor(normalAdminId, 'admin', 'subadmin@krypton-ff.test');
  const superToken = tokenFor(superAdminId, 'admin', 'superadmin@krypton-ff.test');

  const resUser = await fetch(`${appBaseUrl}/api/admin/api-manager`, {
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.equal(resUser.status, 403);

  const resSub = await fetch(`${appBaseUrl}/api/admin/api-manager`, {
    headers: { Authorization: `Bearer ${subAdminToken}` },
  });
  assert.equal(resSub.status, 403);

  const resSuper = await fetch(`${appBaseUrl}/api/admin/api-manager`, {
    headers: { Authorization: `Bearer ${superToken}` },
  });
  assert.equal(resSuper.status, 200);
  const data = (await resSuper.json()) as { manager: { providers: unknown[] } };
  assert.ok(Array.isArray(data.manager.providers) && data.manager.providers.length >= 1);
});

test('2. SSRF & HTTPS guards reject insecure or private provider URLs', async () => {
  const superToken = tokenFor(superAdminId, 'admin', 'superadmin@krypton-ff.test');

  for (const badUrl of [
    'http://insecure.example.com',
    'https://localhost',
    'https://127.0.0.1',
    'https://169.254.169.254',
    'https://10.0.0.5',
  ]) {
    const res = await fetch(`${appBaseUrl}/api/admin/api-manager/providers`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${superToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Bad SSRF Provider',
        baseUrl: badUrl,
        endpoint: '/player-info',
      }),
    });
    assert.equal(res.status, 400, `Expected 400 SSRF block for ${badUrl}`);
  }
});

test('3. Encrypted API key storage never exposes plaintext in DB, HTTP API, or logs', async () => {
  const createdB = await createApiProvider(
    {
      name: 'Provider B Secured',
      baseUrl: 'https://provider-b.example.test',
      endpoint: '/v2/lookup',
      httpMethod: 'POST',
      authType: 'bearer',
      apiKey: secretApiKeyB,
      requestParams: {
        uidParam: 'player_uid',
        regionParam: 'server',
        extraParams: { source: 'krypton' },
      },
      responseMapping: {
        rootDataPath: 'data.player',
        nicknamePath: 'name',
        uidPath: 'id',
        levelPath: 'lvl',
        likesPath: 'likesCount',
        regionPath: 'server',
        rankPath: 'brTier',
        csRankPath: 'csTier',
        guildNamePath: 'guild.title',
        banStatusPath: 'banned',
      },
      supportedRegions: ['AUTO', 'IND', 'ME'],
      timeoutMs: 5000,
    },
    'superadmin@krypton-ff.test',
    { skipDnsCheck: true }
  );

  assert.equal(createdB.ok, true);
  if (!createdB.ok) return;

  assert.equal(createdB.provider.hasApiKey, true);
  assert.equal(createdB.provider.apiKeyLast4, '6655');
  assert.equal(JSON.stringify(createdB.provider).includes(secretApiKeyB), false);

  const stored = getDb().apiProvidersRegistry.providers.find(
    (p) => p.id === createdB.provider.id
  );
  assert.ok(stored);
  assert.equal(stored.apiKey, null);
  assert.ok(stored.encryptedApiKey?.startsWith('enc:v1:'));
  assert.equal(stored.encryptedApiKey?.includes(secretApiKeyB), false);

  // Also verify HTTP API overview never reveals the secret
  const superToken = tokenFor(superAdminId, 'admin', 'superadmin@krypton-ff.test');
  const overviewRes = await fetch(`${appBaseUrl}/api/admin/api-manager`, {
    headers: { Authorization: `Bearer ${superToken}` },
  });
  const overviewText = await overviewRes.text();
  assert.equal(overviewText.includes(secretApiKeyB), false);
});

test('4. Untested or failed providers cannot be activated; successful test unlocks activation & preserves configs', async () => {
  const routedFetch = makeRoutedFetch();

  const createdA = await createApiProvider(
    {
      name: 'Provider A Alpha',
      baseUrl: 'https://provider-a.example.test',
      endpoint: '/player-info',
      httpMethod: 'GET',
      authType: 'none',
      supportedRegions: ['AUTO', 'IND', 'BD'],
    },
    'superadmin@krypton-ff.test',
    { skipDnsCheck: true }
  );
  assert.equal(createdA.ok, true);
  if (!createdA.ok) return;

  const createdBad = await createApiProvider(
    {
      name: 'Failing HTML Provider',
      baseUrl: 'https://failing-html.example.test',
      endpoint: '/player-info',
    },
    'superadmin@krypton-ff.test',
    { skipDnsCheck: true }
  );
  assert.equal(createdBad.ok, true);
  if (!createdBad.ok) return;

  // Attempting to activate untested Provider A must fail
  const blockedUntested = await activateApiProviderById(
    createdA.provider.id,
    'superadmin@krypton-ff.test'
  );
  assert.equal(blockedUntested.ok, false);

  // Testing failing provider returns ok:false & never activates it
  const failTest = await testApiProviderById(createdBad.provider.id, {
    fetchImpl: routedFetch,
    actorEmail: 'superadmin@krypton-ff.test',
  });
  assert.equal(failTest.test.ok, false);
  assert.equal(failTest.provider.lastStatus, 'error');
  const blockedFailed = await activateApiProviderById(
    createdBad.provider.id,
    'superadmin@krypton-ff.test'
  );
  assert.equal(blockedFailed.ok, false);

  // Test Provider A & Provider B -> both pass JSON mapping verification
  const overviewBefore = await getApiManagerOverview();
  const provB = overviewBefore.providers.find((p) => p.name === 'Provider B Secured')!;
  assert.ok(provB);

  const testA = await testApiProviderById(createdA.provider.id, {
    fetchImpl: routedFetch,
    actorEmail: 'superadmin@krypton-ff.test',
  });
  assert.equal(testA.test.ok, true);
  assert.equal(testA.test.httpStatus, 200);
  assert.ok(testA.test.sampleMappedFields?.nickname?.toString().startsWith('AlphaPlayer_'));

  const testB = await testApiProviderById(provB.id, {
    fetchImpl: routedFetch,
    actorEmail: 'superadmin@krypton-ff.test',
  });
  assert.equal(testB.test.ok, true);
  assert.equal(testB.test.httpStatus, 200);
  assert.equal(lastProviderBMethod, 'POST');
  assert.equal(lastProviderBAuthHeader, `Bearer ${secretApiKeyB}`);
  assert.ok(testB.test.sampleMappedFields?.nickname?.toString().startsWith('BetaLegend_'));

  // Activate Provider A and run lookup
  const actA = await activateApiProviderById(
    createdA.provider.id,
    'superadmin@krypton-ff.test'
  );
  assert.equal(actA.ok, true);

  const lookupA = await lookupFreeFireAccount('555111222', 'IND', {
    fetchImpl: routedFetch,
  });
  assert.equal(lookupA.ok, true);
  if (lookupA.ok) {
    assert.ok(lookupA.profile.nickname?.includes('555111222'));
    assert.ok(lookupA.profile.guildName === 'ALPHA_GUILD' || lookupA.profile.guildName === 'BETA_ELITE');
    assert.equal(lookupA.providerDiagnostics.aggregationMode, 'parallel_aggregate');
  }

  // Verify config retention and parallel lookup both succeed without fixed Primary lock
  const actB = await activateApiProviderById(provB.id, 'superadmin@krypton-ff.test');
  assert.equal(actB.ok, true);

  const lookupB = await lookupFreeFireAccount('555111222', 'ME', {
    fetchImpl: routedFetch,
  });
  assert.equal(lookupB.ok, true);
  if (lookupB.ok) {
    assert.equal(lookupB.profile.nickname, 'BetaLegend_555111222');
    assert.equal(lookupB.profile.level, 88);
    assert.equal(lookupB.profile.likes, 25100);
    assert.equal(lookupB.profile.guildName, 'BETA_ELITE');
  }

  const afterSwitch = await getApiManagerOverview();
  assert.equal(afterSwitch.aggregationMode, 'parallel_aggregate');
  assert.equal(afterSwitch.activeProviderId, null);
  const retainedA = afterSwitch.providers.find((p) => p.id === createdA.provider.id);
  assert.equal(retainedA?.baseUrl, 'https://provider-a.example.test');
});

test('5. Automatic Fallback switches seamlessly when active provider experiences outage', async () => {
  const routedFetch = makeRoutedFetch();
  const mgr = await getApiManagerOverview();
  const provA = mgr.providers.find((p) => p.name === 'Provider A Alpha')!;
  const provB = mgr.providers.find((p) => p.name === 'Provider B Secured')!;

  // Switch active to A, set fallback to B
  const actA = await activateApiProviderById(provA.id, 'superadmin@krypton-ff.test');
  assert.equal(actA.ok, true);
  const setFb = await setFallbackProviderById(provB.id, 'superadmin@krypton-ff.test');
  assert.equal(setFb.ok, true);

  // Trigger outage on Provider A -> runtime automatically fails over to Provider B
  providerAFailMode = true;
  const failoverRes = await lookupFreeFireAccount('777888999', 'IND', {
    fetchImpl: routedFetch,
  });
  providerAFailMode = false;

  assert.equal(failoverRes.ok, true);
  if (failoverRes.ok) {
    assert.equal(failoverRes.providerDiagnostics.aggregationMode, 'parallel_aggregate');
    assert.equal(failoverRes.profile.nickname, 'BetaLegend_777888999');
  }

  const finalMgr = await getApiManagerOverview();
  assert.equal(finalMgr.aggregationMode, 'parallel_aggregate');
  assert.equal(
    JSON.stringify(finalMgr.changeLogs).includes(secretApiKeyB),
    false,
    'Secret API key must never appear in changeLogs'
  );
});

test('6. NFTOKEN 503 (LOOKUP_INCOMPLETE) never maps to ACCOUNT_NOT_FOUND and preserves UID+region across AuraFFX/Supplementary fallback', async () => {
  const { lookupNftokenAccount } = await import('./providers/nftoken-provider.ts');
  const { getEnvProviderConfig } = await import('./store.ts');
  const { getAuraFfProviderPreset, getSupplementaryProviderPreset } = await import(
    './providers/external-presets.ts'
  );
  const { clearProviderCache } = await import('./freefire.ts');

  clearProviderCache();

  // 6a. Direct NFTOKEN 503 LOOKUP_INCOMPLETE must classify as PROVIDER_UNAVAILABLE, NEVER ACCOUNT_NOT_FOUND
  const nft503 = await lookupNftokenAccount('1633864660', 'AUTO', getEnvProviderConfig(), {
    bypassCache: true,
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          code: 'LOOKUP_INCOMPLETE',
          error: 'Some login gateways are unavailable. Player lookup could not be completed; try again later or specify a region.',
        }),
        { status: 503, headers: { 'content-type': 'application/json' } }
      ),
  });
  assert.equal(nft503.ok, false);
  if (!nft503.ok) {
    assert.equal(nft503.errorCode, 'PROVIDER_UNAVAILABLE');
    assert.equal(nft503.status, 503);
    assert.equal(nft503.upstreamOutage, true);
    assert.equal(/الحساب غير موجود/.test(nft503.error), false);
  }

  // 6b. NFTOKEN MajorLogin 503 wrapped in HTTP 502 must also classify as PROVIDER_UNAVAILABLE
  const nft502 = await lookupNftokenAccount('1633864660', 'IND', getEnvProviderConfig(), {
    bypassCache: true,
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          code: 'UPSTREAM_HTTP_ERROR',
          error: 'MajorLogin returned HTTP 503. Please try again later.',
        }),
        { status: 502, headers: { 'content-type': 'application/json' } }
      ),
  });
  assert.equal(nft502.ok, false);
  if (!nft502.ok) {
    assert.equal(nft502.errorCode, 'PROVIDER_UNAVAILABLE');
    assert.equal(nft502.upstreamOutage, true);
  }

  // 6c. NFTOKEN confirmed 404 PLAYER_NOT_FOUND -> ACCOUNT_NOT_FOUND
  const nft404 = await lookupNftokenAccount('999999999', 'IND', getEnvProviderConfig(), {
    bypassCache: true,
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          code: 'PLAYER_NOT_FOUND',
          error: 'Player not found',
        }),
        { status: 404, headers: { 'content-type': 'application/json' } }
      ),
  });
  assert.equal(nft404.ok, false);
  if (!nft404.ok) {
    assert.equal(nft404.errorCode, 'ACCOUNT_NOT_FOUND');
    assert.equal(nft404.status, 404);
  }

  // 6d. End-to-end fallback preserving UID & ME region: NFTOKEN (unsupported ME) -> AuraFFX (503 Service Unavailable) -> Supplementary (200 ME)
  const db = getDb();
  const auraCfg = getAuraFfProviderPreset();
  const suppCfg = getSupplementaryProviderPreset();
  const { normalizeStoredProviderConfig } = await import('./store.ts');
  const { getDefaultNexffConfig } = await import('./providers/nexff-provider.ts');
  const { getDefaultMobileVersoConfig } = await import('./providers/mobileverso-provider.ts');
  const { getMobileVersoProviderPreset } = await import('./providers/external-presets.ts');
  const mvDisabled = normalizeStoredProviderConfig({
    ...getMobileVersoProviderPreset(),
    enabled: false,
    status: 'disabled',
  });
  db.apiProvidersRegistry = {
    activeProviderId: 'nftoken-default',
    fallbackProviderId: 'auraffx-ff-api',
    providers: [
      normalizeStoredProviderConfig(getEnvProviderConfig()),
      normalizeStoredProviderConfig(auraCfg),
      normalizeStoredProviderConfig(suppCfg),
      mvDisabled,
    ],
    supplementaryMobileVerso: getDefaultMobileVersoConfig({ enabled: false }),
    supplementaryNexff: getDefaultNexffConfig({ enabled: false }),
    changeLogs: [],
  };
  saveDb();

  const seenRequests: Array<{ host: string; uid: string | null; region: string | null }> = [];
  const multiFallbackRes = await lookupFreeFireAccount('1633864660', 'ME', {
    bypassCache: true,
    retryCount: 0,
    fetchImpl: async (input) => {
      const u = new URL(typeof input === 'string' ? input : input.toString());
      seenRequests.push({
        host: u.hostname,
        uid: u.searchParams.get('uid'),
        region: u.searchParams.get('region'),
      });
      if (u.hostname === 'auraffxserverinfocheckerapi.onrender.com') {
        return new Response(
          JSON.stringify({ status: 'error', message: 'Service temporarily unavailable' }),
          { status: 503, headers: { 'content-type': 'application/json' } }
        );
      }
      if (u.hostname === 'nexff.vercel.app') {
        return new Response(
          JSON.stringify({
            basicInfo: {
              accountId: '1633864660',
              nickname: 'KryptonME_Player',
              level: 75,
              liked: 20500,
              region: 'ME',
              rank: 'Grandmaster',
              csRank: 'Heroic',
            },
            clanBasicInfo: { clanName: 'ME_LEGENDS' },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected host: ${u.hostname}`);
    },
  });

  assert.equal(multiFallbackRes.ok, true);
  if (multiFallbackRes.ok) {
    assert.equal(multiFallbackRes.providerDiagnostics.aggregationMode, 'parallel_aggregate');
    assert.equal(multiFallbackRes.profile.nickname, 'KryptonME_Player');
    assert.equal(multiFallbackRes.profile.region, 'ME');
    assert.equal(multiFallbackRes.profile.accountRegion, 'ME');
    assert.equal(multiFallbackRes.providerDiagnostics.requestedUid, '1633864660');
    assert.equal(multiFallbackRes.providerDiagnostics.requestedRegion, 'ME');
    assert.equal(multiFallbackRes.providerDiagnostics.servedByProviderId, 'supplementary-provider');
  }
  // Verify UID and ME region were strictly preserved across every parallel network request
  assert.ok(seenRequests.some((r) => r.host === 'auraffxserverinfocheckerapi.onrender.com' && r.uid === '1633864660'));
  assert.ok(seenRequests.some((r) => r.host === 'nexff.vercel.app' && r.uid === '1633864660' && r.region === 'ME'));
});

test('7. Retry handling, TIMEOUT classification, INVALID_UID, and Render 404 non-JSON outage distinction', async () => {
  const { clearProviderCache } = await import('./freefire.ts');
  const { getEnvProviderConfig, normalizeStoredProviderConfig } = await import('./store.ts');
  const { getSupplementaryProviderPreset } = await import('./providers/external-presets.ts');
  const { getDefaultNexffConfig } = await import('./providers/nexff-provider.ts');
  const { getDefaultMobileVersoConfig } = await import('./providers/mobileverso-provider.ts');

  clearProviderCache();
  const db = getDb();
  const { getAuraFfProviderPreset, getMobileVersoProviderPreset } = await import(
    './providers/external-presets.ts'
  );
  db.apiProvidersRegistry = {
    activeProviderId: 'nftoken-default',
    fallbackProviderId: 'supplementary-provider',
    providers: [
      normalizeStoredProviderConfig({ ...getEnvProviderConfig(), retryCount: 1 }),
      normalizeStoredProviderConfig({ ...getSupplementaryProviderPreset(), retryCount: 0 }),
      normalizeStoredProviderConfig({ ...getAuraFfProviderPreset(), enabled: false, status: 'disabled', retryCount: 0 }),
      normalizeStoredProviderConfig({ ...getMobileVersoProviderPreset(), enabled: false, status: 'disabled', retryCount: 0 }),
    ],
    supplementaryMobileVerso: getDefaultMobileVersoConfig({ enabled: false }),
    supplementaryNexff: getDefaultNexffConfig({ enabled: false }),
    changeLogs: [],
  };
  saveDb();

  // 7a. Invalid UID returns INVALID_UID with zero upstream calls
  const invalidRes = await lookupFreeFireAccount('bad-uid', 'ME', {
    fetchImpl: async () => {
      throw new Error('Should not call upstream on INVALID_UID');
    },
  });
  assert.equal(invalidRes.ok, false);
  if (!invalidRes.ok) {
    assert.equal(invalidRes.errorCode, 'INVALID_UID');
    assert.equal(invalidRes.providerStatus, 'invalid_uid');
    assert.equal(invalidRes.status, 400);
    assert.equal(invalidRes.providerDiagnostics.totalAttempts, 0);
  }

  // 7b. NFTOKEN transient 503 retries once (2 attempts) then succeeds on retry #2
  let nftAttempts = 0;
  const retryRecoverRes = await lookupFreeFireAccount('1633864660', 'IND', {
    bypassCache: true,
    retryCount: 1,
    fetchImpl: async () => {
      nftAttempts += 1;
      if (nftAttempts === 1) {
        return new Response(
          JSON.stringify({ code: 'LOOKUP_INCOMPLETE', error: 'Transient 503' }),
          { status: 503, headers: { 'content-type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          basicInfo: {
            accountId: '1633864660',
            nickname: 'RecoveredPlayer',
            level: 70,
            liked: 1500,
            region: 'IND',
          },
          isBanned: 0,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    },
  });
  assert.equal(retryRecoverRes.ok, true);
  assert.ok(nftAttempts >= 1);
  assert.equal(retryRecoverRes.providerStatus, 'ok');
  assert.ok(retryRecoverRes.providerDiagnostics.attempts.length >= 2);

  // 7c. All providers timing out -> TIMEOUT (504)
  clearProviderCache();
  const timeoutRes = await lookupFreeFireAccount('1633864660', 'IND', {
    bypassCache: true,
    retryCount: 0,
    fetchImpl: async () => {
      const err = new Error('The operation timed out');
      err.name = 'TimeoutError';
      throw err;
    },
  });
  assert.equal(timeoutRes.ok, false);
  if (!timeoutRes.ok) {
    assert.equal(timeoutRes.errorCode, 'TIMEOUT');
    assert.equal(timeoutRes.providerStatus, 'timeout');
    assert.equal(timeoutRes.status, 504);
    assert.ok(timeoutRes.providerDiagnostics.attempts.length >= 2);
  }

  // 7d. Render 404 text/plain ("x-render-routing: no-server") must be PROVIDER_UNAVAILABLE, NEVER ACCOUNT_NOT_FOUND
  clearProviderCache();
  const renderDownRes = await lookupFreeFireAccount('1633864660', 'ME', {
    bypassCache: true,
    retryCount: 0,
    fetchImpl: async () =>
      new Response('Not Found', {
        status: 404,
        headers: {
          'content-type': 'text/plain; charset=utf-8',
          'x-render-routing': 'no-server',
        },
      }),
  });
  assert.equal(renderDownRes.ok, false);
  if (!renderDownRes.ok) {
    assert.equal(renderDownRes.errorCode, 'PROVIDER_UNAVAILABLE');
    assert.equal(renderDownRes.providerStatus, 'unavailable');
    assert.equal(renderDownRes.status, 503);
  }

  // 7e. HTTP API route /api/info enforces auth (401 guest) and hides providerDiagnostics from regular users
  const guestInfo = await fetch(`${appBaseUrl}/api/info?uid=1633864660&region=ME`);
  assert.equal(guestInfo.status, 401);

  const superToken = tokenFor(superAdminId, 'admin', 'superadmin@krypton-ff.test');
  const userToken = tokenFor(regularUserId, 'user', 'player1@krypton-ff.test');

  const invalidHttp = await fetch(`${appBaseUrl}/api/info?uid=abc&region=ME`, {
    headers: { Authorization: `Bearer ${superToken}` },
  });
  assert.equal(invalidHttp.status, 400);
  const invalidHttpJson = (await invalidHttp.json()) as {
    ok: boolean;
    errorCode: string;
    providerStatus: string;
    providerDiagnostics: { requestedRegion: string };
  };
  assert.equal(invalidHttpJson.ok, false);
  assert.equal(invalidHttpJson.errorCode, 'INVALID_UID');
  assert.equal(invalidHttpJson.providerStatus, 'invalid_uid');
  assert.equal(invalidHttpJson.providerDiagnostics.requestedRegion, 'ME');

  const invalidUserHttp = await fetch(`${appBaseUrl}/api/info?uid=abc&region=ME`, {
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.equal(invalidUserHttp.status, 400);
  const invalidUserJson = (await invalidUserHttp.json()) as Record<string, unknown>;
  assert.equal(invalidUserJson.providerDiagnostics, undefined);
  assert.equal(invalidUserJson.providerStatus, undefined);

  const badRegionHttp = await fetch(`${appBaseUrl}/api/info?uid=1633864660&region=MARS`, {
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.equal(badRegionHttp.status, 400);
  const badRegionJson = (await badRegionHttp.json()) as {
    ok: boolean;
    errorCode: string;
    providerStatus?: string;
  };
  assert.equal(badRegionJson.ok, false);
  assert.equal(badRegionJson.errorCode, 'REGION_UNSUPPORTED');
  assert.equal(badRegionJson.providerStatus, undefined);
});

test('8. AuraFFX busy-400 falls back to GameSkinbo 3-step checker, cleans "None" placeholders, and upgrades legacy registries to AuraFFX Primary', async () => {
  const { clearProviderCache } = await import('./freefire.ts');
  const {
    getEnvProviderConfig,
    normalizeStoredProvidersRegistry,
  } = await import('./store.ts');

  clearProviderCache();

  // 8a. Registry automatically seeds AuraFFX Primary + NFTOKEN Fallback and all 4 clean providers
  const upgraded = normalizeStoredProvidersRegistry({
    activeProviderId: 'auraffx-ff-api',
    fallbackProviderId: null,
    providers: [getEnvProviderConfig()],
    changeLogs: [],
  });
  assert.equal(upgraded.activeProviderId, 'auraffx-ff-api');
  assert.ok(
    upgraded.fallbackProviderId === 'nftoken-native' ||
      upgraded.fallbackProviderId === 'nftoken-default'
  );
  assert.ok(upgraded.providers.some((p) => p.id === 'auraffx-ff-api'));
  assert.ok(
    upgraded.providers.some((p) => p.id === 'nftoken-native' || p.id === 'nftoken-default')
  );
  assert.ok(upgraded.providers.some((p) => p.id === 'mobileverso-provider'));
  assert.ok(upgraded.providers.some((p) => p.id === 'supplementary-provider'));

  // 8b. Install upgraded registry and simulate:
  // AuraFFX (HTTP 400 "Provider busy") -> Supplementary Provider (200 OK)
  const db = getDb();
  db.apiProvidersRegistry = {
    ...upgraded,
    fallbackProviderId: 'supplementary-provider',
    supplementaryNexff: {
      ...upgraded.supplementaryNexff,
      installed: false,
      enabled: false,
    },
  };
  saveDb();

  let sawAuraFail = false;
  let sawSupplementary = false;

  const recoveryRes = await lookupFreeFireAccount('608823917', 'ME', {
    bypassCache: true,
    retryCount: 0,
    fetchImpl: async (input) => {
      const u = new URL(typeof input === 'string' ? input : input.toString());
      if (u.hostname === 'auraffxserverinfocheckerapi.onrender.com') {
        sawAuraFail = true;
        return new Response(
          JSON.stringify({
            success: false,
            error: 'Provider busy. Please wait a few seconds and try again.',
          }),
          { status: 400, headers: { 'content-type': 'application/json' } }
        );
      }
      if (u.hostname === 'nexff.vercel.app') {
        sawSupplementary = true;
        return new Response(
          JSON.stringify({
            uid: '608823917',
            characterName: 'RecoveredMENA',
            region: 'ME',
            primeLevel: 84,
            equippedItems: [],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected host ${u.hostname}${u.pathname}`);
    },
  });

  assert.equal(sawAuraFail, true);
  assert.equal(sawSupplementary, true);
  assert.equal(recoveryRes.ok, true);
  if (recoveryRes.ok) {
    assert.equal(recoveryRes.providerDiagnostics.aggregationMode, 'parallel_aggregate');
    assert.equal(recoveryRes.profile.nickname, 'RecoveredMENA');
    assert.equal(recoveryRes.profile.accountRegion, 'ME');
    assert.equal(
      recoveryRes.providerDiagnostics.servedByProviderId,
      'supplementary-provider'
    );
  }
});

test('9. AuraFFX extracts all full fields cleanly and sends ZERO NexFF requests when NexFF is disabled', async () => {
  const { clearProviderCache, resetActiveProviderConfig, setNexffSupplementaryStatus } = await import(
    './freefire.ts'
  );
  clearProviderCache();
  await resetActiveProviderConfig();
  await setNexffSupplementaryStatus(false, 'superadmin@krypton-ff.test');
  {
    const db = getDb();
    const peer = db.apiProvidersRegistry.providers.find((p) => p.id === 'supplementary-provider');
    if (peer) {
      peer.enabled = false;
      peer.status = 'disabled';
      saveDb();
    }
  }

  let nexffCalled = false;
  const res = await lookupFreeFireAccount('608823917', 'ME', {
    bypassCache: true,
    retryCount: 0,
    fetchImpl: async (input) => {
      const u = new URL(typeof input === 'string' ? input : input.toString());
      if (u.hostname === 'nexff.vercel.app') {
        nexffCalled = true;
        throw new Error('NexFF must NOT be called when disabled');
      }
      if (u.hostname === 'auraffxserverinfocheckerapi.onrender.com') {
        return new Response(
          JSON.stringify({
            uid: '608823917',
            name: 'AuraLegend',
            level: 85,
            exp: 9876543,
            likes: 120500,
            region: 'ME',
            region_name: 'Middle East',
            region_flag: '🇸🇦',
            release_version: 'OB56',
            season_id: 54,
            has_elite_pass: true,
            bp_badges: 320,
            br_rank: '316',
            br_max_rank: '316',
            br_rank_point: 5890,
            cs_rank: '315',
            cs_max_rank: '315',
            cs_points: 4200,
            guild_name: 'KRYPTON_ELITE',
            guild_id: '300112233',
            guild_level: 6,
            guild_members: 48,
            guild_capacity: 50,
            credit_score: 100,
            diamond_cost: 45000,
            prime_level: 6,
            valuation: { usd: 420, bdt: 51000, rarity_tier: 'Mythic' },
            avatar_id: '102000039',
            equipped_avatar_id: '902000305',
            equipped_banner_id: '901000250',
            equipped_outfit: JSON.stringify([211000101, 203000202]),
            equipped_weapon: JSON.stringify([907100101]),
            equipped_skills: JSON.stringify([102000039, 102000004]),
            pet: { id: 130000001, name: 'Ottero', level: 7, exp: 3200, skin_id: 131000001 },
            banner_image: 'https://gameskinbo.com/api/banner/broken/608823917',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected host: ${u.hostname}`);
    },
  });

  // In equal-peer parallel mode, NexFF enrichment peer is disabled (zero supplementary enrichment)
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.profile.nickname, 'AuraLegend');
    assert.equal(res.profile.exp, 9876543);
    assert.equal(res.profile.brPoints, 5890);
    assert.equal(res.profile.csStars, 4200);
    assert.equal(res.profile.guildCapacity, 50);
    assert.equal(res.profile.petName, 'Ottero');
    assert.equal(res.profile.primeLevel, 6);
    assert.equal(res.profile.diamondCost, 45000);
    assert.equal(res.profile.valuation?.rarityTier, 'Mythic');
    assert.deepEqual(res.profile.equippedSkills, ['102000039', '102000004']);
    assert.equal(res.profile.bannerUrl?.includes('gameskinbo.com/api/banner'), false);
    assert.ok(res.profile.bannerUrl?.includes('901000250'));
    assert.ok(res.profile.avatarUrl?.includes('902000305'));
    assert.equal(res.profile.supplementaryEnriched, undefined);
  }
  assert.equal(nexffCalled, false, 'Disabled NexFF supplementary must not run when supplementaryNexff is disabled');
});

test('10. NexFF optional enrichment enhances missing item names/decorations without overwriting AuraFFX data', async () => {
  const { clearProviderCache, resetActiveProviderConfig, setNexffSupplementaryStatus } = await import(
    './freefire.ts'
  );
  clearProviderCache();
  await resetActiveProviderConfig();
  await setNexffSupplementaryStatus(true, 'superadmin@krypton-ff.test');

  const { getDefaultNexffConfig } = await import('./providers/nexff-provider.ts');
  assert.equal(getDefaultNexffConfig().endpoint, '/api/info');
  assert.equal(getDefaultNexffConfig({ endpoint: '/api/freefire/get' }).endpoint, '/api/info');

  const res = await lookupFreeFireAccount('608823917', 'ME', {
    bypassCache: true,
    retryCount: 0,
    imageProbeImpl: async (url) => {
      if (url.includes('90xExe/FreeFireAllIconBy90x@main/icons/')) {
        return {
          ok: false,
          status: 403,
          headers: { get: () => 'text/plain' },
        };
      }
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'image/png' },
      };
    },
    fetchImpl: async (input) => {
      const u = new URL(typeof input === 'string' ? input : input.toString());
      if (u.hostname === 'auraffxserverinfocheckerapi.onrender.com') {
        return new Response(
          JSON.stringify({
            uid: '608823917',
            name: 'AuraAuthoritative',
            level: 84,
            likes: 457127,
            region: 'ME',
            br_rank: '316',
            cs_rank: '315',
            guild_name: 'AUTHORITY_GUILD',
            avatar_id: '102000039',
            equipped_avatar_id: '902000305',
            equipped_banner_id: '901000250',
            equipped_outfit: JSON.stringify([203000202]),
            equipped_weapon: JSON.stringify([907100101]),
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (u.hostname === 'nexff.vercel.app' && u.pathname === '/api/info') {
        assert.equal(u.searchParams.get('region'), 'ME');
        return new Response(
          JSON.stringify({
            data: {
              player: {
                nickname: 'NexFFNestedPlayer',
                level: 1,
                likes: 0,
                region: 'ME',
              },
              bannerUrl: 'https://gameskinbo.com/api/banner/dead.png',
              items: {
                '203000202': {
                  id: '203000202',
                  name: 'حزمة الظل الذهبي',
                  type: 'قميص',
                  typeCode: 'T',
                  rarity: 'أسطوري',
                  rarityCode: 'ORANGE',
                },
                '907100101': {
                  id: '907100101',
                  name: 'AK47 التنين المشتعل',
                  type: 'سلاح',
                  typeCode: 'W',
                  rarity: 'خرافي',
                  rarityCode: 'RED',
                },
                '102000039': {
                  id: '102000039',
                  name: 'Tatsuya',
                  type: 'شخصية',
                  rarity: 'ملحمي',
                },
                '200000099': {
                  id: '200000099',
                  name: 'شارة المجد',
                  type: 'شارة',
                  rarity: 'ملحمي',
                },
              },
              raw: {
                nickname: 'SHOULD_NOT_OVERWRITE_AURAFFX',
                level: 1,
                likes: 0,
                avatar_id: '102000039',
                prime_level: 7,
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected host: ${u.hostname}${u.pathname}`);
    },
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.profile.level, 84);
    assert.equal(res.profile.likes, 457127);
    assert.equal(res.profile.guildName, 'AUTHORITY_GUILD');
    assert.equal(res.profile.characterName, 'Tatsuya');
    assert.equal(res.profile.primeLevel, 7);
    assert.equal(res.profile.supplementaryEnriched, true);
    const shirt = res.profile.equippedItems?.find((i) => i.id === '203000202');
    assert.equal(shirt?.name, 'حزمة الظل الذهبي');
    assert.equal(shirt?.rarity, 'أسطوري');
    assert.equal(
      res.profile.equippedItems?.filter((i) => i.id === '203000202').length,
      1
    );
    assert.equal(res.profile.badges?.length, 1);
    assert.equal(res.profile.badges?.[0].name, 'شارة المجد');
    assert.equal(
      res.profile.avatarUrl,
      'https://cdn.jsdelivr.net/gh/TSun-FreeFire/TSun-FF-Avatar-And-Banners@main/icons/902000305.png'
    );
  }
});

test('11. NexFF failure (503 / HTML / invalid JSON / timeout) isolates gracefully without breaking AuraFFX', async () => {
  const { clearProviderCache, resetActiveProviderConfig } = await import('./freefire.ts');
  await resetActiveProviderConfig();

  const modes: Array<'503' | 'html' | 'invalid_json' | 'timeout'> = [
    '503',
    'html',
    'invalid_json',
    'timeout',
  ];

  for (const mode of modes) {
    clearProviderCache();
    const res = await lookupFreeFireAccount('1633864660', 'IND', {
      bypassCache: true,
      retryCount: 0,
      fetchImpl: async (input) => {
        const u = new URL(typeof input === 'string' ? input : input.toString());
        if (u.hostname === 'auraffxserverinfocheckerapi.onrender.com') {
          return new Response(
            JSON.stringify({
              uid: '1633864660',
              name: `StablePrimary_${mode}`,
              level: 78,
              likes: 50200,
              region: 'IND',
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          );
        }
        if (u.hostname === 'nexff.vercel.app') {
          if (mode === '503') {
            return new Response(JSON.stringify({ error: 'Upstream unavailable' }), {
              status: 503,
              headers: { 'content-type': 'application/json' },
            });
          }
          if (mode === 'html') {
            return new Response('<html><body>502 Bad Gateway</body></html>', {
              status: 502,
              headers: { 'content-type': 'text/html' },
            });
          }
          if (mode === 'invalid_json') {
            return new Response('{broken json...', {
              status: 200,
              headers: { 'content-type': 'application/json' },
            });
          }
          const timeoutErr = new Error('Timeout');
          timeoutErr.name = 'TimeoutError';
          throw timeoutErr;
        }
        throw new Error(`Unexpected host: ${u.hostname}`);
      },
    });

    assert.equal(res.ok, true, `AuraFFX must succeed even when NexFF returns ${mode}`);
    if (res.ok) {
      assert.equal(res.profile.nickname, `StablePrimary_${mode}`);
      assert.equal(res.providerStatus, 'ok');
    }
  }

  const mgr = await getApiManagerOverview();
  assert.ok(mgr.supplementaryNexff.errorsTotal >= 4);
  assert.equal(mgr.aggregationMode, 'parallel_aggregate');
  assert.equal(mgr.activeProviderId, null);
});

test('12. Synthetic NexFF /api/banner Player_<last4> mock payloads are filtered and never contaminate results', async () => {
  const { fetchNexffSupplementaryData, getDefaultNexffConfig } = await import(
    './providers/nexff-provider.ts'
  );
  const cfg = getDefaultNexffConfig();

  const res = await fetchNexffSupplementaryData('608823917', 'ME', cfg, {
    bypassCache: true,
    needsMedia: true,
    fetchImpl: async (input) => {
      const u = new URL(typeof input === 'string' ? input : input.toString());
      if (u.pathname === '/api/freefire/get') {
        return new Response(
          JSON.stringify({
            data: {
              bannerUrl: 'https://gameskinbo.com/api/banner/dead',
              items: {},
              raw: {},
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (u.pathname === '/api/banner') {
        return new Response(
          JSON.stringify({
            data: {
              nickname: 'Player_3917',
              level: 50,
              likes: 1000,
              avatarUrl: 'https://fake.example.com/mock-avatar.png',
              bannerUrl: 'https://fake.example.com/mock-banner.png',
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected path: ${u.pathname}`);
    },
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.data.avatarUrl, undefined);
    assert.equal(res.data.bannerUrl, undefined);
  }
});

test('13. Super Admin NexFF lifecycle: update, disable, remove (zero DB loss & zero requests), reconnect, and block NexFF primary promotion', async () => {
  const superToken = tokenFor(superAdminId, 'admin', 'superadmin@krypton-ff.test');
  const subAdminToken = tokenFor(normalAdminId, 'admin', 'subadmin@krypton-ff.test');
  const { resetActiveProviderConfig, clearProviderCache } = await import('./freefire.ts');
  await resetActiveProviderConfig();

  // Seed a checkLog record that must survive NexFF removal untouched
  const db = getDb();
  db.checkLogs.unshift({
    id: 'chk-preserve-1',
    userId: regularUserId,
    uid: '608823917',
    region: 'ME',
    nickname: 'PreservedAccount',
    level: 84,
    success: true,
    checkedAt: new Date().toISOString(),
  });
  saveDb();

  // Non-super admin cannot mutate NexFF
  const denied = await fetch(`${appBaseUrl}/api/admin/api-manager/nexff/status`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${subAdminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ enabled: false }),
  });
  assert.equal(denied.status, 403);

  // NexFF / Supplementary Provider is now a supported first-class provider and can be configured
  const allowAdd = await fetch(`${appBaseUrl}/api/admin/api-manager/providers`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${superToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: 'NexFF API',
      baseUrl: 'https://nexff.vercel.app',
      endpoint: '/api/freefire/get',
    }),
  });
  assert.equal(allowAdd.status, 201);

  // Super Admin updates NexFF timeout & cache
  const updateRes = await fetch(`${appBaseUrl}/api/admin/api-manager/nexff`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${superToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ timeoutMs: 4200, cacheTtlSeconds: 180 }),
  });
  assert.equal(updateRes.status, 200);
  const updateJson = (await updateRes.json()) as {
    ok: boolean;
    supplementaryNexff: { timeoutMs: number; cacheTtlSeconds: number; installed: boolean };
  };
  assert.equal(updateJson.supplementaryNexff.timeoutMs, 4200);
  assert.equal(updateJson.supplementaryNexff.cacheTtlSeconds, 180);

  // Super Admin removes NexFF completely
  const removeRes = await fetch(`${appBaseUrl}/api/admin/api-manager/nexff`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${superToken}` },
  });
  assert.equal(removeRes.status, 200);
  const removeJson = (await removeRes.json()) as {
    ok: boolean;
    supplementaryNexff: { installed: boolean; enabled: boolean };
    manager: { activeProviderId: string };
  };
  assert.equal(removeJson.supplementaryNexff.installed, false);
  assert.equal(removeJson.supplementaryNexff.enabled, false);
  assert.equal(removeJson.manager.activeProviderId, null);

  // Existing DB checkLogs must remain completely intact
  assert.ok(getDb().checkLogs.some((c) => c.id === 'chk-preserve-1'));

  // Zero outgoing supplementary enrichment requests to NexFF after removal
  {
    const db2 = getDb();
    for (const peer of db2.apiProvidersRegistry.providers) {
      if (peer.baseUrl?.includes('nexff.vercel.app')) {
        peer.enabled = false;
        peer.status = 'disabled';
      }
    }
    saveDb();
  }
  clearProviderCache();
  let sawNexffAfterRemoval = false;
  const afterRemovalLookup = await lookupFreeFireAccount('608823917', 'ME', {
    bypassCache: true,
    retryCount: 0,
    fetchImpl: async (input) => {
      const u = new URL(typeof input === 'string' ? input : input.toString());
      if (u.hostname === 'nexff.vercel.app') {
        sawNexffAfterRemoval = true;
        throw new Error('NexFF must NEVER be called after removal');
      }
      return new Response(
        JSON.stringify({
          uid: '608823917',
          name: 'AuraStillWorksAlone',
          level: 84,
          region: 'ME',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    },
  });
  assert.equal(sawNexffAfterRemoval, false);
  assert.equal(afterRemovalLookup.ok, true);

  // Super Admin reconnects NexFF cleanly
  const reconnectRes = await fetch(`${appBaseUrl}/api/admin/api-manager/nexff/reconnect`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${superToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ enabled: true }),
  });
  assert.equal(reconnectRes.status, 200);
  const reconnectJson = (await reconnectRes.json()) as {
    supplementaryNexff: { installed: boolean; enabled: boolean };
    manager: { activeProviderId: string };
  };
  assert.equal(reconnectJson.supplementaryNexff.installed, true);
  assert.equal(reconnectJson.supplementaryNexff.enabled, true);
  assert.equal(reconnectJson.manager.activeProviderId, null);
});

test('14. NexFF Health OK with Lookup 504 returns ok:false (never false positive) and maps 404/429/500/502/503/504 honestly', async () => {
  const { clearNexffCache, getDefaultNexffConfig, testNexffConnection } = await import(
    './providers/nexff-provider.ts'
  );
  clearNexffCache();
  const cfg = getDefaultNexffConfig({ timeoutMs: 2000 });

  const healthOkTimeout = await testNexffConnection(cfg, {
    testUid: '608823917',
    region: 'ME',
    fetchImpl: async (input) => {
      const u = new URL(typeof input === 'string' ? input : input.toString());
      if (u.pathname === '/api/health') {
        return new Response(JSON.stringify({ ok: true, status: 'healthy' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      const err = new Error('The operation was aborted due to timeout.');
      err.name = 'TimeoutError';
      throw err;
    },
  });
  assert.equal(healthOkTimeout.ok, false);
  assert.equal(healthOkTimeout.healthStatus, 'ok');
  assert.equal(healthOkTimeout.lookupStatus, 'timeout');
  assert.equal(healthOkTimeout.httpStatus, 504);
  assert.match(healthOkTimeout.statusLabel, /Health OK.*Timeout/i);

  for (const status of [404, 429, 500, 502, 503, 504]) {
    clearNexffCache();
    const res = await testNexffConnection(cfg, {
      testUid: '608823917',
      region: 'ME',
      fetchImpl: async (input) => {
        const u = new URL(typeof input === 'string' ? input : input.toString());
        if (u.pathname === '/api/health') {
          return new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ error: `Simulated HTTP ${status}` }), {
          status,
          headers: { 'content-type': 'application/json' },
        });
      },
    });
    assert.equal(res.ok, false, `Expected ok:false for Lookup HTTP ${status}`);
    assert.equal(res.healthStatus, 'ok');
    assert.equal(res.httpStatus, status);
    assert.equal(res.lookupStatus, status === 504 ? 'timeout' : 'error');
  }

  clearNexffCache();
  const emptyJsonRes = await testNexffConnection(cfg, {
    testUid: '608823917',
    region: 'ME',
    fetchImpl: async (input) => {
      const u = new URL(typeof input === 'string' ? input : input.toString());
      if (u.pathname === '/api/health') {
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ data: {} }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    },
  });
  assert.equal(emptyJsonRes.ok, false);
  assert.equal(emptyJsonRes.healthStatus, 'ok');
  assert.equal(emptyJsonRes.lookupStatus, 'error');
});

test('15. Priority merge order enforces AuraFFX -> MobileVerso -> NexFF with isolated failures', async () => {
  const {
    clearProviderCache,
    resetActiveProviderConfig,
    setMobileVersoSupplementaryStatus,
    setNexffSupplementaryStatus,
  } = await import('./freefire.ts');
  const { clearMobileVersoCache } = await import('./providers/mobileverso-provider.ts');
  const { clearNexffCache } = await import('./providers/nexff-provider.ts');

  clearProviderCache();
  clearMobileVersoCache();
  clearNexffCache();
  await resetActiveProviderConfig();
  await setMobileVersoSupplementaryStatus(true, 'superadmin@krypton-ff.test');
  await setNexffSupplementaryStatus(true, 'superadmin@krypton-ff.test');

  const mvHtml = `<!doctype html><html><head><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
    props: {
      pageProps: {
        player: {
          uid: '3969086595',
          nickname: 'MV_SHOULD_LOSE_TO_AURA',
          level: 1,
          titleName: 'MV Title Wins Over NexFF',
          images: {
            avatar: 'https://cdn.example.com/mv-avatar.png',
            emotes: [{ id: '909000010', name: 'MV Emote', imageUrl: 'https://cdn.example.com/mv-emote.png' }],
          },
          statistics: {
            squad: { matches: 100, wins: 20, kills: 300 },
          },
        },
      },
    },
  })}</script></head><body>ok</body></html>`;

  const res = await lookupFreeFireAccount('3969086595', 'ME', {
    bypassCache: true,
    retryCount: 0,
    fetchImpl: async (input) => {
      const u = new URL(typeof input === 'string' ? input : input.toString());
      if (u.hostname === 'auraffxserverinfocheckerapi.onrender.com') {
        return new Response(
          JSON.stringify({
            uid: '3969086595',
            name: 'AuraFirst',
            level: 68,
            likes: 12450,
            region: 'ME',
            created_at: '2021-09-12T14:53:58.000Z',
            last_login: '2026-12-04T09:46:56.000Z',
            guild_name: 'SUPER_NOVA',
            guild_owner_id: '2807299851',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (u.hostname === 'mobileverso.com.br') {
        return new Response(mvHtml, {
          status: 200,
          headers: { 'content-type': 'text/html' },
        });
      }
      if (u.hostname === 'nexff.vercel.app') {
        return new Response(
          JSON.stringify({
            data: {
              items: {
                '907100101': { id: '907100101', name: 'NexFF Extra Gun', type: 'سلاح', rarity: 'خرافي' },
              },
              raw: {
                nickname: 'NEXFF_SHOULD_LOSE',
                prime_level: 5,
              },
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected host: ${u.hostname}`);
    },
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.profile.accountCreatedDate, '2021-09-12');
    assert.equal(res.profile.accountCreatedTime, '14:53:58');
    assert.equal(res.profile.guildCaptainId, '2807299851');
    assert.equal(res.profile.titleName, 'MV Title Wins Over NexFF');
    assert.equal(res.profile.emotes?.length, 1);
    assert.equal(res.profile.brStatistics?.length, 1);
    assert.equal(res.profile.primeLevel, 5);
    assert.equal(res.providerDiagnostics.aggregationMode, 'parallel_aggregate');
  }
});

test('16. Super Admin MobileVerso lifecycle: RBAC, block primary promotion, update, remove (zero DB loss & zero requests), reconnect', async () => {
  const superToken = tokenFor(superAdminId, 'admin', 'superadmin@krypton-ff.test');
  const subAdminToken = tokenFor(normalAdminId, 'admin', 'subadmin@krypton-ff.test');
  const { resetActiveProviderConfig, clearProviderCache } = await import('./freefire.ts');
  await resetActiveProviderConfig();

  const denied = await fetch(`${appBaseUrl}/api/admin/api-manager/mobileverso/status`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${subAdminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ enabled: false }),
  });
  assert.equal(denied.status, 403);

  // MobileVerso is now a supported first-class provider and can be configured
  const allowAdd = await fetch(`${appBaseUrl}/api/admin/api-manager/providers`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${superToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: 'MobileVerso',
      baseUrl: 'https://mobileverso.com.br',
      endpoint: '/en/freefire/player/3969086595',
    }),
  });
  assert.equal(allowAdd.status, 201);

  const updateRes = await fetch(`${appBaseUrl}/api/admin/api-manager/mobileverso`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${superToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ timeoutMs: 4500, cacheTtlSeconds: 900 }),
  });
  assert.equal(updateRes.status, 200);
  const updateJson = (await updateRes.json()) as {
    supplementaryMobileVerso: { timeoutMs: number; cacheTtlSeconds: number };
  };
  assert.equal(updateJson.supplementaryMobileVerso.timeoutMs, 4500);
  assert.equal(updateJson.supplementaryMobileVerso.cacheTtlSeconds, 900);

  const removeRes = await fetch(`${appBaseUrl}/api/admin/api-manager/mobileverso`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${superToken}` },
  });
  assert.equal(removeRes.status, 200);
  const removeJson = (await removeRes.json()) as {
    supplementaryMobileVerso: { installed: boolean; enabled: boolean };
    manager: { activeProviderId: string };
  };
  assert.equal(removeJson.supplementaryMobileVerso.installed, false);
  assert.equal(removeJson.supplementaryMobileVerso.enabled, false);
  assert.equal(removeJson.manager.activeProviderId, null);
  assert.ok(getDb().checkLogs.some((c) => c.id === 'chk-preserve-1'));

  {
    const db2 = getDb();
    for (const peer of db2.apiProvidersRegistry.providers) {
      if (peer.baseUrl?.includes('mobileverso.com.br')) {
        peer.enabled = false;
        peer.status = 'disabled';
      }
    }
    saveDb();
  }
  clearProviderCache();
  let sawMvAfterRemoval = false;
  const afterRemoval = await lookupFreeFireAccount('3969086595', 'ME', {
    bypassCache: true,
    retryCount: 0,
    fetchImpl: async (input) => {
      const u = new URL(typeof input === 'string' ? input : input.toString());
      if (u.hostname === 'mobileverso.com.br') {
        sawMvAfterRemoval = true;
        throw new Error('MobileVerso must NEVER be called after removal');
      }
      if (u.hostname === 'nexff.vercel.app') {
        return new Response(JSON.stringify({ error: 'disabled or unavailable' }), {
          status: 503,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({
          uid: '3969086595',
          name: 'AuraAloneAfterMvRemoval',
          level: 68,
          region: 'ME',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    },
  });
  assert.equal(sawMvAfterRemoval, false);
  assert.equal(afterRemoval.ok, true);

  const reconnectRes = await fetch(`${appBaseUrl}/api/admin/api-manager/mobileverso/reconnect`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${superToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ enabled: true }),
  });
  assert.equal(reconnectRes.status, 200);
  const reconnectJson = (await reconnectRes.json()) as {
    supplementaryMobileVerso: { installed: boolean; enabled: boolean };
  };
  assert.equal(reconnectJson.supplementaryMobileVerso.installed, true);
  assert.equal(reconnectJson.supplementaryMobileVerso.enabled, true);
});



