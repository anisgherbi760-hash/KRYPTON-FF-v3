import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'krypton-likes-test-'));
process.env.DATA_DIR = tempDataDir;
process.env.SESSION_SECRET = 'krypton-likes-test-session-secret-32-chars';
process.env.PROVIDER_ENCRYPTION_SECRET = 'krypton-likes-test-encryption-key-2026';
process.env.ADMIN_EMAIL = 'superadmin@krypton-ff.test';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';

const { createApp } = await import('../server.ts');
const { signAuthToken } = await import('./auth.ts');
const {
  ALLOWED_LIKES_COUNTS,
  buildLikesRequest,
  createDefaultLikesProviderConfig,
  clearLikesIdempotencyCacheForTests,
  getLikesProviderPublicConfig,
  submitFreeFireLikesOrder,
  toPublicLikesProviderConfig,
  updateLikesProviderConfig,
} = await import('./freefire-likes.ts');
const { getDb } = await import('./store.ts');

let appServer: http.Server;
let appBaseUrl = '';

const superAdminId = 'usr-likes-admin-1';
const regularUserId = 'usr-likes-user-2';
const secretLikesKey = 'sk_live_likes_secret_88776655';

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
      id: regularUserId,
      username: 'player1',
      fullName: 'Player One',
      email: 'player1@krypton-ff.test',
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
  ];

  const app = await createApp({ enableFrontend: false });
  appServer = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => appServer.once('listening', resolve));
  const addr = appServer.address();
  if (addr && typeof addr === 'object') {
    appBaseUrl = `http://127.0.0.1:${addr.port}`;
  }
});

after(async () => {
  await (appServer ? new Promise<void>((resolve) => appServer.close(() => resolve())) : Promise.resolve());
  fs.rmSync(tempDataDir, { recursive: true, force: true });
});

test('Likes URL builder avoids duplicating endpoint paths', () => {
  const cfg = {
    ...createDefaultLikesProviderConfig(),
    baseUrl: 'https://nexff.vercel.app/api/like',
    endpoint: '/api/like',
    httpMethod: 'GET' as const,
    enabled: true,
  };
  const samePath = buildLikesRequest(cfg, {
    uid: '338277714',
    count: 25,
    region: 'ME',
  });
  assert.equal(new URL(samePath.url).origin, 'https://nexff.vercel.app');
  assert.equal(new URL(samePath.url).pathname, '/api/like');

  const hostOnly = buildLikesRequest({
    ...cfg,
    baseUrl: 'https://nexff.vercel.app',
    endpoint: '/api/like',
  }, {
    uid: '338277714',
    count: 25,
    region: 'ME',
  });
  assert.equal(new URL(hostOnly.url).pathname, '/api/like');

  const sharedPrefix = buildLikesRequest({
    ...cfg,
    baseUrl: 'https://nexff.vercel.app/api',
    endpoint: '/api/like',
  }, {
    uid: '338277714',
    count: 25,
    region: 'ME',
  });
  assert.equal(new URL(sharedPrefix.url).pathname, '/api/like');
});

test('ALLOWED_LIKES_COUNTS strictly permits 25, 50, and 100 and rejects invalid counts', async () => {
  assert.deepEqual([...ALLOWED_LIKES_COUNTS], [25, 50, 100]);

  for (const invalidCount of [0, 10, 75, 200, -25]) {
    clearLikesIdempotencyCacheForTests();
    const res = await submitFreeFireLikesOrder({
      uid: '338277714',
      count: invalidCount,
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.status, 400);
    }
  }
});

test('UID format validation rejects short, long, and non-numeric UIDs with 400', async () => {
  for (const badUid of ['', '12345', '1234567890123', 'abc123456', '338-277-714']) {
    clearLikesIdempotencyCacheForTests();
    const res = await submitFreeFireLikesOrder({
      uid: badUid,
      count: 25,
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.status, 400);
    }
  }
});

test('Unconfigured Likes provider fails honestly with 503 and never returns fake success', async () => {
  clearLikesIdempotencyCacheForTests();
  const res = await submitFreeFireLikesOrder({
    uid: '338277714',
    count: 50,
    region: 'ME',
  });
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.status, 503);
    assert.ok(res.error.length > 0);
  }
});

test('Admin configuration encrypts API key cleanly and hides plaintext key from public & DB view', async () => {
  const updated = await updateLikesProviderConfig(
    {
      enabled: true,
      name: 'Krypton Test Likes Gateway',
      baseUrl: 'https://likes-gateway.example.com',
      endpoint: '/v1/freefire/likes',
      httpMethod: 'POST',
      authType: 'bearer',
      apiKey: secretLikesKey,
      supportedRegions: ['AUTO', 'ME', 'EU'],
      requestParams: {
        uidParam: 'uid',
        countParam: 'count',
        regionParam: 'region',
      },
      responseMapping: {
        nicknamePath: 'data.player.nickname',
        uidPath: 'data.player.uid',
        regionPath: 'data.player.region',
        likesBeforePath: 'data.likes_before',
        likesAfterPath: 'data.likes_after',
        likesAddedPath: 'data.likes_added',
      },
    },
    { skipDnsCheck: true }
  );

  assert.equal(updated.ok, true);
  if (!updated.ok) return;

  assert.equal(updated.config.hasApiKey, true);
  assert.equal(updated.config.apiKeyLast4, '6655');
  assert.equal((updated.config as unknown as Record<string, unknown>).apiKey, undefined);
  assert.equal((updated.config as unknown as Record<string, unknown>).encryptedApiKey, undefined);

  const stored = getDb().likesProvider;
  assert.ok(stored);
  assert.equal(stored.apiKey, null);
  assert.ok(stored.encryptedApiKey && stored.encryptedApiKey !== secretLikesKey);

  const pub = await getLikesProviderPublicConfig();
  assert.equal(pub.hasApiKey, true);
  assert.equal(pub.name, 'Krypton Test Likes Gateway');
  assert.equal((pub as unknown as Record<string, unknown>).apiKey, undefined);

  const directPub = toPublicLikesProviderConfig(stored);
  assert.equal((directPub as unknown as Record<string, unknown>).encryptedApiKey, undefined);
});

test('Successful upstream order maps fields, records stages, and deduplicates repeat requests', async () => {
  clearLikesIdempotencyCacheForTests();

  let fetchCallCount = 0;
  let capturedAuthHeader = '';
  let capturedBody: Record<string, unknown> = {};
  const observedStages: Array<{ stage: string; percent: number }> = [];

  const mockFetch = async (_input: RequestInfo | URL, init?: RequestInit) => {
    fetchCallCount += 1;
    const headersObj = (init?.headers || {}) as Record<string, string>;
    capturedAuthHeader = headersObj.Authorization || headersObj.authorization || '';
    capturedBody = init?.body ? JSON.parse(String(init.body)) : {};

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Likes delivered successfully',
        data: {
          player: {
            uid: '338277714',
            nickname: 'KRYPTON_KING',
            region: 'ME',
          },
          likes_before: 12450,
          likes_after: 12550,
          likes_added: 100,
        },
      }),
      {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }
    );
  };

  for (const validCount of [25, 50, 100] as const) {
    const outcome = await submitFreeFireLikesOrder({
      uid: '338277714',
      count: validCount,
      region: 'ME',
      idempotencyKey: `idem-valid-${validCount}`,
      fetchImpl: mockFetch,
      onProgress: (stage, percent) => {
        observedStages.push({ stage, percent });
      },
    });
    assert.equal(outcome.ok, true);
  }

  assert.equal(fetchCallCount, 3);
  assert.equal(capturedAuthHeader, `Bearer ${secretLikesKey}`);
  assert.equal(capturedBody.uid, '338277714');
  assert.equal(capturedBody.count, 100);
  assert.equal(capturedBody.region, 'ME');
  assert.ok(observedStages.some((s) => s.stage === 'connecting'));
  assert.ok(observedStages.some((s) => s.stage === 'fetching'));
  assert.ok(observedStages.some((s) => s.stage === 'processing'));

  // Repeat call with same idempotencyKey must hit cache without calling fetch again
  const firstCalls = fetchCallCount;
  const dup = await submitFreeFireLikesOrder({
    uid: '338277714',
    count: 100,
    region: 'ME',
    idempotencyKey: 'idem-valid-100',
    fetchImpl: mockFetch,
  });

  assert.equal(dup.ok, true);
  assert.equal(fetchCallCount, firstCalls);
  if (dup.ok) {
    assert.equal(dup.result.deduplicated, true);
    assert.equal(dup.result.nickname, 'KRYPTON_KING');
    assert.equal(dup.result.likesBefore, 12450);
    assert.equal(dup.result.likesAfter, 12550);
    assert.equal(dup.result.likesAdded, 100);
    assert.equal(dup.result.uid, '338277714');
    assert.equal(dup.result.region, 'ME');
  }
});

test('Upstream 429, HTML error pages, and { success: false } return proper diagnostics', async () => {
  // 1. Upstream 429 with Retry-After
  clearLikesIdempotencyCacheForTests();
  const rateLimitOutcome = await submitFreeFireLikesOrder({
    uid: '338277714',
    count: 25,
    idempotencyKey: 'idem-429',
    fetchImpl: async () =>
      new Response(JSON.stringify({ message: 'Too many upstream requests' }), {
        status: 429,
        headers: {
          'content-type': 'application/json',
          'retry-after': '45',
        },
      }),
  });
  assert.equal(rateLimitOutcome.ok, false);
  if (!rateLimitOutcome.ok) {
    assert.equal(rateLimitOutcome.status, 429);
    assert.equal(rateLimitOutcome.retryAfterSec, 45);
  }

  // 2. Upstream HTML response -> 502
  clearLikesIdempotencyCacheForTests();
  const htmlOutcome = await submitFreeFireLikesOrder({
    uid: '338277714',
    count: 50,
    idempotencyKey: 'idem-html',
    fetchImpl: async () =>
      new Response('<!DOCTYPE html><html><body>Cloudflare Challenge</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      }),
  });
  assert.equal(htmlOutcome.ok, false);
  if (!htmlOutcome.ok) {
    assert.equal(htmlOutcome.status, 502);
  }

  // 3. Explicit { success: false } -> 400 + redacts leaked secret
  clearLikesIdempotencyCacheForTests();
  const explicitFailOutcome = await submitFreeFireLikesOrder({
    uid: '338277714',
    count: 100,
    idempotencyKey: 'idem-fail-json',
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          success: false,
          message: `Daily limit reached for ${secretLikesKey}`,
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }
      ),
  });
  assert.equal(explicitFailOutcome.ok, false);
  if (!explicitFailOutcome.ok) {
    assert.equal(explicitFailOutcome.status, 400);
    assert.equal(explicitFailOutcome.error.includes(secretLikesKey), false);
    assert.ok(explicitFailOutcome.error.includes('[REDACTED]'));
  }
});

test('Public config and HTTP endpoints enforce Free Fire Likes contract & Super Admin RBAC', async () => {
  const pubRes = await fetch(`${appBaseUrl}/api/config/public`);
  assert.equal(pubRes.status, 200);
  const pubJson = (await pubRes.json()) as Record<string, unknown>;
  assert.equal(pubJson.platformMode, 'dual_checker');
  assert.equal(pubJson.musicEnabled, false);
  assert.equal(pubJson.pubgEnabled, true);
  assert.equal(pubJson.dnaEnabled, true);
  assert.deepEqual(pubJson.likesSupportedCounts, [25, 50, 100]);

  // Unauthenticated /api/freefire/likes strictly returns 401
  const guestLegacyLikes = await fetch(`${appBaseUrl}/api/freefire/likes`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ uid: '338277714', count: 25 }),
  });
  assert.equal(guestLegacyLikes.status, 401);

  // Regular user cannot read or mutate admin likes provider
  const userToken = signAuthToken({
    sub: regularUserId,
    role: 'user',
    email: 'player1@krypton-ff.test',
    tokenVersion: 1,
  });

  // Invalid count over HTTP returns 400 for authenticated user
  const badRes = await fetch(`${appBaseUrl}/api/freefire/likes`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      Authorization: `Bearer ${userToken}`,
    },
    body: JSON.stringify({ uid: '338277714', count: 75 }),
  });
  assert.equal(badRes.status, 400);
  const forbiddenRes = await fetch(`${appBaseUrl}/api/admin/likes-provider`, {
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.equal(forbiddenRes.status, 403);

  // Super Admin can read provider config without seeing encrypted secret
  const adminToken = signAuthToken({
    sub: superAdminId,
    role: 'admin',
    email: 'superadmin@krypton-ff.test',
    tokenVersion: 1,
  });
  const adminRes = await fetch(`${appBaseUrl}/api/admin/likes-provider`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(adminRes.status, 200);
  const adminJson = (await adminRes.json()) as {
    provider: Record<string, unknown>;
    logs: unknown[];
  };
  assert.equal(adminJson.provider.hasApiKey, true);
  assert.equal(adminJson.provider.encryptedApiKey, undefined);
  assert.ok(Array.isArray(adminJson.logs));
});

test('Independent /api/likes/* and /api/admin/likes-providers enforce auth, RBAC, and provider redaction', async () => {
  // Public status never leaks provider names, URLs, or keys
  const statusRes = await fetch(`${appBaseUrl}/api/likes/status`);
  assert.equal(statusRes.status, 200);
  const statusJson = (await statusRes.json()) as Record<string, unknown>;
  assert.equal(statusJson.providerName, undefined);
  assert.equal(statusJson.baseUrl, undefined);
  assert.equal(statusJson.apiKey, undefined);
  assert.deepEqual(statusJson.supportedCounts, [25, 50, 100]);

  // /api/likes/send strictly enforces login (HTTP 401)
  const guestSendRes = await fetch(`${appBaseUrl}/api/likes/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid: '338277714', count: 25, region: 'ME' }),
  });
  assert.equal(guestSendRes.status, 401);

  // /api/admin/likes-providers enforces 401 unauth & 403 non-admin
  const unauthAdminRes = await fetch(`${appBaseUrl}/api/admin/likes-providers`);
  assert.equal(unauthAdminRes.status, 401);

  const userToken = signAuthToken({
    sub: regularUserId,
    role: 'user',
    email: 'player1@krypton-ff.test',
    tokenVersion: 1,
  });
  const forbiddenAdminRes = await fetch(`${appBaseUrl}/api/admin/likes-providers`, {
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.equal(forbiddenAdminRes.status, 403);

  // Super Admin CRUD lifecycle works cleanly without exposing plaintext keys
  const adminToken = signAuthToken({
    sub: superAdminId,
    role: 'admin',
    email: 'superadmin@krypton-ff.test',
    tokenVersion: 1,
  });
  const createRes = await fetch(`${appBaseUrl}/api/admin/likes-providers`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: 'Isolated Likes Provider',
      baseUrl: 'https://likes-isolated.example.com',
      endpoint: '/v1/send',
      httpMethod: 'POST',
      authType: 'bearer',
      apiKey: 'sk_isolated_99887766',
      enabled: false,
    }),
  });
  assert.equal(createRes.status, 201);
  const createdJson = (await createRes.json()) as {
    ok: boolean;
    provider: { id: string; hasApiKey: boolean; apiKeyLast4?: string; enabled: boolean };
  };
  assert.equal(createdJson.ok, true);
  assert.equal(createdJson.provider.hasApiKey, true);
  assert.equal(createdJson.provider.apiKeyLast4, '7766');
  assert.equal((createdJson.provider as unknown as Record<string, unknown>).apiKey, undefined);

  const toggleRes = await fetch(
    `${appBaseUrl}/api/admin/likes-providers/${createdJson.provider.id}/toggle`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ enabled: true }),
    }
  );
  assert.equal(toggleRes.status, 200);

  const deleteRes = await fetch(
    `${appBaseUrl}/api/admin/likes-providers/${createdJson.provider.id}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    }
  );
  assert.equal(deleteRes.status, 200);
});
