import assert from 'node:assert/strict';
import fs from 'node:fs';
import type http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, test } from 'node:test';

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'krypton-vpn-test-'));
process.env.DATA_DIR = tempDataDir;
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.SUPABASE_ANON_KEY = '';
process.env.SESSION_SECRET = 'vpn_test_session_secret_with_at_least_32_characters_xyz';
process.env.ADMIN_EMAIL = 'admin-vpn@krypton-ff.test';
process.env.TRUSTED_PROXY_HOPS = '1';
process.env.VPN_DETECTION_API_KEY = '';

const { createApp } = await import('../server.ts');
const { getDb, saveDb } = await import('./store.ts');
const { hashPassword, signAuthToken } = await import('./auth.ts');
const {
  clearVpnIpCache,
  clearVpnStateCache,
  createDefaultVpnConfig,
  createDefaultVpnStats,
  evaluateIpAccess,
  renderVpnBlockedHtml,
  resolveTrustedClientIp,
  saveVpnProtectionState,
  toPublicVpnConfig,
  updateVpnProtectionConfig,
} = await import('./vpn-protection.ts');
const { encryptSecret } = await import('./crypto.ts');

let server: http.Server;
let baseUrl = '';

const adminUserId = 'aaaa1111-1111-4111-8111-111111111111';
const normalUserId = 'bbbb2222-2222-4222-8222-222222222222';

function makeState(overrides?: Partial<ReturnType<typeof createDefaultVpnConfig>>) {
  return {
    config: {
      ...createDefaultVpnConfig(),
      enabled: true,
      provider: 'vpnapi' as const,
      encryptedApiKey: encryptSecret('super-secret-vpn-key-9876'),
      apiKeyLast4: '9876',
      ...overrides,
    },
    stats: createDefaultVpnStats(),
    recentLogs: [],
  };
}

function mockJsonFetch(payload: unknown, status = 200): typeof fetch {
  return (async () =>
    new Response(JSON.stringify(payload), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })) as typeof fetch;
}

before(async () => {
  const db = getDb();
  const now = new Date().toISOString();
  db.users = [
    {
      id: adminUserId,
      username: 'vpn_admin',
      fullName: 'VPN Admin',
      email: 'admin-vpn@krypton-ff.test',
      phone: '0550000100',
      role: 'admin',
      status: 'active',
      passwordHash: hashPassword('AdminPass#12345'),
      emailVerified: true,
      verificationToken: null,
      verificationExpiresAt: null,
      resetToken: null,
      resetExpiresAt: null,
      authProvider: 'local',
      termsAcceptedAt: now,
      lastLoginAt: now,
      tokenVersion: 1,
      createdAt: now,
    },
    {
      id: normalUserId,
      username: 'regular_player',
      fullName: 'Regular Player',
      email: 'player-vpn@krypton-ff.test',
      phone: '0550000200',
      role: 'user',
      status: 'active',
      passwordHash: hashPassword('UserPass#12345'),
      emailVerified: true,
      verificationToken: null,
      verificationExpiresAt: null,
      resetToken: null,
      resetExpiresAt: null,
      authProvider: 'local',
      termsAcceptedAt: now,
      lastLoginAt: now,
      tokenVersion: 1,
      createdAt: now,
    },
  ];
  saveDb();

  const app = await createApp({ enableFrontend: false });
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
  fs.rmSync(tempDataDir, { recursive: true, force: true });
});

beforeEach(() => {
  clearVpnIpCache();
  clearVpnStateCache();
});

test('blocks simulated VPN connection via vpnapi provider', async () => {
  const state = makeState({ provider: 'vpnapi' });
  const res = await evaluateIpAccess({
    ip: '104.16.132.10',
    stateOverride: state,
    fetchFn: mockJsonFetch({
      security: { vpn: true, proxy: false, tor: false, relay: false },
      location: { country_code: 'DE' },
      network: { autonomous_system_number: 'AS12345', autonomous_system_organization: 'NordVPN' },
    }),
  });
  assert.equal(res.blocked, true);
  assert.equal(res.reason, 'VPN');
  assert.equal(res.country, 'DE');
  assert.equal(state.stats.vpnBlocked, 1);
  assert.equal(state.stats.totalBlocked, 1);
});

test('blocks simulated HTTP/SOCKS Proxy via proxycheck provider', async () => {
  const state = makeState({ provider: 'proxycheck' });
  const res = await evaluateIpAccess({
    ip: '104.16.132.11',
    stateOverride: state,
    fetchFn: mockJsonFetch({
      '104.16.132.11': {
        proxy: 'yes',
        type: 'SOCKS5 Proxy',
        isocode: 'NL',
        asn: 'AS64500',
        provider: 'ProxyNet',
      },
    }),
  });
  assert.equal(res.blocked, true);
  assert.equal(res.reason, 'PROXY');
  assert.equal(state.stats.proxyBlocked, 1);
});

test('blocks Tor exit node', async () => {
  const state = makeState({ provider: 'vpnapi' });
  const res = await evaluateIpAccess({
    ip: '104.16.132.12',
    stateOverride: state,
    fetchFn: mockJsonFetch({
      security: { vpn: false, proxy: false, tor: true, relay: false },
      location: { country_code: 'SE' },
      network: { autonomous_system_number: 'AS9999', autonomous_system_organization: 'Tor Exit' },
    }),
  });
  assert.equal(res.blocked, true);
  assert.equal(res.reason, 'TOR');
  assert.equal(state.stats.torBlocked, 1);
});

test('blocks Datacenter / Hosting IP and respects individual toggle', async () => {
  const stateBlocked = makeState({ provider: 'ipapi_is', blockDatacenter: true });
  const blockedRes = await evaluateIpAccess({
    ip: '104.16.132.13',
    stateOverride: stateBlocked,
    fetchFn: mockJsonFetch({
      is_vpn: false,
      is_proxy: false,
      is_tor: false,
      is_datacenter: true,
      is_abuser: false,
      location: { country_code: 'US' },
      asn: { asn: 14061, org: 'DigitalOcean, LLC' },
    }),
  });
  assert.equal(blockedRes.blocked, true);
  assert.equal(blockedRes.reason, 'DATACENTER');

  // Same cached IP allowed when blockDatacenter toggle is disabled
  const stateAllowDc = makeState({ provider: 'ipapi_is', blockDatacenter: false });
  const allowedRes = await evaluateIpAccess({
    ip: '104.16.132.13',
    stateOverride: stateAllowDc,
  });
  assert.equal(allowedRes.blocked, false);
  assert.equal(allowedRes.reason, 'ALLOWED');
  assert.equal(allowedRes.cached, true);
});

test('allows clean residential IP and caches verdict to avoid duplicate fetch calls', async () => {
  let calls = 0;
  const fetchFn = (async () => {
    calls += 1;
    return new Response(
      JSON.stringify({
        security: { vpn: false, proxy: false, tor: false, relay: false },
        location: { country_code: 'MA' },
        network: { autonomous_system_number: 'AS36903', autonomous_system_organization: 'Maroc Telecom' },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const state = makeState({ provider: 'vpnapi' });
  const first = await evaluateIpAccess({ ip: '105.158.10.20', stateOverride: state, fetchFn });
  const second = await evaluateIpAccess({ ip: '105.158.10.20', stateOverride: state, fetchFn });

  assert.equal(first.blocked, false);
  assert.equal(first.reason, 'ALLOWED');
  assert.equal(second.blocked, false);
  assert.equal(second.cached, true);
  assert.equal(calls, 1);
  assert.equal(state.stats.cacheHits, 1);
});

test('marks API timeout, HTTP 500, and missing API key as unconfirmed (never blocks or marks verified)', async () => {
  const state = makeState({ provider: 'vpnapi' });

  const abortErr = new Error('The operation was aborted');
  abortErr.name = 'AbortError';
  const timeoutRes = await evaluateIpAccess({
    ip: '105.158.10.30',
    stateOverride: state,
    fetchFn: (async () => {
      throw abortErr;
    }) as typeof fetch,
  });
  assert.equal(timeoutRes.blocked, false);
  assert.equal(timeoutRes.reason, 'ERROR_FAIL_OPEN');
  assert.equal(timeoutRes.failOpen, true);
  assert.equal(timeoutRes.verified, false);
  assert.equal(timeoutRes.uncertain, true);
  assert.equal(timeoutRes.trustLevel, 'unconfirmed');

  const errRes = await evaluateIpAccess({
    ip: '105.158.10.31',
    stateOverride: state,
    fetchFn: mockJsonFetch({ error: 'boom' }, 500),
  });
  assert.equal(errRes.blocked, false);
  assert.equal(errRes.reason, 'ERROR_FAIL_OPEN');
  assert.equal(errRes.failOpen, true);
  assert.equal(errRes.verified, false);
  assert.equal(errRes.trustLevel, 'unconfirmed');

  const noKeyState = makeState({ encryptedApiKey: null, apiKeyLast4: null });
  const noKeyRes = await evaluateIpAccess({
    ip: '105.158.10.32',
    stateOverride: noKeyState,
  });
  assert.equal(noKeyRes.blocked, false);
  assert.equal(noKeyRes.reason, 'ERROR_FAIL_OPEN');
  assert.equal(noKeyRes.failOpen, true);
  assert.equal(noKeyRes.verified, false);
  assert.equal(noKeyRes.trustLevel, 'unconfirmed');
});

test('never blocks uncertain IPHub block=2 result and treats malformed HTTP 200 provider payloads as unconfirmed', async () => {
  const iphubState = makeState({ provider: 'iphub' });
  const uncertainRes = await evaluateIpAccess({
    ip: '105.158.10.40',
    stateOverride: iphubState,
    fetchFn: mockJsonFetch({
      block: 2,
      countryCode: 'DZ',
      asn: 36947,
      isp: 'Telecom Algeria',
    }),
  });
  assert.equal(uncertainRes.blocked, false);
  assert.equal(uncertainRes.uncertain, true);
  assert.equal(uncertainRes.verified, false);
  assert.equal(uncertainRes.trustLevel, 'unconfirmed');

  const pcState = makeState({ provider: 'proxycheck' });
  const pcErrorRes = await evaluateIpAccess({
    ip: '105.158.10.41',
    stateOverride: pcState,
    fetchFn: mockJsonFetch({
      status: 'denied',
      message: 'API key invalid or quota exceeded',
    }),
  });
  assert.equal(pcErrorRes.blocked, false);
  assert.equal(pcErrorRes.reason, 'ERROR_FAIL_OPEN');
  assert.equal(pcErrorRes.verified, false);
  assert.equal(pcErrorRes.trustLevel, 'unconfirmed');
});

test('retains confirmed VPN block during temporary upstream outage and supports secondary fallback provider', async () => {
  const state = makeState({ provider: 'vpnapi' });

  // First confirm VPN verdict
  const confirmed = await evaluateIpAccess({
    ip: '104.16.132.99',
    stateOverride: state,
    fetchFn: mockJsonFetch({
      security: { vpn: true, proxy: false, tor: false, relay: false },
      location: { country_code: 'DE' },
      network: { autonomous_system_number: 'AS12345', autonomous_system_organization: 'VPN Corp' },
    }),
  });
  assert.equal(confirmed.blocked, true);

  // Bypass fresh cache to simulate upstream outage after TTL expiry
  const duringOutage = await evaluateIpAccess({
    ip: '104.16.132.99',
    stateOverride: state,
    bypassCache: true,
    fetchFn: mockJsonFetch({ error: 'outage' }, 503),
  });
  assert.equal(duringOutage.blocked, true);
  assert.equal(duringOutage.reason, 'VPN');
  assert.equal(duringOutage.trustLevel, 'blocked');

  // Test fallback provider failover
  process.env.VPN_DETECTION_FALLBACK_PROVIDER = 'ipapi_is';
  process.env.VPN_DETECTION_FALLBACK_API_KEY = 'fallback-key-test';
  try {
    const calledUrls: string[] = [];
    const fallbackRes = await evaluateIpAccess({
      ip: '104.16.132.100',
      stateOverride: state,
      fetchFn: (async (url: string | URL | Request) => {
        const u = String(url);
        calledUrls.push(u);
        if (u.includes('vpnapi.io')) {
          return new Response(JSON.stringify({ error: 'down' }), { status: 503 });
        }
        return new Response(
          JSON.stringify({
            is_vpn: false,
            is_proxy: false,
            is_tor: true,
            is_datacenter: false,
            is_abuser: false,
            location: { country_code: 'NL' },
            asn: { asn: 1234, org: 'Tor Exit' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch,
    });
    assert.equal(fallbackRes.blocked, true);
    assert.equal(fallbackRes.reason, 'TOR');
    assert.equal(fallbackRes.provider, 'ipapi_is');
    assert.equal(calledUrls.length, 2);
  } finally {
    delete process.env.VPN_DETECTION_FALLBACK_PROVIDER;
    delete process.env.VPN_DETECTION_FALLBACK_API_KEY;
  }
});

test('whitelist overrides manual blocklist and VPN detection; manual blocklist blocks even when shield is off', async () => {
  const state = makeState({
    enabled: false,
    whitelistedIps: ['203.0.113.5'],
    manualBlockedIps: [
      { ip: '203.0.113.5', reason: 'Should be overridden by whitelist', createdAt: new Date().toISOString() },
      { ip: '203.0.113.9', reason: 'Abusive bot', createdAt: new Date().toISOString() },
    ],
  });

  const wlRes = await evaluateIpAccess({ ip: '203.0.113.5', stateOverride: state });
  assert.equal(wlRes.blocked, false);
  assert.equal(wlRes.reason, 'WHITELISTED');

  const blockedRes = await evaluateIpAccess({ ip: '203.0.113.9', stateOverride: state });
  assert.equal(blockedRes.blocked, true);
  assert.equal(blockedRes.reason, 'MANUAL_BLOCK');
});

test('resolveTrustedClientIp ignores spoofed leftmost X-Forwarded-For header behind trusted proxy', () => {
  const spoofedReq = {
    ip: undefined,
    headers: { 'x-forwarded-for': '8.8.8.8, 105.158.10.77' },
    socket: { remoteAddress: '127.0.0.1' },
  };
  assert.equal(resolveTrustedClientIp(spoofedReq as never, 1), '105.158.10.77');

  const untrustedPeerReq = {
    ip: undefined,
    headers: { 'x-forwarded-for': '1.2.3.4' },
    socket: { remoteAddress: '105.158.10.88' },
  };
  assert.equal(resolveTrustedClientIp(untrustedPeerReq as never, 1), '105.158.10.88');
});

test('resolveTrustedClientIp prioritizes Vercel edge forwarded IP when running behind Vercel proxy', () => {
  const prevVercel = process.env.VERCEL;
  process.env.VERCEL = '1';
  try {
    const vercelReq = {
      ip: '10.0.0.5',
      headers: {
        'x-vercel-forwarded-for': '197.200.12.34',
        'x-forwarded-for': '1.2.3.4, 10.0.0.5',
      },
      socket: { remoteAddress: '10.0.0.1' },
    };
    assert.equal(resolveTrustedClientIp(vercelReq as never, 1), '197.200.12.34');
  } finally {
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
  }
});

test('renderVpnBlockedHtml renders required copy and escapes untrusted HTML', () => {
  const html = renderVpnBlockedHtml({
    ip: '198.51.100.44',
    blocked: true,
    reason: 'VPN',
    detail: '<script>alert(1)</script> Commercial VPN detected',
    provider: 'vpnapi',
    cached: false,
    checkedAt: new Date().toISOString(),
  });
  assert.match(html, /VPN DETECTED/);
  assert.match(html, /يرجى إيقاف تشغيل VPN للتمكن من الدخول إلى KRYPTON FF\./);
  assert.match(html, /retryAccessCheck\(\)/);
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
});

test('API key is encrypted and never returned in public config', async () => {
  const pub = toPublicVpnConfig(makeState().config);
  assert.equal(pub.hasApiKey, true);
  assert.equal(pub.apiKeyLast4, '9876');
  assert.equal(pub.apiKeySource, 'encrypted_db');
  const serialized = JSON.stringify(pub);
  assert.doesNotMatch(serialized, /super-secret-vpn-key-9876/);
  assert.doesNotMatch(serialized, /encryptedApiKey/);
});

test('Express middleware enforces HTTP 403 on blocked HTML and API routes, keeps /api/health open, and enforces RBAC on admin endpoints', async () => {
  // Unauthenticated admin VPN route must reject
  const unauthRes = await fetch(`${baseUrl}/api/admin/vpn-protection`);
  assert.ok(unauthRes.status === 401 || unauthRes.status === 403);

  // Regular user must get 403 on admin VPN route
  const userToken = signAuthToken({
    sub: normalUserId,
    email: 'player-vpn@krypton-ff.test',
    role: 'user',
    tokenVersion: 1,
  });
  const nonAdminRes = await fetch(`${baseUrl}/api/admin/vpn-protection`, {
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.equal(nonAdminRes.status, 403);

  // Manually block 203.0.113.55 via state persistence
  const state = makeState({
    enabled: true,
    manualBlockedIps: [
      { ip: '203.0.113.55', reason: 'Simulated VPN node', createdAt: new Date().toISOString() },
    ],
  });
  await saveVpnProtectionState(state);

  // Blocked browser GET on homepage returns HTTP 403 standalone HTML
  const htmlRes = await fetch(`${baseUrl}/`, {
    headers: {
      'X-Forwarded-For': '203.0.113.55',
      Accept: 'text/html',
    },
  });
  assert.equal(htmlRes.status, 403);
  const htmlBody = await htmlRes.text();
  assert.match(htmlBody, /VPN DETECTED/);
  assert.match(htmlBody, /يرجى إيقاف تشغيل VPN للتمكن من الدخول إلى KRYPTON FF\./);

  // Pre-render access-check endpoint blocks VPN IPs with HTTP 403 JSON
  const blockedAccessRes = await fetch(`${baseUrl}/api/security/access-check`, {
    headers: {
      'X-Forwarded-For': '203.0.113.55',
      Accept: 'application/json',
    },
  });
  assert.equal(blockedAccessRes.status, 403);
  const blockedAccessJson = (await blockedAccessRes.json()) as {
    blocked?: boolean;
    errorCode?: string;
    title?: string;
  };
  assert.equal(blockedAccessJson.blocked, true);
  assert.equal(blockedAccessJson.errorCode, 'VPN_OR_PROXY_DETECTED');
  assert.equal(blockedAccessJson.title, 'VPN DETECTED');

  // Pre-render access-check endpoint allows clean/local IP with no-store header
  const allowedAccessRes = await fetch(`${baseUrl}/api/security/access-check`);
  assert.equal(allowedAccessRes.status, 200);
  assert.match(String(allowedAccessRes.headers.get('cache-control') || ''), /no-store/i);
  const allowedAccessJson = (await allowedAccessRes.json()) as {
    allowed?: boolean;
    blocked?: boolean;
  };
  assert.equal(allowedAccessJson.allowed, true);
  assert.equal(allowedAccessJson.blocked, false);

  // Blocked API call returns HTTP 403 JSON
  const apiRes = await fetch(`${baseUrl}/api/info?uid=608823917&region=ME`, {
    headers: {
      'X-Forwarded-For': '203.0.113.55',
      Accept: 'application/json',
    },
  });
  assert.equal(apiRes.status, 403);
  const apiJson = (await apiRes.json()) as { errorCode?: string; blocked?: boolean };
  assert.equal(apiJson.errorCode, 'VPN_OR_PROXY_DETECTED');
  assert.equal(apiJson.blocked, true);

  // Health endpoint remains 200 OK
  const healthRes = await fetch(`${baseUrl}/api/health`, {
    headers: { 'X-Forwarded-For': '203.0.113.55' },
  });
  assert.equal(healthRes.status, 200);

  // Verified admin can still reach recovery controls and update config
  const adminToken = signAuthToken({
    sub: adminUserId,
    email: 'admin-vpn@krypton-ff.test',
    role: 'admin',
    tokenVersion: 1,
  });
  const adminGetRes = await fetch(`${baseUrl}/api/admin/vpn-protection`, {
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'X-Forwarded-For': '203.0.113.55',
    },
  });
  assert.equal(adminGetRes.status, 200);

  const updated = await updateVpnProtectionConfig({ enabled: false });
  assert.equal(updated.enabled, false);
});
