import fs from 'node:fs/promises';
import path from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  callConfiguredAdminLlm,
  callProviderRaw,
  modelSupportsTemperature,
  persistAiIntegrationsRegistry,
  createDefaultAiIntegrationsRegistry,
  updateAiIntegrationProvider,
  updateAiRoutingSettings,
} from '../server/ai-integrations.ts';
import {
  applyResponseMapping,
  createApiCredential,
  deleteApiCredential,
  duplicateApiCredential,
  getApiCredentialsOverview,
  persistApiCredentials,
  testApiCredentialById,
  updateApiCredential,
} from '../server/credentials.service.ts';
import {
  aggregateFreeFireProviders,
  calculateDataConfidence,
  mergeProviderResults,
  resolveFieldConflicts,
  resolveProviderRegionForRequest,
} from '../server/provider-aggregation.service.ts';
import type { StoredApiProviderConfig } from '../server/store.ts';

const DB_PATH = path.resolve(process.cwd(), 'data', 'krypton-db.json');

function makeTestProvider(
  id: string,
  name: string,
  overrides: Partial<StoredApiProviderConfig> = {}
): StoredApiProviderConfig {
  const now = new Date().toISOString();
  return {
    id,
    providerType: 'custom_json',
    name,
    baseUrl: 'https://example.org',
    endpoint: '/info',
    httpMethod: 'GET',
    authType: 'none',
    apiKey: null,
    encryptedApiKey: null,
    apiKeyEnvVar: null,
    apiKeyLast4: null,
    hasApiKey: false,
    headers: {},
    requestParams: { uidParam: 'uid', regionParam: 'region', extraParams: {} },
    responseMapping: { nicknamePath: 'basicInfo.nickname' },
    userAgent: 'KryptonTest/1.0',
    capabilities: ['profile'],
    supportedRegions: ['AUTO', 'IND', 'SG', 'BR', 'ME', 'BD', 'ID', 'TH', 'EU'],
    timeoutMs: 5000,
    cacheTtlSeconds: 0,
    rateLimitPerMinute: 60,
    status: 'active',
    enabled: true,
    isDefault: false,
    priority: 1,
    testUid: '338277714',
    lastStatus: 'ok',
    lastTestedAt: now,
    lastHttpStatus: 200,
    lastError: null,
    lastDiagnosticDetail: null,
    lastSuccessAt: now,
    requestsTotal: 1,
    errorsTotal: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('ProviderAggregationService', () => {
  it('merges 3 providers, resolves conflicts deterministically, avoids empty overwrites, tracks field sources, and computes confidence', () => {
    const merged = mergeProviderResults(
      '123456789',
      'ME',
      [
        {
          providerId: 'p1',
          providerName: 'Provider Alpha',
          regionSent: 'ME',
          httpStatus: 200,
          latencyMs: 120,
          fetchedAt: '2026-06-01T10:00:00.000Z',
          reliabilityWeight: 2,
          data: {
            uid: '123456789',
            nickname: 'KRYPTON_DZ',
            level: 65,
            likes: 0, // zero should lose to non-zero from p2
            region: 'ME',
            bio: '', // empty string must not overwrite real bio
          },
        },
        {
          providerId: 'p2',
          providerName: 'Provider Beta',
          regionSent: 'ME',
          httpStatus: 200,
          latencyMs: 180,
          fetchedAt: '2026-06-01T10:01:00.000Z',
          reliabilityWeight: 1,
          data: {
            uid: '123456789',
            nickname: 'KRYPTON_DZ',
            level: 65,
            likes: 4321,
            bio: 'Pro player Algeria',
            guildName: 'KRYPTON_ELITE',
          },
        },
        {
          providerId: 'p3',
          providerName: 'Provider Gamma',
          regionSent: 'ME',
          httpStatus: 200,
          latencyMs: 240,
          fetchedAt: '2026-06-01T10:02:00.000Z',
          reliabilityWeight: 1,
          data: {
            uid: '123456789',
            rank: 'Heroic',
            csRank: 'Master',
            guildName: 'N/A', // placeholder must be ignored
          },
        },
      ],
      []
    );

    expect(merged.profile.nickname).toBe('KRYPTON_DZ');
    expect(merged.profile.likes).toBe(4321);
    expect(merged.profile.signature).toBe('Pro player Algeria');
    expect(merged.profile.guildName).toBe('KRYPTON_ELITE');
    expect(merged.profile.brRank).toBe('Heroic');
    expect(merged.profile.csRank).toBe('Master');

    expect(merged.meta.fieldSources.likes.providerId).toBe('p2');
    expect(merged.meta.fieldSources.signature.providerId).toBe('p2');
    expect(merged.meta.fieldSources.guildName.providerId).toBe('p2');
    expect(merged.meta.fieldSources.brRank.providerId).toBe('p3');

    const likesConflict = merged.meta.conflictsResolved.find((c) => c.field === 'likes');
    expect(likesConflict).toBeDefined();
    expect(likesConflict?.chosenValue).toBe(4321);
    expect(likesConflict?.chosenProviderId).toBe('p2');

    expect(merged.meta.confidenceScore).toBeGreaterThanOrEqual(75);
    expect(merged.meta.confidenceLevel).toBe('high');
  });

  it('handles AUTO region safely without sending literal AUTO to providers lacking AUTO support', () => {
    const withAuto = makeTestProvider('p-auto', 'AutoCapable', {
      supportedRegions: ['AUTO', 'IND', 'ME'],
    });
    const withoutAuto = makeTestProvider('p-strict', 'StrictRegions', {
      supportedRegions: ['ME', 'EU'],
    });

    const r1 = resolveProviderRegionForRequest('AUTO', withAuto);
    expect(r1.compatible).toBe(true);
    expect(r1.regionToSend).toBe('AUTO');
    expect(r1.omitRegionParam).toBe(false);

    const r2 = resolveProviderRegionForRequest('AUTO', withoutAuto);
    expect(r2.compatible).toBe(true);
    expect(r2.regionToSend).toBeNull();
    expect(r2.omitRegionParam).toBe(true);

    const r3 = resolveProviderRegionForRequest('BR', withoutAuto);
    expect(r3.compatible).toBe(false);
  });

  it('runs providers in parallel via Promise.allSettled and succeeds even when one returns 503 and one throws timeout', async () => {
    const providers = [
      makeTestProvider('p-ok', 'Healthy Node'),
      makeTestProvider('p-503', 'Overloaded Node'),
      makeTestProvider('p-timeout', 'Timeout Node'),
    ];

    const res = await aggregateFreeFireProviders({
      uid: '338277714',
      region: 'AUTO',
      providers,
      executeOne: async (prov) => {
        if (prov.id === 'p-ok') {
          return {
            ok: true,
            httpStatus: 200,
            latencyMs: 95,
            data: {
              uid: '338277714',
              nickname: 'REAL_PLAYER',
              level: 70,
              likes: 1500,
              region: 'ME',
            },
          };
        }
        if (prov.id === 'p-503') {
          return {
            ok: false,
            errorCode: 'HTTP_503',
            httpStatus: 503,
            latencyMs: 110,
            error: 'Upstream service unavailable',
          };
        }
        throw new Error('Request timed out after 5000ms');
      },
    });

    expect(res.ok).toBe(true);
    expect(res.profile?.nickname).toBe('REAL_PLAYER');
    expect(res.meta.providersAttempted).toBe(3);
    expect(res.meta.providersSucceeded).toHaveLength(1);
    expect(res.meta.providersFailed).toHaveLength(2);
    expect(res.meta.providersFailed.some((f) => f.httpStatus === 503)).toBe(true);
    expect(res.meta.providersFailed.some((f) => f.errorCode === 'NETWORK_ERROR')).toBe(true);
  });

  it('computes honest low confidence when fields are sparse and conflicts exist', () => {
    const low = calculateDataConfidence({ nickname: 'OnlyName' }, 1, 3, 2);
    expect(low.score).toBeLessThan(45);
    expect(low.level).toBe('low');

    const conflictRes = resolveFieldConflicts('level', [
      { providerId: 'a', providerName: 'A', value: 0, fetchedAt: '2026-06-01T00:00:00Z', reliabilityWeight: 2 },
      { providerId: 'b', providerName: 'B', value: 58, fetchedAt: '2026-06-01T00:00:00Z', reliabilityWeight: 1 },
    ]);
    expect(conflictRes.chosen.value).toBe(58);
    expect(conflictRes.conflict?.reason).toMatch(/non-zero/i);
  });
});

describe('API Credentials Manager & Custom REST Builder', () => {
  const originalDbBackup: { content: string | null } = { content: null };

  beforeEach(async () => {
    if (originalDbBackup.content === null) {
      originalDbBackup.content = await fs.readFile(DB_PATH, 'utf8').catch(() => '');
    }
    await persistApiCredentials([]);
  });

  afterAll(async () => {
    if (originalDbBackup.content) {
      await fs.writeFile(DB_PATH, originalDbBackup.content, 'utf8');
    }
  });

  it('encrypts secrets with AES-256-GCM at rest, never leaks plaintext in overview, and supports create/update/rotate/duplicate/delete', async () => {
    const secret = 'sk-test-super-secret-value-998877665544';
    const created = await createApiCredential({
      name: 'Primary Vault OpenAI',
      serviceType: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      endpoint: '/models',
      httpMethod: 'GET',
      authMethod: 'bearer',
      apiKey: secret,
    });

    expect(created.ok).toBe(true);
    if (!created.ok) return;

    // Overview must never expose plaintext key
    const overview = await getApiCredentialsOverview();
    expect(JSON.stringify(overview)).not.toContain(secret);
    expect(created.credential.hasStoredKey).toBe(true);

    // Persisted JSON on disk must contain ciphertext, never plaintext
    const diskText = await fs.readFile(DB_PATH, 'utf8');
    expect(diskText).not.toContain(secret);

    // Update name + disable
    const updated = await updateApiCredential(created.credential.id, {
      name: 'Renamed Vault OpenAI',
      enabled: false,
    });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(updated.credential.name).toBe('Renamed Vault OpenAI');
    expect(updated.credential.enabled).toBe(false);

    // Rotate key
    const newSecret = 'sk-test-rotated-secret-112233445566';
    const rotated = await updateApiCredential(created.credential.id, {
      apiKey: newSecret,
    });
    expect(rotated.ok).toBe(true);
    const diskAfterRotate = await fs.readFile(DB_PATH, 'utf8');
    expect(diskAfterRotate).not.toContain(newSecret);

    // Duplicate
    const dup = await duplicateApiCredential(created.credential.id);
    expect(dup.ok).toBe(true);
    if (!dup.ok) return;
    expect(dup.credential.id).not.toBe(created.credential.id);
    expect(dup.credential.enabled).toBe(false);

    // Delete both
    const del1 = await deleteApiCredential(created.credential.id);
    expect(del1.ok).toBe(true);
    const del2 = await deleteApiCredential(dup.credential.id);
    expect(del2.ok).toBe(true);
    const finalOverview = await getApiCredentialsOverview();
    expect(finalOverview.credentials).toHaveLength(0);
  });

  it('blocks SSRF internal IP addresses in createApiCredential', async () => {
    const blocked = await createApiCredential({
      name: 'SSRF Attempt',
      serviceType: 'custom_rest',
      baseUrl: 'http://127.0.0.1:8080',
      endpoint: '/secret',
      httpMethod: 'GET',
      authMethod: 'none',
    });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.error.length).toBeGreaterThan(0);
    }
  });

  it('executes Custom REST POST with JSON body and extracts fields using responseMapping', async () => {
    const mapped = applyResponseMapping(
      { data: { player: { name: 'KRYPTON', stats: { likes: 777 } } } },
      { 'data.player.name': 'nickname', 'data.player.stats.likes': 'likes' }
    );
    expect(mapped).toEqual({ nickname: 'KRYPTON', likes: 777 });

    const created = await createApiCredential(
      {
        name: 'Custom POST API',
        serviceType: 'custom_rest',
        baseUrl: 'https://example.org',
        endpoint: '/v1/lookup',
        httpMethod: 'POST',
        authMethod: 'api_key_header',
        authHeader: 'x-custom-key',
        authPrefix: '',
        apiKey: 'cust_live_secret_123456',
        jsonBody: JSON.stringify({ uid: '123456789' }),
        responseMapping: { 'result.name': 'playerName', 'result.level': 'level' },
      },
      { skipSsrfCheck: true }
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    let capturedMethod = '';
    let capturedBody = '';
    let capturedHeader = '';
    const testRes = await testApiCredentialById(created.credential.id, {
      skipSsrfCheck: true,
      fetchImpl: async (_url, init) => {
        capturedMethod = String(init?.method || '');
        capturedBody = String(init?.body || '');
        const headers = (init?.headers || {}) as Record<string, string>;
        capturedHeader = headers['x-custom-key'] || '';
        return new Response(
          JSON.stringify({ result: { name: 'ALI_DZ', level: 68 } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      },
    });

    expect(capturedMethod).toBe('POST');
    expect(capturedBody).toContain('123456789');
    expect(capturedHeader).toBe('cust_live_secret_123456');
    expect(testRes.ok).toBe(true);
    if (testRes.ok) {
      expect(testRes.test.classification).toBe('valid');
      expect(testRes.test.mappedPreview).toEqual({ playerName: 'ALI_DZ', level: 68 });
    }
  });
});

describe('AIProviderManager Routing & Reasoning Model Compatibility', () => {
  let dbBackup: string | null = null;

  beforeEach(async () => {
    if (dbBackup === null) {
      dbBackup = await fs.readFile(DB_PATH, 'utf8').catch(() => '');
    }
    await persistAiIntegrationsRegistry(createDefaultAiIntegrationsRegistry());
  });

  afterAll(async () => {
    if (dbBackup) {
      await fs.writeFile(DB_PATH, dbBackup, 'utf8');
    }
  });

  it('omits temperature and sends max_completion_tokens for OpenAI reasoning models (o4-mini, o3, o1)', async () => {
    expect(modelSupportsTemperature('openai', 'o4-mini')).toBe(false);
    expect(modelSupportsTemperature('openai', 'o3-mini')).toBe(false);
    expect(modelSupportsTemperature('openai', 'o1')).toBe(false);
    expect(modelSupportsTemperature('openai', 'gpt-4o-mini')).toBe(true);

    let sentPayload: Record<string, unknown> = {};
    const res = await callProviderRaw({
      provider: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'sk-test-o4-key-123456',
      model: 'o4-mini',
      systemPrompt: 'sys',
      messages: [{ role: 'user', content: 'hi' }],
      maxTokens: 512,
      temperature: 0.7,
      skipSsrfCheck: true,
      fetchImpl: async (_url, init) => {
        sentPayload = JSON.parse(String(init?.body || '{}'));
        return new Response(
          JSON.stringify({
            model: 'o4-mini',
            choices: [{ message: { content: 'Reasoning ok' } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      },
    });

    expect(res.ok).toBe(true);
    expect('temperature' in sentPayload).toBe(false);
    expect(sentPayload.max_completion_tokens).toBe(512);
    expect('max_tokens' in sentPayload).toBe(false);
  });

  it('respects automaticFailover true vs false when default provider fails', async () => {
    await updateAiIntegrationProvider('openai', {
      enabled: true,
      apiKey: 'sk-openai-fail-test-1234',
      model: 'gpt-4o-mini',
    });
    await updateAiIntegrationProvider('anthropic', {
      enabled: true,
      apiKey: 'sk-ant-ok-test-1234',
      model: 'claude-3-5-sonnet-latest',
    });

    // Enable failover to anthropic
    await updateAiRoutingSettings({
      defaultProvider: 'openai',
      fallbackProvider: 'anthropic',
      automaticFailover: true,
    });

    const withFailover = await callConfiguredAdminLlm({
      providerOverride: 'auto',
      systemPrompt: 'sys',
      history: [],
      message: 'ping',
      skipSsrfCheck: true,
      fetchImpl: async (url) => {
        if (String(url).includes('openai')) {
          return new Response(JSON.stringify({ error: { message: 'Rate limited' } }), { status: 429 });
        }
        return new Response(
          JSON.stringify({
            model: 'claude-3-5-sonnet-latest',
            content: [{ type: 'text', text: 'Fallback answered' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      },
    });
    expect(withFailover.ok).toBe(true);
    expect(withFailover.providerUsed).toBe('anthropic');
    expect(withFailover.text).toBe('Fallback answered');

    // Disable automaticFailover
    await updateAiRoutingSettings({
      defaultProvider: 'openai',
      fallbackProvider: 'anthropic',
      automaticFailover: false,
    });

    const withoutFailover = await callConfiguredAdminLlm({
      providerOverride: 'auto',
      systemPrompt: 'sys',
      history: [],
      message: 'ping',
      skipSsrfCheck: true,
      fetchImpl: async (url) => {
        if (String(url).includes('openai')) {
          return new Response(JSON.stringify({ error: { message: 'Rate limited' } }), { status: 429 });
        }
        return new Response(
          JSON.stringify({
            model: 'claude-3-5-sonnet-latest',
            content: [{ type: 'text', text: 'Should not be called' }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      },
    });
    expect(withoutFailover.ok).toBe(false);
    expect(withoutFailover.providerUsed).toBe('openai');
  });
});
