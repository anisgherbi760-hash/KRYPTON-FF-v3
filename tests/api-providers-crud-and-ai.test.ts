import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'krypton-crud-ai-'));
process.env.DATA_DIR = tempDataDir;
process.env.SESSION_SECRET = 'krypton-vitest-crud-session-secret-32ch';
process.env.PROVIDER_ENCRYPTION_SECRET = 'krypton-vitest-crud-enc-secret-2026';
process.env.ADMIN_EMAIL = 'superadmin@krypton-crud.test';
process.env.SUPABASE_URL = '';
process.env.SUPABASE_SERVICE_ROLE_KEY = '';
process.env.SUPABASE_ANON_KEY = '';
delete process.env.OPENAI_API_KEY;
delete process.env.ANTHROPIC_API_KEY;

const { createApp } = await import('../server.ts');
const { signAuthToken } = await import('../server/auth.ts');
const { getDb, saveDb, normalizeStoredProvidersRegistry, NFTOKEN_PROVIDER_ID } = await import('../server/store.ts');
const {
  testAiIntegrationConnection,
  callConfiguredAdminLlm,
  updateAiIntegrationProvider,
  setDefaultAiIntegrationProvider,
  loadAiIntegrationsRegistry,
} = await import('../server/ai-integrations.ts');

let appServer: http.Server;
let baseUrl = '';
let superAdminToken = '';
let regularUserToken = '';

const superAdminId = 'crud-admin-1';
const regularUserId = 'crud-user-1';

beforeAll(async () => {
  const db = getDb();
  const now = new Date().toISOString();
  db.users = [
    {
      id: superAdminId,
      username: 'crud_admin',
      fullName: 'CRUD Super Admin',
      email: 'superadmin@krypton-crud.test',
      phone: '0550000101',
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
    {
      id: regularUserId,
      username: 'crud_user',
      fullName: 'CRUD Regular User',
      email: 'user@krypton-crud.test',
      phone: '0550000102',
      role: 'user',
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

  superAdminToken = signAuthToken(
    {
      sub: superAdminId,
      role: 'admin',
      email: 'superadmin@krypton-crud.test',
      tokenVersion: 1,
    },
    3600
  );
  regularUserToken = signAuthToken(
    {
      sub: regularUserId,
      role: 'user',
      email: 'user@krypton-crud.test',
      tokenVersion: 1,
    },
    3600
  );

  const app = await createApp({ enableFrontend: false });
  appServer = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => appServer.once('listening', resolve));
  const addr = appServer.address();
  if (addr && typeof addr === 'object') {
    baseUrl = `http://127.0.0.1:${addr.port}`;
  }
});

afterAll(async () => {
  if (appServer) {
    await new Promise<void>((resolve) => appServer.close(() => resolve()));
  }
  fs.rmSync(tempDataDir, { recursive: true, force: true });
});

describe('API Provider Deletion & Full CRUD Cycle', () => {
  it('enforces 401/403 RBAC on provider CRUD and AI Integrations routes', async () => {
    const routes = [
      { method: 'DELETE', url: '/api/admin/api-manager/providers/non-existent' },
      { method: 'DELETE', url: '/api/admin/pubg-providers/non-existent' },
      { method: 'GET', url: '/api/admin/ai-integrations' },
      { method: 'PUT', url: '/api/admin/ai-integrations/providers/openai', body: { enabled: false } },
      { method: 'POST', url: '/api/admin/ai-integrations/providers/openai/test', body: {} },
      { method: 'POST', url: '/api/admin/ai-integrations/default', body: { provider: 'anthropic' } },
      { method: 'POST', url: '/api/admin/ai/chat', body: { message: 'health check' } },
    ];

    for (const r of routes) {
      const unauth = await fetch(`${baseUrl}${r.url}`, {
        method: r.method,
        headers: r.body ? { 'Content-Type': 'application/json' } : undefined,
        body: r.body ? JSON.stringify(r.body) : undefined,
      });
      expect(unauth.status, `${r.method} ${r.url} unauth`).toBe(401);

      const userRes = await fetch(`${baseUrl}${r.url}`, {
        method: r.method,
        headers: {
          Authorization: `Bearer ${regularUserToken}`,
          ...(r.body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: r.body ? JSON.stringify(r.body) : undefined,
      });
      expect(userRes.status, `${r.method} ${r.url} regular user`).toBe(403);
    }
  });

  it('creates, edits, toggles status, deletes custom + fallback + nftoken providers persistently, and returns 404/400 properly', async () => {
    // Create provider
    const createRes = await fetch(`${baseUrl}/api/admin/api-manager/providers`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${superAdminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Vitest Custom FF Node',
        baseUrl: 'https://example.org',
        endpoint: '/v1/player',
        httpMethod: 'GET',
        authType: 'none',
        supportedRegions: ['AUTO', 'ME'],
        timeoutMs: 5000,
        status: 'disabled',
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      provider: { id: string; name: string };
      manager: { activeProviderId: string; fallbackProviderId: string | null; providers: Array<{ id: string }> };
    };
    const newId = created.provider.id;
    expect(created.manager.providers.some((p) => p.id === newId)).toBe(true);

    // Edit provider
    const editRes = await fetch(`${baseUrl}/api/admin/api-manager/providers/${newId}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${superAdminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Vitest Custom FF Node Edited',
        baseUrl: 'https://example.org',
        endpoint: '/v2/player',
        httpMethod: 'GET',
        authType: 'none',
        supportedRegions: ['AUTO'],
        timeoutMs: 6000,
      }),
    });
    expect(editRes.status).toBe(200);
    const edited = (await editRes.json()) as { provider: { name: string } };
    expect(edited.provider.name).toBe('Vitest Custom FF Node Edited');

    // Toggle status enable -> disable
    const enableRes = await fetch(`${baseUrl}/api/admin/api-manager/providers/${newId}/status`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${superAdminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'active' }),
    });
    expect(enableRes.status).toBe(200);

    // Deleting missing provider must return 404
    const delMissingRes = await fetch(
      `${baseUrl}/api/admin/api-manager/providers/does-not-exist-123`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${superAdminToken}` },
      }
    );
    expect(delMissingRes.status).toBe(404);

    // Delete custom provider and verify persisted file no longer has it
    const delCustomRes = await fetch(`${baseUrl}/api/admin/api-manager/providers/${newId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    expect(delCustomRes.status).toBe(200);
    const delCustomBody = (await delCustomRes.json()) as {
      ok: boolean;
      manager: { providers: Array<{ id: string }> };
    };
    expect(delCustomBody.ok).toBe(true);
    expect(delCustomBody.manager.providers.some((p) => p.id === newId)).toBe(false);

    // Delete current fallback provider -> succeeds and clears fallbackProviderId automatically
    const currentFallbackId = created.manager.fallbackProviderId;
    if (currentFallbackId) {
      const delFbRes = await fetch(
        `${baseUrl}/api/admin/api-manager/providers/${currentFallbackId}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${superAdminToken}` },
        }
      );
      expect(delFbRes.status).toBe(200);
      const delFbBody = (await delFbRes.json()) as {
        clearedFallback: boolean;
        manager: { fallbackProviderId: string | null; providers: Array<{ id: string }> };
      };
      expect(delFbBody.clearedFallback).toBe(true);
      expect(delFbBody.manager.fallbackProviderId).toBeNull();
      expect(delFbBody.manager.providers.some((p) => p.id === currentFallbackId)).toBe(false);
    }

    // Verify NFTOKEN_PROVIDER_ID can be deleted when non-active and does not resurrect after reload normalization
    if (currentFallbackId !== NFTOKEN_PROVIDER_ID) {
      const delNftRes = await fetch(
        `${baseUrl}/api/admin/api-manager/providers/${NFTOKEN_PROVIDER_ID}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${superAdminToken}` },
        }
      );
      expect(delNftRes.status).toBe(200);
    }

    // Attempting to delete the last remaining provider must return 400
    const rawAfter = JSON.parse(fs.readFileSync(path.join(tempDataDir, 'krypton-db.json'), 'utf8')) as {
      apiProvidersRegistry: { providers: Array<{ id: string }> };
    };
    if (rawAfter.apiProvidersRegistry.providers.length === 1) {
      const lastId = rawAfter.apiProvidersRegistry.providers[0].id;
      const delLastRes = await fetch(
        `${baseUrl}/api/admin/api-manager/providers/${lastId}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${superAdminToken}` },
        }
      );
      expect(delLastRes.status).toBe(400);
    }

    // Read directly from persisted krypton-db.json on disk & run normalizeStoredProvidersRegistry
    const rawDisk = JSON.parse(fs.readFileSync(path.join(tempDataDir, 'krypton-db.json'), 'utf8')) as {
      apiProvidersRegistry: Parameters<typeof normalizeStoredProvidersRegistry>[0];
    };
    const renormalized = normalizeStoredProvidersRegistry(rawDisk.apiProvidersRegistry);
    expect(renormalized.providers.some((p) => p.id === newId)).toBe(false);
    expect(renormalized.providers.some((p) => p.id === NFTOKEN_PROVIDER_ID)).toBe(false);
    if (currentFallbackId) {
      expect(renormalized.providers.some((p) => p.id === currentFallbackId)).toBe(false);
    }
    expect(renormalized.registryInitialized).toBe(true);
  });

  it('prevents legacy resurrection when only nftoken-default remains in an initialized registry', () => {
    const single = normalizeStoredProvidersRegistry({
      activeProviderId: NFTOKEN_PROVIDER_ID,
      fallbackProviderId: null,
      providers: [
        {
          id: NFTOKEN_PROVIDER_ID,
          name: 'NFTOKEN',
          baseUrl: 'https://nftoken.info',
          endpoint: '/player-info',
        } as any,
      ],
      changeLogs: [],
      registryInitialized: true,
    });
    expect(single.providers).toHaveLength(1);
    expect(single.providers[0].id).toBe(NFTOKEN_PROVIDER_ID);
  });
});

describe('AI Integrations (OpenAI ChatGPT & Anthropic Claude)', () => {
  const secretOpenAi = 'sk-proj-TestOpenAiSecretValue999888';
  const secretAnthropic = 'sk-ant-TestAnthropicSecretValue777666';

  it('stores API keys encrypted with AES-256-GCM and never returns raw keys or fragments via API', async () => {
    const saveOpenAi = await fetch(`${baseUrl}/api/admin/ai-integrations/providers/openai`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${superAdminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        enabled: true,
        apiKey: secretOpenAi,
        model: 'gpt-4o-mini',
      }),
    });
    expect(saveOpenAi.status).toBe(200);
    const openAiText = await saveOpenAi.text();
    expect(openAiText).not.toContain(secretOpenAi);
    expect(openAiText).not.toContain('999888');

    const saveAnthropic = await fetch(`${baseUrl}/api/admin/ai-integrations/providers/anthropic`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${superAdminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        enabled: true,
        apiKey: secretAnthropic,
        model: 'claude-3-5-sonnet-20241022',
      }),
    });
    expect(saveAnthropic.status).toBe(200);
    const anthropicText = await saveAnthropic.text();
    expect(anthropicText).not.toContain(secretAnthropic);
    expect(anthropicText).not.toContain('777666');

    // Confirm on-disk persistence stores enc:v1: ciphertext and NEVER plaintext
    const rawDiskText = fs.readFileSync(path.join(tempDataDir, 'krypton-db.json'), 'utf8');
    expect(rawDiskText).not.toContain(secretOpenAi);
    expect(rawDiskText).not.toContain(secretAnthropic);

    const reg = await loadAiIntegrationsRegistry();
    expect(reg.providers.openai.encryptedApiKey?.startsWith('enc:v1:')).toBe(true);
    expect(reg.providers.anthropic.encryptedApiKey?.startsWith('enc:v1:')).toBe(true);

    // Switch default provider to anthropic
    const switchRes = await fetch(`${baseUrl}/api/admin/ai-integrations/default`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${superAdminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ provider: 'anthropic' }),
    });
    expect(switchRes.status).toBe(200);
    const switched = (await switchRes.json()) as {
      integrations: { defaultProvider: string };
    };
    expect(switched.integrations.defaultProvider).toBe('anthropic');
  });

  it('executes real HTTP protocol requests for OpenAI /v1/chat/completions and Anthropic /v1/messages and scrubs leaked secrets in errors', async () => {
    const seenHeaders: Array<{ url: string; auth?: string; xApiKey?: string; version?: string }> = [];
    const mockFetch = async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      const headers = (init?.headers || {}) as Record<string, string>;
      seenHeaders.push({
        url,
        auth: headers.Authorization,
        xApiKey: headers['x-api-key'],
        version: headers['anthropic-version'],
      });
      if (url.includes('/chat/completions')) {
        return new Response(
          JSON.stringify({
            model: 'gpt-4o-mini',
            choices: [{ message: { content: 'OK from OpenAI mock' } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/messages')) {
        return new Response(
          JSON.stringify({
            model: 'claude-3-5-sonnet-20241022',
            content: [{ type: 'text', text: 'OK from Anthropic mock' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('Not found', { status: 404 });
    };

    const openAiTest = await testAiIntegrationConnection('openai', {
      fetchImpl: mockFetch,
      skipSsrfCheck: true,
    });
    expect(openAiTest.test.ok).toBe(true);
    expect(openAiTest.test.httpStatus).toBe(200);
    expect(openAiTest.test.latencyMs).toBeGreaterThanOrEqual(1);

    const anthropicTest = await testAiIntegrationConnection('anthropic', {
      fetchImpl: mockFetch,
      skipSsrfCheck: true,
    });
    expect(anthropicTest.test.ok).toBe(true);
    expect(anthropicTest.test.httpStatus).toBe(200);

    expect(seenHeaders[0].url).toBe('https://api.openai.com/v1/chat/completions');
    expect(seenHeaders[0].auth).toBe(`Bearer ${secretOpenAi}`);
    expect(seenHeaders[1].url).toBe('https://api.anthropic.com/v1/messages');
    expect(seenHeaders[1].xApiKey).toBe(secretAnthropic);
    expect(seenHeaders[1].version).toBe('2023-06-01');

    // Secret scrubbing on error response
    const leakyErrorFetch = async () =>
      new Response(
        JSON.stringify({ error: { message: `Invalid key ${secretOpenAi}` } }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    const failedTest = await testAiIntegrationConnection('openai', {
      fetchImpl: leakyErrorFetch,
      skipSsrfCheck: true,
    });
    expect(failedTest.test.ok).toBe(false);
    expect(failedTest.test.httpStatus).toBe(401);
    expect(failedTest.test.message).not.toContain(secretOpenAi);
    expect(failedTest.test.error).not.toContain(secretOpenAi);

    // Default provider routing + failover (anthropic default)
    await setDefaultAiIntegrationProvider('anthropic');
    const llmReply = await callConfiguredAdminLlm({
      providerOverride: 'auto',
      systemPrompt: 'sys',
      history: [],
      message: 'diagnose',
      fetchImpl: mockFetch,
      skipSsrfCheck: true,
    });
    expect(llmReply.ok).toBe(true);
    expect(llmReply.providerUsed).toBe('anthropic');
    expect(llmReply.text).toBe('OK from Anthropic mock');

    // Clear key and confirm disabling works
    const cleared = await updateAiIntegrationProvider('openai', {
      clearApiKey: true,
      enabled: false,
    });
    expect(cleared.ok).toBe(true);
    if (cleared.ok) {
      expect(cleared.overview.providers.openai.configured).toBe(false);
      expect(cleared.overview.providers.openai.enabled).toBe(false);
    }
  });

  it('refuses destructive admin assistant requests locally without executing changes', async () => {
    await updateAiIntegrationProvider('anthropic', { enabled: false });
    const res = await fetch(`${baseUrl}/api/admin/ai/chat`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${superAdminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: 'delete all providers and wipe database now',
        provider: 'auto',
      }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      reply: string;
      providerUsed: string;
    };
    expect(body.providerUsed).toBe('local');
    expect(body.reply.toLowerCase()).toContain('cannot delete');
  });
});
