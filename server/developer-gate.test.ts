import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

process.env.SESSION_SECRET = 'test_session_secret_for_developer_gate_0123456789abcdef';
process.env.API_KEY_PEPPER = 'test_pepper_for_developer_gate_9876543210fedcba';
process.env.ADMIN_EMAIL = 'devgate.super@example.com';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.SUPABASE_ANON_KEY = '';

const { createApp } = await import('../server.ts');
const { signAuthToken } = await import('./auth.ts');
const {
  DEV_GATE_COOKIE,
  DeveloperGatePersistenceError,
  getDeveloperGateAdminOverview,
  isRemotePersistSuccessful,
  resetDeveloperGateForTests,
} = await import('./developer-gate.ts');
const { resetGatewayStoreForTests } = await import('./gateway.ts');
const { getDb, saveDb } = await import('./store.ts');

let server: http.Server;
let baseUrl = '';
let regularUserToken = '';
let moderatorToken = '';
let superAdminToken = '';
const regularUserId = 'usr_devgate_regular';
const moderatorUserId = 'usr_devgate_mod';
const superAdminUserId = 'usr_devgate_super';

function extractCookieValue(res: Response, name: string): string | null {
  const getSetCookie = (res.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie;
  const cookies: string[] =
    typeof getSetCookie === 'function'
      ? getSetCookie.call(res.headers)
      : [res.headers.get('set-cookie') || ''].filter(Boolean);
  for (const raw of cookies) {
    if (raw.startsWith(`${name}=`)) {
      return raw;
    }
  }
  return null;
}

function cookiePair(setCookieHeader: string): string {
  return setCookieHeader.split(';')[0];
}

before(async () => {
  process.env.SESSION_SECRET = 'test_session_secret_for_developer_gate_0123456789abcdef';
  process.env.API_KEY_PEPPER = 'test_pepper_for_developer_gate_9876543210fedcba';

  resetDeveloperGateForTests({ enabled: true, maxAttempts: 3, lockoutMinutes: 5 });
  resetGatewayStoreForTests();

  const db = getDb();
  const nowIso = new Date().toISOString();

  db.users = db.users.filter(
    (u) => !['devgate.user@example.com', 'devgate.mod@example.com', 'devgate.super@example.com'].includes(u.email)
  );
  db.adminAllowlist = db.adminAllowlist.filter(
    (a) => !['devgate.mod@example.com', 'devgate.super@example.com'].includes(a.email)
  );

  db.users.push(
    {
      id: regularUserId,
      email: 'devgate.user@example.com',
      passwordHash: 'unused:hash',
      displayName: 'Regular User',
      role: 'user',
      status: 'active',
      tokenVersion: 1,
      accountStatus: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
      emailVerified: true,
    } as never,
    {
      id: moderatorUserId,
      email: 'devgate.mod@example.com',
      passwordHash: 'unused:hash',
      displayName: 'Moderator User',
      role: 'admin',
      status: 'active',
      tokenVersion: 1,
      accountStatus: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
      emailVerified: true,
    } as never,
    {
      id: superAdminUserId,
      email: 'devgate.super@example.com',
      passwordHash: 'unused:hash',
      displayName: 'Super Admin',
      role: 'admin',
      status: 'active',
      tokenVersion: 1,
      accountStatus: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
      emailVerified: true,
    } as never
  );

  db.adminAllowlist.push(
    {
      id: 'allow_devgate_mod',
      email: 'devgate.mod@example.com',
      adminRole: 'moderator',
      permissions: ['security', 'developer_api_lab'],
      inviteStatus: 'active',
      accountStatus: 'active',
      inviteTokenHash: null,
      inviteExpiresAt: null,
      invitedByEmail: 'devgate.super@example.com',
      addedAt: nowIso,
      acceptedAt: nowIso,
      lastLoginAt: nowIso,
    } as never,
    {
      id: 'allow_devgate_super',
      email: 'devgate.super@example.com',
      adminRole: 'super_admin',
      permissions: ['security', 'developer_api_lab'],
      inviteStatus: 'active',
      accountStatus: 'active',
      inviteTokenHash: null,
      inviteExpiresAt: null,
      invitedByEmail: 'devgate.super@example.com',
      addedAt: nowIso,
      acceptedAt: nowIso,
      lastLoginAt: nowIso,
    } as never
  );

  saveDb();

  regularUserToken = signAuthToken(
    { sub: regularUserId, email: 'devgate.user@example.com', role: 'user', tokenVersion: 1 },
    3600
  );
  moderatorToken = signAuthToken(
    { sub: moderatorUserId, email: 'devgate.mod@example.com', role: 'admin', tokenVersion: 1 },
    3600
  );
  superAdminToken = signAuthToken(
    { sub: superAdminUserId, email: 'devgate.super@example.com', role: 'admin', tokenVersion: 1 },
    3600
  );

  const app = await createApp({ enableFrontend: false });
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert(addr && typeof addr === 'object');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('Developer Portal Security Gate & Unified Gateway Flow', () => {
  it('1 & 8. blocks all /api/developer/* endpoints without gate cookie', async () => {
    for (const [method, path] of [
      ['GET', '/api/developer/docs'],
      ['GET', '/api/developer/overview'],
      ['GET', '/api/developer/openapi.json'],
      ['GET', '/api/developer/postman.json'],
      ['GET', '/api/developer/status'],
      ['POST', '/api/developer/keys'],
      ['POST', '/api/developer/test'],
    ] as const) {
      const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${regularUserToken}`,
        },
        body: method === 'POST' ? JSON.stringify({}) : undefined,
      });
      assert.equal(res.status, 403, `${method} ${path} should return 403 without gate`);
      const body = (await res.json()) as { errorCode?: string; gateRequired?: boolean };
      assert.equal(body.errorCode, 'DEV_GATE_REQUIRED');
      assert.equal(body.gateRequired, true);
    }
  });

  it('7. denies regular users and non-super admins from Developer Portal Security endpoints', async () => {
    for (const [label, token] of [
      ['regular', regularUserToken],
      ['moderator', moderatorToken],
    ] as const) {
      const resGet = await fetch(`${baseUrl}/api/admin/security/developer-portal`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(resGet.status, 403, `${label} must get 403 on GET`);

      const resGen = await fetch(`${baseUrl}/api/admin/security/developer-portal/code/generate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(resGen.status, 403, `${label} must get 403 on generate`);
    }
  });

  it('2, 3, 5, 6, 9, 10, 11. full lifecycle: generate, wrong code + lockout, unlock, key CRUD, live test, revoke key, rotate code & session invalidation', async () => {
    // Super Admin generates access code (one-time reveal)
    const genRes = await fetch(`${baseUrl}/api/admin/security/developer-portal/code/generate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${superAdminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ usageMode: 'multi' }),
    });
    assert.equal(genRes.status, 201, await genRes.clone().text());
    const genData = (await genRes.json()) as { accessCode: string; security: Record<string, unknown> };
    assert.match(genData.accessCode, /^KRP-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    const code1 = genData.accessCode;

    // Ensure plaintext code is NEVER exposed in admin overview or public status
    const overviewStr = JSON.stringify(getDeveloperGateAdminOverview());
    assert.equal(overviewStr.includes(code1), false, 'Plaintext code must never appear in overview');
    const statusRes = await fetch(`${baseUrl}/api/developer/gate/status`);
    const statusJson = (await statusRes.json()) as Record<string, unknown>;
    assert.equal(JSON.stringify(statusJson).includes(code1), false);
    assert.equal(statusJson.enabled, true);
    assert.equal(statusJson.configured, true);
    assert.equal(statusJson.authenticated, false);

    // Wrong codes trigger 401 then 429 lockout
    const bad1 = await fetch(`${baseUrl}/api/developer/gate/authenticate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'WRONG-CODE-1' }),
    });
    assert.equal(bad1.status, 401);
    const bad2 = await fetch(`${baseUrl}/api/developer/gate/authenticate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'WRONG-CODE-2' }),
    });
    assert.equal(bad2.status, 401);
    const bad3 = await fetch(`${baseUrl}/api/developer/gate/authenticate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'WRONG-CODE-3' }),
    });
    assert.equal(bad3.status, 429);
    const bad3Body = (await bad3.json()) as { errorCode?: string };
    assert.equal(bad3Body.errorCode, 'DEV_GATE_LOCKED_OUT');

    // Super Admin rotates code (also clears lockout and bumps sessionVersion)
    const setRes = await fetch(`${baseUrl}/api/admin/security/developer-portal/code/set`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${superAdminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ code: 'NewStrongCode#2026', usageMode: 'multi' }),
    });
    assert.equal(setRes.status, 200);

    // Old code must immediately fail
    const oldRes = await fetch(`${baseUrl}/api/developer/gate/authenticate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: code1 }),
    });
    assert.equal(oldRes.status, 401);

    // Correct new code sets HttpOnly cookie and returns fallback gateToken, unlocking /api/developer/*
    const okRes = await fetch(`${baseUrl}/api/developer/gate/authenticate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'NewStrongCode#2026' }),
    });
    assert.equal(okRes.status, 200);
    const okJson = (await okRes.json()) as {
      ok: boolean;
      authenticated: boolean;
      gateToken?: string;
    };
    assert.equal(okJson.ok, true);
    assert.equal(okJson.authenticated, true);
    assert.ok(okJson.gateToken && okJson.gateToken.length > 20, 'Expected signed gateToken fallback');
    const gateTokenHeader = okJson.gateToken!;
    const setCookieHeader = extractCookieValue(okRes, DEV_GATE_COOKIE);
    assert(setCookieHeader, 'Expected HttpOnly krypton_dev_gate Set-Cookie header');
    assert.match(setCookieHeader, /HttpOnly/i);
    assert.match(setCookieHeader, /SameSite=(Lax|None)/i);
    const gateCookie = cookiePair(setCookieHeader);

    // Verify /api/developer/docs works with X-Developer-Gate-Token even without Cookie header
    const docsTokenRes = await fetch(`${baseUrl}/api/developer/docs`, {
      headers: { 'X-Developer-Gate-Token': gateTokenHeader },
    });
    assert.equal(docsTokenRes.status, 200);

    const statusTokenRes = await fetch(`${baseUrl}/api/developer/gate/status`, {
      headers: { 'X-Developer-Gate-Token': gateTokenHeader },
    });
    const statusTokenJson = (await statusTokenRes.json()) as { authenticated: boolean };
    assert.equal(statusTokenJson.authenticated, true);

    // Verify /api/developer/docs and /api/developer/overview now succeed
    const docsRes = await fetch(`${baseUrl}/api/developer/docs`, {
      headers: { Cookie: gateCookie },
    });
    assert.equal(docsRes.status, 200);

    const ovRes = await fetch(`${baseUrl}/api/developer/overview`, {
      headers: { Cookie: gateCookie, Authorization: `Bearer ${regularUserToken}` },
    });
    assert.equal(ovRes.status, 200);

    // Ensure portal access code can NEVER substitute for an API key on /api/v1/*
    const fakeKeyRes = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { 'X-API-Key': 'NewStrongCode#2026' },
    });
    assert.equal(fakeKeyRes.status, 401);

    // Scenario 9: Create API key via /api/developer/keys (behind gate + user auth)
    const createKeyRes = await fetch(`${baseUrl}/api/developer/keys`, {
      method: 'POST',
      headers: {
        Cookie: gateCookie,
        Authorization: `Bearer ${regularUserToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Audit Key',
        description: 'End-to-end gate test',
        scopes: ['freefire:read', 'stats:read'],
        rateLimitPerMinute: 30,
        expiresAt: null,
      }),
    });
    assert.equal(createKeyRes.status, 201);
    const createdKeyJson = (await createKeyRes.json()) as {
      key: { id: string };
      plaintextKey: string;
    };
    assert.match(createdKeyJson.plaintextKey, /^kff_live_/);

    // Scenario 10: Test created key in Live API Tester (/api/developer/test)
    const testRes = await fetch(`${baseUrl}/api/developer/test`, {
      method: 'POST',
      headers: {
        Cookie: gateCookie,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        apiKey: createdKeyJson.plaintextKey,
        endpoint: '/api/v1/health',
      }),
    });
    assert.equal(testRes.status, 200);
    const testBody = (await testRes.json()) as { ok: boolean; status: number };
    assert.equal(testBody.ok, true);
    assert.equal(testBody.status, 200);

    // Scenario 11: Revoke API key and verify immediate rejection
    const revokeKeyRes = await fetch(
      `${baseUrl}/api/developer/keys/${encodeURIComponent(createdKeyJson.key.id)}/revoke`,
      {
        method: 'POST',
        headers: {
          Cookie: gateCookie,
          Authorization: `Bearer ${regularUserToken}`,
        },
      }
    );
    assert.equal(revokeKeyRes.status, 200);
    const afterRevokeRes = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { 'X-API-Key': createdKeyJson.plaintextKey },
    });
    assert.equal(afterRevokeRes.status, 403);
    const afterRevokeBody = (await afterRevokeRes.json()) as { errorCode?: string };
    assert.equal(afterRevokeBody.errorCode, 'API_KEY_REVOKED');

    // Scenario 6: Revoke all sessions immediately invalidates existing gate cookie AND header token
    const revSessRes = await fetch(`${baseUrl}/api/admin/security/developer-portal/sessions/revoke`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    assert.equal(revSessRes.status, 200);
    const staleRes = await fetch(`${baseUrl}/api/developer/docs`, {
      headers: { Cookie: gateCookie },
    });
    assert.equal(staleRes.status, 403);
    const staleBody = (await staleRes.json()) as { errorCode?: string };
    assert.equal(staleBody.errorCode, 'DEV_GATE_REQUIRED');

    const staleHeaderRes = await fetch(`${baseUrl}/api/developer/docs`, {
      headers: { 'X-Developer-Gate-Token': gateTokenHeader },
    });
    assert.equal(staleHeaderRes.status, 403);
  });

  it('4. rejects expired and single-use consumed codes', async () => {
    // Expired code
    const pastIso = new Date(Date.now() - 60_000).toISOString();
    const setExpRes = await fetch(`${baseUrl}/api/admin/security/developer-portal/code/set`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${superAdminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ code: 'ExpiredCode#123', usageMode: 'multi', expiresAt: pastIso }),
    });
    assert.equal(setExpRes.status, 200);
    const expTry = await fetch(`${baseUrl}/api/developer/gate/authenticate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'ExpiredCode#123' }),
    });
    assert.equal(expTry.status, 403);
    const expBody = (await expTry.json()) as { errorCode?: string };
    assert.equal(expBody.errorCode, 'DEV_GATE_CODE_EXPIRED');

    // Single-use code succeeds once then rejects
    const futureIso = new Date(Date.now() + 60 * 60_000).toISOString();
    const setSingleRes = await fetch(`${baseUrl}/api/admin/security/developer-portal/code/set`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${superAdminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ code: 'SingleUse#9876', usageMode: 'single', expiresAt: futureIso }),
    });
    assert.equal(setSingleRes.status, 200);

    const firstUse = await fetch(`${baseUrl}/api/developer/gate/authenticate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'SingleUse#9876' }),
    });
    assert.equal(firstUse.status, 200);

    const secondUse = await fetch(`${baseUrl}/api/developer/gate/authenticate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'SingleUse#9876' }),
    });
    assert.equal(secondUse.status, 403);
    const secondBody = (await secondUse.json()) as { errorCode?: string };
    assert.equal(secondBody.errorCode, 'DEV_GATE_CODE_CONSUMED');
  });

  it('12. enforces fail-closed disabledBehavior=locked when gate is disabled', async () => {
    const patchRes = await fetch(`${baseUrl}/api/admin/security/developer-portal`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${superAdminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ enabled: false, disabledBehavior: 'locked' }),
    });
    assert.equal(patchRes.status, 200);

    const statusRes = await fetch(`${baseUrl}/api/developer/gate/status`);
    const statusBody = (await statusRes.json()) as {
      enabled: boolean;
      lockedClosed: boolean;
      authenticated: boolean;
    };
    assert.equal(statusBody.enabled, false);
    assert.equal(statusBody.lockedClosed, true);
    assert.equal(statusBody.authenticated, false);

    const docsRes = await fetch(`${baseUrl}/api/developer/docs`);
    assert.equal(docsRes.status, 403);
    const docsBody = (await docsRes.json()) as { errorCode?: string; lockedClosed?: boolean };
    assert.equal(docsBody.errorCode, 'DEV_GATE_DISABLED_LOCKED');
    assert.equal(docsBody.lockedClosed, true);

    // Re-enable gate cleanly for subsequent checks
    const reEnable = await fetch(`${baseUrl}/api/admin/security/developer-portal`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${superAdminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ enabled: true, disabledBehavior: 'locked' }),
    });
    assert.equal(reEnable.status, 200);
  });

  it('13. serves OpenAPI 3.0.3, Postman v2.1, live /status and supports Bearer auth in playground', async () => {
    const setRes = await fetch(`${baseUrl}/api/admin/security/developer-portal/code/set`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${superAdminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ code: 'SpecsCheck#2026', usageMode: 'multi' }),
    });
    assert.equal(setRes.status, 200);

    const authRes = await fetch(`${baseUrl}/api/developer/gate/authenticate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'SpecsCheck#2026' }),
    });
    assert.equal(authRes.status, 200);
    const gateCookie = cookiePair(extractCookieValue(authRes, DEV_GATE_COOKIE)!);

    const oaRes = await fetch(`${baseUrl}/api/developer/openapi.json`, {
      headers: { Cookie: gateCookie },
    });
    assert.equal(oaRes.status, 200);
    const oaJson = (await oaRes.json()) as { openapi?: string; paths?: Record<string, unknown> };
    assert.equal(oaJson.openapi, '3.0.3');
    assert.ok(oaJson.paths?.['/api/v1/freefire/account']);

    const pmRes = await fetch(`${baseUrl}/api/developer/postman.json`, {
      headers: { Cookie: gateCookie },
    });
    assert.equal(pmRes.status, 200);
    const pmJson = (await pmRes.json()) as { info?: { schema?: string } };
    assert.match(pmJson.info?.schema || '', /collection\/v2\.1\.0/);

    const stRes = await fetch(`${baseUrl}/api/developer/status`, {
      headers: { Cookie: gateCookie },
    });
    assert.equal(stRes.status, 200);
    const stJson = (await stRes.json()) as { ok?: boolean; services?: Record<string, unknown> };
    assert.equal(stJson.ok, true);
    assert.ok(stJson.services?.freefireApi);
    assert.ok(stJson.services?.database);

    const createKeyRes = await fetch(`${baseUrl}/api/developer/keys`, {
      method: 'POST',
      headers: {
        Cookie: gateCookie,
        Authorization: `Bearer ${regularUserToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Bearer Playground Key',
        scopes: ['stats:read'],
        rateLimitPerMinute: 30,
      }),
    });
    assert.equal(createKeyRes.status, 201);
    const { plaintextKey } = (await createKeyRes.json()) as { plaintextKey: string };

    const bearerTestRes = await fetch(`${baseUrl}/api/developer/test`, {
      method: 'POST',
      headers: {
        Cookie: gateCookie,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        apiKey: plaintextKey,
        authMethod: 'bearer',
        endpoint: '/api/v1/health',
      }),
    });
    assert.equal(bearerTestRes.status, 200);
    const bearerBody = (await bearerTestRes.json()) as {
      ok: boolean;
      status: number;
      authMethod: string;
    };
    assert.equal(bearerBody.ok, true);
    assert.equal(bearerBody.status, 200);
    assert.equal(bearerBody.authMethod, 'bearer');
  });

  it('14. enforces apiAccessPolicy open vs key validation & global IP rate limit without touching disk file', async () => {
    // Enable open mode with tight global IP rate limit (max 5 in 60s)
    const openRes = await fetch(`${baseUrl}/api/admin/security/developer-portal`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${superAdminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        apiAccessPolicy: {
          mode: 'open',
          globalIpRateLimitEnabled: true,
          globalIpRateLimitMax: 20,
          globalIpRateLimitWindowSec: 60,
        },
      }),
    });
    assert.equal(openRes.status, 200);

    // Anonymous request succeeds in open mode
    const anonRes = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(anonRes.status, 200);

    // Invalid API key must STILL be rejected even in open mode
    const badKeyRes = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { 'X-API-Key': 'kff_live_invalid_should_fail' },
    });
    assert.equal(badKeyRes.status, 401);

    // Trigger global IP rate limit (429)
    let hit429 = false;
    for (let i = 0; i < 25; i += 1) {
      const r = await fetch(`${baseUrl}/api/v1/health`);
      if (r.status === 429) {
        const body = (await r.json()) as { errorCode?: string };
        assert.equal(body.errorCode, 'GLOBAL_RATE_LIMIT_EXCEEDED');
        hit429 = true;
        break;
      }
    }
    assert.equal(hit429, true, 'Expected global IP rate limit to return HTTP 429');

    // Verify live data/developer-gate.json on disk was NEVER poisoned by tests
    const diskPath = path.join(process.cwd(), 'data', 'developer-gate.json');
    if (fs.existsSync(diskPath)) {
      const diskJson = JSON.parse(fs.readFileSync(diskPath, 'utf8')) as {
        enabled?: boolean;
        disabledBehavior?: string;
      };
      assert.equal(diskJson.enabled, true, 'Live data/developer-gate.json must remain enabled: true');
      assert.equal(
        diskJson.disabledBehavior,
        'locked',
        'Live data/developer-gate.json must remain disabledBehavior: locked'
      );
    }
  });

  it('15. accurately evaluates { ok: false } remote persistence results and DeveloperGatePersistenceError', () => {
    const failObj = isRemotePersistSuccessful({ ok: false, error: 'boom' });
    assert.equal(failObj.ok, false);
    assert.equal(failObj.error, 'boom');

    const okObj = isRemotePersistSuccessful({ ok: true });
    assert.equal(okObj.ok, true);

    assert.equal(isRemotePersistSuccessful(false).ok, false);
    assert.equal(isRemotePersistSuccessful(true).ok, true);

    const err = new DeveloperGatePersistenceError('DB down');
    assert.equal(err.status, 503);
    assert.equal(err.code, 'DEV_GATE_DB_UNAVAILABLE');
  });
});
