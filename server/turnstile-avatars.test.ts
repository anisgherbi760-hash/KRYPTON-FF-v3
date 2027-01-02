import assert from 'node:assert/strict';
import fs from 'node:fs';
import type http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'krypton-turnstile-avatars-'));
process.env.DATA_DIR = tempDataDir;
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.SUPABASE_ANON_KEY = '';
process.env.SESSION_SECRET = 'test_turnstile_avatar_secret_at_least_32_characters_long_999';
process.env.ADMIN_EMAIL = 'owner@krypton-ff.test';
process.env.TURNSTILE_SECRET_KEY = '';
process.env.VITE_TURNSTILE_SITE_KEY = '';
process.env.TURNSTILE_SITE_KEY = '';

const { createApp } = await import('../server.ts');
const {
  DEFAULT_AVATAR_PRESETS,
  DEFAULT_BANNER_PRESETS,
  DEFAULT_GALLERY_ITEMS,
  getDb,
  saveDb,
} = await import('./store.ts');
const { hashPassword, signAuthToken } = await import('./auth.ts');
const { resetRateLimiterForTests } = await import('./rateLimit.ts');

let server: http.Server;
let baseUrl = '';

const regularUserId = 'aaaa1111-1111-4111-8111-111111111111';
const adminUserId = 'bbbb2222-2222-4222-8222-222222222222';

function seedData() {
  const db = getDb();
  const now = new Date().toISOString();
  db.users = [
    {
      id: regularUserId,
      username: 'avatar_tester',
      fullName: 'Avatar Tester',
      email: 'user@krypton-ff.test',
      phone: '0550111222',
      role: 'user',
      status: 'active',
      passwordHash: hashPassword('UserPass#1234'),
      emailVerified: true,
      verificationToken: null,
      verificationExpiresAt: null,
      resetToken: null,
      resetExpiresAt: null,
      authProvider: 'local',
      termsAcceptedAt: now,
      lastLoginAt: now,
      tokenVersion: 1,
      avatarUrl: null,
      previousAvatarUrl: null,
      createdAt: now,
    },
    {
      id: adminUserId,
      username: 'admin_owner',
      fullName: 'Admin Owner',
      email: 'owner@krypton-ff.test',
      phone: '0550000000',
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
      avatarUrl: null,
      previousAvatarUrl: null,
      createdAt: now,
    },
  ];
  db.adminAllowlist = [
    {
      id: 'allow-owner',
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
  db.verificationSettings = {
    enabled: false,
    requireOnLogin: true,
    requireOnRegister: true,
    requireOnUidCheck: true,
    requireOnForgotPassword: true,
    allowedChallengeTypes: [
      'image_select',
      'color_match',
      'size_order',
      'pattern_sequence',
      'math',
    ],
  };
  saveDb();
}

before(async () => {
  seedData();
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

function makeToken(userId: string, role: 'user' | 'admin') {
  const email = userId === adminUserId ? 'owner@krypton-ff.test' : 'user@krypton-ff.test';
  return signAuthToken({ sub: userId, role, email, tokenVersion: 1 }, 3600);
}

test('1. Turnstile disabled: /api/config/public exposes false and endpoints skip Turnstile while keeping validation', async () => {
  resetRateLimiterForTests();
  const adminToken = makeToken(adminUserId, 'admin');

  // Ensure admin toggle disables verification cleanly
  const disableRes = await fetch(`${baseUrl}/api/admin/settings/verification`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      verification: {
        enabled: false,
        requireOnLogin: true,
        requireOnRegister: true,
        requireOnUidCheck: true,
        requireOnForgotPassword: true,
      },
    }),
  });
  assert.equal(disableRes.status, 200);

  const pubRes = await fetch(`${baseUrl}/api/config/public`);
  assert.equal(pubRes.status, 200);
  const pubJson = (await pubRes.json()) as {
    humanVerificationEnabled: boolean;
    turnstileConfigured: boolean;
    turnstileTestKeyDetected: boolean;
  };
  assert.equal(pubJson.humanVerificationEnabled, false);
  assert.equal(typeof pubJson.turnstileConfigured, 'boolean');
  assert.equal(pubJson.turnstileTestKeyDetected, false);
  // Never expose secret key
  assert.equal('turnstileSecretKey' in pubJson, false);

  // Firebase precheck works without turnstile token when disabled
  const precheckRes = await fetch(`${baseUrl}/api/auth/firebase/precheck`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'login',
      email: 'user@krypton-ff.test',
    }),
  });
  assert.equal(precheckRes.status, 200);
  const precheckJson = (await precheckRes.json()) as { ok: boolean; precheckToken?: string };
  assert.equal(precheckJson.ok, true);
  assert.ok(precheckJson.precheckToken);

  // Unauthenticated check-account is strictly blocked with 401
  const guestCheckRes = await fetch(`${baseUrl}/api/freefire/check-account`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid: '123456789', region: 'ME' }),
  });
  assert.equal(guestCheckRes.status, 401);

  // Validation still enforced even when Turnstile disabled (invalid UID returns 400)
  const userToken = makeToken(regularUserId, 'user');
  const invalidUidRes = await fetch(`${baseUrl}/api/freefire/check-account`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
    body: JSON.stringify({ uid: '12', region: 'AUTO' }),
  });
  assert.equal(invalidUidRes.status, 400);

  // Valid UID passes Turnstile middleware without token (will fail lookup cleanly only if upstream is unconfigured, not 403/503 verification error)
  const checkRes = await fetch(`${baseUrl}/api/freefire/check-account`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
    body: JSON.stringify({ uid: '123456789', region: 'ME' }),
  });
  assert.notEqual(checkRes.status, 403);
  const checkBody = (await checkRes.json()) as { verificationConfigError?: boolean };
  assert.notEqual(checkBody.verificationConfigError, true);
});

test('2. Turnstile enabled: enforced on register/login (403/503), bypassed on FF/PUBG account checkers with NDJSON progress stream', async () => {
  resetRateLimiterForTests();
  const adminToken = makeToken(adminUserId, 'admin');

  const enableRes = await fetch(`${baseUrl}/api/admin/settings/verification`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      verification: {
        enabled: true,
        requireOnLogin: true,
        requireOnRegister: true,
        requireOnUidCheck: false,
        requireOnForgotPassword: true,
      },
    }),
  });
  assert.equal(enableRes.status, 200);

  // Case A: Enabled with missing server/site keys -> auth precheck (register & login) fails closed 503
  process.env.TURNSTILE_SECRET_KEY = '';
  process.env.VITE_TURNSTILE_SITE_KEY = '';

  const missingKeyRegisterPrecheck = await fetch(`${baseUrl}/api/auth/firebase/precheck`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'register', email: 'newuser@krypton-ff.test', acceptTerms: true }),
  });
  assert.equal(missingKeyRegisterPrecheck.status, 503);

  const missingKeyLoginPrecheck = await fetch(`${baseUrl}/api/auth/firebase/precheck`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'login', email: 'user@krypton-ff.test' }),
  });
  assert.equal(missingKeyLoginPrecheck.status, 503);

  // Account checkers MUST NOT fail CAPTCHA even when Turnstile keys are missing
  const userToken = makeToken(regularUserId, 'user');
  const ffNoCaptchaCheck = await fetch(`${baseUrl}/api/freefire/check-account`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
    body: JSON.stringify({ uid: '123456789', region: 'ME' }),
  });
  assert.notEqual(ffNoCaptchaCheck.status, 403);
  const ffBody = (await ffNoCaptchaCheck.json()) as { verificationConfigError?: boolean };
  assert.notEqual(ffBody.verificationConfigError, true);

  const guestPubgCheck = await fetch(`${baseUrl}/api/pubg/check-account`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid: '5123456789', region: 'AUTO' }),
  });
  assert.equal(guestPubgCheck.status, 401);

  const pubgNoCaptchaCheck = await fetch(`${baseUrl}/api/pubg/check-account`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${userToken}` },
    body: JSON.stringify({ uid: '5123456789', region: 'AUTO' }),
  });
  assert.notEqual(pubgNoCaptchaCheck.status, 403);
  const pubgBody = (await pubgNoCaptchaCheck.json()) as { verificationConfigError?: boolean };
  assert.notEqual(pubgBody.verificationConfigError, true);

  // Case B: Cloudflare test key configured -> register precheck fails closed 503
  process.env.TURNSTILE_SECRET_KEY = '1x0000000000000000000000000000000AA';
  process.env.VITE_TURNSTILE_SITE_KEY = '1x00000000000000000000AA';
  const testKeyRegister = await fetch(`${baseUrl}/api/auth/firebase/precheck`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'register',
      email: 'newuser@krypton-ff.test',
      acceptTerms: true,
      turnstileToken: 'dummy',
    }),
  });
  assert.equal(testKeyRegister.status, 503);

  // Case C: Real-looking keys configured, missing token -> register returns 403, checkers stay CAPTCHA-free
  process.env.TURNSTILE_SECRET_KEY = '0x4AAAAAAABBBBBBBBBBBBBBBBBBBBBBBBB';
  process.env.VITE_TURNSTILE_SITE_KEY = '0x4AAAAAAACCCCCCCCCCCCCCCCCCCCCCCCC';
  const noTokenRegister = await fetch(`${baseUrl}/api/auth/firebase/precheck`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'register', email: 'newuser@krypton-ff.test', acceptTerms: true }),
  });
  assert.equal(noTokenRegister.status, 403);

  // NDJSON real-progress streaming verification on Free Fire & PUBG checkers (never reaches 100% on error)
  // (adminToken is used here so the 30s per-user cooldown verified elsewhere does not block the immediate second check)
  const ffStreamRes = await fetch(`${baseUrl}/api/freefire/check-account`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-krypton-progress': '1',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ uid: '123456789', region: 'ME' }),
  });
  assert.equal(ffStreamRes.status, 200);
  assert.match(String(ffStreamRes.headers.get('content-type') || ''), /application\/x-ndjson/i);
  const ffLines = (await ffStreamRes.text())
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as { type: string; stage?: string; percent?: number });
  assert.equal(ffLines[0].type, 'progress');
  assert.equal(ffLines[0].stage, 'initializing');
  assert.equal(ffLines[0].percent, 10);
  assert.ok(ffLines.some((ev) => ev.type === 'progress' && ev.stage === 'connecting'));
  assert.ok(ffLines.some((ev) => ev.type === 'progress' && ev.stage === 'fetching'));
  assert.equal(
    ffLines.some((ev) => ev.percent === 100 && ev.type !== 'result'),
    false,
  );

  const pubgStreamRes = await fetch(`${baseUrl}/api/pubg/check-account`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-krypton-progress': '1',
      Authorization: `Bearer ${userToken}`,
    },
    body: JSON.stringify({ uid: '5123456789', region: 'AUTO' }),
  });
  assert.equal(pubgStreamRes.status, 200);
  assert.match(String(pubgStreamRes.headers.get('content-type') || ''), /application\/x-ndjson/i);
  const pubgLines = (await pubgStreamRes.text())
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as { type: string; stage?: string; percent?: number });
  assert.equal(pubgLines[0].type, 'progress');
  assert.equal(pubgLines[0].stage, 'connecting');
  assert.equal(pubgLines[0].percent, 25);
  assert.equal(
    pubgLines.some((ev) => ev.percent === 100 && ev.type !== 'result'),
    false,
  );

  // Restore env + disabled state
  process.env.TURNSTILE_SECRET_KEY = '';
  process.env.VITE_TURNSTILE_SITE_KEY = '';
  await fetch(`${baseUrl}/api/admin/settings/verification`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ verification: { enabled: false } }),
  });
});

test('3. Avatar lifecycle: auth required, invalid payload rejected, upload persists across /api/auth/me, and revert restores previous avatar', async () => {
  const userToken = makeToken(regularUserId, 'user');

  // Unauthenticated upload blocked (401/403)
  const unauthRes = await fetch(`${baseUrl}/api/user/avatar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dataUrl: 'data:image/png;base64,AAAA' }),
  });
  assert.ok(unauthRes.status === 401 || unauthRes.status === 403);

  const badAuthRes = await fetch(`${baseUrl}/api/user/avatar`, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer invalid.jwt.token',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ dataUrl: 'data:image/png;base64,AAAA' }),
  });
  assert.equal(badAuthRes.status, 401);

  // Invalid magic bytes rejected (400)
  const forgedB64 = Buffer.from('not a real png file payload').toString('base64');
  const forgedRes = await fetch(`${baseUrl}/api/user/avatar`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${userToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ dataUrl: `data:image/png;base64,${forgedB64}` }),
  });
  assert.equal(forgedRes.status, 400);

  // Upload first valid PNG avatar
  const validPng1 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const upload1 = await fetch(`${baseUrl}/api/user/avatar`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${userToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ dataUrl: `data:image/png;base64,${validPng1}` }),
  });
  assert.equal(upload1.status, 200);
  const up1Json = (await upload1.json()) as { ok: boolean; avatarUrl: string };
  assert.equal(up1Json.ok, true);
  assert.match(up1Json.avatarUrl, /^\/api\/avatars\/avatar_/);

  // Upload second valid PNG avatar so previousAvatarUrl is populated
  const upload2 = await fetch(`${baseUrl}/api/user/avatar`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${userToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ dataUrl: `data:image/png;base64,${validPng1}` }),
  });
  assert.equal(upload2.status, 200);
  const up2Json = (await upload2.json()) as { ok: boolean; avatarUrl: string };
  assert.notEqual(up2Json.avatarUrl, up1Json.avatarUrl);

  // Persisted on GET /api/auth/me
  const meRes = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.equal(meRes.status, 200);
  const meJson = (await meRes.json()) as {
    user: { avatarUrl: string | null; previousAvatarUrl: string | null };
  };
  assert.equal(meJson.user.avatarUrl, up2Json.avatarUrl);
  assert.equal(meJson.user.previousAvatarUrl, up1Json.avatarUrl);

  // Served cleanly with nosniff + ETag conditional caching (304 Not Modified)
  const serveRes = await fetch(`${baseUrl}${up2Json.avatarUrl}`);
  assert.equal(serveRes.status, 200);
  assert.equal(serveRes.headers.get('x-content-type-options'), 'nosniff');
  const etag = serveRes.headers.get('etag');
  assert.ok(etag, 'Expected ETag header on avatar asset');
  const cachedRes = await fetch(`${baseUrl}${up2Json.avatarUrl}`, {
    headers: { 'If-None-Match': etag! },
  });
  assert.equal(cachedRes.status, 304);

  // Revert restores avatar1
  const revertRes = await fetch(`${baseUrl}/api/user/avatar/revert`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.equal(revertRes.status, 200);
  const revertJson = (await revertRes.json()) as { avatarUrl: string };
  assert.equal(revertJson.avatarUrl, up1Json.avatarUrl);
});

test('4. Admin Avatar CMS: requires admin (403 for user), rejects unsafe URLs, updates /api/avatars/presets & /api/content/public', async () => {
  const userToken = makeToken(regularUserId, 'user');
  const adminToken = makeToken(adminUserId, 'admin');

  const userBlocked = await fetch(`${baseUrl}/api/admin/cms/avatars`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${userToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ avatars: [] }),
  });
  assert.equal(userBlocked.status, 403);

  for (const unsafeUrl of [
    'javascript:alert(1)',
    'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
    'https://evil.example/avatar.svg',
  ]) {
    const badRes = await fetch(`${baseUrl}/api/admin/cms/avatars`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        avatars: [{ id: 'bad', name: 'Bad', url: unsafeUrl, category: '3d_cartoon', active: true }],
      }),
    });
    assert.equal(badRes.status, 400, `Expected 400 for unsafe avatar URL: ${unsafeUrl}`);
  }

  const updateRes = await fetch(`${baseUrl}/api/admin/cms/avatars`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      avatars: [
        {
          id: 'av-ninja-custom',
          name: 'Itachi Uchiha Test',
          url: '/assets/aistudio/Itachi_bb1e8553.jpeg',
          category: 'anime',
          badge: 'Anime',
          active: true,
        },
        {
          id: 'av-hidden',
          name: 'Hidden Avatar',
          url: '/assets/aistudio/Game_Streamer_9920a294.jpeg',
          category: 'gaming',
          badge: 'Gaming',
          active: false,
        },
      ],
    }),
  });
  assert.equal(updateRes.status, 200);

  const presetsRes = await fetch(`${baseUrl}/api/avatars/presets`);
  assert.equal(presetsRes.status, 200);
  const presetsJson = (await presetsRes.json()) as {
    avatars: { id: string; name: string; url: string }[];
  };
  assert.equal(presetsJson.avatars.length, 1);
  assert.equal(presetsJson.avatars[0].id, 'av-ninja-custom');

  const contentRes = await fetch(`${baseUrl}/api/content/public`);
  assert.equal(contentRes.status, 200);
  const contentJson = (await contentRes.json()) as {
    avatarPresets: { id: string }[];
  };
  assert.equal(contentJson.avatarPresets.some((a) => a.id === 'av-ninja-custom'), true);
  assert.equal(contentJson.avatarPresets.some((a) => a.id === 'av-hidden'), false);
});

test('5. Extended gaming profile: bio/theme/privacy/favorites, banner upload & revert, profile reset, library & admin monitoring/perf', async () => {
  const userToken = makeToken(regularUserId, 'user');
  const adminToken = makeToken(adminUserId, 'admin');

  // Update extended profile metadata
  const updRes = await fetch(`${baseUrl}/api/user/profile`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${userToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      username: 'krypton_pro',
      bio: 'Grandmaster Free Fire & PUBG player',
      profileTheme: 'emerald_core',
      profileBackground: 'cyber_aurora',
      privacy: {
        showUid: true,
        showActivity: true,
        showFavorites: false,
      },
      favorites: [
        {
          id: 'fav-1',
          title: 'FF Operative I',
          category: 'freefire',
          url: '/assets/freefire/ff_char_1.png',
          addedAt: new Date().toISOString(),
        },
      ],
    }),
  });
  assert.equal(updRes.status, 200);
  const updJson = (await updRes.json()) as {
    ok: boolean;
    user: {
      username: string;
      bio: string;
      profileTheme: string;
      profileBackground: string;
      privacy: { showFavorites: boolean };
      favorites: Array<{ id: string }>;
    };
  };
  assert.equal(updJson.user.username, 'krypton_pro');
  assert.equal(updJson.user.bio, 'Grandmaster Free Fire & PUBG player');
  assert.equal(updJson.user.profileTheme, 'emerald_core');
  assert.equal(updJson.user.profileBackground, 'cyber_aurora');
  assert.equal(updJson.user.privacy.showFavorites, false);
  assert.equal(updJson.user.favorites.length, 1);

  // Banner magic-bytes rejection
  const forgedBanner = Buffer.from('fake banner file').toString('base64');
  const badBannerRes = await fetch(`${baseUrl}/api/user/banner`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${userToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ dataUrl: `data:image/png;base64,${forgedBanner}` }),
  });
  assert.equal(badBannerRes.status, 400);

  // Valid banner upload twice + revert
  const validPng =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const b1 = await fetch(`${baseUrl}/api/user/banner`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${userToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ dataUrl: `data:image/png;base64,${validPng}` }),
  });
  assert.equal(b1.status, 200);
  const b1Json = (await b1.json()) as { ok: boolean; bannerUrl: string };
  assert.match(b1Json.bannerUrl, /^\/api\/avatars\/banner_/);

  const b2 = await fetch(`${baseUrl}/api/user/banner`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${userToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ dataUrl: `data:image/png;base64,${validPng}` }),
  });
  assert.equal(b2.status, 200);

  const revertBanner = await fetch(`${baseUrl}/api/user/banner/revert`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.equal(revertBanner.status, 200);
  const revJson = (await revertBanner.json()) as { bannerUrl: string };
  assert.equal(revJson.bannerUrl, b1Json.bannerUrl);

  // Categorized media library
  const libRes = await fetch(`${baseUrl}/api/avatars/library`);
  assert.equal(libRes.status, 200);
  const libJson = (await libRes.json()) as {
    avatars: Array<{ id: string }>;
    banners: Array<{ id: string }>;
    profileSettings: { maxAvatarSizeMb: number };
  };
  assert.ok(Array.isArray(libJson.avatars) && libJson.avatars.length > 0);
  assert.ok(Array.isArray(libJson.banners) && libJson.banners.length > 0);
  assert.ok(libJson.profileSettings.maxAvatarSizeMb >= 1);

  // Admin monitoring & performance endpoints
  const monRes = await fetch(`${baseUrl}/api/admin/avatars/monitoring`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(monRes.status, 200);
  const monJson = (await monRes.json()) as {
    stats: { totalUploads: number; successCount: number; errorCount: number };
  };
  assert.ok(monJson.stats.totalUploads >= 3);
  assert.ok(monJson.stats.successCount >= 2);
  assert.ok(monJson.stats.errorCount >= 1);

  const perfRes = await fetch(`${baseUrl}/api/admin/performance`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(perfRes.status, 200);
  const perfJson = (await perfRes.json()) as { totalAssetsMb: number; memoryRssMb: number };
  assert.ok(perfJson.totalAssetsMb > 0);
  assert.ok(perfJson.memoryRssMb > 0);

  // Reset profile appearance defaults (preserves account & favorites)
  const resetRes = await fetch(`${baseUrl}/api/user/profile/reset`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.equal(resetRes.status, 200);
  const resetJson = (await resetRes.json()) as {
    ok: boolean;
    user: { bio: string; profileTheme: string; favorites: Array<{ id: string }> };
  };
  assert.equal(resetJson.ok, true);
  assert.equal(resetJson.user.bio, '');
  assert.equal(resetJson.user.profileTheme, 'cyber_cyan');
  assert.equal(resetJson.user.favorites.length, 1);
});

test('6. Default curated assets exist on disk without legacy cartoon references and user avatar persistence works end-to-end', async () => {
  const publicDir = path.resolve(process.cwd(), 'public');
  const allAssetUrls = [
    ...DEFAULT_AVATAR_PRESETS.map((a) => a.url),
    ...DEFAULT_BANNER_PRESETS.map((b) => b.url),
    ...DEFAULT_GALLERY_ITEMS.map((g) => g.src),
  ];

  assert.ok(allAssetUrls.length > 0);
  assert.equal(DEFAULT_AVATAR_PRESETS.length, 8);
  for (const av of DEFAULT_AVATAR_PRESETS) {
    assert.match(
      av.url,
      /^\/assets\/aistudio\/.+\.jpeg$/,
      `Default avatar presets must contain only the 8 user-sent profile avatars: ${av.url}`
    );
  }
  const bannerAndGalleryUrls = [
    ...DEFAULT_BANNER_PRESETS.map((b) => b.url),
    ...DEFAULT_GALLERY_ITEMS.map((g) => g.src),
  ];
  for (const bgUrl of bannerAndGalleryUrls) {
    assert.equal(
      bgUrl.includes('/assets/aistudio/'),
      false,
      `Profile-only avatar assets must not appear in banners or gallery: ${bgUrl}`
    );
  }

  for (const assetUrl of allAssetUrls) {
    assert.equal(
      assetUrl.includes('/assets/cartoon/'),
      false,
      `Legacy cartoon path must not remain in defaults: ${assetUrl}`
    );
    if (assetUrl.startsWith('/assets/')) {
      const diskPath = path.join(publicDir, assetUrl.replace(/^\//, ''));
      assert.equal(fs.existsSync(diskPath), true, `Missing asset on disk: ${diskPath}`);
    }
  }

  const userToken = makeToken(regularUserId, 'user');
  const presetAvatarUrl = '/assets/aistudio/Itachi_bb1e8553.jpeg';

  // 1) Set preset avatar via PUT /api/user/profile (matches UI preset selection)
  const presetRes = await fetch(`${baseUrl}/api/user/profile`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${userToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ avatarUrl: presetAvatarUrl }),
  });
  assert.equal(presetRes.status, 200);
  const presetJson = (await presetRes.json()) as { ok: boolean; user: { avatarUrl: string | null } };
  assert.equal(presetJson.ok, true);
  assert.equal(presetJson.user.avatarUrl, presetAvatarUrl);

  // 2) Verify /api/auth/me returns persisted avatarUrl
  const meAfterPreset = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.equal(meAfterPreset.status, 200);
  const mePresetJson = (await meAfterPreset.json()) as { user: { avatarUrl: string | null } };
  assert.equal(mePresetJson.user.avatarUrl, presetAvatarUrl);

  // 3) Upload custom PNG avatar + verify /api/auth/me & revert
  const validPng =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const uploadRes = await fetch(`${baseUrl}/api/user/avatar`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${userToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ dataUrl: `data:image/png;base64,${validPng}` }),
  });
  assert.equal(uploadRes.status, 200);
  const uploadJson = (await uploadRes.json()) as { ok: boolean; avatarUrl: string };
  assert.equal(uploadJson.ok, true);
  assert.match(uploadJson.avatarUrl, /^\/api\/avatars\/avatar_/);

  const profPut = await fetch(`${baseUrl}/api/user/profile`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${userToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      username: 'avatar_tester',
      avatarUrl: '/assets/aistudio/Satoru_Gojo_a52b09f9.jpeg',
    }),
  });
  assert.equal(profPut.status, 200);
  const profJson = (await profPut.json()) as { ok: boolean; user: { avatarUrl: string | null } };
  assert.equal(profJson.user.avatarUrl, '/assets/aistudio/Satoru_Gojo_a52b09f9.jpeg');

  const revertRes = await fetch(`${baseUrl}/api/user/avatar/revert`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.equal(revertRes.status, 200);
  const revertJson = (await revertRes.json()) as { ok: boolean; avatarUrl: string | null };
  assert.equal(revertJson.ok, true);
  assert.equal(revertJson.avatarUrl, uploadJson.avatarUrl);
});


