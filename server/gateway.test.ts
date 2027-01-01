import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'krypton-gateway-test-'));
process.env.DATA_DIR = tempDataDir;
process.env.SESSION_SECRET = 'krypton-gateway-test-session-secret-min-32c';
process.env.PROVIDER_ENCRYPTION_SECRET = 'krypton-gateway-test-enc-key-2026-secure';
process.env.ADMIN_EMAIL = 'superadmin@krypton-gw.test';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.SUPABASE_ANON_KEY = '';

const {
  GatewayPersistenceError,
  authenticateGatewayKey,
  createGatewayKey,
  getGatewayAnalytics,
  listGatewayKeys,
  recordGatewayRequest,
  resetGatewayStoreForTests,
  revokeGatewayKey,
  updateGatewayKey,
} = await import('./gateway.ts');
const { createApp } = await import('../server.ts');
const { signAuthToken } = await import('./auth.ts');
const { getDb, saveDb } = await import('./store.ts');
const { resetDeveloperGateForTests } = await import('./developer-gate.ts');

test('API Gateway: creates hashed key with description/expiresAt, enforces scopes, expiration & rate limits, and never stores plaintext key', () => {
  resetGatewayStoreForTests();

  const futureIso = new Date(Date.now() + 86_400_000).toISOString();
  const created = createGatewayKey({
    name: 'Test Bot',
    description: 'Automated guild lookup service',
    scopes: ['freefire:read', 'stats:read'],
    rateLimitPerMinute: 2,
    expiresAt: futureIso,
    createdBy: 'admin@krypton.gg',
  });

  assert.ok(created.plaintextKey.startsWith('kff_live_'));
  assert.equal(created.key.description, 'Automated guild lookup service');
  assert.equal(created.key.expiresAt, futureIso);
  assert.equal(listGatewayKeys().length, 1);
  assert.equal('keyHash' in listGatewayKeys()[0], false);
  assert.equal(JSON.stringify(listGatewayKeys()).includes(created.plaintextKey), false);

  // Missing & invalid keys rejected
  assert.equal(authenticateGatewayKey('', 'freefire:read').ok, false);
  assert.equal(authenticateGatewayKey('kff_live_wrong', 'freefire:read').ok, false);

  // Wrong scope rejected
  const scopeFail = authenticateGatewayKey(created.plaintextKey, 'pubg:read', 1000);
  assert.equal(scopeFail.ok, false);
  if (!scopeFail.ok) assert.equal(scopeFail.errorCode, 'INSUFFICIENT_SCOPE');

  // Valid calls within rate limit succeed
  const ok1 = authenticateGatewayKey(created.plaintextKey, 'freefire:read', 1000);
  assert.equal(ok1.ok, true);
  const ok2 = authenticateGatewayKey(created.plaintextKey, 'stats:read', 2000);
  assert.equal(ok2.ok, true);

  // 3rd call inside 60s window rejected with 429
  const limited = authenticateGatewayKey(created.plaintextKey, 'freefire:read', 3000);
  assert.equal(limited.ok, false);
  if (!limited.ok) {
    assert.equal(limited.status, 429);
    assert.equal(limited.errorCode, 'RATE_LIMIT_EXCEEDED');
  }

  // Expired key rejected with API_KEY_EXPIRED
  const pastIso = new Date(Date.now() - 60_000).toISOString();
  const expiredUpdate = updateGatewayKey(created.key.id, { expiresAt: pastIso });
  assert.equal(expiredUpdate?.status, 'expired');
  const expiredAuth = authenticateGatewayKey(created.plaintextKey, 'freefire:read', Date.now() + 90_000);
  assert.equal(expiredAuth.ok, false);
  if (!expiredAuth.ok) {
    assert.equal(expiredAuth.status, 403);
    assert.equal(expiredAuth.errorCode, 'API_KEY_EXPIRED');
  }
  updateGatewayKey(created.key.id, { expiresAt: null });

  // Record analytics and verify summary
  recordGatewayRequest({
    keyId: created.key.id,
    keyPrefix: created.key.keyPrefix,
    endpoint: '/api/v1/freefire/account',
    method: 'GET',
    status: 200,
    success: true,
    latencyMs: 120,
  });
  recordGatewayRequest({
    keyId: created.key.id,
    keyPrefix: created.key.keyPrefix,
    endpoint: '/api/v1/freefire/account',
    method: 'GET',
    status: 400,
    success: false,
    latencyMs: 20,
    errorCode: 'INVALID_UID',
  });
  const analytics = getGatewayAnalytics();
  assert.equal(analytics.summary.totalRequests, 2);
  assert.equal(analytics.summary.totalSuccess, 1);
  assert.equal(analytics.summary.totalFailures, 1);
  assert.equal(analytics.summary.avgLatencyMs, 70);

  // Disable key
  updateGatewayKey(created.key.id, { enabled: false });
  const disabledAuth = authenticateGatewayKey(created.plaintextKey, 'freefire:read', Date.now() + 180_000);
  assert.equal(disabledAuth.ok, false);
  if (!disabledAuth.ok) assert.equal(disabledAuth.errorCode, 'API_KEY_DISABLED');

  // Revoke key permanently
  revokeGatewayKey(created.key.id);
  const revokedAuth = authenticateGatewayKey(created.plaintextKey, 'freefire:read', Date.now() + 190_000);
  assert.equal(revokedAuth.ok, false);
  if (!revokedAuth.ok) assert.equal(revokedAuth.errorCode, 'API_KEY_REVOKED');
});

test('Developer API Lab HTTP RBAC & Live Gateway Tester integration', async () => {
  resetGatewayStoreForTests();
  const db = getDb();
  const now = new Date().toISOString();

  const superAdminId = 'gw-super-1';
  const regularUserId = 'gw-user-1';
  const modDeniedId = 'gw-mod-denied-1';
  const modGrantedId = 'gw-mod-granted-1';

  db.users = [
    {
      id: superAdminId,
      username: 'gw_super',
      fullName: 'GW Super',
      email: 'superadmin@krypton-gw.test',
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
      id: regularUserId,
      username: 'gw_player',
      fullName: 'GW Player',
      email: 'player@krypton-gw.test',
      phone: '0550000002',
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
    {
      id: modDeniedId,
      username: 'gw_mod_denied',
      fullName: 'GW Mod Denied',
      email: 'mod-denied@krypton-gw.test',
      phone: '0550000003',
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
      id: modGrantedId,
      username: 'gw_mod_granted',
      fullName: 'GW Mod Granted',
      email: 'mod-granted@krypton-gw.test',
      phone: '0550000004',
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
  ];

  db.adminAllowlist = [
    {
      id: 'allow-gw-mod-denied',
      email: 'mod-denied@krypton-gw.test',
      adminRole: 'moderator',
      permissions: ['overview', 'complaints'],
      inviteStatus: 'active',
      accountStatus: 'active',
      inviteTokenHash: null,
      inviteExpiresAt: null,
      invitedByEmail: 'superadmin@krypton-gw.test',
      addedAt: now,
      acceptedAt: now,
      lastLoginAt: now,
    },
    {
      id: 'allow-gw-mod-granted',
      email: 'mod-granted@krypton-gw.test',
      adminRole: 'moderator',
      permissions: ['overview', 'developer_api_lab'],
      inviteStatus: 'active',
      accountStatus: 'active',
      inviteTokenHash: null,
      inviteExpiresAt: null,
      invitedByEmail: 'superadmin@krypton-gw.test',
      addedAt: now,
      acceptedAt: now,
      lastLoginAt: now,
    },
  ];
  saveDb();

  const superToken = signAuthToken(
    { sub: superAdminId, role: 'admin', email: 'superadmin@krypton-gw.test', tokenVersion: 1 },
    3600
  );
  const userToken = signAuthToken(
    { sub: regularUserId, role: 'user', email: 'player@krypton-gw.test', tokenVersion: 1 },
    3600
  );
  const modDeniedToken = signAuthToken(
    { sub: modDeniedId, role: 'admin', email: 'mod-denied@krypton-gw.test', tokenVersion: 1 },
    3600
  );
  const modGrantedToken = signAuthToken(
    { sub: modGrantedId, role: 'admin', email: 'mod-granted@krypton-gw.test', tokenVersion: 1 },
    3600
  );

  const app = await createApp({ enableFrontend: false });
  const server: http.Server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;

  try {
    // 1. Guest -> 401
    const guestRes = await fetch(`${baseUrl}/api/admin/gateway`);
    assert.equal(guestRes.status, 401);

    // 2. Regular User -> 403
    const userRes = await fetch(`${baseUrl}/api/admin/gateway`, {
      headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.equal(userRes.status, 403);

    // 3. Moderator WITHOUT developer_api_lab -> 403
    const modDeniedRes = await fetch(`${baseUrl}/api/admin/gateway`, {
      headers: { Authorization: `Bearer ${modDeniedToken}` },
    });
    assert.equal(modDeniedRes.status, 403);

    const modDeniedTestRes = await fetch(`${baseUrl}/api/admin/gateway/test`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${modDeniedToken}`,
      },
      body: JSON.stringify({ apiKey: 'kff_live_invalid', endpoint: '/api/v1/health' }),
    });
    assert.equal(modDeniedTestRes.status, 403);

    // 4. Moderator WITH developer_api_lab -> 200
    const modGrantedRes = await fetch(`${baseUrl}/api/admin/gateway`, {
      headers: { Authorization: `Bearer ${modGrantedToken}` },
    });
    assert.equal(modGrantedRes.status, 200);

    // 5. Super Admin creates key with description & tests /api/v1/health via POST /api/admin/gateway/test
    const createRes = await fetch(`${baseUrl}/api/admin/gateway/keys`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${superToken}`,
      },
      body: JSON.stringify({
        name: 'Partner SDK',
        description: 'Production partner monitor',
        scopes: ['stats:read', 'freefire:read'],
        rateLimitPerMinute: 10,
      }),
    });
    assert.equal(createRes.status, 201);
    const createdBody = (await createRes.json()) as {
      plaintextKey: string;
      key: { id: string; description: string; keyPrefix: string };
    };
    assert.ok(createdBody.plaintextKey.startsWith('kff_live_'));
    assert.equal(createdBody.key.description, 'Production partner monitor');

    // Run live key test with valid key -> upstream status 200 & rate limit headers
    const livePassRes = await fetch(`${baseUrl}/api/admin/gateway/test`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${modGrantedToken}`,
      },
      body: JSON.stringify({
        apiKey: createdBody.plaintextKey,
        endpoint: '/api/v1/health',
      }),
    });
    assert.equal(livePassRes.status, 200);
    const livePassJson = (await livePassRes.json()) as {
      ok: boolean;
      status: number;
      headers: { limit: string | null; remaining: string | null; reset: string | null };
      data: { ok: boolean; service: string };
    };
    assert.equal(livePassJson.ok, true);
    assert.equal(livePassJson.status, 200);
    assert.equal(livePassJson.headers.limit, '10');
    assert.equal(livePassJson.headers.remaining, '9');
    assert.ok(livePassJson.headers.reset);
    assert.equal(livePassJson.data.ok, true);

    // Run live key test with invalid key -> honestly reports 401
    const liveFailRes = await fetch(`${baseUrl}/api/admin/gateway/test`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${superToken}`,
      },
      body: JSON.stringify({
        apiKey: 'kff_live_nonexistent_test_key',
        endpoint: '/api/v1/health',
      }),
    });
    assert.equal(liveFailRes.status, 200);
    const liveFailJson = (await liveFailRes.json()) as {
      ok: boolean;
      status: number;
      data: { errorCode: string };
    };
    assert.equal(liveFailJson.ok, false);
    assert.equal(liveFailJson.status, 401);
    assert.equal(liveFailJson.data.errorCode, 'API_KEY_INVALID');

    // Verify plaintext key NEVER leaks into audit logs or gateway analytics
    const currentDb = getDb();
    assert.equal(
      JSON.stringify(currentDb.adminAuditLogs).includes(createdBody.plaintextKey),
      false
    );
    assert.equal(
      JSON.stringify(getGatewayAnalytics()).includes(createdBody.plaintextKey),
      false
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Public Developer Portal E2E: guest gating, self-service key lifecycle, live /api/v1/* usage, and strict IDOR isolation', async () => {
  resetGatewayStoreForTests();
  resetDeveloperGateForTests({ enabled: false, disabledBehavior: 'open' });
  const db = getDb();
  const now = new Date().toISOString();

  const userAId = 'dev-user-a';
  const userBId = 'dev-user-b';
  const adminId = 'dev-admin-1';

  db.users = [
    {
      id: userAId,
      username: 'dev_alice',
      fullName: 'Dev Alice',
      email: 'alice@krypton-dev.test',
      phone: '0551110001',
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
    {
      id: userBId,
      username: 'dev_bob',
      fullName: 'Dev Bob',
      email: 'bob@krypton-dev.test',
      phone: '0551110002',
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
    {
      id: adminId,
      username: 'dev_admin',
      fullName: 'Dev Admin',
      email: 'superadmin@krypton-gw.test',
      phone: '0551110003',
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
  ];
  db.adminAllowlist = [];
  db.adminAuditLogs = [];
  saveDb();

  const userAToken = signAuthToken(
    { sub: userAId, role: 'user', email: 'alice@krypton-dev.test', tokenVersion: 1 },
    3600
  );
  const userBToken = signAuthToken(
    { sub: userBId, role: 'user', email: 'bob@krypton-dev.test', tokenVersion: 1 },
    3600
  );
  const adminToken = signAuthToken(
    { sub: adminId, role: 'admin', email: 'superadmin@krypton-gw.test', tokenVersion: 1 },
    3600
  );

  const app = await createApp({ enableFrontend: false });
  const server: http.Server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;

  try {
    // 1. Admin creates an internal admin key (must stay invisible to all regular users)
    const adminKeyRes = await fetch(`${baseUrl}/api/admin/gateway/keys`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: 'Internal Admin Key',
        scopes: ['stats:read'],
        rateLimitPerMinute: 120,
      }),
    });
    assert.equal(adminKeyRes.status, 201);
    const adminKeyJson = (await adminKeyRes.json()) as { key: { id: string }; plaintextKey: string };

    // 2. Guest can read /api/developer/docs (zero keys/logs), but blocked from /api/developer/overview & key creation
    const docsRes = await fetch(`${baseUrl}/api/developer/docs`);
    assert.equal(docsRes.status, 200);
    const docsJson = (await docsRes.json()) as {
      documentation: { endpoints: unknown[]; responseExamples: unknown[] };
      limits: { maxKeysPerUser: number; maxRateLimitPerMinute: number };
    };
    assert.ok(docsJson.documentation.endpoints.length >= 3);
    assert.ok(docsJson.documentation.responseExamples.length >= 3);
    assert.equal(docsJson.limits.maxKeysPerUser, 10);
    assert.equal(docsJson.limits.maxRateLimitPerMinute, 60);

    const guestOverviewRes = await fetch(`${baseUrl}/api/developer/overview`);
    assert.equal(guestOverviewRes.status, 401);

    const guestCreateRes = await fetch(`${baseUrl}/api/developer/keys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Anon Key',
        scopes: ['stats:read'],
      }),
    });
    assert.equal(guestCreateRes.status, 401);

    // 3. User A cannot submit negative or out-of-range rate limits (> 100000)
    const tooHighLimitRes = await fetch(`${baseUrl}/api/developer/keys`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userAToken}`,
      },
      body: JSON.stringify({
        name: 'Too Fast Key',
        scopes: ['stats:read'],
        rateLimit: 250000,
      }),
    });
    assert.equal(tooHighLimitRes.status, 400);

    // 4. User A creates a personal API key
    const createRes = await fetch(`${baseUrl}/api/developer/keys`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userAToken}`,
      },
      body: JSON.stringify({
        name: 'Alice Discord Bot',
        description: 'Fetches stats and health checks',
        scopes: ['freefire:read', 'stats:read'],
        rateLimitPerMinute: 5,
      }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      key: { id: string; keyPrefix: string; status: string; rateLimitRemaining: number };
      plaintextKey: string;
    };
    assert.ok(created.plaintextKey.startsWith('kff_live_'));
    assert.equal(created.key.status, 'active');

    // 5. User A calls live /api/v1/health with X-API-Key
    const healthRes = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { 'X-API-Key': created.plaintextKey },
    });
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-ratelimit-limit'), '5');
    assert.equal(healthRes.headers.get('x-ratelimit-remaining'), '4');

    // Scope enforcement: User A key lacks pubg:read -> 403 INSUFFICIENT_SCOPE
    const pubgDenied = await fetch(`${baseUrl}/api/v1/pubg/account?uid=512345`, {
      headers: { 'X-API-Key': created.plaintextKey },
    });
    assert.equal(pubgDenied.status, 403);

    // 6. User A's overview shows 1 key, remaining 4/5, and 1 request log
    const aliceOverviewRes = await fetch(`${baseUrl}/api/developer/overview`, {
      headers: { Authorization: `Bearer ${userAToken}` },
    });
    assert.equal(aliceOverviewRes.status, 200);
    const aliceOverview = (await aliceOverviewRes.json()) as {
      keys: Array<{ id: string; rateLimitRemaining: number; totalRequests: number }>;
      recentLogs: Array<{ endpoint: string; keyPrefix: string }>;
    };
    assert.equal(aliceOverview.keys.length, 1);
    assert.equal(aliceOverview.keys[0].id, created.key.id);
    assert.equal(aliceOverview.keys[0].rateLimitRemaining, 4);
    assert.equal(aliceOverview.keys[0].totalRequests, 1);
    assert.equal(aliceOverview.recentLogs.length, 1);
    assert.equal(aliceOverview.recentLogs[0].endpoint, '/api/v1/health');

    // 7. IDOR Isolation: User B sees ZERO keys and ZERO logs, and gets 404 on User A's & Admin's keys
    const bobOverviewRes = await fetch(`${baseUrl}/api/developer/overview`, {
      headers: { Authorization: `Bearer ${userBToken}` },
    });
    assert.equal(bobOverviewRes.status, 200);
    const bobOverview = (await bobOverviewRes.json()) as {
      keys: unknown[];
      recentLogs: unknown[];
    };
    assert.equal(bobOverview.keys.length, 0);
    assert.equal(bobOverview.recentLogs.length, 0);

    for (const targetKeyId of [created.key.id, adminKeyJson.key.id]) {
      const idorPatch = await fetch(`${baseUrl}/api/developer/keys/${targetKeyId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userBToken}`,
        },
        body: JSON.stringify({ enabled: false }),
      });
      assert.equal(idorPatch.status, 404);

      const idorRevoke = await fetch(`${baseUrl}/api/developer/keys/${targetKeyId}/revoke`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${userBToken}` },
      });
      assert.equal(idorRevoke.status, 404);

      const idorRegen = await fetch(`${baseUrl}/api/developer/keys/${targetKeyId}/regenerate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userBToken}`,
        },
        body: JSON.stringify({}),
      });
      assert.equal(idorRegen.status, 404);

      const idorDel = await fetch(`${baseUrl}/api/developer/keys/${targetKeyId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${userBToken}` },
      });
      assert.equal(idorDel.status, 404);
    }

    // 8. User A toggles disabled -> /api/v1/health returns 403 API_KEY_DISABLED, then re-enables -> 200
    const disableRes = await fetch(`${baseUrl}/api/developer/keys/${created.key.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userAToken}`,
      },
      body: JSON.stringify({ enabled: false }),
    });
    assert.equal(disableRes.status, 200);

    const disabledHealth = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { 'X-API-Key': created.plaintextKey },
    });
    assert.equal(disabledHealth.status, 403);

    const reEnableRes = await fetch(`${baseUrl}/api/developer/keys/${created.key.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userAToken}`,
      },
      body: JSON.stringify({ enabled: true }),
    });
    assert.equal(reEnableRes.status, 200);

    // 9. User A regenerates key -> old plaintext immediately rejected with API_KEY_REVOKED, new key succeeds
    const regenRes = await fetch(`${baseUrl}/api/developer/keys/${created.key.id}/regenerate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userAToken}`,
      },
      body: JSON.stringify({}),
    });
    assert.equal(regenRes.status, 200);
    const regenJson = (await regenRes.json()) as {
      previousKey: { id: string; status: string };
      key: { id: string; status: string };
      plaintextKey: string;
    };
    assert.equal(regenJson.previousKey.status, 'revoked');
    assert.equal(regenJson.key.status, 'active');
    assert.notEqual(regenJson.plaintextKey, created.plaintextKey);

    const oldKeyHealth = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { 'X-API-Key': created.plaintextKey },
    });
    assert.equal(oldKeyHealth.status, 403);
    const oldKeyJson = (await oldKeyHealth.json()) as { errorCode: string };
    assert.equal(oldKeyJson.errorCode, 'API_KEY_REVOKED');

    const newKeyHealth = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { 'X-API-Key': regenJson.plaintextKey },
    });
    assert.equal(newKeyHealth.status, 200);

    // 10. User A revokes regenerated key -> /api/v1/health rejects with API_KEY_REVOKED
    const revokeRes = await fetch(`${baseUrl}/api/developer/keys/${regenJson.key.id}/revoke`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${userAToken}` },
    });
    assert.equal(revokeRes.status, 200);

    const afterRevokeHealth = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { 'X-API-Key': regenJson.plaintextKey },
    });
    assert.equal(afterRevokeHealth.status, 403);

    // 11. User A deletes key cleanly & verify plaintext keys never leaked anywhere
    const deleteRes = await fetch(`${baseUrl}/api/developer/keys/${regenJson.key.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${userAToken}` },
    });
    assert.equal(deleteRes.status, 200);

    const auditSerialized = JSON.stringify(getDb().adminAuditLogs);
    assert.equal(auditSerialized.includes(created.plaintextKey), false);
    assert.equal(auditSerialized.includes(regenJson.plaintextKey), false);
    assert.equal(auditSerialized.includes(adminKeyJson.plaintextKey), false);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('API Gateway: supports canonical scopes, unlimited rateLimit=0, and hour/day windows without expiration', () => {
  resetGatewayStoreForTests();

  const unlimitedKey = createGatewayKey({
    name: 'Unlimited App',
    scopes: ['lookup', 'stats', 'like', 'banner', 'pubg'],
    rateLimit: 0,
    rateLimitWindow: 'day',
    expiresAt: null,
  });

  assert.equal(unlimitedKey.key.expiresAt, null);
  assert.equal(unlimitedKey.key.rateLimit, 0);
  assert.equal(unlimitedKey.key.rateLimitWindow, 'day');
  assert.deepEqual(unlimitedKey.key.scopes, ['lookup', 'stats', 'like', 'banner', 'pubg']);

  // All canonical + mapped legacy scopes are authorized and never rate-limited when rateLimit=0
  for (let i = 0; i < 15; i += 1) {
    const checkLookup = authenticateGatewayKey(unlimitedKey.plaintextKey, 'freefire:read', 10_000 + i);
    assert.equal(checkLookup.ok, true);
    const checkPubg = authenticateGatewayKey(unlimitedKey.plaintextKey, 'pubg:read', 10_000 + i);
    assert.equal(checkPubg.ok, true);
    const checkBanner = authenticateGatewayKey(unlimitedKey.plaintextKey, 'banner', 10_000 + i);
    assert.equal(checkBanner.ok, true);
  }

  // Hourly window enforces exact count per hour
  const hourlyKey = createGatewayKey({
    name: 'Hourly App',
    scopes: ['lookup'],
    rateLimit: 2,
    rateLimitWindow: 'hour',
    expiresAt: null,
  });
  assert.equal(authenticateGatewayKey(hourlyKey.plaintextKey, 'lookup', 1_000_000).ok, true);
  assert.equal(authenticateGatewayKey(hourlyKey.plaintextKey, 'freefire:read', 1_065_000).ok, true);
  const hourlyLimited = authenticateGatewayKey(hourlyKey.plaintextKey, 'lookup', 1_070_000);
  assert.equal(hourlyLimited.ok, false);
  if (!hourlyLimited.ok) {
    assert.equal(hourlyLimited.status, 429);
    assert.equal(hourlyLimited.errorCode, 'RATE_LIMIT_EXCEEDED');
  }
  // Succeeds again after 1 hour passes
  assert.equal(authenticateGatewayKey(hourlyKey.plaintextKey, 'lookup', 4_700_000).ok, true);
});

test('API Gateway: reports INVALID_API_KEY_CONFIG with Zod v4 issues when Content-Type is missing and exposes GatewayPersistenceError(503)', async () => {
  resetGatewayStoreForTests();
  resetDeveloperGateForTests({ enabled: false, disabledBehavior: 'open' });
  const db = getDb();
  const now = new Date().toISOString();
  const userId = 'gw-header-check-user';
  db.users = [
    {
      id: userId,
      username: 'gw_header_user',
      fullName: 'GW Header User',
      email: 'header@krypton-gw.test',
      phone: '0559990001',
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
  saveDb();

  const token = signAuthToken(
    { sub: userId, role: 'user', email: 'header@krypton-gw.test', tokenVersion: 1 },
    3600
  );

  const app = await createApp({ enableFrontend: false });
  const server: http.Server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;

  try {
    // 1. Reproduce missing Content-Type header (express.json ignores body -> {})
    const noContentTypeRes = await fetch(`${baseUrl}/api/developer/keys`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'text/plain;charset=UTF-8',
      },
      body: JSON.stringify({
        name: 'Should Fail Without JSON Content-Type',
        scopes: ['lookup'],
        rateLimit: 10,
      }),
    });
    assert.equal(noContentTypeRes.status, 400);
    const noCtBody = (await noContentTypeRes.json()) as {
      errorCode?: string;
      error?: string;
      issues?: Array<{ path: string; message: string }>;
    };
    assert.equal(noCtBody.errorCode, 'INVALID_API_KEY_CONFIG');
    assert.ok(Array.isArray(noCtBody.issues) && noCtBody.issues.length >= 1);

    // 2. Sending Content-Type: application/json succeeds with 201 and plaintextKey
    const okRes = await fetch(`${baseUrl}/api/developer/keys`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Header Check Key',
        scopes: ['lookup', 'stats'],
        rateLimit: 0,
        rateLimitWindow: 'day',
      }),
    });
    assert.equal(okRes.status, 201);
    const okBody = (await okRes.json()) as {
      plaintextKey?: string;
      key?: { id: string; rateLimit: number; rateLimitWindow: string };
    };
    assert.ok(okBody.plaintextKey?.startsWith('kff_live_'));
    assert.equal(okBody.key?.rateLimit, 0);
    assert.equal(okBody.key?.rateLimitWindow, 'day');

    // 3. Invalid update payload returns INVALID_API_KEY_CONFIG + issues
    const badPatchRes = await fetch(`${baseUrl}/api/developer/keys/${okBody.key!.id}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ rateLimit: -5 }),
    });
    assert.equal(badPatchRes.status, 400);
    const badPatchBody = (await badPatchRes.json()) as {
      errorCode?: string;
      issues?: Array<{ path: string; message: string }>;
    };
    assert.equal(badPatchBody.errorCode, 'INVALID_API_KEY_CONFIG');
    assert.ok(Array.isArray(badPatchBody.issues) && badPatchBody.issues.length >= 1);

    // 4. CORS preflight allows X-Developer-Gate-Token on same-origin
    const optionsRes = await fetch(`${baseUrl}/api/developer/keys`, {
      method: 'OPTIONS',
      headers: {
        Origin: baseUrl,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'Content-Type, Authorization, X-Developer-Gate-Token',
      },
    });
    assert.equal(optionsRes.status, 204);
    assert.match(
      optionsRes.headers.get('access-control-allow-headers') || '',
      /X-Developer-Gate-Token/i
    );

    // 5. GatewayPersistenceError defaults
    const dbErr = new GatewayPersistenceError('DB unavailable');
    assert.equal(dbErr.status, 503);
    assert.equal(dbErr.code, 'GATEWAY_DB_UNAVAILABLE');
    const schemaErr = new GatewayPersistenceError('Schema outdated', 'GATEWAY_SCHEMA_OUTDATED');
    assert.equal(schemaErr.status, 503);
    assert.equal(schemaErr.code, 'GATEWAY_SCHEMA_OUTDATED');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

