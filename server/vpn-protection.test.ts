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
  renderAccountBannedHtml,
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

test('renderVpnBlockedHtml and renderAccountBannedHtml render CSP-safe external scripts without inline JS and escape untrusted HTML', () => {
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
  assert.match(html, /data-action="retry-access-check"/);
  assert.match(html, /<script src="\/api\/security\/client\/guard-actions\.js" defer><\/script>/);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i);
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i);
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);

  const bannedHtml = renderAccountBannedHtml();
  assert.match(bannedHtml, /YOU ARE BANNED/);
  assert.match(bannedHtml, /data-action="signout-banned"/);
  assert.match(bannedHtml, /<script src="\/api\/security\/client\/guard-actions\.js" defer><\/script>/);
  assert.doesNotMatch(bannedHtml, /<script(?![^>]*\bsrc=)[^>]*>/i);
  assert.doesNotMatch(bannedHtml, /\son[a-z]+\s*=/i);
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
  assert.match(htmlBody, /<script src="\/api\/security\/client\/guard-actions\.js" defer><\/script>/);

  // Guard client script must remain reachable with HTTP 200 even for VPN-blocked IPs
  const guardJsRes = await fetch(`${baseUrl}/api/security/client/guard-actions.js`, {
    headers: { 'X-Forwarded-For': '203.0.113.55' },
  });
  assert.equal(guardJsRes.status, 200);
  assert.match(String(guardJsRes.headers.get('content-type') || ''), /javascript/i);
  const guardJsBody = await guardJsRes.text();
  assert.match(guardJsBody, /retry-access-check/);
  assert.match(guardJsBody, /signout-banned/);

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

test('VPN strike system: logs strike 1, deduplicates reloads, ignores service errors, warns on strike 2, auto-bans on strike 3, stays banned across cache clear/re-login, exempts admins, and unbans cleanly', async () => {
  const {
    acknowledgeAccountVpnWarning,
    clearAccountVpnBansCache,
    getAccountVpnRecord,
    isAccountVpnBanned,
    recordVpnStrikeForAccount,
    unbanAccountManually,
  } = await import('./vpn-account-bans.ts');

  const strikeUserId = 'cccc3333-3333-4333-8333-333333333333';
  const db = getDb();
  const nowIso = new Date().toISOString();
  db.users = [
    ...db.users.filter((u) => u.id !== strikeUserId),
    {
      id: strikeUserId,
      username: 'strike_player',
      fullName: 'Strike Player',
      email: 'strike-player@krypton-ff.test',
      phone: '0550000300',
      role: 'user',
      status: 'active',
      passwordHash: hashPassword('StrikePass#12345'),
      emailVerified: true,
      verificationToken: null,
      verificationExpiresAt: null,
      resetToken: null,
      resetExpiresAt: null,
      authProvider: 'local',
      termsAcceptedAt: nowIso,
      lastLoginAt: nowIso,
      tokenVersion: 1,
      createdAt: nowIso,
    },
  ];
  saveDb();

  const confirmedVpnVerdict = {
    ip: '198.51.100.77',
    blocked: true,
    reason: 'VPN' as const,
    detail: 'Commercial VPN detected',
    provider: 'vpnapi',
    cached: false,
    verified: true,
    uncertain: false,
    trustLevel: 'blocked' as const,
    checkedAt: nowIso,
  };

  const failedLookupVerdict = {
    ip: '198.51.100.78',
    blocked: false,
    reason: 'ERROR_FAIL_OPEN' as const,
    detail: 'Upstream timeout',
    provider: 'vpnapi',
    cached: false,
    failOpen: true,
    verified: false,
    uncertain: true,
    trustLevel: 'unconfirmed' as const,
    checkedAt: nowIso,
  };

  const t0 = Date.now();

  // 0. Service failure must NEVER count as a strike
  const ignored = await recordVpnStrikeForAccount({
    userId: strikeUserId,
    email: 'strike-player@krypton-ff.test',
    username: 'strike_player',
    isAdmin: false,
    verdict: failedLookupVerdict,
    maxStrikes: 3,
    cooldownMinutes: 15,
    nowMs: t0,
  });
  assert.equal(ignored.outcome.action, 'ignored_unconfirmed');
  assert.equal(ignored.outcome.strikes, 0);

  // 0b. Admin is 100% exempt even across 5 confirmed VPN hits
  for (let i = 0; i < 5; i++) {
    const admRes = await recordVpnStrikeForAccount({
      userId: adminUserId,
      email: 'admin-vpn@krypton-ff.test',
      username: 'vpn_admin',
      isAdmin: true,
      verdict: confirmedVpnVerdict,
      maxStrikes: 3,
      cooldownMinutes: 15,
      nowMs: t0 + i * 60 * 60_000,
    });
    assert.equal(admRes.outcome.action, 'exempt_admin');
    assert.equal(admRes.outcome.banned, false);
    assert.equal(admRes.outcome.strikes, 0);
  }
  assert.equal((await isAccountVpnBanned(adminUserId)).banned, false);

  // 1. First confirmed VPN strike -> logged (no warning, no ban)
  const s1 = await recordVpnStrikeForAccount({
    userId: strikeUserId,
    email: 'strike-player@krypton-ff.test',
    username: 'strike_player',
    isAdmin: false,
    verdict: confirmedVpnVerdict,
    maxStrikes: 3,
    cooldownMinutes: 15,
    nowMs: t0,
  });
  assert.equal(s1.outcome.action, 'logged');
  assert.equal(s1.outcome.strikes, 1);
  assert.equal(s1.outcome.warning, false);
  assert.equal(s1.outcome.banned, false);

  // 1b. Reload / duplicate request 30s later -> deduplicated (still 1 strike)
  const dup = await recordVpnStrikeForAccount({
    userId: strikeUserId,
    email: 'strike-player@krypton-ff.test',
    username: 'strike_player',
    isAdmin: false,
    verdict: confirmedVpnVerdict,
    maxStrikes: 3,
    cooldownMinutes: 15,
    nowMs: t0 + 30_000,
  });
  assert.equal(dup.outcome.action, 'deduplicated');
  assert.equal(dup.outcome.strikes, 1);
  assert.equal(dup.outcome.deduplicated, true);

  // 2. Second confirmed VPN strike after cooldown -> warning triggered
  const s2 = await recordVpnStrikeForAccount({
    userId: strikeUserId,
    email: 'strike-player@krypton-ff.test',
    username: 'strike_player',
    isAdmin: false,
    verdict: confirmedVpnVerdict,
    maxStrikes: 3,
    cooldownMinutes: 15,
    nowMs: t0 + 20 * 60_000,
  });
  assert.equal(s2.outcome.action, 'warning');
  assert.equal(s2.outcome.strikes, 2);
  assert.equal(s2.outcome.warning, true);
  assert.equal(s2.outcome.banned, false);

  const clearedWarn = await acknowledgeAccountVpnWarning(strikeUserId);
  assert.equal(clearedWarn, true);

  // 3. Third confirmed VPN strike after cooldown -> auto-ban!
  const s3 = await recordVpnStrikeForAccount({
    userId: strikeUserId,
    email: 'strike-player@krypton-ff.test',
    username: 'strike_player',
    isAdmin: false,
    verdict: confirmedVpnVerdict,
    maxStrikes: 3,
    cooldownMinutes: 15,
    nowMs: t0 + 40 * 60_000,
  });
  assert.equal(s3.outcome.action, 'banned');
  assert.equal(s3.outcome.strikes, 3);
  assert.equal(s3.outcome.banned, true);

  // Clear caches to simulate logout / new browser / different device
  clearAccountVpnBansCache();
  const persisted = await getAccountVpnRecord(strikeUserId, { bypassCache: true });
  assert.ok(persisted);
  assert.equal(persisted.banned, true);
  assert.equal(persisted.strikes, 3);
  assert.equal(persisted.bannedBy, 'auto_vpn');
  assert.equal(persisted.strikeHistory.length, 3);

  // Suspended user gets HTTP 403 ACCOUNT_BANNED on access-check & protected APIs
  const strikeUserToken = signAuthToken({
    sub: strikeUserId,
    email: 'strike-player@krypton-ff.test',
    role: 'user',
    tokenVersion: 1,
  });
  const checkRes = await fetch(`${baseUrl}/api/security/access-check`, {
    headers: { Authorization: `Bearer ${strikeUserToken}` },
  });
  assert.equal(checkRes.status, 403);
  const checkJson = (await checkRes.json()) as { banned?: boolean; errorCode?: string; error?: string };
  assert.equal(checkJson.banned, true);
  assert.equal(checkJson.errorCode, 'ACCOUNT_BANNED');
  assert.equal(checkJson.error, 'YOU ARE BANNED');

  const protectedRes = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${strikeUserToken}` },
  });
  assert.equal(protectedRes.status, 403);
  const protectedJson = (await protectedRes.json()) as { banned?: boolean; errorCode?: string; error?: string };
  assert.equal(protectedJson.banned, true);
  assert.equal(protectedJson.errorCode, 'ACCOUNT_BANNED');
  assert.equal(protectedJson.error, 'YOU ARE BANNED');

  // Direct HTML navigation with banned session cookie also returns HTTP 403 YOU ARE BANNED
  const bannedHtmlRes = await fetch(`${baseUrl}/`, {
    headers: {
      Accept: 'text/html',
      Cookie: `krypton_session=${encodeURIComponent(strikeUserToken)}`,
    },
  });
  assert.equal(bannedHtmlRes.status, 403);
  const bannedHtml = await bannedHtmlRes.text();
  assert.ok(bannedHtml.includes('YOU ARE BANNED'));

  // Non-admin cannot access admin accounts list or unban endpoint
  const userToken = signAuthToken({
    sub: normalUserId,
    email: 'player-vpn@krypton-ff.test',
    role: 'user',
    tokenVersion: 1,
  });
  const unauthList = await fetch(`${baseUrl}/api/admin/vpn-protection/accounts`, {
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.equal(unauthList.status, 403);

  // Verified Admin can list banned users and manually lift the ban
  const adminToken = signAuthToken({
    sub: adminUserId,
    email: 'admin-vpn@krypton-ff.test',
    role: 'admin',
    tokenVersion: 1,
  });
  const adminListRes = await fetch(`${baseUrl}/api/admin/vpn-protection/accounts?filter=banned`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(adminListRes.status, 200);
  const adminListJson = (await adminListRes.json()) as {
    records: Array<{ userId: string; banned: boolean }>;
    bannedUsersCount: number;
  };
  assert.ok(adminListJson.records.some((r) => r.userId === strikeUserId && r.banned));
  assert.ok(adminListJson.bannedUsersCount >= 1);

  // Admin tries to ban another admin -> refused with 403
  const banSelfCheck = await fetch(`${baseUrl}/api/admin/vpn-protection/accounts/${adminUserId}/ban`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason: 'Should fail' }),
  });
  assert.ok(banSelfCheck.status === 400 || banSelfCheck.status === 403);

  // Admin lifts ban via API
  const unbanRes = await fetch(`${baseUrl}/api/admin/vpn-protection/accounts/${strikeUserId}/unban`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ resetStrikes: true }),
  });
  assert.equal(unbanRes.status, 200);

  clearAccountVpnBansCache();
  const afterUnban = await getAccountVpnRecord(strikeUserId, { bypassCache: true });
  assert.equal(afterUnban?.banned, false);
  assert.equal(afterUnban?.strikes, 0);
  assert.ok(afterUnban?.unbannedAt);

  // Verify access-check now allows user again
  const postUnbanCheck = await fetch(`${baseUrl}/api/security/access-check`, {
    headers: { Authorization: `Bearer ${strikeUserToken}` },
  });
  assert.equal(postUnbanCheck.status, 200);
  assert.equal((await postUnbanCheck.json()).allowed, true);

  // Clean up test account record
  await unbanAccountManually({ userId: strikeUserId, adminEmail: 'test', resetStrikes: true });
});

test('End-to-end HTTP VPN login flow: 3 VPN logins auto-ban non-admin, survives logout/re-login on clean IP, blocks direct APIs, exempts Admin over 5 VPN logins', async () => {
  const {
    clearAccountVpnBansCache,
    getAccountVpnRecord,
    unbanAccountManually,
  } = await import('./vpn-account-bans.ts');

  const e2eUserId = 'dddd4444-4444-4444-8444-444444444444';
  const e2eEmail = 'e2e-vpn-user@krypton-ff.test';
  const e2ePass = 'E2eVpnPass#12345';
  const db = getDb();
  const nowIso = new Date().toISOString();
  db.users = [
    ...db.users.filter((u) => u.id !== e2eUserId),
    {
      id: e2eUserId,
      username: 'e2e_vpn_player',
      fullName: 'E2E VPN Player',
      email: e2eEmail,
      phone: '0550000400',
      role: 'user',
      status: 'active',
      passwordHash: hashPassword(e2ePass),
      emailVerified: true,
      verificationToken: null,
      verificationExpiresAt: null,
      resetToken: null,
      resetExpiresAt: null,
      authProvider: 'local',
      termsAcceptedAt: nowIso,
      lastLoginAt: nowIso,
      tokenVersion: 1,
      createdAt: nowIso,
    },
  ];
  // Temporarily disable Turnstile requirement in this test DB so HTTP login tests focus on VPN enforcement
  const prevHumanVerif = db.verificationSettings;
  db.verificationSettings = { ...prevHumanVerif, enabled: false, requireOnLogin: false };
  saveDb();

  // Save a real enabled VPN shield config using a mocked upstream provider for the VPN IP
  const vpnIp = '45.134.212.99';
  const cleanIp = '105.158.10.22';
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (urlStr.includes('vpnapi.io')) {
      const isVpn = urlStr.includes(vpnIp);
      return new Response(
        JSON.stringify({
          ip: isVpn ? vpnIp : cleanIp,
          security: { vpn: isVpn, proxy: false, tor: false, relay: false },
          location: { country_code: isVpn ? 'NL' : 'DZ' },
          network: { autonomous_system_number: isVpn ? 'AS20473' : 'AS36947', autonomous_system_organization: isVpn ? 'Vultr VPN' : 'Algerie Telecom' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  try {
    clearVpnIpCache();
    clearVpnStateCache();
    clearAccountVpnBansCache();
    await saveVpnProtectionState(makeState({ enabled: true, maxVpnStrikes: 3, strikeCooldownMinutes: 15 }));

    // Issue a pre-ban valid JWT token to verify direct API bypass is blocked after ban
    const preBanToken = signAuthToken({
      sub: e2eUserId,
      email: e2eEmail,
      role: 'user',
      tokenVersion: 1,
    });

    // Helper: wait >3s between login attempts to pass the rapid double-click burst guard
    // (Testing real user behavior: repeated VPN login attempts!)
    const doLogin = (email: string, password: string, ip: string) =>
      originalFetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': ip,
        },
        body: JSON.stringify({ email, password }),
      });

    // Attempt 1 (VPN) -> HTTP 403 VPN_OR_PROXY_DETECTED, strikes = 1, no session cookie
    const r1 = await doLogin(e2eEmail, e2ePass, vpnIp);
    assert.equal(r1.status, 403);
    const j1 = (await r1.json()) as { errorCode?: string; vpnStrike?: { strikes: number; warning: boolean; banned: boolean } };
    assert.equal(j1.errorCode, 'VPN_OR_PROXY_DETECTED');
    assert.equal(j1.vpnStrike?.strikes, 1);
    assert.equal(j1.vpnStrike?.banned, false);
    assert.equal(Boolean(r1.headers.get('set-cookie')?.includes('krypton_session=ey')), false);

    // Wait just past the 3s login burst guard (far shorter than the old broken 15-minute cooldown!)
    await new Promise((r) => setTimeout(r, 3100));

    // Attempt 2 (VPN) -> HTTP 403 VPN_OR_PROXY_DETECTED, strikes = 2, warning = true
    const r2 = await doLogin(e2eEmail, e2ePass, vpnIp);
    assert.equal(r2.status, 403);
    const j2 = (await r2.json()) as { errorCode?: string; vpnStrike?: { strikes: number; warning: boolean; banned: boolean } };
    assert.equal(j2.errorCode, 'VPN_OR_PROXY_DETECTED');
    assert.equal(j2.vpnStrike?.strikes, 2);
    assert.equal(j2.vpnStrike?.warning, true);
    assert.equal(j2.vpnStrike?.banned, false);

    await new Promise((r) => setTimeout(r, 3100));

    // Attempt 3 (VPN) -> HTTP 403 ACCOUNT_BANNED, strikes = 3, auto-banned!
    const r3 = await doLogin(e2eEmail, e2ePass, vpnIp);
    assert.equal(r3.status, 403);
    const j3 = (await r3.json()) as { banned?: boolean; errorCode?: string; error?: string; vpnStrikes?: number };
    assert.equal(j3.banned, true);
    assert.equal(j3.errorCode, 'ACCOUNT_BANNED');
    assert.equal(j3.error, 'YOU ARE BANNED');
    assert.equal(j3.vpnStrikes, 3);

    // Verify DB record persisted cleanly with login eventSource
    clearAccountVpnBansCache();
    const rec = await getAccountVpnRecord(e2eUserId, { bypassCache: true });
    assert.ok(rec);
    assert.equal(rec.banned, true);
    assert.equal(rec.strikes, 3);
    assert.equal(rec.bannedBy, 'auto_vpn');
    assert.equal(rec.strikeHistory.length, 3);
    assert.equal(rec.strikeHistory[0].eventSource, 'login');

    // Attempt 4: Log in AGAIN from a CLEAN non-VPN IP -> MUST STILL BE BANNED!
    const reloginClean = await doLogin(e2eEmail, e2ePass, cleanIp);
    assert.equal(reloginClean.status, 403);
    const reloginJson = (await reloginClean.json()) as { banned?: boolean; errorCode?: string; error?: string };
    assert.equal(reloginJson.banned, true);
    assert.equal(reloginJson.errorCode, 'ACCOUNT_BANNED');
    assert.equal(reloginJson.error, 'YOU ARE BANNED');

    // Direct API bypass attempt with previously issued valid token -> BLOCKED!
    const directMe = await originalFetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${preBanToken}` },
    });
    assert.equal(directMe.status, 403);
    const directMeJson = (await directMe.json()) as { errorCode?: string; error?: string };
    assert.equal(directMeJson.errorCode, 'ACCOUNT_BANNED');
    assert.equal(directMeJson.error, 'YOU ARE BANNED');

    const directProfile = await originalFetch(`${baseUrl}/api/user/profile`, {
      headers: { Authorization: `Bearer ${preBanToken}` },
    });
    assert.equal(directProfile.status, 403);

    // Verified ADMIN logs in 5 times consecutively from the VPN IP -> ALL ALLOWED (HTTP 200), 0 strikes!
    for (let i = 0; i < 5; i++) {
      const admLogin = await doLogin('admin-vpn@krypton-ff.test', 'AdminPass#12345', vpnIp);
      assert.equal(admLogin.status, 200, `Admin VPN login attempt ${i + 1} must succeed`);
      const admJson = (await admLogin.json()) as { user?: { role: string }; token?: string };
      assert.equal(admJson.user?.role, 'admin');
      assert.ok(admJson.token);
    }
    const adminRec = await getAccountVpnRecord(adminUserId, { bypassCache: true });
    assert.equal(adminRec, null);

    // Clean up
    await unbanAccountManually({ userId: e2eUserId, adminEmail: 'test', resetStrikes: true });
    await updateVpnProtectionConfig({ enabled: false });
  } finally {
    globalThis.fetch = originalFetch;
    db.verificationSettings = prevHumanVerif;
    saveDb();
  }
});

test('Atomic VPN strike concurrency: parallel strikes never lose updates and auto-ban cleanly at maxStrikes', async () => {
  const {
    clearAccountVpnBansCache,
    getAccountVpnRecord,
    recordVpnStrikeForAccount,
    unbanAccountManually,
  } = await import('./vpn-account-bans.ts');

  const atomicUserId = 'eeee5555-5555-4555-8555-555555555555';
  const tBase = Date.now() + 10_000;
  const verdict = {
    ip: '45.134.212.100',
    blocked: true,
    reason: 'VPN' as const,
    detail: 'Concurrent VPN hit',
    provider: 'vpnapi',
    cached: false,
    verified: true,
    uncertain: false,
    trustLevel: 'blocked' as const,
    checkedAt: new Date(tBase).toISOString(),
  };

  clearAccountVpnBansCache();
  // Fire 5 concurrent distinct strike requests spaced past cooldown timestamps
  const results = await Promise.all(
    [0, 1, 2, 3, 4].map((idx) =>
      recordVpnStrikeForAccount({
        userId: atomicUserId,
        email: 'atomic@krypton-ff.test',
        username: 'atomic_user',
        isAdmin: false,
        verdict,
        attemptKind: 'login',
        maxStrikes: 3,
        nowMs: tBase + idx * 10_000,
      })
    )
  );

  const finalRec = await getAccountVpnRecord(atomicUserId, { bypassCache: true });
  assert.ok(finalRec);
  assert.equal(finalRec.banned, true);
  assert.equal(finalRec.strikes, 3);
  assert.equal(results.filter((r) => r.outcome.action === 'banned' && !r.outcome.deduplicated).length, 1);

  await unbanAccountManually({ userId: atomicUserId, adminEmail: 'test', resetStrikes: true });
});
