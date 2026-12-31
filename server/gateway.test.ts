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
