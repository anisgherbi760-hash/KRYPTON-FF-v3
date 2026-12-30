import crypto from 'node:crypto';
import type {
  ApiCredentialAuthMethod,
  ApiCredentialHttpMethod,
  ApiCredentialPublicRecord,
  ApiCredentialServiceType,
  ApiCredentialsOverview,
  ApiCredentialTestClassification,
  ApiCredentialTestResult,
} from '../src/types/krypton.ts';
import { scrubAiSecret } from './ai-integrations.ts';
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
  type StoredApiCredentialRecord,
} from './store.ts';
import {
  getApiCredentialsFromSupabase,
  isSupabaseConfigured,
  saveApiCredentialsToSupabaseUnlocked,
  withAppSettingLock,
} from './supabase.ts';

function readByDotPath(obj: unknown, dotPath: string): unknown {
  if (!obj || typeof obj !== 'object') return undefined;
  const parts = String(dotPath || '').split('.').filter(Boolean);
  let cur: unknown = obj;
  for (const part of parts) {
    if (!cur || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

export function applyResponseMapping(
  payload: unknown,
  mapping: Record<string, string>
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [sourcePath, targetField] of Object.entries(mapping || {})) {
    const src = sourcePath.trim();
    const tgt = targetField.trim();
    if (!src || !tgt) continue;
    const value = readByDotPath(payload, src);
    if (value !== undefined) {
      out[tgt] = value;
    }
  }
  return out;
}

function getEnvValue(envVarName: string | null | undefined): string | null {
  if (!envVarName || !/^[A-Z][A-Z0-9_]{1,63}$/.test(envVarName)) return null;
  const val = process.env[envVarName]?.trim();
  return val || null;
}

function resolveCredentialSecret(record: StoredApiCredentialRecord): {
  key: string | null;
  source: 'stored_encrypted' | 'env' | 'none';
} {
  if (record.encryptedApiKey) {
    const decrypted = decryptSecret(record.encryptedApiKey);
    if (decrypted && decrypted.trim()) {
      return { key: decrypted.trim(), source: 'stored_encrypted' };
    }
  }
  const envVal = getEnvValue(record.envVarName);
  if (envVal) {
    return { key: envVal, source: 'env' };
  }
  return { key: null, source: 'none' };
}

export function toPublicApiCredential(
  record: StoredApiCredentialRecord
): ApiCredentialPublicRecord {
  const resolved = resolveCredentialSecret(record);
  const envConfigured = Boolean(getEnvValue(record.envVarName));
  return {
    id: record.id,
    name: record.name,
    serviceType: record.serviceType,
    serviceName: record.serviceName,
    description: record.description,
    hasStoredKey: Boolean(record.encryptedApiKey),
    envVarName: record.envVarName,
    envConfigured,
    keySource: resolved.source,
    baseUrl: record.baseUrl,
    endpoint: record.endpoint,
    httpMethod: record.httpMethod,
    authMethod: record.authMethod,
    authHeader: record.authHeader,
    authPrefix: record.authPrefix,
    authParamName: record.authParamName,
    modelName: record.modelName,
    headers: { ...(record.headers || {}) },
    queryParams: { ...(record.queryParams || {}) },
    jsonBody: record.jsonBody,
    responseMapping: { ...(record.responseMapping || {}) },
    associatedProviderId: record.associatedProviderId,
    associatedService: record.associatedService,
    timeoutMs: record.timeoutMs,
    maxRetries: record.maxRetries,
    rateLimitPerMinute: record.rateLimitPerMinute,
    enabled: record.enabled,
    status: record.status,
    lastTestStatus: record.lastTestStatus,
    lastTestOk: record.lastTestOk,
    lastTestHttpStatus: record.lastTestHttpStatus,
    lastTestLatencyMs: record.lastTestLatencyMs,
    lastTestMessage: record.lastTestMessage
      ? scrubAiSecret(record.lastTestMessage, resolved.key)
      : null,
    lastTestError: record.lastTestError
      ? scrubAiSecret(record.lastTestError, resolved.key)
      : null,
    lastTestedAt: record.lastTestedAt,
    lastUsedAt: record.lastUsedAt,
    totalRequests: record.totalRequests,
    totalErrors: record.totalErrors,
    avgLatencyMs: record.avgLatencyMs,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export async function loadApiCredentials(): Promise<StoredApiCredentialRecord[]> {
  if (isSupabaseConfigured()) {
    const sup = await getApiCredentialsFromSupabase();
    if (sup) {
      const db = getDb();
      db.apiCredentials = sup;
      return sup;
    }
  }
  const db = getDb();
  if (!Array.isArray(db.apiCredentials)) {
    db.apiCredentials = [];
  }
  return db.apiCredentials;
}

export async function persistApiCredentials(
  list: StoredApiCredentialRecord[]
): Promise<{ ok: boolean; error?: string }> {
  return withAppSettingLock('api_credentials_registry', async () => {
    const db = getDb();
    db.apiCredentials = list;
    if (isSupabaseConfigured()) {
      const saved = await saveApiCredentialsToSupabaseUnlocked(list);
      if (!saved.ok) {
        return { ok: false, error: saved.error || 'Failed to persist credentials.' };
      }
      return { ok: true };
    }
    saveDb();
    return { ok: true };
  });
}

export async function getApiCredentialsOverview(): Promise<ApiCredentialsOverview> {
  const list = await loadApiCredentials();
  const enc = getProviderEncryptionStatus();
  return {
    credentials: list.map(toPublicApiCredential),
    encryptionConfigured: enc.encryptionConfigured,
    encryptionSource: enc.encryptionSource,
  };
}

export interface UpsertApiCredentialInput {
  name: string;
  serviceType: ApiCredentialServiceType;
  serviceName?: string;
  description?: string;
  apiKey?: string | null;
  clearApiKey?: boolean;
  envVarName?: string | null;
  baseUrl: string;
  endpoint?: string;
  httpMethod?: ApiCredentialHttpMethod;
  authMethod?: ApiCredentialAuthMethod;
  authHeader?: string;
  authPrefix?: string;
  authParamName?: string;
  modelName?: string | null;
  headers?: Record<string, string>;
  queryParams?: Record<string, string>;
  jsonBody?: string | null;
  responseMapping?: Record<string, string>;
  associatedProviderId?: string | null;
  associatedService?: string | null;
  timeoutMs?: number;
  maxRetries?: number;
  rateLimitPerMinute?: number;
  enabled?: boolean;
}

function validateJsonBodyIfProvided(body: string | null | undefined): {
  ok: boolean;
  normalized: string | null;
  error?: string;
} {
  if (!body || !body.trim()) return { ok: true, normalized: null };
  try {
    const parsed = JSON.parse(body);
    if (parsed === null || typeof parsed !== 'object') {
      return { ok: false, normalized: null, error: 'JSON body must be a valid JSON object or array.' };
    }
    return { ok: true, normalized: JSON.stringify(parsed, null, 2) };
  } catch {
    return { ok: false, normalized: null, error: 'Invalid JSON syntax in request body.' };
  }
}

export async function createApiCredential(
  input: UpsertApiCredentialInput,
  options?: { skipSsrfCheck?: boolean }
): Promise<
  | { ok: true; credential: ApiCredentialPublicRecord; overview: ApiCredentialsOverview }
  | { ok: false; error: string }
> {
  const baseUrl = input.baseUrl.trim().replace(/\/+$/, '');
  if (!options?.skipSsrfCheck) {
    const safe = await assertSafeExternalHttpsUrl(baseUrl);
    if (!safe.valid) return { ok: false, error: safe.error || 'Unsafe or invalid base URL.' };
  } else if (!/^https?:\/\//i.test(baseUrl)) {
    return { ok: false, error: 'Base URL must start with https:// (or http:// in test mode).' };
  }

  const bodyCheck = validateJsonBodyIfProvided(input.jsonBody);
  if (!bodyCheck.ok) return { ok: false, error: bodyCheck.error! };

  const envVar = input.envVarName?.trim().toUpperCase() || null;
  if (envVar && !/^[A-Z][A-Z0-9_]{1,63}$/.test(envVar)) {
    return { ok: false, error: 'Environment variable name must be uppercase letters, digits, or underscores.' };
  }

  const rawKey = typeof input.apiKey === 'string' && input.apiKey.trim() ? input.apiKey.trim() : null;
  const now = new Date().toISOString();
  const enabled = input.enabled !== false;

  const record: StoredApiCredentialRecord = {
    id: `cred-${crypto.randomUUID()}`,
    name: input.name.trim(),
    serviceType: input.serviceType,
    serviceName: (input.serviceName || input.serviceType).trim(),
    description: (input.description || '').trim().slice(0, 400),
    encryptedApiKey: rawKey ? encryptSecret(rawKey) : null,
    envVarName: envVar,
    baseUrl,
    endpoint: (input.endpoint || '/').trim() || '/',
    httpMethod: input.httpMethod || (input.serviceType === 'openai' || input.serviceType === 'anthropic' ? 'POST' : 'GET'),
    authMethod: input.authMethod || (input.serviceType === 'anthropic' ? 'api_key_header' : rawKey || envVar ? 'bearer' : 'none'),
    authHeader: (input.authHeader || (input.serviceType === 'anthropic' ? 'x-api-key' : 'Authorization')).trim(),
    authPrefix: input.authPrefix ?? (input.serviceType === 'anthropic' ? '' : 'Bearer '),
    authParamName: (input.authParamName || 'api_key').trim(),
    modelName: input.modelName?.trim() || null,
    headers: input.headers || {},
    queryParams: input.queryParams || {},
    jsonBody: bodyCheck.normalized,
    responseMapping: input.responseMapping || {},
    associatedProviderId: input.associatedProviderId?.trim() || null,
    associatedService: input.associatedService?.trim() || null,
    timeoutMs: Math.min(30_000, Math.max(1500, Number(input.timeoutMs) || 8000)),
    maxRetries: Math.min(3, Math.max(0, Math.round(Number(input.maxRetries) || 0))),
    rateLimitPerMinute: Math.min(600, Math.max(1, Math.round(Number(input.rateLimitPerMinute) || 60))),
    enabled,
    status: enabled ? 'active' : 'disabled',
    lastTestStatus: null,
    lastTestOk: null,
    lastTestHttpStatus: null,
    lastTestLatencyMs: null,
    lastTestMessage: null,
    lastTestError: null,
    lastTestedAt: null,
    lastUsedAt: null,
    totalRequests: 0,
    totalErrors: 0,
    avgLatencyMs: 0,
    createdAt: now,
    updatedAt: now,
  };

  const list = await loadApiCredentials();
  const next = [record, ...list];
  const saved = await persistApiCredentials(next);
  if (!saved.ok) return { ok: false, error: saved.error || 'Failed to save credential.' };

  const enc = getProviderEncryptionStatus();
  return {
    ok: true,
    credential: toPublicApiCredential(record),
    overview: {
      credentials: next.map(toPublicApiCredential),
      encryptionConfigured: enc.encryptionConfigured,
      encryptionSource: enc.encryptionSource,
    },
  };
}

export async function updateApiCredential(
  id: string,
  patch: Partial<UpsertApiCredentialInput>,
  options?: { skipSsrfCheck?: boolean }
): Promise<
  | { ok: true; credential: ApiCredentialPublicRecord; overview: ApiCredentialsOverview }
  | { ok: false; notFound?: boolean; error: string }
> {
  const list = await loadApiCredentials();
  const idx = list.findIndex((c) => c.id === id);
  if (idx === -1) return { ok: false, notFound: true, error: 'Credential not found.' };

  const current = list[idx];
  const nextBaseUrl = patch.baseUrl !== undefined ? patch.baseUrl.trim().replace(/\/+$/, '') : current.baseUrl;
  if (patch.baseUrl !== undefined) {
    if (!options?.skipSsrfCheck) {
      const safe = await assertSafeExternalHttpsUrl(nextBaseUrl);
      if (!safe.valid) return { ok: false, error: safe.error || 'Unsafe or invalid base URL.' };
    } else if (!/^https?:\/\//i.test(nextBaseUrl)) {
      return { ok: false, error: 'Base URL must start with https:// (or http:// in test mode).' };
    }
  }

  let nextJsonBody = current.jsonBody;
  if (patch.jsonBody !== undefined) {
    const bodyCheck = validateJsonBodyIfProvided(patch.jsonBody);
    if (!bodyCheck.ok) return { ok: false, error: bodyCheck.error! };
    nextJsonBody = bodyCheck.normalized;
  }

  let nextEncryptedKey = current.encryptedApiKey;
  if (patch.clearApiKey) {
    nextEncryptedKey = null;
  } else if (typeof patch.apiKey === 'string' && patch.apiKey.trim()) {
    nextEncryptedKey = encryptSecret(patch.apiKey.trim());
  }

  const nextEnvVar =
    patch.envVarName !== undefined
      ? patch.envVarName?.trim().toUpperCase() || null
      : current.envVarName;
  if (nextEnvVar && !/^[A-Z][A-Z0-9_]{1,63}$/.test(nextEnvVar)) {
    return { ok: false, error: 'Invalid environment variable name.' };
  }

  const nextEnabled = patch.enabled !== undefined ? Boolean(patch.enabled) : current.enabled;
  const updated: StoredApiCredentialRecord = {
    ...current,
    name: patch.name !== undefined ? patch.name.trim() : current.name,
    serviceType: patch.serviceType ?? current.serviceType,
    serviceName: patch.serviceName !== undefined ? patch.serviceName.trim() : current.serviceName,
    description: patch.description !== undefined ? patch.description.trim().slice(0, 400) : current.description,
    encryptedApiKey: nextEncryptedKey,
    envVarName: nextEnvVar,
    baseUrl: nextBaseUrl,
    endpoint: patch.endpoint !== undefined ? patch.endpoint.trim() || '/' : current.endpoint,
    httpMethod: patch.httpMethod ?? current.httpMethod,
    authMethod: patch.authMethod ?? current.authMethod,
    authHeader: patch.authHeader !== undefined ? patch.authHeader.trim() : current.authHeader,
    authPrefix: patch.authPrefix !== undefined ? patch.authPrefix : current.authPrefix,
    authParamName: patch.authParamName !== undefined ? patch.authParamName.trim() : current.authParamName,
    modelName: patch.modelName !== undefined ? patch.modelName?.trim() || null : current.modelName,
    headers: patch.headers !== undefined ? patch.headers : current.headers,
    queryParams: patch.queryParams !== undefined ? patch.queryParams : current.queryParams,
    jsonBody: nextJsonBody,
    responseMapping: patch.responseMapping !== undefined ? patch.responseMapping : current.responseMapping,
    associatedProviderId:
      patch.associatedProviderId !== undefined ? patch.associatedProviderId?.trim() || null : current.associatedProviderId,
    associatedService:
      patch.associatedService !== undefined ? patch.associatedService?.trim() || null : current.associatedService,
    timeoutMs:
      patch.timeoutMs !== undefined
        ? Math.min(30_000, Math.max(1500, Number(patch.timeoutMs) || 8000))
        : current.timeoutMs,
    maxRetries:
      patch.maxRetries !== undefined
        ? Math.min(3, Math.max(0, Math.round(Number(patch.maxRetries) || 0)))
        : current.maxRetries,
    rateLimitPerMinute:
      patch.rateLimitPerMinute !== undefined
        ? Math.min(600, Math.max(1, Math.round(Number(patch.rateLimitPerMinute) || 60)))
        : current.rateLimitPerMinute,
    enabled: nextEnabled,
    status: nextEnabled ? 'active' : 'disabled',
    updatedAt: new Date().toISOString(),
  };

  const nextList = [...list];
  nextList[idx] = updated;
  const saved = await persistApiCredentials(nextList);
  if (!saved.ok) return { ok: false, error: saved.error || 'Failed to update credential.' };

  const enc = getProviderEncryptionStatus();
  return {
    ok: true,
    credential: toPublicApiCredential(updated),
    overview: {
      credentials: nextList.map(toPublicApiCredential),
      encryptionConfigured: enc.encryptionConfigured,
      encryptionSource: enc.encryptionSource,
    },
  };
}

export interface VerifyAndAutoConfigureInput {
  name: string;
  serviceType: ApiCredentialServiceType;
  apiKey: string;
  baseUrl?: string;
  endpoint?: string;
}

export async function verifyAndAutoConfigureCredential(
  input: VerifyAndAutoConfigureInput,
  options?: { fetchImpl?: typeof fetch; skipSsrfCheck?: boolean }
): Promise<
  | {
      ok: true;
      discoveredBaseUrl: string;
      discoveredEndpoint: string;
      authMethod: ApiCredentialAuthMethod;
      authHeader: string;
      authParamName: string;
      models: string[];
      testResult: ApiCredentialTestResult;
    }
  | { ok: false; error: string }
> {
  const serviceType = input.serviceType;
  const rawKey = (input.apiKey || '').trim();
  if (!rawKey) {
    return { ok: false, error: 'API key is required for verification.' };
  }

  let baseUrl = '';
  let endpoint = '';
  let authMethod: ApiCredentialAuthMethod = 'bearer';
  let authHeader = 'Authorization';
  let authPrefix = 'Bearer ';
  let authParamName = 'api_key';

  if (serviceType === 'openai') {
    baseUrl = 'https://api.openai.com';
    endpoint = '/v1/models';
    authMethod = 'bearer';
    authHeader = 'Authorization';
    authPrefix = 'Bearer ';
  } else if (serviceType === 'anthropic') {
    baseUrl = 'https://api.anthropic.com';
    endpoint = '/v1/models';
    authMethod = 'api_key_header';
    authHeader = 'x-api-key';
    authPrefix = '';
  } else if (serviceType === 'gemini') {
    baseUrl = 'https://generativelanguage.googleapis.com';
    endpoint = '/v1beta/models';
    authMethod = 'query_param';
    authParamName = 'key';
  } else {
    baseUrl = (input.baseUrl || '').trim().replace(/\/+$/, '');
    endpoint = (input.endpoint || '/').trim() || '/';
    if (!baseUrl) {
      return { ok: false, error: 'Base URL is required for custom REST/external APIs.' };
    }
  }

  let targetUrl: URL;
  try {
    const fullUrl =
      baseUrl.replace(/\/+$/, '') + (endpoint.startsWith('/') ? endpoint : `/${endpoint}`);
    targetUrl = new URL(fullUrl);
    if (authMethod === 'query_param') {
      targetUrl.searchParams.set(authParamName, rawKey);
    }
  } catch {
    return { ok: false, error: 'Invalid URL configuration for auto-configuration.' };
  }

  if (!options?.skipSsrfCheck) {
    const safe = await assertSafeExternalHttpsUrl(targetUrl.origin);
    if (!safe.valid) return { ok: false, error: safe.error || 'SSRF validation rejected URL.' };
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (authMethod === 'bearer') {
    headers['Authorization'] = `Bearer ${rawKey}`;
  } else if (authMethod === 'api_key_header') {
    headers[authHeader] = `${authPrefix}${rawKey}`;
  }
  if (serviceType === 'anthropic') {
    headers['anthropic-version'] = '2023-06-01';
  }

  const fetchFn = options?.fetchImpl || fetch;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  const startedAt = Date.now();
  let models: string[] = [];
  let testResult: ApiCredentialTestResult;
  const testedAt = new Date().toISOString();

  try {
    const res = await fetchFn(targetUrl.toString(), {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    const latencyMs = Date.now() - startedAt;
    const rawText = await res.text().catch(() => '');
    const safeText = scrubAiSecret(rawText.slice(0, 500), rawKey);

    if (res.ok) {
      try {
        const parsed = JSON.parse(rawText);
        if (serviceType === 'openai' && Array.isArray(parsed?.data)) {
          models = parsed.data
            .map((m: any) => String(m.id || ''))
            .filter((id: string) => id.includes('gpt') || id.includes('o1') || id.includes('o3') || id.includes('o4') || id.includes('chat'));
          if (models.length === 0) {
            models = parsed.data.map((m: any) => String(m.id || '')).filter(Boolean).slice(0, 30);
          }
        } else if (serviceType === 'anthropic') {
          models = ['claude-3-5-sonnet-latest', 'claude-3-5-haiku-latest', 'claude-3-opus-latest'];
          if (Array.isArray(parsed?.data)) {
            const fetched = parsed.data.map((m: any) => String(m.id || '')).filter(Boolean);
            if (fetched.length > 0) models = Array.from(new Set([...fetched, ...models]));
          }
        } else if (serviceType === 'gemini' && Array.isArray(parsed?.models)) {
          models = parsed.models
            .map((m: any) => String(m.name || '').replace('models/', ''))
            .filter((m: string) => m.includes('gemini'));
          if (models.length === 0) {
            models = ['gemini-2.0-flash', 'gemini-1.5-pro', 'gemini-1.5-flash'];
          }
        } else {
          models = ['default-model'];
        }
      } catch {
        models = ['default-model'];
      }

      testResult = {
        ok: true,
        credentialId: 'temp-verify',
        classification: 'valid',
        httpStatus: res.status,
        latencyMs,
        message: `Verified successfully (HTTP ${res.status}, ${latencyMs}ms). Discovered ${models.length} model(s).`,
        testedAt,
      };
    } else {
      const classification = classifyCredentialHttpFailure(res.status, safeText);
      testResult = {
        ok: false,
        credentialId: 'temp-verify',
        classification,
        httpStatus: res.status,
        latencyMs,
        message: `Verification failed (${classification}, HTTP ${res.status}).`,
        error: sanitizeProviderErrorText(safeText || `HTTP ${res.status}`, rawKey),
        testedAt,
      };
      if (serviceType === 'anthropic') {
        models = ['claude-3-5-sonnet-latest', 'claude-3-5-haiku-latest', 'claude-3-opus-latest'];
      } else if (serviceType === 'openai') {
        models = ['gpt-4o-mini', 'gpt-4o', 'o4-mini'];
      } else if (serviceType === 'gemini') {
        models = ['gemini-2.0-flash', 'gemini-1.5-pro'];
      }
    }
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const isAbort =
      err instanceof Error && (err.name === 'AbortError' || /abort|timeout/i.test(err.message));
    const safeErr = scrubAiSecret(
      err instanceof Error ? err.message : String(err),
      rawKey
    );
    testResult = {
      ok: false,
      credentialId: 'temp-verify',
      classification: isAbort ? 'timeout' : 'network_error',
      httpStatus: null,
      latencyMs,
      message: isAbort ? 'Verification request timed out.' : 'Network error during verification.',
      error: safeErr,
      testedAt,
    };
    if (serviceType === 'anthropic') {
      models = ['claude-3-5-sonnet-latest', 'claude-3-5-haiku-latest'];
    } else if (serviceType === 'openai') {
      models = ['gpt-4o-mini', 'gpt-4o', 'o4-mini'];
    } else if (serviceType === 'gemini') {
      models = ['gemini-2.0-flash', 'gemini-1.5-pro'];
    } else {
      models = ['default-model'];
    }
  } finally {
    clearTimeout(timeout);
  }

  return {
    ok: true,
    discoveredBaseUrl: baseUrl,
    discoveredEndpoint: endpoint,
    authMethod,
    authHeader,
    authParamName,
    models,
    testResult,
  };
}

export async function duplicateApiCredential(id: string): Promise<
  | { ok: true; credential: ApiCredentialPublicRecord; overview: ApiCredentialsOverview }
  | { ok: false; notFound?: boolean; error: string }
> {
  const list = await loadApiCredentials();
  const source = list.find((c) => c.id === id);
  if (!source) return { ok: false, notFound: true, error: 'Credential not found.' };

  const now = new Date().toISOString();
  const copy: StoredApiCredentialRecord = {
    ...source,
    id: `cred-${crypto.randomUUID()}`,
    name: `${source.name} (Copy)`,
    encryptedApiKey: null, // Never silently clone stored secret
    enabled: false,
    status: 'disabled',
    lastTestStatus: null,
    lastTestOk: null,
    lastTestHttpStatus: null,
    lastTestLatencyMs: null,
    lastTestMessage: null,
    lastTestError: null,
    lastTestedAt: null,
    lastUsedAt: null,
    totalRequests: 0,
    totalErrors: 0,
    avgLatencyMs: 0,
    createdAt: now,
    updatedAt: now,
  };

  const nextList = [copy, ...list];
  const saved = await persistApiCredentials(nextList);
  if (!saved.ok) return { ok: false, error: saved.error || 'Failed to duplicate credential.' };

  const enc = getProviderEncryptionStatus();
  return {
    ok: true,
    credential: toPublicApiCredential(copy),
    overview: {
      credentials: nextList.map(toPublicApiCredential),
      encryptionConfigured: enc.encryptionConfigured,
      encryptionSource: enc.encryptionSource,
    },
  };
}

export async function deleteApiCredential(id: string): Promise<
  | {
      ok: true;
      unlinkedServices: string[];
      overview: ApiCredentialsOverview;
    }
  | { ok: false; notFound?: boolean; error: string }
> {
  const list = await loadApiCredentials();
  const idx = list.findIndex((c) => c.id === id);
  if (idx === -1) return { ok: false, notFound: true, error: 'Credential not found.' };

  const target = list[idx];
  const unlinkedServices: string[] = [];
  if (target.associatedProviderId) unlinkedServices.push(`provider:${target.associatedProviderId}`);
  if (target.associatedService) unlinkedServices.push(target.associatedService);

  const nextList = list.filter((c) => c.id !== id);
  const saved = await persistApiCredentials(nextList);
  if (!saved.ok) return { ok: false, error: saved.error || 'Failed to delete credential.' };

  const enc = getProviderEncryptionStatus();
  return {
    ok: true,
    unlinkedServices,
    overview: {
      credentials: nextList.map(toPublicApiCredential),
      encryptionConfigured: enc.encryptionConfigured,
      encryptionSource: enc.encryptionSource,
    },
  };
}

function classifyCredentialHttpFailure(status: number, bodyText: string): ApiCredentialTestClassification {
  const lower = bodyText.toLowerCase();
  if (status === 401) {
    return lower.includes('invalid') || lower.includes('api_key') || lower.includes('incorrect')
      ? 'invalid_key'
      : 'unauthorized';
  }
  if (status === 403) return 'forbidden';
  if (status === 404 && lower.includes('model')) return 'model_not_found';
  if (status === 429) return 'rate_limited';
  if (status >= 500) return 'provider_unavailable';
  return 'provider_unavailable';
}

export async function testApiCredentialById(
  id: string,
  options?: { fetchImpl?: typeof fetch; skipSsrfCheck?: boolean }
): Promise<
  | { ok: true; test: ApiCredentialTestResult; overview: ApiCredentialsOverview }
  | { ok: false; notFound?: boolean; error: string }
> {
  const list = await loadApiCredentials();
  const idx = list.findIndex((c) => c.id === id);
  if (idx === -1) return { ok: false, notFound: true, error: 'Credential not found.' };

  const record = list[idx];
  const resolved = resolveCredentialSecret(record);
  const testedAt = new Date().toISOString();

  if (record.authMethod !== 'none' && !resolved.key) {
    const test: ApiCredentialTestResult = {
      ok: false,
      credentialId: id,
      classification: 'invalid_key',
      httpStatus: null,
      latencyMs: 0,
      message: 'API key is missing.',
      error: 'No stored key or configured environment variable found for this credential.',
      testedAt,
    };
    const updated: StoredApiCredentialRecord = {
      ...record,
      lastTestStatus: test.classification,
      lastTestOk: false,
      lastTestHttpStatus: null,
      lastTestLatencyMs: 0,
      lastTestMessage: test.message,
      lastTestError: test.error || null,
      lastTestedAt: testedAt,
      totalRequests: record.totalRequests + 1,
      totalErrors: record.totalErrors + 1,
      updatedAt: testedAt,
    };
    const nextList = [...list];
    nextList[idx] = updated;
    await persistApiCredentials(nextList);
    const enc = getProviderEncryptionStatus();
    return {
      ok: true,
      test,
      overview: {
        credentials: nextList.map(toPublicApiCredential),
        encryptionConfigured: enc.encryptionConfigured,
        encryptionSource: enc.encryptionSource,
      },
    };
  }

  let targetUrl: URL;
  try {
    const rawUrl =
      record.baseUrl.replace(/\/+$/, '') +
      (record.endpoint.startsWith('/') ? record.endpoint : `/${record.endpoint}`);
    targetUrl = new URL(rawUrl);
    for (const [k, v] of Object.entries(record.queryParams || {})) {
      if (k.trim()) targetUrl.searchParams.set(k.trim(), v);
    }
    if (record.authMethod === 'query_param' && resolved.key) {
      targetUrl.searchParams.set(record.authParamName || 'api_key', resolved.key);
    }
  } catch {
    return { ok: false, error: 'Invalid credential URL configuration.' };
  }

  if (!options?.skipSsrfCheck) {
    const safe = await assertSafeExternalHttpsUrl(targetUrl.origin);
    if (!safe.valid) return { ok: false, error: safe.error || 'SSRF validation rejected URL.' };
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(record.headers || {}),
  };
  if (record.authMethod === 'bearer' && resolved.key) {
    headers['Authorization'] = `Bearer ${resolved.key}`;
  } else if (record.authMethod === 'api_key_header' && resolved.key) {
    const headerName = record.authHeader || 'x-api-key';
    headers[headerName] = `${record.authPrefix || ''}${resolved.key}`;
  }
  if (record.serviceType === 'anthropic' && !headers['anthropic-version']) {
    headers['anthropic-version'] = '2023-06-01';
  }

  let bodyStr: string | undefined;
  const method = record.httpMethod || 'GET';
  if (method !== 'GET') {
    if (record.jsonBody) {
      bodyStr = record.jsonBody;
    } else if (record.serviceType === 'openai') {
      bodyStr = JSON.stringify({
        model: record.modelName || 'gpt-4o-mini',
        messages: [{ role: 'user', content: 'ping' }],
        max_tokens: 8,
      });
    } else if (record.serviceType === 'anthropic') {
      bodyStr = JSON.stringify({
        model: record.modelName || 'claude-3-5-sonnet-20241022',
        max_tokens: 8,
        messages: [{ role: 'user', content: 'ping' }],
      });
    }
    if (bodyStr && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
  }

  const fetchFn = options?.fetchImpl || fetch;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), record.timeoutMs || 8000);
  const startedAt = Date.now();
  let test: ApiCredentialTestResult;

  try {
    const res = await fetchFn(targetUrl.toString(), {
      method,
      headers,
      body: bodyStr,
      signal: controller.signal,
    });
    const latencyMs = Date.now() - startedAt;
    const rawText = await res.text().catch(() => '');
    const safeText = scrubAiSecret(rawText.slice(0, 400), resolved.key);

    if (res.ok) {
      let mappedPreview: Record<string, unknown> | undefined;
      try {
        const parsedJson = JSON.parse(rawText);
        if (Object.keys(record.responseMapping || {}).length > 0) {
          mappedPreview = applyResponseMapping(parsedJson, record.responseMapping);
        }
      } catch {
        // non-JSON 200 OK
      }
      test = {
        ok: true,
        credentialId: id,
        classification: 'valid',
        httpStatus: res.status,
        latencyMs,
        message: `Connected successfully (HTTP ${res.status}, ${latencyMs}ms).`,
        mappedPreview,
        testedAt,
      };
    } else {
      const classification = classifyCredentialHttpFailure(res.status, safeText);
      test = {
        ok: false,
        credentialId: id,
        classification,
        httpStatus: res.status,
        latencyMs,
        message: `Connection failed (${classification}, HTTP ${res.status}).`,
        error: sanitizeProviderErrorText(safeText || `HTTP ${res.status}`, resolved.key),
        testedAt,
      };
    }
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const isAbort =
      err instanceof Error && (err.name === 'AbortError' || /abort|timeout/i.test(err.message));
    const safeErr = scrubAiSecret(
      err instanceof Error ? err.message : String(err),
      resolved.key
    );
    test = {
      ok: false,
      credentialId: id,
      classification: isAbort ? 'timeout' : 'network_error',
      httpStatus: null,
      latencyMs,
      message: isAbort
        ? `Request timed out after ${record.timeoutMs}ms.`
        : 'Network error while contacting endpoint.',
      error: safeErr,
      testedAt,
    };
  } finally {
    clearTimeout(timeout);
  }

  const nextTotalReq = record.totalRequests + 1;
  const nextAvg = Math.round(
    (record.avgLatencyMs * record.totalRequests + test.latencyMs) / nextTotalReq
  );
  const updated: StoredApiCredentialRecord = {
    ...record,
    lastTestStatus: test.classification,
    lastTestOk: test.ok,
    lastTestHttpStatus: test.httpStatus,
    lastTestLatencyMs: test.latencyMs,
    lastTestMessage: test.message,
    lastTestError: test.error || null,
    lastTestedAt: testedAt,
    lastUsedAt: testedAt,
    totalRequests: nextTotalReq,
    totalErrors: test.ok ? record.totalErrors : record.totalErrors + 1,
    avgLatencyMs: nextAvg,
    updatedAt: testedAt,
  };

  const nextList = [...list];
  nextList[idx] = updated;
  await persistApiCredentials(nextList);

  const enc = getProviderEncryptionStatus();
  return {
    ok: true,
    test,
    overview: {
      credentials: nextList.map(toPublicApiCredential),
      encryptionConfigured: enc.encryptionConfigured,
      encryptionSource: enc.encryptionSource,
    },
  };
}
