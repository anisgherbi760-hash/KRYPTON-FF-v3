import assert from 'node:assert/strict';
import fs from 'node:fs';
import type http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'krypton-economy-test-'));
process.env.DATA_DIR = tempDataDir;
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.SUPABASE_ANON_KEY = '';
process.env.SESSION_SECRET = 'test_session_secret_with_more_than_32_characters_for_economy_123';
process.env.ADMIN_EMAIL = 'owner@krypton-ff.test';

const { createApp } = await import('../server.ts');
const { getDb, saveDb } = await import('./store.ts');
const { hashPassword, signAuthToken } = await import('./auth.ts');

let server: http.Server;
let baseUrl = '';

const user1Id = '11111111-1111-4111-8111-111111111111';
const user2Id = '22222222-2222-4222-8222-222222222222';
const adminUserId = '33333333-3333-4333-8333-333333333333';

function seedEconomyData() {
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
      ffPoints: 10,
      pubgPoints: 0,
      referralCode: 'KRP-REF001',
      referredByUserId: null,
      referralContext: null,
      referralRedeemedAt: null,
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
      ffPoints: 0,
      pubgPoints: 0,
      referralCode: 'KRP-REF002',
      referredByUserId: null,
      referralContext: null,
      referralRedeemedAt: null,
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
      ffPoints: 0,
      pubgPoints: 0,
      referralCode: 'KRP-ADMIN1',
      referredByUserId: null,
      referralContext: null,
      referralRedeemedAt: null,
      createdAt: now,
    },
  ];
  db.adminAllowlist = [
    {
      id: 'allow-owner-econ-1',
      email: 'owner@krypton-ff.test',
      adminRole: 'super_admin',
      permissions: [
        'overview',
        'users',
        'admins',
        'uid_checker',
        'complaints',
        'points',
        'referrals',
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
  db.pointTransactions = [];
  db.referrals = [];
  db.dnaCards = [];
  db.systemSettings = {
    ...db.systemSettings,
    maintenanceMode: false,
    freeFireEnabled: true,
    pubgEnabled: true,
    referralsEnabled: true,
    dnaEnabled: true,
    dnaCardCost: 5,
    referralBonusPoints: 10,
  };
  saveDb();
}

before(async () => {
  seedEconomyData();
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

test('1. Dual wallets are strictly isolated and prevent cross-game DNA claims or negative balances', async () => {
  const user1Token = makeToken(user1Id, 'user');

  const walletsRes = await fetch(`${baseUrl}/api/wallets/me`, {
    headers: { Authorization: `Bearer ${user1Token}` },
  });
  assert.equal(walletsRes.status, 200);
  const walletsBody = (await walletsRes.json()) as {
    ffPoints: number;
    pubgPoints: number;
    referralCode: string;
  };
  assert.equal(walletsBody.ffPoints, 10);
  assert.equal(walletsBody.pubgPoints, 0);
  assert.equal(walletsBody.referralCode, 'KRP-REF001');

  // User 1 has 10 FF points and 0 PUBG points -> PUBG DNA claim must fail
  const pubgClaimAttempt = await fetch(`${baseUrl}/api/dna/claim`, {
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
      idempotencyKey: 'dna-pubg-insufficient-1',
    }),
  });
  assert.equal(pubgClaimAttempt.status, 400);
  const pubgClaimErr = (await pubgClaimAttempt.json()) as {
    ffPoints?: number;
    pubgPoints?: number;
  };
  assert.equal(pubgClaimErr.ffPoints, 10);
  assert.equal(pubgClaimErr.pubgPoints, 0);
});

test('2. DNA card claim deducts atomically from the matching wallet and is idempotent on replay', async () => {
  const user1Token = makeToken(user1Id, 'user');
  const payload = {
    game: 'freefire',
    uid: '123456789',
    nickname: 'KryptonFFHero',
    region: 'ME',
    level: 72,
    rank: 'Heroic',
    idempotencyKey: 'dna-ff-idemp-key-1',
  };

  const firstRes = await fetch(`${baseUrl}/api/dna/claim`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${user1Token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  assert.equal(firstRes.status, 201);
  const firstBody = (await firstRes.json()) as {
    ok: boolean;
    idempotentReplay: boolean;
    ffPoints: number;
    pubgPoints: number;
    card: { id: string; game: string };
  };
  assert.equal(firstBody.ok, true);
  assert.equal(firstBody.idempotentReplay, false);
  assert.equal(firstBody.ffPoints, 5);
  assert.equal(firstBody.pubgPoints, 0);
  assert.equal(firstBody.card.game, 'freefire');

  // Replay with the same idempotencyKey must not double charge
  const replayRes = await fetch(`${baseUrl}/api/dna/claim`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${user1Token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  assert.equal(replayRes.status, 200);
  const replayBody = (await replayRes.json()) as {
    ok: boolean;
    idempotentReplay: boolean;
    ffPoints: number;
    card: { id: string };
  };
  assert.equal(replayBody.ok, true);
  assert.equal(replayBody.idempotentReplay, true);
  assert.equal(replayBody.ffPoints, 5);
  assert.equal(replayBody.card.id, firstBody.card.id);
});

test('3. Referral redemption blocks self-referral, credits selected game wallet, and allows once per user', async () => {
  const user2Token = makeToken(user2Id, 'user');

  // Self-referral must fail
  const selfRes = await fetch(`${baseUrl}/api/referrals/redeem`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${user2Token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      referralCode: 'KRP-REF002',
      gameContext: 'pubg',
    }),
  });
  assert.equal(selfRes.status, 400);

  // Valid referral targeting PUBG wallet
  const validRes = await fetch(`${baseUrl}/api/referrals/redeem`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${user2Token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      referralCode: 'KRP-REF001',
      gameContext: 'pubg',
    }),
  });
  assert.equal(validRes.status, 200);
  const validBody = (await validRes.json()) as {
    ok: boolean;
    game: string;
    bonusPoints: number;
    ffPoints: number;
    pubgPoints: number;
  };
  assert.equal(validBody.ok, true);
  assert.equal(validBody.game, 'pubg');
  assert.equal(validBody.bonusPoints, 10);
  assert.equal(validBody.pubgPoints, 10);
  assert.equal(validBody.ffPoints, 0);

  // Referrer (user1) sees invitedCount incremented while wallet balances stay strictly untouched/isolated
  const user1WalletAfter = await fetch(`${baseUrl}/api/wallets/me`, {
    headers: { Authorization: `Bearer ${makeToken(user1Id, 'user')}` },
  });
  const user1Balances = (await user1WalletAfter.json()) as {
    ffPoints: number;
    pubgPoints: number;
    invitedCount: number;
  };
  assert.equal(user1Balances.ffPoints, 5);
  assert.equal(user1Balances.pubgPoints, 0);
  assert.equal(user1Balances.invitedCount, 1);

  // Second redemption by user2 must fail with 409 (one-time limit)
  const secondRes = await fetch(`${baseUrl}/api/referrals/redeem`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${user2Token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      referralCode: 'KRP-ADMIN1',
      gameContext: 'freefire',
    }),
  });
  assert.equal(secondRes.status, 409);
});

test('4. Admin manual point adjustment and section visibility toggles enforce atomic balances and 503', async () => {
  const adminToken = makeToken(adminUserId, 'admin');
  const user2Token = makeToken(user2Id, 'user');

  // Debit beyond balance must fail without going negative
  const overdraftRes = await fetch(`${baseUrl}/api/admin/points/adjust`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      userId: user2Id,
      game: 'pubg',
      amount: -50,
      reason: 'Should fail overdraft',
    }),
  });
  assert.equal(overdraftRes.status, 400);

  // Valid credit +15 to user2 FF wallet
  const creditRes = await fetch(`${baseUrl}/api/admin/points/adjust`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      userId: user2Id,
      game: 'freefire',
      amount: 15,
      reason: 'Community event reward',
    }),
  });
  assert.equal(creditRes.status, 200);
  const creditBody = (await creditRes.json()) as {
    ok: boolean;
    ffPoints: number;
    pubgPoints: number;
  };
  assert.equal(creditBody.ok, true);
  assert.equal(creditBody.ffPoints, 15);
  assert.equal(creditBody.pubgPoints, 10);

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
});
