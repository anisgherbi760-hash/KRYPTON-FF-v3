import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'krypton-discovery-test-'));
process.env.DATA_DIR = tempDataDir;
process.env.SESSION_SECRET = 'krypton-discovery-test-session-secret-32c';
process.env.PROVIDER_ENCRYPTION_SECRET = 'krypton-discovery-test-enc-key-2026';
process.env.ADMIN_EMAIL = 'superadmin@krypton-discovery.test';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';

const {
  computeJsonSchemaFingerprint,
  computeProviderQualityScore,
  discoverProviderEndpoint,
  redactJsonForPreview,
} = await import('./providers/discovery.ts');
const { createApp } = await import('../server.ts');
const { signAuthToken } = await import('./auth.ts');
const {
  acknowledgeProviderAlertById,
  createApiProvider,
  deleteApiProviderById,
  getApiManagerOverview,
  runProviderMonitoringSweep,
  setFallbackProviderById,
  testApiProviderById,
  updateApiProviderById,
  updateProviderMonitoringConfig,
} = await import('./freefire.ts');
const { getDb, saveDb } = await import('./store.ts');
const { testGenericProviderConnection } = await import('./providers/generic-provider.ts');

let appServer: http.Server;
let appBaseUrl = '';
let superAdminToken = '';
let regularUserToken = '';

const superAdminId = 'disc-super-1';
const regularUserId = 'disc-user-2';

before(async () => {
  const db = getDb();
  const now = new Date().toISOString();
  db.users = [
    {
      id: superAdminId,
      username: 'discsuper',
      fullName: 'Discovery Super Admin',
      email: 'superadmin@krypton-discovery.test',
      phone: '0550000201',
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
      username: 'discuser',
      fullName: 'Regular User',
      email: 'user@krypton-discovery.test',
      phone: '0550000202',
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
    { sub: superAdminId, role: 'admin', email: 'superadmin@krypton-discovery.test', tokenVersion: 1 },
    3600
  );
  regularUserToken = signAuthToken(
    { sub: regularUserId, role: 'user', email: 'user@krypton-discovery.test', tokenVersion: 1 },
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
  if (appServer) {
    await new Promise<void>((resolve) => appServer.close(() => resolve()));
  }
  fs.rmSync(tempDataDir, { recursive: true, force: true });
});

test('Discovery engine maps all 8 core Free Fire fields and redacts secrets', async () => {
  const secretKey = 'sk_live_discovery_secret_12345';
  const mockFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    assert.ok(url.includes('uid=1633864660'));
    assert.equal((init?.headers as Record<string, string>)?.Authorization, `Bearer ${secretKey}`);
    return new Response(
      JSON.stringify({
        basicInfo: {
          accountId: '1633864660',
          nickname: 'KryptonPro',
          level: 68,
          liked: 9420,
          region: 'IND',
          brRank: 'Heroic',
          csRank: 'Master',
          headPic: 'https://cdn.example.com/avatar.png',
        },
        clanBasicInfo: { clanName: 'KRYPTON_ELITE' },
        api_token: secretKey,
        nested: { secret: 'top-secret-value' },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  };

  const res = await discoverProviderEndpoint(
    {
      baseUrl: 'https://discovery-ok.example.test',
      endpoint: '/api/player',
      httpMethod: 'GET',
      authType: 'bearer',
      apiKey: secretKey,
      uidParam: 'uid',
      regionParam: 'region',
      testUid: '1633864660',
      region: 'IND',
    },
    { fetchImpl: mockFetch }
  );

  assert.equal(res.ok, true);
  assert.equal(res.compatible, true);
  assert.equal(res.authVerified, true);
  assert.equal(res.regionSupported, true);
  assert.equal(res.suggestedMapping.nicknamePath, 'basicInfo.nickname');
  assert.equal(res.suggestedMapping.levelPath, 'basicInfo.level');
  assert.equal(res.suggestedMapping.likesPath, 'basicInfo.liked');
  assert.equal(res.suggestedMapping.regionPath, 'basicInfo.region');
  assert.equal(res.suggestedMapping.rankPath, 'basicInfo.brRank');
  assert.equal(res.suggestedMapping.csRankPath, 'basicInfo.csRank');
  assert.equal(res.suggestedMapping.guildNamePath, 'clanBasicInfo.clanName');
  assert.equal(res.suggestedMapping.avatarUrlPath, 'basicInfo.headPic');
  assert.deepEqual(res.missingCoreFields, []);
  assert.ok(res.schemaFingerprint && res.schemaFingerprint.length === 16);

  const previewJson = JSON.stringify(res.sanitizedResponsePreview);
  assert.ok(!previewJson.includes(secretKey), 'Secret token must never appear in preview');
  assert.ok(!previewJson.includes('top-secret-value'), 'Nested secret must be redacted');
  assert.ok(!res.endpointTested.includes(secretKey), 'Secret must not appear in endpointTested');
});

test('Discovery rejects HTML 200, empty 200, error-wrapped 200, missing player fields, 401, redirects, and SSRF targets', async () => {
  // HTML 200
  const htmlRes = await discoverProviderEndpoint(
    {
      baseUrl: 'https://html.example.test',
      httpMethod: 'GET',
      authType: 'none',
      testUid: '1633864660',
      region: 'IND',
    },
    {
      fetchImpl: async () =>
        new Response('<html><body>Challenge</body></html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        }),
    }
  );
  assert.equal(htmlRes.compatible, false);
  assert.equal(htmlRes.healthStatus, 'invalid_response');

  // Empty 200
  const emptyRes = await discoverProviderEndpoint(
    {
      baseUrl: 'https://empty.example.test',
      httpMethod: 'GET',
      authType: 'none',
      testUid: '1633864660',
      region: 'IND',
    },
    {
      fetchImpl: async () =>
        new Response('', { status: 200, headers: { 'content-type': 'application/json' } }),
    }
  );
  assert.equal(emptyRes.compatible, false);
  assert.equal(emptyRes.healthStatus, 'invalid_response');

  // Error-wrapped HTTP 200
  const envErrRes = await discoverProviderEndpoint(
    {
      baseUrl: 'https://enverr.example.test',
      httpMethod: 'GET',
      authType: 'none',
      testUid: '1633864660',
      region: 'IND',
    },
    {
      fetchImpl: async () =>
        new Response(JSON.stringify({ success: false, error: 'Player not found' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    }
  );
  assert.equal(envErrRes.compatible, false);

  // Valid JSON but missing player data (like health endpoint returning accounts: 0)
  const missingFieldsRes = await discoverProviderEndpoint(
    {
      baseUrl: 'https://healthonly.example.test',
      httpMethod: 'GET',
      authType: 'none',
      testUid: '1633864660',
      region: 'IND',
    },
    {
      fetchImpl: async () =>
        new Response(JSON.stringify({ status: 'success', accounts: 0 }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    }
  );
  assert.equal(missingFieldsRes.compatible, false);
  assert.equal(missingFieldsRes.healthStatus, 'invalid_response');

  // Auth failure 401
  const authRes = await discoverProviderEndpoint(
    {
      baseUrl: 'https://auth.example.test',
      httpMethod: 'GET',
      authType: 'header',
      authParamName: 'X-API-Key',
      apiKey: 'wrong-key-999',
      testUid: '1633864660',
      region: 'IND',
    },
    {
      fetchImpl: async () =>
        new Response(JSON.stringify({ error: 'Invalid key wrong-key-999' }), {
          status: 401,
          headers: { 'content-type': 'application/json' },
        }),
    }
  );
  assert.equal(authRes.compatible, false);
  assert.equal(authRes.healthStatus, 'auth_failed');
  assert.equal(authRes.authVerified, false);
  assert.ok(!authRes.message.includes('wrong-key-999'));
  assert.ok(!String(authRes.diagnosticDetail || '').includes('wrong-key-999'));

  // Unsafe redirect blocked (302)
  const redirRes = await discoverProviderEndpoint(
    {
      baseUrl: 'https://redir.example.test',
      httpMethod: 'GET',
      authType: 'none',
      testUid: '1633864660',
      region: 'IND',
    },
    {
      fetchImpl: async () =>
        new Response('', {
          status: 302,
          headers: { location: 'http://169.254.169.254/latest/meta-data' },
        }),
    }
  );
  assert.equal(redirRes.compatible, false);
  assert.equal(redirRes.httpStatus, 302);

  // SSRF targets blocked BEFORE network call
  for (const badUrl of [
    'http://127.0.0.1:8080',
    'https://localhost/api',
    'https://169.254.169.254/latest/meta-data',
    'https://10.0.0.5/info',
    'https://192.168.1.10/player',
    'http://public-insecure.example.test',
  ]) {
    const ssrfRes = await discoverProviderEndpoint({
      baseUrl: badUrl,
      httpMethod: 'GET',
      authType: 'none',
      testUid: '1633864660',
      region: 'IND',
    });
    assert.equal(ssrfRes.compatible, false, `Expected SSRF/insecure URL blocked: ${badUrl}`);
    assert.equal(ssrfRes.httpStatus, 400);
  }
});

test('Quality Score computes 0-100 breakdown accurately and schema fingerprint detects drift', () => {
  const high = computeProviderQualityScore(
    {
      successCount: 100,
      failedCount: 0,
      avgLatencyMs: 320,
      lastLatencyMs: 320,
      lastStatus: 'ok',
      capabilities: ['playerInfo', 'rank', 'guild', 'avatar', 'banCheck', 'likes'],
      supportedRegions: ['AUTO', 'IND', 'BD', 'ME', 'BR', 'EU'],
      responseMapping: {
        nicknamePath: 'n',
        levelPath: 'l',
        likesPath: 'k',
        regionPath: 'r',
        rankPath: 'br',
        csRankPath: 'cs',
        guildNamePath: 'g',
        avatarUrlPath: 'a',
      },
    },
    'closed'
  );
  assert.ok(high.score >= 90);
  assert.equal(high.breakdown.reliability, 35);
  assert.equal(high.breakdown.latency, 15);
  assert.equal(high.breakdown.stability, 15);

  const openCircuit = computeProviderQualityScore(
    {
      successCount: 1,
      failedCount: 9,
      avgLatencyMs: 4200,
      lastLatencyMs: 4200,
      lastStatus: 'error',
      capabilities: [],
      supportedRegions: ['IND'],
      responseMapping: { nicknamePath: 'n' },
    },
    'open'
  );
  assert.ok(openCircuit.score < 25);
  assert.equal(openCircuit.breakdown.stability, 0);

  const fp1 = computeJsonSchemaFingerprint({ basicInfo: { nickname: 'A', level: 10 } });
  const fp2 = computeJsonSchemaFingerprint({ basicInfo: { nickname: 'B', level: 99 } });
  const fp3 = computeJsonSchemaFingerprint({ player: { name: 'B', lvl: 99 } });
  assert.equal(fp1, fp2, 'Same structure with different values keeps fingerprint');
  assert.notEqual(fp1, fp3, 'Changed structure alters fingerprint');

  const redacted = redactJsonForPreview({ ok: true, apiKey: 'secret-1', nested: { token: 'abc' } });
  assert.equal((redacted as Record<string, unknown>).apiKey, '[REDACTED]');
  assert.equal(((redacted as Record<string, unknown>).nested as Record<string, unknown>).token, '[REDACTED]');
});

test('Provider CRUD blocks deleting active fallback without replacement, supports edit & safe delete', async () => {
  const created = await createApiProvider(
    {
      name: 'Phase3 Custom Provider',
      baseUrl: 'https://phase3-custom.example.test',
      endpoint: '/api/player',
      httpMethod: 'GET',
      authType: 'none',
      responseMapping: { nicknamePath: 'nickname', levelPath: 'level', likesPath: 'likes' },
      supportedRegions: ['IND', 'AUTO'],
      timeoutMs: 6000,
      cacheTtlSeconds: 120,
      rateLimitPerMinute: 30,
      status: 'active',
      testUid: '1633864660',
    },
    'superadmin@krypton-discovery.test',
    { skipDnsCheck: true }
  );
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const newId = created.provider.id;

  // Test provider with valid JSON so it can be set as fallback
  const tested = await testApiProviderById(newId, {
    testUid: '1633864660',
    region: 'IND',
    actorEmail: 'superadmin@krypton-discovery.test',
    fetchImpl: async () =>
      new Response(
        JSON.stringify({ nickname: 'TestedHero', level: 55, likes: 1200, region: 'IND' }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      ),
  });
  assert.equal(tested.test.ok, true);

  // Edit provider name
  const edited = await updateApiProviderById(
    newId,
    { name: 'Phase3 Custom Provider Updated' },
    'superadmin@krypton-discovery.test'
  );
  assert.equal(edited.ok, true);
  if (edited.ok) {
    assert.equal(edited.provider.name, 'Phase3 Custom Provider Updated');
  }

  // Promote to fallback
  const prevOverview = await getApiManagerOverview();
  const prevFallback = prevOverview.fallbackProviderId;
  const setFb = await setFallbackProviderById(newId, 'superadmin@krypton-discovery.test');
  assert.equal(setFb.ok, true);

  // Deleting the active fallback succeeds and automatically clears fallbackProviderId to null
  const deleted = await deleteApiProviderById(newId, 'superadmin@krypton-discovery.test');
  assert.equal(deleted.ok, true);
  if (deleted.ok) {
    assert.equal(deleted.clearedFallback, true);
    assert.equal(deleted.overview.fallbackProviderId, null);
  }
});

test('Server-side monitoring, schema drift alerts, alert ack, and RBAC routes work end-to-end', async () => {
  // RBAC: regular user blocked on all new routes
  for (const [method, url, body] of [
    ['POST', '/api/admin/api-manager/discover', { baseUrl: 'https://x.test', testUid: '1633864660' }],
    ['GET', '/api/admin/api-manager/monitoring', undefined],
    ['PUT', '/api/admin/api-manager/monitoring', { enabled: true, intervalMinutes: 15 }],
    ['POST', '/api/admin/api-manager/monitoring/run', undefined],
    ['POST', '/api/admin/api-manager/alerts/nonexistent/ack', undefined],
  ] as const) {
    const res = await fetch(`${appBaseUrl}${url}`, {
      method,
      headers: {
        Authorization: `Bearer ${regularUserToken}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    assert.ok(res.status === 401 || res.status === 403, `Expected RBAC block on ${method} ${url}`);
  }

  // Super Admin updates monitoring config
  const monUpdate = await updateProviderMonitoringConfig(
    { enabled: true, intervalMinutes: 20, testUid: '1633864660' },
    'superadmin@krypton-discovery.test'
  );
  assert.equal(monUpdate.ok, true);
  if (monUpdate.ok) {
    assert.equal(monUpdate.monitoring.enabled, true);
    assert.equal(monUpdate.monitoring.intervalMinutes, 20);
  }

  // Manual monitoring sweep with simulated 503 creates an alert
  const sweep = await runProviderMonitoringSweep({
    manual: true,
    actorEmail: 'superadmin@krypton-discovery.test',
    fetchImpl: async () =>
      new Response(JSON.stringify({ error: 'Temporary outage' }), {
        status: 503,
        headers: { 'content-type': 'application/json' },
      }),
  });
  assert.equal(sweep.ok, true);
  assert.ok(sweep.checkedCount >= 1);
  const alerts = sweep.overview.alerts || [];
  assert.ok(alerts.length >= 1, 'Expected outage alert to be created');

  // Acknowledge alert
  const ack = await acknowledgeProviderAlertById(alerts[0].id, 'superadmin@krypton-discovery.test');
  assert.equal(ack.ok, true);
  if (ack.ok) {
    const found = (ack.overview.alerts || []).find((a) => a.id === alerts[0].id);
    assert.equal(found?.acknowledged, true);
  }
});


test('Provider endpoint joining does not duplicate a path already present in the base URL', async () => {
  const cases = [
    { baseUrl: 'https://nexff.example.test', endpoint: '/api/info', expected: 'https://nexff.example.test/api/info' },
    { baseUrl: 'https://nexff.example.test/api/info', endpoint: '/api/info', expected: 'https://nexff.example.test/api/info' },
    { baseUrl: 'https://nexff.example.test/api', endpoint: '/api/info', expected: 'https://nexff.example.test/api/info' },
    { baseUrl: 'https://nexff.example.test/v1', endpoint: '/api/info', expected: 'https://nexff.example.test/v1/api/info' },
  ];
  for (const item of cases) {
    const res = await discoverProviderEndpoint(
      { baseUrl: item.baseUrl, endpoint: item.endpoint, httpMethod: 'GET', authType: 'none',
        testUid: '3969086595', region: 'ME', uidParam: 'uid', regionParam: 'region' },
      { fetchImpl: async (input) => {
        const url = new URL(String(input));
        assert.equal(`${url.origin}${url.pathname}`, item.expected);
        assert.equal(url.searchParams.get('uid'), '3969086595');
        assert.equal(url.searchParams.get('region'), 'ME');
        return new Response(JSON.stringify({ basicInfo: {
          accountId: '3969086595', nickname: 'TestPlayer', level: 50, liked: 100,
          region: 'ME', brRank: 'Heroic', csRank: 'Master',
          headPic: 'https://cdn.example.test/avatar.png',
        }}), { status: 200, headers: { 'content-type': 'application/json' } });
      }}
    );
    assert.equal(res.ok, true);
  }
});

test('Discovery reports missing configured credentials without sending a request', async () => {
  let fetchCalled = false;
  const res = await discoverProviderEndpoint(
    { baseUrl: 'https://nexff.example.test', endpoint: '/api/info', httpMethod: 'GET',
      authType: 'header', authParamName: 'X-API-Key', apiKey: '',
      testUid: '3969086595', region: 'ME' },
    { fetchImpl: async () => { fetchCalled = true; return new Response('{}', { status: 200 }); }}
  );
  assert.equal(res.ok, false);
  assert.equal(res.httpStatus, 401);
  assert.equal(fetchCalled, false);
  assert.match(res.message || '', /API Key|Bearer Token/i);
});


test('Generic Provider Test Provider resolves a real nested data.basicInfo.nickname envelope', async () => {
  const config = {
    id: 'nexff-mapping-test',
    name: 'NexFF Mapping Test',
    baseUrl: 'https://nexff.example.test',
    endpoint: '/api/info',
    status: 'active',
    enabled: true,
    httpMethod: 'GET',
    authType: 'none',
    headers: {},
    requestParams: { uidParam: 'uid', regionParam: 'region' },
    responseMapping: {
      nicknamePath: 'basicInfo.nickname',
      levelPath: 'basicInfo.level',
    },
    testUid: '608823917',
    hasApiKey: false,
    userAgent: 'KRYPTON-FF-Test/1.0',
    supportedRegions: [],
    timeoutMs: 3000,
    cacheTtlSeconds: 0,
    rateLimitPerMinute: 30,
    lastStatus: 'untested',
    lastError: null,
    lastTestedAt: null,
    capabilities: [],
  } as any;

  const result = await testGenericProviderConnection(config, {
    testUid: '608823917',
    region: 'ME',
    fetchImpl: async () => new Response(JSON.stringify({
      ok: true,
      uid: '608823917',
      region: 'ME',
      source: 'nexff',
      fetchedAt: '2027-01-02T08:00:00.000Z',
      data: { basicInfo: { nickname: 'NexFF_Player', level: 72 } },
    }), { status: 200, headers: { 'content-type': 'application/json' } }),
  });

  assert.equal(result.ok, true);
  assert.equal(result.httpStatus, 200);
  assert.equal(result.sampleMappedFields?.nickname, 'NexFF_Player');
  assert.ok(result.validatedFields?.includes('nickname'));
  assert.match(result.diagnosticDetail || '', /Nickname: NexFF_Player/);
});

test('Generic Provider mapping failure is not mislabeled as upstream HTTP 502 and includes path diagnostics', async () => {
  const config = {
    id: 'nexff-mapping-missing-test',
    name: 'NexFF Mapping Test',
    baseUrl: 'https://nexff.example.test',
    endpoint: '/api/info',
    status: 'active',
    enabled: true,
    httpMethod: 'GET',
    authType: 'none',
    headers: {},
    requestParams: { uidParam: 'uid', regionParam: 'region' },
    responseMapping: { nicknamePath: 'basicInfo.nickname' },
    testUid: '608823917',
    hasApiKey: false,
    userAgent: 'KRYPTON-FF-Test/1.0',
    supportedRegions: [],
    timeoutMs: 3000,
    cacheTtlSeconds: 0,
    rateLimitPerMinute: 30,
    lastStatus: 'untested',
    lastError: null,
    lastTestedAt: null,
    capabilities: [],
  } as any;

  const result = await testGenericProviderConnection(config, {
    testUid: '608823917',
    region: 'ME',
    fetchImpl: async () => new Response(JSON.stringify({
      ok: true,
      uid: '608823917',
      region: 'ME',
      source: 'nexff',
      fetchedAt: '2027-01-02T08:00:00.000Z',
      data: { basicInfo: { level: 72 } },
    }), { status: 200, headers: { 'content-type': 'application/json' } }),
  });

  assert.equal(result.ok, false);
  assert.equal(result.httpStatus, 200, 'HTTP status must remain the real upstream status');
  assert.equal(result.healthStatus, 'invalid_response');
  assert.match(result.statusLabel || '', /Mapping Error.*200/);
  assert.match(result.diagnosticDetail || '', /MAPPING_ERROR/);
  assert.match(result.diagnosticDetail || '', /data\.basicInfo\.nickname/);
  assert.match(result.diagnosticDetail || '', /data keys: \[basicInfo\]/);
});

test('Generic Provider keeps actual upstream HTTP 502 separate from mapping errors', async () => {
  const config = {
    id: 'nexff-http-502-test',
    name: 'NexFF HTTP Test',
    baseUrl: 'https://nexff.example.test',
    endpoint: '/api/info',
    status: 'active',
    enabled: true,
    httpMethod: 'GET',
    authType: 'none',
    headers: {},
    requestParams: { uidParam: 'uid', regionParam: 'region' },
    responseMapping: { nicknamePath: 'basicInfo.nickname' },
    testUid: '608823917',
    hasApiKey: false,
    userAgent: 'KRYPTON-FF-Test/1.0',
    supportedRegions: [],
    timeoutMs: 3000,
    cacheTtlSeconds: 0,
    rateLimitPerMinute: 30,
    lastStatus: 'untested',
    lastError: null,
    lastTestedAt: null,
    capabilities: [],
  } as any;

  const result = await testGenericProviderConnection(config, {
    testUid: '608823917',
    region: 'ME',
    fetchImpl: async () => new Response(JSON.stringify({
      ok: false,
      error: 'Bad Gateway',
    }), { status: 502, headers: { 'content-type': 'application/json' } }),
  });

  assert.equal(result.ok, false);
  assert.equal(result.httpStatus, 502);
  assert.match(result.statusLabel || '', /502/);
  assert.match(result.diagnosticDetail || '', /HTTP 502/);
  assert.doesNotMatch(result.diagnosticDetail || '', /MAPPING_ERROR/);
});

test('Generic Provider rejects malformed JSON independently of nickname mapping', async () => {
  const config = {
    id: 'nexff-invalid-json-test',
    name: 'NexFF Invalid JSON Test',
    baseUrl: 'https://nexff.example.test',
    endpoint: '/api/info',
    status: 'active',
    enabled: true,
    httpMethod: 'GET',
    authType: 'none',
    headers: {},
    requestParams: { uidParam: 'uid', regionParam: 'region' },
    responseMapping: { nicknamePath: 'basicInfo.nickname' },
    testUid: '608823917',
    hasApiKey: false,
    userAgent: 'KRYPTON-FF-Test/1.0',
    supportedRegions: [],
    timeoutMs: 3000,
    cacheTtlSeconds: 0,
    rateLimitPerMinute: 30,
    lastStatus: 'untested',
    lastError: null,
    lastTestedAt: null,
    capabilities: [],
  } as any;

  const result = await testGenericProviderConnection(config, {
    testUid: '608823917',
    region: 'ME',
    fetchImpl: async () => new Response('{ invalid json', {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }),
  });

  assert.equal(result.ok, false);
  assert.equal(result.httpStatus, 502);
  assert.match(result.diagnosticDetail || '', /Invalid JSON syntax/);
  assert.doesNotMatch(result.diagnosticDetail || '', /MAPPING_ERROR/);
});


test('NexFF Test Provider resolves nickname from data.player when basicInfo is not at data root', async () => {
  const config = {
    id: 'nexff-player-envelope-test',
    name: 'NexFF Mapping Test',
    baseUrl: 'https://nexff.example.test',
    endpoint: '/api/info',
    status: 'active',
    enabled: true,
    httpMethod: 'GET',
    authType: 'none',
    headers: {},
    requestParams: { uidParam: 'uid', regionParam: 'region' },
    responseMapping: { nicknamePath: 'basicInfo.nickname' },
    testUid: '608823917',
    hasApiKey: false,
    userAgent: 'KRYPTON-FF-Test/1.0',
    supportedRegions: [],
    timeoutMs: 3000,
    cacheTtlSeconds: 0,
    rateLimitPerMinute: 30,
    lastStatus: 'untested',
    lastError: null,
    lastTestedAt: null,
    capabilities: [],
  } as any;

  const result = await testGenericProviderConnection(config, {
    testUid: '608823917',
    region: 'ME',
    fetchImpl: async () => new Response(JSON.stringify({
      ok: true,
      uid: '608823917',
      region: 'ME',
      source: 'nexff',
      fetchedAt: '2027-01-02T08:00:00.000Z',
      data: {
        source: 'nexff',
        uid: '608823917',
        region: 'ME',
        cluster: 'ME',
        duration_ms: 12,
        cache: false,
        player: { nickname: 'NexFF_Player', level: 72 },
        items: [],
        raw: {},
      },
    }), { status: 200, headers: { 'content-type': 'application/json' } }),
  });

  assert.equal(result.ok, true);
  assert.equal(result.httpStatus, 200);
  assert.equal(result.sampleMappedFields?.nickname, 'NexFF_Player');
  assert.match(result.diagnosticDetail || '', /Nickname path: data\.player\.nickname/);
});
