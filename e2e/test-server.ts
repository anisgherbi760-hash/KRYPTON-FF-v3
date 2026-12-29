import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'krypton-e2e-'));
process.env.DATA_DIR = tempDataDir;
process.env.NODE_ENV = 'production';
process.env.PORT = '3111';
process.env.SESSION_SECRET = 'krypton-e2e-session-secret-32-chars-min';
process.env.PROVIDER_ENCRYPTION_SECRET = 'krypton-e2e-enc-secret-32-chars';
process.env.ADMIN_EMAIL = 'admin@krypton-e2e.test';
process.env.FREEFIRE_COMMUNITY_API_KEY = 'ffc_e2e_test_placeholder_key';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.SUPABASE_ANON_KEY = '';

const { createApp } = await import('../server.ts');
const { getDb, saveDb } = await import('../server/store.ts');
const { getVerificationSettings, saveVerificationSettings } = await import('../server/adminAnalytics.ts');
const { hashPassword } = await import('../server/auth.ts');
const { appendFailureLog, loadRegistry, persistRegistry } = await import('../server/freefire.ts');

const db = getDb();
const now = new Date().toISOString();

db.users = [
  {
    id: 'e2e-admin-1',
    username: 'e2eadmin',
    fullName: 'E2E Super Admin',
    email: 'admin@krypton-e2e.test',
    phone: '0550000001',
    role: 'admin',
    status: 'active',
    passwordHash: hashPassword('AdminPass#1234'),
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
    id: 'e2e-user-1',
    username: 'e2eplayer',
    fullName: 'E2E Regular Player',
    email: 'user@krypton-e2e.test',
    phone: '0550000002',
    role: 'user',
    status: 'active',
    passwordHash: hashPassword('UserPass#1234'),
    emailVerified: true,
    verificationToken: null,
    verificationExpiresAt: null,
    resetToken: null,
    resetExpiresAt: null,
    authProvider: 'local',
    tokenVersion: 1,
    createdAt: now,
  },
  ...Array.from({ length: 30 }, (_, idx) => ({
    id: `e2e-seeded-user-${String(idx + 1).padStart(2, '0')}`,
    username: `seeded_${String(idx + 1).padStart(2, '0')}`,
    fullName: `Seeded Player ${String(idx + 1).padStart(2, '0')}`,
    email: `seeded${String(idx + 1).padStart(2, '0')}@krypton-e2e.test`,
    phone: `0550100${String(idx + 1).padStart(3, '0')}`,
    role: 'user' as const,
    status: idx % 5 === 0 ? ('suspended' as const) : ('active' as const),
    passwordHash: hashPassword('SeededPass#123'),
    emailVerified: true,
    verificationToken: null,
    verificationExpiresAt: null,
    resetToken: null,
    resetExpiresAt: null,
    authProvider: 'local' as const,
    tokenVersion: 1,
    createdAt: new Date(Date.now() - (idx + 1) * 60_000).toISOString(),
  })),
];

db.adminAllowlist = [
  {
    id: 'allow-e2e-admin',
    email: 'admin@krypton-e2e.test',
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
    inviteTokenHash: null,
    inviteExpiresAt: null,
    invitedByEmail: null,
    addedAt: now,
    acceptedAt: now,
    lastLoginAt: now,
  },
];

saveDb();

const verif = await getVerificationSettings();
await saveVerificationSettings({
  ...verif,
  enabled: false,
  requireOnLogin: false,
  requireOnRegister: false,
  requireOnUidCheck: false,
});

const seededReg = await loadRegistry();
appendFailureLog(seededReg, {
  providerId: 'freefire-community-api',
  providerName: 'Free Fire Community Official',
  path: '/api/freefire/check-account',
  httpStatus: 503,
  errorCode: 'PROVIDER_UNAVAILABLE',
  healthStatus: 'server_error',
  errorMessage: 'Simulated upstream 503 outage for E2E verification',
  latencyMs: 312,
  failureCount: 1,
  usedFallback: true,
  fallbackProviderId: 'nftoken-default',
  fallbackProviderName: 'AuraFFX (Official)',
  region: 'ME',
  uidMasked: '338***714',
  source: 'lookup',
});
await persistRegistry(seededReg);

const app = await createApp({ enableFrontend: true });
const server = app.listen(3111, '127.0.0.1', () => {
  console.log('E2E server listening on http://127.0.0.1:3111');
});

const cleanup = () => {
  server.close(() => {
    try {
      fs.rmSync(tempDataDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
    process.exit(0);
  });
};

process.on('SIGTERM', cleanup);
process.on('SIGINT', cleanup);
