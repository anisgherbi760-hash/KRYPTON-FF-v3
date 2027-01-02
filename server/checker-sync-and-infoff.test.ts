import assert from 'node:assert/strict';
import test from 'node:test';
import {
  INFOFF_PROVIDER_ID,
  getInfoFfProviderPreset,
  ALLOWED_FF_PROVIDER_IDS,
  REMOVED_LEGACY_FF_PROVIDER_IDS,
} from './providers/external-presets.ts';
import {
  clearInfoFfCache,
  lookupInfoFfAccount,
  normalizeInfoFfResponse,
  testInfoFfConnection,
} from './providers/infoff-provider.ts';
import {
  aggregateFreeFireProviders,
  resolveFieldConflicts,
} from './provider-aggregation.service.ts';
import {
  isStaleRequest,
  mapStageToMinPercent,
  streamAccountCheck,
} from '../src/lib/checkStream.ts';
import {
  createDefaultProvidersRegistry,
  normalizeStoredProviderConfig,
  type StoredApiProviderConfig,
} from './store.ts';
import { lookupFreeFireAccount, resetActiveProviderConfig, clearProviderCache } from './freefire.ts';

function makeInfoFfCfg(overrides: Partial<StoredApiProviderConfig> = {}): StoredApiProviderConfig {
  return normalizeStoredProviderConfig({
    ...getInfoFfProviderPreset(),
    baseUrl: 'https://infoff-verified.example.com',
    endpoint: '/api/info',
    enabled: true,
    status: 'active',
    ...overrides,
  });
}

test('1. InfoFF preset is disabled by default, never hardcoded primary, and Free Fire Community stays excluded', () => {
  const preset = getInfoFfProviderPreset();
  assert.equal(preset.id, INFOFF_PROVIDER_ID);
  assert.equal(preset.enabled, false);
  assert.equal(preset.status, 'disabled');
  assert.equal(preset.isDefault, false);
  assert.equal(ALLOWED_FF_PROVIDER_IDS.has(INFOFF_PROVIDER_ID), true);
  assert.equal(REMOVED_LEGACY_FF_PROVIDER_IDS.has('freefire-community-api'), true);
  assert.equal(ALLOWED_FF_PROVIDER_IDS.has('freefire-community-api'), false);

  const reg = createDefaultProvidersRegistry();
  const seeded = reg.providers.find((p) => p.id === INFOFF_PROVIDER_ID);
  assert.ok(seeded);
  assert.equal(seeded.enabled, false);
  assert.equal(seeded.status, 'disabled');
  assert.notEqual(reg.activeProviderId, INFOFF_PROVIDER_ID);
});

test('2. InfoFF normalizes valid responses, handles missing fields without fabricating data, and omits AUTO region', async () => {
  clearInfoFfCache();
  let capturedUrl = '';
  const cfg = makeInfoFfCfg();

  const res = await lookupInfoFfAccount('123456789', 'AUTO', cfg, {
    bypassCache: true,
    fetchImpl: async (input) => {
      capturedUrl = typeof input === 'string' ? input : input.toString();
      return new Response(
        JSON.stringify({
          data: {
            basicInfo: {
              uid: '123456789',
              nickname: 'InfoFFReal',
              level: 62,
              likes: 9420,
              region: 'BR',
            },
            clanBasicInfo: {
              clanName: 'KRYPTON_BR',
              clanLevel: 5,
            },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    },
  });

  assert.equal(res.ok, true);
  const parsedUrl = new URL(capturedUrl);
  assert.equal(parsedUrl.searchParams.get('uid'), '123456789');
  assert.equal(parsedUrl.searchParams.get('region'), null, 'AUTO must not be assumed as ME');
  if (res.ok) {
    assert.equal(res.profile.nickname, 'InfoFFReal');
    assert.equal(res.profile.level, 62);
    assert.equal(res.profile.likes, 9420);
    assert.equal(res.profile.accountRegion, 'BR');
    assert.equal(res.profile.guildName, 'KRYPTON_BR');
    assert.equal(res.profile.brRank, undefined, 'Missing fields must stay undefined');
    assert.equal(res.profile.signature, undefined);
  }

  // Partial schema (missing likes/level) stays honest without fabrication
  const partial = normalizeInfoFfResponse(
    { player: { uid: '987654321', nickname: 'PartialUser' } },
    '987654321',
    'AUTO'
  );
  assert.equal(partial.ok, true);
  if (partial.ok) {
    assert.equal(partial.profile.nickname, 'PartialUser');
    assert.equal(partial.profile.level, null);
    assert.equal(partial.profile.likes, null);
    assert.equal(partial.profile.accountRegion, undefined);
  }
});

test('3. InfoFF rejects empty JSON, HTML responses, HTTP errors, HTTP (non-HTTPS), and timeouts', async () => {
  const cfg = makeInfoFfCfg();

  const emptyRes = await testInfoFfConnection(cfg, {
    testUid: '123456789',
    fetchImpl: async () =>
      new Response(JSON.stringify({ data: {} }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
  });
  assert.equal(emptyRes.ok, false);
  assert.equal(emptyRes.extractionStatus?.nickname.extracted, false);
  assert.equal(emptyRes.extractionStatus?.level.extracted, false);

  const htmlRes = await testInfoFfConnection(cfg, {
    testUid: '123456789',
    fetchImpl: async () =>
      new Response('<html><body>502 Bad Gateway</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      }),
  });
  assert.equal(htmlRes.ok, false);
  assert.equal(htmlRes.jsonParsingOk, false);

  const err503 = await lookupInfoFfAccount('123456789', 'IND', cfg, {
    bypassCache: true,
    fetchImpl: async () =>
      new Response(JSON.stringify({ error: 'down' }), {
        status: 503,
        headers: { 'content-type': 'application/json' },
      }),
  });
  assert.equal(err503.ok, false);
  if (!err503.ok) assert.equal(err503.httpStatus, 503);

  const timeoutRes = await lookupInfoFfAccount('123456789', 'IND', cfg, {
    bypassCache: true,
    fetchImpl: async () => {
      const e = new Error('Timed out');
      e.name = 'AbortError';
      throw e;
    },
  });
  assert.equal(timeoutRes.ok, false);
  if (!timeoutRes.ok) {
    assert.equal(timeoutRes.errorCode, 'TIMEOUT');
    assert.equal(timeoutRes.httpStatus, 504);
  }

  const insecure = await lookupInfoFfAccount(
    '123456789',
    'IND',
    makeInfoFfCfg({ baseUrl: 'http://insecure.example.com' }),
    { bypassCache: true }
  );
  assert.equal(insecure.ok, false);
});

test('4. Aggregation waits for all participating providers (or timeout) before returning final result and preserves valid sibling data', async () => {
  const events: string[] = [];
  const pFast = normalizeStoredProviderConfig({
    id: 'prov-fast',
    name: 'FastProvider',
    baseUrl: 'https://fast.example.com',
    endpoint: '/api/info',
    enabled: true,
    status: 'active',
    supportedRegions: ['AUTO', 'IND'],
    timeoutMs: 1000,
  });
  const pSlow = normalizeStoredProviderConfig({
    id: 'prov-slow',
    name: 'SlowProvider',
    baseUrl: 'https://slow.example.com',
    endpoint: '/api/info',
    enabled: true,
    status: 'active',
    supportedRegions: ['AUTO', 'IND'],
    timeoutMs: 1000,
  });
  const pFail = normalizeStoredProviderConfig({
    id: 'prov-fail',
    name: 'FailProvider',
    baseUrl: 'https://fail.example.com',
    endpoint: '/api/info',
    enabled: true,
    status: 'active',
    supportedRegions: ['AUTO', 'IND'],
    timeoutMs: 1000,
  });

  const resultPromise = aggregateFreeFireProviders({
    uid: '555666777',
    region: 'IND',
    providers: [pFast, pSlow, pFail],
    executeOne: async (prov) => {
      if (prov.id === 'prov-fast') {
        await new Promise((r) => setTimeout(r, 15));
        events.push('fast_done');
        return {
          ok: true,
          httpStatus: 200,
          latencyMs: 15,
          data: { uid: '555666777', nickname: 'SyncedHero', level: 70, likes: 12000, region: 'IND' },
        };
      }
      if (prov.id === 'prov-slow') {
        await new Promise((r) => setTimeout(r, 80));
        events.push('slow_done');
        return {
          ok: true,
          httpStatus: 200,
          latencyMs: 80,
          data: { uid: '555666777', guildName: 'SLOW_GUILD', brRank: 'Heroic' },
        };
      }
      events.push('fail_done');
      return {
        ok: false,
        errorCode: 'PROVIDER_UNAVAILABLE',
        httpStatus: 503,
        latencyMs: 10,
        error: 'Upstream down',
      };
    },
  });

  const res = await resultPromise;
  events.push('agg_returned');

  assert.equal(res.ok, true);
  assert.ok(events.indexOf('slow_done') < events.indexOf('agg_returned'), 'Final result must wait for slow sibling provider');
  assert.equal(res.profile?.nickname, 'SyncedHero');
  assert.equal(res.profile?.guildName, 'SLOW_GUILD');
  assert.equal(res.meta.providersSucceeded.length, 2);
  assert.equal(res.meta.providersFailed.length, 1);
});

test('5. resolveFieldConflicts prefers established level > 1 over default placeholder level === 1 on equal weight tie', () => {
  const res = resolveFieldConflicts('level', [
    {
      providerId: 'a',
      providerName: 'Provider A',
      value: 84,
      fetchedAt: '2027-01-01T00:00:01.000Z',
      reliabilityWeight: 1,
    },
    {
      providerId: 'b',
      providerName: 'Provider B',
      value: 1,
      fetchedAt: '2027-01-01T00:00:02.000Z',
      reliabilityWeight: 1,
    },
  ]);
  assert.equal(res.chosen.value, 84);
  assert.equal(res.chosen.providerId, 'a');
});

test('6. lookupFreeFireAccount emits real ordered progress stages without premature completion', async () => {
  clearProviderCache();
  await resetActiveProviderConfig();

  const stages: string[] = [];
  const res = await lookupFreeFireAccount('1633864660', 'IND', {
    bypassCache: true,
    retryCount: 0,
    onProgress: (stage) => {
      stages.push(stage);
    },
    fetchImpl: async (input) => {
      const u = new URL(typeof input === 'string' ? input : input.toString());
      if (u.hostname === 'auraffxserverinfocheckerapi.onrender.com') {
        return new Response(
          JSON.stringify({
            uid: '1633864660',
            name: 'StagePlayer',
            level: 75,
            likes: 9900,
            region: 'IND',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ error: 'skip' }), {
        status: 503,
        headers: { 'content-type': 'application/json' },
      });
    },
  });

  assert.equal(res.ok, true);
  assert.deepEqual(stages, ['initializing', 'connecting', 'fetching', 'aggregating', 'validating']);
  assert.ok(mapStageToMinPercent('validating') < 100, 'Non-completed stages must remain below 100%');
  assert.equal(mapStageToMinPercent('completed'), 100);
});

test('7. Race condition guard ignores stale request IDs and streamAccountCheck keeps progress < 100 until final result', async () => {
  assert.equal(isStaleRequest(1, 2), true);
  assert.equal(isStaleRequest(2, 2), false);

  const originalFetch = globalThis.fetch;
  const progressEvents: Array<{ stage: string; percent: number }> = [];
  let sawResultBefore100 = false;

  try {
    globalThis.fetch = (async () => {
      const lines = [
        JSON.stringify({ type: 'progress', stage: 'initializing', percent: 10 }),
        JSON.stringify({ type: 'progress', stage: 'connecting', percent: 25 }),
        JSON.stringify({ type: 'progress', stage: 'fetching', percent: 50 }),
        JSON.stringify({ type: 'progress', stage: 'aggregating', percent: 74 }),
        JSON.stringify({ type: 'progress', stage: 'validating', percent: 90 }),
        JSON.stringify({
          type: 'result',
          stage: 'completed',
          percent: 100,
          profile: { uid: '1633864660', nickname: 'FinalOnly', level: 80, likes: 5000, region: 'IND' },
        }),
      ].join('\n') + '\n';

      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(encoder.encode(lines));
          controller.close();
        },
      });
      return new Response(stream, {
        status: 200,
        headers: { 'content-type': 'application/x-ndjson' },
      });
    }) as typeof fetch;

    const result = await streamAccountCheck<{ uid: string; nickname: string }>({
      endpoint: '/api/freefire/check-account',
      body: { uid: '1633864660', region: 'IND' },
      onProgress: (ev) => {
        progressEvents.push(ev);
      },
      onPartial: () => {
        sawResultBefore100 = true;
      },
    });

    assert.equal(result.ok, true);
    assert.equal(sawResultBefore100, false);
    const last = progressEvents[progressEvents.length - 1];
    assert.equal(last.stage, 'completed');
    assert.equal(last.percent, 100);
    for (let i = 0; i < progressEvents.length - 1; i++) {
      assert.ok(progressEvents[i].percent < 100, `Stage ${progressEvents[i].stage} must be < 100%`);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});
