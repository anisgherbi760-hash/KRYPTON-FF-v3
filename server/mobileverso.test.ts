import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FreeFireAccountProfile } from '../src/types/krypton.ts';
import {
  MobileVersoProvider,
  clearMobileVersoCache,
  computeExactAccountAge,
  getDefaultMobileVersoConfig,
  mergeMobileVersoIntoProfile,
  parseExactTimestamp,
} from './providers/mobileverso-provider.ts';

function makePrimaryProfile(overrides: Partial<FreeFireAccountProfile> = {}): FreeFireAccountProfile {
  return {
    uid: '3969086595',
    nickname: 'AuraAuthoritative',
    region: 'ME',
    accountRegion: 'ME',
    level: 68,
    likes: 12450,
    brRank: '309',
    csRank: '312',
    guildName: 'SUPER_NOVA',
    guildId: '3102353453',
    guildCaptainId: '2807299851',
    accountCreatedAt: '2021-09-12T14:53:58.000Z',
    accountCreatedDate: '2021-09-12',
    accountCreatedTime: '14:53:58',
    accountCreatedTimezone: 'UTC',
    lastLogin: '2026-12-04T09:46:56.000Z',
    lastLoginDate: '2026-12-04',
    lastLoginTime: '09:46:56',
    lastLoginTimezone: 'UTC',
    banStatus: 'Clean',
    dataSource: 'live-api',
    providerName: 'AuraFFX (DevYasinX) FF API',
    checkedAt: '2026-12-18T12:00:00.000Z',
    cached: false,
    ...overrides,
  };
}

function makeStructuredHtmlFixture(): string {
  const nextData = {
    props: {
      pageProps: {
        player: {
          uid: '3969086595',
          nickname: 'MobileVersoPlayer',
          region: 'ME',
          level: 10,
          likes: 5,
          createdAt: '2021-09-12T11:53:58-03:00',
          lastLoginAt: 1796377616,
          titleName: 'Grand Veteran',
          guild: {
            id: '9999999',
            name: 'SHOULD_NOT_OVERRIDE',
            captainId: '7777777',
            captainName: 'CaptainMV',
            captainLevel: 79,
          },
          images: {
            avatar: 'https://cdn.example.com/ff/avatar.png',
            banner: 'https://cdn.example.com/ff/banner.png',
            character: 'https://cdn.example.com/ff/char.png',
            pet: 'https://cdn.example.com/ff/pet.png',
            ranks: {
              br: 'https://cdn.example.com/ff/br-rank.png',
              cs: 'https://cdn.example.com/ff/cs-rank.png',
            },
            weapons: [
              { id: '907100101', name: 'AK47 Draco', rarity: 'Mythic', imageUrl: 'https://cdn.example.com/ff/ak.png' },
            ],
            emotes: [
              { id: '909000010', name: 'Booyah Dance', rarity: 'Epic', imageUrl: 'https://cdn.example.com/ff/emote.png' },
            ],
            arrivalAnimations: [
              { id: '912000001', name: 'Storm Arrival', rarity: 'Legendary', imageUrl: 'https://cdn.example.com/ff/anim.png' },
            ],
          },
          statistics: {
            solo: { matches: 120, wins: 14, kills: 310, headshots: 88, winRate: 11.7 },
            duo: { matches: 240, wins: 31, kills: 610, damage: 185000 },
            squad: { matches: 890, wins: 162, kills: 2440, mvps: 112 },
            clashSquad: { matches: 510, wins: 298, kills: 1620, stars: 43, rank: 'Heroic' },
          },
        },
      },
    },
  };
  return `<!doctype html><html><head><title>Player</title><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(nextData)}</script></head><body>OK</body></html>`;
}

test('MobileVersoProvider parses __NEXT_DATA__ HTML fixture across lookup/getProfile/getImages/getStatistics', async () => {
  clearMobileVersoCache();
  let calls = 0;
  const provider = new MobileVersoProvider(getDefaultMobileVersoConfig({ cacheTtlSeconds: 60 }), {
    fetchImpl: async () => {
      calls += 1;
      return new Response(makeStructuredHtmlFixture(), {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    },
  });

  const profileRes = await provider.getProfile('3969086595');
  assert.equal(profileRes.ok, true);
  if (!profileRes.ok) return;
  assert.equal(profileRes.data.nickname, 'MobileVersoPlayer');
  assert.equal(profileRes.data.titleName, 'Grand Veteran');
  assert.equal(profileRes.data.accountCreated?.date, '2021-09-12');
  assert.equal(profileRes.data.accountCreated?.timezone, 'UTC-03:00');
  assert.equal(profileRes.data.statistics.brStatistics.length, 3);
  assert.equal(profileRes.data.statistics.csStatistics?.wins, 298);

  // Subsequent calls hit cache
  const imgsRes = await provider.getImages('3969086595');
  const statsRes = await provider.getStatistics('3969086595');
  assert.equal(calls, 1);
  assert.equal(imgsRes.ok, true);
  assert.equal(statsRes.ok, true);
  if (imgsRes.ok) {
    assert.equal(imgsRes.data.emotes.length, 1);
    assert.equal(imgsRes.data.arrivalAnimations.length, 1);
    assert.equal(imgsRes.data.equippedItems.length, 1);
    assert.equal(imgsRes.data.rankImages?.br, 'https://cdn.example.com/ff/br-rank.png');
  }
  if (statsRes.ok) {
    assert.equal(statsRes.data.brStatistics.find((s) => s.mode === 'squad')?.kills, 2440);
  }
});

test('MobileVersoProvider handles Cloudflare 403, 404, 429, 500, 502, 503, 504, redirects, invalid HTML, timeout, invalid UID, and disabled state', async () => {
  clearMobileVersoCache();

  // Disabled -> zero requests
  const disabledProvider = new MobileVersoProvider(getDefaultMobileVersoConfig({ enabled: false }), {
    fetchImpl: async () => {
      throw new Error('Must not fetch when disabled');
    },
  });
  const disabledRes = await disabledProvider.lookup('3969086595');
  assert.equal(disabledRes.ok, false);
  if (!disabledRes.ok) assert.equal(disabledRes.code, 'DISABLED');

  // Invalid UID -> zero requests
  const invalidUidProvider = new MobileVersoProvider(getDefaultMobileVersoConfig(), {
    fetchImpl: async () => {
      throw new Error('Must not fetch on invalid UID');
    },
  });
  const invalidRes = await invalidUidProvider.lookup('not-a-uid');
  assert.equal(invalidRes.ok, false);
  if (!invalidRes.ok) assert.equal(invalidRes.code, 'INVALID_UID');

  // Cloudflare 403 explicitly flagged without bypass
  const cfProvider = new MobileVersoProvider(getDefaultMobileVersoConfig({ cacheTtlSeconds: 0 }), {
    fetchImpl: async () =>
      new Response('<html><title>Attention Required! | Cloudflare</title></html>', {
        status: 403,
        headers: { 'content-type': 'text/html' },
      }),
  });
  const cfHealth = await cfProvider.healthCheck({ testUid: '3969086595' });
  assert.equal(cfHealth.ok, false);
  assert.equal(cfHealth.httpStatus, 403);
  assert.match(cfHealth.statusLabel, /Cloudflare/i);

  const cfLookup = await cfProvider.lookup('3969086595', 'ME', { bypassCache: true });
  assert.equal(cfLookup.ok, false);
  if (!cfLookup.ok) {
    assert.equal(cfLookup.code, 'BLOCKED_403');
    assert.equal(cfLookup.accessPolicyStatus, 'blocked_cloudflare_403');
  }

  // HTTP error statuses
  const statusCases: Array<[number, string]> = [
    [404, 'NOT_FOUND_404'],
    [429, 'RATE_LIMITED_429'],
    [500, 'UPSTREAM_5XX'],
    [502, 'UPSTREAM_5XX'],
    [503, 'UPSTREAM_5XX'],
    [504, 'TIMEOUT_504'],
    [302, 'HTML_UNEXPECTED'],
  ];
  for (const [status, expectedCode] of statusCases) {
    const p = new MobileVersoProvider(getDefaultMobileVersoConfig({ cacheTtlSeconds: 0 }), {
      fetchImpl: async () =>
        new Response(status === 302 ? '' : 'error', {
          status,
          headers: { 'content-type': 'text/plain' },
        }),
    });
    const r = await p.lookup('3969086595', 'ME', { bypassCache: true });
    assert.equal(r.ok, false, `Expected failure for HTTP ${status}`);
    if (!r.ok) assert.equal(r.code, expectedCode, `Unexpected code for HTTP ${status}`);
  }

  // HTML without structured data
  const emptyHtml = new MobileVersoProvider(getDefaultMobileVersoConfig({ cacheTtlSeconds: 0 }), {
    fetchImpl: async () =>
      new Response('<!doctype html><html><body><div>No structured data here</div></body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      }),
  });
  const htmlRes = await emptyHtml.lookup('3969086595', 'ME', { bypassCache: true });
  assert.equal(htmlRes.ok, false);
  if (!htmlRes.ok) assert.equal(htmlRes.code, 'HTML_UNEXPECTED');

  // Timeout abort
  const timeoutProvider = new MobileVersoProvider(getDefaultMobileVersoConfig({ cacheTtlSeconds: 0 }), {
    fetchImpl: async () => {
      const e = new Error('The operation was aborted due to timeout');
      e.name = 'TimeoutError';
      throw e;
    },
  });
  const tRes = await timeoutProvider.lookup('3969086595', 'ME', { bypassCache: true });
  assert.equal(tRes.ok, false);
  if (!tRes.ok) {
    assert.equal(tRes.code, 'TIMEOUT_504');
    assert.equal(tRes.status, 504);
  }
});

test('MobileVersoProvider testImageAccess verifies reachable vs missing images', async () => {
  clearMobileVersoCache();
  const provider = new MobileVersoProvider(getDefaultMobileVersoConfig({ cacheTtlSeconds: 0 }), {
    fetchImpl: async () =>
      new Response(makeStructuredHtmlFixture(), {
        status: 200,
        headers: { 'content-type': 'text/html' },
      }),
    imageProbeImpl: async (url) => ({
      ok: url.includes('avatar') || url.includes('banner'),
      status: url.includes('avatar') || url.includes('banner') ? 200 : 404,
      headers: { get: () => 'image/png' },
    }),
  });

  const imgCheck = await provider.testImageAccess('3969086595');
  assert.equal(imgCheck.ok, true);
  assert.equal(imgCheck.imagesReachable, 2);
  assert.ok(imgCheck.imagesChecked >= 4);
});

test('parseExactTimestamp preserves offsets, converts unix sec/ms, and never fabricates time on date-only strings', () => {
  const iso = parseExactTimestamp('2021-09-12T14:53:58.000Z');
  assert.equal(iso?.date, '2021-09-12');
  assert.equal(iso?.time, '14:53:58');
  assert.equal(iso?.timezone, 'UTC');

  const offset = parseExactTimestamp('2021-09-12T11:53:58-03:00');
  assert.equal(offset?.timezone, 'UTC-03:00');
  assert.equal(offset?.time, '14:53:58');

  const unixSec = parseExactTimestamp(1631458438);
  assert.equal(unixSec?.date, '2021-09-12');
  assert.equal(unixSec?.time, '14:53:58');

  const unixMs = parseExactTimestamp(1631458438000);
  assert.equal(unixMs?.date, '2021-09-12');
  assert.equal(unixMs?.time, '14:53:58');

  const dateOnly = parseExactTimestamp('2020-05-01');
  assert.equal(dateOnly?.date, '2020-05-01');
  assert.equal(dateOnly?.time, '');
  assert.match(dateOnly?.timezone || '', /time unavailable/i);

  const age = computeExactAccountAge('2021-09-12T14:53:58.000Z', new Date('2026-12-18T14:53:58.000Z'));
  assert.equal(age?.years, 5);
  assert.equal(age?.months, 3);
  assert.equal(age?.days, 6);
  assert.ok((age?.totalDays || 0) > 1900);
});

test('mergeMobileVersoIntoProfile never overwrites AuraFFX authoritative fields and enriches missing data', () => {
  const provider = new MobileVersoProvider();
  const normalized = provider.normalizeResponse(
    {
      uid: '3969086595',
      nickname: 'MV_SHOULD_NOT_WIN',
      level: 1,
      likes: 2,
      titleName: 'Grand Veteran',
      guild: { id: '000', name: 'WRONG_GUILD', captainId: '000', captainName: 'RealCaptain', captainLevel: 80 },
      images: {
        avatar: 'https://cdn.example.com/ff/avatar.png',
        emotes: [{ id: '909000010', name: 'Booyah Dance', imageUrl: 'https://cdn.example.com/ff/emote.png' }],
      },
      statistics: {
        solo: { matches: 50, wins: 5, kills: 100 },
        clashSquad: { matches: 200, wins: 120, kills: 700 },
      },
    },
    '3969086595',
    { sourceUrl: 'https://mobileverso.com.br/en/freefire/player/3969086595', httpStatus: 200, contentType: 'text/html', latencyMs: 120 }
  );
  assert.ok(normalized);

  const merged = mergeMobileVersoIntoProfile(makePrimaryProfile(), normalized!, 'auraffx');
  assert.equal(merged.nickname, 'AuraAuthoritative');
  assert.equal(merged.level, 68);
  assert.equal(merged.likes, 12450);
  assert.equal(merged.guildName, 'SUPER_NOVA');
  assert.equal(merged.guildCaptainId, '2807299851');
  // Enriched missing fields
  assert.equal(merged.titleName, 'Grand Veteran');
  assert.equal(merged.guildCaptainName, 'RealCaptain');
  assert.equal(merged.guildCaptainLevel, 80);
  assert.equal(merged.avatarUrl, 'https://cdn.example.com/ff/avatar.png');
  assert.equal(merged.emotes?.length, 1);
  assert.equal(merged.brStatistics?.length, 1);
  assert.equal(merged.csStatistics?.wins, 120);
  assert.equal(merged.fieldSources?.nickname, 'auraffx');
  assert.equal(merged.fieldSources?.titleName, 'mobileverso');
  assert.equal(merged.fieldSources?.brStatistics, 'mobileverso');
  assert.deepEqual(merged.supplementarySourcesUsed, ['mobileverso']);
});
