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
      ffPoints: 0,
      pubgPoints: 0,
      referralCode: 'KRP-AM01',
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
      ffPoints: 0,
      pubgPoints: 0,
      referralCode: 'KRP-AM02',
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
      ffPoints: 0,
      pubgPoints: 0,
      referralCode: 'KRP-AM03',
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
    assert.equal(lookupA.profile.nickname, 'AlphaPlayer_555111222');
    assert.equal(lookupA.profile.providerName, 'Provider A Alpha');
    assert.equal(lookupA.profile.guildName, 'ALPHA_GUILD');
  }

  // Hot-swap to Provider B and verify immediate switch + Provider A config retention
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
    assert.equal(lookupB.profile.providerName, 'Provider B Secured');
  }

  // Provider A's config was retained cleanly while inactive
  const afterSwitch = await getApiManagerOverview();
  assert.equal(afterSwitch.activeProviderId, provB.id);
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
    assert.equal(failoverRes.usedFallback, true);
    assert.equal(failoverRes.profile.nickname, 'BetaLegend_777888999');
    assert.equal(failoverRes.profile.providerName, 'Provider B Secured (Fallback)');
  }

  const finalMgr = await getApiManagerOverview();
  assert.ok(
    finalMgr.changeLogs.some((l) => l.action === 'PROVIDER_FAILOVER_USED'),
    'Failover event should be recorded in changeLogs'
  );
  assert.equal(
    JSON.stringify(finalMgr.changeLogs).includes(secretApiKeyB),
    false,
    'Secret API key must never appear in changeLogs'
  );
});
