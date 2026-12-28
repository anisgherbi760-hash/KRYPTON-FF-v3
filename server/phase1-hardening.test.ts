import assert from 'node:assert/strict';
import fs from 'node:fs';
import type http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'krypton-phase1-test-'));
process.env.DATA_DIR = tempDataDir;
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.SUPABASE_ANON_KEY = '';
process.env.SESSION_SECRET = 'phase1_hardening_test_secret_with_strong_entropy_#987654';
process.env.NODE_ENV = 'test';

const {
  isSessionSecretConfigured,
  isWeakOrPlaceholderSessionSecret,
  signAuthToken,
  verifyAuthToken,
} = await import('./auth.ts');
const { runSecuritySelfScan } = await import('./security.ts');
const { createRateLimiter, resetRateLimiterForTests } = await import('./rateLimit.ts');
const {
  mergeAppSettingKeyInSupabase,
  prependAppSettingListInSupabase,
  updateAppSettingAtomicallyInSupabase,
} = await import('./supabase.ts');
const { appendLikesLog, listRecentLikesLogs } = await import('./freefire-likes.ts');
const { getDb } = await import('./store.ts');
const { createApp, renderOAuthPopupResultHtml } = await import('../server.ts');

let server: http.Server;
let baseUrl = '';

before(async () => {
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
  if (typeof server.closeAllConnections === 'function') {
    server.closeAllConnections();
  }
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
  fs.rmSync(tempDataDir, { recursive: true, force: true });
});

test('1. Corrective Supabase migration fixes make_secs bug and preserves removed-features scope', () => {
  const migrationPath = path.resolve(
    process.cwd(),
    'supabase/migrations/20261228_fix_rate_limit_and_app_settings_concurrency.sql'
  );
  assert.equal(fs.existsSync(migrationPath), true);
  const sql = fs.readFileSync(migrationPath, 'utf8');
  const sqlWithoutComments = sql
    .replace(/--.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');

  assert.doesNotMatch(sqlWithoutComments, /\bmake_secs\b/i);
  assert.match(sqlWithoutComments, /make_interval\s*\(\s*secs\s*=>/i);
  assert.match(sqlWithoutComments, /create or replace function public\.check_rate_limit/i);
  assert.match(sqlWithoutComments, /create or replace function public\.krypton_prepend_app_setting_list/i);
  assert.match(sqlWithoutComments, /create or replace function public\.krypton_merge_app_setting_key/i);
  assert.match(sqlWithoutComments, /create or replace function public\.krypton_compare_and_set_app_setting/i);
  assert.match(sqlWithoutComments, /alter table public\.app_settings\s+add column if not exists version/i);
  assert.doesNotMatch(sqlWithoutComments, /referral|points_ledger|store_orders|topup_orders/i);
});

test('1b. Rate limiter clamps sub-second windows to >= 1s when calling Supabase check_rate_limit RPC', async () => {
  const originalFetch = globalThis.fetch;
  const prevUrl = process.env.SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const seenParams: Array<{ p_key: string; p_max_requests: number; p_window_seconds: number }> = [];

  process.env.SUPABASE_URL = 'https://mock-rate-limit.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-service-role-key-for-testing-only-123456';
  globalThis.fetch = (async (input, init) => {
    const url = String(input);
    if (url.includes('/rest/v1/rpc/check_rate_limit')) {
      const body = JSON.parse(String(init?.body || '{}')) as {
        p_key: string;
        p_max_requests: number;
        p_window_seconds: number;
      };
      seenParams.push(body);
      return new Response(
        JSON.stringify({ allowed: true, remaining: 4, reset_in_seconds: 1 }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }
    return new Response(JSON.stringify({}), { status: 404 });
  }) as typeof fetch;

  try {
    const limiter = createRateLimiter({
      keyPrefix: 'subsec-test',
      windowMs: 250,
      maxRequests: 5,
    });
    let nextCalled = false;
    let statusCode = 200;
    await new Promise<void>((resolve) => {
      const req = {
        headers: {},
        socket: { remoteAddress: '198.51.100.77' },
        ip: '198.51.100.77',
      } as never;
      const res = {
        setHeader() {},
        status(code: number) {
          statusCode = code;
          return this;
        },
        json() {
          resolve();
        },
      } as never;
      void limiter(req, res, () => {
        nextCalled = true;
        resolve();
      });
    });

    assert.equal(statusCode, 200);
    assert.equal(nextCalled, true);
    assert.equal(seenParams.length, 1);
    assert.equal(seenParams[0].p_window_seconds, 1);
    assert.equal(seenParams[0].p_max_requests, 5);
  } finally {
    resetRateLimiterForTests();
    globalThis.fetch = originalFetch;
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
  }
});

test('1c. Rate limiter opens circuit breaker quietly on non-prod fetch failed and enforces in-memory 429', async () => {
  resetRateLimiterForTests();
  const originalFetch = globalThis.fetch;
  const originalWarn = console.warn;
  const prevUrl = process.env.SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const prevNodeEnv = process.env.NODE_ENV;
  let fetchCalls = 0;
  const warns: string[] = [];

  process.env.NODE_ENV = 'development';
  process.env.SUPABASE_URL = 'https://unreachable-rate-limit.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-service-role-key-for-testing-only-123456';
  console.warn = (...args: unknown[]) => {
    warns.push(args.map(String).join(' '));
  };
  globalThis.fetch = (async () => {
    fetchCalls += 1;
    throw new TypeError('fetch failed');
  }) as typeof fetch;

  try {
    const limiter = createRateLimiter({
      keyPrefix: 'circuit-test',
      windowMs: 60_000,
      maxRequests: 2,
    });
    const invoke = () =>
      new Promise<number>((resolve) => {
        const req = {
          headers: {},
          socket: { remoteAddress: '198.51.100.88' },
          ip: '198.51.100.88',
          method: 'GET',
          originalUrl: '/api/test',
        } as never;
        let code = 200;
        const res = {
          setHeader() {},
          status(c: number) {
            code = c;
            return this;
          },
          json() {
            resolve(code);
          },
        } as never;
        void limiter(req, res, () => resolve(code));
      });

    assert.equal(await invoke(), 200);
    assert.equal(await invoke(), 200);
    assert.equal(await invoke(), 429);
    // Only the first request hit Supabase; subsequent requests used the open circuit breaker + memory.
    assert.equal(fetchCalls, 1);
    assert.equal(
      warns.some((w) => w.includes('check_rate_limit')),
      false
    );
  } finally {
    resetRateLimiterForTests();
    console.warn = originalWarn;
    globalThis.fetch = originalFetch;
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
  }
});

test('2. OAuth popup HTML and offline sw.js have zero inline scripts or inline event handlers under strict CSP', async () => {
  const oauthHtml = renderOAuthPopupResultHtml({
    ok: false,
    provider: 'google',
    error: '"><script>alert(1)</script>',
  });
  assert.doesNotMatch(oauthHtml, /<script(?![^>]*\bsrc=)[^>]*>/i);
  assert.doesNotMatch(oauthHtml, /\son[a-z]+\s*=/i);
  assert.match(oauthHtml, /<script src="\/api\/security\/client\/oauth-popup\.js" defer><\/script>/);
  assert.doesNotMatch(oauthHtml, /<script>alert\(1\)<\/script>/);
  assert.match(oauthHtml, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);

  const oauthJsRes = await fetch(`${baseUrl}/api/security/client/oauth-popup.js`);
  assert.equal(oauthJsRes.status, 200);
  assert.match(String(oauthJsRes.headers.get('content-type') || ''), /javascript/i);
  const oauthJs = await oauthJsRes.text();
  assert.match(oauthJs, /oauth-result/);
  assert.match(oauthJs, /postMessage/);

  const guardJsRes = await fetch(`${baseUrl}/api/security/client/guard-actions.js`);
  assert.equal(guardJsRes.status, 200);
  assert.match(String(guardJsRes.headers.get('content-type') || ''), /javascript/i);

  const swPath = path.resolve(process.cwd(), 'public/sw.js');
  const swSource = fs.readFileSync(swPath, 'utf8');
  assert.doesNotMatch(swSource, /\son[a-z]+\s*=/i);
  assert.doesNotMatch(swSource, /<script/i);
});

test('3 & 4. Cold-start likes log append and concurrent app_settings updates preserve remote state cleanly', async () => {
  const originalFetch = globalThis.fetch;
  const prevUrl = process.env.SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  // Simulated remote Supabase app_settings rows (in-memory DB)
  const remoteRows = new Map<string, { value: unknown; version: number }>([
    [
      'freefire_likes_logs',
      {
        value: [
          {
            id: 'likes-existing-1',
            uid: '11111111',
            region: 'ME',
            countRequested: 100,
            likesAdded: 100,
            success: true,
            providerName: 'ff-likes',
            createdAt: '2026-12-27T00:00:00.000Z',
          },
        ],
        version: 1,
      },
    ],
    [
      'user_profiles_meta',
      {
        value: {
          'user-0': { displayName: 'Existing Player' },
        },
        version: 1,
      },
    ],
    [
      'ai_settings',
      {
        value: {
          aiEnabled: true,
          autoReplyEnabled: true,
          autoReplyTemplate: 'Hi',
          rateLimitPerMinute: 25,
          knowledgeBase: [{ id: 'kb-seed', question: 'Q', answer: 'A', category: 'general', keywords: [], source: 'system', active: true }],
        },
        version: 1,
      },
    ],
  ]);

  let simulateMissingRpc = false;

  process.env.SUPABASE_URL = 'https://mock-concurrency.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-service-role-key-for-concurrency-test-9999';

  globalThis.fetch = (async (input, init) => {
    const url = String(input);
    const parsedUrl = new URL(url);
    const method = (init?.method || 'GET').toUpperCase();
    const rawBody = typeof init?.body === 'string' ? init.body : '';

    if (parsedUrl.pathname.endsWith('/rest/v1/rpc/krypton_prepend_app_setting_list')) {
      if (simulateMissingRpc) {
        return new Response(
          JSON.stringify({ code: 'PGRST202', message: 'Could not find the function' }),
          { status: 404, headers: { 'Content-Type': 'application/json' } }
        );
      }
      const { p_key, p_item, p_max_items } = JSON.parse(rawBody) as {
        p_key: string;
        p_item: unknown;
        p_max_items: number;
      };
      const cur = remoteRows.get(p_key);
      const list = Array.isArray(cur?.value) ? cur.value : [];
      const next = [p_item, ...list].slice(0, p_max_items);
      const nextVer = (cur?.version ?? 0) + 1;
      remoteRows.set(p_key, { value: next, version: nextVer });
      return new Response(JSON.stringify({ ok: true, value: next, version: nextVer }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (parsedUrl.pathname.endsWith('/rest/v1/rpc/krypton_merge_app_setting_key')) {
      if (simulateMissingRpc) {
        return new Response(
          JSON.stringify({ code: 'PGRST202', message: 'Could not find the function' }),
          { status: 404, headers: { 'Content-Type': 'application/json' } }
        );
      }
      const { p_key, p_subkey, p_subvalue } = JSON.parse(rawBody) as {
        p_key: string;
        p_subkey: string;
        p_subvalue: unknown;
      };
      const cur = remoteRows.get(p_key);
      const base =
        cur?.value && typeof cur.value === 'object' && !Array.isArray(cur.value)
          ? { ...(cur.value as Record<string, unknown>) }
          : {};
      base[p_subkey] = p_subvalue;
      const nextVer = (cur?.version ?? 0) + 1;
      remoteRows.set(p_key, { value: base, version: nextVer });
      return new Response(JSON.stringify({ ok: true, value: base, version: nextVer }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (parsedUrl.pathname.endsWith('/rest/v1/rpc/krypton_compare_and_set_app_setting')) {
      if (simulateMissingRpc) {
        return new Response(
          JSON.stringify({ code: 'PGRST202', message: 'Could not find the function' }),
          { status: 404, headers: { 'Content-Type': 'application/json' } }
        );
      }
      const { p_key, p_expected_version, p_value } = JSON.parse(rawBody) as {
        p_key: string;
        p_expected_version: number;
        p_value: unknown;
      };
      const cur = remoteRows.get(p_key);
      const actualVer = cur?.version ?? 0;
      if (actualVer !== p_expected_version) {
        return new Response(
          JSON.stringify({ ok: false, conflict: true, current_version: actualVer }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      const nextVer = actualVer + 1;
      remoteRows.set(p_key, { value: p_value, version: nextVer });
      return new Response(JSON.stringify({ ok: true, value: p_value, version: nextVer }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (parsedUrl.pathname.endsWith('/rest/v1/app_settings')) {
      if (method === 'GET') {
        const keyParam = parsedUrl.searchParams.get('key') || '';
        const key = keyParam.startsWith('eq.') ? keyParam.slice(3) : keyParam;
        const row = remoteRows.get(key) ?? null;
        if (
          simulateMissingRpc &&
          parsedUrl.searchParams.get('select')?.includes('version')
        ) {
          return new Response(
            JSON.stringify({ code: '42703', message: 'column app_settings.version does not exist' }),
            { status: 400, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(JSON.stringify(row), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (method === 'POST') {
        const payload = JSON.parse(rawBody) as { key: string; value: unknown };
        const prev = remoteRows.get(payload.key);
        remoteRows.set(payload.key, {
          value: payload.value,
          version: (prev?.version ?? 0) + 1,
        });
        return new Response(JSON.stringify([payload]), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }

    return new Response(JSON.stringify({}), { status: 404 });
  }) as typeof fetch;

  try {
    // Cold-start local memory has zero likes logs, while remote has likes-existing-1
    const db = getDb();
    db.likesLogs = [];

    await appendLikesLog({
      id: 'likes-coldstart-2',
      uid: '22222222',
      region: 'ME',
      countRequested: 100,
      likesAdded: 100,
      success: true,
      providerName: 'ff-likes',
      createdAt: '2026-12-28T00:00:00.000Z',
    });

    const remoteLikes = remoteRows.get('freefire_likes_logs')?.value as Array<{ id: string }>;
    assert.equal(remoteLikes.length, 2);
    assert.equal(remoteLikes[0].id, 'likes-coldstart-2');
    assert.equal(remoteLikes[1].id, 'likes-existing-1');

    const listed = await listRecentLikesLogs(10);
    assert.equal(listed.length, 2);

    // Parallel key merges on user_profiles_meta must not lose either user
    await Promise.all([
      mergeAppSettingKeyInSupabase('user_profiles_meta', 'user-a', { displayName: 'Alpha' }),
      mergeAppSettingKeyInSupabase('user_profiles_meta', 'user-b', { displayName: 'Bravo' }),
      mergeAppSettingKeyInSupabase('user_profiles_meta', 'user-c', { displayName: 'Charlie' }),
    ]);
    const meta = remoteRows.get('user_profiles_meta')?.value as Record<string, { displayName: string }>;
    assert.equal(meta['user-0']?.displayName, 'Existing Player');
    assert.equal(meta['user-a']?.displayName, 'Alpha');
    assert.equal(meta['user-b']?.displayName, 'Bravo');
    assert.equal(meta['user-c']?.displayName, 'Charlie');

    // Parallel CAS updates on ai_settings must preserve all concurrent KB additions
    await Promise.all([
      updateAppSettingAtomicallyInSupabase<{
        knowledgeBase: Array<{ id: string }>;
      }>('ai_settings', { knowledgeBase: [] }, (cur) => ({
        ...cur,
        knowledgeBase: [...(cur.knowledgeBase || []), { id: 'kb-concurrent-1' }],
      })),
      updateAppSettingAtomicallyInSupabase<{
        knowledgeBase: Array<{ id: string }>;
      }>('ai_settings', { knowledgeBase: [] }, (cur) => ({
        ...cur,
        knowledgeBase: [...(cur.knowledgeBase || []), { id: 'kb-concurrent-2' }],
      })),
    ]);
    const aiVal = remoteRows.get('ai_settings')?.value as { knowledgeBase: Array<{ id: string }> };
    const kbIds = new Set(aiVal.knowledgeBase.map((x) => x.id));
    assert.equal(kbIds.has('kb-seed'), true);
    assert.equal(kbIds.has('kb-concurrent-1'), true);
    assert.equal(kbIds.has('kb-concurrent-2'), true);

    // Simulate pre-migration DB (RPCs missing) -> must fall back smoothly to locked strict read-modify-write
    simulateMissingRpc = true;
    await Promise.all([
      prependAppSettingListInSupabase('freefire_likes_logs', { id: 'likes-fallback-3' }, 100),
      prependAppSettingListInSupabase('freefire_likes_logs', { id: 'likes-fallback-4' }, 100),
    ]);
    const afterFallback = remoteRows.get('freefire_likes_logs')?.value as Array<{ id: string }>;
    const afterIds = new Set(afterFallback.map((x) => x.id));
    assert.equal(afterIds.has('likes-existing-1'), true);
    assert.equal(afterIds.has('likes-coldstart-2'), true);
    assert.equal(afterIds.has('likes-fallback-3'), true);
    assert.equal(afterIds.has('likes-fallback-4'), true);
  } finally {
    globalThis.fetch = originalFetch;
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
  }
});

test('5. SESSION_SECRET validation rejects weak/placeholder/short secrets and flags production self-scan', async () => {
  const envExample = fs.readFileSync(path.resolve(process.cwd(), '.env.example'), 'utf8');
  assert.doesNotMatch(envExample, /krypton_default_session_secret_change_in_production/i);
  assert.match(envExample, /^SESSION_SECRET=\s*$/m);

  assert.equal(isWeakOrPlaceholderSessionSecret(undefined), true);
  assert.equal(isWeakOrPlaceholderSessionSecret('short'), true);
  assert.equal(
    isWeakOrPlaceholderSessionSecret('krypton_default_session_secret_change_in_production'),
    true
  );
  assert.equal(isWeakOrPlaceholderSessionSecret('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'), true);
  assert.equal(
    isWeakOrPlaceholderSessionSecret('9f8a7c6b5e4d3a2f1c0b9e8d7a6c5b4f3e2d1a0c9b8e7f6a'),
    false
  );

  const prevSecret = process.env.SESSION_SECRET;
  const prevNodeEnv = process.env.NODE_ENV;
  try {
    process.env.SESSION_SECRET = 'krypton_default_session_secret_change_in_production';
    process.env.NODE_ENV = 'production';
    assert.equal(isSessionSecretConfigured(), false);

    // Ephemeral secret works for in-process signing but never uses static placeholder key
    const tok = signAuthToken({ sub: 'u-1', role: 'user', email: 'u1@example.com' });
    assert.equal(verifyAuthToken(tok)?.sub, 'u-1');

    const scan = await runSecuritySelfScan({
      securitySettings: getDb().securitySettings,
      maintenanceMode: false,
      turnstileConfigured: true,
      turnstileTestKey: false,
      firebaseConfigured: true,
      supabaseConfigured: true,
      sessionSecretConfigured: isSessionSecretConfigured(),
    });
    const sessionCheck = scan.checks.find((c) => c.id === 'session_secret');
    assert.equal(sessionCheck?.status, 'fail');
  } finally {
    process.env.SESSION_SECRET = prevSecret;
    process.env.NODE_ENV = prevNodeEnv;
  }
});
