import assert from 'node:assert/strict';
import test from 'node:test';
import type { ApiManagerOverview, PubgApiProviderPublicConfig } from '../src/types/krypton.ts';
import {
  buildAdminSystemStatusReport,
  clearSystemStatusCache,
  defaultProbeHttp,
  type SystemStatusDeps,
} from './system-status.ts';

function buildFixtureApiManager(overrides?: {
  auraLastStatus?: 'untested' | 'ok' | 'degraded' | 'error';
  auraLastSuccessAt?: string | null;
  mvLastHttp?: number | null;
  mvAccessPolicy?: 'allowed' | 'blocked_cloudflare_403' | 'robots_restricted' | 'unknown';
  nexffHealth?: 'untested' | 'ok' | 'error';
  nexffLookup?: 'untested' | 'ok' | 'timeout' | 'error';
}): ApiManagerOverview {
  return {
    activeProviderId: 'auraffx-primary',
    fallbackProviderId: null,
    providers: [
      {
        id: 'auraffx-primary',
        providerType: 'custom_json',
        name: 'AuraFFX (Primary Provider)',
        baseUrl: 'https://auraffxservice.vercel.app',
        endpoint: '/api/player',
        status: 'active',
        enabled: true,
        httpMethod: 'GET',
        authType: 'none',
        headers: {},
        requestParams: { uidParam: 'uid' },
        responseMapping: { nicknamePath: 'nickname' },
        hasApiKey: false,
        userAgent: 'KRYPTON-FF',
        supportedRegions: ['ME'],
        timeoutMs: 8000,
        cacheTtlSeconds: 60,
        rateLimitPerMinute: 60,
        lastStatus: overrides?.auraLastStatus ?? 'untested',
        lastError: null,
        lastTestedAt: null,
        lastSuccessAt: overrides?.auraLastSuccessAt ?? null,
        capabilities: ['profile'],
      },
    ],
    supplementaryMobileVerso: {
      id: 'mobileverso-supplementary',
      installed: true,
      enabled: true,
      name: 'MobileVerso Supplementary Provider',
      baseUrl: 'https://mobileverso.com.br',
      playerPathTemplate: '/en/freefire/player/{uid}',
      timeoutMs: 8000,
      cacheTtlSeconds: 180,
      lastStatus: 'error',
      accessPolicyStatus: overrides?.mvAccessPolicy ?? 'blocked_cloudflare_403',
      lastError: 'HTTP 403 Forbidden (Cloudflare)',
      lastTestedAt: '2026-12-18T10:00:00.000Z',
      lastSuccessAt: null,
      lastSyncAt: null,
      lastHttpStatus: overrides?.mvLastHttp ?? 403,
      lastContentType: 'text/html',
      lastDiagnosticDetail: 'Cloudflare challenge',
      requestsTotal: 2,
      errorsTotal: 2,
      successCount: 0,
      failedCount: 2,
      lastLatencyMs: 210,
      avgLatencyMs: 210,
      updatedAt: '2026-12-18T10:00:00.000Z',
    },
    supplementaryNexff: {
      id: 'nexff-supplementary',
      installed: true,
      enabled: true,
      name: 'NexFF Supplementary Enrichment',
      baseUrl: 'https://nexff.vercel.app',
      endpoint: '/api/freefire/get',
      bannerEndpoint: '/api/banner',
      healthEndpoint: '/api/health',
      timeoutMs: 10000,
      cacheTtlSeconds: 180,
      lastStatus: 'degraded',
      healthStatus: overrides?.nexffHealth ?? 'ok',
      lookupStatus: overrides?.nexffLookup ?? 'timeout',
      lastError: 'HTTP 504 timeout',
      lastTestedAt: '2026-12-18T10:00:00.000Z',
      lastSuccessAt: null,
      lastHttpStatus: 504,
      lastContentType: null,
      lastDiagnosticDetail: null,
      requestsTotal: 2,
      errorsTotal: 2,
      successCount: 0,
      failedCount: 2,
      lastLatencyMs: 10000,
      avgLatencyMs: 10000,
      updatedAt: '2026-12-18T10:00:00.000Z',
    },
    changeLogs: [],
    encryptionConfigured: true,
    encryptionSource: 'provider_env',
  };
}

function baseDeps(overrides?: Partial<SystemStatusDeps>): SystemStatusDeps {
  const pubg: PubgApiProviderPublicConfig | null = null;
  return {
    getApiManagerOverview: async () => buildFixtureApiManager(),
    getActivePubgProvider: async () => pubg,
    isFreeFireConfigured: async () => true,
    isPubgConfigured: async () => false,
    isSupabaseConfigured: () => false,
    checkDatabase: async () => ({
      connected: true,
      latencyMs: 1,
      reason: null,
      label: 'local-store',
    }),
    probeHttp: async () => ({ ok: true, httpStatus: 200, latencyMs: 120, reason: null }),
    nowMs: () => Date.parse('2026-12-18T10:05:00.000Z'),
    getUptimeSeconds: () => 300,
    ...overrides,
  };
}

test('AuraFFX shows ONLINE from recent successful check even when lastStatus is untested', async () => {
  clearSystemStatusCache();
  const report = await buildAdminSystemStatusReport(
    baseDeps({
      lastSuccessfulAuraCheckAt: '2026-12-18T10:02:00.000Z',
    }),
    { live: false, bypassCache: true }
  );
  assert.equal(report.primaryProvider.status, 'ONLINE');
  assert.equal(report.overallPrimaryState, 'ONLINE');
  assert.equal(report.primaryProvider.lastConnectedAt, '2026-12-18T10:02:00.000Z');
});

test('NexFF and MobileVerso failures never downgrade AuraFFX from ONLINE', async () => {
  clearSystemStatusCache();
  const report = await buildAdminSystemStatusReport(
    baseDeps({
      probeHttp: async (url) => {
        if (url.includes('auraffxservice')) {
          return { ok: true, httpStatus: 200, latencyMs: 215, reason: null };
        }
        if (url.includes('mobileverso')) {
          return { ok: false, httpStatus: 403, latencyMs: 180, reason: 'Blocked (HTTP 403)' };
        }
        if (url.includes('nexff') && url.includes('/api/health')) {
          return { ok: true, httpStatus: 200, latencyMs: 95, reason: null };
        }
        return { ok: false, httpStatus: 504, latencyMs: 4500, reason: 'Timed out after 4500ms' };
      },
    }),
    { live: true, bypassCache: true }
  );

  assert.equal(report.primaryProvider.status, 'ONLINE');
  assert.equal(report.overallPrimaryState, 'ONLINE');
  assert.equal(report.primaryProvider.latencyMs, 215);

  const mv = report.supplementaryProviders.find((p) => p.id === 'mobileverso');
  assert.ok(mv);
  assert.equal(mv.status, 'OFFLINE');
  assert.equal(mv.lookupStatus, 'blocked');
  assert.equal(mv.httpStatus, 403);

  const nexff = report.supplementaryProviders.find((p) => p.id === 'nexff');
  assert.ok(nexff);
  // Health 200 OK MUST NOT declare NexFF ONLINE when Lookup times out (504)
  assert.equal(nexff.status, 'DEGRADED');
  assert.equal(nexff.healthStatus, 'ok');
  assert.equal(nexff.lookupStatus, 'timeout');
});

test('AuraFFX honestly reports OFFLINE on hard live probe failure (never fakes ONLINE)', async () => {
  clearSystemStatusCache();
  const report = await buildAdminSystemStatusReport(
    baseDeps({
      probeHttp: async (url) => {
        if (url.includes('auraffxservice')) {
          return { ok: false, httpStatus: 500, latencyMs: 320, reason: 'HTTP 500' };
        }
        return { ok: false, httpStatus: 503, latencyMs: 200, reason: 'HTTP 503' };
      },
    }),
    { live: true, bypassCache: true }
  );

  assert.equal(report.primaryProvider.status, 'OFFLINE');
  assert.equal(report.overallPrimaryState, 'OFFLINE');
  assert.equal(report.primaryProvider.httpStatus, 500);
});

test('Database outage reports OFFLINE independently without breaking report structure', async () => {
  clearSystemStatusCache();
  const report = await buildAdminSystemStatusReport(
    baseDeps({
      checkDatabase: async () => ({
        connected: false,
        latencyMs: null,
        reason: 'Connection refused',
        label: 'supabase',
      }),
      lastSuccessfulAuraCheckAt: '2026-12-18T10:03:00.000Z',
    }),
    { live: false, bypassCache: true }
  );

  assert.equal(report.database.status, 'OFFLINE');
  assert.equal(report.database.reason, 'Connection refused');
  assert.equal(report.primaryProvider.status, 'ONLINE');
});

test('Auth-free status uses CHECKING instead of false OFFLINE when AuraFFX is configured but untested', async () => {
  clearSystemStatusCache();
  const report = await buildAdminSystemStatusReport(
    baseDeps({
      lastSuccessfulAuraCheckAt: null,
    }),
    { live: false, bypassCache: true }
  );

  assert.equal(report.primaryProvider.status, 'CHECKING');
});

test('defaultProbeHttp with expectJson rejects HTTP 200 HTML and malformed JSON, accepts valid JSON object', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      new Response('<html><body>Maintenance</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    const htmlRes = await defaultProbeHttp('https://example.invalid/api', { expectJson: true });
    assert.equal(htmlRes.ok, false);
    assert.equal(htmlRes.httpStatus, 200);
    assert.match(htmlRes.reason || '', /non-JSON/i);

    globalThis.fetch = async () =>
      new Response('{not-valid-json', {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    const badJsonRes = await defaultProbeHttp('https://example.invalid/api', { expectJson: true });
    assert.equal(badJsonRes.ok, false);
    assert.equal(badJsonRes.httpStatus, 200);
    assert.match(badJsonRes.reason || '', /malformed JSON/i);

    globalThis.fetch = async () =>
      new Response(JSON.stringify({ ok: true, uid: '608823917' }), {
        status: 200,
        headers: { 'content-type': 'application/json; charset=utf-8' },
      });
    const okRes = await defaultProbeHttp('https://example.invalid/api', { expectJson: true });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.httpStatus, 200);
    assert.equal(okRes.reason, null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

