import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'krypton-vitest-'));
process.env.DATA_DIR = tempDataDir;
process.env.SESSION_SECRET = 'krypton-vitest-session-secret-min-32c';
process.env.PROVIDER_ENCRYPTION_SECRET = 'krypton-vitest-enc-key-2026-secure';
process.env.ADMIN_EMAIL = 'superadmin@krypton-vitest.test';
process.env.TEST_PROVIDER_API_KEY = 'secret-value-never-exposed-in-api-or-logs';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.SUPABASE_ANON_KEY = '';

const { createApp } = await import('../server.ts');
const { signAuthToken } = await import('../server/auth.ts');
const {
  getDb,
  saveDb,
  normalizeStoredProviderConfig,
  toPublicProviderConfig,
} = await import('../server/store.ts');
const {
  appendFailureLog,
  clearProviderCache,
  getProviderFailureLogsPaginated,
  lookupFreeFireAccount,
  persistRegistry,
  loadRegistry,
} = await import('../server/freefire.ts');
const { resetProviderCircuit, resetProviderRateLimits, clearInFlightLookups } = await import(
  '../server/providers/adapter.ts'
);

let appServer: http.Server;
let baseUrl = '';
let superAdminToken = '';
let regularUserToken = '';

const superAdminId = 'vitest-admin-1';
const regularUserId = 'vitest-user-1';

beforeAll(async () => {
  const db = getDb();
  const now = new Date().toISOString();

  db.users = [
    {
      id: superAdminId,
      username: 'v_admin',
      fullName: 'Vitest Super Admin',
      email: 'superadmin@krypton-vitest.test',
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
      username: 'v_player',
      fullName: 'Vitest Regular User',
      email: 'player@krypton-vitest.test',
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
    ...Array.from({ length: 30 }, (_, idx) => ({
      id: `v-seeded-${String(idx + 1).padStart(2, '0')}`,
      username: `player_${String(idx + 1).padStart(2, '0')}`,
      fullName: `Player ${String(idx + 1).padStart(2, '0')}`,
      email: `player_${String(idx + 1).padStart(2, '0')}@krypton-vitest.test`,
      phone: `0551000${String(idx + 1).padStart(3, '0')}`,
      role: 'user' as const,
      status: 'active' as const,
      passwordHash: 'hash',
      emailVerified: true,
      verificationToken: null,
      verificationExpiresAt: null,
      resetToken: null,
      resetExpiresAt: null,
      authProvider: 'local' as const,
      tokenVersion: 1,
      createdAt: new Date(Date.now() - (idx + 1) * 1000).toISOString(),
    })),
  ];

  db.complaints = Array.from({ length: 30 }, (_, idx) => ({
    id: `cmp-v-${String(idx + 1).padStart(2, '0')}`,
    complaintCode: `CMP-${1000 + idx}`,
    userId: regularUserId,
    userEmail: 'player@krypton-vitest.test',
    userName: 'Vitest Regular User',
    category: 'account_checker' as const,
    title: `Seeded Issue ${String(idx + 1).padStart(2, '0')}`,
    details: `Detailed report number ${idx + 1}`,
    status: idx % 2 === 0 ? ('new' as const) : ('replied' as const),
    aiAutoReplied: false,
    escalatedToAdmin: false,
    unreadByUser: false,
    messages: [],
    createdAt: new Date(Date.now() - (idx + 1) * 1000).toISOString(),
    updatedAt: now,
  }));

  saveDb();

  superAdminToken = signAuthToken(
    {
      sub: superAdminId,
      role: 'admin',
      email: 'superadmin@krypton-vitest.test',
      tokenVersion: 1,
    },
    3600
  );
  regularUserToken = signAuthToken(
    {
      sub: regularUserId,
      role: 'user',
      email: 'player@krypton-vitest.test',
      tokenVersion: 1,
    },
    3600
  );

  const app = await createApp({ enableFrontend: false });
  appServer = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => appServer.once('listening', resolve));
  const addr = appServer.address();
  if (addr && typeof addr === 'object') {
    baseUrl = `http://127.0.0.1:${addr.port}`;
  }
});

afterAll(async () => {
  resetProviderCircuit();
  resetProviderRateLimits();
  clearInFlightLookups();
  clearProviderCache();
  if (appServer) {
    await new Promise<void>((resolve) => appServer.close(() => resolve()));
  }
  fs.rmSync(tempDataDir, { recursive: true, force: true });
});

async function startUpstreamServer(
  handler: (req: http.IncomingMessage, res: http.ServerResponse) => void
): Promise<{ server: http.Server; port: number }> {
  const srv = http.createServer(handler);
  srv.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => srv.once('listening', resolve));
  const addr = srv.address();
  const port = addr && typeof addr === 'object' ? addr.port : 0;
  return { server: srv, port };
}

describe('RBAC enforcement on /api/admin/*', () => {
  it('returns 401 when unauthenticated', async () => {
    const endpoints = [
      { method: 'GET', url: '/api/admin/overview' },
      { method: 'GET', url: '/api/admin/users' },
      { method: 'GET', url: '/api/admin/complaints' },
      { method: 'GET', url: '/api/admin/error-logs' },
      { method: 'PATCH', url: `/api/admin/users/${regularUserId}/plugin` },
    ];
    for (const ep of endpoints) {
      const res = await fetch(`${baseUrl}${ep.url}`, { method: ep.method });
      expect(res.status).toBe(401);
    }
  });

  it('returns 403 when authenticated as a regular non-admin user', async () => {
    const endpoints = [
      { method: 'GET', url: '/api/admin/overview' },
      { method: 'GET', url: '/api/admin/users' },
      { method: 'GET', url: '/api/admin/complaints' },
      { method: 'GET', url: '/api/admin/error-logs' },
      { method: 'PATCH', url: `/api/admin/users/${regularUserId}/plugin` },
    ];
    for (const ep of endpoints) {
      const res = await fetch(`${baseUrl}${ep.url}`, {
        method: ep.method,
        headers: {
          Authorization: `Bearer ${regularUserToken}`,
          'Content-Type': 'application/json',
        },
        body: ep.method === 'PATCH' ? JSON.stringify({ allowed: true }) : undefined,
      });
      expect(res.status).toBe(403);
    }
  });

  it('returns 200 for super admin and includes successRate + avgResponseTimeMs KPIs', async () => {
    const res = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      stats: {
        totalAccountChecks: number;
        successRate: number;
        avgResponseTimeMs: number;
      };
    };
    expect(typeof body.stats.totalAccountChecks).toBe('number');
    expect(typeof body.stats.successRate).toBe('number');
    expect(typeof body.stats.avgResponseTimeMs).toBe('number');
  });
});

describe('Admin cursor pagination, user plugin toggle, error log resolve, and secret safety', () => {
  it('supports cursor-based pagination (default 25, max 100) and search on /api/admin/users', async () => {
    const page1Res = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    expect(page1Res.status).toBe(200);
    const page1 = (await page1Res.json()) as {
      users: Array<{ id: string }>;
      nextCursor: string | null;
      hasMore: boolean;
      total: number;
    };
    expect(page1.users.length).toBe(25);
    expect(page1.hasMore).toBe(true);
    expect(page1.nextCursor).toBeTruthy();
    expect(page1.total).toBe(32);

    const page2Res = await fetch(
      `${baseUrl}/api/admin/users?cursor=${encodeURIComponent(page1.nextCursor!)}`,
      { headers: { Authorization: `Bearer ${superAdminToken}` } }
    );
    expect(page2Res.status).toBe(200);
    const page2 = (await page2Res.json()) as {
      users: Array<{ id: string }>;
      hasMore: boolean;
    };
    expect(page2.users.length).toBe(7);
    expect(page2.hasMore).toBe(false);

    const searchRes = await fetch(`${baseUrl}/api/admin/users?search=player_05`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    const searched = (await searchRes.json()) as { users: Array<{ username: string }> };
    expect(searched.users.some((u) => u.username === 'player_05')).toBe(true);
  });

  it('toggles per-user plugin permission and persists across requests', async () => {
    const patchRes = await fetch(`${baseUrl}/api/admin/users/${regularUserId}/plugin`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${superAdminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ allowed: true }),
    });
    expect(patchRes.status).toBe(200);

    const verifyRes = await fetch(`${baseUrl}/api/admin/users?status=plugin_allowed`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    const data = (await verifyRes.json()) as {
      users: Array<{ id: string; pluginAllowed?: boolean }>;
    };
    expect(data.users.some((u) => u.id === regularUserId && u.pluginAllowed === true)).toBe(true);
  });

  it('supports cursor pagination on /api/admin/complaints and /api/admin/error-logs + resolve toggle', async () => {
    const cmpRes = await fetch(`${baseUrl}/api/admin/complaints`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    expect(cmpRes.status).toBe(200);
    const cmpPage1 = (await cmpRes.json()) as { items: unknown[]; hasMore: boolean; total: number };
    expect(cmpPage1.items.length).toBe(25);
    expect(cmpPage1.hasMore).toBe(true);
    expect(cmpPage1.total).toBe(30);

    const regForLog = await loadRegistry();
    const logged = appendFailureLog(regForLog, {
      providerId: 'prov-vitest',
      providerName: 'Vitest Provider',
      path: '/api/freefire/check-account',
      httpStatus: 502,
      errorCode: 'PROVIDER_UNAVAILABLE',
      healthStatus: 'server_error',
      errorMessage: 'Upstream error while using Bearer secret-value-never-exposed-in-api-or-logs',
      latencyMs: 120,
      failureCount: 1,
      usedFallback: false,
      source: 'lookup',
    });
    await persistRegistry(regForLog);

    const errRes = await fetch(`${baseUrl}/api/admin/error-logs?resolved=open`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    expect(errRes.status).toBe(200);
    const errJson = (await errRes.json()) as {
      items: Array<{ id: string; path?: string; resolved?: boolean }>;
    };
    const found = errJson.items.find((x) => x.id === logged.id);
    expect(found).toBeTruthy();
    expect(found?.path).toBe('/api/freefire/check-account');
    expect(found?.resolved).toBe(false);

    const resolveRes = await fetch(`${baseUrl}/api/admin/error-logs/${logged.id}/resolve`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${superAdminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ resolved: true }),
    });
    expect(resolveRes.status).toBe(200);

    const afterResolveRes = await fetch(`${baseUrl}/api/admin/error-logs?resolved=resolved`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    const afterResolve = (await afterResolveRes.json()) as {
      items: Array<{ id: string; resolved?: boolean }>;
    };
    expect(afterResolve.items.some((x) => x.id === logged.id && x.resolved === true)).toBe(true);
  });

  it('references API keys via process.env variable name without leaking raw secrets to public config', () => {
    const stored = normalizeStoredProviderConfig({
      id: 'prov-env-test',
      name: 'Env Key Provider',
      baseUrl: 'https://api.example.com',
      endpoint: '/check',
      authType: 'header',
      authParamName: 'x-api-key',
      apiKeyEnvVar: 'TEST_PROVIDER_API_KEY',
      timeoutMs: 25_000,
    });
    // Strict 8s timeout ceiling
    expect(stored.timeoutMs).toBe(8000);

    const pub = toPublicProviderConfig(stored);
    expect(pub.apiKeyEnvVar).toBe('TEST_PROVIDER_API_KEY');
    expect(pub.envKeyConfigured).toBe(true);
    expect(JSON.stringify(pub)).not.toContain('secret-value-never-exposed-in-api-or-logs');
  });
});

describe('Invalid UID, provider failover, invalid JSON, and 8s timeout via real HTTP upstreams', () => {
  it('rejects invalid UIDs BEFORE calling any upstream provider', async () => {
    let upstreamHits = 0;
    const mockSrv = await startUpstreamServer((_req, res) => {
      upstreamHits += 1;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ basicInfo: { nickname: 'ShouldNotHit', accountId: '123456' } }));
    });
    try {
      const invalidRes = await fetch(`${baseUrl}/api/freefire/check-account`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid: 'abc', region: 'ME' }),
      });
      expect(invalidRes.status).toBe(400);
      const invalidJson = (await invalidRes.json()) as { errorCode?: string };
      expect(invalidJson.errorCode).toBe('INVALID_UID');

      const shortRes = await fetch(`${baseUrl}/api/freefire/check-account`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid: '123', region: 'ME' }),
      });
      expect(shortRes.status).toBe(400);
      expect(upstreamHits).toBe(0);
    } finally {
      await new Promise<void>((resolve) => mockSrv.server.close(() => resolve()));
    }
  });

  it('fails over when primary returns 503 or invalid JSON without leaking secrets', async () => {
    let mode: '503' | 'invalid_json' = '503';
    const brokenSrv = await startUpstreamServer((_req, res) => {
      if (mode === '503') {
        res.writeHead(503, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Upstream down with x-api-key=secret-value-never-exposed-in-api-or-logs' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('<html>not-valid-json{{{');
    });
    const backupSrv = await startUpstreamServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          basicInfo: {
            nickname: 'KryptonHero',
            accountId: '338277714',
            level: 72,
            liked: 9500,
            region: 'ME',
          },
        })
      );
    });

    const origReg = await loadRegistry();
    try {
      const pPrimary = normalizeStoredProviderConfig({
        id: 'test-primary',
        priority: 1,
        providerType: 'custom_json',
        name: 'Primary Broken',
        baseUrl: 'https://primary.krypton-test.invalid',
        endpoint: '/player',
        authType: 'header',
        authParamName: 'x-api-key',
        apiKeyEnvVar: 'TEST_PROVIDER_API_KEY',
        status: 'active',
        enabled: true,
        supportedRegions: ['AUTO', 'ME', 'IND', 'BD'],
        timeoutMs: 8000,
      });
      const pBackup = normalizeStoredProviderConfig({
        id: 'test-backup',
        priority: 2,
        providerType: 'custom_json',
        name: 'Backup Healthy',
        baseUrl: 'https://backup.krypton-test.invalid',
        endpoint: '/player',
        authType: 'none',
        status: 'active',
        enabled: true,
        supportedRegions: ['AUTO', 'ME', 'IND', 'BD'],
        timeoutMs: 8000,
      });

      await persistRegistry({
        ...origReg,
        activeProviderId: pPrimary.id,
        fallbackProviderId: pBackup.id,
        providers: [pPrimary, pBackup],
        supplementaryMobileVerso: { ...origReg.supplementaryMobileVerso, enabled: false },
        supplementaryNexff: { ...origReg.supplementaryNexff, enabled: false },
      });

      const routedFetch: typeof fetch = (input, init) => {
        const u = String(input);
        const mapped = u
          .replace('https://primary.krypton-test.invalid', `http://127.0.0.1:${brokenSrv.port}`)
          .replace('https://backup.krypton-test.invalid', `http://127.0.0.1:${backupSrv.port}`);
        return fetch(mapped, init);
      };

      // Case 1: 503 failover
      mode = '503';
      clearProviderCache();
      resetProviderCircuit();
      const res503 = await lookupFreeFireAccount('338277714', 'ME', {
        fetchImpl: routedFetch,
        skipImageLiveProbe: true,
        bypassCache: true,
      });
      expect(res503.ok).toBe(true);
      if (res503.ok) {
        expect(res503.profile.nickname).toBe('KryptonHero');
        expect(res503.usedFallback).toBe(true);
      }

      // Case 2: Invalid JSON failover
      mode = 'invalid_json';
      clearProviderCache();
      resetProviderCircuit();
      const resJson = await lookupFreeFireAccount('338277715', 'ME', {
        fetchImpl: routedFetch,
        skipImageLiveProbe: true,
        bypassCache: true,
      });
      expect(resJson.ok).toBe(true);

      // Verify logs never expose TEST_PROVIDER_API_KEY value
      const logs = await getProviderFailureLogsPaginated({ limit: 50 });
      const serialized = JSON.stringify(logs.items);
      expect(serialized).not.toContain('secret-value-never-exposed-in-api-or-logs');
    } finally {
      await persistRegistry(origReg);
      await new Promise<void>((resolve) => brokenSrv.server.close(() => resolve()));
      await new Promise<void>((resolve) => backupSrv.server.close(() => resolve()));
    }
  });

  it('enforces strict 8s timeout on hanging upstream provider and fails over to backup', async () => {
    let hangTimer: NodeJS.Timeout | null = null;
    const hangingSrv = await startUpstreamServer((_req, res) => {
      hangTimer = setTimeout(() => {
        if (!res.writableEnded) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ basicInfo: { nickname: 'TooLate' } }));
        }
      }, 11_000);
    });
    const fastBackupSrv = await startUpstreamServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          basicInfo: {
            nickname: 'FastBackupPlayer',
            accountId: '99887766',
            level: 65,
            region: 'IND',
          },
        })
      );
    });

    const origReg = await loadRegistry();
    try {
      const pHanging = normalizeStoredProviderConfig({
        id: 'test-hanging',
        priority: 1,
        providerType: 'custom_json',
        name: 'Hanging Primary',
        baseUrl: 'https://hanging.krypton-test.invalid',
        endpoint: '/player',
        authType: 'none',
        status: 'active',
        enabled: true,
        supportedRegions: ['AUTO', 'ME', 'IND', 'BD'],
        timeoutMs: 25_000, // Clamped strictly to 8000ms
      });
      const pFast = normalizeStoredProviderConfig({
        id: 'test-fast-backup',
        priority: 2,
        providerType: 'custom_json',
        name: 'Fast Backup',
        baseUrl: 'https://fast.krypton-test.invalid',
        endpoint: '/player',
        authType: 'none',
        status: 'active',
        enabled: true,
        supportedRegions: ['AUTO', 'ME', 'IND', 'BD'],
        timeoutMs: 8000,
      });

      expect(pHanging.timeoutMs).toBe(8000);

      await persistRegistry({
        ...origReg,
        activeProviderId: pHanging.id,
        fallbackProviderId: pFast.id,
        providers: [pHanging, pFast],
        supplementaryMobileVerso: { ...origReg.supplementaryMobileVerso, enabled: false },
        supplementaryNexff: { ...origReg.supplementaryNexff, enabled: false },
      });

      const routedFetch: typeof fetch = (input, init) => {
        const u = String(input);
        const mapped = u
          .replace('https://hanging.krypton-test.invalid', `http://127.0.0.1:${hangingSrv.port}`)
          .replace('https://fast.krypton-test.invalid', `http://127.0.0.1:${fastBackupSrv.port}`);
        return fetch(mapped, init);
      };

      clearProviderCache();
      resetProviderCircuit();
      const started = Date.now();
      const res = await lookupFreeFireAccount('99887766', 'IND', {
        fetchImpl: routedFetch,
        skipImageLiveProbe: true,
        bypassCache: true,
        retryCount: 0,
      });
      const elapsed = Date.now() - started;

      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.profile.nickname).toBe('FastBackupPlayer');
        expect(res.usedFallback).toBe(true);
      }
      // Aborted around 8s well before the 11s server hang
      expect(elapsed).toBeGreaterThanOrEqual(7500);
      expect(elapsed).toBeLessThan(10500);
    } finally {
      if (hangTimer) clearTimeout(hangTimer);
      await persistRegistry(origReg);
      await new Promise<void>((resolve) => hangingSrv.server.close(() => resolve()));
      await new Promise<void>((resolve) => fastBackupSrv.server.close(() => resolve()));
    }
  });
});
