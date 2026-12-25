import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import {
  buildUserActivityRecord,
  captureClientTelemetry,
  extractEdgeGeolocation,
  getBufferedUserActivities,
  getLatestTelemetryForUser,
  parseBrowserDeviceInfo,
  resetClientTelemetryForTests,
  resolveClientIpInfo,
  validateScreenDimensions,
} from './clientTelemetry.ts';

function withEnv<T>(vars: Record<string, string | undefined>, fn: () => T): T {
  const previous: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(vars)) {
    previous[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    return fn();
  } finally {
    for (const [k, v] of Object.entries(previous)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

test('resolveClientIpInfo rejects spoofed headers from untrusted direct peers', () => {
  withEnv(
    {
      VERCEL: undefined,
      CLOUDFLARE_PROXY_TRUSTED: 'false',
      VERCEL_PROXY_TRUSTED: 'false',
    },
    () => {
      const info = resolveClientIpInfo({
        ip: '198.51.100.42',
        socket: { remoteAddress: '198.51.100.42' },
        headers: {
          'cf-connecting-ip': '203.0.113.9',
          'x-vercel-forwarded-for': '203.0.113.10',
          'x-real-ip': '203.0.113.11',
          'x-forwarded-for': '203.0.113.12, 198.51.100.42',
        },
      });
      assert.equal(info.ip, '198.51.100.42');
      assert.equal(info.ipVersion, 4);
      assert.equal(info.source, 'express_ip');
      assert.equal(info.behindTrustedProxy, false);
    }
  );
});

test('resolveClientIpInfo trusts Cloudflare IP and edge geo only when CLOUDFLARE_PROXY_TRUSTED=true', () => {
  withEnv(
    {
      VERCEL: undefined,
      CLOUDFLARE_PROXY_TRUSTED: 'true',
      VERCEL_PROXY_TRUSTED: 'false',
    },
    () => {
      const req = {
        ip: '127.0.0.1',
        socket: { remoteAddress: '127.0.0.1' },
        headers: {
          'cf-connecting-ip': '::ffff:203.0.113.55',
          'cf-ipcountry': 'DZ',
          'cf-region': 'Algiers',
          'cf-ipcity': 'Algiers',
          'cf-timezone': 'Africa/Algiers',
        },
      };
      const ipInfo = resolveClientIpInfo(req);
      assert.equal(ipInfo.ip, '203.0.113.55');
      assert.equal(ipInfo.source, 'cloudflare');
      assert.equal(ipInfo.ipVersion, 4);
      assert.equal(ipInfo.ipMasked, '203.0.113.x');

      const geo = extractEdgeGeolocation(req);
      assert.deepEqual(geo, {
        country: 'DZ',
        region: 'Algiers',
        city: 'Algiers',
        timezone: 'Africa/Algiers',
        source: 'cloudflare_edge',
      });
    }
  );
});

test('resolveClientIpInfo trusts Vercel IPv6 and decodes Vercel edge geolocation headers', () => {
  withEnv(
    {
      VERCEL: '1',
      CLOUDFLARE_PROXY_TRUSTED: 'false',
    },
    () => {
      const req = {
        ip: '10.0.0.1',
        socket: { remoteAddress: '10.0.0.1' },
        headers: {
          'x-vercel-forwarded-for': '2001:db8:85a3::8a2e:370:7334',
          'x-vercel-ip-country': 'FR',
          'x-vercel-ip-country-region': 'IDF',
          'x-vercel-ip-city': 'Saint-%C3%89tienne',
          'x-vercel-ip-timezone': 'Europe/Paris',
        },
      };
      const ipInfo = resolveClientIpInfo(req);
      assert.equal(ipInfo.ip, '2001:db8:85a3::8a2e:370:7334');
      assert.equal(ipInfo.ipVersion, 6);
      assert.equal(ipInfo.source, 'vercel');

      const geo = extractEdgeGeolocation(req);
      assert.equal(geo.country, 'FR');
      assert.equal(geo.region, 'IDF');
      assert.equal(geo.city, 'Saint-Étienne');
      assert.equal(geo.timezone, 'Europe/Paris');
      assert.equal(geo.source, 'vercel_edge');
    }
  );
});

test('extractEdgeGeolocation returns null fields when unavailable and ignores XX sentinel', () => {
  withEnv(
    {
      VERCEL: undefined,
      CLOUDFLARE_PROXY_TRUSTED: 'true',
      GEOIP_API_KEY: undefined,
      IPINFO_TOKEN: undefined,
    },
    () => {
      const geo = extractEdgeGeolocation({
        socket: { remoteAddress: '127.0.0.1' },
        headers: { 'cf-ipcountry': 'XX' },
      });
      assert.deepEqual(geo, {
        country: null,
        region: null,
        city: null,
        timezone: null,
        source: 'unavailable',
      });
    }
  );
});

test('parseBrowserDeviceInfo parses browser-reported UA accurately and labels source', () => {
  const desktop = parseBrowserDeviceInfo(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    validateScreenDimensions(1920, 1080)
  );
  assert.equal(desktop.source, 'browser_reported');
  assert.equal(desktop.browser, 'Chrome 131.0');
  assert.equal(desktop.os, 'Windows 10/11');
  assert.equal(desktop.deviceCategory, 'desktop');
  assert.equal(desktop.screenDimensions, '1920x1080');

  const mobile = parseBrowserDeviceInfo(
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
    validateScreenDimensions(50, 50) // invalid, should become null
  );
  assert.equal(mobile.browser, 'Safari 18.1');
  assert.equal(mobile.os, 'iOS 18.1');
  assert.equal(mobile.deviceCategory, 'mobile');
  assert.equal(mobile.screenDimensions, null);

  const bot = parseBrowserDeviceInfo('curl/8.5.0');
  assert.equal(bot.deviceCategory, 'bot');
});

test('captureClientTelemetry and buildUserActivityRecord store UTC timestamps and link user IDs', async () => {
  resetClientTelemetryForTests();
  const snap = await captureClientTelemetry(
    {
      ip: '198.51.100.77',
      socket: { remoteAddress: '198.51.100.77' },
      headers: {
        'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) Gecko/20100101 Firefox/133.0',
      },
    },
    { screenWidth: 1440, screenHeight: 900, skipExternalGeo: true }
  );

  assert.match(snap.capturedAtUtc, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  const record = buildUserActivityRecord({
    userId: 'user-123',
    userEmail: 'PLAYER@EXAMPLE.COM',
    action: 'login_success',
    status: 'success',
    detail: 'Authenticated via password',
    telemetry: snap,
  });

  assert.equal(record.userEmail, 'player@example.com');
  assert.equal(record.deviceSource, 'browser_reported');
  assert.equal(record.country, null);
  assert.equal(getBufferedUserActivities(5).length, 1);
  assert.equal(getLatestTelemetryForUser('user-123')?.id, record.id);
});

test('new user creation paths no longer fabricate placeholder phone 0550000000', () => {
  const serverSource = fs.readFileSync(path.resolve('server.ts'), 'utf8');
  const supabaseSource = fs.readFileSync(path.resolve('server/supabase.ts'), 'utf8');
  assert.equal(serverSource.includes("|| '0550000000'"), false);
  assert.equal(serverSource.includes("phone: '0550000000'"), false);
  assert.equal(supabaseSource.includes("phone: '0550000000'"), false);
});
