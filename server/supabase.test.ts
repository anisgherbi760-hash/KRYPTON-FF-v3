import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, before, test } from 'node:test';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const MIGRATION_PATH = path.join(
  ROOT_DIR,
  'supabase/migrations/20261216_fix_missing_tables_rls_and_storage.sql'
);
const SCHEMA_PATH = path.join(ROOT_DIR, 'supabase/schema.sql');

const savedUrl = process.env.SUPABASE_URL;
const savedServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const savedAnonKey = process.env.SUPABASE_ANON_KEY;

const {
  downloadAvatarFromSupabaseStorage,
  getSupabaseAdmin,
  getSupabaseDiagnostics,
  uploadAvatarToSupabaseStorage,
} = await import('./supabase.ts');

const MISSING_FOUR_TABLES = new Set([
  'pubg_check_logs',
  'point_transactions',
  'referrals',
  'dna_cards',
]);

let mockServer: http.Server;
let mockBaseUrl = '';
let mockMissingTables = new Set<string>();
let mockBuckets = new Set<string>(['profile-avatars']);
let mockAllowBucketCreate = true;
const mockObjects = new Map<string, { body: Buffer; contentType: string }>();

function resetMockState() {
  mockMissingTables = new Set<string>();
  mockBuckets = new Set<string>(['profile-avatars']);
  mockAllowBucketCreate = true;
  mockObjects.clear();
}

before(async () => {
  mockServer = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', mockBaseUrl || 'http://127.0.0.1');
    const pathname = reqUrl.pathname;
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const rawBody = Buffer.concat(chunks);

    // PostgREST table probes: /rest/v1/<table>
    if (pathname.startsWith('/rest/v1/')) {
      const table = pathname.slice('/rest/v1/'.length);
      if (mockMissingTables.has(table)) {
        res.writeHead(404, { 'content-type': 'application/json' });
        res.end(
          JSON.stringify({
            code: 'PGRST205',
            message: `Could not find the table 'public.${table}' in the schema cache`,
            details: null,
            hint: null,
          })
        );
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end('[]');
      return;
    }

    // Storage list & create bucket: /storage/v1/bucket
    if (pathname === '/storage/v1/bucket') {
      if (req.method === 'GET') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(
          JSON.stringify(
            Array.from(mockBuckets).map((name) => ({
              id: name,
              name,
              public: false,
            }))
          )
        );
        return;
      }
      if (req.method === 'POST') {
        if (!mockAllowBucketCreate) {
          res.writeHead(403, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ statusCode: '403', error: 'Forbidden', message: 'Insufficient storage permissions' }));
          return;
        }
        const parsed = JSON.parse(rawBody.toString('utf8') || '{}') as { name?: string; id?: string };
        const bucketName = parsed.id || parsed.name || 'user-avatars';
        mockBuckets.add(bucketName);
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ name: bucketName }));
        return;
      }
    }

    // Storage upload & download: /storage/v1/object/<bucket>/<object>
    if (pathname.startsWith('/storage/v1/object/')) {
      const rest = pathname.slice('/storage/v1/object/'.length);
      const slashIdx = rest.indexOf('/');
      const bucketName = slashIdx === -1 ? rest : rest.slice(0, slashIdx);
      const objectPath = slashIdx === -1 ? '' : rest.slice(slashIdx + 1);

      if (!mockBuckets.has(bucketName)) {
        res.writeHead(404, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' }));
        return;
      }

      if (req.method === 'POST' || req.method === 'PUT') {
        mockObjects.set(`${bucketName}/${objectPath}`, {
          body: rawBody,
          contentType: String(req.headers['content-type'] || 'image/png'),
        });
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ Key: `${bucketName}/${objectPath}` }));
        return;
      }

      if (req.method === 'GET') {
        const stored = mockObjects.get(`${bucketName}/${objectPath}`);
        if (!stored) {
          res.writeHead(404, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ statusCode: '404', error: 'not_found', message: 'Object not found' }));
          return;
        }
        res.writeHead(200, { 'content-type': stored.contentType });
        res.end(stored.body);
        return;
      }
    }

    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  });

  await new Promise<void>((resolve) => {
    mockServer.listen(0, '127.0.0.1', () => {
      const addr = mockServer.address();
      if (addr && typeof addr === 'object') {
        mockBaseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  if (savedUrl === undefined) delete process.env.SUPABASE_URL;
  else process.env.SUPABASE_URL = savedUrl;

  if (savedServiceKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  else process.env.SUPABASE_SERVICE_ROLE_KEY = savedServiceKey;

  if (savedAnonKey === undefined) delete process.env.SUPABASE_ANON_KEY;
  else process.env.SUPABASE_ANON_KEY = savedAnonKey;

  await new Promise<void>((resolve) => mockServer.close(() => resolve()));
});

test('SQL repair migration and schema.sql define all 4 missing tables, RLS, locked RPCs, and storage bucket safely', () => {
  const migrationSql = fs.readFileSync(MIGRATION_PATH, 'utf8');
  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');

  // Repair migration must never drop existing tables
  assert.equal(/drop\s+table\b/i.test(migrationSql), false);

  for (const sql of [migrationSql, schemaSql]) {
    for (const table of ['pubg_check_logs', 'point_transactions', 'referrals', 'dna_cards']) {
      assert.match(sql, new RegExp(`create table if not exists public\\.${table}\\b`, 'i'));
      assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`, 'i'));
      assert.match(sql, new RegExp(`on public\\.${table}\\b`, 'i'));
    }

    assert.match(sql, /create or replace function public\.krypton_apply_point_tx\b/i);
    assert.match(sql, /create or replace function public\.krypton_redeem_referral\b/i);
    assert.match(sql, /set search_path = public, pg_temp/i);
    assert.match(sql, /revoke all on function public\.krypton_apply_point_tx.*from public, anon, authenticated/i);
    assert.match(sql, /revoke all on function public\.krypton_redeem_referral.*from public, anon, authenticated/i);
    assert.match(sql, /insert into storage\.buckets[\s\S]*'user-avatars'/i);
    assert.match(sql, /notify pgrst,\s*'reload schema'\s*;/i);
  }
});

test('getSupabaseDiagnostics reports missing_env cleanly when credentials are unset', async () => {
  process.env.SUPABASE_URL = '';
  process.env.SUPABASE_SERVICE_ROLE_KEY = '';
  process.env.SUPABASE_ANON_KEY = '';

  const diag = await getSupabaseDiagnostics();
  assert.equal(diag.configured, false);
  assert.equal(diag.connected, false);
  assert.equal(diag.status, 'missing_env');
  assert.deepEqual(diag.missingEnvVars, ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']);
  assert.equal(getSupabaseAdmin(), null);
});

test('getSupabaseDiagnostics surfaces missing 4 tables + bucket failure when unprovisioned, then auto-provisions user-avatars and reports healthy', async () => {
  resetMockState();
  process.env.SUPABASE_URL = mockBaseUrl;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
  process.env.SUPABASE_ANON_KEY = 'test-anon-key';

  // Case 1: Reproduce exact live schema_error + missing/inaccessible bucket
  mockMissingTables = new Set(MISSING_FOUR_TABLES);
  mockAllowBucketCreate = false;

  const brokenDiag = await getSupabaseDiagnostics();
  assert.equal(brokenDiag.configured, true);
  assert.equal(brokenDiag.connected, false);
  assert.equal(brokenDiag.status, 'schema_error');
  assert.deepEqual(brokenDiag.missingTables, [
    'pubg_check_logs',
    'point_transactions',
    'referrals',
    'dna_cards',
  ]);
  assert.equal(brokenDiag.storageBucketOk, false);
  assert.match(brokenDiag.details || '', /20261216_fix_missing_tables_rls_and_storage\.sql/);

  // Case 2: Tables migrated + service_role allowed to auto-create missing 'user-avatars' bucket
  mockMissingTables = new Set<string>();
  mockAllowBucketCreate = true;
  assert.equal(mockBuckets.has('user-avatars'), false);

  const healthyDiag = await getSupabaseDiagnostics();
  assert.equal(healthyDiag.configured, true);
  assert.equal(healthyDiag.connected, true);
  assert.equal(healthyDiag.status, 'healthy');
  assert.deepEqual(healthyDiag.missingTables, []);
  assert.equal(healthyDiag.storageBucketOk, true);
  assert.equal(mockBuckets.has('user-avatars'), true);
});

test('Storage avatar upload & download uses user-avatars and falls back to legacy profile-avatars on read', async () => {
  resetMockState();
  process.env.SUPABASE_URL = mockBaseUrl;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

  // Upload automatically creates 'user-avatars' if absent and stores object
  const samplePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const savedPath = await uploadAvatarToSupabaseStorage('avatar-new.png', samplePng, 'image/png');
  assert.equal(savedPath, '/api/avatars/avatar-new.png');
  assert.equal(mockBuckets.has('user-avatars'), true);

  const downloadedNew = await downloadAvatarFromSupabaseStorage('avatar-new.png');
  assert.ok(downloadedNew);
  assert.deepEqual(downloadedNew.buffer, samplePng);

  // Legacy avatar residing only in 'profile-avatars' still resolves cleanly
  const legacyPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x01, 0x02, 0x03, 0x04]);
  mockObjects.set('profile-avatars/avatar-legacy.png', {
    body: legacyPng,
    contentType: 'image/png',
  });
  const downloadedLegacy = await downloadAvatarFromSupabaseStorage('avatar-legacy.png');
  assert.ok(downloadedLegacy);
  assert.deepEqual(downloadedLegacy.buffer, legacyPng);
});
