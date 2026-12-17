import crypto from 'crypto';
import type {
  ApiAuthType,
  ApiHttpMethod,
  ApiManagerOverview,
  ApiProviderChangeLogEntry,
  ApiProviderPublicConfig,
  ApiProviderStatus,
  ApiRegionCode,
  ApiRequestParamsConfig,
  ApiResponseMapping,
  CheckerRegion,
  FreeFireAccountProfile,
  ProviderDiagnosticsResult,
} from '../src/types/krypton.ts';
import {
  encryptSecret,
  extractApiKeyLast4,
  getProviderEncryptionStatus,
} from './crypto.ts';
import {
  assertSafeCustomProviderUrl,
  clearGenericProviderCache,
  lookupGenericProviderAccount,
  testGenericProviderConnection,
  validateCustomProviderBaseUrl,
  validateCustomProviderEndpoint,
} from './providers/generic-provider.ts';
import {
  clearNexffCache,
  lookupNexffAccount,
  NEXFF_BASE_URL,
  NEXFF_PLAYER_ENDPOINT,
  NEXFF_PROVIDER_NAME,
  testNexffConnection,
} from './providers/nexff-provider.ts';
import {
  clearProviderCache as clearNftokenCache,
  fetchNftokenImage,
  lookupNftokenAccount,
  NFTOKEN_BASE_URL,
  NFTOKEN_CONFIRMED_REGIONS,
  NFTOKEN_PLAYER_ENDPOINT,
  NFTOKEN_PROVIDER_NAME,
  testNftokenConnection,
  type FetchLike,
} from './providers/nftoken-provider.ts';
import {
  ALL_PROVIDER_REGIONS,
  createDefaultProvidersRegistry,
  getDb,
  getEnvProviderConfig,
  getNexffProviderConfig,
  NEXFF_PROVIDER_ID,
  NFTOKEN_PROVIDER_ID,
  normalizeStoredProviderConfig,
  normalizeStoredProvidersRegistry,
  sanitizeProviderForPersistence,
  sanitizeProviderHeadersForStore,
  sanitizeStringRecordForStore,
  saveDb,
  toPublicProviderConfig,
  type StoredApiProviderConfig,
  type StoredApiProvidersRegistry,
} from './store.ts';
import {
  getApiProvidersRegistryFromSupabase,
  isSupabaseConfigured,
  resetProviderConfigInSupabase,
  saveApiProvidersRegistryToSupabase,
} from './supabase.ts';

export function clearProviderCache(providerId?: string): void {
  clearGenericProviderCache(providerId);
  if (!providerId || providerId === NFTOKEN_PROVIDER_ID) {
    clearNftokenCache();
  }
  if (!providerId || providerId === NEXFF_PROVIDER_ID) {
    clearNexffCache();
  }
}

export function validateProviderBaseUrl(rawUrl: string) {
  return validateCustomProviderBaseUrl(rawUrl);
}

export function validateProviderEndpoint(rawEndpoint: string) {
  return validateCustomProviderEndpoint(rawEndpoint);
}

export interface ApiProviderMutationInput {
  name?: string;
  baseUrl?: string;
  endpoint?: string;
  apiKey?: string;
  clearApiKey?: boolean;
  httpMethod?: ApiHttpMethod;
  authType?: ApiAuthType;
  authParamName?: string;
  headers?: Record<string, string>;
  requestParams?: Partial<ApiRequestParamsConfig>;
  responseMapping?: Partial<ApiResponseMapping>;
  supportedRegions?: ApiRegionCode[];
  timeoutMs?: number;
  cacheTtlSeconds?: number;
  rateLimitPerMinute?: number;
  status?: ApiProviderStatus;
  enabled?: boolean;
  testUid?: string;
}

export interface ProviderDraftOverrides extends ApiProviderMutationInput {}

function isConfigValidAndEnabled(cfg: StoredApiProviderConfig): boolean {
  if (cfg.status === 'disabled' || !cfg.enabled || !cfg.baseUrl) return false;
  return validateCustomProviderBaseUrl(cfg.baseUrl).valid;
}

function isNftokenNativeProvider(cfg: StoredApiProviderConfig): boolean {
  return (
    cfg.providerType === 'nftoken' &&
    cfg.baseUrl.replace(/\/+$/, '') === NFTOKEN_BASE_URL &&
    (cfg.endpoint || NFTOKEN_PLAYER_ENDPOINT) === NFTOKEN_PLAYER_ENDPOINT &&
    (cfg.httpMethod || 'GET') === 'GET' &&
    (cfg.authType || 'none') === 'none'
  );
}

function isNexffNativeProvider(cfg: StoredApiProviderConfig): boolean {
  return (
    cfg.providerType === 'nexff' ||
    cfg.baseUrl.replace(/\/+$/, '') === NEXFF_BASE_URL
  );
}

function appendChangeLog(
  registry: StoredApiProvidersRegistry,
  entry: Omit<ApiProviderChangeLogEntry, 'id' | 'createdAt'>
): void {
  const log: ApiProviderChangeLogEntry = {
    id: `plog-${crypto.randomUUID()}`,
    ...entry,
    createdAt: new Date().toISOString(),
  };
  registry.changeLogs = [log, ...(registry.changeLogs || [])].slice(0, 200);
}

async function loadRegistry(): Promise<StoredApiProvidersRegistry> {
  if (isSupabaseConfigured()) {
    const supReg = await getApiProvidersRegistryFromSupabase();
    const db = getDb();
    db.apiProvidersRegistry = supReg;
    db.apiProvider =
      supReg.providers.find((p) => p.id === supReg.activeProviderId) ||
      supReg.providers[0] ||
      getEnvProviderConfig();
    return supReg;
  }

  const db = getDb();
  const norm = normalizeStoredProvidersRegistry(
    db.apiProvidersRegistry,
    db.apiProvider
  );
  db.apiProvidersRegistry = norm;
  db.apiProvider =
    norm.providers.find((p) => p.id === norm.activeProviderId) ||
    norm.providers[0] ||
    getEnvProviderConfig();
  return norm;
}

async function persistRegistry(
  registry: StoredApiProvidersRegistry
): Promise<{ ok: boolean; registry: StoredApiProvidersRegistry; error?: string }> {
  const norm = normalizeStoredProvidersRegistry(registry);
  const sanitizedProviders = norm.providers.map(sanitizeProviderForPersistence);
  const cleanRegistry: StoredApiProvidersRegistry = {
    activeProviderId: norm.activeProviderId,
    fallbackProviderId: norm.fallbackProviderId,
    providers: sanitizedProviders,
    changeLogs: norm.changeLogs.slice(0, 200),
  };

  const active =
    cleanRegistry.providers.find((p) => p.id === cleanRegistry.activeProviderId) ||
    cleanRegistry.providers[0] ||
    getEnvProviderConfig();

  const db = getDb();
  db.apiProvidersRegistry = cleanRegistry;
  db.apiProvider = active;

  if (isSupabaseConfigured()) {
    const saved = await saveApiProvidersRegistryToSupabase(cleanRegistry);
    if (!saved.ok) {
      return {
        ok: false,
        registry: cleanRegistry,
        error: saved.error || 'تعذّر حفظ إعدادات مزودي API في قاعدة البيانات.',
      };
    }
  } else {
    saveDb();
  }

  return { ok: true, registry: cleanRegistry };
}

export async function getApiProvidersRegistry(): Promise<StoredApiProvidersRegistry> {
  return loadRegistry();
}

export async function getApiManagerOverview(): Promise<ApiManagerOverview> {
  const reg = await loadRegistry();
  const enc = getProviderEncryptionStatus();
  return {
    activeProviderId: reg.activeProviderId,
    fallbackProviderId: reg.fallbackProviderId,
    providers: reg.providers.map((p) => toPublicProviderConfig(p)),
    changeLogs: (reg.changeLogs || []).slice(0, 100),
    encryptionConfigured: enc.encryptionConfigured,
    encryptionSource: enc.encryptionSource,
  };
}

export async function resolveActiveProviderConfig(): Promise<StoredApiProviderConfig> {
  const reg = await loadRegistry();
  return (
    reg.providers.find((p) => p.id === reg.activeProviderId) ||
    reg.providers[0] ||
    getEnvProviderConfig()
  );
}

export function isFreeFireApiConfigured(): boolean {
  const db = getDb();
  const reg = normalizeStoredProvidersRegistry(
    db.apiProvidersRegistry,
    db.apiProvider
  );
  const active =
    reg.providers.find((p) => p.id === reg.activeProviderId) ||
    reg.providers[0] ||
    getEnvProviderConfig();
  return isConfigValidAndEnabled(active);
}

export async function isFreeFireApiConfiguredAsync(): Promise<boolean> {
  const cfg = await resolveActiveProviderConfig();
  return isConfigValidAndEnabled(cfg);
}

function applyMutationToProvider(
  base: StoredApiProviderConfig,
  input: ApiProviderMutationInput,
  options: { isCreate?: boolean } = {}
): { next: StoredApiProviderConfig; connectionChanged: boolean } {
  const now = new Date().toISOString();
  let connectionChanged = Boolean(options.isCreate);

  const nextBaseUrl =
    input.baseUrl !== undefined && input.baseUrl.trim()
      ? input.baseUrl.trim().replace(/\/+$/, '')
      : base.baseUrl;
  if (nextBaseUrl !== base.baseUrl) connectionChanged = true;

  const epCheck =
    input.endpoint !== undefined
      ? validateCustomProviderEndpoint(input.endpoint)
      : { valid: true as const, normalizedEndpoint: base.endpoint || '/' };
  const nextEndpoint = epCheck.valid ? epCheck.normalizedEndpoint : base.endpoint || '/';
  if (nextEndpoint !== (base.endpoint || '/')) connectionChanged = true;

  const nextMethod: ApiHttpMethod =
    input.httpMethod !== undefined
      ? input.httpMethod === 'POST'
        ? 'POST'
        : 'GET'
      : base.httpMethod || 'GET';
  if (nextMethod !== base.httpMethod) connectionChanged = true;

  const nextAuthType: ApiAuthType =
    input.authType !== undefined ? input.authType : base.authType || 'none';
  if (nextAuthType !== base.authType) connectionChanged = true;

  const nextAuthParam =
    input.authParamName !== undefined
      ? input.authParamName.trim().slice(0, 64)
      : base.authParamName || '';
  if (nextAuthParam !== (base.authParamName || '')) connectionChanged = true;

  const nextHeaders =
    input.headers !== undefined
      ? sanitizeProviderHeadersForStore(input.headers)
      : base.headers || {};
  if (JSON.stringify(nextHeaders) !== JSON.stringify(base.headers || {})) {
    connectionChanged = true;
  }

  const nextReqParams: ApiRequestParamsConfig = {
    uidParam:
      input.requestParams?.uidParam !== undefined && input.requestParams.uidParam.trim()
        ? input.requestParams.uidParam.trim().slice(0, 48)
        : base.requestParams?.uidParam || 'uid',
    regionParam:
      input.requestParams?.regionParam !== undefined
        ? input.requestParams.regionParam.trim().slice(0, 48)
        : base.requestParams?.regionParam ?? 'region',
    extraParams:
      input.requestParams?.extraParams !== undefined
        ? sanitizeStringRecordForStore(input.requestParams.extraParams)
        : base.requestParams?.extraParams || {},
  };
  if (JSON.stringify(nextReqParams) !== JSON.stringify(base.requestParams)) {
    connectionChanged = true;
  }

  const nextMapping: ApiResponseMapping = {
    ...(base.responseMapping || {}),
    ...(input.responseMapping || {}),
    nicknamePath:
      input.responseMapping?.nicknamePath?.trim() ||
      base.responseMapping?.nicknamePath ||
      'basicInfo.nickname',
  };
  if (JSON.stringify(nextMapping) !== JSON.stringify(base.responseMapping)) {
    connectionChanged = true;
  }

  let encryptedApiKey = base.encryptedApiKey ?? null;
  let apiKeyLast4 = base.apiKeyLast4 ?? null;
  let apiKeyUpdatedAt = base.apiKeyUpdatedAt ?? null;

  if (input.clearApiKey) {
    encryptedApiKey = null;
    apiKeyLast4 = null;
    apiKeyUpdatedAt = null;
    connectionChanged = true;
  } else if (typeof input.apiKey === 'string' && input.apiKey.trim()) {
    const cleanKey = input.apiKey.trim();
    encryptedApiKey = encryptSecret(cleanKey);
    apiKeyLast4 = extractApiKeyLast4(cleanKey);
    apiKeyUpdatedAt = now;
    connectionChanged = true;
  }

  const hasKey = Boolean(encryptedApiKey);
  const nextStatus: ApiProviderStatus =
    input.status !== undefined
      ? input.status
      : input.enabled !== undefined
      ? input.enabled
        ? 'active'
        : 'disabled'
      : base.status || 'active';

  const nextRegions =
    Array.isArray(input.supportedRegions) && input.supportedRegions.length > 0
      ? input.supportedRegions.filter((r): r is ApiRegionCode =>
          ALL_PROVIDER_REGIONS.includes(r)
        )
      : base.supportedRegions;

  const isNativeNftoken =
    base.id === NFTOKEN_PROVIDER_ID &&
    nextBaseUrl === NFTOKEN_BASE_URL &&
    nextEndpoint === NFTOKEN_PLAYER_ENDPOINT &&
    nextAuthType === 'none' &&
    nextMethod === 'GET';

  const merged = normalizeStoredProviderConfig({
    ...base,
    providerType: isNativeNftoken ? 'nftoken' : 'custom_json',
    name: input.name !== undefined && input.name.trim() ? input.name.trim() : base.name,
    baseUrl: nextBaseUrl,
    endpoint: nextEndpoint,
    status: nextStatus,
    enabled: nextStatus === 'active',
    httpMethod: nextMethod,
    authType: nextAuthType,
    authParamName: nextAuthParam,
    headers: nextHeaders,
    requestParams: nextReqParams,
    responseMapping: nextMapping,
    testUid:
      input.testUid !== undefined && /^\d{6,12}$/.test(input.testUid.trim())
        ? input.testUid.trim()
        : base.testUid || '338277714',
    supportedRegions:
      nextRegions.length > 0 ? nextRegions : base.supportedRegions || ['AUTO'],
    timeoutMs:
      typeof input.timeoutMs === 'number'
        ? Math.min(30_000, Math.max(1500, Math.round(input.timeoutMs)))
        : base.timeoutMs,
    cacheTtlSeconds:
      typeof input.cacheTtlSeconds === 'number'
        ? Math.min(3600, Math.max(0, Math.round(input.cacheTtlSeconds)))
        : base.cacheTtlSeconds,
    rateLimitPerMinute:
      typeof input.rateLimitPerMinute === 'number'
        ? Math.min(300, Math.max(1, Math.round(input.rateLimitPerMinute)))
        : base.rateLimitPerMinute,
    apiKey: null,
    encryptedApiKey,
    hasApiKey: hasKey,
    apiKeyLast4,
    apiKeyUpdatedAt,
    apiKeyDisabled: nextAuthType === 'none' && !hasKey,
    apiKeySource: hasKey ? 'encrypted_db' : 'none',
    lastStatus: connectionChanged ? 'untested' : base.lastStatus,
    lastError: connectionChanged ? null : base.lastError,
    lastHttpStatus: connectionChanged ? null : base.lastHttpStatus,
    lastDiagnosticDetail: connectionChanged ? null : base.lastDiagnosticDetail,
    updatedAt: now,
  });

  return { next: merged, connectionChanged };
}

export async function createApiProvider(
  input: ApiProviderMutationInput,
  actorEmail = 'super_admin',
  options: { skipDnsCheck?: boolean } = {}
): Promise<
  { ok: true; provider: ApiProviderPublicConfig; overview: ApiManagerOverview } | { ok: false; error: string }
> {
  const name = input.name?.trim() || '';
  if (!name || name.length < 2) {
    return { ok: false, error: 'اسم مزود API مطلوب (حرفان على الأقل).' };
  }
  const baseUrl = input.baseUrl?.trim() || '';
  const urlCheck = options.skipDnsCheck
    ? validateCustomProviderBaseUrl(baseUrl)
    : await assertSafeCustomProviderUrl(baseUrl);
  if (!urlCheck.valid) {
    return { ok: false, error: urlCheck.error };
  }

  const epCheck = validateCustomProviderEndpoint(input.endpoint || '/');
  if (!epCheck.valid) {
    return { ok: false, error: epCheck.error };
  }

  if (input.authType && input.authType !== 'none' && !input.apiKey?.trim()) {
    return {
      ok: false,
      error: `نوع المصادقة (${input.authType}) يتطلب إدخال API Key.`,
    };
  }

  const reg = await loadRegistry();
  if (reg.providers.length >= 25) {
    return {
      ok: false,
      error: 'تم بلوغ الحد الأقصى لعدد المزودات (25 مزوداً). احذف مزوداً قديماً أولاً.',
    };
  }

  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  const newId = `prov-${slug || 'custom'}-${crypto.randomBytes(3).toString('hex')}`;
  const normalizedBase =
    'normalizedBase' in urlCheck ? urlCheck.normalizedBase : urlCheck.normalizedUrl;
  const template = normalizeStoredProviderConfig({
    ...getEnvProviderConfig(),
    id: newId,
    isDefault: false,
    providerType: 'custom_json',
    name,
    baseUrl: normalizedBase ?? baseUrl.replace(/\/+$/, ''),
    endpoint: epCheck.normalizedEndpoint,
    createdAt: new Date().toISOString(),
  });

  const { next } = applyMutationToProvider(template, input, { isCreate: true });
  next.lastStatus = 'untested';
  next.requestsTotal = 0;
  next.errorsTotal = 0;
  next.successCount = 0;
  next.failedCount = 0;
  next.lastLatencyMs = null;
  next.avgLatencyMs = 0;
  next.lastTestedAt = null;
  next.lastSuccessAt = null;

  reg.providers.push(next);
  appendChangeLog(reg, {
    action: 'PROVIDER_CREATED',
    providerId: next.id,
    providerName: next.name,
    actorEmail,
    details: `Added ${next.httpMethod} ${next.baseUrl}${next.endpoint} · Auth: ${next.authType}`,
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'فشل حفظ المزود الجديد.' };
  }

  return {
    ok: true,
    provider: toPublicProviderConfig(next),
    overview: await getApiManagerOverview(),
  };
}

export async function updateApiProviderById(
  id: string,
  input: ApiProviderMutationInput,
  actorEmail = 'super_admin',
  options: { skipDnsCheck?: boolean } = {}
): Promise<
  { ok: true; provider: ApiProviderPublicConfig; overview: ApiManagerOverview } | { ok: false; error: string }
> {
  const reg = await loadRegistry();
  const idx = reg.providers.findIndex((p) => p.id === id);
  if (idx === -1) {
    return { ok: false, error: 'مزود API غير موجود.' };
  }

  const existing = reg.providers[idx];

  if (input.baseUrl !== undefined && input.baseUrl.trim()) {
    const urlCheck = options.skipDnsCheck
      ? validateCustomProviderBaseUrl(input.baseUrl)
      : await assertSafeCustomProviderUrl(input.baseUrl);
    if (!urlCheck.valid) {
      return { ok: false, error: urlCheck.error };
    }
  }

  if (input.endpoint !== undefined) {
    const epCheck = validateCustomProviderEndpoint(input.endpoint);
    if (!epCheck.valid) {
      return { ok: false, error: epCheck.error };
    }
  }

  const { next, connectionChanged } = applyMutationToProvider(existing, input);

  if (next.authType !== 'none' && !next.encryptedApiKey) {
    return {
      ok: false,
      error: `نوع المصادقة (${next.authType}) يتطلب وجود API Key محفوظ أو إدخال مفتاح جديد.`,
    };
  }

  if (next.id === reg.activeProviderId && next.status === 'disabled') {
    return {
      ok: false,
      error: 'لا يمكن تعطيل المزود الأساسي النشط حالياً؛ قم بتفعيل مزود بديل أولاً.',
    };
  }

  if (next.id === reg.fallbackProviderId && next.status === 'disabled') {
    reg.fallbackProviderId = null;
  }

  reg.providers[idx] = next;
  appendChangeLog(reg, {
    action: 'PROVIDER_UPDATED',
    providerId: next.id,
    providerName: next.name,
    actorEmail,
    details: connectionChanged
      ? `Updated connection/auth config (${next.httpMethod} ${next.baseUrl}${next.endpoint}); re-test required.`
      : `Updated settings (Timeout ${next.timeoutMs}ms · Cache ${next.cacheTtlSeconds}s · Status ${next.status}).`,
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر حفظ تعديلات المزود.' };
  }

  clearProviderCache(next.id);
  return {
    ok: true,
    provider: toPublicProviderConfig(next),
    overview: await getApiManagerOverview(),
  };
}

export async function deleteApiProviderById(
  id: string,
  actorEmail = 'super_admin'
): Promise<
  { ok: true; overview: ApiManagerOverview } | { ok: false; error: string }
> {
  const reg = await loadRegistry();
  const idx = reg.providers.findIndex((p) => p.id === id);
  if (idx === -1) {
    return { ok: false, error: 'المزود المطلوب حذفه غير موجود.' };
  }
  const target = reg.providers[idx];
  if (target.id === reg.activeProviderId) {
    return {
      ok: false,
      error: 'لا يمكن حذف المزود الأساسي النشط حالياً. فعّل مزوداً آخر أولاً.',
    };
  }
  if (target.isDefault || target.id === NFTOKEN_PROVIDER_ID) {
    return {
      ok: false,
      error: 'لا يمكن حذف المزود الافتراضي للنظام (NFTOKEN API). يمكنك تعطيله بعد تفعيل مزود بديل.',
    };
  }

  reg.providers.splice(idx, 1);
  if (reg.fallbackProviderId === target.id) {
    reg.fallbackProviderId = null;
  }

  appendChangeLog(reg, {
    action: 'PROVIDER_DELETED',
    providerId: target.id,
    providerName: target.name,
    actorEmail,
    details: `Deleted provider ${target.baseUrl}${target.endpoint || ''}`,
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر حذف المزود.' };
  }

  clearProviderCache(target.id);
  return { ok: true, overview: await getApiManagerOverview() };
}

export async function setApiProviderStatusById(
  id: string,
  status: ApiProviderStatus,
  actorEmail = 'super_admin'
): Promise<
  { ok: true; provider: ApiProviderPublicConfig; overview: ApiManagerOverview } | { ok: false; error: string }
> {
  const reg = await loadRegistry();
  const idx = reg.providers.findIndex((p) => p.id === id);
  if (idx === -1) {
    return { ok: false, error: 'مزود API غير موجود.' };
  }
  const target = reg.providers[idx];

  if (status === 'disabled' && target.id === reg.activeProviderId) {
    return {
      ok: false,
      error: 'لا يمكن تعطيل المزود الأساسي النشط حالياً؛ قم بتفعيل مزود بديل أولاً.',
    };
  }

  const next: StoredApiProviderConfig = {
    ...target,
    status,
    enabled: status === 'active',
    updatedAt: new Date().toISOString(),
  };
  reg.providers[idx] = next;

  if (status === 'disabled' && reg.fallbackProviderId === target.id) {
    reg.fallbackProviderId = null;
  }

  appendChangeLog(reg, {
    action: status === 'disabled' ? 'PROVIDER_DISABLED' : 'PROVIDER_ENABLED',
    providerId: next.id,
    providerName: next.name,
    actorEmail,
    details:
      status === 'disabled'
        ? `Provider disabled.`
        : `Provider enabled (${next.lastStatus}).`,
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر تغيير حالة المزود.' };
  }

  return {
    ok: true,
    provider: toPublicProviderConfig(next),
    overview: await getApiManagerOverview(),
  };
}

export async function testApiProviderById(
  id: string,
  options: {
    draft?: ApiProviderMutationInput;
    testUid?: string;
    region?: ApiRegionCode;
    fetchImpl?: FetchLike;
    actorEmail?: string;
  } = {}
): Promise<{
  provider: StoredApiProviderConfig;
  test: ProviderDiagnosticsResult;
  overview: ApiManagerOverview;
}> {
  const reg = await loadRegistry();
  const idx = reg.providers.findIndex((p) => p.id === id);
  const stored =
    idx >= 0 ? reg.providers[idx] : getEnvProviderConfig();

  let effectiveCfg: StoredApiProviderConfig = { ...stored };
  if (options.draft) {
    const mutated = applyMutationToProvider(stored, options.draft);
    effectiveCfg = mutated.next;
    // Allow ephemeral plaintext key during unsaved test without losing stored encrypted key
    if (typeof options.draft.apiKey === 'string' && options.draft.apiKey.trim()) {
      effectiveCfg.apiKey = options.draft.apiKey.trim();
    }
  }

  // Validate base URL & endpoint first unless fetchImpl test adapter is injected
  if (!options.fetchImpl) {
    const baseCheck = await assertSafeCustomProviderUrl(effectiveCfg.baseUrl);
    if (!baseCheck.valid) {
      const testedAt = new Date().toISOString();
      const failedResult: ProviderDiagnosticsResult = {
        ok: false,
        status: 'error',
        statusLabel: 'Blocked Provider URL (400)',
        httpStatus: 400,
        contentType: 'none',
        latencyMs: 0,
        endpointTested: effectiveCfg.baseUrl,
        message: baseCheck.error,
        diagnosticDetail: baseCheck.error,
        capabilities: [],
        testedAt,
      };
      return {
        provider: stored,
        test: failedResult,
        overview: await getApiManagerOverview(),
      };
    }
  }

  let result: ProviderDiagnosticsResult;
  if (effectiveCfg.status === 'disabled' && !options.draft?.status && options.draft?.enabled !== true) {
    result = {
      ok: false,
      status: 'error',
      statusLabel: 'Provider Disabled',
      httpStatus: 503,
      contentType: 'none',
      latencyMs: 0,
      endpointTested: `${effectiveCfg.baseUrl}${effectiveCfg.endpoint || ''}`,
      message: `المزود (${effectiveCfg.name}) معطّل حالياً. فعّل حالة المزود لإجراء اختبار الاتصال.`,
      diagnosticDetail: 'Provider status is disabled.',
      capabilities: [],
      testedAt: new Date().toISOString(),
    };
  } else if (isNexffNativeProvider(effectiveCfg)) {
    result = await testNexffConnection(effectiveCfg, {
      testUid: options.testUid,
      region: options.region,
      fetchImpl: options.fetchImpl,
    });
  } else if (isNftokenNativeProvider(effectiveCfg) && !options.testUid) {
    result = await testNftokenConnection(effectiveCfg, {
      fetchImpl: options.fetchImpl,
    });
  } else {
    result = await testGenericProviderConnection(effectiveCfg, {
      testUid: options.testUid,
      region: options.region,
      fetchImpl: options.fetchImpl,
    });
  }

  const testedAt = result.testedAt || new Date().toISOString();

  if (idx >= 0 && !options.draft) {
    const updatedStored: StoredApiProviderConfig = {
      ...stored,
      lastStatus: result.ok ? 'ok' : 'error',
      lastError: result.ok ? null : result.message,
      lastTestedAt: testedAt,
      lastSuccessAt: result.ok ? testedAt : stored.lastSuccessAt ?? null,
      lastHttpStatus: result.httpStatus,
      lastContentType: result.contentType,
      lastDiagnosticDetail: result.diagnosticDetail ?? null,
      lastLatencyMs: result.latencyMs,
      capabilities:
        result.capabilities && result.capabilities.length > 0
          ? result.capabilities
          : stored.capabilities,
      updatedAt: testedAt,
    };

    if (!result.ok) {
      updatedStored.errorsTotal = (updatedStored.errorsTotal ?? 0) + 1;
    }

    reg.providers[idx] = updatedStored;

    // Never auto-activate a failed provider! Also if fallback failed a health test, keep log clear.
    appendChangeLog(reg, {
      action: 'PROVIDER_TESTED',
      providerId: updatedStored.id,
      providerName: updatedStored.name,
      actorEmail: options.actorEmail || 'super_admin',
      details: result.ok
        ? `Live test passed (${result.httpStatus} · ${result.latencyMs}ms)`
        : `Live test failed (${result.httpStatus} · ${result.statusLabel})`,
      httpStatus: result.httpStatus,
      latencyMs: result.latencyMs,
      ok: result.ok,
    });

    await persistRegistry(reg);

    return {
      provider: updatedStored,
      test: result,
      overview: await getApiManagerOverview(),
    };
  }

  return {
    provider: effectiveCfg,
    test: result,
    overview: await getApiManagerOverview(),
  };
}

export async function activateApiProviderById(
  id: string,
  actorEmail = 'super_admin'
): Promise<
  | {
      ok: true;
      activeProvider: ApiProviderPublicConfig;
      overview: ApiManagerOverview;
    }
  | { ok: false; error: string }
> {
  const reg = await loadRegistry();
  const target = reg.providers.find((p) => p.id === id);
  if (!target) {
    return { ok: false, error: 'مزود API المطلوب تفعيله غير موجود.' };
  }
  if (target.status === 'disabled' || !target.enabled) {
    return {
      ok: false,
      error: `المزود (${target.name}) معطّل حالياً. قم بتمكينه واختباره قبل تفعيله كمزود أساسي.`,
    };
  }
  if (target.lastStatus !== 'ok') {
    return {
      ok: false,
      error: `لا يمكن تفعيل (${target.name}) قبل نجاح اختبار الاتصال الفعلي (Test Connection). آخر حالة: ${target.lastStatus}.`,
    };
  }

  const prevActive = reg.providers.find((p) => p.id === reg.activeProviderId);
  reg.activeProviderId = target.id;
  if (reg.fallbackProviderId === target.id) {
    reg.fallbackProviderId = prevActive && prevActive.id !== target.id ? prevActive.id : null;
  }

  appendChangeLog(reg, {
    action: 'PROVIDER_ACTIVATED',
    providerId: target.id,
    providerName: target.name,
    actorEmail,
    details: prevActive
      ? `Switched Active Provider from "${prevActive.name}" to "${target.name}".`
      : `Activated "${target.name}" as Primary Provider.`,
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر تبديل المزود الأساسي.' };
  }

  clearProviderCache();
  return {
    ok: true,
    activeProvider: toPublicProviderConfig(target),
    overview: await getApiManagerOverview(),
  };
}

export async function setFallbackProviderById(
  fallbackId: string | null,
  actorEmail = 'super_admin'
): Promise<
  { ok: true; overview: ApiManagerOverview } | { ok: false; error: string }
> {
  const reg = await loadRegistry();
  if (!fallbackId) {
    reg.fallbackProviderId = null;
    appendChangeLog(reg, {
      action: 'PROVIDER_FALLBACK_SET',
      providerId: reg.activeProviderId,
      providerName: 'None',
      actorEmail,
      details: 'Cleared fallback provider.',
      ok: true,
    });
    const saved = await persistRegistry(reg);
    if (!saved.ok) return { ok: false, error: saved.error || 'Failed to update fallback.' };
    return { ok: true, overview: await getApiManagerOverview() };
  }

  if (fallbackId === reg.activeProviderId) {
    return {
      ok: false,
      error: 'المزود الاحتياطي (Fallback) يجب أن يكون مختلفاً عن المزود الأساسي النشط.',
    };
  }

  const target = reg.providers.find((p) => p.id === fallbackId);
  if (!target) {
    return { ok: false, error: 'المزود الاحتياطي غير موجود.' };
  }
  if (target.status === 'disabled' || !target.enabled) {
    return {
      ok: false,
      error: `لا يمكن تعيين مزود معطّل (${target.name}) كمزود احتياطي.`,
    };
  }
  if (target.lastStatus !== 'ok') {
    return {
      ok: false,
      error: `يجب اختبار المزود الاحتياطي (${target.name}) ونجاح اتصاله قبل تعيينه.`,
    };
  }

  reg.fallbackProviderId = target.id;
  appendChangeLog(reg, {
    action: 'PROVIDER_FALLBACK_SET',
    providerId: target.id,
    providerName: target.name,
    actorEmail,
    details: `Set "${target.name}" as automatic Fallback Provider.`,
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر حفظ المزود الاحتياطي.' };
  }
  return { ok: true, overview: await getApiManagerOverview() };
}

export async function updateActiveProviderConfig(patch: {
  name?: string;
  baseUrl?: string;
  endpoint?: string;
  apiKey?: string;
  clearApiKey?: boolean;
  enabled?: boolean;
  timeoutMs?: number;
  cacheTtlSeconds?: number;
  rateLimitPerMinute?: number;
  supportedRegions?: ApiRegionCode[];
}): Promise<
  { ok: true; config: StoredApiProviderConfig } | { ok: false; error: string }
> {
  const reg = await loadRegistry();
  const active =
    reg.providers.find((p) => p.id === reg.activeProviderId) ||
    reg.providers[0];
  if (!active) {
    return { ok: false, error: 'No active API provider found.' };
  }

  // Backward-compatible legacy update for the currently active provider (allows toggling enabled for pause)
  if (patch.baseUrl !== undefined && patch.baseUrl.trim()) {
    const urlCheck = await assertSafeCustomProviderUrl(patch.baseUrl);
    if (!urlCheck.valid) {
      return { ok: false, error: urlCheck.error };
    }
  }

  const { next } = applyMutationToProvider(active, {
    ...patch,
    status:
      patch.enabled !== undefined
        ? patch.enabled
          ? 'active'
          : 'disabled'
        : active.status,
  });

  const idx = reg.providers.findIndex((p) => p.id === active.id);
  if (idx >= 0) {
    reg.providers[idx] = next;
  }

  appendChangeLog(reg, {
    action: 'PROVIDER_UPDATED',
    providerId: next.id,
    providerName: next.name,
    actorEmail: 'super_admin',
    details: `Updated active provider settings (Enabled: ${next.enabled}, Timeout: ${next.timeoutMs}ms, Cache: ${next.cacheTtlSeconds}s).`,
    ok: true,
  });

  const saved = await persistRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر حفظ إعدادات المزود.' };
  }

  clearProviderCache(next.id);
  return { ok: true, config: next };
}

export async function resetActiveProviderConfig(): Promise<{
  ok: boolean;
  config: StoredApiProviderConfig;
  error?: string;
}> {
  if (isSupabaseConfigured()) {
    const res = await resetProviderConfigInSupabase();
    if (!res.ok) {
      return {
        ok: false,
        config: await resolveActiveProviderConfig(),
        error: res.error || 'تعذّر إعادة تعيين إعدادات المزود في Supabase.',
      };
    }
  }

  const fresh = createDefaultProvidersRegistry();
  const db = getDb();
  db.apiProvidersRegistry = fresh;
  db.apiProvider = fresh.providers[0];
  if (!isSupabaseConfigured()) {
    saveDb();
  }
  clearProviderCache();
  return { ok: true, config: fresh.providers[0] };
}

async function executeSingleProviderLookup(
  uid: string,
  region: ApiRegionCode,
  cfg: StoredApiProviderConfig,
  options: { fetchImpl?: FetchLike; bypassCache?: boolean } = {}
) {
  if (isNexffNativeProvider(cfg)) {
    return lookupNexffAccount(uid, region, cfg, options);
  }
  if (isNftokenNativeProvider(cfg)) {
    const nftRegion = (
      NFTOKEN_CONFIRMED_REGIONS.includes(region as CheckerRegion) ? region : 'AUTO'
    ) as CheckerRegion;
    return lookupNftokenAccount(uid, nftRegion, cfg, options);
  }
  return lookupGenericProviderAccount(uid, region, cfg, options);
}

function recordProviderTelemetryOnRegistry(
  reg: StoredApiProvidersRegistry,
  providerId: string,
  res: {
    ok: boolean;
    status?: number;
    httpStatus?: number;
    contentType?: string;
    latencyMs?: number;
    error?: string;
    diagnosticDetail?: string;
    upstreamOutage?: boolean;
  }
) {
  const idx = reg.providers.findIndex((p) => p.id === providerId);
  if (idx === -1) return;
  const prov = reg.providers[idx];
  const latency = res.latencyMs ?? 1;
  const total = (prov.requestsTotal ?? 0) + 1;
  const avg = Math.round(
    ((prov.avgLatencyMs ?? 0) * (prov.requestsTotal ?? 0) + latency) / total
  );
  const now = new Date().toISOString();

  reg.providers[idx] = {
    ...prov,
    lastStatus:
      !res.ok && res.upstreamOutage ? 'error' : prov.lastStatus,
    lastError: res.ok ? null : res.error || prov.lastError,
    lastHttpStatus: res.httpStatus ?? (res.ok ? 200 : res.status ?? null),
    lastContentType: res.contentType ?? prov.lastContentType ?? null,
    lastDiagnosticDetail: res.ok
      ? null
      : res.diagnosticDetail ?? res.error ?? null,
    requestsTotal: total,
    errorsTotal: res.ok ? prov.errorsTotal ?? 0 : (prov.errorsTotal ?? 0) + 1,
    successCount: res.ok
      ? (prov.successCount ?? 0) + 1
      : prov.successCount ?? 0,
    failedCount: res.ok
      ? prov.failedCount ?? 0
      : (prov.failedCount ?? 0) + 1,
    lastLatencyMs: latency,
    avgLatencyMs: avg,
    lastSuccessAt: res.ok ? now : prov.lastSuccessAt ?? null,
  };
}

export async function lookupFreeFireAccount(
  uid: string,
  region: ApiRegionCode,
  options: {
    fetchImpl?: FetchLike;
    onProgress?: (stage: 'fetching' | 'processing') => void;
  } = {}
): Promise<
  | {
      ok: true;
      profile: FreeFireAccountProfile;
      httpStatus?: number;
      contentType?: string;
      latencyMs?: number;
      usedFallback?: boolean;
    }
  | {
      ok: false;
      status: number;
      error: string;
      httpStatus?: number;
      contentType?: string;
      diagnosticDetail?: string;
      latencyMs?: number;
    }
> {
  const reg = await loadRegistry();
  const activeCfg =
    reg.providers.find((p) => p.id === reg.activeProviderId) ||
    reg.providers[0] ||
    getEnvProviderConfig();

  if (!isConfigValidAndEnabled(activeCfg)) {
    return {
      ok: false,
      status: 503,
      httpStatus: 503,
      contentType: 'none',
      latencyMs: 0,
      error: `خدمة فحص حسابات Free Fire (${activeCfg.name}) موقوفة حالياً من الإدارة.`,
      diagnosticDetail: `Provider ${activeCfg.id} is disabled or invalid.`,
    };
  }

  options.onProgress?.('fetching');
  const startedAt = Date.now();
  const primaryRes = await executeSingleProviderLookup(
    uid,
    region,
    activeCfg,
    { fetchImpl: options.fetchImpl }
  );
  const latencyMs = primaryRes.latencyMs ?? Math.max(1, Date.now() - startedAt);
  recordProviderTelemetryOnRegistry(reg, activeCfg.id, {
    ...primaryRes,
    latencyMs,
  });

  const isUpstreamOutage =
    !primaryRes.ok &&
    Boolean(
      primaryRes.upstreamOutage ??
        (primaryRes.status >= 500 ||
          primaryRes.status === 429 ||
          (primaryRes.contentType || '').includes('html'))
    );

  // Automatic Fallback only on upstream outage / network / 5xx / 429 / auth outage
  if (!primaryRes.ok && isUpstreamOutage && reg.fallbackProviderId) {
    const fallbackCfg = reg.providers.find(
      (p) =>
        p.id === reg.fallbackProviderId &&
        p.id !== activeCfg.id &&
        isConfigValidAndEnabled(p) &&
        p.lastStatus === 'ok'
    );
    if (fallbackCfg) {
      const fbRes = await executeSingleProviderLookup(uid, region, fallbackCfg, {
        fetchImpl: options.fetchImpl,
      });
      recordProviderTelemetryOnRegistry(reg, fallbackCfg.id, fbRes);

      if (fbRes.ok) {
        options.onProgress?.('processing');
        appendChangeLog(reg, {
          action: 'PROVIDER_FAILOVER_USED',
          providerId: fallbackCfg.id,
          providerName: fallbackCfg.name,
          actorEmail: 'system-failover',
          details: `Primary "${activeCfg.name}" failed (${primaryRes.status}); served via Fallback "${fallbackCfg.name}".`,
          httpStatus: fbRes.httpStatus,
          latencyMs: fbRes.latencyMs,
          ok: true,
        });
        await persistRegistry(reg).catch(() => {});
        return {
          ...fbRes,
          usedFallback: true,
          profile: {
            ...fbRes.profile,
            providerName: `${fallbackCfg.name} (Fallback)`,
          },
        };
      }
    }
  }

  options.onProgress?.('processing');
  await persistRegistry(reg).catch(() => {});
  return primaryRes;
}

export async function fetchActiveProviderImage(params: {
  kind?: 'avatar' | 'banner';
  uid?: string;
  region?: string;
}) {
  const cfg = await resolveActiveProviderConfig();
  if (!isConfigValidAndEnabled(cfg)) {
    return {
      ok: false as const,
      status: 503,
      error: 'خدمة صور Free Fire متوقفة حالياً.',
    };
  }
  if (!params.kind || !params.uid) {
    return {
      ok: false as const,
      status: 400,
      error: 'Missing kind or uid parameter.',
    };
  }
  if (isNexffNativeProvider(cfg)) {
    try {
      const res = await lookupNexffAccount(params.uid, (params.region as ApiRegionCode) || 'ME', cfg);
      if (res.ok) {
        const targetImgUrl = params.kind === 'avatar' ? res.profile.avatarUrl : res.profile.bannerUrl;
        if (targetImgUrl) {
          const fetched = await fetch(targetImgUrl, { signal: AbortSignal.timeout(cfg.timeoutMs || 8000) });
          if (fetched.ok) {
            const buf = Buffer.from(await fetched.arrayBuffer());
            const cType = fetched.headers.get('content-type') || 'image/png';
            return {
              ok: true as const,
              buffer: buf,
              contentType: cType,
              cacheControl: 'public, max-age=3600',
            };
          }
        }
      }
    } catch {
      // Fallback to nftoken below
    }
  }
  return fetchNftokenImage(
    { kind: params.kind, uid: params.uid, region: params.region },
    cfg.timeoutMs
  );
}

export async function testActiveProviderConnection(
  draft?: string | ProviderDraftOverrides
) {
  const active = await resolveActiveProviderConfig();
  const normalizedDraft: ProviderDraftOverrides | undefined =
    typeof draft === 'string' ? undefined : draft;
  const res = await testApiProviderById(active.id, { draft: normalizedDraft });
  return {
    ...res.test,
    config: res.provider,
  };
}

export async function adminTestAccountLookup(params: {
  providerId?: string;
  uid: string;
  region: ApiRegionCode;
  draft?: ProviderDraftOverrides;
  fetchImpl?: FetchLike;
}) {
  const reg = await loadRegistry();
  const target = params.providerId
    ? reg.providers.find((p) => p.id === params.providerId) || reg.providers[0]
    : reg.providers.find((p) => p.id === reg.activeProviderId) || reg.providers[0];

  if (!target) {
    return {
      ok: false as const,
      status: 404,
      httpStatus: 404,
      contentType: 'none',
      error: 'مزود API المطلوب غير موجود.',
      diagnosticDetail: 'Provider not found.',
      latencyMs: 0,
    };
  }

  let effectiveCfg = target;
  if (params.draft) {
    effectiveCfg = applyMutationToProvider(target, params.draft).next;
    if (typeof params.draft.apiKey === 'string' && params.draft.apiKey.trim()) {
      effectiveCfg.apiKey = params.draft.apiKey.trim();
    }
  }

  if (!params.fetchImpl) {
    const urlCheck = await assertSafeCustomProviderUrl(effectiveCfg.baseUrl);
    if (!urlCheck.valid) {
      return {
        ok: false as const,
        status: 400,
        httpStatus: 400,
        contentType: 'none',
        error: urlCheck.error,
        diagnosticDetail: urlCheck.error,
        latencyMs: 0,
      };
    }
  }

  if (!isConfigValidAndEnabled(effectiveCfg)) {
    return {
      ok: false as const,
      status: 503,
      httpStatus: 503,
      contentType: 'none',
      error: `مزود (${effectiveCfg.name}) معطّل حالياً.`,
      diagnosticDetail: 'Provider disabled.',
      latencyMs: 0,
    };
  }

  return executeSingleProviderLookup(params.uid, params.region, effectiveCfg, {
    bypassCache: true,
    fetchImpl: params.fetchImpl,
  });
}
