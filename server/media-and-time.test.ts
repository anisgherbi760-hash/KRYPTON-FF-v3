import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatAlgiersParts,
  normalizeTimestampToUtcIso,
  parseExactUtcTimestamp,
} from './dateTime.ts';
import {
  formatAlgiersDate,
  formatAlgiersDateTime,
  formatAlgiersExactParts,
  formatAlgiersTime,
  getTodayAlgiersDateKey,
  normalizeUtcDateInput,
} from '../src/lib/dateTime.ts';
import {
  buildCandidateCdnUrlsForItemId,
  clearImageValidationCache,
  isKnownBrokenImageUrl,
  isSafeDisplayImageUrl,
  resolveFirstVerifiedImageUrl,
  verifyLiveImageUrl,
  type FreeFireAssetKind,
  type ImageProbeFn,
} from './providers/image-validator.ts';
import {
  mergeProviderResults,
  normalizeProviderResponse,
} from './provider-aggregation.service.ts';
import { enrichPrimaryProfileImages } from './providers/nexff-provider.ts';
import type { FreeFireAccountProfile } from '../src/types/krypton.ts';

test('banner normalization extracts heterogeneous provider fields and keeps safe proxy URLs', () => {
  const fromSnake = normalizeProviderResponse({
    uid: '123456789',
    nickname: 'Alpha',
    banner_image: 'https://cdn.example.com/banners/901000010.png',
    avatar_image: 'https://cdn.example.com/avatars/902000010.png',
    equipped_banner_id: 901000010,
  });
  assert.equal(fromSnake.bannerUrl, 'https://cdn.example.com/banners/901000010.png');
  assert.equal(fromSnake.avatarUrl, 'https://cdn.example.com/avatars/902000010.png');

  const fromMediaInfo = normalizeProviderResponse({
    uid: '123456789',
    nickname: 'Beta',
    mediaInfo: {
      bannerUrl: 'https://cdn.example.com/media/banner.webp',
      avatarUrl: 'https://cdn.example.com/media/avatar.webp',
    },
  });
  assert.equal(fromMediaInfo.bannerUrl, 'https://cdn.example.com/media/banner.webp');
  assert.equal(fromMediaInfo.avatarUrl, 'https://cdn.example.com/media/avatar.webp');

  const fromProxy = normalizeProviderResponse({
    uid: '123456789',
    nickname: 'Gamma',
    bannerUrl: '/api/freefire/image?type=banner&uid=123456789',
    avatarUrl: '/api/freefire/image?type=avatar&uid=123456789',
  });
  assert.equal(fromProxy.bannerUrl, '/api/freefire/image?type=banner&uid=123456789');
  assert.equal(fromProxy.avatarUrl, '/api/freefire/image?type=avatar&uid=123456789');

  const fromBroken = normalizeProviderResponse({
    uid: '123456789',
    nickname: 'Delta',
    bannerUrl: 'https://gameskinbo.com/api/banner/?uid=123456789',
  });
  assert.equal(fromBroken.bannerUrl, undefined);
});

test('mergeProviderResults rejects broken gameskinbo banner and prefers direct HTTPS over proxy', () => {
  const { profile } = mergeProviderResults('123456789', 'ME', [
    {
      providerId: 'p1',
      providerName: 'Provider 1',
      regionSent: 'ME',
      httpStatus: 200,
      latencyMs: 90,
      fetchedAt: '2026-06-15T12:00:00.000Z',
      data: {
        uid: '123456789',
        nickname: 'PlayerOne',
        level: 65,
        bannerUrl: 'https://gameskinbo.com/api/banner/?uid=123456789',
      },
    },
    {
      providerId: 'p2',
      providerName: 'Provider 2',
      regionSent: 'ME',
      httpStatus: 200,
      latencyMs: 110,
      fetchedAt: '2026-06-15T12:00:00.000Z',
      data: {
        uid: '123456789',
        nickname: 'PlayerOne',
        level: 65,
        bannerUrl: '/api/freefire/image?type=banner&uid=123456789',
      },
    },
    {
      providerId: 'p3',
      providerName: 'Provider 3',
      regionSent: 'ME',
      httpStatus: 200,
      latencyMs: 140,
      fetchedAt: '2026-06-15T12:00:00.000Z',
      data: {
        uid: '123456789',
        nickname: 'PlayerOne',
        level: 65,
        bannerUrl: 'https://cdn.jsdelivr.net/gh/90xExe/FreeFireAllIconBy90x@main/BANNERS/901000010.png',
      },
    },
  ]);

  assert.equal(
    profile.bannerUrl,
    'https://cdn.jsdelivr.net/gh/90xExe/FreeFireAllIconBy90x@main/BANNERS/901000010.png'
  );
  assert.equal(isKnownBrokenImageUrl('https://gameskinbo.com/api/banner/?uid=123456789'), true);
  assert.equal(isSafeDisplayImageUrl('https://gameskinbo.com/api/banner/?uid=123456789'), false);
  assert.equal(isSafeDisplayImageUrl('/api/freefire/image?type=banner&uid=123456789'), true);
  assert.equal(isSafeDisplayImageUrl('javascript:alert(1)'), false);
});

test('image-validator builds CDN candidates for all asset kinds and rejects invalid IDs', () => {
  const kinds: FreeFireAssetKind[] = [
    'avatar',
    'banner',
    'outfit',
    'bundle',
    'weapon',
    'vehicle',
    'emote',
    'pet',
    'badge',
    'pin',
    'character',
  ];

  for (const kind of kinds) {
    const urls = buildCandidateCdnUrlsForItemId('901000010', kind);
    assert.ok(urls.length >= 2, `expected candidates for ${kind}`);
    for (const u of urls) {
      assert.ok(u.startsWith('https://'), `expected HTTPS URL for ${kind}: ${u}`);
      assert.ok(u.includes('901000010'), `expected item ID in URL for ${kind}: ${u}`);
    }
  }

  assert.deepEqual(buildCandidateCdnUrlsForItemId('abc', 'weapon'), []);
  assert.deepEqual(buildCandidateCdnUrlsForItemId('12', 'banner'), []);
  assert.deepEqual(buildCandidateCdnUrlsForItemId('', 'emote'), []);
});

test('verifyLiveImageUrl retries 403 with GET Range and caches results', async () => {
  clearImageValidationCache();
  const calls: Array<{ method: string; range?: string | null }> = [];
  const mockFetch: ImageProbeFn = async (_url, init) => {
    const method = String(init?.method || 'GET');
    const headers = init?.headers as Record<string, string> | undefined;
    calls.push({ method, range: headers?.Range ?? null });
    if (method === 'HEAD') {
      return {
        ok: false,
        status: 403,
        headers: { get: () => null },
      };
    }
    return {
      ok: true,
      status: 206,
      headers: { get: (k) => (k.toLowerCase() === 'content-type' ? 'image/png' : null) },
    };
  };

  const url = 'https://cdn.example.com/item/901000099.png';
  const first = await verifyLiveImageUrl(url, { fetchImpl: mockFetch });
  const second = await verifyLiveImageUrl(url, { fetchImpl: mockFetch });
  assert.equal(first, url);
  assert.equal(second, url);
  assert.deepEqual(calls, [
    { method: 'HEAD', range: null },
    { method: 'GET', range: 'bytes=0-1023' },
  ]);

  clearImageValidationCache();
  const best = await resolveFirstVerifiedImageUrl(
    [
      'https://gameskinbo.com/api/banner/?uid=1',
      'https://cdn.example.com/item/missing.png',
      'https://cdn.example.com/item/good.webp',
    ],
    {
      fetchImpl: async (u) => ({
        ok: u.endsWith('good.webp'),
        status: u.endsWith('good.webp') ? 200 : 404,
        headers: {
          get: (k) =>
            k.toLowerCase() === 'content-type' && u.endsWith('good.webp')
              ? 'image/webp'
              : 'text/plain',
        },
      }),
    }
  );
  assert.equal(best, 'https://cdn.example.com/item/good.webp');
});

test('enrichPrimaryProfileImages resolves banner from decorations/bannerId and deduplicates probes', async () => {
  clearImageValidationCache();
  const hitCounts = new Map<string, number>();
  const mockFetch: ImageProbeFn = async (url) => {
    hitCounts.set(url, (hitCounts.get(url) || 0) + 1);
    const isOk =
      url.includes('/BANNERS/901000055.png') ||
      url.includes('/icons/902000055.png') ||
      url.includes('/Item-icons/907100055.webp');
    return {
      ok: isOk,
      status: isOk ? 200 : 404,
      headers: {
        get: (k) => (k.toLowerCase() === 'content-type' && isOk ? 'image/png' : 'text/plain'),
      },
    };
  };

  const profile = {
    uid: '123456789',
    nickname: 'Tester',
    region: 'ME',
    level: 50,
    exp: 1000,
    likes: 500,
    checkedAt: '2026-06-15T12:00:00.000Z',
    banStatus: 'Clean',
    dataSource: 'live-api',
    bannerId: '901000055',
    avatarId: '902000055',
    bannerUrl: 'https://gameskinbo.com/api/banner/?uid=123456789',
    equippedItems: [
      { id: '907100055', name: 'AK Skin', category: 'weapon', imageUrl: '' },
      { id: '907100055', name: 'AK Skin Dup', category: 'weapon', imageUrl: '' },
    ],
    decorations: [{ id: '901000055', name: 'Hero Banner', category: 'banner' }],
  } as FreeFireAccountProfile;

  const enriched = await enrichPrimaryProfileImages(profile, { imageProbeImpl: mockFetch });
  assert.equal(
    enriched.bannerUrl,
    'https://cdn.jsdelivr.net/gh/90xExe/FreeFireAllIconBy90x@main/BANNERS/901000055.png'
  );
  assert.equal(
    enriched.avatarUrl,
    'https://cdn.jsdelivr.net/gh/TSun-FreeFire/TSun-FF-Avatar-And-Banners@main/icons/902000055.png'
  );
  assert.equal(
    enriched.equippedItems?.[0]?.imageUrl,
    'https://cdn.jsdelivr.net/gh/AfnanTawsif/ff-catalog@main/Item-icons/907100055.webp'
  );
  assert.equal(
    enriched.equippedItems?.[1]?.imageUrl,
    'https://cdn.jsdelivr.net/gh/AfnanTawsif/ff-catalog@main/Item-icons/907100055.webp'
  );

  for (const [url, count] of hitCounts) {
    assert.equal(count, 1, `expected single probe per URL, got ${count} for ${url}`);
  }
});

test('UTC normalization handles seconds, milliseconds, naive UTC, and date-only consistently', () => {
  const sec = parseExactUtcTimestamp(1631458438);
  const ms = parseExactUtcTimestamp(1631458438000);
  const naive = parseExactUtcTimestamp('2021-09-12 14:53:58');
  const isoZ = parseExactUtcTimestamp('2021-09-12T14:53:58Z');

  assert.equal(sec?.iso, '2021-09-12T14:53:58.000Z');
  assert.equal(ms?.iso, '2021-09-12T14:53:58.000Z');
  assert.equal(naive?.iso, '2021-09-12T14:53:58.000Z');
  assert.equal(isoZ?.iso, '2021-09-12T14:53:58.000Z');
  assert.equal(sec?.date, '2021-09-12');
  assert.equal(sec?.time, '14:53:58');
  assert.equal(sec?.timezone, 'UTC');

  assert.equal(normalizeTimestampToUtcIso('1631458438'), '2021-09-12T14:53:58.000Z');
  assert.equal(normalizeTimestampToUtcIso('1631458438000'), '2021-09-12T14:53:58.000Z');

  const dateOnly = parseExactUtcTimestamp('2021-09-12');
  assert.equal(dateOnly?.dateOnly, true);
  assert.equal(dateOnly?.date, '2021-09-12');
  assert.equal(dateOnly?.time, '');

  assert.equal(parseExactUtcTimestamp('invalid'), undefined);
  assert.equal(parseExactUtcTimestamp(0), undefined);
  assert.equal(parseExactUtcTimestamp(12345), undefined);
});

test('Africa/Algiers formatting converts UTC+1 accurately for winter, summer, midnight rollover, and avoids double conversion', () => {
  // Winter UTC timestamp
  const winter = formatAlgiersParts('2025-01-15T10:20:30Z');
  assert.deepEqual(winter, {
    date: '2025-01-15',
    time: '11:20:30',
    timezone: 'Africa/Algiers (UTC+01:00)',
  });

  // Summer UTC timestamp (Algeria has NO DST, stays UTC+01:00)
  const summer = formatAlgiersParts('2025-07-15T10:20:30Z');
  assert.deepEqual(summer, {
    date: '2025-07-15',
    time: '11:20:30',
    timezone: 'Africa/Algiers (UTC+01:00)',
  });

  // Midnight rollover in Africa/Algiers
  assert.equal(formatAlgiersDateTime('2025-12-31T23:30:15Z'), '2026-01-01 00:30:15');
  assert.equal(formatAlgiersDate('2025-12-31T23:30:15Z'), '2026-01-01');
  assert.equal(formatAlgiersTime('2025-12-31T23:30:15Z', { includeTz: true }), '00:30:15 DZ');
  assert.equal(getTodayAlgiersDateKey(new Date('2025-12-31T23:30:15Z')), '2026-01-01');

  // Calling frontend helpers on offset +01:00 string MUST NOT double-convert (+2h)
  assert.equal(
    formatAlgiersDateTime('2025-07-15T11:20:30+01:00'),
    '2025-07-15 11:20:30'
  );

  // Unix seconds & ms produce identical Algiers formatted output
  assert.equal(formatAlgiersDateTime(1631458438), '2021-09-12 15:53:58');
  assert.equal(formatAlgiersDateTime(1631458438000), '2021-09-12 15:53:58');
  assert.equal(formatAlgiersDateTime('2021-09-12 14:53:58'), '2021-09-12 15:53:58');

  // Date-only preserves null time so UI never fabricates 00:00:00 / 01:00:00
  const dateOnlyParts = formatAlgiersExactParts('2021-09-12');
  assert.equal(dateOnlyParts.available, true);
  assert.equal(dateOnlyParts.date, '2021-09-12');
  assert.equal(dateOnlyParts.time, null);
  assert.equal(normalizeUtcDateInput('2021-09-12')?.dateOnly, true);

  // Missing accountCreatedAt stays unavailable (never substitutes checkedAt)
  const missing = mergeProviderResults('123456789', 'ME', [
    {
      providerId: 'p1',
      providerName: 'Provider 1',
      regionSent: 'ME',
      httpStatus: 200,
      latencyMs: 80,
      fetchedAt: '2026-06-15T12:00:00.000Z',
      data: {
        uid: '123456789',
        nickname: 'NoCreatedAt',
        level: 40,
      },
    },
  ]);
  assert.equal(missing.profile.accountCreatedAt, undefined);
});
