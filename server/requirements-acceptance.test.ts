import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

process.env.SESSION_SECRET = 'test_session_secret_for_acceptance_0123456789abcdef';
process.env.API_KEY_PEPPER = 'test_pepper_for_acceptance_9876543210fedcba';
process.env.ADMIN_EMAIL = 'accept.super@example.com';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.SUPABASE_ANON_KEY = '';

const dbJsonPath = path.resolve(process.cwd(), 'data', 'db.json');
const dbBackup = fs.existsSync(dbJsonPath) ? fs.readFileSync(dbJsonPath, 'utf8') : null;

const { createApp } = await import('../server.ts');
const { buildPublicUserWithAccess, signAuthToken } = await import('./auth.ts');
const {
  DEV_GATE_COOKIE,
  getDeveloperGateAdminOverview,
  inspectDeveloperGateStorageShapeForTests,
  resetDeveloperGateForTests,
  revealDeveloperGateCode,
} = await import('./developer-gate.ts');
const {
  assignInitialBannerIfMissing,
  getBannerPresets,
  getUserProfileMeta,
  pickRandomValidBannerUrl,
  resolvePublicAssetFileExists,
  saveUserProfileMeta,
} = await import('./adminAnalytics.ts');
const { resetGatewayStoreForTests } = await import('./gateway.ts');
const { getDb, saveDb } = await import('./store.ts');
const { isCopyAllowedTarget, isProtectedMediaTarget } = await import('../src/lib/copyProtection.ts');

let server: http.Server;
let baseUrl = '';
let superAdminToken = '';
let moderatorToken = '';
let regularUserToken = '';

const superAdminId = 'usr_accept_super';
const moderatorId = 'usr_accept_mod';
const regularUserId = 'usr_accept_regular';
const legacyNoBannerId = 'usr_accept_legacy_no_banner';
const manualBannerUserId = 'usr_accept_manual_banner';

before(async () => {
  resetDeveloperGateForTests({ enabled: true, maxAttempts: 5, lockoutMinutes: 10 });
  resetGatewayStoreForTests();

  const db = getDb();
  const nowIso = new Date().toISOString();

  db.users = db.users.filter(
    (u) =>
      ![
        'accept.super@example.com',
        'accept.mod@example.com',
        'accept.user@example.com',
        'accept.legacy@example.com',
        'accept.manual@example.com',
      ].includes(u.email)
  );
  db.adminAllowlist = db.adminAllowlist.filter(
    (a) => !['accept.super@example.com', 'accept.mod@example.com'].includes(a.email)
  );

  db.users.push(
    {
      id: superAdminId,
      username: 'AcceptSuper',
      fullName: 'Accept Super',
      email: 'accept.super@example.com',
      phone: '',
      passwordHash: 'unused:hash',
      role: 'admin',
      status: 'active',
      emailVerified: true,
      verificationToken: null,
      verificationExpiresAt: null,
      resetToken: null,
      resetExpiresAt: null,
      authProvider: 'firebase',
      tokenVersion: 1,
      createdAt: nowIso,
    },
    {
      id: moderatorId,
      username: 'AcceptMod',
      fullName: 'Accept Mod',
      email: 'accept.mod@example.com',
      phone: '',
      passwordHash: 'unused:hash',
      role: 'admin',
      status: 'active',
      emailVerified: true,
      verificationToken: null,
      verificationExpiresAt: null,
      resetToken: null,
      resetExpiresAt: null,
      authProvider: 'firebase',
      tokenVersion: 1,
      createdAt: nowIso,
    },
    {
      id: regularUserId,
      username: 'AcceptUser',
      fullName: 'Accept User',
      email: 'accept.user@example.com',
      phone: '',
      passwordHash: 'unused:hash',
      role: 'user',
      status: 'active',
      emailVerified: true,
      verificationToken: null,
      verificationExpiresAt: null,
      resetToken: null,
      resetExpiresAt: null,
      authProvider: 'firebase',
      tokenVersion: 1,
      createdAt: nowIso,
    },
    {
      id: legacyNoBannerId,
      username: 'LegacyNoBanner',
      fullName: 'Legacy User',
      email: 'accept.legacy@example.com',
      phone: '',
      passwordHash: 'unused:hash',
      role: 'user',
      status: 'active',
      emailVerified: true,
      verificationToken: null,
      verificationExpiresAt: null,
      resetToken: null,
      resetExpiresAt: null,
      authProvider: 'firebase',
      tokenVersion: 1,
      createdAt: nowIso,
    },
    {
      id: manualBannerUserId,
      username: 'ManualBanner',
      fullName: 'Manual Banner User',
      email: 'accept.manual@example.com',
      phone: '',
      passwordHash: 'unused:hash',
      role: 'user',
      status: 'active',
      emailVerified: true,
      verificationToken: null,
      verificationExpiresAt: null,
      resetToken: null,
      resetExpiresAt: null,
      authProvider: 'firebase',
      tokenVersion: 1,
      createdAt: nowIso,
    }
  );

  db.adminAllowlist.push(
    {
      id: 'allow_accept_super',
      email: 'accept.super@example.com',
      adminRole: 'super_admin',
      permissions: ['overview', 'users', 'security', 'gallery', 'logs'],
      inviteStatus: 'active',
      accountStatus: 'active',
      inviteTokenHash: null,
      inviteExpiresAt: null,
      invitedByEmail: 'system',
      addedAt: nowIso,
      acceptedAt: nowIso,
      lastLoginAt: nowIso,
    } as never,
    {
      id: 'allow_accept_mod',
      email: 'accept.mod@example.com',
      adminRole: 'moderator',
      permissions: ['overview', 'users', 'security'],
      inviteStatus: 'active',
      accountStatus: 'active',
      inviteTokenHash: null,
      inviteExpiresAt: null,
      invitedByEmail: 'accept.super@example.com',
      addedAt: nowIso,
      acceptedAt: nowIso,
      lastLoginAt: nowIso,
    } as never
  );

  db.userProfilesMeta = db.userProfilesMeta || {};
  db.userProfilesMeta[manualBannerUserId] = {
    bannerUrl: '/assets/freefire/ff_esports_bg.jpg',
    updatedAt: nowIso,
  };
  delete db.userProfilesMeta[legacyNoBannerId];
  saveDb();

  superAdminToken = signAuthToken(
    { sub: superAdminId, role: 'admin', email: 'accept.super@example.com', tokenVersion: 1 },
    3600
  );
  moderatorToken = signAuthToken(
    { sub: moderatorId, role: 'admin', email: 'accept.mod@example.com', tokenVersion: 1 },
    3600
  );
  regularUserToken = signAuthToken(
    { sub: regularUserId, role: 'user', email: 'accept.user@example.com', tokenVersion: 1 },
    3600
  );

  const app = await createApp({ enableFrontend: false });
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  assert(addr && typeof addr === 'object');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  if (dbBackup !== null) {
    fs.writeFileSync(dbJsonPath, dbBackup, 'utf8');
  }
});

describe('KRYPTON FF Mandatory Additions — Acceptance Suite', () => {
  it('1. Admin cleanup: dead plugin endpoint returns 404, pluginAllowed omitted from user summaries, and stale KB categories removed', async () => {
    const patchPluginRes = await fetch(`${baseUrl}/api/admin/users/${regularUserId}/plugin`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${superAdminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ allowed: true }),
    });
    assert.equal(patchPluginRes.status, 404, 'Removed /plugin route must return 404');

    const usersRes = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    assert.equal(usersRes.status, 200);
    const usersPayload = (await usersRes.json()) as {
      users: Array<Record<string, unknown>>;
    };
    assert(usersPayload.users.length > 0);
    for (const u of usersPayload.users) {
      assert.equal('pluginAllowed' in u, false, 'pluginAllowed should not be emitted on AdminUserSummary');
    }

    const adminDashSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src', 'components', 'AdminDashboardPage.tsx'),
      'utf8'
    );
    assert.equal(adminDashSource.includes('handleToggleUserPlugin'), false);
    assert.equal(adminDashSource.includes('value="plugin_allowed"'), false);
    assert.equal(adminDashSource.includes('<option value="payment"'), false);
    assert.equal(adminDashSource.includes('<option value="topup"'), false);
  });

  it('2. Developer Access Code security: RBAC enforces Super Admin only, /code/reveal returns encrypted code with no-store, never leaks to non-admins/public/logs, and rotation invalidates prior gate sessions', async () => {
    const unauthReveal = await fetch(`${baseUrl}/api/admin/security/developer-portal/code/reveal`);
    assert.equal(unauthReveal.status, 401);

    const userReveal = await fetch(`${baseUrl}/api/admin/security/developer-portal/code/reveal`, {
      headers: { Authorization: `Bearer ${regularUserToken}` },
    });
    assert.equal(userReveal.status, 403);

    const modReveal = await fetch(`${baseUrl}/api/admin/security/developer-portal/code/reveal`, {
      headers: { Authorization: `Bearer ${moderatorToken}` },
    });
    assert.equal(modReveal.status, 403);

    // Super Admin sets a custom code
    const initialCode = 'KRYPTON-ACCEPT-CODE-1';
    const setRes = await fetch(`${baseUrl}/api/admin/security/developer-portal/code/set`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${superAdminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ code: initialCode, usageMode: 'multi' }),
    });
    assert.equal(setRes.status, 200);
    const setJson = (await setRes.json()) as {
      ok: boolean;
      security: Record<string, unknown>;
    };
    assert.equal(setJson.ok, true);
    assert.equal(setJson.security.canRevealCode, true);
    assert.equal(JSON.stringify(setJson).includes(initialCode), false, 'code/set response must not echo plaintext');

    const storageShape = inspectDeveloperGateStorageShapeForTests();
    assert.equal(storageShape.hasHash, true);
    assert.equal(storageShape.hasEncryptedCode, true);
    assert.equal(storageShape.encryptedPrefix, 'enc:v1:');

    // Verify public endpoint & admin overview never leak codeHash/codeEncrypted/plaintext
    const pubGateRes = await fetch(`${baseUrl}/api/developer/gate/status`);
    assert.equal(pubGateRes.status, 200);
    const pubGateText = await pubGateRes.text();
    assert.equal(pubGateText.includes(initialCode), false);
    assert.equal(pubGateText.includes('codeHash'), false);
    assert.equal(pubGateText.includes('codeEncrypted'), false);

    const overviewRes = await fetch(`${baseUrl}/api/admin/security/developer-portal`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    assert.equal(overviewRes.status, 200);
    const overviewText = await overviewRes.text();
    assert.equal(overviewText.includes(initialCode), false);
    assert.equal(overviewText.includes('codeHash'), false);
    assert.equal(overviewText.includes('codeEncrypted'), false);

    // Super Admin reveals current code via encrypted storage
    const revealRes = await fetch(`${baseUrl}/api/admin/security/developer-portal/code/reveal`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    assert.equal(revealRes.status, 200);
    assert.match(revealRes.headers.get('cache-control') || '', /no-store/i);
    const revealJson = (await revealRes.json()) as {
      ok: boolean;
      accessCode: string;
      revealable: boolean;
    };
    assert.equal(revealJson.ok, true);
    assert.equal(revealJson.revealable, true);
    assert.equal(revealJson.accessCode, initialCode);
    assert.equal(revealDeveloperGateCode().accessCode, initialCode);

    // Verify unlock with initial code sets gate cookie that grants access
    const unlockRes = await fetch(`${baseUrl}/api/developer/gate/authenticate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${regularUserToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ code: initialCode }),
    });
    assert.equal(unlockRes.status, 200);
    const getSetCookie = (unlockRes.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie;
    const rawCookies = typeof getSetCookie === 'function' ? getSetCookie.call(unlockRes.headers) : [];
    const gateCookie = rawCookies.find((c) => c.startsWith(`${DEV_GATE_COOKIE}=`));
    assert(gateCookie, 'Expected gate cookie on verify');
    const cookieHeader = gateCookie.split(';')[0];

    const docsWhileValid = await fetch(`${baseUrl}/api/developer/docs`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(docsWhileValid.status, 200);

    // Generate new code (replacement) -> increments sessionVersion & invalidates old cookie
    const genRes = await fetch(`${baseUrl}/api/admin/security/developer-portal/code/generate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${superAdminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ usageMode: 'multi' }),
    });
    assert.equal(genRes.status, 201);
    const genJson = (await genRes.json()) as {
      ok: boolean;
      accessCode: string;
      security: { sessionVersion: number; canRevealCode: boolean };
    };
    assert.equal(genJson.ok, true);
    assert.ok(genJson.accessCode.length >= 10);
    assert.notEqual(genJson.accessCode, initialCode);
    assert.equal(genJson.security.canRevealCode, true);

    const revealGenerated = await fetch(`${baseUrl}/api/admin/security/developer-portal/code/reveal`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    assert.equal(revealGenerated.status, 200);
    const revealGeneratedJson = (await revealGenerated.json()) as { accessCode: string };
    assert.equal(revealGeneratedJson.accessCode, genJson.accessCode);

    // Prior Developer Gate session must now be invalid!
    const docsAfterRotate = await fetch(`${baseUrl}/api/developer/docs`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(docsAfterRotate.status, 403, 'Old Developer Gate cookie must fail after code rotation');

    // Audit logs must never contain either plaintext code
    const dbLogsSerialized = JSON.stringify(getDb().adminAuditLogs || []);
    assert.equal(dbLogsSerialized.includes(initialCode), false);
    assert.equal(dbLogsSerialized.includes(genJson.accessCode), false);
    assert.equal(getDeveloperGateAdminOverview().configured, true);
  });

  it('3. Random persistent Black & Orange KRYPTON banners: files exist, assign once on new/missing users, preserve reloads & manual banners, safe on missing files & concurrency', async () => {
    const presets = await getBannerPresets();
    const kryptonPresets = presets.filter((p) => p.category === 'krypton' && p.active);
    assert.ok(kryptonPresets.length >= 4, 'Expected at least 4 active KRYPTON Black & Orange banners');
    for (const preset of kryptonPresets) {
      assert.equal(
        resolvePublicAssetFileExists(preset.url),
        true,
        `Banner asset missing on disk: ${preset.url}`
      );
    }

    // Legacy user with missing banner gets assigned a valid KRYPTON banner lazily once
    const legacyRecord = getDb().users.find((u) => u.id === legacyNoBannerId)!;
    const firstPublic = await buildPublicUserWithAccess(legacyRecord);
    assert.ok(firstPublic.bannerUrl, 'User without banner must receive a random KRYPTON banner');
    assert.ok(
      kryptonPresets.some((p) => p.url === firstPublic.bannerUrl),
      `Assigned banner ${firstPublic.bannerUrl} must belong to active KRYPTON Black & Orange presets`
    );

    // Reload / re-login must preserve exact same banner (no re-randomization)
    const secondPublic = await buildPublicUserWithAccess(legacyRecord);
    assert.equal(secondPublic.bannerUrl, firstPublic.bannerUrl);

    // Manually chosen banner must never be overwritten
    const manualAssigned = await assignInitialBannerIfMissing(manualBannerUserId);
    assert.equal(manualAssigned, '/assets/freefire/ff_esports_bg.jpg');
    const manualMeta = await getUserProfileMeta(manualBannerUserId);
    assert.equal(manualMeta.bannerUrl, '/assets/freefire/ff_esports_bg.jpg');

    // Concurrent new account initializations stay consistent and valid
    const concurrentIds = ['usr_concurrent_1', 'usr_concurrent_2', 'usr_concurrent_3', 'usr_concurrent_4'];
    const assignedBatch = await Promise.all(concurrentIds.map((id) => assignInitialBannerIfMissing(id)));
    for (let i = 0; i < concurrentIds.length; i += 1) {
      const assigned = assignedBatch[i];
      assert.ok(assigned && kryptonPresets.some((p) => p.url === assigned));
      const metaAfter = await getUserProfileMeta(concurrentIds[i]);
      assert.equal(metaAfter.bannerUrl, assigned);
      // Saving and re-checking never mutates
      const repeat = await assignInitialBannerIfMissing(concurrentIds[i]);
      assert.equal(repeat, assigned);
    }

    // Missing asset files / invalid directory never throws and returns null safely
    const emptyTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'krypton-empty-banners-'));
    try {
      const missingPick = await pickRandomValidBannerUrl({
        presets: kryptonPresets,
        publicRootDir: emptyTmpDir,
      });
      assert.equal(missingPick, null);
    } finally {
      fs.rmSync(emptyTmpDir, { recursive: true, force: true });
    }

    // Manual banner update persists cleanly
    await saveUserProfileMeta(regularUserId, { bannerUrl: '/assets/banners/krypton_cyber_phoenix.jpg' });
    const afterManual = await assignInitialBannerIfMissing(regularUserId);
    assert.equal(afterManual, '/assets/banners/krypton_cyber_phoenix.jpg');
  });

  it('4. Copy & image deterrence rules protect media while preserving inputs, code snippets, keys, UIDs, and core public routes', async () => {
    const mockTarget = (selectorMatches: string[]) =>
      ({
        closest(selector: string) {
          const parts = selector.split(',').map((s) => s.trim());
          return parts.some((p) => selectorMatches.includes(p)) ? ({} as Element) : null;
        },
      }) as unknown as EventTarget;

    // Allowed targets (inputs, code, pre, copy buttons, data-allow-copy="true")
    assert.equal(isCopyAllowedTarget(mockTarget(['input'])), true);
    assert.equal(isCopyAllowedTarget(mockTarget(['textarea'])), true);
    assert.equal(isCopyAllowedTarget(mockTarget(['code'])), true);
    assert.equal(isCopyAllowedTarget(mockTarget(['pre'])), true);
    assert.equal(isCopyAllowedTarget(mockTarget(['[data-allow-copy="true"]'])), true);
    assert.equal(isCopyAllowedTarget(mockTarget(['[data-copy-btn="true"]'])), true);

    // Protected image/showcase targets
    assert.equal(isCopyAllowedTarget(mockTarget(['img'])), false);
    assert.equal(isProtectedMediaTarget(mockTarget(['img'])), true);
    assert.equal(isProtectedMediaTarget(mockTarget(['[data-protect-media="true"]'])), true);

    // Public endpoints & core features stay intact
    const configRes = await fetch(`${baseUrl}/api/config/public`);
    assert.equal(configRes.status, 200);

    const unauthApiRes = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(unauthApiRes.status, 401, 'Fail-closed /api/v1/health requires API key by default');

    const contentRes = await fetch(`${baseUrl}/api/content/public`);
    assert.equal(contentRes.status, 200);
    const contentJson = (await contentRes.json()) as {
      bannerPresets?: Array<{ category?: string; url?: string }>;
    };
    assert(Array.isArray(contentJson.bannerPresets));
    assert(
      contentJson.bannerPresets.some((b) => b.category === 'krypton' && b.url?.startsWith('/assets/banners/')),
      'Public content should expose Black & Orange KRYPTON banner presets'
    );
  });

  it('5. Admin Panel cleanup, dedicated Developer API Keys section, logical tab hierarchy, and Free Fire vs PUBG separation', async () => {
    const typesSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src', 'types', 'krypton.ts'),
      'utf8'
    );
    assert.equal(typesSource.includes('pluginAllowed'), false, 'pluginAllowed should be removed from types');

    const serverSource = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
    assert.equal(serverSource.includes('economyLimiter'), false, 'economyLimiter should be renamed to dnaClaimLimiter');
    assert.equal(serverSource.includes('dnaClaimLimiter'), true);

    const legacyRemovedEndpoints = [
      '/api/wallets/me',
      '/api/referrals/me',
      '/api/admin/referrals',
      '/api/admin/points/adjust',
    ];
    for (const ep of legacyRemovedEndpoints) {
      const res = await fetch(`${baseUrl}${ep}`, {
        headers: { Authorization: `Bearer ${superAdminToken}` },
      });
      assert.equal(res.status, 404, `Legacy endpoint ${ep} must return 404`);
    }

    const keysPanelPath = path.resolve(
      process.cwd(),
      'src',
      'components',
      'AdminDeveloperApiKeysPanel.tsx'
    );
    assert.equal(fs.existsSync(keysPanelPath), true, 'AdminDeveloperApiKeysPanel.tsx must exist');
    const keysPanelSource = fs.readFileSync(keysPanelPath, 'utf8');
    assert.equal(keysPanelSource.includes('/api/admin/gateway/keys'), true);
    assert.equal(keysPanelSource.includes('DeveloperApiKeysManager'), true);

    const adminDashSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src', 'components', 'AdminDashboardPage.tsx'),
      'utf8'
    );
    assert.equal(adminDashSource.includes("'developer_api_keys'"), true);
    assert.equal(adminDashSource.includes('<AdminDeveloperApiKeysPanel'), true);

    const catBlockMatch = adminDashSource.match(
      /export const ADMIN_CATEGORIES:[\s\S]*?^];/m
    );
    assert(catBlockMatch, 'ADMIN_CATEGORIES block must exist');
    const catIds = [...catBlockMatch[0].matchAll(/^\s{4}id:\s*'([^']+)'/gm)].map((m) => m[1]);
    assert.deepEqual(catIds, [
      'dashboard',
      'users_mgmt',
      'freefire',
      'pubg',
      'developer_apis',
      'security_mgmt',
      'content_community',
      'ai_mgmt',
      'system_logs',
    ]);

    const catSectionMatches = [...catBlockMatch[0].matchAll(/sections:\s*\[([^\]]+)\]/g)].flatMap(
      (m) => [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1])
    );

    const sidebarBlockMatch = adminDashSource.match(
      /export const SIDEBAR_ITEMS:[\s\S]*?^];/m
    );
    assert(sidebarBlockMatch, 'SIDEBAR_ITEMS block must exist');
    const sidebarIds = [...sidebarBlockMatch[0].matchAll(/\{\s*id:\s*'([^']+)'/g)].map((m) => m[1]);

    assert.equal(
      new Set(catSectionMatches).size,
      catSectionMatches.length,
      'ADMIN_CATEGORIES must not contain duplicate section IDs'
    );
    assert.equal(
      new Set(sidebarIds).size,
      sidebarIds.length,
      'SIDEBAR_ITEMS must not contain duplicate section IDs'
    );
    assert.deepEqual(
      sidebarIds,
      catSectionMatches,
      'SIDEBAR_ITEMS must match ADMIN_CATEGORIES section order 1-to-1 with zero orphans'
    );

    // Free Fire vs PUBG separation assertions
    const ffCatMatch = catBlockMatch[0].match(/id:\s*'freefire'[\s\S]*?sections:\s*\[([^\]]+)\]/);
    const pubgCatMatch = catBlockMatch[0].match(/id:\s*'pubg'[\s\S]*?sections:\s*\[([^\]]+)\]/);
    const devCatMatch = catBlockMatch[0].match(
      /id:\s*'developer_apis'[\s\S]*?sections:\s*\[([^\]]+)\]/
    );
    assert(ffCatMatch && ffCatMatch[1].includes("'providers'") && ffCatMatch[1].includes("'uid_checker'") && ffCatMatch[1].includes("'likes_provider'"));
    assert.equal(ffCatMatch[1].includes('pubg'), false);
    assert(pubgCatMatch && pubgCatMatch[1].includes("'pubg_providers'"));
    assert.equal(pubgCatMatch[1].includes("'providers'"), false);
    assert(devCatMatch && devCatMatch[1].includes("'developer_api_keys'") && devCatMatch[1].includes("'developer_api_lab'"));

    const ffPanelSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src', 'components', 'AdminApiManagerPanel.tsx'),
      'utf8'
    );
    const pubgPanelSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src', 'components', 'AdminPubgProvidersPanel.tsx'),
      'utf8'
    );
    const liveStatusSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src', 'components', 'AdminLiveStatusPanel.tsx'),
      'utf8'
    );
    assert.equal(ffPanelSource.includes('FREE FIRE API PROVIDERS'), true);
    assert.equal(ffPanelSource.includes('ISOLATED FROM PUBG'), true);
    assert.equal(pubgPanelSource.includes('PUBG API PROVIDERS'), true);
    assert.equal(pubgPanelSource.includes('ISOLATED FROM FREE FIRE'), true);
    assert.equal(liveStatusSource.includes('Free Fire Providers'), true);
    assert.equal(liveStatusSource.includes('PUBG Mobile Provider'), true);
  });
});

