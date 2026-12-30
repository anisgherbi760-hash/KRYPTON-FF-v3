import type {
  AiConversationTurn,
  AiIntegrationProviderId,
  AiIntegrationPublicProvider,
  AiIntegrationsOverview,
  AiIntegrationTestResult,
} from '../src/types/krypton.ts';
import {
  decryptSecret,
  encryptSecret,
  getProviderEncryptionStatus,
} from './crypto.ts';
import { sanitizeProviderErrorText } from './providers/adapter.ts';
import { assertSafeExternalHttpsUrl } from './security.ts';
import {
  getDb,
  saveDb,
  type StoredAiIntegrationProvider,
  type StoredAiIntegrationsRegistry,
} from './store.ts';
import {
  getAiIntegrationsFromSupabase,
  isSupabaseConfigured,
  saveAiIntegrationsToSupabaseUnlocked,
  withAppSettingLock,
} from './supabase.ts';

export const AI_PROVIDER_META: Record<
  AiIntegrationProviderId,
  {
    label: string;
    envVarName: 'OPENAI_API_KEY' | 'ANTHROPIC_API_KEY';
    defaultBaseUrl: string;
    defaultModel: string;
    models: string[];
  }
> = {
  openai: {
    label: 'OpenAI (ChatGPT)',
    envVarName: 'OPENAI_API_KEY',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1', 'o4-mini'],
  },
  anthropic: {
    label: 'Anthropic (Claude)',
    envVarName: 'ANTHROPIC_API_KEY',
    defaultBaseUrl: 'https://api.anthropic.com',
    defaultModel: 'claude-3-5-sonnet-20241022',
    models: [
      'claude-3-5-sonnet-20241022',
      'claude-3-5-haiku-20241022',
      'claude-3-7-sonnet-20250219',
      'claude-sonnet-4-20250514',
    ],
  },
};

export function modelSupportsTemperature(provider: AiIntegrationProviderId, model: string): boolean {
  if (provider === 'openai') {
    const m = String(model || '').trim().toLowerCase();
    // OpenAI reasoning models (o1, o3, o4-mini, etc.) reject custom temperature
    if (/^o\d/.test(m)) return false;
  }
  return true;
}

function createDefaultProviderEntry(
  provider: AiIntegrationProviderId
): StoredAiIntegrationProvider {
  const meta = AI_PROVIDER_META[provider];
  return {
    provider,
    enabled: false,
    encryptedApiKey: null,
    model: meta.defaultModel,
    baseUrl: meta.defaultBaseUrl,
    timeoutMs: 15_000,
    maxOutputTokens: 900,
    temperature: 0.2,
    lastTestOk: null,
    lastTestHttpStatus: null,
    lastTestLatencyMs: null,
    lastTestMessage: null,
    lastTestError: null,
    lastTestedAt: null,
    updatedAt: new Date().toISOString(),
  };
}

export function createDefaultAiIntegrationsRegistry(): StoredAiIntegrationsRegistry {
  return {
    defaultProvider: 'openai',
    fallbackProvider: 'anthropic',
    automaticFailover: true,
    providers: {
      openai: createDefaultProviderEntry('openai'),
      anthropic: createDefaultProviderEntry('anthropic'),
    },
  };
}

function normalizeAiIntegrationProvider(
  provider: AiIntegrationProviderId,
  raw: Partial<StoredAiIntegrationProvider> | undefined
): StoredAiIntegrationProvider {
  const meta = AI_PROVIDER_META[provider];
  const baseUrl =
    typeof raw?.baseUrl === 'string' && raw.baseUrl.trim()
      ? raw.baseUrl.trim().replace(/\/+$/, '')
      : meta.defaultBaseUrl;
  const model =
    typeof raw?.model === 'string' && raw.model.trim()
      ? raw.model.trim().slice(0, 120)
      : meta.defaultModel;
  const rawEnc =
    typeof raw?.encryptedApiKey === 'string' && raw.encryptedApiKey.trim()
      ? raw.encryptedApiKey.trim()
      : null;
  const timeoutMs =
    typeof raw?.timeoutMs === 'number' && Number.isFinite(raw.timeoutMs)
      ? Math.min(60_000, Math.max(3000, Math.round(raw.timeoutMs)))
      : 15_000;
  const maxOutputTokens =
    typeof raw?.maxOutputTokens === 'number' && Number.isFinite(raw.maxOutputTokens)
      ? Math.min(8192, Math.max(64, Math.round(raw.maxOutputTokens)))
      : 900;
  const temperature =
    raw?.temperature === null
      ? null
      : typeof raw?.temperature === 'number' && Number.isFinite(raw.temperature)
      ? Math.min(2, Math.max(0, Number(raw.temperature.toFixed(2))))
      : 0.2;

  return {
    provider,
    enabled: Boolean(raw?.enabled),
    encryptedApiKey: rawEnc ? encryptSecret(rawEnc) : null,
    model,
    baseUrl,
    timeoutMs,
    maxOutputTokens,
    temperature,
    lastTestOk: typeof raw?.lastTestOk === 'boolean' ? raw.lastTestOk : null,
    lastTestHttpStatus:
      typeof raw?.lastTestHttpStatus === 'number' ? raw.lastTestHttpStatus : null,
    lastTestLatencyMs:
      typeof raw?.lastTestLatencyMs === 'number' ? raw.lastTestLatencyMs : null,
    lastTestMessage:
      typeof raw?.lastTestMessage === 'string' && raw.lastTestMessage.trim()
        ? sanitizeProviderErrorText(raw.lastTestMessage).slice(0, 260)
        : null,
    lastTestError:
      typeof raw?.lastTestError === 'string' && raw.lastTestError.trim()
        ? sanitizeProviderErrorText(raw.lastTestError).slice(0, 260)
        : null,
    lastTestedAt: typeof raw?.lastTestedAt === 'string' ? raw.lastTestedAt : null,
    updatedAt:
      typeof raw?.updatedAt === 'string'
        ? raw.updatedAt
        : new Date().toISOString(),
  };
}

export function normalizeAiIntegrationsRegistry(
  raw: Partial<StoredAiIntegrationsRegistry> | null | undefined
): StoredAiIntegrationsRegistry {
  const defaultProvider: AiIntegrationProviderId =
    raw?.defaultProvider === 'anthropic' ? 'anthropic' : 'openai';
  const rawFallback = raw?.fallbackProvider;
  const fallbackProvider: AiIntegrationProviderId | null =
    rawFallback === null
      ? null
      : rawFallback === 'openai' || rawFallback === 'anthropic'
      ? rawFallback === defaultProvider
        ? defaultProvider === 'openai'
          ? 'anthropic'
          : 'openai'
        : rawFallback
      : defaultProvider === 'openai'
      ? 'anthropic'
      : 'openai';
  const automaticFailover =
    typeof raw?.automaticFailover === 'boolean' ? raw.automaticFailover : true;

  return {
    defaultProvider,
    fallbackProvider,
    automaticFailover,
    providers: {
      openai: normalizeAiIntegrationProvider('openai', raw?.providers?.openai),
      anthropic: normalizeAiIntegrationProvider(
        'anthropic',
        raw?.providers?.anthropic
      ),
    },
  };
}

function getEnvApiKey(provider: AiIntegrationProviderId): string | null {
  const envVar = AI_PROVIDER_META[provider].envVarName;
  const val = process.env[envVar]?.trim();
  return val || null;
}

function resolveApiKey(
  entry: StoredAiIntegrationProvider
): { key: string | null; source: 'stored_encrypted' | 'env' | 'none' } {
  if (entry.encryptedApiKey) {
    const decrypted = decryptSecret(entry.encryptedApiKey);
    if (decrypted && decrypted.trim()) {
      return { key: decrypted.trim(), source: 'stored_encrypted' };
    }
  }
  const envKey = getEnvApiKey(entry.provider);
  if (envKey) {
    return { key: envKey, source: 'env' };
  }
  return { key: null, source: 'none' };
}

export function scrubAiSecret(text: string, ...secrets: Array<string | null | undefined>): string {
  let out = sanitizeProviderErrorText(String(text || ''));
  for (const s of secrets) {
    if (s && s.length >= 6) {
      out = out.split(s).join('[REDACTED]');
    }
  }
  out = out.replace(/sk-(?:ant-|proj-)?[A-Za-z0-9_-]{8,}/g, '[REDACTED_KEY]');
  return out;
}

export function toPublicAiIntegrationProvider(
  entry: StoredAiIntegrationProvider
): AiIntegrationPublicProvider {
  const meta = AI_PROVIDER_META[entry.provider];
  const resolved = resolveApiKey(entry);
  const envConfigured = Boolean(getEnvApiKey(entry.provider));
  return {
    provider: entry.provider,
    label: meta.label,
    enabled: entry.enabled,
    configured: Boolean(resolved.key),
    keySource: resolved.source,
    envVarName: meta.envVarName,
    envConfigured,
    model: entry.model,
    defaultModels: meta.models,
    baseUrl: entry.baseUrl,
    timeoutMs: entry.timeoutMs ?? 15_000,
    maxOutputTokens: entry.maxOutputTokens ?? 900,
    temperature: entry.temperature !== undefined ? entry.temperature : 0.2,
    supportsTemperature: modelSupportsTemperature(entry.provider, entry.model),
    lastTestOk: entry.lastTestOk,
    lastTestHttpStatus: entry.lastTestHttpStatus,
    lastTestLatencyMs: entry.lastTestLatencyMs,
    lastTestMessage: entry.lastTestMessage
      ? scrubAiSecret(entry.lastTestMessage, resolved.key)
      : null,
    lastTestError: entry.lastTestError
      ? scrubAiSecret(entry.lastTestError, resolved.key)
      : null,
    lastTestedAt: entry.lastTestedAt,
    updatedAt: entry.updatedAt,
  };
}

export async function loadAiIntegrationsRegistry(): Promise<StoredAiIntegrationsRegistry> {
  if (isSupabaseConfigured()) {
    const sup = await getAiIntegrationsFromSupabase();
    if (sup) {
      const norm = normalizeAiIntegrationsRegistry(sup);
      const db = getDb();
      db.aiIntegrations = norm;
      return norm;
    }
  }
  const db = getDb();
  const norm = normalizeAiIntegrationsRegistry(db.aiIntegrations);
  db.aiIntegrations = norm;
  return norm;
}

export async function persistAiIntegrationsRegistry(
  registry: StoredAiIntegrationsRegistry
): Promise<{ ok: boolean; registry: StoredAiIntegrationsRegistry; error?: string }> {
  return withAppSettingLock('ai_integrations_settings', async () => {
    const norm = normalizeAiIntegrationsRegistry(registry);
    const db = getDb();
    db.aiIntegrations = norm;

    if (isSupabaseConfigured()) {
      const saved = await saveAiIntegrationsToSupabaseUnlocked(norm);
      if (!saved.ok) {
        return {
          ok: false,
          registry: norm,
          error: saved.error || 'Failed to persist AI integrations in database.',
        };
      }
    } else {
      saveDb();
    }

    return { ok: true, registry: norm };
  });
}

export function buildAiIntegrationsOverview(
  registry: StoredAiIntegrationsRegistry
): AiIntegrationsOverview {
  const enc = getProviderEncryptionStatus();
  return {
    defaultProvider: registry.defaultProvider,
    fallbackProvider: registry.fallbackProvider ?? null,
    automaticFailover: registry.automaticFailover !== false,
    providers: {
      openai: toPublicAiIntegrationProvider(registry.providers.openai),
      anthropic: toPublicAiIntegrationProvider(registry.providers.anthropic),
    },
    encryptionConfigured: enc.encryptionConfigured,
    encryptionSource: enc.encryptionSource,
  };
}

export async function getAiIntegrationsOverview(): Promise<AiIntegrationsOverview> {
  const reg = await loadAiIntegrationsRegistry();
  return buildAiIntegrationsOverview(reg);
}

export interface UpdateAiIntegrationInput {
  enabled?: boolean;
  apiKey?: string;
  clearApiKey?: boolean;
  model?: string;
  baseUrl?: string;
  timeoutMs?: number;
  maxOutputTokens?: number;
  temperature?: number | null;
}

export async function updateAiIntegrationProvider(
  provider: AiIntegrationProviderId,
  input: UpdateAiIntegrationInput
): Promise<
  | { ok: true; overview: AiIntegrationsOverview }
  | { ok: false; error: string }
> {
  const reg = await loadAiIntegrationsRegistry();
  const current = reg.providers[provider];
  const meta = AI_PROVIDER_META[provider];

  let nextBaseUrl = current.baseUrl;
  if (typeof input.baseUrl === 'string' && input.baseUrl.trim()) {
    const candidate = input.baseUrl.trim().replace(/\/+$/, '');
    const safeCheck = await assertSafeExternalHttpsUrl(candidate);
    if (!safeCheck.valid) {
      return {
        ok: false,
        error: safeCheck.error || 'Base URL must be a valid external HTTPS URL.',
      };
    }
    nextBaseUrl = candidate;
  }

  let nextEncryptedKey = current.encryptedApiKey;
  if (input.clearApiKey) {
    nextEncryptedKey = null;
  } else if (typeof input.apiKey === 'string' && input.apiKey.trim()) {
    const cleanKey = input.apiKey.trim();
    if (cleanKey.length < 8 || cleanKey.length > 512) {
      return {
        ok: false,
        error: 'API key length looks invalid.',
      };
    }
    nextEncryptedKey = encryptSecret(cleanKey);
  }

  const nextModel =
    typeof input.model === 'string' && input.model.trim()
      ? input.model.trim().slice(0, 120)
      : current.model || meta.defaultModel;

  const keyWillExist = Boolean(nextEncryptedKey || getEnvApiKey(provider));
  const nextEnabled =
    typeof input.enabled === 'boolean' ? input.enabled : current.enabled;

  const connectionChanged =
    nextBaseUrl !== current.baseUrl ||
    nextModel !== current.model ||
    input.clearApiKey === true ||
    Boolean(input.apiKey && input.apiKey.trim());

  reg.providers[provider] = {
    ...current,
    enabled: nextEnabled && keyWillExist ? true : nextEnabled === false ? false : keyWillExist ? current.enabled : false,
    encryptedApiKey: nextEncryptedKey,
    model: nextModel,
    baseUrl: nextBaseUrl,
    timeoutMs:
      typeof input.timeoutMs === 'number' && Number.isFinite(input.timeoutMs)
        ? Math.min(60_000, Math.max(3000, Math.round(input.timeoutMs)))
        : current.timeoutMs ?? 15_000,
    maxOutputTokens:
      typeof input.maxOutputTokens === 'number' && Number.isFinite(input.maxOutputTokens)
        ? Math.min(8192, Math.max(64, Math.round(input.maxOutputTokens)))
        : current.maxOutputTokens ?? 900,
    temperature:
      input.temperature === null
        ? null
        : typeof input.temperature === 'number' && Number.isFinite(input.temperature)
        ? Math.min(2, Math.max(0, Number(input.temperature.toFixed(2))))
        : current.temperature !== undefined
        ? current.temperature
        : 0.2,
    ...(connectionChanged
      ? {
          lastTestOk: null,
          lastTestHttpStatus: null,
          lastTestLatencyMs: null,
          lastTestMessage: null,
          lastTestError: null,
          lastTestedAt: null,
        }
      : {}),
    updatedAt: new Date().toISOString(),
  };

  if (nextEnabled && !keyWillExist) {
    return {
      ok: false,
      error: `Cannot enable ${meta.label} without configuring an API key (save a key or set ${meta.envVarName}).`,
    };
  }

  const saved = await persistAiIntegrationsRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'Failed to save AI integration.' };
  }

  return { ok: true, overview: buildAiIntegrationsOverview(saved.registry) };
}

export async function setDefaultAiIntegrationProvider(
  provider: AiIntegrationProviderId,
  options?: {
    fallbackProvider?: AiIntegrationProviderId | null;
    automaticFailover?: boolean;
  }
): Promise<
  | { ok: true; overview: AiIntegrationsOverview }
  | { ok: false; error: string }
> {
  const reg = await loadAiIntegrationsRegistry();
  reg.defaultProvider = provider;
  if (options?.fallbackProvider !== undefined) {
    reg.fallbackProvider =
      options.fallbackProvider === provider ? null : options.fallbackProvider;
  }
  if (typeof options?.automaticFailover === 'boolean') {
    reg.automaticFailover = options.automaticFailover;
  }
  const saved = await persistAiIntegrationsRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'Failed to switch default AI provider.' };
  }
  return { ok: true, overview: buildAiIntegrationsOverview(saved.registry) };
}

export async function updateAiRoutingSettings(input: {
  defaultProvider?: AiIntegrationProviderId;
  fallbackProvider?: AiIntegrationProviderId | null;
  automaticFailover?: boolean;
}): Promise<
  | { ok: true; overview: AiIntegrationsOverview }
  | { ok: false; error: string }
> {
  const reg = await loadAiIntegrationsRegistry();
  if (input.defaultProvider) {
    reg.defaultProvider = input.defaultProvider;
  }
  if (input.fallbackProvider !== undefined) {
    reg.fallbackProvider =
      input.fallbackProvider === reg.defaultProvider ? null : input.fallbackProvider;
  }
  if (typeof input.automaticFailover === 'boolean') {
    reg.automaticFailover = input.automaticFailover;
  }
  const saved = await persistAiIntegrationsRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'Failed to update AI routing settings.' };
  }
  return { ok: true, overview: buildAiIntegrationsOverview(saved.registry) };
}

type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit
) => Promise<Response>;

function buildChatCompletionsUrl(baseUrl: string): string {
  const clean = baseUrl.replace(/\/+$/, '');
  if (clean.endsWith('/chat/completions')) return clean;
  if (clean.endsWith('/v1')) return `${clean}/chat/completions`;
  return `${clean}/v1/chat/completions`;
}

function buildAnthropicMessagesUrl(baseUrl: string): string {
  const clean = baseUrl.replace(/\/+$/, '');
  if (clean.endsWith('/messages')) return clean;
  if (clean.endsWith('/v1')) return `${clean}/messages`;
  return `${clean}/v1/messages`;
}

export async function callProviderRaw(params: {
  provider: AiIntegrationProviderId;
  baseUrl: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  maxTokens?: number;
  temperature?: number | null;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
  skipSsrfCheck?: boolean;
}): Promise<{
  ok: boolean;
  text?: string;
  httpStatus: number | null;
  latencyMs: number;
  model: string;
  error?: string;
}> {
  const startedAt = Date.now();
  const fetchFn = params.fetchImpl || fetch;

  if (!params.skipSsrfCheck) {
    const safeUrl = await assertSafeExternalHttpsUrl(params.baseUrl);
    if (!safeUrl.valid) {
      return {
        ok: false,
        httpStatus: null,
        latencyMs: Math.max(1, Date.now() - startedAt),
        model: params.model,
        error: safeUrl.error || 'Blocked unsafe external URL.',
      };
    }
  }

  try {
    if (params.provider === 'openai') {
      const endpoint = buildChatCompletionsUrl(params.baseUrl);
      const supportsTemp = modelSupportsTemperature('openai', params.model);
      const payload: Record<string, unknown> = {
        model: params.model,
        messages: [
          { role: 'system', content: params.systemPrompt },
          ...params.messages,
        ],
      };
      if (supportsTemp) {
        payload.max_tokens = params.maxTokens ?? 700;
        if (params.temperature !== null && params.temperature !== undefined) {
          payload.temperature = params.temperature;
        }
      } else {
        payload.max_completion_tokens = params.maxTokens ?? 700;
      }

      const res = await fetchFn(endpoint, {
        method: 'POST',
        redirect: 'manual',
        signal: AbortSignal.timeout(params.timeoutMs ?? 15000),
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.apiKey}`,
        },
        body: JSON.stringify(payload),
      });
      const latencyMs = Math.max(1, Date.now() - startedAt);
      const rawText = await res.text();
      let parsed: Record<string, any> | null = null;
      try {
        parsed = rawText ? (JSON.parse(rawText) as Record<string, any>) : null;
      } catch {
        parsed = null;
      }

      if (!res.ok) {
        const apiErr =
          parsed?.error?.message ||
          parsed?.message ||
          `HTTP ${res.status} from OpenAI API`;
        return {
          ok: false,
          httpStatus: res.status,
          latencyMs,
          model: params.model,
          error: scrubAiSecret(String(apiErr), params.apiKey),
        };
      }

      const content = String(
        parsed?.choices?.[0]?.message?.content ?? ''
      ).trim();
      if (!content) {
        return {
          ok: false,
          httpStatus: res.status,
          latencyMs,
          model: params.model,
          error: 'OpenAI returned an empty completion.',
        };
      }
      return {
        ok: true,
        text: content,
        httpStatus: res.status,
        latencyMs,
        model: String(parsed?.model || params.model),
      };
    }

    // Anthropic Messages API
    const endpoint = buildAnthropicMessagesUrl(params.baseUrl);
    const res = await fetchFn(endpoint, {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': params.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: params.model,
        system: params.systemPrompt,
        max_tokens: params.maxTokens ?? 700,
        temperature: params.temperature ?? 0.2,
        messages: params.messages,
      }),
    });
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const rawText = await res.text();
    let parsed: Record<string, any> | null = null;
    try {
      parsed = rawText ? (JSON.parse(rawText) as Record<string, any>) : null;
    } catch {
      parsed = null;
    }

    if (!res.ok) {
      const apiErr =
        parsed?.error?.message ||
        parsed?.message ||
        `HTTP ${res.status} from Anthropic API`;
      return {
        ok: false,
        httpStatus: res.status,
        latencyMs,
        model: params.model,
        error: scrubAiSecret(String(apiErr), params.apiKey),
      };
    }

    const blocks = Array.isArray(parsed?.content) ? parsed.content : [];
    const content = blocks
      .filter((b: any) => b && b.type === 'text' && typeof b.text === 'string')
      .map((b: any) => b.text)
      .join('\n')
      .trim();

    if (!content) {
      return {
        ok: false,
        httpStatus: res.status,
        latencyMs,
        model: params.model,
        error: 'Anthropic returned an empty completion.',
      };
    }
    return {
      ok: true,
      text: content,
      httpStatus: res.status,
      latencyMs,
      model: String(parsed?.model || params.model),
    };
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const rawMsg =
      err instanceof Error ? err.message : 'Network error calling AI provider.';
    return {
      ok: false,
      httpStatus: null,
      latencyMs,
      model: params.model,
      error: scrubAiSecret(rawMsg, params.apiKey),
    };
  }
}

export async function testAiIntegrationConnection(
  provider: AiIntegrationProviderId,
  options?: {
    draftApiKey?: string;
    draftModel?: string;
    draftBaseUrl?: string;
    fetchImpl?: FetchLike;
    skipSsrfCheck?: boolean;
  }
): Promise<{
  test: AiIntegrationTestResult;
  overview: AiIntegrationsOverview;
}> {
  const reg = await loadAiIntegrationsRegistry();
  const entry = reg.providers[provider];
  const meta = AI_PROVIDER_META[provider];

  const resolvedKey =
    options?.draftApiKey && options.draftApiKey.trim()
      ? options.draftApiKey.trim()
      : resolveApiKey(entry).key;
  const model =
    options?.draftModel && options.draftModel.trim()
      ? options.draftModel.trim()
      : entry.model || meta.defaultModel;
  const baseUrl =
    options?.draftBaseUrl && options.draftBaseUrl.trim()
      ? options.draftBaseUrl.trim().replace(/\/+$/, '')
      : entry.baseUrl || meta.defaultBaseUrl;
  const testedAt = new Date().toISOString();

  if (!resolvedKey) {
    const result: AiIntegrationTestResult = {
      ok: false,
      provider,
      model,
      httpStatus: null,
      latencyMs: 0,
      message: `No API key configured for ${meta.label}. Save a key or set ${meta.envVarName}.`,
      error: 'MISSING_API_KEY',
      testedAt,
    };
    reg.providers[provider] = {
      ...entry,
      lastTestOk: false,
      lastTestHttpStatus: null,
      lastTestLatencyMs: 0,
      lastTestMessage: result.message,
      lastTestError: result.error || null,
      lastTestedAt: testedAt,
    };
    await persistAiIntegrationsRegistry(reg);
    return { test: result, overview: buildAiIntegrationsOverview(reg) };
  }

  const callRes = await callProviderRaw({
    provider,
    baseUrl,
    apiKey: resolvedKey,
    model,
    systemPrompt: 'Health check. Reply with OK.',
    messages: [{ role: 'user', content: 'ping' }],
    maxTokens: 16,
    temperature: 0,
    fetchImpl: options?.fetchImpl,
    skipSsrfCheck: options?.skipSsrfCheck,
  });

  const result: AiIntegrationTestResult = {
    ok: callRes.ok,
    provider,
    model: callRes.model,
    httpStatus: callRes.httpStatus,
    latencyMs: callRes.latencyMs,
    message: callRes.ok
      ? `Connected to ${meta.label} (${callRes.model}) — HTTP ${callRes.httpStatus} in ${callRes.latencyMs}ms.`
      : callRes.error || `Connection failed for ${meta.label}.`,
    error: callRes.ok ? undefined : callRes.error || 'CONNECTION_FAILED',
    testedAt,
  };

  reg.providers[provider] = {
    ...entry,
    lastTestOk: result.ok,
    lastTestHttpStatus: result.httpStatus,
    lastTestLatencyMs: result.latencyMs,
    lastTestMessage: scrubAiSecret(result.message, resolvedKey),
    lastTestError: result.error ? scrubAiSecret(result.error, resolvedKey) : null,
    lastTestedAt: testedAt,
  };
  const saved = await persistAiIntegrationsRegistry(reg);
  return {
    test: result,
    overview: buildAiIntegrationsOverview(saved.registry),
  };
}

export async function callConfiguredAdminLlm(params: {
  providerOverride?: 'auto' | AiIntegrationProviderId;
  systemPrompt: string;
  history: AiConversationTurn[];
  message: string;
  fetchImpl?: FetchLike;
  skipSsrfCheck?: boolean;
}): Promise<{
  attempted: boolean;
  ok: boolean;
  text?: string;
  providerUsed?: AiIntegrationProviderId;
  modelUsed?: string;
  httpStatus?: number | null;
  latencyMs?: number;
  error?: string;
}> {
  const reg = await loadAiIntegrationsRegistry();
  const order: AiIntegrationProviderId[] = [];

  if (
    params.providerOverride === 'openai' ||
    params.providerOverride === 'anthropic'
  ) {
    order.push(params.providerOverride);
  } else {
    order.push(reg.defaultProvider);
    if (
      reg.automaticFailover !== false &&
      reg.fallbackProvider &&
      reg.fallbackProvider !== reg.defaultProvider
    ) {
      order.push(reg.fallbackProvider);
    }
  }

  const normalizedHistory: Array<{ role: 'user' | 'assistant'; content: string }> =
    params.history.slice(-8).map((turn) => ({
      role: turn.role === 'assistant' ? 'assistant' : 'user',
      content: String(turn.text || '').slice(0, 1500),
    }));
  normalizedHistory.push({ role: 'user', content: params.message });

  let lastError: string | undefined;
  let lastStatus: number | null | undefined;
  let lastLatency = 0;
  let attempted = false;

  for (const providerId of order) {
    const entry = reg.providers[providerId];
    const resolved = resolveApiKey(entry);

    const isExplicit =
      params.providerOverride === 'openai' ||
      params.providerOverride === 'anthropic';

    if (!resolved.key) {
      if (isExplicit) {
        return {
          attempted: false,
          ok: false,
          providerUsed: providerId,
          error: `${AI_PROVIDER_META[providerId].label} is not configured with an API key.`,
        };
      }
      continue;
    }

    if (!entry.enabled) {
      if (isExplicit) {
        return {
          attempted: false,
          ok: false,
          providerUsed: providerId,
          error: `${AI_PROVIDER_META[providerId].label} is currently disabled in AI Integrations.`,
        };
      }
      continue;
    }

    attempted = true;
    const callRes = await callProviderRaw({
      provider: providerId,
      baseUrl: entry.baseUrl,
      apiKey: resolved.key,
      model: entry.model,
      systemPrompt: params.systemPrompt,
      messages: normalizedHistory,
      maxTokens: entry.maxOutputTokens ?? 900,
      temperature: entry.temperature !== undefined ? entry.temperature : 0.2,
      timeoutMs: entry.timeoutMs ?? 15_000,
      fetchImpl: params.fetchImpl,
      skipSsrfCheck: params.skipSsrfCheck,
    });

    lastStatus = callRes.httpStatus;
    lastLatency = callRes.latencyMs;

    if (callRes.ok && callRes.text) {
      return {
        attempted: true,
        ok: true,
        text: callRes.text,
        providerUsed: providerId,
        modelUsed: callRes.model,
        httpStatus: callRes.httpStatus,
        latencyMs: callRes.latencyMs,
      };
    }

    lastError = callRes.error;
    if (order.length === 1 || providerId === order[order.length - 1]) {
      return {
        attempted,
        ok: false,
        providerUsed: providerId,
        modelUsed: entry.model,
        httpStatus: lastStatus,
        latencyMs: lastLatency,
        error: lastError,
      };
    }
  }

  return {
    attempted,
    ok: false,
    httpStatus: lastStatus,
    latencyMs: lastLatency,
    error: lastError,
  };
}

/**
 * Unified AIProviderManager & AIIntegrationService facade matching KRYPTON FF architecture.
 */
export const AIProviderManager = {
  getOverview: getAiIntegrationsOverview,
  updateProvider: updateAiIntegrationProvider,
  setDefaultProvider: setDefaultAiIntegrationProvider,
  updateRouting: updateAiRoutingSettings,
  testConnection: testAiIntegrationConnection,
  callAdminLlm: callConfiguredAdminLlm,
  modelSupportsTemperature,
};

export const AIIntegrationService = AIProviderManager;
