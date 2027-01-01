import crypto from 'crypto';
import type {
  ApiAuthType,
  ApiHttpMethod,
  ApiProviderStatus,
  PubgAccountProfile,
  PubgApiProviderPublicConfig,
  PubgProviderChangeLogEntry,
  PubgProviderDiagnosticsResult,
  PubgProvidersOverview,
  PubgRegionCode,
  PubgRequestParamsConfig,
  PubgResponseMapping,
} from '../src/types/krypton.ts';
import {
  encryptSecret,
  extractApiKeyLast4,
  getProviderEncryptionStatus,
} from './crypto.ts';
import type { FetchLike } from './providers/nftoken-provider.ts';
import {
  canAttemptProviderCircuit,
  consumeProviderRateLimit,
  recordProviderCircuitOutcome,
  runDeduplicatedLookup,
} from './providers/adapter.ts';
import {
  aggregatePubgProviders,
} from './provider-aggregation.service.ts';
import {
  assertSafePubgProviderUrl,
  clearPubgProviderCache,
  lookupPubgProviderAccount,
  testPubgProviderConnection,
  validatePubgProviderBaseUrl,
  validatePubgProviderEndpoint,
} from './providers/pubg-provider.ts';
import {
  ALL_PUBG_REGIONS,
  getDb,
  normalizeStoredPubgProviderConfig,
  normalizeStoredPubgProvidersRegistry,
  sanitizePubgProviderForPersistence,
  sanitizeProviderHeadersForStore,
  sanitizeStringRecordForStore,
  saveDb,
  toPublicPubgProviderConfig,
  type StoredPubgProviderConfig,
  type StoredPubgProvidersRegistry,
} from './store.ts';
import {
  getPubgProvidersRegistryFromSupabase,
  isSupabaseConfigured,
  savePubgProvidersRegistryToSupabaseUnlocked,
  updatePubgProvidersRegistryAtomicallyInSupabase,
  withAppSettingLock,
} from './supabase.ts';
import { clearSystemStatusCache } from './system-status.ts';

export interface PubgProviderMutationInput {
  name?: string;
  baseUrl?: string;
  endpoint?: string;
  apiKey?: string;
  clearApiKey?: boolean;
  httpMethod?: ApiHttpMethod;
  authType?: ApiAuthType;
  authParamName?: string;
  headers?: Record<string, string>;
  requestParams?: Partial<PubgRequestParamsConfig>;
  responseMapping?: Partial<PubgResponseMapping>;
  supportedRegions?: PubgRegionCode[];
  timeoutMs?: number;
  cacheTtlSeconds?: number;
  rateLimitPerMinute?: number;
  status?: ApiProviderStatus;
  enabled?: boolean;
  testUid?: string;
}

function isPubgConfigValidAndEnabled(cfg: StoredPubgProviderConfig | null): boolean {
  if (!cfg || cfg.status === 'disabled' || !cfg.enabled || !cfg.baseUrl) return false;
  return validatePubgProviderBaseUrl(cfg.baseUrl).valid;
}

function appendPubgChangeLog(
  registry: StoredPubgProvidersRegistry,
  entry: Omit<PubgProviderChangeLogEntry, 'id' | 'game' | 'createdAt'>
): void {
  const log: PubgProviderChangeLogEntry = {
    id: `pubg-plog-${crypto.randomUUID()}`,
    game: 'pubg',
    ...entry,
    createdAt: new Date().toISOString(),
  };
  registry.changeLogs = [log, ...(registry.changeLogs || [])].slice(0, 200);
}

async function loadPubgRegistry(): Promise<StoredPubgProvidersRegistry> {
  if (isSupabaseConfigured()) {
    const supReg = await getPubgProvidersRegistryFromSupabase();
    const db = getDb();
    db.pubgProvidersRegistry = supReg;
    return supReg as StoredPubgProvidersRegistry;
  }

  const db = getDb();
  const norm = normalizeStoredPubgProvidersRegistry(db.pubgProvidersRegistry);
  db.pubgProvidersRegistry = norm;
  return norm as StoredPubgProvidersRegistry;
}

async function persistPubgRegistry(
  registry: StoredPubgProvidersRegistry
): Promise<{ ok: boolean; registry: StoredPubgProvidersRegistry; error?: string }> {
  return withAppSettingLock('pubg_api_providers_registry', async () => {
    const norm = normalizeStoredPubgProvidersRegistry(registry);
    const cleanRegistry: StoredPubgProvidersRegistry = {
      activeProviderId: norm.activeProviderId,
      providers: norm.providers.map(sanitizePubgProviderForPersistence),
      changeLogs: norm.changeLogs.slice(0, 200),
    };

    const db = getDb();
    db.pubgProvidersRegistry = cleanRegistry;

    if (isSupabaseConfigured()) {
      const saved = await savePubgProvidersRegistryToSupabaseUnlocked(cleanRegistry);
      if (!saved.ok) {
        return {
          ok: false,
          registry: cleanRegistry,
          error: saved.error || 'تعذّر حفظ مزودي PUBG API في قاعدة البيانات.',
        };
      }
    } else {
      saveDb();
    }

    clearSystemStatusCache();
    return { ok: true, registry: cleanRegistry };
  });
}

async function persistPubgLookupTelemetry(
  localFallbackReg: StoredPubgProvidersRegistry,
  providerId: string,
  outcome: {
    ok: boolean;
    matched?: boolean;
    status?: number;
    httpStatus?: number;
    contentType?: string;
    latencyMs?: number;
    error?: string;
    diagnosticDetail?: string;
  }
): Promise<void> {
  if (isSupabaseConfigured()) {
    const res = await updatePubgProvidersRegistryAtomicallyInSupabase((latest) => {
      const next: StoredPubgProvidersRegistry = {
        ...latest,
        providers: latest.providers.map((p) => ({ ...p })),
        changeLogs: [...(latest.changeLogs || [])],
      };
      recordPubgTelemetryOnRegistry(next, providerId, outcome);
      return next;
    });
    const db = getDb();
    db.pubgProvidersRegistry = res.registry;
    clearSystemStatusCache();
    return;
  }

  recordPubgTelemetryOnRegistry(localFallbackReg, providerId, outcome);
  await persistPubgRegistry(localFallbackReg).catch(() => {});
}

export async function getPubgProvidersOverview(): Promise<PubgProvidersOverview> {
  const reg = await loadPubgRegistry();
  const enc = getProviderEncryptionStatus();
  return {
    game: 'pubg',
    aggregationMode: 'parallel_aggregate',
    activeProviderId: null,
    providers: reg.providers.map((p) => toPublicPubgProviderConfig(p)),
    changeLogs: (reg.changeLogs || []).slice(0, 100),
    encryptionConfigured: enc.encryptionConfigured,
    encryptionSource: enc.encryptionSource,
  };
}

export async function resolveActivePubgProviderConfig(): Promise<StoredPubgProviderConfig | null> {
  const reg = await loadPubgRegistry();
  const enabled = reg.providers.filter((p) => isPubgConfigValidAndEnabled(p));
  return enabled[0] || reg.providers[0] || null;
}

export async function isPubgApiConfiguredAsync(): Promise<boolean> {
  const reg = await loadPubgRegistry();
  return reg.providers.some((p) => isPubgConfigValidAndEnabled(p));
}

function applyMutationToPubgProvider(
  base: StoredPubgProviderConfig,
  input: PubgProviderMutationInput,
  options: { isCreate?: boolean } = {}
): { next: StoredPubgProviderConfig; connectionChanged: boolean } {
  const now = new Date().toISOString();
  let connectionChanged = Boolean(options.isCreate);

  const nextBaseUrl =
    input.baseUrl !== undefined && input.baseUrl.trim()
      ? input.baseUrl.trim().replace(/\/+$/, '')
      : base.baseUrl;
  if (nextBaseUrl !== base.baseUrl) connectionChanged = true;

  const epCheck =
    input.endpoint !== undefined
      ? validatePubgProviderEndpoint(input.endpoint)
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

  const nextReqParams: PubgRequestParamsConfig = {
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

  const nextMapping: PubgResponseMapping = {
    ...(base.responseMapping || {}),
    ...(input.responseMapping || {}),
    nicknamePath:
      input.responseMapping?.nicknamePath?.trim() ||
      base.responseMapping?.nicknamePath ||
      'nickname',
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
      ? input.supportedRegions.filter((r): r is PubgRegionCode =>
          ALL_PUBG_REGIONS.includes(r)
        )
      : base.supportedRegions;

  const merged = normalizeStoredPubgProviderConfig({
    ...base,
    game: 'pubg',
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
      input.testUid !== undefined && /^\d{5,15}$/.test(input.testUid.trim())
        ? input.testUid.trim()
        : base.testUid || '5123456789',
    supportedRegions:
      nextRegions.length > 0 ? nextRegions : base.supportedRegions || ['AUTO', 'GLOBAL'],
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
    lastStatus: connectionChanged ? 'untested' : base.lastStatus,
    lastError: connectionChanged ? null : base.lastError,
    lastHttpStatus: connectionChanged ? null : base.lastHttpStatus,
    lastDiagnosticDetail: connectionChanged ? null : base.lastDiagnosticDetail,
    updatedAt: now,
  });

  return { next: merged, connectionChanged };
}

export async function createPubgProvider(
  input: PubgProviderMutationInput,
  actorEmail = 'super_admin',
  options: { skipDnsCheck?: boolean } = {}
): Promise<
  | { ok: true; provider: PubgApiProviderPublicConfig; overview: PubgProvidersOverview }
  | { ok: false; error: string }
> {
  const name = input.name?.trim() || '';
  if (!name || name.length < 2) {
    return { ok: false, error: 'اسم مزود PUBG API مطلوب (حرفان على الأقل).' };
  }
  const baseUrl = input.baseUrl?.trim() || '';
  const urlCheck = options.skipDnsCheck
    ? validatePubgProviderBaseUrl(baseUrl)
    : await assertSafePubgProviderUrl(baseUrl);
  if (!urlCheck.valid) {
    return { ok: false, error: urlCheck.error };
  }

  const epCheck = validatePubgProviderEndpoint(input.endpoint || '/');
  if (!epCheck.valid) {
    return { ok: false, error: epCheck.error };
  }

  if (input.authType && input.authType !== 'none' && !input.apiKey?.trim()) {
    return {
      ok: false,
      error: `نوع المصادقة (${input.authType}) يتطلب إدخال API Key.`,
    };
  }

  const reg = await loadPubgRegistry();
  if (reg.providers.length >= 25) {
    return {
      ok: false,
      error: 'تم بلوغ الحد الأقصى لمزودات PUBG API (25). احذف مزوداً قديماً أولاً.',
    };
  }

  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  const newId = `pubg-${slug || 'custom'}-${crypto.randomBytes(3).toString('hex')}`;
  const normalizedBase =
    'normalizedBase' in urlCheck ? urlCheck.normalizedBase : urlCheck.normalizedUrl;

  const template = normalizeStoredPubgProviderConfig({
    id: newId,
    game: 'pubg',
    name,
    baseUrl: normalizedBase ?? baseUrl.replace(/\/+$/, ''),
    endpoint: epCheck.normalizedEndpoint,
    createdAt: new Date().toISOString(),
  });

  const { next } = applyMutationToPubgProvider(template, input, { isCreate: true });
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
  appendPubgChangeLog(reg, {
    action: 'PUBG_PROVIDER_CREATED',
    providerId: next.id,
    providerName: next.name,
    actorEmail,
    details: `Added PUBG ${next.httpMethod} ${next.baseUrl}${next.endpoint} · Auth: ${next.authType}`,
    ok: true,
  });

  const saved = await persistPubgRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'فشل حفظ مزود PUBG الجديد.' };
  }

  return {
    ok: true,
    provider: toPublicPubgProviderConfig(next),
    overview: await getPubgProvidersOverview(),
  };
}

export async function updatePubgProviderById(
  id: string,
  input: PubgProviderMutationInput,
  actorEmail = 'super_admin',
  options: { skipDnsCheck?: boolean } = {}
): Promise<
  | { ok: true; provider: PubgApiProviderPublicConfig; overview: PubgProvidersOverview }
  | { ok: false; error: string }
> {
  const reg = await loadPubgRegistry();
  const idx = reg.providers.findIndex((p) => p.id === id);
  if (idx === -1) {
    return { ok: false, error: 'مزود PUBG API غير موجود.' };
  }

  const existing = reg.providers[idx];

  if (input.baseUrl !== undefined && input.baseUrl.trim()) {
    const urlCheck = options.skipDnsCheck
      ? validatePubgProviderBaseUrl(input.baseUrl)
      : await assertSafePubgProviderUrl(input.baseUrl);
    if (!urlCheck.valid) {
      return { ok: false, error: urlCheck.error };
    }
  }

  if (input.endpoint !== undefined) {
    const epCheck = validatePubgProviderEndpoint(input.endpoint);
    if (!epCheck.valid) {
      return { ok: false, error: epCheck.error };
    }
  }

  const { next, connectionChanged } = applyMutationToPubgProvider(existing, input);

  if (next.authType !== 'none' && !next.encryptedApiKey) {
    return {
      ok: false,
      error: `نوع المصادقة (${next.authType}) يتطلب وجود API Key محفوظ أو إدخال مفتاح جديد.`,
    };
  }

  if (next.id === reg.activeProviderId && next.status === 'disabled') {
    reg.activeProviderId = null;
  }

  reg.providers[idx] = next;
  appendPubgChangeLog(reg, {
    action: 'PUBG_PROVIDER_UPDATED',
    providerId: next.id,
    providerName: next.name,
    actorEmail,
    details: connectionChanged
      ? `Updated PUBG connection config (${next.httpMethod} ${next.baseUrl}${next.endpoint}); re-test required.`
      : `Updated PUBG settings (Timeout ${next.timeoutMs}ms · Cache ${next.cacheTtlSeconds}s · Status ${next.status}).`,
    ok: true,
  });

  const saved = await persistPubgRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر حفظ تعديلات مزود PUBG.' };
  }

  clearPubgProviderCache(next.id);
  return {
    ok: true,
    provider: toPublicPubgProviderConfig(next),
    overview: await getPubgProvidersOverview(),
  };
}

export async function deletePubgProviderById(
  id: string,
  actorEmail = 'super_admin'
): Promise<
  | { ok: true; overview: PubgProvidersOverview }
  | { ok: false; error: string; notFound?: boolean }
> {
  const reg = await loadPubgRegistry();
  const idx = reg.providers.findIndex((p) => p.id === id);
  if (idx === -1) {
    return {
      ok: false,
      notFound: true,
      error: 'مزود PUBG المطلوب حذفه غير موجود.',
    };
  }

  const target = reg.providers[idx];
  reg.providers.splice(idx, 1);
  if (reg.activeProviderId === target.id) {
    reg.activeProviderId = null;
  }

  appendPubgChangeLog(reg, {
    action: 'PUBG_PROVIDER_DELETED',
    providerId: target.id,
    providerName: target.name,
    actorEmail,
    details: `Deleted PUBG provider ${target.baseUrl}${target.endpoint}`,
    ok: true,
  });

  const saved = await persistPubgRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر حذف مزود PUBG.' };
  }

  clearPubgProviderCache(target.id);
  return { ok: true, overview: await getPubgProvidersOverview() };
}

export async function setPubgProviderStatusById(
  id: string,
  status: ApiProviderStatus,
  actorEmail = 'super_admin'
): Promise<
  | { ok: true; provider: PubgApiProviderPublicConfig; overview: PubgProvidersOverview }
  | { ok: false; error: string }
> {
  const reg = await loadPubgRegistry();
  const idx = reg.providers.findIndex((p) => p.id === id);
  if (idx === -1) {
    return { ok: false, error: 'مزود PUBG API غير موجود.' };
  }

  const target = reg.providers[idx];
  const next: StoredPubgProviderConfig = {
    ...target,
    status,
    enabled: status === 'active',
    updatedAt: new Date().toISOString(),
  };
  reg.providers[idx] = next;

  if (status === 'disabled' && reg.activeProviderId === target.id) {
    reg.activeProviderId = null;
  }

  appendPubgChangeLog(reg, {
    action: status === 'disabled' ? 'PUBG_PROVIDER_DISABLED' : 'PUBG_PROVIDER_ENABLED',
    providerId: next.id,
    providerName: next.name,
    actorEmail,
    details:
      status === 'disabled'
        ? 'PUBG Provider disabled.'
        : `PUBG Provider enabled (${next.lastStatus}).`,
    ok: true,
  });

  const saved = await persistPubgRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر تغيير حالة مزود PUBG.' };
  }

  clearPubgProviderCache(next.id);
  return {
    ok: true,
    provider: toPublicPubgProviderConfig(next),
    overview: await getPubgProvidersOverview(),
  };
}

export async function testPubgProviderById(
  id: string,
  options: {
    draft?: PubgProviderMutationInput;
    testUid?: string;
    region?: PubgRegionCode;
    fetchImpl?: FetchLike;
    actorEmail?: string;
  } = {}
): Promise<{
  provider: StoredPubgProviderConfig | null;
  test: PubgProviderDiagnosticsResult;
  overview: PubgProvidersOverview;
}> {
  const reg = await loadPubgRegistry();
  const idx = reg.providers.findIndex((p) => p.id === id);
  if (idx === -1 && !options.draft) {
    return {
      provider: null,
      test: {
        ok: false,
        status: 'error',
        statusLabel: 'Provider Not Found',
        httpStatus: 404,
        contentType: 'none',
        latencyMs: 0,
        message: 'مزود PUBG API غير موجود.',
        testedAt: new Date().toISOString(),
      },
      overview: await getPubgProvidersOverview(),
    };
  }

  const stored =
    idx >= 0
      ? reg.providers[idx]
      : normalizeStoredPubgProviderConfig({ id: 'draft-pubg', game: 'pubg' });

  let effectiveCfg: StoredPubgProviderConfig = { ...stored };
  if (options.draft) {
    const mutated = applyMutationToPubgProvider(stored, options.draft);
    effectiveCfg = mutated.next;
    if (typeof options.draft.apiKey === 'string' && options.draft.apiKey.trim()) {
      effectiveCfg.apiKey = options.draft.apiKey.trim();
    }
  }

  if (!options.fetchImpl) {
    const baseCheck = await assertSafePubgProviderUrl(effectiveCfg.baseUrl);
    if (!baseCheck.valid) {
      return {
        provider: stored,
        test: {
          ok: false,
          status: 'error',
          statusLabel: 'Blocked Provider URL (400)',
          httpStatus: 400,
          contentType: 'none',
          latencyMs: 0,
          endpointTested: effectiveCfg.baseUrl,
          message: baseCheck.error,
          diagnosticDetail: baseCheck.error,
          testedAt: new Date().toISOString(),
        },
        overview: await getPubgProvidersOverview(),
      };
    }
  }

  let result: PubgProviderDiagnosticsResult;
  if (
    effectiveCfg.status === 'disabled' &&
    !options.draft?.status &&
    options.draft?.enabled !== true
  ) {
    result = {
      ok: false,
      status: 'error',
      statusLabel: 'Provider Disabled',
      httpStatus: 503,
      contentType: 'none',
      latencyMs: 0,
      endpointTested: `${effectiveCfg.baseUrl}${effectiveCfg.endpoint}`,
      message: `المزود (${effectiveCfg.name}) معطّل حالياً. فعّل حالة المزود لإجراء اختبار الاتصال.`,
      diagnosticDetail: 'PUBG provider status is disabled.',
      testedAt: new Date().toISOString(),
    };
  } else {
    result = await testPubgProviderConnection(effectiveCfg, {
      testUid: options.testUid,
      region: options.region,
      fetchImpl: options.fetchImpl,
    });
  }

  const testedAt = result.testedAt || new Date().toISOString();

  if (idx >= 0 && !options.draft) {
    const updatedStored: StoredPubgProviderConfig = {
      ...stored,
      lastStatus: result.ok ? 'ok' : 'error',
      lastError: result.ok ? null : result.message,
      lastTestedAt: testedAt,
      lastSuccessAt: result.ok ? testedAt : stored.lastSuccessAt ?? null,
      lastHttpStatus: result.httpStatus,
      lastContentType: result.contentType,
      lastDiagnosticDetail: result.diagnosticDetail ?? null,
      lastLatencyMs: result.latencyMs,
      errorsTotal: result.ok ? stored.errorsTotal ?? 0 : (stored.errorsTotal ?? 0) + 1,
      updatedAt: testedAt,
    };

    reg.providers[idx] = updatedStored;
    appendPubgChangeLog(reg, {
      action: 'PUBG_PROVIDER_TESTED',
      providerId: updatedStored.id,
      providerName: updatedStored.name,
      actorEmail: options.actorEmail || 'super_admin',
      details: result.ok
        ? `PUBG test passed (${result.httpStatus} · ${result.latencyMs}ms)`
        : `PUBG test failed (${result.httpStatus} · ${result.statusLabel})`,
      httpStatus: result.httpStatus,
      latencyMs: result.latencyMs,
      ok: result.ok,
    });

    await persistPubgRegistry(reg);

    return {
      provider: updatedStored,
      test: result,
      overview: await getPubgProvidersOverview(),
    };
  }

  return {
    provider: effectiveCfg,
    test: result,
    overview: await getPubgProvidersOverview(),
  };
}

export async function activatePubgProviderById(
  id: string,
  actorEmail = 'super_admin'
): Promise<
  | {
      ok: true;
      activeProvider: PubgApiProviderPublicConfig;
      overview: PubgProvidersOverview;
    }
  | { ok: false; error: string }
> {
  const reg = await loadPubgRegistry();
  const target = reg.providers.find((p) => p.id === id);
  if (!target) {
    return { ok: false, error: 'مزود PUBG API المطلوب تفعيله غير موجود.' };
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
      error: `لا يمكن تفعيل (${target.name}) قبل نجاح اختبار الاتصال الفعلي (Connection Test). آخر حالة: ${target.lastStatus}.`,
    };
  }

  const prevActive = reg.activeProviderId
    ? reg.providers.find((p) => p.id === reg.activeProviderId)
    : null;
  reg.activeProviderId = target.id;

  appendPubgChangeLog(reg, {
    action: 'PUBG_PROVIDER_ACTIVATED',
    providerId: target.id,
    providerName: target.name,
    actorEmail,
    details: prevActive
      ? `Switched active PUBG provider from "${prevActive.name}" to "${target.name}".`
      : `Activated "${target.name}" as PUBG Mobile provider.`,
    ok: true,
  });

  const saved = await persistPubgRegistry(reg);
  if (!saved.ok) {
    return { ok: false, error: saved.error || 'تعذّر تفعيل مزود PUBG.' };
  }

  clearPubgProviderCache();
  return {
    ok: true,
    activeProvider: toPublicPubgProviderConfig(target),
    overview: await getPubgProvidersOverview(),
  };
}

function recordPubgTelemetryOnRegistry(
  reg: StoredPubgProvidersRegistry,
  providerId: string,
  res: {
    ok: boolean;
    matched?: boolean;
    status?: number;
    httpStatus?: number;
    contentType?: string;
    latencyMs?: number;
    error?: string;
    diagnosticDetail?: string;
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
    lastStatus: res.ok ? 'ok' : prov.lastStatus,
    lastError: res.ok ? null : res.error || prov.lastError,
    lastHttpStatus: res.httpStatus ?? (res.ok ? 200 : res.status ?? null),
    lastContentType: res.contentType ?? prov.lastContentType ?? null,
    lastDiagnosticDetail: res.ok
      ? null
      : res.diagnosticDetail ?? res.error ?? null,
    requestsTotal: total,
    errorsTotal: res.ok ? prov.errorsTotal ?? 0 : (prov.errorsTotal ?? 0) + 1,
    successCount: res.ok ? (prov.successCount ?? 0) + 1 : prov.successCount ?? 0,
    failedCount: res.ok ? prov.failedCount ?? 0 : (prov.failedCount ?? 0) + 1,
    matchedCount:
      res.ok && res.matched
        ? (prov.matchedCount ?? 0) + 1
        : prov.matchedCount ?? 0,
    lastLatencyMs: latency,
    avgLatencyMs: avg,
    lastSuccessAt: res.ok ? now : prov.lastSuccessAt ?? null,
  };
}

export async function lookupPubgAccount(
  uid: string,
  region: PubgRegionCode = 'AUTO',
  options: {
    fetchImpl?: FetchLike;
    bypassCache?: boolean;
    timeoutMs?: number;
    windowTimeoutMs?: number;
    onProgress?: (stage: 'fetching' | 'processing') => void;
    onPartialResult?: (event: {
      profile: PubgAccountProfile;
      isInitial: boolean;
      confidenceScore: number;
      confidenceLevel: 'high' | 'medium' | 'low';
    }) => void;
  } = {}
): Promise<
  | {
      ok: true;
      profile: PubgAccountProfile;
      providerId: string;
      httpStatus: number;
      contentType: string;
      latencyMs: number;
      confidenceScore?: number;
      confidenceLevel?: 'high' | 'medium' | 'low';
      providersMatched?: string[];
    }
  | {
      ok: false;
      status: number;
      providerId: string | null;
      providerName: string | null;
      error: string;
      httpStatus?: number;
      contentType?: string;
      diagnosticDetail?: string;
      latencyMs?: number;
    }
> {
  const cleanUid = String(uid || '').trim();
  const reg = await loadPubgRegistry();
  const useLiveGuards = !options.fetchImpl;

  const eligible = reg.providers.filter((p) => {
    if (!isPubgConfigValidAndEnabled(p)) return false;
    if (useLiveGuards && !canAttemptProviderCircuit(`pubg:${p.id}`).allowed) return false;
    return true;
  });

  if (eligible.length === 0) {
    return {
      ok: false,
      status: 503,
      providerId: null,
      providerName: null,
      httpStatus: 503,
      contentType: 'application/json',
      latencyMs: 0,
      error:
        'لا يوجد مزود PUBG API مُفعّل حالياً في لوحة الإدارة. أضف مزوداً واختبر اتصاله في قسم PUBG API PROVIDERS.',
      diagnosticDetail: 'No eligible PUBG API providers configured or all circuits open.',
    };
  }

  const runPubgParallel = async () => {
    options.onProgress?.('fetching');
    const startedAt = Date.now();
    const outcomes = new Map<
      string,
      { ok: boolean; cached?: boolean; status?: number; httpStatus?: number; contentType?: string; latencyMs: number; error?: string; diagnosticDetail?: string }
    >();

    const agg = await aggregatePubgProviders({
      uid: cleanUid,
      region,
      providers: eligible,
      timeoutMs: options.timeoutMs,
      windowTimeoutMs: options.windowTimeoutMs ?? (options.fetchImpl ? 10_000 : 12_000),
      onPartialResult: options.onPartialResult
        ? (partialProfile, meta, isInitial) => {
            options.onPartialResult?.({
              profile: partialProfile,
              isInitial,
              confidenceScore: meta.confidenceScore,
              confidenceLevel: meta.confidenceLevel,
            });
          }
        : undefined,
      executeOne: async (prov) => {
        if (useLiveGuards) {
          const rl = consumeProviderRateLimit(`pubg:${prov.id}`, prov.rateLimitPerMinute || 30);
          if (!rl.allowed) {
            outcomes.set(prov.id, {
              ok: false,
              status: 429,
              httpStatus: 429,
              latencyMs: 1,
              error: 'Rate limit exceeded for PUBG provider.',
            });
            return {
              ok: false,
              status: 429,
              httpStatus: 429,
              latencyMs: 1,
              error: 'Rate limit exceeded for PUBG provider.',
            };
          }
        }

        const t0 = Date.now();
        const res = await lookupPubgProviderAccount(cleanUid, region, prov, {
          fetchImpl: options.fetchImpl,
          bypassCache: options.bypassCache,
        });
        const lat = res.latencyMs ?? Math.max(1, Date.now() - t0);
        if (useLiveGuards) {
          recordProviderCircuitOutcome(`pubg:${prov.id}`, {
            ok: res.ok,
            httpStatus: res.ok ? res.httpStatus : (res.httpStatus ?? res.status),
            errorCode: res.ok ? undefined : res.status === 504 ? 'TIMEOUT' : 'PROVIDER_UNAVAILABLE',
            reason: res.ok ? undefined : res.error,
          });
        }
        if (res.ok) {
          outcomes.set(prov.id, {
            ok: true,
            cached: Boolean(res.profile.cached),
            status: res.httpStatus,
            httpStatus: res.httpStatus,
            contentType: res.contentType,
            latencyMs: lat,
          });
          return {
            ok: true,
            profile: res.profile,
            httpStatus: res.httpStatus,
            latencyMs: lat,
          };
        }
        outcomes.set(prov.id, {
          ok: false,
          status: res.status,
          httpStatus: res.httpStatus,
          contentType: res.contentType,
          latencyMs: lat,
          error: res.error,
          diagnosticDetail: res.diagnosticDetail,
        });
        return {
          ok: false,
          status: res.status,
          httpStatus: res.httpStatus ?? res.status,
          latencyMs: lat,
          error: res.error,
          diagnosticDetail: res.diagnosticDetail,
        };
      },
    });

    options.onProgress?.('processing');
    const matchedIds = new Set(agg.meta.matchedProviderIds || []);
    const succeededIds = new Set(agg.meta.providersSucceeded.map((s) => s.providerId));

    for (const prov of eligible) {
      const o = outcomes.get(prov.id);
      if (!o) continue;
      await persistPubgLookupTelemetry(reg, prov.id, {
        ...o,
        ok: o.ok && succeededIds.has(prov.id),
        matched: matchedIds.has(prov.id),
      }).catch(() => {});
    }

    const totalLatency = Math.max(1, Date.now() - startedAt);
    if (!agg.ok || !agg.profile) {
      const firstFail = agg.meta.providersFailed[0];
      return {
        ok: false as const,
        status: agg.status ?? 503,
        providerId: firstFail?.providerId ?? null,
        providerName: firstFail?.providerName ?? null,
        httpStatus: firstFail?.httpStatus ?? agg.status ?? 503,
        contentType: 'application/json',
        diagnosticDetail: agg.meta.providersFailed.map((f) => `${f.providerName}:${f.errorCode}`).join(', '),
        latencyMs: totalLatency,
        error: agg.error || 'تعذر الحصول على بيانات حساب PUBG حالياً.',
      };
    }

    const firstSuccess = agg.meta.providersSucceeded[0];
    const allCached =
      succeededIds.size > 0 &&
      Array.from(succeededIds).every((id) => outcomes.get(id)?.cached === true);
    return {
      ok: true as const,
      profile: {
        ...agg.profile,
        cached: allCached,
      },
      providerId: firstSuccess?.providerId || eligible[0].id,
      httpStatus: 200,
      contentType: 'application/json',
      latencyMs: totalLatency,
      confidenceScore: agg.meta.confidenceScore,
      confidenceLevel: agg.meta.confidenceLevel,
      providersMatched: Array.from(matchedIds),
    };
  };

  return runDeduplicatedLookup(
    `pubg-parallel:${cleanUid}:${region}`,
    !options.fetchImpl && !options.bypassCache && !options.onPartialResult,
    runPubgParallel
  );
}

export async function testAllPubgProviders(options: {
  testUid?: string;
  region?: PubgRegionCode;
  fetchImpl?: FetchLike;
  actorEmail?: string;
} = {}): Promise<{
  ok: true;
  results: Array<{
    providerId: string;
    providerName: string;
    test: PubgProviderDiagnosticsResult;
  }>;
  overview: PubgProvidersOverview;
}> {
  const reg = await loadPubgRegistry();
  const candidates = reg.providers.filter((p) => p.enabled !== false && p.status === 'active');
  const settled = await Promise.allSettled(
    candidates.map(async (prov) => {
      const res = await testPubgProviderById(prov.id, {
        testUid: options.testUid,
        region: options.region,
        fetchImpl: options.fetchImpl,
        actorEmail: options.actorEmail,
      });
      return {
        providerId: prov.id,
        providerName: prov.name,
        test: res.test,
      };
    })
  );

  const results = settled
    .filter(
      (s): s is PromiseFulfilledResult<{
        providerId: string;
        providerName: string;
        test: PubgProviderDiagnosticsResult;
      }> => s.status === 'fulfilled'
    )
    .map((s) => s.value);

  return {
    ok: true,
    results,
    overview: await getPubgProvidersOverview(),
  };
}

export async function adminTestPubgAccountLookup(params: {
  providerId: string;
  uid: string;
  region: PubgRegionCode;
  fetchImpl?: FetchLike;
}) {
  const reg = (await loadPubgRegistry()) as {
    activeProviderId: string | null;
    providers: StoredPubgProviderConfig[];
    changeLogs: any[];
  };
  const target = (reg.providers.find((p) => p.id === params.providerId) ||
    null) as StoredPubgProviderConfig | null;
  if (!target) {
    return {
      ok: false as const,
      status: 404,
      httpStatus: 404,
      contentType: 'none',
      error: 'مزود PUBG API المطلوب غير موجود.',
      diagnosticDetail: 'PUBG provider not found.',
      latencyMs: 0,
    };
  }
  if (!isPubgConfigValidAndEnabled(target)) {
    return {
      ok: false as const,
      status: 503,
      httpStatus: 503,
      contentType: 'none',
      error: `مزود PUBG (${target!.name}) معطّل حالياً.`,
      diagnosticDetail: 'PUBG provider disabled.',
      latencyMs: 0,
    };
  }
  if (!params.fetchImpl) {
    const urlCheck = await assertSafePubgProviderUrl(target.baseUrl);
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
  return lookupPubgProviderAccount(params.uid, params.region, target, {
    bypassCache: true,
    fetchImpl: params.fetchImpl,
  });
}

export { clearPubgProviderCache };
