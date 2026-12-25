import assert from 'node:assert/strict';
import fs from 'node:fs';
import type http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'krypton-dna-test-'));
process.env.DATA_DIR = tempDataDir;
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.SUPABASE_ANON_KEY = '';
process.env.SESSION_SECRET = 'test_session_secret_with_more_than_32_characters_for_dna_tests_123';
process.env.ADMIN_EMAIL = 'owner@krypton-ff.test';

const { createApp } = await import('../server.ts');
const { getDb, saveDb } = await import('./store.ts');
const { hashPassword, signAuthToken } = await import('./auth.ts');

let server: http.Server;
let baseUrl = '';

const user1Id = '11111111-1111-4111-8111-111111111111';
const user2Id = '22222222-2222-4222-8222-222222222222';
const adminUserId = '33333333-3333-4333-8333-333333333333';

function seedDnaTestData() {
  const db = getDb();
  const now = new Date().toISOString();
  db.users = [
    {
      id: user1Id,
      username: 'ff_veteran',
      fullName: 'FF Veteran',
      email: 'user1@krypton-ff.test',
      phone: '0550111222',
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
      id: user2Id,
      username: 'pubg_scout',
      fullName: 'PUBG Scout',
      email: 'user2@krypton-ff.test',
      phone: '0550333444',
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
      id: 'allow-owner-dna-1',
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
        'likes_provider',
        'verification',
        'gallery',
        'faqs',
        'content',
        'notifications',
        'analytics',
        'logs',
        'security',
        'features',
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
  db.dnaCards = [];
  db.systemSettings = {
    ...db.systemSettings,
    maintenanceMode: false,
    freeFireEnabled: true,
    pubgEnabled: true,
    dnaEnabled: true,
  };
  saveDb();
}

before(async () => {
  seedDnaTestData();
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

function makeToken(userId: string, role: 'user' | 'admin' = 'user') {
  const email =
    userId === adminUserId
      ? 'owner@krypton-ff.test'
      : userId === user2Id
      ? 'user2@krypton-ff.test'
      : 'user1@krypton-ff.test';
  return signAuthToken({ sub: userId, role, email, tokenVersion: 1 }, 3600);
}

test('1. Removed points & referral routes return 404 and authentication is required for DNA card claim', async () => {
  const user1Token = makeToken(user1Id, 'user');
  const adminToken = makeToken(adminUserId, 'admin');

  const walletsRes = await fetch(`${baseUrl}/api/wallets/me`, {
    headers: { Authorization: `Bearer ${user1Token}` },
  });
  assert.equal(walletsRes.status, 404);

  const referralsMeRes = await fetch(`${baseUrl}/api/referrals/me`, {
    headers: { Authorization: `Bearer ${user1Token}` },
  });
  assert.equal(referralsMeRes.status, 404);

  const referralsRedeemRes = await fetch(`${baseUrl}/api/referrals/redeem`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${user1Token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ referralCode: 'KRP-TEST', gameContext: 'freefire' }),
  });
  assert.equal(referralsRedeemRes.status, 404);

  const adminAdjustRes = await fetch(`${baseUrl}/api/admin/points/adjust`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ userId: user2Id, game: 'freefire', amount: 10, reason: 'legacy' }),
  });
  assert.equal(adminAdjustRes.status, 404);

  const adminReferralsRes = await fetch(`${baseUrl}/api/admin/referrals`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(adminReferralsRes.status, 404);

  const unauthClaim = await fetch(`${baseUrl}/api/dna/claim`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: baseUrl,
    },
    body: JSON.stringify({
      game: 'freefire',
      uid: '123456789',
      nickname: 'GuestBlocked',
      region: 'ME',
      idempotencyKey: 'unauth-claim-1',
    }),
  });
  assert.equal(unauthClaim.status, 401);
});

test('2. DNA card claim is completely free for both Free Fire and PUBG and idempotent on replay', async () => {
  const user1Token = makeToken(user1Id, 'user');
  const ffPayload = {
    game: 'freefire',
    uid: '123456789',
    nickname: 'KryptonFFHero',
    region: 'ME',
    level: 72,
    rank: 'Heroic',
    idempotencyKey: 'dna-ff-free-key-1',
  };

  const firstRes = await fetch(`${baseUrl}/api/dna/claim`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${user1Token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(ffPayload),
  });
  assert.equal(firstRes.status, 201);
  const firstBody = (await firstRes.json()) as {
    ok: boolean;
    idempotentReplay: boolean;
    card: { id: string; game: string; certificateCode: string; userId: string };
  };
  assert.equal(firstBody.ok, true);
  assert.equal(firstBody.idempotentReplay, false);
  assert.equal(firstBody.card.game, 'freefire');
  assert.match(firstBody.card.certificateCode, /^DNA-[A-F0-9]{8}$/);

  // Replay with the same idempotencyKey returns the exact existing card
  const replayRes = await fetch(`${baseUrl}/api/dna/claim`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${user1Token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(ffPayload),
  });
  assert.equal(replayRes.status, 200);
  const replayBody = (await replayRes.json()) as {
    ok: boolean;
    idempotentReplay: boolean;
    card: { id: string };
  };
  assert.equal(replayBody.ok, true);
  assert.equal(replayBody.idempotentReplay, true);
  assert.equal(replayBody.card.id, firstBody.card.id);

  // PUBG DNA card also succeeds freely without any wallet balance
  const pubgRes = await fetch(`${baseUrl}/api/dna/claim`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${user1Token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      game: 'pubg',
      uid: '5123456789',
      nickname: 'KryptonPUBG',
      region: 'ME',
      level: 65,
      rank: 'Ace Dominator',
      guildOrClan: 'KRP Clan',
      idempotencyKey: 'dna-pubg-free-key-1',
    }),
  });
  assert.equal(pubgRes.status, 201);
  const pubgBody = (await pubgRes.json()) as {
    ok: boolean;
    card: { id: string; game: string; guildOrClan?: string | null };
  };
  assert.equal(pubgBody.ok, true);
  assert.equal(pubgBody.card.game, 'pubg');
  assert.equal(pubgBody.card.guildOrClan, 'KRP Clan');

  // User's /api/dna/cards endpoint returns only their minted cards
  const listRes = await fetch(`${baseUrl}/api/dna/cards`, {
    headers: { Authorization: `Bearer ${user1Token}` },
  });
  assert.equal(listRes.status, 200);
  const listBody = (await listRes.json()) as {
    cards: Array<{ id: string; game: string }>;
  };
  assert.equal(listBody.cards.length, 2);
});

test('3. Section visibility toggles enforce 503 on PUBG and free DNA Card endpoints and restore cleanly', async () => {
  const adminToken = makeToken(adminUserId, 'admin');
  const user2Token = makeToken(user2Id, 'user');

  // Disable PUBG and DNA sections in Admin Settings
  const disableRes = await fetch(`${baseUrl}/api/admin/settings/system`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      system: {
        pubgEnabled: false,
        dnaEnabled: false,
      },
    }),
  });
  assert.equal(disableRes.status, 200);

  const pubgBlocked = await fetch(`${baseUrl}/api/pubg/check-account`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${user2Token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ uid: '5123456789' }),
  });
  assert.equal(pubgBlocked.status, 503);

  const dnaBlocked = await fetch(`${baseUrl}/api/dna/claim`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${user2Token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      game: 'freefire',
      uid: '123456789',
      nickname: 'BlockedTest',
      region: 'ME',
      idempotencyKey: 'dna-blocked-503',
    }),
  });
  assert.equal(dnaBlocked.status, 503);

  // Restore section toggles
  const restoreRes = await fetch(`${baseUrl}/api/admin/settings/system`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      system: {
        pubgEnabled: true,
        dnaEnabled: true,
      },
    }),
  });
  assert.equal(restoreRes.status, 200);

  // Now user2 can mint a free DNA card immediately
  const unblockedRes = await fetch(`${baseUrl}/api/dna/claim`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${user2Token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      game: 'freefire',
      uid: '987654321',
      nickname: 'RestoredPlayer',
      region: 'EU',
      idempotencyKey: 'dna-restored-201',
    }),
  });
  assert.equal(unblockedRes.status, 201);
});
