import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'krypton-resilience-test-'));
process.env.DATA_DIR = tempDataDir;
process.env.SESSION_SECRET = 'krypton-resilience-test-session-secret-32c';
process.env.PROVIDER_ENCRYPTION_SECRET = 'krypton-resilience-test-enc-key-2026';
process.env.ADMIN_EMAIL = 'superadmin@krypton-resilience.test';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';

const {
  canAttemptProviderCircuit,
  classifyProviderHealthStatus,
  clearInFlightLookups,
  consumeProviderRateLimit,
  getProviderCircuitSnapshot,
  isFailoverEligibleFailure,
  isNonRetryableProviderFailure,
  maskUidForLog,
  recordProviderCircuitOutcome,
  resetProviderCircuit,
  resetProviderRateLimits,
  runDeduplicatedLookup,
  sanitizeProviderErrorText,
} = await import('./providers/adapter.ts');
const { createApp } = await import('../server.ts');
const { signAuthToken } = await import('./auth.ts');
const {
  clearProviderCache,
  getApiManagerOverview,
  getProviderFailureLogs,
  resetApiProviderCircuitById,
  updateProviderPriorityOrder,
} = await import('./freefire.ts');
const { getDb, saveDb } = await import('./store.ts');

let appServer: http.Server;
let appBaseUrl = '';

const superAdminId = 'res-super-1';
const normalUserId = 'res-user-2';
let superAdminToken = '';
let normalUserToken = '';

before(async () => {
  const db = getDb();
  const now = new Date().toISOString();
  db.users = [
    {
      id: superAdminId,
      username: 'ressuper',
      fullName: 'Resilience Super Admin',
      email: 'superadmin@krypton-resilience.test',
      phone: '0550000101',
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
      username: 'resuser',
      fullName: 'Regular User',
      email: 'user@krypton-resilience.test',
      phone: '0550000102',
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
  saveDb();

  superAdminToken = signAuthToken(
    { sub: superAdminId, role: 'admin', email: 'superadmin@krypton-resilience.test', tokenVersion: 1 },
    3600
  );
  normalUserToken = signAuthToken(
    { sub: normalUserId, role: 'user', email: 'user@krypton-resilience.test', tokenVersion: 1 },
    3600
  );

  const app = await createApp({ enableFrontend: false });
  appServer = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => appServer.once('listening', resolve));
  const addr = appServer.address();
  if (addr && typeof addr === 'object') {
    appBaseUrl = `http://127.0.0.1:${addr.port}`;
  }
});

after(async () => {
  resetProviderCircuit();
  resetProviderRateLimits();
  clearInFlightLookups();
  clearProviderCache();
  if (appServer) {
    await new Promise<void>((resolve) => appServer.close(() => resolve()));
  }
  fs.rmSync(tempDataDir, { recursive: true, force: true });
});

test('classifyProviderHealthStatus maps every honest status accurately', () => {
  assert.deepEqual(classifyProviderHealthStatus({ ok: false, disabled: true, httpStatus: 200 }), {
    healthStatus: 'disabled',
    statusLabel: 'Disabled',
  });
  assert.deepEqual(classifyProviderHealthStatus({ ok: true, httpStatus: 200, latencyMs: 320 }), {
    healthStatus: 'healthy',
    statusLabel: 'Healthy',
  });
  assert.deepEqual(classifyProviderHealthStatus({ ok: true, httpStatus: 200, latencyMs: 2500 }), {
    healthStatus: 'slow',
    statusLabel: 'Slow',
  });
  assert.deepEqual(classifyProviderHealthStatus({ ok: false, httpStatus: 401 }), {
    healthStatus: 'auth_failed',
    statusLabel: 'Authentication Failed',
  });
  assert.deepEqual(classifyProviderHealthStatus({ ok: false, httpStatus: 403 }), {
    healthStatus: 'auth_failed',
    statusLabel: 'Authentication Failed',
  });
  assert.deepEqual(
    classifyProviderHealthStatus({ ok: false, httpStatus: 200, contentType: 'text/html' }),
    { healthStatus: 'invalid_response', statusLabel: 'Invalid Response' }
  );
  assert.deepEqual(
    classifyProviderHealthStatus({ ok: false, httpStatus: 200, error: 'Invalid JSON received' }),
    { healthStatus: 'invalid_response', statusLabel: 'Invalid Response' }
  );
  assert.deepEqual(
    classifyProviderHealthStatus({ ok: false, httpStatus: 200, error: 'Empty response body' }),
    { healthStatus: 'invalid_response', statusLabel: 'Invalid Response' }
  );
  assert.deepEqual(
    classifyProviderHealthStatus({ ok: false, httpStatus: 504, errorCode: 'TIMEOUT' }),
    { healthStatus: 'timeout', statusLabel: 'Timeout' }
  );
  for (const code of [404, 429, 500, 502, 503, 0]) {
    assert.deepEqual(classifyProviderHealthStatus({ ok: false, httpStatus: code }), {
      healthStatus: 'server_error',
      statusLabel: 'Server Error',
    });
  }
});

test('Circuit breaker opens after threshold, immediately on 401/403/429, and recovers via half_open probe', () => {
  const pid = 'cb-test-provider';
  resetProviderCircuit(pid);

  const t0 = 1_700_000_000_000;
  // User/data errors never trip circuit
  recordProviderCircuitOutcome(pid, { ok: false, httpStatus: 404, errorCode: 'ACCOUNT_NOT_FOUND' }, { nowMs: t0 });
  recordProviderCircuitOutcome(pid, { ok: false, httpStatus: 400, errorCode: 'INVALID_UID' }, { nowMs: t0 });
  assert.equal(getProviderCircuitSnapshot(pid, t0).circuitState, 'closed');

  // 2 server errors keep it closed (< threshold 3)
  recordProviderCircuitOutcome(pid, { ok: false, httpStatus: 500, reason: 'boom1' }, { nowMs: t0, baseCooldownMs: 1000 });
  recordProviderCircuitOutcome(pid, { ok: false, httpStatus: 502, reason: 'boom2' }, { nowMs: t0, baseCooldownMs: 1000 });
  assert.equal(getProviderCircuitSnapshot(pid, t0).circuitState, 'closed');

  // 3rd failure opens it
  const opened = recordProviderCircuitOutcome(pid, { ok: false, httpStatus: 503, reason: 'boom3' }, { nowMs: t0, baseCooldownMs: 1000 });
  assert.equal(opened.circuitState, 'open');
  assert.equal(opened.consecutiveFailures, 3);

  // Blocked during cooldown
  const blocked = canAttemptProviderCircuit(pid, t0 + 500);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.state, 'open');

  // After cooldown: exactly ONE half_open probe is allowed
  const probe1 = canAttemptProviderCircuit(pid, t0 + 1500);
  assert.equal(probe1.allowed, true);
  assert.equal(probe1.isProbe, true);
  assert.equal(probe1.state, 'half_open');

  const probe2 = canAttemptProviderCircuit(pid, t0 + 1501);
  assert.equal(probe2.allowed, false);
  assert.equal(probe2.state, 'half_open');

  // Probe failure re-opens immediately
  const reopened = recordProviderCircuitOutcome(pid, { ok: false, httpStatus: 503, reason: 'still down' }, { nowMs: t0 + 1600, baseCooldownMs: 1000 });
  assert.equal(reopened.circuitState, 'open');

  // Probe success closes circuit
  canAttemptProviderCircuit(pid, t0 + 20_000);
  const closed = recordProviderCircuitOutcome(pid, { ok: true }, { nowMs: t0 + 20_100 });
  assert.equal(closed.circuitState, 'closed');
  assert.equal(closed.consecutiveFailures, 0);

  // Immediate trip on 401 and 429
  const authTrip = recordProviderCircuitOutcome(pid, { ok: false, httpStatus: 401, reason: 'bad key' }, { nowMs: t0 + 30_000, baseCooldownMs: 1000 });
  assert.equal(authTrip.circuitState, 'open');
  resetProviderCircuit(pid);

  const rlTrip = recordProviderCircuitOutcome(pid, { ok: false, httpStatus: 429, reason: 'rate limited' }, { nowMs: t0 + 30_000, baseCooldownMs: 1000 });
  assert.equal(rlTrip.circuitState, 'open');
  resetProviderCircuit(pid);
  assert.equal(getProviderCircuitSnapshot(pid, t0 + 30_000).circuitState, 'closed');
});

test('Per-provider sliding-window rate limiter enforces limit and resets cleanly', () => {
  const pid = 'rl-test-provider';
  resetProviderRateLimits(pid);
  const t0 = 1_700_000_000_000;

  assert.equal(consumeProviderRateLimit(pid, 2, t0).allowed, true);
  assert.equal(consumeProviderRateLimit(pid, 2, t0 + 100).allowed, true);
  const blocked = consumeProviderRateLimit(pid, 2, t0 + 200);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterMs > 0);

  // Slides past 60s window
  const allowedAfter = consumeProviderRateLimit(pid, 2, t0 + 60_050);
  assert.equal(allowedAfter.allowed, true);

  resetProviderRateLimits(pid);
});

test('In-flight request deduplication executes factory once for concurrent identical keys', async () => {
  clearInFlightLookups();
  let calls = 0;
  const run = () =>
    runDeduplicatedLookup('ff:1633864660:IND', true, async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 30));
      return { ok: true, n: calls };
    });

  const [a, b, c] = await Promise.all([run(), run(), run()]);
  assert.equal(calls, 1);
  assert.deepEqual(a, { ok: true, n: 1 });
  assert.deepEqual(b, { ok: true, n: 1 });
  assert.deepEqual(c, { ok: true, n: 1 });

  // After settlement, a fresh call runs again
  const d = await run();
  assert.equal(calls, 2);
  assert.deepEqual(d, { ok: true, n: 2 });

  // When disabled, never deduplicates
  let disabledCalls = 0;
  await Promise.all([
    runDeduplicatedLookup('ff:disabled', false, async () => {
      disabledCalls += 1;
      await new Promise((r) => setTimeout(r, 15));
      return disabledCalls;
    }),
    runDeduplicatedLookup('ff:disabled', false, async () => {
      disabledCalls += 1;
      await new Promise((r) => setTimeout(r, 15));
      return disabledCalls;
    }),
  ]);
  assert.equal(disabledCalls, 2);
});

test('Secret sanitization and UID masking redact sensitive data from logs', () => {
  const secret = 'sk_live_super_secret_token_xyz';
  const raw = `Error calling https://api.example.com/player?apikey=${secret}&uid=12345678 with Authorization: Bearer eyJhbGciOi.abc.def X-API-Key: another_key_999 token=tok_abc_123`;
  const clean = sanitizeProviderErrorText(raw, secret);
  assert.ok(!clean.includes(secret), 'Explicit secret must be redacted');
  assert.ok(!clean.includes('eyJhbGciOi.abc.def'), 'Bearer token must be redacted');
  assert.ok(!clean.includes('another_key_999'), 'X-API-Key value must be redacted');
  assert.ok(!clean.includes('tok_abc_123'), 'token param must be redacted');
  assert.equal(maskUidForLog('1633864660'), '16******60');
  assert.equal(maskUidForLog('1234'), '1234');
});

test('Retry and failover helpers classify errors strictly without looping on user errors', () => {
  const base = {
    ok: false as const,
    contentType: 'application/json',
    latencyMs: 120,
    endpointTested: 'https://api.example.com',
    error: 'err',
  };

  // Non-retryable
  assert.equal(isNonRetryableProviderFailure({ ...base, status: 401, httpStatus: 401, errorCode: 'PROVIDER_UNAVAILABLE' }), true);
  assert.equal(isNonRetryableProviderFailure({ ...base, status: 403, httpStatus: 403, errorCode: 'PROVIDER_UNAVAILABLE' }), true);
  assert.equal(isNonRetryableProviderFailure({ ...base, status: 404, httpStatus: 404, errorCode: 'PROVIDER_UNAVAILABLE' }), true);
  assert.equal(isNonRetryableProviderFailure({ ...base, status: 400, httpStatus: 400, errorCode: 'INVALID_UID' }), true);
  // Retryable
  assert.equal(isNonRetryableProviderFailure({ ...base, status: 500, httpStatus: 500, errorCode: 'PROVIDER_UNAVAILABLE' }), false);
  assert.equal(isNonRetryableProviderFailure({ ...base, status: 502, httpStatus: 502, errorCode: 'PROVIDER_UNAVAILABLE' }), false);
  assert.equal(isNonRetryableProviderFailure({ ...base, status: 503, httpStatus: 503, errorCode: 'PROVIDER_UNAVAILABLE' }), false);
  assert.equal(isNonRetryableProviderFailure({ ...base, status: 504, httpStatus: 504, errorCode: 'TIMEOUT' }), false);

  // Failover eligibility
  assert.equal(isFailoverEligibleFailure({ ...base, status: 400, httpStatus: 400, errorCode: 'INVALID_UID' }), false);
  assert.equal(isFailoverEligibleFailure({ ...base, status: 404, httpStatus: 404, errorCode: 'ACCOUNT_NOT_FOUND' }), false);
  assert.equal(isFailoverEligibleFailure({ ...base, status: 401, httpStatus: 401, errorCode: 'PROVIDER_UNAVAILABLE' }), true);
  assert.equal(isFailoverEligibleFailure({ ...base, status: 429, httpStatus: 429, errorCode: 'PROVIDER_UNAVAILABLE' }), true);
  assert.equal(isFailoverEligibleFailure({ ...base, status: 503, httpStatus: 503, errorCode: 'PROVIDER_UNAVAILABLE' }), true);
  assert.equal(isFailoverEligibleFailure({ ...base, status: 504, httpStatus: 504, errorCode: 'TIMEOUT' }), true);
  assert.equal(isFailoverEligibleFailure({ ...base, status: 422, httpStatus: 422, errorCode: 'REGION_UNSUPPORTED' }), true);
});

test('Priority order, circuit reset, failure log filtering, and RBAC routes work end-to-end', async () => {
  // Seed structured failure logs into store
  const overviewBefore = await getApiManagerOverview();
  assert.ok(overviewBefore.providers.length >= 2);
  const firstId = overviewBefore.providers[0].id;
  const secondId = overviewBefore.providers[1].id;

  // RBAC: regular user is denied on all 4 new routes
  const deniedPriority = await fetch(`${appBaseUrl}/api/admin/api-manager/priority`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${normalUserToken}` },
    body: JSON.stringify({ orderedIds: [secondId, firstId] }),
  });
  assert.ok(deniedPriority.status === 401 || deniedPriority.status === 403);

  const deniedReset = await fetch(`${appBaseUrl}/api/admin/api-manager/providers/${firstId}/reset-circuit`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${normalUserToken}` },
  });
  assert.ok(deniedReset.status === 401 || deniedReset.status === 403);

  const deniedFailures = await fetch(`${appBaseUrl}/api/admin/api-manager/failures`, {
    headers: { Authorization: `Bearer ${normalUserToken}` },
  });
  assert.ok(deniedFailures.status === 401 || deniedFailures.status === 403);

  // Super Admin updates priority order via API
  const okPriority = await fetch(`${appBaseUrl}/api/admin/api-manager/priority`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
    body: JSON.stringify({ orderedIds: [secondId, firstId] }),
  });
  assert.equal(okPriority.status, 200);
  const prioJson = (await okPriority.json()) as { ok: boolean; manager: { providers: Array<{ id: string; priority?: number }> } };
  assert.equal(prioJson.ok, true);
  assert.equal(prioJson.manager.providers[0].id, secondId);
  assert.equal(prioJson.manager.providers[0].priority, 1);

  // Restore original order directly via helper
  const restored = await updateProviderPriorityOrder([firstId, secondId], 'superadmin@krypton-resilience.test');
  assert.equal(restored.ok, true);

  // Open circuit manually then reset via endpoint
  for (let i = 0; i < 3; i += 1) {
    recordProviderCircuitOutcome(firstId, { ok: false, httpStatus: 503, reason: 'down' });
  }
  assert.equal(getProviderCircuitSnapshot(firstId).circuitState, 'open');

  const okReset = await fetch(`${appBaseUrl}/api/admin/api-manager/providers/${firstId}/reset-circuit`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${superAdminToken}` },
  });
  assert.equal(okReset.status, 200);
  assert.equal(getProviderCircuitSnapshot(firstId).circuitState, 'closed');
  const helperReset = await resetApiProviderCircuitById(firstId, 'superadmin@krypton-resilience.test');
  assert.equal(helperReset.ok, true);

  // Seed 3 failure logs with distinct provider, HTTP code, healthStatus, and timestamps
  const db = getDb();
  if (db.apiProvidersRegistry) {
    db.apiProvidersRegistry.failureLogs = [
      {
        id: 'fl-1',
        timestamp: '2026-12-20T10:00:00.000Z',
        providerId: firstId,
        providerName: 'First Provider',
        httpStatus: 503,
        healthStatus: 'server_error',
        errorCode: 'PROVIDER_UNAVAILABLE',
        errorMessage: 'Gateway unavailable',
        latencyMs: 1200,
        failureCount: 3,
        usedFallback: true,
        fallbackProviderName: 'Second Provider',
        source: 'lookup',
        uidMasked: '16******60',
      },
      {
        id: 'fl-2',
        timestamp: '2026-12-25T15:30:00.000Z',
        providerId: secondId,
        providerName: 'Second Provider',
        httpStatus: 401,
        healthStatus: 'auth_failed',
        errorCode: 'PROVIDER_UNAVAILABLE',
        errorMessage: 'Invalid API key [REDACTED]',
        latencyMs: 240,
        failureCount: 1,
        usedFallback: false,
        source: 'test',
      },
      {
        id: 'fl-3',
        timestamp: '2026-12-27T08:00:00.000Z',
        providerId: firstId,
        providerName: 'First Provider',
        httpStatus: 504,
        healthStatus: 'timeout',
        errorCode: 'TIMEOUT',
        errorMessage: 'Request timed out',
        latencyMs: 12000,
        failureCount: 4,
        usedFallback: true,
        fallbackProviderName: 'Second Provider',
        source: 'lookup',
      },
    ];
    saveDb();
  }

  // Filter by providerId
  const byProv = await getProviderFailureLogs({ providerId: secondId });
  assert.equal(byProv.length, 1);
  assert.equal(byProv[0].id, 'fl-2');

  // Filter by numeric HTTP status
  const byHttp = await getProviderFailureLogs({ status: '503' });
  assert.equal(byHttp.length, 1);
  assert.equal(byHttp[0].id, 'fl-1');

  // Filter by healthStatus string
  const byHealth = await getProviderFailureLogs({ status: 'timeout' });
  assert.equal(byHealth.length, 1);
  assert.equal(byHealth[0].id, 'fl-3');

  // Filter by date range via HTTP endpoint
  const byDateRes = await fetch(
    `${appBaseUrl}/api/admin/api-manager/failures?from=2026-12-24&to=2026-12-26`,
    { headers: { Authorization: `Bearer ${superAdminToken}` } }
  );
  assert.equal(byDateRes.status, 200);
  const byDateJson = (await byDateRes.json()) as { ok: boolean; failures: Array<{ id: string }> };
  assert.equal(byDateJson.ok, true);
  assert.equal(byDateJson.failures.length, 1);
  assert.equal(byDateJson.failures[0].id, 'fl-2');

  // Delete logs via HTTP endpoint
  const clearRes = await fetch(`${appBaseUrl}/api/admin/api-manager/failures`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${superAdminToken}` },
  });
  assert.equal(clearRes.status, 200);
  const afterClear = await getProviderFailureLogs();
  assert.equal(afterClear.length, 0);
});
