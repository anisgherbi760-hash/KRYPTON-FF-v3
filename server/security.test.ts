import assert from 'node:assert/strict';
import fs from 'node:fs';
import type http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

// Force isolated local store and deterministic ephemeral runtime before importing server modules
const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'krypton-sec-test-'));
process.env.DATA_DIR = tempDataDir;
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.SUPABASE_ANON_KEY = '';
process.env.SESSION_SECRET = 'test_session_secret_with_more_than_32_characters_for_ci_12345';
process.env.ADMIN_EMAIL = 'owner@krypton-ff.test';

const { createApp } = await import('../server.ts');
const { getDb, saveDb } = await import('./store.ts');
const { hashPassword, signAuthToken, signOAuthStateToken, verifyAuthToken } = await import('./auth.ts');
const {
  assertSafeExternalHttpsUrl,
  recordSecurityEvent,
  resetSecurityTelemetryForTests,
} = await import('./security.ts');
const { resetRateLimiterForTests } = await import('./rateLimit.ts');
const { normalizeSystemSettings } = await import('./adminAnalytics.ts');

let server: http.Server;
let baseUrl = '';

const regularUserId = '11111111-1111-4111-8111-111111111111';
const secondUserId = '22222222-2222-4222-8222-222222222222';
const adminUserId = '33333333-3333-4333-8333-333333333333';

function seedUsers() {
  const db = getDb();
  const now = new Date().toISOString();
  db.users = [
    {
      id: regularUserId,
      username: 'player_one',
      fullName: 'Player One',
      email: 'user1@krypton-ff.test',
      phone: '0550112233',
      role: 'user',
      status: 'active',
      passwordHash: hashPassword('StrongPass#1234'),
      emailVerified: true,
      verificationToken: null,
      verificationExpiresAt: null,
      resetToken: null,
      resetExpiresAt: null,
      authProvider: 'local',
      termsAcceptedAt: now,
      lastLoginAt: now,
      tokenVersion: 1,
      createdAt: now,
    },
    {
      id: secondUserId,
      username: 'player_two',
      fullName: 'Player Two',
      email: 'user2@krypton-ff.test',
      phone: '0550998877',
      role: 'user',
      status: 'active',
      passwordHash: hashPassword('StrongPass#5678'),
      emailVerified: true,
      verificationToken: null,
      verificationExpiresAt: null,
      resetToken: null,
      resetExpiresAt: null,
      authProvider: 'local',
      termsAcceptedAt: now,
      lastLoginAt: now,
      tokenVersion: 1,
      createdAt: now,
    },
    {
      id: adminUserId,
      username: 'owner_admin',
      fullName: 'Owner Admin',
      email: 'owner@krypton-ff.test',
      phone: '0550000001',
      role: 'admin',
      status: 'active',
      passwordHash: hashPassword('AdminPass#9999'),
      emailVerified: true,
      verificationToken: null,
      verificationExpiresAt: null,
      resetToken: null,
      resetExpiresAt: null,
      authProvider: 'local',
      termsAcceptedAt: now,
      lastLoginAt: now,
      tokenVersion: 1,
      createdAt: now,
    },
  ];
  db.adminAllowlist = [
    {
      id: 'allow-owner-1',
      email: 'owner@krypton-ff.test',
      adminRole: 'super_admin',
      permissions: [
        'overview',
        'users',
        'admins',
        'uid_checker',
        'complaints',
        'dna',
        'ai',
        'providers',
        'pubg_providers',
        'verification',
        'gallery',
        'faqs',
        'content',
        'notifications',
        'analytics',
        'logs',
        'security',
        'settings',
      ],
      inviteStatus: 'active',
      accountStatus: 'active',
      invitedByEmail: 'system',
      addedAt: now,
      acceptedAt: now,
      lastLoginAt: now,
      inviteTokenHash: null,
      inviteExpiresAt: null,
    },
  ];
  db.complaints = [
    {
      id: 'cmp-user2-private',
      complaintCode: 'CMP-PRIV01',
      userId: secondUserId,
      userEmail: 'user2@krypton-ff.test',
      userName: 'Player Two',
      category: 'other',
      title: 'Private Support Ticket',
      details: 'Only user 2 owns this complaint record.',
      status: 'new',
      aiAutoReplied: false,
      escalatedToAdmin: true,
      unreadByUser: false,
      messages: [],
      createdAt: now,
      updatedAt: now,
    },
  ];
  db.securitySettings = {
    maxLoginAttemptsPerMinute: 20,
    apiRateLimitPerMinute: 120,
    registerRateLimitPerMinute: 10,
    bruteForceMaxFailures: 4,
    bruteForceLockoutMinutes: 5,
    requireVerifiedEmailForActions: true,
    sessionDefaultHours: 24,
    rememberMeDays: 30,
    blockedIps: [],
  };
  saveDb();
}

before(async () => {
  seedUsers();
  const app = await createApp({ enableFrontend: false });
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  fs.rmSync(tempDataDir, { recursive: true, force: true });
});

function makeUserToken(userId = regularUserId, role: 'user' | 'admin' = 'user', tokenVersion = 1) {
  const email =
    userId === adminUserId
      ? 'owner@krypton-ff.test'
      : userId === secondUserId
      ? 'user2@krypton-ff.test'
      : 'user1@krypton-ff.test';
  return signAuthToken({ sub: userId, role, email, tokenVersion }, 3600);
}

// ==================================================
// TEST 1: UNAUTHORIZED & REGULAR USER ADMIN ACCESS
// ==================================================

test('1. Unauthorized access to /admin and /api/admin/* is blocked (401/403)', async () => {
  const adminPageRes = await fetch(`${baseUrl}/admin`);
  assert.equal(adminPageRes.status, 403);

  const apiOverviewRes = await fetch(`${baseUrl}/api/admin/overview`);
  assert.ok(apiOverviewRes.status === 401 || apiOverviewRes.status === 403);

  const secOverviewRes = await fetch(`${baseUrl}/api/admin/security/overview`);
  assert.ok(secOverviewRes.status === 401 || secOverviewRes.status === 403);
});

test('2. Regular user calling admin API or escalating role via payload is blocked (403)', async () => {
  const userToken = makeUserToken(regularUserId, 'user');

  const adminRes = await fetch(`${baseUrl}/api/admin/overview`, {
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.equal(adminRes.status, 403);

  const secRes = await fetch(`${baseUrl}/api/admin/security/overview`, {
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.equal(secRes.status, 403);

  const tamperRes = await fetch(`${baseUrl}/api/user/profile`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${userToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fullName: 'Hacker', role: 'admin', adminRole: 'super_admin' }),
  });
  assert.equal(tamperRes.status, 403);
});

// ==================================================
// TEST 3: IDOR PROTECTION
// ==================================================

test('3. IDOR protection blocks User 1 from accessing/replying to User 2 complaint', async () => {
  const user1Token = makeUserToken(regularUserId, 'user');

  const replyAttempt = await fetch(`${baseUrl}/api/complaints/cmp-user2-private/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${user1Token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ body: 'Trying to access another user ticket' }),
  });
  assert.equal(replyAttempt.status, 404);

  const myComplaints = await fetch(`${baseUrl}/api/complaints/my`, {
    headers: { Authorization: `Bearer ${user1Token}` },
  });
  assert.equal(myComplaints.status, 200);
  const body = (await myComplaints.json()) as { complaints: { id: string }[] };
  assert.equal(body.complaints.some((c) => c.id === 'cmp-user2-private'), false);

  const hasIdorEvent = getDb().securityEvents.some((e) => e.category === 'idor_attempt');
  assert.equal(hasIdorEvent, true);
});

// ==================================================
// TEST 4: RATE LIMITING & BRUTE-FORCE LOCKOUT
// ==================================================

test('4. Rate limiter and brute-force guard trigger 429 with rate headers', async () => {
  resetRateLimiterForTests();
  const db = getDb();
  db.securitySettings.maxLoginAttemptsPerMinute = 3;
  db.securitySettings.bruteForceMaxFailures = 3;
  saveDb();

  let lastStatus = 200;
  let retryAfter: string | null = null;
  for (let i = 0; i < 5; i++) {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'user1@krypton-ff.test',
        password: 'WrongPassword123',
      }),
    });
    lastStatus = res.status;
    if (res.status === 429) {
      retryAfter = res.headers.get('retry-after');
      assert.ok(res.headers.get('x-ratelimit-limit'));
      break;
    }
  }
  assert.equal(lastStatus, 429);
  assert.ok(retryAfter, 'Expected Retry-After header on 429 response');

  // Restore generous limit for subsequent tests
  db.securitySettings.maxLoginAttemptsPerMinute = 100;
  saveDb();
  resetRateLimiterForTests();
});

// ==================================================
// TEST 5: MALICIOUS INPUTS, PATH TRAVERSAL & SSRF
// ==================================================

test('5. Rejects SQLi-like inputs, XSS URLs, path traversal, and SSRF URLs', async () => {
  const user1Token = makeUserToken(regularUserId, 'user');
  const adminToken = makeUserToken(adminUserId, 'admin');

  // Unauthenticated check-account is blocked with 401
  const guestCheck = await fetch(`${baseUrl}/api/freefire/check-account`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid: '123456789', region: 'AUTO' }),
  });
  assert.equal(guestCheck.status, 401);

  // SQLi-like UID rejected by Zod regex
  const sqliRes = await fetch(`${baseUrl}/api/freefire/check-account`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${user1Token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ uid: "123456' OR 1=1--", region: 'AUTO' }),
  });
  assert.equal(sqliRes.status, 400);

  // XSS / javascript: URI in profile avatarUrl rejected
  const xssRes = await fetch(`${baseUrl}/api/user/profile`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${user1Token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ avatarUrl: 'javascript:alert(document.cookie)' }),
  });
  assert.equal(xssRes.status, 400);

  // Path traversal blocked & legacy store endpoints removed
  const trav1 = await fetch(`${baseUrl}/api/avatars/..%2f..%2fpackage.json`);
  assert.ok(trav1.status === 400 || trav1.status === 404);

  const removedOrders = await fetch(`${baseUrl}/api/orders/my`, {
    headers: { Authorization: `Bearer ${user1Token}` },
  });
  assert.equal(removedOrders.status, 404);

  const removedPackages = await fetch(`${baseUrl}/api/packages`);
  assert.equal(removedPackages.status, 404);

  // SSRF in Admin AI provider update rejected
  for (const dangerousUrl of [
    'http://127.0.0.1:8080/v1',
    'https://169.254.169.254/latest/meta-data',
    'https://localhost:3000/api',
    'https://10.0.0.5/v1',
  ]) {
    const ssrfRes = await fetch(`${baseUrl}/api/admin/ai-settings`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        providerConfig: { enabled: true, baseUrl: dangerousUrl, model: 'gpt-4o-mini' },
      }),
    });
    assert.equal(ssrfRes.status, 400, `Expected 400 for SSRF URL ${dangerousUrl}`);
  }

  // Unit tests for SSRF DNS/IP validator
  const privateCheck = await assertSafeExternalHttpsUrl('https://100.64.0.1/v1');
  assert.equal(privateCheck.valid, false);
  const internalHostCheck = await assertSafeExternalHttpsUrl('https://metadata.google.internal/computeMetadata');
  assert.equal(internalHostCheck.valid, false);
});

// ==================================================
// TEST 6: FORBIDDEN FILE UPLOADS (FAKE PNG / HTML / SVG)
// ==================================================

test('6. Rejects HTML/SVG/spoofed PNG uploads and allows genuine PNG with nosniff', async () => {
  const user1Token = makeUserToken(regularUserId, 'user');

  // Fake PNG containing HTML/script bytes
  const fakePngB64 = Buffer.from('<script>alert(1)</script>').toString('base64');
  const fakeRes = await fetch(`${baseUrl}/api/user/avatar`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${user1Token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ dataUrl: `data:image/png;base64,${fakePngB64}` }),
  });
  assert.equal(fakeRes.status, 400);

  // SVG upload rejected
  const svgB64 = Buffer.from('<svg onload="alert(1)"></svg>').toString('base64');
  const svgRes = await fetch(`${baseUrl}/api/user/avatar`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${user1Token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ dataUrl: `data:image/svg+xml;base64,${svgB64}` }),
  });
  assert.equal(svgRes.status, 400);

  // PNG magic header + trailing <script> payload rejected
  const hybridBuf = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.from('<html><script>alert(1)</script></html>'),
  ]);
  const hybridRes = await fetch(`${baseUrl}/api/user/avatar`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${user1Token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ dataUrl: `data:image/png;base64,${hybridBuf.toString('base64')}` }),
  });
  assert.equal(hybridRes.status, 400);

  // Genuine 1x1 PNG upload accepted and served with nosniff
  const validPngB64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const okRes = await fetch(`${baseUrl}/api/user/avatar`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${user1Token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ dataUrl: `data:image/png;base64,${validPngB64}` }),
  });
  assert.equal(okRes.status, 200);
  const okJson = (await okRes.json()) as { avatarUrl: string };
  assert.match(okJson.avatarUrl, /^\/api\/avatars\/avatar_[a-f0-9]+_\d+\.png$/);

  const imgRes = await fetch(`${baseUrl}${okJson.avatarUrl}`);
  assert.equal(imgRes.status, 200);
  assert.equal(imgRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(imgRes.headers.get('content-disposition'), 'inline');
});

// ==================================================
// TEST 7: CSRF & SESSION REVOCATION
// ==================================================

test('7. CSRF cross-origin cookie mutation blocked and logged-out/revoked tokens rejected', async () => {
  const user1Token = makeUserToken(regularUserId, 'user');
  const adminToken = makeUserToken(adminUserId, 'admin');

  // Cross-origin CSRF attack on cookie-authenticated mutation
  const csrfRes = await fetch(`${baseUrl}/api/user/profile`, {
    method: 'PUT',
    headers: {
      Cookie: `krypton_session=${user1Token}`,
      Origin: 'https://evil-attacker.example',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fullName: 'CSRF Victim' }),
  });
  assert.equal(csrfRes.status, 403);

  // OAuth state token cannot pass as session token
  const oauthStateTok = signOAuthStateToken('google', 'nonce123', 300);
  assert.equal(verifyAuthToken(oauthStateTok), null);

  // Logout revokes token JTI immediately
  const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${user1Token}` },
  });
  assert.equal(logoutRes.status, 200);

  const replayAfterLogout = await fetch(`${baseUrl}/api/user/profile`, {
    headers: { Authorization: `Bearer ${user1Token}` },
  });
  assert.equal(replayAfterLogout.status, 401);

  // Admin revokes all sessions for User 2
  const user2Token = makeUserToken(secondUserId, 'user', 1);
  const revokeRes = await fetch(`${baseUrl}/api/admin/security/revoke-user-sessions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ emailOrUserId: 'user2@krypton-ff.test' }),
  });
  assert.equal(revokeRes.status, 200);

  const replayAfterVersionBump = await fetch(`${baseUrl}/api/dna/cards`, {
    headers: { Authorization: `Bearer ${user2Token}` },
  });
  assert.equal(replayAfterVersionBump.status, 401);
});

// ==================================================
// TEST 8: HEADERS, CORS, REDACTION & SECURITY CENTER
// ==================================================

test('8. Security headers, strict CORS, log redaction, and Admin Security Center work properly', async () => {
  const adminToken = makeUserToken(adminUserId, 'admin');

  const healthRes = await fetch(`${baseUrl}/api/health`, {
    headers: { Origin: 'https://untrusted-origin.example' },
  });
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.headers.get('access-control-allow-origin'), null);
  assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(healthRes.headers.get('x-powered-by'), null);
  assert.match(healthRes.headers.get('content-security-policy') || '', /frame-ancestors/);
  assert.equal(healthRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');

  const logged = await recordSecurityEvent({
    category: 'auth_failure',
    severity: 'medium',
    message: 'Test redaction check',
    ip: '198.51.100.42',
    details: {
      password: 'MyRealPassword!',
      token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.abc.def',
      safeField: 'visible',
    },
  });
  assert.equal(logged.ipMasked, '198.51.100.x');
  assert.equal(logged.details?.password, '[REDACTED]');
  assert.equal(logged.details?.token, '[REDACTED]');
  assert.equal(logged.details?.safeField, 'visible');

  const secOverviewRes = await fetch(`${baseUrl}/api/admin/security/overview`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(secOverviewRes.status, 200);
  const secOverviewJson = (await secOverviewRes.json()) as {
    overview: { securityScore: number; recentEvents: { ipMasked: string }[] };
  };
  assert.ok(typeof secOverviewJson.overview.securityScore === 'number');

  const scanRes = await fetch(`${baseUrl}/api/admin/security/scan`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(scanRes.status, 200);

  resetSecurityTelemetryForTests();
});

// ==================================================
// TEST 9: STATIC CLIENT-SIDE SECRET SCAN
// ==================================================

test('9. No private server secrets or env references appear in client src/ files', () => {
  const forbiddenRegexes = [
    /(?:process|import\.meta)\.env\.(?:SUPABASE_SERVICE_ROLE_KEY|RESEND_API_KEY|FIREBASE_PRIVATE_KEY|TURNSTILE_SECRET_KEY|NFTOKEN_API_KEY|SESSION_SECRET)/,
    /VITE_(?:SUPABASE_SERVICE_ROLE_KEY|RESEND_API_KEY|FIREBASE_PRIVATE_KEY|TURNSTILE_SECRET_KEY|SESSION_SECRET)/,
    /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/,
    /sb_secret_[A-Za-z0-9_-]{12,}/,
    /re_[A-Za-z0-9]{20,}/,
  ];

  function walkDir(dir: string): string[] {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walkDir(full));
      else if (/\.(ts|tsx|js|jsx|html)$/.test(entry.name)) out.push(full);
    }
    return out;
  }

  const clientFiles = walkDir(path.resolve(process.cwd(), 'src'));
  for (const file of clientFiles) {
    const content = fs.readFileSync(file, 'utf8');
    for (const pattern of forbiddenRegexes) {
      assert.equal(
        pattern.test(content),
        false,
        `Forbidden secret pattern ${pattern} matched in client file ${file}`
      );
    }
  }
});

// ==================================================
// TEST 10: MAINTENANCE MODE NORMALIZATION & ADMIN TOGGLE
// ==================================================

test('10. Maintenance mode normalizes string values safely, keeps public access open when false, and toggles manually via admin', async () => {
  const adminToken = makeUserToken(adminUserId, 'admin');

  // Verify non-boolean strings do not coerce to true
  assert.equal(
    normalizeSystemSettings({ maintenanceMode: 'false' as unknown as boolean }).maintenanceMode,
    false
  );
  assert.equal(
    normalizeSystemSettings({ maintenanceMode: '0' as unknown as boolean }).maintenanceMode,
    false
  );
  assert.equal(
    normalizeSystemSettings({ maintenanceMode: 'true' as unknown as boolean }).maintenanceMode,
    true
  );

  // Public endpoints must start open with no-store caching and empty maintenanceMessage when inactive
  const configRes = await fetch(`${baseUrl}/api/config/public`);
  assert.equal(configRes.status, 200);
  assert.match(configRes.headers.get('cache-control') || '', /no-store/i);
  const configJson = (await configRes.json()) as { maintenanceMode: boolean };
  assert.equal(configJson.maintenanceMode, false);

  const contentRes = await fetch(`${baseUrl}/api/content/public`);
  assert.equal(contentRes.status, 200);
  assert.match(contentRes.headers.get('cache-control') || '', /no-store/i);
  const contentJson = (await contentRes.json()) as {
    system: { maintenanceMode: boolean; maintenanceMessage: string };
  };
  assert.equal(contentJson.system.maintenanceMode, false);
  assert.equal(contentJson.system.maintenanceMessage, '');

  // Admin can manually enable maintenance mode
  const enableRes = await fetch(`${baseUrl}/api/admin/security/maintenance`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ enabled: true, message: 'صيانة اختبارية' }),
  });
  assert.equal(enableRes.status, 200);
  const enableJson = (await enableRes.json()) as { system: { maintenanceMode: boolean } };
  assert.equal(enableJson.system.maintenanceMode, true);

  const regularUserToken = makeUserToken(regularUserId, 'user');
  const blockedCheckRes = await fetch(`${baseUrl}/api/freefire/check-account`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${regularUserToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ uid: '123456789' }),
  });
  assert.equal(blockedCheckRes.status, 503);
  const blockedCheckJson = (await blockedCheckRes.json()) as { maintenanceMode?: boolean };
  assert.equal(blockedCheckJson.maintenanceMode, true);

  // Admin can manually disable maintenance mode again
  const disableRes = await fetch(`${baseUrl}/api/admin/security/maintenance`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ enabled: false }),
  });
  assert.equal(disableRes.status, 200);
  const disableJson = (await disableRes.json()) as { system: { maintenanceMode: boolean } };
  assert.equal(disableJson.system.maintenanceMode, false);

  const restoredContentRes = await fetch(`${baseUrl}/api/content/public`);
  assert.equal(restoredContentRes.status, 200);
  const restoredContentJson = (await restoredContentRes.json()) as {
    system: { maintenanceMode: boolean; maintenanceMessage: string };
  };
  assert.equal(restoredContentJson.system.maintenanceMode, false);
  assert.equal(restoredContentJson.system.maintenanceMessage, '');
});

// ==================================================
// TEST 11: ADMIN IMMEDIATE REFLECTION & NO-STORE HEADERS
// ==================================================

test('11. Admin mutations include no-store headers and reflect immediately on admin & public endpoints', async () => {
  const adminToken = makeUserToken(adminUserId, 'admin');

  // 1) Update system settings (dnaEnabled, pubgEnabled)
  const sysPut = await fetch(`${baseUrl}/api/admin/settings/system`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      system: {
        dnaEnabled: false,
        pubgEnabled: false,
      },
    }),
  });
  assert.equal(sysPut.status, 200);
  assert.match(sysPut.headers.get('cache-control') || '', /no-store/i);

  const sysGet = await fetch(`${baseUrl}/api/admin/settings/system`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(sysGet.status, 200);
  assert.match(sysGet.headers.get('cache-control') || '', /no-store/i);
  const sysJson = (await sysGet.json()) as { system: { dnaEnabled: boolean; pubgEnabled: boolean } };
  assert.equal(sysJson.system.dnaEnabled, false);
  assert.equal(sysJson.system.pubgEnabled, false);

  const pubCfgRes = await fetch(`${baseUrl}/api/config/public`);
  assert.equal(pubCfgRes.status, 200);
  assert.match(pubCfgRes.headers.get('cache-control') || '', /no-store/i);
  const pubCfg = (await pubCfgRes.json()) as { dnaEnabled: boolean; pubgEnabled: boolean };
  assert.equal(pubCfg.dnaEnabled, false);
  assert.equal(pubCfg.pubgEnabled, false);

  // Restore defaults
  await fetch(`${baseUrl}/api/admin/settings/system`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      system: { dnaEnabled: true, pubgEnabled: true },
    }),
  });

  // 2) Update website content and verify immediate public reflection
  const cmsPut = await fetch(`${baseUrl}/api/admin/cms/content`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      websiteContent: {
        heroEyebrow: 'IMMEDIATE SYNC HERO',
        announcementEnabled: true,
        announcementBanner: 'Live Admin Sync Banner',
      },
    }),
  });
  assert.equal(cmsPut.status, 200);

  const pubContentRes = await fetch(`${baseUrl}/api/content/public`);
  assert.equal(pubContentRes.status, 200);
  assert.match(pubContentRes.headers.get('cache-control') || '', /no-store/i);
  const pubContent = (await pubContentRes.json()) as {
    websiteContent: { heroEyebrow: string; announcementEnabled: boolean; announcementBanner: string };
  };
  assert.equal(pubContent.websiteContent.heroEyebrow, 'IMMEDIATE SYNC HERO');
  assert.equal(pubContent.websiteContent.announcementEnabled, true);
  assert.equal(pubContent.websiteContent.announcementBanner, 'Live Admin Sync Banner');

  // 3) Update human verification settings and verify immediate GET reflection
  const verifPut = await fetch(`${baseUrl}/api/admin/settings/verification`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      verification: {
        enabled: true,
        requireOnLogin: true,
        requireOnRegister: false,
      },
    }),
  });
  assert.equal(verifPut.status, 200);

  const verifGet = await fetch(`${baseUrl}/api/admin/settings/verification`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(verifGet.status, 200);
  const verifJson = (await verifGet.json()) as {
    verification: { enabled: boolean; requireOnLogin: boolean; requireOnRegister: boolean };
  };
  assert.equal(verifJson.verification.requireOnLogin, true);
  assert.equal(verifJson.verification.requireOnRegister, false);

  // 4) Update FAQs and check admin + public
  const faqPut = await fetch(`${baseUrl}/api/admin/cms/faqs`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      faqs: [
        {
          id: 'faq-sync-test',
          active: true,
          q: { ar: 'سؤال فوري', en: 'Immediate Question', fr: 'Question immédiate' },
          a: { ar: 'إجابة فورية', en: 'Immediate Answer', fr: 'Réponse immédiate' },
        },
      ],
    }),
  });
  assert.equal(faqPut.status, 200);

  const pubContentAfterFaq = await fetch(`${baseUrl}/api/content/public`).then(
    (r) => r.json() as Promise<{ faqs: { id: string }[] }>
  );
  assert.equal(pubContentAfterFaq.faqs.some((f) => f.id === 'faq-sync-test'), true);

  // 5) Admin overview carries no-store header and runs cleanly
  const overviewRes = await fetch(`${baseUrl}/api/admin/overview`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(overviewRes.status, 200);
  assert.match(overviewRes.headers.get('cache-control') || '', /no-store/i);
});

test('12. Provider/source names are strictly hidden from guests and regular users, visible only to admins', async () => {
  const adminToken = makeUserToken(adminUserId, 'admin');
  const userToken = makeUserToken(regularUserId, 'user');

  // Guest request to /api/config/public hides all provider names
  const guestCfgRes = await fetch(`${baseUrl}/api/config/public`);
  assert.equal(guestCfgRes.status, 200);
  const guestCfg = (await guestCfgRes.json()) as {
    activeProviderName: string | null;
    likesProviderName: string | null;
    pubgActiveProviderName: string | null;
  };
  assert.equal(guestCfg.activeProviderName, null);
  assert.equal(guestCfg.likesProviderName, null);
  assert.equal(guestCfg.pubgActiveProviderName, null);

  // Regular user request to /api/config/public also hides all provider names
  const userCfgRes = await fetch(`${baseUrl}/api/config/public`, {
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.equal(userCfgRes.status, 200);
  const userCfg = (await userCfgRes.json()) as {
    activeProviderName: string | null;
    likesProviderName: string | null;
    pubgActiveProviderName: string | null;
  };
  assert.equal(userCfg.activeProviderName, null);
  assert.equal(userCfg.likesProviderName, null);
  assert.equal(userCfg.pubgActiveProviderName, null);

  // Admin request to /api/config/public reveals activeProviderName
  const adminCfgRes = await fetch(`${baseUrl}/api/config/public`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(adminCfgRes.status, 200);
  const adminCfg = (await adminCfgRes.json()) as {
    activeProviderName: string | null;
  };
  assert.ok(adminCfg.activeProviderName && adminCfg.activeProviderName.length > 0);
});

test('13. Admin feature management enforces RBAC, disables Free Fire with custom alert without affecting PUBG, and restores immediately', async () => {
  const adminToken = makeUserToken(adminUserId, 'admin');
  const userToken = makeUserToken(regularUserId, 'user');

  // Guest and regular user cannot access admin feature routes
  const guestGet = await fetch(`${baseUrl}/api/admin/features`);
  assert.ok(guestGet.status === 401 || guestGet.status === 403);

  const userGet = await fetch(`${baseUrl}/api/admin/features`, {
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.equal(userGet.status, 403);

  const userPut = await fetch(`${baseUrl}/api/admin/features/freefire_ui`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${userToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ enabled: false }),
  });
  assert.equal(userPut.status, 403);

  // Admin disables Free Fire UI with custom alert title & message
  const customTitle = 'صيانة فري فاير';
  const customMsg = 'واجهة Free Fire قيد التحديث الآن، جرب لاحقاً.';
  const disableRes = await fetch(`${baseUrl}/api/admin/features/freefire_ui`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      enabled: false,
      alertTitle: customTitle,
      alertMessage: customMsg,
    }),
  });
  assert.equal(disableRes.status, 200);
  const disableJson = (await disableRes.json()) as {
    featureFlag: { id: string; enabled: boolean; alertTitle: string; alertMessage: string };
  };
  assert.equal(disableJson.featureFlag.enabled, false);
  assert.equal(disableJson.featureFlag.alertTitle, customTitle);
  assert.equal(disableJson.featureFlag.alertMessage, customMsg);

  // Public config reflects disabled Free Fire while PUBG remains enabled
  const cfgDuring = (await fetch(`${baseUrl}/api/config/public`).then((r) =>
    r.json()
  )) as {
    freeFireEnabled: boolean;
    pubgEnabled: boolean;
    featureFlags: Record<string, { enabled: boolean; alertTitle: string; alertMessage: string }>;
  };
  assert.equal(cfgDuring.freeFireEnabled, false);
  assert.equal(cfgDuring.featureFlags.freefire_ui.enabled, false);
  assert.equal(cfgDuring.featureFlags.freefire_ui.alertTitle, customTitle);
  assert.equal(cfgDuring.featureFlags.freefire_ui.alertMessage, customMsg);
  assert.equal(cfgDuring.pubgEnabled, true);
  assert.equal(cfgDuring.featureFlags.pubg_ui.enabled, true);

  // Non-admin Free Fire checker & likes return 503 with custom alert payload
  const ffCheckUserToken = makeUserToken(regularUserId, 'user');
  const ffCheckBlocked = await fetch(`${baseUrl}/api/freefire/check-account`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ffCheckUserToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ uid: '123456789', region: 'AUTO' }),
  });
  assert.equal(ffCheckBlocked.status, 503);
  const ffCheckBlockedJson = (await ffCheckBlocked.json()) as {
    featureDisabled?: boolean;
    featureId?: string;
    alertTitle?: string;
    alertMessage?: string;
  };
  assert.equal(ffCheckBlockedJson.featureDisabled, true);
  assert.equal(ffCheckBlockedJson.featureId, 'freefire_ui');
  assert.equal(ffCheckBlockedJson.alertTitle, customTitle);
  assert.equal(ffCheckBlockedJson.alertMessage, customMsg);

  const guestLegacyLikes = await fetch(`${baseUrl}/api/freefire/likes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid: '123456789', count: 25, region: 'AUTO' }),
  });
  assert.equal(guestLegacyLikes.status, 401);

  const ffLikesBlocked = await fetch(`${baseUrl}/api/freefire/likes`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ffCheckUserToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ uid: '123456789', count: 25, region: 'AUTO' }),
  });
  assert.equal(ffLikesBlocked.status, 503);
  const ffLikesBlockedJson = (await ffLikesBlocked.json()) as {
    featureDisabled?: boolean;
    alertTitle?: string;
  };
  assert.equal(ffLikesBlockedJson.featureDisabled, true);
  assert.equal(ffLikesBlockedJson.alertTitle, customTitle);

  // PUBG endpoint enforces auth (401 guest) and is NOT blocked by Free Fire flag
  const guestPubg = await fetch(`${baseUrl}/api/pubg/check-account`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid: '5123456789' }),
  });
  assert.equal(guestPubg.status, 401);

  const pubgRes = await fetch(`${baseUrl}/api/pubg/check-account`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ffCheckUserToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ uid: 'abc' }),
  });
  assert.equal(pubgRes.status, 400);

  // Admin bypasses the disabled gate (invalid UID returns 400 validation, not 503)
  const adminBypass = await fetch(`${baseUrl}/api/freefire/check-account`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ uid: 'abc' }),
  });
  assert.equal(adminBypass.status, 400);

  // Admin can add a custom future feature dynamically
  const addCustom = await fetch(`${baseUrl}/api/admin/features/custom_vip_hub`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      enabled: true,
      label: 'بوابة VIP',
      description: 'ميزة مستقبلية مخصصة.',
      category: 'service',
      alertTitle: 'غير متوفر حالياً',
      alertMessage: 'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.',
    }),
  });
  assert.equal(addCustom.status, 200);
  const addCustomJson = (await addCustom.json()) as {
    featureFlags: Record<string, { label: string }>;
  };
  assert.equal(addCustomJson.featureFlags.custom_vip_hub?.label, 'بوابة VIP');

  // Admin re-enables Free Fire UI -> service resumes immediately
  const enableRes = await fetch(`${baseUrl}/api/admin/features/freefire_ui`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      enabled: true,
      alertTitle: 'غير متوفر حالياً',
      alertMessage: 'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.',
    }),
  });
  assert.equal(enableRes.status, 200);

  const cfgAfter = (await fetch(`${baseUrl}/api/config/public`).then((r) => r.json())) as {
    freeFireEnabled: boolean;
    featureFlags: Record<string, { enabled: boolean }>;
  };
  assert.equal(cfgAfter.freeFireEnabled, true);
  assert.equal(cfgAfter.featureFlags.freefire_ui.enabled, true);

  const ffAfterRes = await fetch(`${baseUrl}/api/freefire/check-account`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ffCheckUserToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ uid: 'abc' }),
  });
  assert.equal(ffAfterRes.status, 400);
});


