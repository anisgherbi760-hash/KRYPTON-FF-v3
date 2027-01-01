import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'krypton-intelligent-engine-test-'));
process.env.DATA_DIR = tempDataDir;
process.env.SESSION_SECRET = 'krypton-intelligent-engine-test-session-secret-32c';
process.env.PROVIDER_ENCRYPTION_SECRET = 'krypton-intelligent-engine-test-enc-key-2026';
process.env.ADMIN_EMAIL = 'superadmin@krypton-engine.test';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';

const {
  clearInFlightLookups,
  resetProviderCircuit,
  resetProviderRateLimits,
} = await import('./providers/adapter.ts');
const {
  clearIntelligentEngineCache,
  getLookupEngineMetrics,
  mapProviderSemanticStatus,
  resetIntelligentEngineMetrics,
  selectOrderedProviders,
} = await import('./providers/intelligent-engine.ts');
const {
  clearProviderCache,
  getApiManagerOverview,
  lookupFreeFireAccount,
  updateProviderPriorityOrder,
} = await import('./freefire.ts');
const { unifiedFreeFireLookupService } = await import(
  './providers/unified-lookup.service.ts'
);
const { getDb, saveDb } = await import('./store.ts');

const SECRET_PROVIDER_KEY = 'sk_live_krypton_ultra_secret_445566';

const AURA_ID = 'auraffx-ff-api';
const NFTOKEN_ID = 'nftoken-default';
const MOBILEVERSO_ID = 'mobileverso-provider';
const SUPPLEMENTARY_ID = 'supplementary-provider';

function resetTestRegistry(overrides?: {
  activeProviderId?: string;
  fallbackProviderId?: string | null;
  providersPatch?: Record<
    string,
    Partial<ReturnType<typeof getDb>['apiProvidersRegistry']['providers'][number]>
  >;
  enableMobileVersoSupp?: boolean;
  enableNexffSupp?: boolean;
}) {
  clearProviderCache();
  clearIntelligentEngineCache();
  clearInFlightLookups();
  resetIntelligentEngineMetrics();

  const db = getDb();
  const reg = db.apiProvidersRegistry;

  reg.activeProviderId = overrides?.activeProviderId || AURA_ID;
  reg.fallbackProviderId =
    overrides?.fallbackProviderId !== undefined ? overrides.fallbackProviderId : NFTOKEN_ID;

  reg.providers = reg.providers.map((p) => {
    resetProviderCircuit(p.id);
    resetProviderRateLimits(p.id);
    const patch = overrides?.providersPatch?.[p.id] || {};
    return {
      ...p,
      enabled: true,
      status: 'active',
      lastStatus: 'untested',
      healthStatus: undefined,
      lastError: null,
      lastHttpStatus: null,
      successCount: 0,
      failedCount: 0,
      errorsTotal: 0,
      requestsTotal: 0,
      retryCount: 0,
      timeoutMs: 3000,
      cacheTtlSeconds: 180,
      ...patch,
    };
  });

  if (reg.supplementaryMobileVerso) {
    reg.supplementaryMobileVerso = {
      ...reg.supplementaryMobileVerso,
      installed: true,
      enabled: overrides?.enableMobileVersoSupp ?? false,
      lastStatus: 'untested',
      lastError: null,
      successCount: 0,
      failedCount: 0,
      requestsTotal: 0,
      errorsTotal: 0,
    };
  }
  if (reg.supplementaryNexff) {
    reg.supplementaryNexff = {
      ...reg.supplementaryNexff,
      installed: true,
      enabled: overrides?.enableNexffSupp ?? false,
      lastStatus: 'untested',
      lastError: null,
      successCount: 0,
      failedCount: 0,
      requestsTotal: 0,
      errorsTotal: 0,
    };
  }

  saveDb();
}

before(async () => {
  const db = getDb();
  const now = new Date().toISOString();
  db.users = [
    {
      id: 'eng-super-1',
      username: 'enginesuper',
      fullName: 'Engine Super Admin',
      email: 'superadmin@krypton-engine.test',
      phone: '0550000901',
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
  ];
  saveDb();
  resetTestRegistry();
  await updateProviderPriorityOrder(
    [AURA_ID, NFTOKEN_ID, MOBILEVERSO_ID, SUPPLEMENTARY_ID],
    'superadmin@krypton-engine.test'
  );
});

after(() => {
  clearProviderCache();
  clearIntelligentEngineCache();
  clearInFlightLookups();
  fs.rmSync(tempDataDir, { recursive: true, force: true });
});

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

function makeHtmlResponse(html: string, status = 403): Response {
  return new Response(html, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });
}

function makeMobileVersoNextDataHtml(player: Record<string, unknown>): string {
  return `<!doctype html><html><head><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
    props: { pageProps: { player } },
  })}</script></head><body>ok</body></html>`;
}

test('Scenario 1: All providers healthy -> active primary succeeds without fallback and sets WORKING', async () => {
  resetTestRegistry({
    providersPatch: {
      [AURA_ID]: { lastStatus: 'ok', successCount: 5, failedCount: 0 },
      [NFTOKEN_ID]: { lastStatus: 'ok', successCount: 4, failedCount: 0 },
    },
  });

  const res = await lookupFreeFireAccount('1633864660', 'ME', {
    bypassCache: true,
    useCache: false,
    retryCount: 0,
    fetchImpl: async (url) => {
      if (String(url).includes('auraffx')) {
        return makeJsonResponse({
          uid: '1633864660',
          name: 'KRYPTON_ALPHA',
          level: 72,
          likes: 8420,
          region: 'ME',
          br_rank: 320,
          cs_rank: 54,
        });
      }
      return makeJsonResponse({ error: 'unexpected secondary call' }, 500);
    },
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.usedFallback, false);
    assert.equal(res.providerStatus, 'ok');
    assert.equal(res.providerDiagnostics.servedByProviderId, AURA_ID);
    assert.equal(res.profile.nickname, 'KRYPTON_ALPHA');
    assert.equal(res.profile.level, 72);
    assert.equal(res.profile.likes, 8420);
  }

  const overview = await getApiManagerOverview();
  const aura = overview.providers.find((p) => p.id === AURA_ID);
  assert.equal(aura?.semanticStatus, 'WORKING');
  assert.equal(aura?.successRate, 100);
});

test('Scenario 2: AuraFFX down (503) -> automatic intelligent failover to healthy NFTOKEN', async () => {
  resetTestRegistry({
    providersPatch: {
      [AURA_ID]: { lastStatus: 'error', healthStatus: 'server_error', failedCount: 3 },
      [NFTOKEN_ID]: { lastStatus: 'ok', successCount: 3, failedCount: 0 },
    },
  });

  const preOrder = selectOrderedProviders(getDb().apiProvidersRegistry, 'IND');
  assert.ok(preOrder.ordered.some((p) => p.id === NFTOKEN_ID));

  const res = await lookupFreeFireAccount('1633864660', 'IND', {
    bypassCache: true,
    useCache: false,
    retryCount: 0,
    fetchImpl: async (url) => {
      const target = String(url);
      if (target.includes('nftoken')) {
        return makeJsonResponse({
          basicInfo: {
            accountId: '1633864660',
            nickname: 'NF_SOLO_KING',
            level: 65,
            liked: 5110,
            region: 'IND',
          },
        });
      }
      return makeJsonResponse({ error: 'AuraFFX offline' }, 503);
    },
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.providerDiagnostics.aggregationMode, 'parallel_aggregate');
    assert.equal(res.providerDiagnostics.servedByProviderId, NFTOKEN_ID);
    assert.equal(res.profile.nickname, 'NF_SOLO_KING');
    assert.equal(res.profile.level, 65);
    assert.equal(res.profile.likes, 5110);
  }
});

test('Scenario 3: NFTOKEN primary returns 503 -> automatic failover to AuraFFX', async () => {
  resetTestRegistry({
    activeProviderId: NFTOKEN_ID,
    fallbackProviderId: AURA_ID,
  });

  const calls: string[] = [];
  const res = await lookupFreeFireAccount('338277714', 'IND', {
    bypassCache: true,
    useCache: false,
    retryCount: 0,
    fetchImpl: async (url) => {
      const target = String(url);
      calls.push(target);
      if (target.includes('nftoken')) {
        return makeJsonResponse({ error: 'Service Unavailable' }, 503);
      }
      if (target.includes('auraffx')) {
        return makeJsonResponse({
          uid: '338277714',
          name: 'AURA_SAVED_IT',
          level: 59,
          likes: 2900,
          region: 'IND',
        });
      }
      return makeJsonResponse({}, 503);
    },
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.providerDiagnostics.aggregationMode, 'parallel_aggregate');
    assert.equal(res.providerDiagnostics.servedByProviderId, AURA_ID);
    assert.equal(res.profile.nickname, 'AURA_SAVED_IT');
  }
  assert.ok(calls.some((c) => c.includes('nftoken')));
  assert.ok(calls.some((c) => c.includes('auraffx')));
});

test('Scenario 4: mobileVerso returns 403 Cloudflare HTML -> fails cleanly and fails over to Supplementary', async () => {
  resetTestRegistry({
    activeProviderId: MOBILEVERSO_ID,
    fallbackProviderId: SUPPLEMENTARY_ID,
  });

  const res = await lookupFreeFireAccount('3969086595', 'BR', {
    bypassCache: true,
    useCache: false,
    retryCount: 0,
    fetchImpl: async (url) => {
      const target = String(url);
      if (target.includes('mobileverso.com.br')) {
        return makeHtmlResponse('<html><title>Just a moment...</title>Cloudflare</html>', 403);
      }
      if (target.includes('nexff.vercel.app')) {
        return makeJsonResponse({
          ok: true,
          data: {
            player: {
              uid: '3969086595',
              nickname: 'NEXFF_BACKUP_BR',
              level: 61,
              likes: 4410,
              region: 'BR',
            },
          },
        });
      }
      return makeJsonResponse({ error: 'down' }, 503);
    },
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.providerDiagnostics.aggregationMode, 'parallel_aggregate');
    assert.equal(res.providerDiagnostics.servedByProviderId, SUPPLEMENTARY_ID);
    assert.equal(res.profile.nickname, 'NEXFF_BACKUP_BR');
    const mvAttempt = res.providerDiagnostics.attempts.find(
      (a) => a.providerId === MOBILEVERSO_ID
    );
    assert.equal(mvAttempt?.ok, false);
    assert.equal(mvAttempt?.httpStatus, 403);
  }
});

test('Scenario 5: NexFF supplementary timeout -> does not break successful primary lookup', async () => {
  resetTestRegistry({
    enableNexffSupp: true,
  });

  const res = await lookupFreeFireAccount('1633864660', 'ME', {
    bypassCache: true,
    useCache: false,
    retryCount: 0,
    fetchImpl: async (url) => {
      const target = String(url);
      if (target.includes('auraffx')) {
        return makeJsonResponse({
          uid: '1633864660',
          name: 'PRIMARY_FAST',
          level: 68,
          likes: 7200,
          region: 'ME',
        });
      }
      if (target.includes('nexff.vercel.app')) {
        const abortErr = new Error('The operation was aborted due to timeout');
        abortErr.name = 'AbortError';
        throw abortErr;
      }
      return makeJsonResponse({}, 503);
    },
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.profile.nickname, 'PRIMARY_FAST');
    assert.equal(res.profile.level, 68);
  }
  const overview = await getApiManagerOverview();
  assert.equal(overview.supplementaryNexff.lastStatus, 'error');
});

test('Scenario 6: Two providers fail simultaneously -> 3rd provider completes lookup cleanly', async () => {
  resetTestRegistry({
    activeProviderId: AURA_ID,
    fallbackProviderId: NFTOKEN_ID,
  });

  const res = await lookupFreeFireAccount('608823917', 'ME', {
    bypassCache: true,
    useCache: false,
    retryCount: 0,
    fetchImpl: async (url) => {
      const target = String(url);
      if (target.includes('auraffx')) {
        return makeJsonResponse({ error: '503 Bad Gateway' }, 503);
      }
      if (target.includes('nftoken')) {
        return makeJsonResponse({ error: 'NFTOKEN Timeout' }, 504);
      }
      if (target.includes('mobileverso.com.br')) {
        return makeHtmlResponse(
          makeMobileVersoNextDataHtml({
            uid: '608823917',
            nickname: 'PLAYER_THIRD_OK',
            level: 74,
            likes: 9876,
            region: 'ME',
          }),
          200
        );
      }
      return makeJsonResponse({}, 503);
    },
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.providerDiagnostics.aggregationMode, 'parallel_aggregate');
    assert.equal(res.providerDiagnostics.servedByProviderId, MOBILEVERSO_ID);
    assert.equal(res.profile.nickname, 'PLAYER_THIRD_OK');
    assert.equal(res.profile.level, 74);
    assert.equal(res.profile.likes, 9876);
  }
});

test('Scenario 7: Caching & In-Flight Deduplication prevent duplicate upstream hits', async () => {
  resetTestRegistry();

  let upstreamCalls = 0;
  const slowFetch: typeof fetch = async (url) => {
    const target = String(url);
    if (target.includes('auraffx')) {
      upstreamCalls += 1;
      await new Promise((r) => setTimeout(r, 40));
      return makeJsonResponse({
        uid: '555666777',
        name: 'CACHED_WARRIOR',
        level: 50,
        likes: 1250,
        region: 'ME',
      });
    }
    return makeJsonResponse({}, 503);
  };

  const [r1, r2, r3] = await Promise.all([
    lookupFreeFireAccount('555666777', 'ME', {
      useCache: true,
      retryCount: 0,
      fetchImpl: slowFetch,
    }),
    lookupFreeFireAccount('555666777', 'ME', {
      useCache: true,
      retryCount: 0,
      fetchImpl: slowFetch,
    }),
    lookupFreeFireAccount('555666777', 'ME', {
      useCache: true,
      retryCount: 0,
      fetchImpl: slowFetch,
    }),
  ]);

  assert.equal(r1.ok, true);
  assert.equal(r2.ok, true);
  assert.equal(r3.ok, true);
  assert.equal(upstreamCalls, 1, '3 concurrent identical requests must share 1 upstream call');

  const r4 = await lookupFreeFireAccount('555666777', 'ME', {
    useCache: true,
    retryCount: 0,
    fetchImpl: slowFetch,
  });

  assert.equal(r4.ok, true);
  if (r4.ok) {
    assert.equal(r4.cached, true);
    assert.ok(r4.cachedAt);
    assert.equal(r4.profile.nickname, 'CACHED_WARRIOR');
  }
  assert.equal(upstreamCalls, 1, 'Cached lookup must make 0 additional upstream calls');

  const metrics = getLookupEngineMetrics();
  assert.ok(metrics.dedupHits >= 2);
  assert.ok(metrics.cacheHits >= 1);
});

test('Scenario 8: High concurrency burst (18 concurrent lookups) bounded by queue concurrency limit (<= 6)', async () => {
  resetTestRegistry();

  let activeUpstream = 0;
  let maxObservedConcurrency = 0;

  const jobs = Array.from({ length: 18 }, (_, i) => {
    const uid = String(10000000 + i);
    return lookupFreeFireAccount(uid, 'ME', {
      bypassCache: true,
      useCache: false,
      retryCount: 0,
      fetchImpl: async () => {
        activeUpstream += 1;
        if (activeUpstream > maxObservedConcurrency) {
          maxObservedConcurrency = activeUpstream;
        }
        await new Promise((r) => setTimeout(r, 25));
        activeUpstream -= 1;
        return makeJsonResponse({
          uid,
          name: `BURST_${i}`,
          level: 40 + i,
          likes: 300 + i,
          region: 'ME',
        });
      },
    });
  });

  const results = await Promise.all(jobs);
  assert.equal(results.every((r) => r.ok), true);
  const enabledPeers = getDb().apiProvidersRegistry.providers.filter((p) => p.enabled && p.status === 'active').length;
  const maxAllowedTotal = Math.max(6, enabledPeers * 6);
  assert.ok(
    maxObservedConcurrency <= maxAllowedTotal,
    `Expected <= ${maxAllowedTotal} concurrent upstream slots (6 per peer × ${enabledPeers} peers), got ${maxObservedConcurrency}`
  );
  assert.ok(getLookupEngineMetrics().peakConcurrency <= maxAllowedTotal);
});

test('Scenario 9: Empty / missing-identity HTTP 200 payload rejected cleanly (NO fake uid/level=1/likes=0)', async () => {
  resetTestRegistry({
    activeProviderId: AURA_ID,
    fallbackProviderId: NFTOKEN_ID,
  });

  const res = await lookupFreeFireAccount('777888999', 'ME', {
    bypassCache: true,
    useCache: false,
    retryCount: 0,
    fetchImpl: async (url) => {
      const target = String(url);
      if (target.includes('auraffx')) {
        return makeJsonResponse({}, 200);
      }
      if (target.includes('nftoken')) {
        return makeJsonResponse({
          basicInfo: {
            accountId: '777888999',
            nickname: '777888999',
            level: null,
            liked: null,
          },
        }, 200);
      }
      if (target.includes('mobileverso.com.br')) {
        return makeHtmlResponse('<html><body><div>Free Fire</div></body></html>', 200);
      }
      if (target.includes('nexff.vercel.app')) {
        return makeJsonResponse({ ok: true, data: { player: {} } }, 200);
      }
      return makeJsonResponse({}, 200);
    },
  });

  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.errorCode, 'PROVIDER_UNAVAILABLE');
    assert.equal(res.status, 503);
  }
});

test('Scenario 10: Rich player profile fields + extraFields extracted cleanly without exposing secrets', async () => {
  resetTestRegistry({
    activeProviderId: SUPPLEMENTARY_ID,
    fallbackProviderId: AURA_ID,
  });

  const res = await lookupFreeFireAccount('608823917', 'ME', {
    bypassCache: true,
    useCache: false,
    retryCount: 0,
    fetchImpl: async (url) => {
      if (String(url).includes('nexff.vercel.app')) {
        return makeJsonResponse({
          ok: true,
          data: {
            player: {
              uid: '608823917',
              nickname: 'KRYPTON_LEGEND',
              level: 81,
              exp: 9920140,
              likes: 45200,
              region: 'ME',
              accountType: 'Veteran Elite',
              veteranLabel: 'OG Season 2',
              isDeleted: false,
              diamondsSpent: 84500,
              passes: { booyahPass: true, elitePass: true, badges: 420, level: 90 },
              releaseVersion: 'OB48',
              seasonId: 44,
              ranks: {
                br: { rank: 'Grandmaster', points: 9200, maxRank: 'Grandmaster' },
                cs: { rank: 'Heroic', stars: 65, maxRank: 'Grandmaster' },
              },
              guild: {
                name: 'KRYPTON_CLAN',
                id: '300123456',
                level: 6,
                members: 48,
                capacity: 50,
              },
              pet: { name: 'Falco', level: 7, id: 130000010 },
              social: { signature: 'Play Smart', gender: 'Male' },
              honor: { creditScore: 100 },
              secretApiKeyLeak: SECRET_PROVIDER_KEY,
              customBadgeTier: 'Diamond Collector',
            },
          },
        });
      }
      return makeJsonResponse({}, 503);
    },
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.profile.nickname, 'KRYPTON_LEGEND');
    assert.equal(res.profile.accountType, 'Veteran Elite');
    assert.equal(res.profile.veteranLabel, 'OG Season 2');
    assert.equal(res.profile.isDeleted, false);
    assert.equal(res.profile.diamondsSpent, 84500);
    assert.deepEqual(res.profile.passes, {
      booyahPass: true,
      elitePass: true,
      badges: 420,
      level: 90,
    });
    assert.equal(res.profile.brRank, 'Grandmaster');
    assert.equal(res.profile.csStars, 65);
    assert.equal(res.profile.guildName, 'KRYPTON_CLAN');
    assert.equal(res.profile.petName, 'Falco');
    assert.equal(res.profile.creditScore, 100);
    assert.equal(res.profile.extraFields?.customBadgeTier, 'Diamond Collector');
    const serialized = JSON.stringify(res);
    assert.equal(serialized.includes(SECRET_PROVIDER_KEY), false, 'Secrets must never appear in profile');
  }
});

test('Scenario 11: All providers failing (503/403) returns 503 PROVIDER_UNAVAILABLE, NEVER 404 ACCOUNT_NOT_FOUND', async () => {
  resetTestRegistry();

  const res = await lookupFreeFireAccount('1633864660', 'ME', {
    bypassCache: true,
    useCache: false,
    retryCount: 0,
    fetchImpl: async (url) => {
      const target = String(url);
      if (target.includes('mobileverso.com.br')) {
        return makeHtmlResponse('<html>Cloudflare 403</html>', 403);
      }
      return makeJsonResponse({ error: 'Upstream unavailable' }, 503);
    },
  });

  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.status, 503);
    assert.equal(res.errorCode, 'PROVIDER_UNAVAILABLE');
    assert.notEqual(res.errorCode, 'ACCOUNT_NOT_FOUND');
  }
});

test('Scenario 12: Down provider recovers cleanly to WORKING upon successful lookup & secrets remain redacted', async () => {
  resetTestRegistry({
    providersPatch: {
      [AURA_ID]: {
        lastStatus: 'error',
        healthStatus: 'server_error',
        lastError: `Authorization Bearer ${SECRET_PROVIDER_KEY} failed with 503`,
        successCount: 0,
        failedCount: 1,
        errorsTotal: 1,
        requestsTotal: 1,
      },
      [NFTOKEN_ID]: {
        lastStatus: 'error',
        healthStatus: 'server_error',
      },
    },
  });

  const preStatus = mapProviderSemanticStatus(
    getDb().apiProvidersRegistry.providers.find((p) => p.id === AURA_ID)!,
    'closed'
  );
  assert.equal(preStatus, 'DOWN');

  const res = await lookupFreeFireAccount('1633864660', 'ME', {
    bypassCache: true,
    useCache: false,
    retryCount: 0,
    fetchImpl: async (url) => {
      if (String(url).includes('auraffx')) {
        return makeJsonResponse({
          uid: '1633864660',
          name: 'RECOVERED_HERO',
          level: 70,
          likes: 6600,
          region: 'ME',
        });
      }
      return makeJsonResponse({}, 503);
    },
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.profile.nickname, 'RECOVERED_HERO');
  }

  const overview = await getApiManagerOverview();
  const auraAfter = overview.providers.find((p) => p.id === AURA_ID);
  assert.equal(auraAfter?.lastStatus, 'ok');
  assert.equal(auraAfter?.semanticStatus, 'WORKING');
  assert.equal(JSON.stringify(overview).includes(SECRET_PROVIDER_KEY), false);
});

test('Scenario 13: UnifiedFreeFireLookupService handles lookupAccount, testTargetedAccount, aggregateLookup, and metrics', async () => {
  resetTestRegistry();

  const lookupRes = await unifiedFreeFireLookupService.lookupAccount('1633864660', 'ME', {
    useCache: true,
    retryCount: 0,
    fetchImpl: async (url) => {
      if (String(url).includes('auraffx')) {
        return makeJsonResponse({
          uid: '1633864660',
          name: 'UNIFIED_ENTRY_HERO',
          level: 77,
          likes: 12000,
          region: 'ME',
        });
      }
      return makeJsonResponse({}, 503);
    },
  });
  assert.equal(lookupRes.ok, true);
  if (lookupRes.ok) {
    assert.equal(lookupRes.profile.nickname, 'UNIFIED_ENTRY_HERO');
  }

  const cachedSecond = await unifiedFreeFireLookupService.lookupAccount('1633864660', 'ME', {
    useCache: true,
    retryCount: 0,
    fetchImpl: async () => makeJsonResponse({}, 503),
  });
  assert.equal(cachedSecond.ok, true);

  const targetedRes = await unifiedFreeFireLookupService.testTargetedAccount({
    providerId: NFTOKEN_ID,
    uid: '1633864660',
    region: 'IND',
    fetchImpl: async () =>
      makeJsonResponse({
        basicInfo: {
          accountId: '1633864660',
          nickname: 'NF_TARGETED_TEST',
          level: 62,
          liked: 3400,
          region: 'IND',
        },
      }),
  });
  assert.equal(targetedRes.ok, true);
  if (targetedRes.ok) {
    assert.equal(targetedRes.profile.nickname, 'NF_TARGETED_TEST');
  }

  const aggRes = await unifiedFreeFireLookupService.aggregateLookup('1633864660', 'ME', {
    bypassCache: true,
    retryCount: 0,
    fetchImpl: async (url) => {
      if (String(url).includes('auraffx')) {
        return makeJsonResponse({
          uid: '1633864660',
          name: 'AGG_PRIMARY',
          level: 77,
          likes: 12050,
          region: 'ME',
        });
      }
      return makeJsonResponse({}, 503);
    },
  });
  assert.equal(aggRes.ok, true);
  const metrics = unifiedFreeFireLookupService.getRuntimeMetrics();
  assert.ok(metrics.cacheMisses >= 1);
  assert.ok(metrics.cacheHits >= 1);
});

test('Scenario 14: server.ts routes ALL Free Fire lookup & image traffic exclusively via unifiedFreeFireLookupService (zero direct bypasses)', () => {
  const serverSource = fs.readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
  assert.equal(serverSource.includes('unifiedFreeFireLookupService'), true);
  const forbiddenBypassPatterns = [
    /\blookupFreeFireAccount\s*\(/,
    /\badminTestAccountLookup\s*\(/,
    /\baggregateLookupFreeFireAccount\s*\(/,
    /\bfetchActiveProviderImage\s*\(/,
  ];
  for (const pat of forbiddenBypassPatterns) {
    assert.equal(
      pat.test(serverSource),
      false,
      `server.ts must not call ${pat.source} directly outside unifiedFreeFireLookupService`
    );
  }
});

