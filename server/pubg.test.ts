import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'krypton-pubg-test-'));
process.env.DATA_DIR = tempDataDir;
process.env.SESSION_SECRET = 'krypton-pubg-test-session-secret-32-chars';
process.env.PROVIDER_ENCRYPTION_SECRET = 'krypton-pubg-test-encryption-key-2026';
process.env.ADMIN_EMAIL = 'superadmin@krypton-ff.test';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';

const { createApp } = await import('../server.ts');
const { signAuthToken } = await import('./auth.ts');
const {
  activatePubgProviderById,
  createPubgProvider,
  getPubgProvidersOverview,
  lookupPubgAccount,
  testPubgProviderById,
} = await import('./pubg.ts');
const { resetPubgRateLimiterForTests } = await import('./providers/pubg-provider.ts');
const { getDb, saveDb, ALL_ADMIN_PERMISSIONS } = await import('./store.ts');

let appServer: http.Server;
let appBaseUrl = '';

const superAdminId = 'usr-pubg-super-1';
const normalAdminId = 'usr-pubg-admin-2';
const regularUserId = 'usr-pubg-user-3';

const secretPubgKey = 'sk_pubg_secret_987654';

before(async () => {
  const db = getDb();
  const now = new Date().toISOString();

  // Turn off verification requirement in DB settings so lookup tests isolate PUBG logic cleanly
  db.verificationSettings.enabled = false;
  db.verificationSettings.requireOnUidCheck = false;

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

  db.adminAllowlist.push(
    {
      id: 'adm-pubg-super-1',
      email: 'superadmin@krypton-ff.test',
      adminRole: 'super_admin',
      permissions: [...ALL_ADMIN_PERMISSIONS],
      inviteStatus: 'active',
      accountStatus: 'active',
      invitedByEmail: 'system-env',
      addedAt: now,
      acceptedAt: now,
      lastLoginAt: null,
      inviteTokenHash: null,
      inviteExpiresAt: null,
    },
    {
      id: 'adm-pubg-sub-1',
      email: 'subadmin@krypton-ff.test',
      adminRole: 'admin',
      permissions: ['overview', 'complaints'],
      inviteStatus: 'active',
      accountStatus: 'active',
      invitedByEmail: 'superadmin@krypton-ff.test',
      addedAt: now,
      acceptedAt: now,
      lastLoginAt: null,
      inviteTokenHash: null,
      inviteExpiresAt: null,
    }
  );

  saveDb();

  const app = await createApp({ enableFrontend: false });
  await new Promise<void>((resolve) => {
    appServer = app.listen(0, '127.0.0.1', () => {
      const addr = appServer.address();
      assert.ok(addr && typeof addr === 'object');
      appBaseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve) => appServer.close(() => resolve()));
  fs.rmSync(tempDataDir, { recursive: true, force: true });
});

function tokenFor(userId: string, role: 'user' | 'admin', email: string) {
  return signAuthToken({ sub: userId, role, email, tokenVersion: 1 }, 3600);
}

test('1. Public config starts unconfigured for PUBG, guests get 401, and authenticated POST /api/pubg/check-account returns 503 with zero mock data', async () => {
  const cfgRes = await fetch(`${appBaseUrl}/api/config/public`);
  assert.equal(cfgRes.status, 200);
  const cfg = (await cfgRes.json()) as {
    pubgApiConfigured: boolean;
    pubgActiveProviderName: string | null;
    freeFireApiConfigured: boolean;
  };
  assert.equal(cfg.pubgApiConfigured, false);
  assert.equal(cfg.pubgActiveProviderName, null);
  assert.equal(cfg.freeFireApiConfigured, true);

  const guestRes = await fetch(`${appBaseUrl}/api/pubg/check-account`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid: '5123456789', region: 'GLOBAL' }),
  });
  assert.equal(guestRes.status, 401);

  const userTok = tokenFor(regularUserId, 'user', 'player1@krypton-ff.test');
  const checkRes = await fetch(`${appBaseUrl}/api/pubg/check-account`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${userTok}`,
    },
    body: JSON.stringify({ uid: '5123456789', region: 'GLOBAL' }),
  });
  assert.equal(checkRes.status, 503);
  const body = (await checkRes.json()) as { profile?: unknown; error?: string };
  assert.equal(body.profile, undefined);
  assert.ok(body.error && body.error.includes('PUBG'));
});

test('2. Invalid PUBG Player IDs are rejected with HTTP 400', async () => {
  const userTok = tokenFor(regularUserId, 'user', 'player1@krypton-ff.test');
  for (const badUid of ['abc123', '1234', '1234567890123456']) {
    const res = await fetch(`${appBaseUrl}/api/pubg/check-account`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userTok}`,
      },
      body: JSON.stringify({ uid: badUid, region: 'AUTO' }),
    });
    assert.equal(res.status, 400);
  }
});

test('3. Admin RBAC enforces Super Admin only on /api/admin/pubg-providers*', async () => {
  const userTok = tokenFor(regularUserId, 'user', 'player1@krypton-ff.test');
  const subAdminTok = tokenFor(normalAdminId, 'admin', 'subadmin@krypton-ff.test');
  const superTok = tokenFor(superAdminId, 'admin', 'superadmin@krypton-ff.test');

  const r1 = await fetch(`${appBaseUrl}/api/admin/pubg-providers`, {
    headers: { Authorization: `Bearer ${userTok}` },
  });
  assert.equal(r1.status, 403);

  const r2 = await fetch(`${appBaseUrl}/api/admin/pubg-providers`, {
    headers: { Authorization: `Bearer ${subAdminTok}` },
  });
  assert.equal(r2.status, 403);

  const r3 = await fetch(`${appBaseUrl}/api/admin/pubg-providers`, {
    headers: { Authorization: `Bearer ${superTok}` },
  });
  assert.equal(r3.status, 200);
});

test('4. SSRF URL guard blocks HTTP, localhost, loopback, and metadata URLs on POST /api/admin/pubg-providers', async () => {
  const superTok = tokenFor(superAdminId, 'admin', 'superadmin@krypton-ff.test');
  const unsafeUrls = [
    'http://api.pubg-provider.example',
    'https://localhost:8443',
    'https://127.0.0.1/api',
    'https://169.254.169.254/latest/meta-data',
    'https://10.0.0.5/internal',
  ];

  for (const url of unsafeUrls) {
    const res = await fetch(`${appBaseUrl}/api/admin/pubg-providers`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${superTok}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Unsafe Test',
        baseUrl: url,
        endpoint: '/player',
      }),
    });
    assert.equal(res.status, 400, `Expected 400 for unsafe URL ${url}`);
  }
});

test('5. PUBG provider creation masks API keys, rejects HTML upstream, gates activation on Test Connection, maps authentic fields, caches, and rate-limits without affecting Free Fire', async () => {
  const ffRegistryBefore = JSON.stringify(getDb().apiProvidersRegistry);

  const created = await createPubgProvider(
    {
      name: 'PUBG Real Gateway',
      baseUrl: 'https://pubg-gateway.example.com',
      endpoint: '/v1/player',
      httpMethod: 'GET',
      authType: 'header',
      authParamName: 'X-PUBG-Key',
      apiKey: secretPubgKey,
      rateLimitPerMinute: 2,
      cacheTtlSeconds: 120,
      responseMapping: {
        rootDataPath: 'player',
        nicknamePath: 'name',
        playerIdPath: 'id',
        levelPath: 'lvl',
        rankPath: 'tier',
        rankingPointsPath: 'pts',
        regionPath: 'server',
        avatarUrlPath: 'avatar',
        clanNamePath: 'clanInfo.name',
        clanTagPath: 'clanInfo.tag',
        matchesPath: 'stats.matches',
        winsPath: 'stats.wins',
        killsPath: 'stats.kills',
        kdPath: 'stats.kd',
      },
    },
    'superadmin@krypton-ff.test',
    { skipDnsCheck: true }
  );

  assert.equal(created.ok, true);
  if (!created.ok) return;

  const providerId = created.provider.id;
  assert.equal(created.provider.hasApiKey, true);
  assert.equal(created.provider.apiKeyLast4, '7654');
  assert.equal(JSON.stringify(created.overview).includes(secretPubgKey), false);

  // Untested provider cannot be activated
  const preActivate = await activatePubgProviderById(providerId);
  assert.equal(preActivate.ok, false);

  // HTML upstream response must fail connection test cleanly
  const htmlFetch = async () =>
    new Response('<html><body>Cloudflare Block</body></html>', {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8' },
    });
  const htmlTest = await testPubgProviderById(providerId, {
    fetchImpl: htmlFetch,
    testUid: '5199988877',
  });
  assert.equal(htmlTest.test.ok, false);

  // Valid JSON response passes connection test and captures header auth
  let capturedAuthHeader = '';
  let fetchCalls = 0;
  const jsonFetch = async (_input: string | URL | Request, init?: RequestInit) => {
    fetchCalls += 1;
    const hdrs = new Headers(init?.headers);
    capturedAuthHeader = hdrs.get('x-pubg-key') || '';
    return new Response(
      JSON.stringify({
        player: {
          id: '5199988877',
          name: 'TacticalWolf',
          lvl: 74,
          tier: 'Ace Dominator',
          pts: 5420,
          server: 'ME',
          avatar: 'https://cdn.example.com/pubg/wolf.png',
          clanInfo: { name: 'KRYPTON-SQUAD', tag: 'KFF' },
          stats: { matches: 312, wins: 68, kills: 1290, kd: 4.13 },
        },
      }),
      {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }
    );
  };

  const passTest = await testPubgProviderById(providerId, {
    fetchImpl: jsonFetch,
    testUid: '5199988877',
  });
  assert.equal(passTest.test.ok, true);
  assert.equal(capturedAuthHeader, secretPubgKey);
  assert.equal(passTest.test.sampleMappedFields?.nickname, 'TacticalWolf');
  assert.equal(passTest.test.sampleMappedFields?.level, 74);

  // Activation succeeds after passing test
  const activated = await activatePubgProviderById(providerId);
  assert.equal(activated.ok, true);

  // Lookup returns only real mapped fields, caches second call, enforces rate limit on new UIDs
  resetPubgRateLimiterForTests();
  fetchCalls = 0;

  const lookup1 = await lookupPubgAccount('5199988877', 'ME', { fetchImpl: jsonFetch });
  assert.equal(lookup1.ok, true);
  if (lookup1.ok) {
    assert.equal(lookup1.profile.game, 'pubg');
    assert.equal(lookup1.profile.nickname, 'TacticalWolf');
    assert.equal(lookup1.profile.uid, '5199988877');
    assert.equal(lookup1.profile.rank, 'Ace Dominator');
    assert.equal(lookup1.profile.rankingPoints, 5420);
    assert.equal(lookup1.profile.clan?.name, 'KRYPTON-SQUAD');
    assert.equal(lookup1.profile.clan?.tag, 'KFF');
    assert.equal(lookup1.profile.clan?.level, undefined); // never fabricated
    assert.equal(lookup1.profile.statistics?.kills, 1290);
    assert.equal(lookup1.profile.statistics?.top10, undefined); // never fabricated
    assert.equal(lookup1.profile.cached, false);
  }
  assert.equal(fetchCalls, 1);

  // Cached hit on same UID
  const lookupCached = await lookupPubgAccount('5199988877', 'ME', { fetchImpl: jsonFetch });
  assert.equal(lookupCached.ok, true);
  if (lookupCached.ok) {
    assert.equal(lookupCached.profile.cached, true);
  }
  assert.equal(fetchCalls, 1);

  // Partial JSON payload omits clan/level without inventing fake defaults
  const partialFetch = async () =>
    new Response(
      JSON.stringify({
        player: {
          id: '5900011122',
          name: 'MinimalPlayer',
        },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  const partialLookup = await lookupPubgAccount('5900011122', 'GLOBAL', {
    fetchImpl: partialFetch,
  });
  assert.equal(partialLookup.ok, true);
  if (partialLookup.ok) {
    assert.equal(partialLookup.profile.nickname, 'MinimalPlayer');
    assert.equal(partialLookup.profile.level, undefined);
    assert.equal(partialLookup.profile.rank, undefined);
    assert.equal(partialLookup.profile.clan, undefined);
    assert.equal(partialLookup.profile.statistics, undefined);
  }

  // Third live fetch within minute hits rateLimitPerMinute=2 => 429
  const rateLimited = await lookupPubgAccount('5888777666', 'GLOBAL', {
    fetchImpl: partialFetch,
  });
  assert.equal(rateLimited.ok, false);
  if (!rateLimited.ok) {
    assert.equal(rateLimited.status, 429);
  }

  // Free Fire registry remained 100% isolated and unchanged
  assert.equal(JSON.stringify(getDb().apiProvidersRegistry), ffRegistryBefore);

  // Admin overview contains zero plaintext secret
  const ov = await getPubgProvidersOverview();
  assert.equal(JSON.stringify(ov).includes(secretPubgKey), false);
});
