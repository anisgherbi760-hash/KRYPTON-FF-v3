import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'krypton-push-test-'));
process.env.DATA_DIR = tempDataDir;
process.env.SESSION_SECRET = 'krypton-push-test-session-secret-32chars-min';
process.env.PROVIDER_ENCRYPTION_SECRET = 'krypton-push-test-enc-key-2026';
process.env.ADMIN_EMAIL = 'superadmin@krypton-push.test';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.FIREBASE_SERVICE_ACCOUNT_JSON = '';
process.env.VITE_FIREBASE_VAPID_KEY = 'BTestVapidPublicKeyForKryptonFFPushNotifications1234567890';

const { createApp } = await import('../server.ts');
const { signAuthToken } = await import('./auth.ts');
const {
  cleanupInvalidPushSubscriptions,
  getAdminPushOverview,
  listUserPushDevicesMasked,
  maskFcmToken,
  retryFailedPushCampaign,
  sendManualAdminPushBroadcast,
  subscribeUserPushDevice,
  unsubscribeUserPushDevice,
} = await import('./pushNotifications.ts');
const { getDb, saveDb } = await import('./store.ts');

let server: http.Server;
let baseUrl = '';

const superAdminId = 'push-admin-1';
const normalUserId = 'push-user-2';
const secondUserId = 'push-user-3';

function resetPushStore() {
  const db = getDb();
  db.pushSubscriptions = [];
  db.pushNotificationCampaigns = [];
  saveDb();
}

before(async () => {
  const db = getDb();
  const now = new Date().toISOString();
  db.users = [
    {
      id: superAdminId,
      username: 'pushadmin',
      fullName: 'Push Super Admin',
      email: 'superadmin@krypton-push.test',
      phone: '0551000001',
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
      id: normalUserId,
      username: 'pushplayer1',
      fullName: 'Player One',
      email: 'player1@krypton-push.test',
      phone: '0551000002',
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
      id: secondUserId,
      username: 'pushplayer2',
      fullName: 'Player Two',
      email: 'player2@krypton-push.test',
      phone: '0551000003',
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
  resetPushStore();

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

function tokenFor(user: { id: string; role: 'user' | 'admin'; email: string }) {
  return signAuthToken(
    { sub: user.id, role: user.role, email: user.email, tokenVersion: 1 },
    3600
  );
}

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  fs.rmSync(tempDataDir, { recursive: true, force: true });
});

test('Push 1: Strict Manual-Only Invariant — automatic site/lookup/auth flows NEVER trigger push broadcasts', () => {
  const pushFilesToAudit = [
    'server.ts',
    'server/freefire.ts',
    'server/pubg.ts',
    'server/auth.ts',
    'server/providers/intelligent-engine.ts',
    'server/providers/unified-lookup.service.ts',
  ];
  for (const rel of pushFilesToAudit) {
    const content = fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
    if (rel === 'server.ts') {
      const matches = content.match(/sendManualAdminPushBroadcast/g) || [];
      // Exactly 2 occurrences: 1 import + 1 inside POST /api/admin/push/send
      assert.equal(
        matches.length,
        2,
        `server.ts should only reference sendManualAdminPushBroadcast in import & /api/admin/push/send (found ${matches.length})`
      );
    } else {
      assert.equal(
        content.includes('sendManualAdminPushBroadcast'),
        false,
        `${rel} must never call sendManualAdminPushBroadcast automatically`
      );
    }
  }
});

test('Push 2: Subscribe user device & list masked devices without leaking raw fcmToken', async () => {
  resetPushStore();
  const rawToken = 'fcm_token_android_chrome_secret_value_abcdef9876543210';

  const sub = await subscribeUserPushDevice({
    userId: normalUserId,
    fcmToken: rawToken,
    platform: 'android',
    browser: 'chrome',
  });
  assert.equal(sub.ok, true);
  assert.equal(sub.deduplicated, false);
  assert.equal(sub.device?.tokenPreview, maskFcmToken(rawToken));
  assert.equal(JSON.stringify(sub).includes(rawToken), false);

  const devices = await listUserPushDevicesMasked(normalUserId);
  assert.equal(devices.length, 1);
  assert.equal(devices[0].platform, 'android');
  assert.equal(JSON.stringify(devices).includes(rawToken), false);
});

test('Push 3: Re-subscribing with same token deduplicates and reactivates without duplicate rows', async () => {
  resetPushStore();
  const rawToken = 'fcm_dedup_token_value_11223344556677889900';

  const first = await subscribeUserPushDevice({
    userId: normalUserId,
    fcmToken: rawToken,
    platform: 'windows',
    browser: 'chrome',
  });
  assert.equal(first.ok, true);
  assert.equal(first.deduplicated, false);

  await unsubscribeUserPushDevice({ userId: normalUserId, fcmToken: rawToken });
  const afterUnsub = await listUserPushDevicesMasked(normalUserId);
  assert.equal(afterUnsub[0].isActive, false);

  const second = await subscribeUserPushDevice({
    userId: normalUserId,
    fcmToken: rawToken,
    platform: 'windows',
    browser: 'edge',
  });
  assert.equal(second.ok, true);
  assert.equal(second.deduplicated, true);

  const all = await listUserPushDevicesMasked(normalUserId);
  assert.equal(all.length, 1);
  assert.equal(all[0].isActive, true);
  assert.equal(all[0].browser, 'edge');
});

test('Push 4: Multi-device user & targeted single-device unsubscribe leaves second device active', async () => {
  resetPushStore();
  const d1 = await subscribeUserPushDevice({
    userId: normalUserId,
    fcmToken: 'fcm_multi_device_phone_token_aaaaaaaaaaaa1111',
    platform: 'android',
    browser: 'chrome',
  });
  const d2 = await subscribeUserPushDevice({
    userId: normalUserId,
    fcmToken: 'fcm_multi_device_laptop_token_bbbbbbbbbbbb2222',
    platform: 'windows',
    browser: 'chrome',
  });
  assert.equal(d1.ok && d2.ok, true);

  const unsubOne = await unsubscribeUserPushDevice({
    userId: normalUserId,
    subscriptionId: d1.device!.id,
  });
  assert.equal(unsubOne.deactivatedCount, 1);

  const devices = await listUserPushDevicesMasked(normalUserId);
  const active = devices.filter((d) => d.isActive);
  assert.equal(active.length, 1);
  assert.equal(active[0].id, d2.device!.id);
});

test('Push 5: Invalid clickUrl (javascript:) and non-HTTPS imageUrl rejected with 400', async () => {
  resetPushStore();
  await subscribeUserPushDevice({
    userId: normalUserId,
    fcmToken: 'fcm_url_validation_token_cccccccccccc3333',
  });

  const badClick = await sendManualAdminPushBroadcast({
    actorUserId: superAdminId,
    actorEmail: 'superadmin@krypton-push.test',
    title: 'Bad Redirect',
    body: 'Testing XSS url rejection',
    clickUrl: 'javascript:alert(1)',
    deliveryFn: async () => ({ responses: [{ success: true }] }),
  });
  assert.equal(badClick.ok, false);
  if (!badClick.ok) assert.equal(badClick.status, 400);

  const badImg = await sendManualAdminPushBroadcast({
    actorUserId: superAdminId,
    actorEmail: 'superadmin@krypton-push.test',
    title: 'Bad Image',
    body: 'Testing HTTP image rejection',
    imageUrl: 'http://insecure.example.com/a.png',
    deliveryFn: async () => ({ responses: [{ success: true }] }),
  });
  assert.equal(badImg.ok, false);
  if (!badImg.ok) assert.equal(badImg.status, 400);
});

test('Push 6: Multi-batch broadcast splits 1,205 active tokens cleanly into 3 FCM batches (500 + 500 + 205)', async () => {
  resetPushStore();
  const db = getDb();
  const now = new Date().toISOString();
  db.pushSubscriptions = Array.from({ length: 1205 }, (_, i) => ({
    id: `sub-batch-${i}`,
    userId: i % 2 === 0 ? normalUserId : secondUserId,
    fcmToken: `fcm_bulk_device_token_index_${String(i).padStart(4, '0')}_xxxxxxxxxx`,
    platform: 'android',
    browser: 'chrome',
    isActive: true,
    lastFailureReason: null,
    createdAt: now,
    updatedAt: now,
    lastSeenAt: now,
  }));
  saveDb();

  const batchSizes: number[] = [];
  const res = await sendManualAdminPushBroadcast({
    actorUserId: superAdminId,
    actorEmail: 'superadmin@krypton-push.test',
    title: 'KRYPTON FF UPDATE ⚡',
    body: 'Major engine stability upgrade deployed.',
    templateId: 'krypton_update',
    clickUrl: '/',
    mode: 'broadcast',
    deliveryFn: async ({ tokens }) => {
      batchSizes.push(tokens.length);
      return { responses: tokens.map(() => ({ success: true })) };
    },
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.deepEqual(batchSizes, [500, 500, 205]);
    assert.equal(res.batchesSent, 3);
    assert.equal(res.campaign.targetedCount, 1205);
    assert.equal(res.campaign.successCount, 1205);
    assert.equal(res.campaign.failureCount, 0);
    assert.equal(res.campaign.status, 'sent');
  }
});

test('Push 7: Permanent invalid tokens are auto-deactivated on send and purged by cleanupInvalidPushSubscriptions()', async () => {
  resetPushStore();
  await subscribeUserPushDevice({
    userId: normalUserId,
    fcmToken: 'fcm_valid_token_keeper_000000000000000001',
  });
  await subscribeUserPushDevice({
    userId: secondUserId,
    fcmToken: 'fcm_expired_token_dead_000000000000000002',
  });

  const sendRes = await sendManualAdminPushBroadcast({
    actorUserId: superAdminId,
    actorEmail: 'superadmin@krypton-push.test',
    title: 'Cleanup Test',
    body: 'Testing permanent invalidation behavior.',
    deliveryFn: async ({ tokens }) => ({
      responses: tokens.map((t) =>
        t.includes('expired')
          ? {
              success: false,
              errorCode: 'messaging/registration-token-not-registered',
              errorMessage: 'Requested entity was not found.',
            }
          : { success: true }
      ),
    }),
  });

  assert.equal(sendRes.ok, true);
  if (sendRes.ok) {
    assert.equal(sendRes.campaign.successCount, 1);
    assert.equal(sendRes.campaign.failureCount, 1);
    assert.equal(sendRes.campaign.invalidatedCount, 1);
    assert.equal(sendRes.campaign.status, 'partial');
  }

  const overviewBeforeCleanup = await getAdminPushOverview();
  assert.equal(overviewBeforeCleanup.stats.activeDevices, 1);
  assert.equal(overviewBeforeCleanup.stats.invalidTokensCount, 1);

  const cleanup = await cleanupInvalidPushSubscriptions();
  assert.equal(cleanup.ok, true);
  assert.equal(cleanup.removedCount, 1);

  const overviewAfter = await getAdminPushOverview();
  assert.equal(overviewAfter.stats.totalDevices, 1);
  assert.equal(overviewAfter.stats.invalidTokensCount, 0);
});

test('Push 8: Transient failures populate failedSubscriptionIds and retryFailedPushCampaign() retries only failed targets', async () => {
  resetPushStore();
  const s1 = await subscribeUserPushDevice({
    userId: normalUserId,
    fcmToken: 'fcm_ok_device_retry_test_aaaaaaaaaaaaa01',
  });
  const s2 = await subscribeUserPushDevice({
    userId: secondUserId,
    fcmToken: 'fcm_flaky_device_retry_test_bbbbbbbbbb02',
  });
  assert.equal(s1.ok && s2.ok, true);

  const initial = await sendManualAdminPushBroadcast({
    actorUserId: superAdminId,
    actorEmail: 'superadmin@krypton-push.test',
    title: 'Retry Test',
    body: 'Initial transient error for device 2.',
    deliveryFn: async ({ tokens }) => ({
      responses: tokens.map((t) =>
        t.includes('flaky')
          ? { success: false, errorCode: 'messaging/internal-error', errorMessage: 'Temporary 500' }
          : { success: true }
      ),
    }),
  });

  assert.equal(initial.ok, true);
  if (!initial.ok) return;
  assert.deepEqual(initial.campaign.failedSubscriptionIds, [s2.device!.id]);

  let retriedTokens: string[] = [];
  const retry = await retryFailedPushCampaign({
    campaignId: initial.campaign.id,
    actorUserId: superAdminId,
    actorEmail: 'superadmin@krypton-push.test',
    deliveryFn: async ({ tokens }) => {
      retriedTokens = tokens;
      return { responses: tokens.map(() => ({ success: true })) };
    },
  });

  assert.equal(retry.ok, true);
  if (retry.ok) {
    assert.equal(retriedTokens.length, 1);
    assert.ok(retriedTokens[0].includes('flaky'));
    assert.equal(retry.campaign.mode, 'retry');
    assert.equal(retry.campaign.successCount, 1);
  }
});

test('Push 9: Duplicate global broadcast within 30s is blocked with 409', async () => {
  resetPushStore();
  await subscribeUserPushDevice({
    userId: normalUserId,
    fcmToken: 'fcm_dup_guard_token_dddddddddddddddd01',
  });

  const first = await sendManualAdminPushBroadcast({
    actorUserId: superAdminId,
    actorEmail: 'superadmin@krypton-push.test',
    title: 'Maintenance Soon',
    body: 'Maintenance starts at 02:00 UTC.',
    mode: 'broadcast',
    deliveryFn: async () => ({ responses: [{ success: true }] }),
  });
  assert.equal(first.ok, true);

  const duplicate = await sendManualAdminPushBroadcast({
    actorUserId: superAdminId,
    actorEmail: 'superadmin@krypton-push.test',
    title: 'Maintenance Soon',
    body: 'Maintenance starts at 02:00 UTC.',
    mode: 'broadcast',
    deliveryFn: async () => ({ responses: [{ success: true }] }),
  });
  assert.equal(duplicate.ok, false);
  if (!duplicate.ok) assert.equal(duplicate.status, 409);
});

test('Push 10: Admin Test-Device mode notifies ONLY the admin device and excludes regular users', async () => {
  resetPushStore();
  await subscribeUserPushDevice({
    userId: normalUserId,
    fcmToken: 'fcm_regular_player_should_not_get_test_01',
  });
  await subscribeUserPushDevice({
    userId: superAdminId,
    fcmToken: 'fcm_admin_device_should_receive_test_02',
  });

  let deliveredTo: string[] = [];
  const res = await sendManualAdminPushBroadcast({
    actorUserId: superAdminId,
    actorEmail: 'superadmin@krypton-push.test',
    title: 'Admin Device Test',
    body: 'Verifying test mode isolation.',
    mode: 'test_device',
    deliveryFn: async ({ tokens }) => {
      deliveredTo = tokens;
      return { responses: tokens.map(() => ({ success: true })) };
    },
  });

  assert.equal(res.ok, true);
  assert.equal(deliveredTo.length, 1);
  assert.ok(deliveredTo[0].includes('admin_device'));
});

test('Push 11: Honest 503 returned when FIREBASE_SERVICE_ACCOUNT_JSON is unset (never fakes FCM success)', async () => {
  resetPushStore();
  await subscribeUserPushDevice({
    userId: normalUserId,
    fcmToken: 'fcm_missing_cred_token_eeeeeeeeeeeeee01',
  });

  const adminToken = tokenFor(getDb().users[0]);
  const res = await fetch(`${baseUrl}/api/admin/push/send`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      title: 'Prod Cred Check',
      body: 'Should fail honestly with 503 if server JSON is absent.',
      mode: 'broadcast',
    }),
  });

  assert.equal(res.status, 503);
  const body = (await res.json()) as { error?: string; missingSetup?: string[] };
  assert.ok(body.missingSetup?.includes('FIREBASE_SERVICE_ACCOUNT_JSON'));
});

test('Push 12: HTTP RBAC & API endpoints — non-admin blocked (403), unauth blocked (401), admin overview returns 200, subscribe masks tokens', async () => {
  resetPushStore();
  const db = getDb();
  const adminToken = tokenFor(db.users[0]);
  const userToken = tokenFor(db.users[1]);

  // 1) Public config endpoint
  const cfgRes = await fetch(`${baseUrl}/api/push/config`);
  assert.equal(cfgRes.status, 200);
  const cfg = (await cfgRes.json()) as { vapidConfigured: boolean; projectId: string };
  assert.equal(cfg.vapidConfigured, true);
  assert.equal(cfg.projectId, 'glass-booking-v1w5c');

  // 2) Unauthenticated subscribe denied
  const unauthSub = await fetch(`${baseUrl}/api/push/subscribe`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ fcmToken: 'fcm_unauth_token_12345678901234567890' }),
  });
  assert.equal(unauthSub.status, 401);

  // 3) Regular user subscribe succeeds & masks token
  const rawToken = 'fcm_http_user_token_secret_0987654321zyxwvu';
  const userSub = await fetch(`${baseUrl}/api/push/subscribe`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${userToken}`,
    },
    body: JSON.stringify({ fcmToken: rawToken, platform: 'android', browser: 'chrome' }),
  });
  assert.equal(userSub.status, 200);
  const userSubText = await userSub.text();
  assert.equal(userSubText.includes(rawToken), false);

  // 4) Non-admin forbidden on admin push overview, send, retry, cleanup
  const userOverview = await fetch(`${baseUrl}/api/admin/push/overview`, {
    headers: { authorization: `Bearer ${userToken}` },
  });
  assert.equal(userOverview.status, 403);

  const userSend = await fetch(`${baseUrl}/api/admin/push/send`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${userToken}`,
    },
    body: JSON.stringify({ title: 'Hack Attempt', body: 'Should be 403' }),
  });
  assert.equal(userSend.status, 403);

  // 5) Admin overview succeeds cleanly
  const adminOverview = await fetch(`${baseUrl}/api/admin/push/overview`, {
    headers: { authorization: `Bearer ${adminToken}` },
  });
  assert.equal(adminOverview.status, 200);
  const overviewJson = (await adminOverview.json()) as {
    stats: { activeDevices: number; uniqueUsers: number };
    configStatus: { fcmServerConfigured: boolean };
  };
  assert.equal(overviewJson.stats.activeDevices, 1);
  assert.equal(overviewJson.stats.uniqueUsers, 1);
  assert.equal(overviewJson.configStatus.fcmServerConfigured, false);
});
