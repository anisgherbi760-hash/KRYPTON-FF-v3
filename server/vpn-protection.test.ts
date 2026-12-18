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
      ffPoints: 0,
      pubgPoints: 0,
      referralCode: 'KRP-VPNA',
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
      ffPoints: 0,
      pubgPoints: 0,
      referralCode: 'KRP-VPNU',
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

test('fails open on API timeout, HTTP 500, and missing API key', async () => {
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

  const errRes = await evaluateIpAccess({
    ip: '105.158.10.31',
    stateOverride: state,
    fetchFn: mockJsonFetch({ error: 'boom' }, 500),
  });
  assert.equal(errRes.blocked, false);
  assert.equal(errRes.reason, 'ERROR_FAIL_OPEN');
  assert.equal(errRes.failOpen, true);

  const noKeyState = makeState({ encryptedApiKey: null, apiKeyLast4: null });
  const noKeyRes = await evaluateIpAccess({
    ip: '105.158.10.32',
    stateOverride: noKeyState,
  });
  assert.equal(noKeyRes.blocked, false);
  assert.equal(noKeyRes.reason, 'ERROR_FAIL_OPEN');
  assert.equal(noKeyRes.failOpen, true);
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
  assert.match(html, /ACCESS DENIED/);
  assert.match(html, /VPN OR PROXY DETECTED/);
  assert.match(html, /Disable your VPN or Proxy connection to access KRYPTON FF\./);
  assert.match(html, /window\.location\.reload\(\)/);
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
  assert.match(htmlBody, /ACCESS DENIED/);
  assert.match(htmlBody, /VPN OR PROXY DETECTED/);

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
