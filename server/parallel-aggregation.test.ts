import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, beforeEach } from 'node:test';
import type { ApiRegionCode, PubgAccountProfile, PubgRegionCode } from '../src/types/krypton.ts';
import type {
  StoredApiProviderConfig,
  StoredApiProvidersRegistry,
  StoredPubgProviderConfig,
} from './store.ts';
import {
  aggregateFreeFireProviders,
  aggregatePubgProviders,
  mergeProviderResults,
  mergePubgProviderResults,
  resolveFieldConflicts,
  validateProviderData,
  validatePubgProviderData,
} from './provider-aggregation.service.ts';
import {
  computeProviderDispatchScore,
  selectEligibleParallelProviders,
  selectOrderedProviders,
} from './providers/intelligent-engine.ts';
import {
  canAttemptProviderCircuit,
  recordProviderCircuitOutcome,
  resetProviderCircuit,
} from './providers/adapter.ts';

function makeFfProvider(
  id: string,
  overrides: Partial<StoredApiProviderConfig> = {}
): StoredApiProviderConfig {
  return {
    id,
    providerType: 'custom_json',
    name: `Peer-${id}`,
    baseUrl: `https://peer-${id}.example.com`,
    endpoint: '/player',
    apiKey: null,
    httpMethod: 'GET',
    authType: 'none',
    hasApiKey: false,
    userAgent: 'KryptonFF-Test/1.0',
    headers: {},
    requestParams: { uidParam: 'uid', regionParam: 'region', extraParams: {} },
    responseMapping: {
      rootDataPath: '',
      nicknamePath: 'nickname',
      uidPath: 'uid',
      levelPath: 'level',
      likesPath: 'likes',
      regionPath: 'region',
      rankPath: 'brRank',
      csRankPath: 'csRank',
      guildNamePath: 'guildName',
      banStatusPath: 'isBanned',
    },
    timeoutMs: 1500,
    cacheTtlSeconds: 60,
    rateLimitPerMinute: 60,
    priority: 99,
    supportedRegions: ['AUTO', 'IND', 'ME', 'BD', 'EU', 'BR'],
    enabled: true,
    status: 'active',
    lastStatus: 'ok',
    lastError: null,
    lastTestedAt: null,
    lastSuccessAt: null,
    lastHttpStatus: 200,
    lastLatencyMs: 120,
    avgLatencyMs: 120,
    requestsTotal: 10,
    successCount: 9,
    failedCount: 1,
    errorsTotal: 1,
    matchedCount: 5,
    capabilities: ['profile_lookup'],
    testUid: '123456789',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T02:00:00.000Z',
    ...overrides,
  };
}

function makePubgProvider(
  id: string,
  overrides: Partial<StoredPubgProviderConfig> = {}
): StoredPubgProviderConfig {
  return {
    id,
    game: 'pubg',
    name: `PUBG-Peer-${id}`,
    baseUrl: `https://pubg-${id}.example.com`,
    endpoint: '/player',
    apiKey: null,
    httpMethod: 'GET',
    authType: 'none',
    hasApiKey: false,
    headers: {},
    requestParams: { uidParam: 'uid', regionParam: 'region', extraParams: {} },
    responseMapping: {
      rootDataPath: '',
      nicknamePath: 'nickname',
      playerIdPath: 'playerId',
      levelPath: 'level',
      rankPath: 'rank',
      rankingPointsPath: 'rankingPoints',
      regionPath: 'region',
      avatarUrlPath: 'avatarUrl',
    },
    timeoutMs: 1500,
    cacheTtlSeconds: 60,
    rateLimitPerMinute: 60,
    supportedRegions: ['AUTO', 'GLOBAL', 'ME', 'EU', 'ASIA'],
    enabled: true,
    status: 'active',
    lastStatus: 'ok',
    lastHttpStatus: 200,
    lastLatencyMs: 140,
    avgLatencyMs: 140,
    lastError: null,
    lastTestedAt: null,
    lastSuccessAt: null,
    requestsTotal: 10,
    successCount: 9,
    failedCount: 1,
    errorsTotal: 1,
    matchedCount: 4,
    testUid: '5123456789',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const err = new Error('aborted');
      err.name = 'AbortError';
      reject(err);
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        const err = new Error('aborted');
        err.name = 'AbortError';
        reject(err);
      },
      { once: true }
    );
  });
}

describe('Parallel Smart Aggregation & Equal-Peer Providers', () => {
  beforeEach(() => {
    resetProviderCircuit();
  });

  // Scenario 1
  it('Scenario 1: One provider works while all others fail -> returns valid profile', async () => {
    const p1 = makeFfProvider('down-1');
    const p2 = makeFfProvider('working-only');
    const p3 = makeFfProvider('down-2');

    const res = await aggregateFreeFireProviders({
      uid: '338277714',
      region: 'ME',
      providers: [p1, p2, p3],
      executeOne: async (prov) => {
        if (prov.id === 'working-only') {
          return {
            ok: true,
            httpStatus: 200,
            latencyMs: 45,
            data: { uid: '338277714', nickname: 'KryptonAce', level: 68, likes: 4200, region: 'ME' },
          };
        }
        return {
          ok: false,
          errorCode: 'PROVIDER_UNAVAILABLE',
          httpStatus: 503,
          latencyMs: 30,
          error: 'Upstream down',
        };
      },
    });

    assert.equal(res.ok, true);
    assert.equal(res.profile?.nickname, 'KryptonAce');
    assert.equal(res.profile?.level, 68);
    assert.equal(res.meta.aggregationMode, 'parallel_aggregate');
    assert.equal(res.meta.providersAttempted, 3);
    assert.equal(res.meta.providersSucceeded.length, 1);
    assert.equal(res.meta.providersFailed.length, 2);
    assert.deepEqual(res.meta.matchedProviderIds, ['working-only']);
  });

  // Scenario 2
  it('Scenario 2: Three providers respond at different speeds -> executes concurrently and emits progressive updates', async () => {
    const providers = [makeFfProvider('slow'), makeFfProvider('fast'), makeFfProvider('medium')];
    const emissions: Array<{ isInitial: boolean; isPartial?: boolean; fields: string[]; at: number }> = [];
    let activeNow = 0;
    let peakConcurrency = 0;
    const t0 = Date.now();

    const res = await aggregateFreeFireProviders({
      uid: '338277714',
      region: 'IND',
      providers,
      onPartialResult: (profile, _meta, isInitial) => {
        emissions.push({
          isInitial,
          isPartial: profile.isPartial,
          fields: Object.keys(profile).filter((k) =>
            ['nickname', 'likes', 'guildName', 'brRank'].includes(k)
          ),
          at: Date.now() - t0,
        });
      },
      executeOne: async (prov, _reg, sig) => {
        activeNow += 1;
        peakConcurrency = Math.max(peakConcurrency, activeNow);
        try {
          if (prov.id === 'fast') {
            await delay(25, sig);
            return { ok: true, httpStatus: 200, latencyMs: 25, data: { uid: '338277714', nickname: 'SpeedRunner', level: 70 } };
          }
          if (prov.id === 'medium') {
            await delay(90, sig);
            return { ok: true, httpStatus: 200, latencyMs: 90, data: { uid: '338277714', likes: 9999 } };
          }
          await delay(155, sig);
          return { ok: true, httpStatus: 200, latencyMs: 155, data: { uid: '338277714', guildName: 'TITANS', brRank: 'Heroic' } };
        } finally {
          activeNow -= 1;
        }
      },
    });

    const elapsed = Date.now() - t0;
    assert.equal(res.ok, true);
    assert.equal(peakConcurrency, 3, 'All 3 providers must run concurrently via Promise.allSettled');
    assert.ok(elapsed < 260, `Expected parallel wall time < 260ms, got ${elapsed}ms`);
    assert.ok(emissions.length >= 3, `Expected >= 3 progressive emissions, got ${emissions.length}`);
    assert.equal(emissions[0].isInitial, true);
    assert.equal(emissions[0].isPartial, true);
    assert.ok(emissions[0].at < 80, `First valid emission should arrive immediately, took ${emissions[0].at}ms`);
    assert.equal(res.profile?.nickname, 'SpeedRunner');
    assert.equal(res.profile?.likes, 9999);
    assert.equal(res.profile?.guildName, 'TITANS');
    assert.equal(res.profile?.brRank, 'Heroic');
    assert.equal(res.profile?.isPartial, false);
  });

  // Scenario 3
  it('Scenario 3: Fast provider returns invalid/wrong/empty HTTP 200 -> rejected; slower valid wins', async () => {
    const providers = [
      makeFfProvider('bad-mismatch'),
      makeFfProvider('bad-empty'),
      makeFfProvider('bad-stub'),
      makeFfProvider('valid-slow'),
    ];

    const res = await aggregateFreeFireProviders({
      uid: '338277714',
      region: 'ME',
      providers,
      executeOne: async (prov, _reg, sig) => {
        if (prov.id === 'bad-mismatch') {
          await delay(10, sig);
          return { ok: true, httpStatus: 200, latencyMs: 10, data: { uid: '999999999', nickname: 'WrongGuy', level: 55 } };
        }
        if (prov.id === 'bad-empty') {
          await delay(12, sig);
          return { ok: true, httpStatus: 200, latencyMs: 12, data: {} };
        }
        if (prov.id === 'bad-stub') {
          await delay(15, sig);
          return { ok: true, httpStatus: 200, latencyMs: 15, data: { uid: '338277714', nickname: '338277714' } };
        }
        await delay(70, sig);
        return { ok: true, httpStatus: 200, latencyMs: 70, data: { uid: '338277714', nickname: 'RealPlayer', level: 64 } };
      },
    });

    assert.equal(res.ok, true);
    assert.equal(res.profile?.nickname, 'RealPlayer');
    assert.equal(res.meta.providersSucceeded.length, 1);
    assert.equal(res.meta.providersFailed.length, 3);
    assert.ok(res.meta.providersFailed.every((f) => f.errorCode === 'INVALID_RESPONSE'));
  });

  // Scenario 4
  it('Scenario 4: One provider times out -> isolated without blocking others and never permanently disabled', async () => {
    const slowTimeoutProv = makeFfProvider('hang', { timeoutMs: 120 });
    const healthyProv = makeFfProvider('ok-peer', { timeoutMs: 1000 });

    const res = await aggregateFreeFireProviders({
      uid: '338277714',
      region: 'EU',
      providers: [slowTimeoutProv, healthyProv],
      executeOne: async (prov, _reg, sig) => {
        if (prov.id === 'hang') {
          await delay(1500, sig);
          return { ok: true, httpStatus: 200, latencyMs: 1500, data: { uid: '338277714', nickname: 'TooLate' } };
        }
        await delay(25, sig);
        return { ok: true, httpStatus: 200, latencyMs: 25, data: { uid: '338277714', nickname: 'FastSafe', level: 51 } };
      },
    });

    assert.equal(res.ok, true);
    assert.equal(res.profile?.nickname, 'FastSafe');
    assert.equal(res.meta.providersFailed.length, 1);
    assert.equal(res.meta.providersFailed[0].errorCode, 'TIMEOUT');
    assert.equal(res.meta.providersFailed[0].httpStatus, 504);
    assert.equal(slowTimeoutProv.enabled, true, 'Timeout must never permanently disable a provider');
    assert.equal(slowTimeoutProv.status, 'active');
  });

  // Scenario 5
  it('Scenario 5: All providers succeed -> full merge, all matchedProviderIds recorded, high confidence', async () => {
    const providers = [makeFfProvider('p1'), makeFfProvider('p2'), makeFfProvider('p3')];
    const res = await aggregateFreeFireProviders({
      uid: '338277714',
      region: 'BR',
      providers,
      executeOne: async (prov) => ({
        ok: true,
        httpStatus: 200,
        latencyMs: 50,
        data: {
          uid: '338277714',
          nickname: 'ProLegend',
          level: 80,
          likes: 50000,
          region: 'BR',
          brRank: 'Grandmaster',
          csRank: 'Heroic',
          guildName: prov.id === 'p2' ? 'APEX_CLAN' : undefined,
          signature: prov.id === 'p3' ? 'Born to win' : undefined,
        },
      }),
    });

    assert.equal(res.ok, true);
    assert.equal(res.profile?.confidenceLevel, 'high');
    assert.ok((res.profile?.confidenceScore ?? 0) >= 90);
    assert.equal(res.meta.matchedProviderIds?.length, 3);
    assert.equal(res.profile?.guildName, 'APEX_CLAN');
    assert.equal(res.profile?.signature, 'Born to win');
  });

  // Scenario 6
  it('Scenario 6: All providers down -> honest failure without fake/mock data', async () => {
    const providers = [makeFfProvider('p1'), makeFfProvider('p2')];
    const res = await aggregateFreeFireProviders({
      uid: '338277714',
      region: 'ME',
      providers,
      executeOne: async () => ({
        ok: false,
        errorCode: 'PROVIDER_UNAVAILABLE',
        httpStatus: 502,
        latencyMs: 40,
        error: 'Bad gateway',
      }),
    });

    assert.equal(res.ok, false);
    assert.equal(res.profile, null);
    assert.equal(res.meta.providersSucceeded.length, 0);
    assert.equal(res.meta.providersFailed.length, 2);
    assert.deepEqual(res.meta.matchedProviderIds, []);
  });

  // Scenario 7
  it('Scenario 7: Conflicting values for same UID -> majority consensus resolves deterministically', () => {
    const resolution = resolveFieldConflicts('level', [
      { providerId: 'a', providerName: 'A', value: 75, fetchedAt: '2026-12-01T10:00:00Z', reliabilityWeight: 1.5 },
      { providerId: 'b', providerName: 'B', value: 75, fetchedAt: '2026-12-01T10:00:01Z', reliabilityWeight: 1.2 },
      { providerId: 'c', providerName: 'C', value: 42, fetchedAt: '2026-12-01T10:05:00Z', reliabilityWeight: 2.0 },
    ]);

    assert.equal(resolution.chosen.value, 75, '2-vs-1 majority consensus must beat single outlier regardless of reliabilityWeight');
    assert.ok(resolution.conflict);
    assert.match(resolution.conflict!.reason, /Majority consensus/i);
    assert.equal(resolution.conflict!.discarded.length, 1);
    assert.equal(resolution.conflict!.discarded[0].providerId, 'c');

    // Also verify positive numeric beats 0
    const nonZero = resolveFieldConflicts('likes', [
      { providerId: 'z', providerName: 'Z', value: 0, fetchedAt: '2026-12-01T11:00:00Z', reliabilityWeight: 2.0 },
      { providerId: 'r', providerName: 'R', value: 1337, fetchedAt: '2026-12-01T10:00:00Z', reliabilityWeight: 1.0 },
    ]);
    assert.equal(nonZero.chosen.value, 1337);
  });

  // Scenario 8 + 5-Provider Full Field Aggregation
  it('Scenario 8 & 5-Provider Merge: Accepts partial valid data and merges ALL 5 providers without overwriting with null/empty', () => {
    assert.equal(validateProviderData({ likes: 5500, avatarUrl: 'https://cdn.example.com/a.png' }, '338277714').valid, true);
    assert.equal(validateProviderData({ nickname: '   ', level: 0 }, '338277714').valid, false);
    assert.equal(validateProviderData({ brPoints: 3200 }, '338277714').valid, true);
    assert.equal(validateProviderData({ csStars: 48 }, '338277714').valid, true);

    const { profile, meta } = mergeProviderResults('338277714', 'ME' as ApiRegionCode, [
      {
        providerId: 'prov-1',
        providerName: 'One',
        regionSent: 'ME',
        httpStatus: 200,
        latencyMs: 40,
        fetchedAt: '2026-12-01T10:00:00Z',
        data: { uid: '338277714', nickname: 'FiveStarKing', level: 77, guildName: '' },
      },
      {
        providerId: 'prov-2',
        providerName: 'Two',
        regionSent: 'ME',
        httpStatus: 200,
        latencyMs: 60,
        fetchedAt: '2026-12-01T10:00:01Z',
        data: { uid: '338277714', likes: 88200, avatarUrl: 'https://cdn.example.com/avatar.png', nickname: 'N/A' },
      },
      {
        providerId: 'prov-3',
        providerName: 'Three',
        regionSent: 'ME',
        httpStatus: 200,
        latencyMs: 80,
        fetchedAt: '2026-12-01T10:00:02Z',
        data: { uid: '338277714', accountCreatedAt: '2019-04-12T00:00:00Z', lastLogin: '2026-12-01T09:00:00Z' },
      },
      {
        providerId: 'prov-4',
        providerName: 'Four',
        regionSent: 'ME',
        httpStatus: 200,
        latencyMs: 110,
        fetchedAt: '2026-12-01T10:00:03Z',
        data: { uid: '338277714', guildName: 'ROYAL_FORCE', signature: 'Never Give Up', likes: undefined },
      },
      {
        providerId: 'prov-5',
        providerName: 'Five',
        regionSent: 'ME',
        httpStatus: 200,
        latencyMs: 130,
        fetchedAt: '2026-12-01T10:00:04Z',
        data: { uid: '338277714', brRank: 'Grandmaster', csRank: 'Master', petName: 'Falco', region: 'ME' },
      },
    ]);

    assert.equal(profile.nickname, 'FiveStarKing');
    assert.equal(profile.level, 77);
    assert.equal(profile.likes, 88200);
    assert.equal(profile.avatarUrl, 'https://cdn.example.com/avatar.png');
    assert.equal(profile.accountCreatedAt, '2019-04-12T00:00:00.000Z');
    assert.equal(profile.lastLogin, '2026-12-01T09:00:00.000Z');
    assert.equal(profile.guildName, 'ROYAL_FORCE');
    assert.equal(profile.signature, 'Never Give Up');
    assert.equal(profile.brRank, 'Grandmaster');
    assert.equal(profile.csRank, 'Master');
    assert.equal(profile.petName, 'Falco');
    assert.equal(profile.region, 'ME');

    // Verify exact internal fieldSources attribution
    assert.equal(meta.fieldSources.nickname?.providerId, 'prov-1');
    assert.equal(meta.fieldSources.likes?.providerId, 'prov-2');
    assert.equal(meta.fieldSources.accountCreatedAt?.providerId, 'prov-3');
    assert.equal(meta.fieldSources.guildName?.providerId, 'prov-4');
    assert.equal(meta.fieldSources.petName?.providerId, 'prov-5');
    assert.equal(meta.providersSucceeded.length, 5);
    assert.equal(meta.matchedProviderIds?.length, 5);
  });

  // PUBG Parallel Smart Aggregation
  it('PUBG Parallel Smart Aggregation: merges clan/statistics, resolves conflicts, emits partial updates, handles all-down honestly', async () => {
    assert.equal(
      validatePubgProviderData({ uid: '5123456789', playerId: '5123456789', clan: { name: 'WolfPack' } }, '5123456789').valid,
      true
    );
    assert.equal(
      validatePubgProviderData({ uid: '9999999999', nickname: 'Other' }, '5123456789').valid,
      false
    );

    const p1 = makePubgProvider('pubg-a');
    const p2 = makePubgProvider('pubg-b');
    const p3 = makePubgProvider('pubg-c');
    let partialCount = 0;

    const mergedRes = await aggregatePubgProviders({
      uid: '5123456789',
      region: 'ME' as PubgRegionCode,
      providers: [p1, p2, p3],
      onPartialResult: () => {
        partialCount += 1;
      },
      executeOne: async (prov, sig) => {
        if (prov.id === 'pubg-a') {
          await delay(20, sig);
          return {
            ok: true,
            httpStatus: 200,
            latencyMs: 20,
            profile: {
              game: 'pubg',
              uid: '5123456789',
              playerId: '5123456789',
              nickname: 'DesertHawk',
              level: 62,
              rank: 'Ace',
              clan: { name: 'DesertKings' },
              statistics: { matches: 200, kills: 780 },
            } as PubgAccountProfile,
          };
        }
        if (prov.id === 'pubg-b') {
          await delay(60, sig);
          return {
            ok: true,
            httpStatus: 200,
            latencyMs: 60,
            profile: {
              game: 'pubg',
              uid: '5123456789',
              playerId: '5123456789',
              nickname: 'DesertHawk',
              rankingPoints: 4920,
              region: 'ME',
              clan: { tag: 'DK', level: 8 },
              statistics: { wins: 45, kdRatio: 3.9 },
            } as PubgAccountProfile,
          };
        }
        await delay(90, sig);
        return {
          ok: true,
          httpStatus: 200,
          latencyMs: 90,
          profile: {
            game: 'pubg',
            uid: '5123456789',
            playerId: '5123456789',
            nickname: 'WrongOutlier',
            level: 62,
          } as PubgAccountProfile,
        };
      },
    });

    assert.equal(mergedRes.ok, true);
    assert.ok(partialCount >= 2, `Expected >= 2 PUBG partial emissions, got ${partialCount}`);
    assert.equal(mergedRes.profile?.nickname, 'DesertHawk', '2-vs-1 majority consensus must pick DesertHawk');
    assert.equal(mergedRes.profile?.rankingPoints, 4920);
    assert.equal(mergedRes.profile?.clan?.name, 'DesertKings');
    assert.equal(mergedRes.profile?.clan?.tag, 'DK');
    assert.equal(mergedRes.profile?.clan?.level, 8);
    assert.equal(mergedRes.profile?.statistics?.matches, 200);
    assert.equal(mergedRes.profile?.statistics?.wins, 45);
    assert.equal(mergedRes.profile?.statistics?.kdRatio, 3.9);
    assert.equal(mergedRes.meta.aggregationMode, 'parallel_aggregate');

    // All-down returns honest 503
    const downRes = await aggregatePubgProviders({
      uid: '5123456789',
      region: 'GLOBAL',
      providers: [p1, p2],
      executeOne: async () => ({
        ok: false,
        status: 503,
        httpStatus: 503,
        latencyMs: 25,
        error: 'Unavailable',
      }),
    });
    assert.equal(downRes.ok, false);
    assert.equal(downRes.status, 503);
    assert.equal(downRes.profile, null);

    // Direct merge helper sanity
    const direct = mergePubgProviderResults('5123456789', 'GLOBAL', [
      {
        providerId: 'x',
        providerName: 'X',
        regionSent: 'GLOBAL',
        httpStatus: 200,
        latencyMs: 50,
        fetchedAt: '2026-12-01T10:00:00Z',
        data: { uid: '5123456789', nickname: 'SoloWolf', level: 40 },
      },
    ]);
    assert.equal(direct.profile.nickname, 'SoloWolf');
  });

  // Equal-Peer Dispatch & Circuit Breaker Isolation/Recovery
  it('Equal-peer dispatch has zero Primary/Fallback/priority bias and circuit breaker isolates then recovers', () => {
    const pLowPrio = makeFfProvider('alpha', { priority: 999, avgLatencyMs: 120, successCount: 10, failedCount: 0 });
    const pHighPrio = makeFfProvider('beta', { priority: 1, avgLatencyMs: 120, successCount: 10, failedCount: 0 });

    const scoreAlpha = computeProviderDispatchScore(pLowPrio, 'ME', { useLiveGuards: false });
    const scoreBeta = computeProviderDispatchScore(pHighPrio, 'ME', { useLiveGuards: false });
    assert.equal(scoreAlpha, scoreBeta, 'Priority number must NOT bias equal-peer dispatch score');

    const reg = {
      activeProviderId: 'beta',
      fallbackProviderId: 'alpha',
      aggregationMode: 'parallel_aggregate',
      providers: [pLowPrio, pHighPrio],
      supplementaryMobileVerso: { installed: false, enabled: false },
      supplementaryNexff: { installed: false, enabled: false },
      changeLogs: [],
    } as unknown as StoredApiProvidersRegistry;

    const { eligible } = selectEligibleParallelProviders(reg, 'ME', { useLiveGuards: true });
    assert.equal(eligible.length, 2);

    // Trip circuit breaker on alpha temporarily — never flips enabled=false
    const now = Date.now();
    recordProviderCircuitOutcome('alpha', { ok: false, httpStatus: 503, errorCode: 'PROVIDER_UNAVAILABLE' }, { failureThreshold: 2, baseCooldownMs: 1000, nowMs: now });
    recordProviderCircuitOutcome('alpha', { ok: false, httpStatus: 503, errorCode: 'PROVIDER_UNAVAILABLE' }, { failureThreshold: 2, baseCooldownMs: 1000, nowMs: now + 10 });
    assert.equal(pLowPrio.enabled, true, 'Circuit trip must never permanently disable provider');

    const duringOpen = selectEligibleParallelProviders(reg, 'ME', { useLiveGuards: true });
    assert.deepEqual(duringOpen.eligible.map((p) => p.id), ['beta']);
    assert.ok(duringOpen.skipped.some((s) => s.providerId === 'alpha' && s.reason === 'CIRCUIT_OPEN'));

    // After cooldown expires -> half_open probe allowed -> recovery closes circuit
    const probe = canAttemptProviderCircuit('alpha', now + 5000);
    assert.equal(probe.allowed, true);
    assert.equal(probe.state, 'half_open');
    const recovered = recordProviderCircuitOutcome('alpha', { ok: true, httpStatus: 200 }, { nowMs: now + 5100 });
    assert.equal(recovered.circuitState, 'closed');

    const { ordered } = selectOrderedProviders(reg, 'ME', { useLiveGuards: true });
    assert.equal(ordered.length, 2);
  });

  // Security & Zero-Leak Static Contract
  it('Security: public sanitization strips provider names/fieldSources and legacy Primary/Fallback routes return 410', () => {
    const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
    assert.match(serverSrc, /delete cloned\.providerName;/);
    assert.match(serverSrc, /delete cloned\.fieldSources;/);
    assert.match(serverSrc, /delete cloned\.providerDiagnostics;/);
    assert.match(serverSrc, /\/api\/admin\/api-manager\/test-all/);
    assert.match(serverSrc, /\/api\/admin\/pubg-providers\/test-all/);
    assert.match(serverSrc, /\/api\/admin\/api-manager\/providers\/:id\/activate[\s\S]{0,220}410/);
    assert.match(serverSrc, /\/api\/admin\/api-manager\/fallback[\s\S]{0,220}410/);
    assert.match(serverSrc, /\/api\/admin\/api-manager\/priority[\s\S]{0,220}410/);
    assert.match(serverSrc, /\/api\/admin\/pubg-providers\/:id\/activate[\s\S]{0,220}410/);

    const ffSrc = fs.readFileSync(path.resolve(process.cwd(), 'server/freefire.ts'), 'utf8');
    assert.ok(ffSrc.includes('selectEligibleParallelProviders'), 'server/freefire.ts must use selectEligibleParallelProviders');
    assert.ok(ffSrc.includes('aggregateFreeFireProviders'), 'server/freefire.ts must use aggregateFreeFireProviders');
    assert.ok(ffSrc.includes('export async function testAllApiProviders'), 'server/freefire.ts must export testAllApiProviders');
  });
});
