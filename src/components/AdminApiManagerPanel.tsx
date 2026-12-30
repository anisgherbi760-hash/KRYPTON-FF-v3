import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Edit3,
  Filter,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Link2,
  Loader2,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  XCircle,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import { ProviderDiscoverySection } from './ProviderDiscoverySection.tsx';
import type {
  AggregatedLookupMeta,
  ApiAuthType,
  ApiHttpMethod,
  ApiManagerOverview,
  ApiProviderPublicConfig,
  ApiProviderStatus,
  ApiRegionCode,
  ApiResponseMapping,
  FreeFireAccountProfile,
  MobileVersoSupplementaryConfig,
  NexffSupplementaryConfig,
  ProviderDiagnosticsResult,
  ProviderFailureLogEntry,
  ProviderHealthStatus,
  SemanticProviderStatus,
} from '../types/krypton.ts';

const SEMANTIC_STATUS_META: Record<
  SemanticProviderStatus,
  { label: string; className: string }
> = {
  WORKING: {
    label: 'WORKING',
    className: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  },
  DEGRADED: {
    label: 'DEGRADED',
    className: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
  },
  DOWN: {
    label: 'DOWN',
    className: 'border-red-400/45 bg-red-500/15 text-red-300',
  },
  NOT_CONFIGURED: {
    label: 'NOT CONFIGURED',
    className: 'border-orange-400/45 bg-orange-500/15 text-orange-200',
  },
  NOT_VERIFIED: {
    label: 'NOT VERIFIED',
    className: 'border-slate-500/35 bg-slate-500/15 text-slate-300',
  },
};

const HEALTH_STATUS_META: Record<
  ProviderHealthStatus,
  { label: string; className: string }
> = {
  connected: {
    label: 'WORKING',
    className: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  },
  healthy: {
    label: 'WORKING',
    className: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  },
  slow: {
    label: 'DEGRADED (Slow)',
    className: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
  },
  auth_failed: {
    label: 'DOWN (Auth Failed)',
    className: 'border-red-400/45 bg-red-500/15 text-red-300',
  },
  invalid_response: {
    label: 'DOWN (Invalid JSON)',
    className: 'border-orange-400/45 bg-orange-500/15 text-orange-200',
  },
  timeout: {
    label: 'DOWN (Timeout)',
    className: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
  },
  server_error: {
    label: 'DOWN (Server Error)',
    className: 'border-red-400/45 bg-red-500/15 text-red-300',
  },
  disabled: {
    label: 'Disabled',
    className: 'border-white/15 bg-white/5 text-[#94A3B8]',
  },
  untested: {
    label: 'NOT VERIFIED',
    className: 'border-slate-500/30 bg-slate-500/10 text-slate-300',
  },
};

function resolveHealthBadge(prov: ApiProviderPublicConfig) {
  if (prov.status === 'disabled' || !prov.enabled) {
    return HEALTH_STATUS_META.disabled;
  }
  if (prov.semanticStatus && SEMANTIC_STATUS_META[prov.semanticStatus]) {
    const sem = SEMANTIC_STATUS_META[prov.semanticStatus];
    if (prov.semanticStatus === 'DOWN' && prov.healthStatus && HEALTH_STATUS_META[prov.healthStatus]) {
      return HEALTH_STATUS_META[prov.healthStatus];
    }
    return sem;
  }
  const key = prov.healthStatus;
  if (key && HEALTH_STATUS_META[key]) {
    return HEALTH_STATUS_META[key];
  }
  if (prov.lastStatus === 'ok') return HEALTH_STATUS_META.healthy;
  if (prov.lastStatus === 'error') return HEALTH_STATUS_META.server_error;
  return HEALTH_STATUS_META.untested;
}

interface AdminApiManagerPanelProps {
  authToken: string | null;
  onProviderChanged: () => void;
  onNotice: (msg: string) => void;
  onError: (msg: string | null) => void;
}

const REGION_OPTIONS: { code: ApiRegionCode; label: string }[] = [
  { code: 'AUTO', label: 'AUTO' },
  { code: 'IND', label: 'IND' },
  { code: 'BD', label: 'BD' },
  { code: 'ME', label: 'ME' },
  { code: 'EU', label: 'EU' },
  { code: 'BR', label: 'BR' },
  { code: 'SG', label: 'SG' },
  { code: 'ID', label: 'ID' },
  { code: 'TH', label: 'TH' },
];

const DEFAULT_MAPPING_DRAFT: ApiResponseMapping = {
  rootDataPath: '',
  nicknamePath: 'basicInfo.nickname',
  uidPath: 'basicInfo.accountId',
  levelPath: 'basicInfo.level',
  likesPath: 'basicInfo.liked',
  regionPath: 'basicInfo.region',
  rankPath: 'basicInfo.rank',
  csRankPath: 'basicInfo.csRank',
  guildNamePath: 'clanBasicInfo.clanName',
  banStatusPath: 'isBanned',
  avatarUrlPath: 'mediaInfo.avatarUrl',
  bannerUrlPath: 'mediaInfo.bannerUrl',
};

interface ProviderFormDraft {
  id: string | null; // null => creating new
  name: string;
  baseUrl: string;
  endpoint: string;
  apiKeyEnvVar: string;
  envKeyConfigured: boolean;
  httpMethod: ApiHttpMethod;
  authType: ApiAuthType;
  authParamName: string;
  headersJson: string;
  uidParam: string;
  regionParam: string;
  extraParamsJson: string;
  responseMapping: ApiResponseMapping;
  timeoutMs: number;
  cacheTtlSeconds: number;
  rateLimitPerMinute: number;
  supportedRegions: ApiRegionCode[];
  status: ApiProviderStatus;
  testUid: string;
}

function emptyDraft(): ProviderFormDraft {
  return {
    id: null,
    name: '',
    baseUrl: 'https://',
    endpoint: '/player-info',
    apiKeyEnvVar: '',
    envKeyConfigured: false,
    httpMethod: 'GET',
    authType: 'none',
    authParamName: 'X-API-Key',
    headersJson: '{}',
    uidParam: 'uid',
    regionParam: 'region',
    extraParamsJson: '{}',
    responseMapping: { ...DEFAULT_MAPPING_DRAFT },
    timeoutMs: 8000,
    cacheTtlSeconds: 300,
    rateLimitPerMinute: 30,
    supportedRegions: ['AUTO', 'IND', 'BD'],
    status: 'active',
    testUid: '338277714',
  };
}

function draftFromProvider(p: ApiProviderPublicConfig): ProviderFormDraft {
  return {
    id: p.id,
    name: p.name,
    baseUrl: p.baseUrl,
    endpoint: p.endpoint || '/player-info',
    apiKeyEnvVar: p.apiKeyEnvVar || '',
    envKeyConfigured: Boolean(p.envKeyConfigured),
    httpMethod: p.httpMethod || 'GET',
    authType: p.authType || 'none',
    authParamName: p.authParamName || (p.authType === 'query' ? 'apikey' : 'X-API-Key'),
    headersJson: JSON.stringify(p.headers || {}, null, 2),
    uidParam: p.requestParams?.uidParam || 'uid',
    regionParam: p.requestParams?.regionParam ?? 'region',
    extraParamsJson: JSON.stringify(p.requestParams?.extraParams || {}, null, 2),
    responseMapping: {
      ...DEFAULT_MAPPING_DRAFT,
      ...(p.responseMapping || {}),
    },
    timeoutMs: Math.min(8000, p.timeoutMs || 8000),
    cacheTtlSeconds: typeof p.cacheTtlSeconds === 'number' ? p.cacheTtlSeconds : 300,
    rateLimitPerMinute: p.rateLimitPerMinute || 30,
    supportedRegions:
      Array.isArray(p.supportedRegions) && p.supportedRegions.length > 0
        ? p.supportedRegions
        : ['AUTO', 'IND', 'BD'],
    status: p.status || (p.enabled ? 'active' : 'disabled'),
    testUid: p.testUid || '338277714',
  };
}

function parseRecordJson(raw: string, fieldLabel: string): Record<string, string> {
  const trimmed = raw.trim();
  if (!trimmed) return {};
  const parsed = JSON.parse(trimmed) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${fieldLabel} must be a valid JSON key-value object.`);
  }
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
    if (k.trim() && v !== undefined && v !== null) {
      out[k.trim()] = String(v);
    }
  }
  return out;
}

export function AdminApiManagerPanel({
  authToken,
  onProviderChanged,
  onNotice,
  onError,
}: AdminApiManagerPanelProps) {
  const [manager, setManager] = useState<ApiManagerOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [editorDraft, setEditorDraft] = useState<ProviderFormDraft | null>(null);
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<ApiProviderPublicConfig | null>(null);
  const [deleteModalError, setDeleteModalError] = useState<string | null>(null);
  const [confirmResetDefault, setConfirmResetDefault] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localNotice, setLocalNotice] = useState<string | null>(null);

  const reportError = useCallback(
    (msg: string | null) => {
      setLocalError(msg);
      if (msg) setLocalNotice(null);
      onError(msg);
    },
    [onError]
  );

  const reportNotice = useCallback(
    (msg: string) => {
      setLocalNotice(msg);
      setLocalError(null);
      onNotice(msg);
    },
    [onNotice]
  );

  const [diagProviderName, setDiagProviderName] = useState<string | null>(null);
  const [diagResult, setDiagResult] = useState<ProviderDiagnosticsResult | null>(null);
  const [providerSearch, setProviderSearch] = useState('');
  const [providerFilter, setProviderFilter] = useState<'all' | 'working' | 'down' | 'disabled'>('all');
  const [providerSort, setProviderSort] = useState<'priority' | 'latency' | 'name'>('priority');
  const [testingAllProgress, setTestingAllProgress] = useState<string | null>(null);
  const [testAllResults, setTestAllResults] = useState<
    Array<{
      id: string;
      name: string;
      ok: boolean;
      httpStatus: number | null;
      latencyMs: number | null;
      message: string;
    }>
  >([]);

  // Optional NexFF Supplementary Engine State
  const [nexffDraft, setNexffDraft] = useState<{
    baseUrl: string;
    endpoint: string;
    bannerEndpoint: string;
    healthEndpoint: string;
    timeoutMs: number;
    cacheTtlSeconds: number;
  }>({
    baseUrl: 'https://nexff.vercel.app',
    endpoint: '/api/freefire/get',
    bannerEndpoint: '/api/banner',
    healthEndpoint: '/api/health',
    timeoutMs: 5500,
    cacheTtlSeconds: 300,
  });
  const [nexffTestUid, setNexffTestUid] = useState('608823917');
  const [nexffTestRegion, setNexffTestRegion] = useState<ApiRegionCode>('ME');
  const [confirmRemoveNexff, setConfirmRemoveNexff] = useState(false);

  // Optional MobileVerso Supplementary Provider State (Priority 2)
  const [mvDraft, setMvDraft] = useState<{
    baseUrl: string;
    playerPathTemplate: string;
    timeoutMs: number;
    cacheTtlSeconds: number;
  }>({
    baseUrl: 'https://mobileverso.com.br',
    playerPathTemplate: '/en/freefire/player/{uid}',
    timeoutMs: 6000,
    cacheTtlSeconds: 600,
  });
  const [mvTestUid, setMvTestUid] = useState('3969086595');
  const [confirmRemoveMv, setConfirmRemoveMv] = useState(false);

  // Live Account Test Console
  const [selectedTestProviderId, setSelectedTestProviderId] = useState<string>('');
  const [accountTestUid, setAccountTestUid] = useState('338277714');
  const [accountTestRegion, setAccountTestRegion] = useState<ApiRegionCode>('AUTO');

  // Multi-Provider Aggregate Test State
  const [aggregateOpen, setAggregateOpen] = useState(false);
  const [aggregateBusy, setAggregateBusy] = useState(false);
  const [aggregateError, setAggregateError] = useState<string | null>(null);
  const [aggregateResult, setAggregateResult] = useState<{
    ok: boolean;
    profile: Partial<FreeFireAccountProfile> | null;
    meta: AggregatedLookupMeta;
    error?: string;
  } | null>(null);
  const [accountTestLoading, setAccountTestLoading] = useState(false);
  const [accountTestProfile, setAccountTestProfile] =
    useState<FreeFireAccountProfile | null>(null);
  const [accountTestError, setAccountTestError] = useState<string | null>(null);
  const [accountTestMeta, setAccountTestMeta] = useState<{
    httpStatus: number;
    contentType: string;
    latencyMs: number;
  } | null>(null);
  const [bannerImgErr, setBannerImgErr] = useState(false);

  // Structured Provider Failure Reports & Filters (cursor pagination: 25/page)
  const [failureLogs, setFailureLogs] = useState<ProviderFailureLogEntry[]>([]);
  const [failureFilterProvider, setFailureFilterProvider] = useState('');
  const [failureFilterStatus, setFailureFilterStatus] = useState('');
  const [failureFilterResolved, setFailureFilterResolved] = useState<'all' | 'open' | 'resolved'>('all');
  const [failureSearch, setFailureSearch] = useState('');
  const [failureFilterFrom, setFailureFilterFrom] = useState('');
  const [failureFilterTo, setFailureFilterTo] = useState('');
  const [failureNextCursor, setFailureNextCursor] = useState<string | null>(null);
  const [failureHasMore, setFailureHasMore] = useState(false);
  const [failureTotal, setFailureTotal] = useState<number | null>(null);
  const [failuresLoading, setFailuresLoading] = useState(false);
  const [resolvingFailureId, setResolvingFailureId] = useState<string | null>(null);
  const failureAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      failureAbortRef.current?.abort();
    };
  }, []);

  const loadFailureLogs = useCallback(
    async (overrides?: {
      providerId?: string;
      status?: string;
      resolved?: 'all' | 'open' | 'resolved';
      search?: string;
      from?: string;
      to?: string;
      cursor?: string | null;
      append?: boolean;
    }) => {
      failureAbortRef.current?.abort();
      const controller = new AbortController();
      failureAbortRef.current = controller;
      setFailuresLoading(true);
      try {
        const params = new URLSearchParams();
        const pId = overrides?.providerId ?? failureFilterProvider;
        const st = overrides?.status ?? failureFilterStatus;
        const resFilter = overrides?.resolved ?? failureFilterResolved;
        const q = overrides?.search ?? failureSearch;
        const from = overrides?.from ?? failureFilterFrom;
        const to = overrides?.to ?? failureFilterTo;
        if (pId) params.set('providerId', pId);
        if (st) params.set('status', st);
        if (resFilter && resFilter !== 'all') params.set('resolved', resFilter);
        if (q.trim()) params.set('search', q.trim());
        if (from) params.set('from', from);
        if (to) params.set('to', to);
        if (overrides?.cursor) params.set('cursor', overrides.cursor);
        params.set('limit', '25');
        const res = await fetch(
          apiUrl(`/api/admin/api-manager/failures?${params.toString()}`),
          {
            cache: 'no-store',
            headers: getAuthHeaders(authToken),
            credentials: 'include',
            signal: controller.signal,
          }
        );
        const parsed = await readJsonSafe<{
          items?: ProviderFailureLogEntry[];
          failures?: ProviderFailureLogEntry[];
          nextCursor?: string | null;
          hasMore?: boolean;
          total?: number;
        }>(res);
        if (parsed.ok) {
          const list = parsed.data?.items || parsed.data?.failures || [];
          setFailureLogs((prev) => (overrides?.append ? [...prev, ...list] : list));
          setFailureNextCursor(parsed.data?.nextCursor ?? null);
          setFailureHasMore(Boolean(parsed.data?.hasMore));
          setFailureTotal(typeof parsed.data?.total === 'number' ? parsed.data.total : list.length);
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      } finally {
        if (failureAbortRef.current === controller) {
          setFailuresLoading(false);
        }
      }
    },
    [
      authToken,
      failureFilterProvider,
      failureFilterStatus,
      failureFilterResolved,
      failureSearch,
      failureFilterFrom,
      failureFilterTo,
    ]
  );

  const loadManager = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/admin/api-manager'), {
        cache: 'no-store',
        headers: getAuthHeaders(authToken),
        credentials: 'include',
      });
      const parsed = await readJsonSafe<{ manager?: ApiManagerOverview; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.manager) {
        onError(parsed.error || 'تعذّر تحميل إعدادات إدارة مزودي API.');
        return;
      }
      setManager(parsed.data.manager);
      if (Array.isArray(parsed.data.manager.failureLogs)) {
        setFailureLogs(parsed.data.manager.failureLogs.slice(0, 25));
        setFailureTotal(parsed.data.manager.failureLogs.length);
        setFailureHasMore(parsed.data.manager.failureLogs.length > 25);
        setFailureNextCursor(
          parsed.data.manager.failureLogs.length > 25
            ? parsed.data.manager.failureLogs[24]?.id ?? null
            : null
        );
      }
      if (parsed.data.manager.supplementaryMobileVerso) {
        const mv = parsed.data.manager.supplementaryMobileVerso;
        setMvDraft({
          baseUrl: mv.baseUrl || 'https://mobileverso.com.br',
          playerPathTemplate: mv.playerPathTemplate || '/en/freefire/player/{uid}',
          timeoutMs: mv.timeoutMs || 6000,
          cacheTtlSeconds: typeof mv.cacheTtlSeconds === 'number' ? mv.cacheTtlSeconds : 600,
        });
      }
      if (parsed.data.manager.supplementaryNexff) {
        const nx = parsed.data.manager.supplementaryNexff;
        setNexffDraft({
          baseUrl: nx.baseUrl || 'https://nexff.vercel.app',
          endpoint: nx.endpoint || '/api/freefire/get',
          bannerEndpoint: nx.bannerEndpoint || '/api/banner',
          healthEndpoint: nx.healthEndpoint || '/api/health',
          timeoutMs: nx.timeoutMs || 5500,
          cacheTtlSeconds: typeof nx.cacheTtlSeconds === 'number' ? nx.cacheTtlSeconds : 300,
        });
      }
      setSelectedTestProviderId((prev) =>
        prev && parsed.data!.manager!.providers.some((p) => p.id === prev)
          ? prev
          : parsed.data!.manager!.activeProviderId
      );
    } finally {
      setLoading(false);
    }
  }, [authToken, onError]);

  useEffect(() => {
    void loadManager();
  }, [loadManager]);

  const activeProvider = useMemo(
    () =>
      manager?.providers.find((p) => p.id === manager.activeProviderId) ||
      manager?.providers[0] ||
      null,
    [manager]
  );

  const fallbackProvider = useMemo(
    () =>
      manager?.fallbackProviderId
        ? manager.providers.find((p) => p.id === manager.fallbackProviderId) || null
        : null,
    [manager]
  );

  const eligibleFallbacks = useMemo(
    () =>
      (manager?.providers || []).filter(
        (p) =>
          p.id !== manager?.activeProviderId &&
          p.status === 'active' &&
          p.lastStatus === 'ok'
      ),
    [manager]
  );

  const buildPayloadFromDraft = (draft: ProviderFormDraft) => {
    const headers = parseRecordJson(draft.headersJson, 'Headers');
    const extraParams = parseRecordJson(draft.extraParamsJson, 'Extra Params');
    const envVar = draft.apiKeyEnvVar.trim().toUpperCase();
    return {
      name: draft.name.trim(),
      baseUrl: draft.baseUrl.trim(),
      endpoint: draft.endpoint.trim() || '/',
      apiKeyEnvVar: envVar || null,
      httpMethod: draft.httpMethod,
      authType: draft.authType,
      authParamName: draft.authParamName.trim() || undefined,
      headers,
      requestParams: {
        uidParam: draft.uidParam.trim() || 'uid',
        regionParam: draft.regionParam.trim(),
        extraParams,
      },
      responseMapping: {
        ...draft.responseMapping,
        nicknamePath: draft.responseMapping.nicknamePath.trim() || 'basicInfo.nickname',
      },
      supportedRegions: draft.supportedRegions,
      timeoutMs: Math.min(8000, Math.max(1500, Number(draft.timeoutMs) || 8000)),
      cacheTtlSeconds: Math.min(3600, Math.max(0, Number(draft.cacheTtlSeconds) || 0)),
      rateLimitPerMinute: Math.min(300, Math.max(1, Number(draft.rateLimitPerMinute) || 30)),
      status: draft.status,
      enabled: draft.status === 'active',
      testUid: /^\d{6,12}$/.test(draft.testUid.trim()) ? draft.testUid.trim() : '338277714',
    };
  };

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editorDraft) return;
    reportError(null);
    let payload: ReturnType<typeof buildPayloadFromDraft>;
    try {
      payload = buildPayloadFromDraft(editorDraft);
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Invalid JSON in Headers or Params.');
      return;
    }

    setBusyAction('save-draft');
    try {
      const isCreate = !editorDraft.id;
      const endpoint = isCreate
        ? '/api/admin/api-manager/providers'
        : `/api/admin/api-manager/providers/${encodeURIComponent(editorDraft.id!)}`;
      const res = await fetch(apiUrl(endpoint), {
        method: isCreate ? 'POST' : 'PUT',
        cache: 'no-store',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const parsed = await readJsonSafe<{
        manager?: ApiManagerOverview;
        provider?: ApiProviderPublicConfig;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.manager) {
        reportError(parsed.data?.error || parsed.error || 'تعذّر حفظ إعدادات المزود.');
        return;
      }
      setManager(parsed.data.manager);
      setEditorDraft(null);
      onProviderChanged();
      reportNotice(
        isCreate
          ? `تمت إضافة المزود (${parsed.data.provider?.name}) بنجاح. شغّل Test Connection قبل تفعيله.`
          : `تم تحديث إعدادات (${parsed.data.provider?.name}) بنجاح.`
      );
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'تعذّر الاتصال بالخادم لحفظ المزود.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleTestProvider = async (
    providerId: string,
    providerName: string,
    draftOverrides?: ProviderFormDraft
  ) => {
    onError(null);
    setBusyAction(`test:${providerId}`);
    try {
      let body: Record<string, unknown> = {};
      if (draftOverrides) {
        body = {
          draft: buildPayloadFromDraft(draftOverrides),
          testUid: draftOverrides.testUid,
          region: draftOverrides.supportedRegions[0] || 'AUTO',
        };
      }
      const res = await fetch(
        apiUrl(`/api/admin/api-manager/providers/${encodeURIComponent(providerId)}/test`),
        {
          method: 'POST',
          cache: 'no-store',
          headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
          credentials: 'include',
          body: JSON.stringify(body),
        }
      );
      const parsed = await readJsonSafe<{
        test?: ProviderDiagnosticsResult;
        manager?: ApiManagerOverview;
        error?: string;
      }>(res);

      if (parsed.data?.manager) {
        setManager(parsed.data.manager);
      }
      if (parsed.data?.test) {
        setDiagProviderName(providerName);
        setDiagResult(parsed.data.test);
        if (parsed.data.test.ok) {
          onNotice(`نجح اختبار الاتصال بمزود ${providerName} (${parsed.data.test.latencyMs}ms).`);
        } else {
          onError(`فشل اختبار ${providerName}: ${parsed.data.test.message}`);
        }
      } else {
        onError(parsed.error || 'تعذّر إتمام اختبار الاتصال.');
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Test request error.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleTestAllProviders = async () => {
    const list = manager?.providers || [];
    if (list.length === 0 || testingAllProgress) return;
    onError(null);
    setBusyAction('test-all');
    setTestAllResults([]);
    let okCount = 0;
    let failCount = 0;
    const collected: Array<{
      id: string;
      name: string;
      ok: boolean;
      httpStatus: number | null;
      latencyMs: number | null;
      message: string;
    }> = [];
    try {
      for (let i = 0; i < list.length; i += 1) {
        const p = list[i];
        setTestingAllProgress(`${i + 1}/${list.length}: ${p.name}`);
        try {
          const res = await fetch(
            apiUrl(`/api/admin/api-manager/providers/${encodeURIComponent(p.id)}/test`),
            {
              method: 'POST',
              cache: 'no-store',
              headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
              credentials: 'include',
              body: JSON.stringify({}),
            }
          );
          const parsed = await readJsonSafe<{
            test?: ProviderDiagnosticsResult;
            manager?: ApiManagerOverview;
            error?: string;
          }>(res);
          if (parsed.data?.manager) setManager(parsed.data.manager);
          const t = parsed.data?.test;
          const ok = Boolean(t?.ok);
          if (ok) okCount += 1;
          else failCount += 1;
          collected.push({
            id: p.id,
            name: p.name,
            ok,
            httpStatus: typeof t?.httpStatus === 'number' ? t.httpStatus : res.status || null,
            latencyMs: typeof t?.latencyMs === 'number' ? t.latencyMs : null,
            message: t?.message || parsed.data?.error || parsed.error || (ok ? 'OK' : 'Test failed'),
          });
          setTestAllResults([...collected]);
        } catch (err) {
          failCount += 1;
          collected.push({
            id: p.id,
            name: p.name,
            ok: false,
            httpStatus: null,
            latencyMs: null,
            message: err instanceof Error ? err.message : 'Network error',
          });
          setTestAllResults([...collected]);
        }
      }
      onNotice(
        `اكتمل اختبار جميع المزودين: ${okCount} يعمل فعلياً · ${failCount} يحتاج مراجعة أو مفتاح API.`
      );
    } finally {
      setTestingAllProgress(null);
      setBusyAction(null);
    }
  };

  const handleActivateProvider = async (p: ApiProviderPublicConfig) => {
    onError(null);
    setBusyAction(`activate:${p.id}`);
    try {
      const res = await fetch(
        apiUrl(`/api/admin/api-manager/providers/${encodeURIComponent(p.id)}/activate`),
        {
          method: 'POST',
          cache: 'no-store',
          headers: getAuthHeaders(authToken),
          credentials: 'include',
        }
      );
      const parsed = await readJsonSafe<{ manager?: ApiManagerOverview; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.manager) {
        onError(parsed.error || 'تعذّر تفعيل المزود.');
        return;
      }
      setManager(parsed.data.manager);
      onProviderChanged();
      onNotice(`تم التبديل الفوري إلى المزود الأساسي: ${p.name}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تعذّر الاتصال بالخادم لتفعيل المزود.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleStatus = async (p: ApiProviderPublicConfig) => {
    const nextStatus: ApiProviderStatus = p.status === 'active' ? 'disabled' : 'active';
    onError(null);
    setBusyAction(`status:${p.id}`);
    try {
      const res = await fetch(
        apiUrl(`/api/admin/api-manager/providers/${encodeURIComponent(p.id)}/status`),
        {
          method: 'POST',
          cache: 'no-store',
          headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
          credentials: 'include',
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      const parsed = await readJsonSafe<{ manager?: ApiManagerOverview; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.manager) {
        onError(parsed.error || 'تعذّر تحديث حالة المزود.');
        return;
      }
      setManager(parsed.data.manager);
      onProviderChanged();
      onNotice(
        nextStatus === 'disabled'
          ? `تم تعطيل المزود ${p.name}.`
          : `تم تمكين المزود ${p.name}.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تعذّر الاتصال بالخادم لتحديث الحالة.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteProvider = async (id: string, name: string) => {
    reportError(null);
    setDeleteModalError(null);
    setBusyAction(`delete:${id}`);
    try {
      const res = await fetch(
        apiUrl(`/api/admin/api-manager/providers/${encodeURIComponent(id)}`),
        {
          method: 'DELETE',
          cache: 'no-store',
          headers: getAuthHeaders(authToken),
          credentials: 'include',
        }
      );
      const parsed = await readJsonSafe<{
        manager?: ApiManagerOverview;
        clearedFallback?: boolean;
        error?: string;
      }>(res);
      if (!res.ok || !parsed.ok || !parsed.data?.manager) {
        const msg =
          parsed.data?.error ||
          parsed.error ||
          `تعذّر حذف المزود ${name} (HTTP ${res.status}).`;
        setDeleteModalError(msg);
        reportError(msg);
        return;
      }
      setConfirmDeleteTarget(null);
      setDeleteModalError(null);
      setManager(parsed.data.manager);
      onProviderChanged();
      reportNotice(
        parsed.data.clearedFallback
          ? `تم حذف المزود الاحتياطي (${name}) من قاعدة البيانات بنجاح وتم تفريغ خانة الاحتياطي تلقائياً.`
          : `تم حذف المزود (${name}) من قاعدة البيانات بنجاح.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذّر الاتصال بالخادم لحذف المزود.';
      setDeleteModalError(msg);
      reportError(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDuplicateProvider = async (prov: ApiProviderPublicConfig) => {
    reportError(null);
    setBusyAction(`duplicate:${prov.id}`);
    try {
      const res = await fetch(
        apiUrl(`/api/admin/api-manager/providers/${encodeURIComponent(prov.id)}/duplicate`),
        {
          method: 'POST',
          cache: 'no-store',
          headers: getAuthHeaders(authToken),
          credentials: 'include',
        }
      );
      const parsed = await readJsonSafe<{
        manager?: ApiManagerOverview;
        provider?: ApiProviderPublicConfig;
        error?: string;
      }>(res);
      if (!res.ok || !parsed.ok || !parsed.data?.manager) {
        reportError(
          parsed.data?.error ||
            parsed.error ||
            `تعذّر نسخ المزود ${prov.name}.`
        );
        return;
      }
      setManager(parsed.data.manager);
      onProviderChanged();
      reportNotice(
        `تم إنشاء نسخة معطّلة من المزود (${prov.name}) باسم (${parsed.data.provider?.name || 'Copy'}).`
      );
    } catch (err) {
      reportError(
        err instanceof Error ? err.message : 'تعذّر الاتصال بالخادم لنسخ المزود.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunAggregateTest = async () => {
    setAggregateOpen(true);
    setAggregateBusy(true);
    setAggregateError(null);
    try {
      const cleanUid = (accountTestUid || '338277714').replace(/\D/g, '').slice(0, 12);
      const res = await fetch(apiUrl('/api/admin/api-manager/aggregate-test'), {
        method: 'POST',
        cache: 'no-store',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          uid: cleanUid.length >= 6 ? cleanUid : '338277714',
          region: accountTestRegion || 'AUTO',
        }),
      });
      const parsed = await readJsonSafe<{
        ok: boolean;
        profile: Partial<FreeFireAccountProfile> | null;
        meta: AggregatedLookupMeta;
        error?: string;
      }>(res);
      if (!res.ok || !parsed.ok || !parsed.data) {
        setAggregateError(
          parsed.data?.error || parsed.error || 'تعذّر تنفيذ اختبار التجميع.'
        );
        setAggregateResult(null);
        return;
      }
      setAggregateResult(parsed.data);
    } catch (err) {
      setAggregateError(
        err instanceof Error ? err.message : 'تعذّر الاتصال بالخادم لاختبار التجميع.'
      );
    } finally {
      setAggregateBusy(false);
    }
  };

  const handleSetFallback = async (fallbackProviderId: string | null) => {
    onError(null);
    setBusyAction('fallback');
    try {
      const res = await fetch(apiUrl('/api/admin/api-manager/fallback'), {
        method: 'PUT',
        cache: 'no-store',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({ fallbackProviderId }),
      });
      const parsed = await readJsonSafe<{ manager?: ApiManagerOverview; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.manager) {
        onError(parsed.error || 'تعذّر تعيين المزود الاحتياطي.');
        return;
      }
      setManager(parsed.data.manager);
      onProviderChanged();
      onNotice(
        fallbackProviderId
          ? 'تم تعيين المزود الاحتياطي (Fallback) التلقائي بنجاح.'
          : 'تم إلغاء المزود الاحتياطي.'
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تعذّر الاتصال بالخادم لتعيين الاحتياطي.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleResetDefault = async () => {
    setConfirmResetDefault(false);
    setBusyAction('reset');
    onError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/provider/reset'), {
        method: 'POST',
        cache: 'no-store',
        headers: getAuthHeaders(authToken),
        credentials: 'include',
      });
      if (!res.ok) {
        const parsed = await readJsonSafe<{ error?: string }>(res);
        onError(parsed.error || 'تعذّر إعادة تعيين المزودات.');
        return;
      }
      await loadManager();
      onProviderChanged();
      onNotice('تمت إعادة تعيين نظام المزودات إلى الإعداد الافتراضي بنجاح.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تعذّر الاتصال بالخادم لإعادة التعيين.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleMovePriority = async (providerId: string, direction: 'up' | 'down') => {
    if (!manager) return;
    const list = [...manager.providers];
    const idx = list.findIndex((p) => p.id === providerId);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= list.length) return;
    const temp = list[idx];
    list[idx] = list[swapIdx];
    list[swapIdx] = temp;
    const orderedIds = list.map((p) => p.id);

    onError(null);
    setBusyAction(`priority:${providerId}`);
    try {
      const res = await fetch(apiUrl('/api/admin/api-manager/priority'), {
        method: 'PUT',
        cache: 'no-store',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({ orderedIds }),
      });
      const parsed = await readJsonSafe<{ manager?: ApiManagerOverview; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.manager) {
        onError(parsed.error || 'تعذّر تحديث ترتيب أولويات المزودين.');
        return;
      }
      setManager(parsed.data.manager);
      onNotice('تم تحديث ترتيب أولوية المزودين بنجاح.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleResetCircuit = async (p: ApiProviderPublicConfig) => {
    onError(null);
    setBusyAction(`circuit:${p.id}`);
    try {
      const res = await fetch(
        apiUrl(`/api/admin/api-manager/providers/${encodeURIComponent(p.id)}/reset-circuit`),
        {
          method: 'POST',
          cache: 'no-store',
          headers: getAuthHeaders(authToken),
          credentials: 'include',
        }
      );
      const parsed = await readJsonSafe<{ manager?: ApiManagerOverview; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.manager) {
        onError(parsed.error || 'تعذّر إعادة ضبط حماية المزود.');
        return;
      }
      setManager(parsed.data.manager);
      onNotice(`تم إعادة ضبط حالة الاتصال المؤقتة للمزود (${p.name}).`);
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleResolveFailure = async (entry: ProviderFailureLogEntry) => {
    onError(null);
    setResolvingFailureId(entry.id);
    try {
      const nextResolved = !entry.resolved;
      const res = await fetch(
        apiUrl(`/api/admin/api-manager/failures/${encodeURIComponent(entry.id)}/resolve`),
        {
          method: 'PATCH',
          cache: 'no-store',
          headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
          credentials: 'include',
          body: JSON.stringify({ resolved: nextResolved }),
        }
      );
      const parsed = await readJsonSafe<{
        entry?: ProviderFailureLogEntry;
        manager?: ApiManagerOverview;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.entry) {
        onError(parsed.error || 'تعذّر تحديث حالة الخطأ.');
        return;
      }
      setFailureLogs((prev) =>
        prev.map((item) => (item.id === entry.id ? parsed.data!.entry! : item))
      );
      if (parsed.data.manager) setManager(parsed.data.manager);
      onNotice(nextResolved ? 'تم تعليم السجل كـ (تم الحل).' : 'تمت إعادة فتح سجل الخطأ.');
    } finally {
      setResolvingFailureId(null);
    }
  };

  const handleClearFailureLogs = async () => {
    onError(null);
    setBusyAction('clear-failures');
    try {
      const res = await fetch(apiUrl('/api/admin/api-manager/failures'), {
        method: 'DELETE',
        cache: 'no-store',
        headers: getAuthHeaders(authToken),
        credentials: 'include',
      });
      const parsed = await readJsonSafe<{ manager?: ApiManagerOverview; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.manager) {
        onError(parsed.error || 'تعذّر مسح سجلات الأخطاء.');
        return;
      }
      setManager(parsed.data.manager);
      setFailureLogs([]);
      setFailureNextCursor(null);
      setFailureHasMore(false);
      setFailureTotal(0);
      onNotice('تم مسح سجلات أخطاء المزودين بنجاح.');
    } finally {
      setBusyAction(null);
    }
  };

  // Optional NexFF Supplementary Actions
  const supplementaryNexff: NexffSupplementaryConfig | null =
    manager?.supplementaryNexff || null;

  const handleSaveNexffConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    onError(null);
    setBusyAction('nexff-save');
    try {
      const res = await fetch(apiUrl('/api/admin/api-manager/nexff'), {
        method: 'PUT',
        cache: 'no-store',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          baseUrl: nexffDraft.baseUrl.trim(),
          endpoint: nexffDraft.endpoint.trim(),
          bannerEndpoint: nexffDraft.bannerEndpoint.trim(),
          healthEndpoint: nexffDraft.healthEndpoint.trim(),
          timeoutMs: Math.min(20000, Math.max(1500, Number(nexffDraft.timeoutMs) || 5500)),
          cacheTtlSeconds: Math.min(3600, Math.max(0, Number(nexffDraft.cacheTtlSeconds) || 0)),
        }),
      });
      const parsed = await readJsonSafe<{ manager?: ApiManagerOverview; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.manager) {
        onError(parsed.error || 'تعذّر حفظ إعدادات NexFF الإضافية.');
        return;
      }
      setManager(parsed.data.manager);
      onProviderChanged();
      onNotice('تم حفظ إعدادات مزود NexFF الإضافي بنجاح.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleNexffStatus = async (enabled: boolean) => {
    onError(null);
    setBusyAction('nexff-status');
    try {
      const res = await fetch(apiUrl('/api/admin/api-manager/nexff/status'), {
        method: 'POST',
        cache: 'no-store',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({ enabled }),
      });
      const parsed = await readJsonSafe<{ manager?: ApiManagerOverview; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.manager) {
        onError(parsed.error || 'تعذّر تغيير حالة NexFF.');
        return;
      }
      setManager(parsed.data.manager);
      onProviderChanged();
      onNotice(
        enabled
          ? 'تم تفعيل الإثراء الاختياري عبر NexFF.'
          : 'تم تعطيل NexFF — لن يتم إرسال أي طلبات إليه.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleTestNexff = async () => {
    onError(null);
    setBusyAction('nexff-test');
    try {
      const res = await fetch(apiUrl('/api/admin/api-manager/nexff/test'), {
        method: 'POST',
        cache: 'no-store',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          testUid: /^\d{6,12}$/.test(nexffTestUid.trim()) ? nexffTestUid.trim() : undefined,
          region: nexffTestRegion,
        }),
      });
      const parsed = await readJsonSafe<{
        test?: ProviderDiagnosticsResult;
        manager?: ApiManagerOverview;
        error?: string;
      }>(res);
      if (parsed.data?.manager) {
        setManager(parsed.data.manager);
      }
      if (parsed.data?.test) {
        setDiagProviderName('NexFF Supplementary');
        setDiagResult(parsed.data.test);
        if (parsed.data.test.ok) {
          onNotice(`نجح اختبار الاتصال بمزود NexFF الإضافي (${parsed.data.test.latencyMs}ms).`);
        } else {
          onError(`فشل اختبار NexFF الإضافي: ${parsed.data.test.message}`);
        }
      } else {
        onError(parsed.error || 'تعذّر اختبار NexFF.');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleRemoveNexff = async () => {
    setConfirmRemoveNexff(false);
    onError(null);
    setBusyAction('nexff-remove');
    try {
      const res = await fetch(apiUrl('/api/admin/api-manager/nexff'), {
        method: 'DELETE',
        cache: 'no-store',
        headers: getAuthHeaders(authToken),
        credentials: 'include',
      });
      const parsed = await readJsonSafe<{ manager?: ApiManagerOverview; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.manager) {
        onError(parsed.error || 'تعذّر إزالة مزود NexFF.');
        return;
      }
      setManager(parsed.data.manager);
      onProviderChanged();
      onNotice('تمت إزالة مزود NexFF بالكامل دون التأثير على AuraFFX أو سجلات قاعدة البيانات.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleReconnectNexff = async () => {
    onError(null);
    setBusyAction('nexff-reconnect');
    try {
      const res = await fetch(apiUrl('/api/admin/api-manager/nexff/reconnect'), {
        method: 'POST',
        cache: 'no-store',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          baseUrl: nexffDraft.baseUrl.trim() || 'https://nexff.vercel.app',
          enabled: true,
        }),
      });
      const parsed = await readJsonSafe<{ manager?: ApiManagerOverview; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.manager) {
        onError(parsed.error || 'تعذّر إعادة ربط NexFF.');
        return;
      }
      setManager(parsed.data.manager);
      onProviderChanged();
      onNotice('تمت إعادة ربط مزود NexFF الإضافي بنجاح.');
    } finally {
      setBusyAction(null);
    }
  };

  // Optional MobileVerso Supplementary Actions (Priority 2)
  const supplementaryMv: MobileVersoSupplementaryConfig | null =
    manager?.supplementaryMobileVerso || null;

  const handleSaveMvConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    onError(null);
    setBusyAction('mv-save');
    try {
      const res = await fetch(apiUrl('/api/admin/api-manager/mobileverso'), {
        method: 'PUT',
        cache: 'no-store',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          baseUrl: mvDraft.baseUrl.trim(),
          playerPathTemplate: mvDraft.playerPathTemplate.trim(),
          timeoutMs: Math.min(20000, Math.max(1500, Number(mvDraft.timeoutMs) || 6000)),
          cacheTtlSeconds: Math.min(7200, Math.max(0, Number(mvDraft.cacheTtlSeconds) || 0)),
        }),
      });
      const parsed = await readJsonSafe<{ manager?: ApiManagerOverview; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.manager) {
        onError(parsed.error || 'تعذّر حفظ إعدادات MobileVerso.');
        return;
      }
      setManager(parsed.data.manager);
      onProviderChanged();
      onNotice('تم حفظ إعدادات مزود MobileVerso الإضافي بنجاح.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleMvStatus = async (enabled: boolean) => {
    onError(null);
    setBusyAction('mv-status');
    try {
      const res = await fetch(apiUrl('/api/admin/api-manager/mobileverso/status'), {
        method: 'POST',
        cache: 'no-store',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({ enabled }),
      });
      const parsed = await readJsonSafe<{ manager?: ApiManagerOverview; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.manager) {
        onError(parsed.error || 'تعذّر تغيير حالة MobileVerso.');
        return;
      }
      setManager(parsed.data.manager);
      onProviderChanged();
      onNotice(
        enabled
          ? 'تم تفعيل مزود MobileVerso الإضافي.'
          : 'تم تعطيل MobileVerso — يظل AuraFFX يعمل بشكل مستقل.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleTestMvLookup = async () => {
    onError(null);
    setBusyAction('mv-test');
    try {
      const res = await fetch(apiUrl('/api/admin/api-manager/mobileverso/test'), {
        method: 'POST',
        cache: 'no-store',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          testUid: /^\d{6,12}$/.test(mvTestUid.trim()) ? mvTestUid.trim() : undefined,
        }),
      });
      const parsed = await readJsonSafe<{
        test?: ProviderDiagnosticsResult;
        manager?: ApiManagerOverview;
        error?: string;
      }>(res);
      if (parsed.data?.manager) setManager(parsed.data.manager);
      if (parsed.data?.test) {
        setDiagProviderName('MobileVerso Supplementary');
        setDiagResult(parsed.data.test);
        if (parsed.data.test.ok) {
          onNotice(`نجح اختبار Lookup لمزود MobileVerso (${parsed.data.test.latencyMs}ms).`);
        } else {
          onError(`فشل اختبار MobileVerso: ${parsed.data.test.message}`);
        }
      } else {
        onError(parsed.error || 'تعذّر اختبار MobileVerso.');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleTestMvImages = async () => {
    onError(null);
    setBusyAction('mv-img-test');
    try {
      const res = await fetch(apiUrl('/api/admin/api-manager/mobileverso/test-image'), {
        method: 'POST',
        cache: 'no-store',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          testUid: /^\d{6,12}$/.test(mvTestUid.trim()) ? mvTestUid.trim() : undefined,
        }),
      });
      const parsed = await readJsonSafe<{
        imageTest?: { ok: boolean; message: string; latencyMs: number };
        manager?: ApiManagerOverview;
        error?: string;
      }>(res);
      if (parsed.data?.manager) setManager(parsed.data.manager);
      if (parsed.data?.imageTest) {
        if (parsed.data.imageTest.ok) {
          onNotice(parsed.data.imageTest.message);
        } else {
          onError(`اختبار صور MobileVerso: ${parsed.data.imageTest.message}`);
        }
      } else {
        onError(parsed.error || 'تعذّر اختبار صور MobileVerso.');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleRemoveMv = async () => {
    setConfirmRemoveMv(false);
    onError(null);
    setBusyAction('mv-remove');
    try {
      const res = await fetch(apiUrl('/api/admin/api-manager/mobileverso'), {
        method: 'DELETE',
        cache: 'no-store',
        headers: getAuthHeaders(authToken),
        credentials: 'include',
      });
      const parsed = await readJsonSafe<{ manager?: ApiManagerOverview; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.manager) {
        onError(parsed.error || 'تعذّر إزالة MobileVerso.');
        return;
      }
      setManager(parsed.data.manager);
      onProviderChanged();
      onNotice('تمت إزالة MobileVerso بالكامل دون التأثير على AuraFFX أو قاعدة البيانات.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleReconnectMv = async () => {
    onError(null);
    setBusyAction('mv-reconnect');
    try {
      const res = await fetch(apiUrl('/api/admin/api-manager/mobileverso/reconnect'), {
        method: 'POST',
        cache: 'no-store',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          baseUrl: mvDraft.baseUrl.trim() || 'https://mobileverso.com.br',
          enabled: true,
        }),
      });
      const parsed = await readJsonSafe<{ manager?: ApiManagerOverview; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.manager) {
        onError(parsed.error || 'تعذّر إعادة ربط MobileVerso.');
        return;
      }
      setManager(parsed.data.manager);
      onProviderChanged();
      onNotice('تمت إعادة ربط مزود MobileVerso بنجاح.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunAccountTest = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = selectedTestProviderId || activeProvider?.id;
    if (!targetId) return;
    const cleanUid = accountTestUid.trim();
    if (!/^\d{6,12}$/.test(cleanUid)) {
      setAccountTestError('أدخل معرف Free Fire UID صحيح (6 إلى 12 رقماً).');
      return;
    }

    setAccountTestLoading(true);
    setAccountTestProfile(null);
    setAccountTestError(null);
    setAccountTestMeta(null);
    setBannerImgErr(false);

    try {
      const res = await fetch(
        apiUrl(`/api/admin/api-manager/providers/${encodeURIComponent(targetId)}/test-account`),
        {
          method: 'POST',
          cache: 'no-store',
          headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
          credentials: 'include',
          body: JSON.stringify({ uid: cleanUid, region: accountTestRegion }),
        }
      );
      const parsed = await readJsonSafe<{
        ok?: boolean;
        profile?: FreeFireAccountProfile;
        httpStatus?: number;
        contentType?: string;
        latencyMs?: number;
        error?: string;
      }>(res);

      setAccountTestMeta({
        httpStatus: parsed.data?.httpStatus ?? res.status,
        contentType: parsed.data?.contentType ?? 'unknown',
        latencyMs: parsed.data?.latencyMs ?? 0,
      });

      if (!parsed.ok || !parsed.data?.profile) {
        setAccountTestError(parsed.data?.error || parsed.error || 'فشل اختبار فحص الحساب.');
        return;
      }

      setAccountTestProfile(parsed.data.profile);
      void loadManager();
    } finally {
      setAccountTestLoading(false);
    }
  };

  const toggleRegionInDraft = (code: ApiRegionCode) => {
    if (!editorDraft) return;
    const exists = editorDraft.supportedRegions.includes(code);
    if (exists && editorDraft.supportedRegions.length === 1) return;
    setEditorDraft({
      ...editorDraft,
      supportedRegions: exists
        ? editorDraft.supportedRegions.filter((r) => r !== code)
        : [...editorDraft.supportedRegions, code],
    });
  };

  return (
    <div className="space-y-5 text-xs">
      {/* Inline Panel Error / Notice Banner */}
      {localError && (
        <div
          role="alert"
          className="rounded-xl border border-red-400/40 bg-red-500/12 px-4 py-3 text-xs text-red-200 flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
            <span className="break-words">{localError}</span>
          </div>
          <button
            type="button"
            onClick={() => setLocalError(null)}
            className="text-red-300 hover:text-white text-[11px] shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}
      {localNotice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-400/35 bg-emerald-500/12 px-4 py-3 text-xs text-emerald-200 flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <span className="break-words">{localNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setLocalNotice(null)}
            className="text-emerald-300 hover:text-white text-[11px] shrink-0 cursor-pointer"
          >
            OK
          </button>
        </div>
      )}

      {manager && !manager.encryptionConfigured && (
        <div
          role="alert"
          className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-100 flex items-start gap-2.5"
        >
          <ShieldAlert className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-bold text-amber-200">
              تنبيه أمان الإنتاج: متغير PROVIDER_ENCRYPTION_SECRET غير مضبوط
            </div>
            <p className="text-[11px] text-amber-100/90 leading-relaxed">
              يعتمد النظام حالياً على مفتاح جلسة مؤقت لتشفير مفاتيح API. في بيئات Serverless مثل Vercel قد لا تبقى المفاتيح المحفوظة في قاعدة البيانات صالحة بعد إعادة تشغيل السيرفر ما لم يتم ضبط <code className="font-mono-tabular">PROVIDER_ENCRYPTION_SECRET</code> أو استخدام <code className="font-mono-tabular">env var</code>.
            </p>
          </div>
        </div>
      )}

      {/* Top Runtime Overview Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono-tabular">
        <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-1">
          <div className="text-[#94A3B8] flex items-center justify-between">
            <span>Active Primary Provider</span>
            <Zap className="h-3.5 w-3.5 text-[#00E5FF]" />
          </div>
          <div className="font-bold text-sm text-[#F8FAFC] truncate">
            {activeProvider?.name || 'Loading...'}
          </div>
          <div className="text-[11px] text-[#E2E8F0] truncate">
            {activeProvider ? `${activeProvider.httpMethod} ${activeProvider.baseUrl}${activeProvider.endpoint || ''}` : '—'}
          </div>
          <div className="text-[10px] text-[#94A3B8] pt-0.5">
            {activeProvider?.lastStatus === 'ok'
              ? `Online · HTTP ${activeProvider.lastHttpStatus ?? 200} · ${activeProvider.lastLatencyMs ?? 0}ms`
              : activeProvider?.lastStatus === 'error'
              ? `Error · HTTP ${activeProvider.lastHttpStatus ?? 'ERR'}`
              : 'Untested'}
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-1.5">
          <div className="text-[#94A3B8] flex items-center justify-between">
            <span>Automatic Fallback Provider</span>
            <Activity className="h-3.5 w-3.5 text-[#E2E8F0]" />
          </div>
          <select
            aria-label="Fallback Provider Selector"
            disabled={busyAction === 'fallback'}
            value={manager?.fallbackProviderId || ''}
            onChange={(e) => void handleSetFallback(e.target.value || null)}
            className="w-full rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
          >
            <option value="">None (No automatic failover)</option>
            {eligibleFallbacks.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.lastLatencyMs ?? '?'}ms)
              </option>
            ))}
          </select>
          <div className="text-[10px] text-[#94A3B8]">
            {fallbackProvider
              ? `Ready: ${fallbackProvider.name}`
              : eligibleFallbacks.length === 0
              ? 'Add & test a 2nd provider to enable failover.'
              : 'Failover triggers automatically on upstream outage.'}
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-1">
          <div className="text-[#94A3B8] flex items-center justify-between">
            <span>Server-Side Key Vault</span>
            <ShieldCheck className="h-3.5 w-3.5 text-[#00E5FF]" />
          </div>
          <div className="font-bold text-[#F8FAFC]">AES-256-GCM Encrypted</div>
          <div className="text-[11px] text-[#00E5FF]">
            {manager?.encryptionConfigured
              ? 'PROVIDER_ENCRYPTION_SECRET Active'
              : 'Session Key Fallback Active'}
          </div>
          <div className="text-[10px] text-[#94A3B8]">
            Secrets stay strictly on server · Never exposed to browser
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-1">
          <div className="text-[#94A3B8] flex items-center justify-between">
            <span>Registry & Traffic</span>
            <Server className="h-3.5 w-3.5 text-[#94A3B8]" />
          </div>
          <div className="font-bold text-sm text-[#F8FAFC]">
            {manager?.providers.length ?? 0} Providers Configured
          </div>
          <div className="text-[11px]">
            <span className="text-[#00E5FF]">
              {activeProvider?.successCount ?? 0} OK
            </span>
            {' · '}
            <span className="text-red-400">
              {activeProvider?.failedCount ?? 0} Failed
            </span>
            {' · '}
            <span className="text-[#94A3B8]">
              Avg {activeProvider?.avgLatencyMs ?? 0}ms
            </span>
          </div>
          <div className="text-[10px] text-[#94A3B8]">
            Hot-swap active without Vercel redeploy
          </div>
        </div>
      </div>

      {/* Fleet KPI Summary Strip */}
      {(() => {
        const list = manager?.providers || [];
        const workingCount = list.filter((p) => p.status === 'active' && p.lastStatus === 'ok').length;
        const downCount = list.filter(
          (p) => p.status === 'active' && (p.lastStatus === 'error' || p.lastStatus === 'degraded' || p.circuitState === 'open')
        ).length;
        const disabledCount = list.filter((p) => p.status === 'disabled' || !p.enabled).length;
        const totalOk = list.reduce((acc, p) => acc + (p.successCount || 0), 0);
        const totalFail = list.reduce((acc, p) => acc + (p.failedCount || 0), 0);
        const overallRate = totalOk + totalFail > 0 ? Math.round((totalOk / (totalOk + totalFail)) * 100) : 0;
        const latencySamples = list.map((p) => p.avgLatencyMs || 0).filter((v) => v > 0);
        const fleetAvgLatency =
          latencySamples.length > 0
            ? Math.round(latencySamples.reduce((a, b) => a + b, 0) / latencySamples.length)
            : 0;
        const em = manager?.engineMetrics;
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs font-mono-tabular">
              <div className="rounded-xl border border-[#00FF87]/25 bg-[#0E1326] p-3">
                <div className="text-[10px] uppercase text-[#94A3B8]">Working</div>
                <div className="mt-1 text-lg font-bold text-[#00FF87]">{workingCount}</div>
              </div>
              <div className="rounded-xl border border-red-500/25 bg-[#0E1326] p-3">
                <div className="text-[10px] uppercase text-[#94A3B8]">Down / Error</div>
                <div className="mt-1 text-lg font-bold text-red-400">{downCount}</div>
              </div>
              <div className="rounded-xl border border-amber-400/25 bg-[#0E1326] p-3">
                <div className="text-[10px] uppercase text-[#94A3B8]">Admin Disabled</div>
                <div className="mt-1 text-lg font-bold text-amber-300">{disabledCount}</div>
              </div>
              <div className="rounded-xl border border-[#00E5FF]/25 bg-[#0E1326] p-3">
                <div className="text-[10px] uppercase text-[#94A3B8]">Success Rate</div>
                <div className="mt-1 text-lg font-bold text-[#00E5FF]">{overallRate}%</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#0E1326] p-3">
                <div className="text-[10px] uppercase text-[#94A3B8]">Avg Latency</div>
                <div className="mt-1 text-lg font-bold text-[#F8FAFC]">{fleetAvgLatency}ms</div>
              </div>
            </div>
            {em && (
              <div className="rounded-xl border border-white/10 bg-[#0E1326] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono-tabular text-[#94A3B8]">
                <span className="font-bold text-[#00E5FF]">KRYPTON Intelligent Engine</span>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>Cache: <strong className="text-[#F8FAFC]">{em.cacheEntries}</strong> entries ({em.cacheHits} hits / {em.cacheMisses} misses)</span>
                  <span>Dedup Coalesced: <strong className="text-[#F8FAFC]">{em.dedupHits}</strong></span>
                  <span>Auto Failovers: <strong className="text-amber-300">{em.failoversTriggered}</strong></span>
                  <span>Queue: <strong className="text-[#F8FAFC]">{em.activeRequests}</strong> active · {em.queuedRequests} waiting (peak {em.peakConcurrency})</span>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Action Toolbar */}
      <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
            API Manager · Multi-Provider Switching & Health Control
          </h3>
          <p className="mt-0.5 text-[11px] text-[#94A3B8]">
            إدارة مزودي فحص Free Fire UID، تشفير المفاتيح في الخادم، اختبار الاتصال الحقيقي، والتبديل الفوري دون إعادة نشر.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={Boolean(testingAllProgress) || loading || (manager?.providers || []).length === 0}
            onClick={() => void handleTestAllProviders()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#00FF87]/40 bg-[#00FF87]/12 px-3.5 py-2 font-bold text-[#00FF87] hover:bg-[#00FF87]/20 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            {testingAllProgress ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Activity className="h-3.5 w-3.5" />
            )}
            <span>{testingAllProgress ? testingAllProgress : 'Test All Providers'}</span>
          </button>
          <button
            type="button"
            disabled={aggregateBusy || loading || (manager?.providers || []).length === 0}
            onClick={() => void handleRunAggregateTest()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/12 px-3.5 py-2 font-bold text-[#00E5FF] hover:bg-[#00E5FF]/20 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            {aggregateBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Layers className="h-3.5 w-3.5" />
            )}
            <span>Aggregate Test</span>
          </button>
          <button
            type="button"
            onClick={() => setEditorDraft(emptyDraft())}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#00E5FF] px-3.5 py-2 font-bold text-[#080B16] hover:bg-[#38EEFF] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add API Provider</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadManager()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-[#F8FAFC] hover:bg-white/5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmResetDefault(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-amber-200 hover:bg-amber-500/20 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Default</span>
          </button>
        </div>
      </div>

      {/* Collapsible Aggregate Test Result Box */}
      {aggregateOpen && (
        <div className="rounded-xl border border-[#00E5FF]/35 bg-[#0E1326] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#00E5FF]" />
              <h4 className="font-display text-xs sm:text-sm font-bold text-[#F8FAFC]">
                Multi-Provider Aggregate Test Result
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setAggregateOpen(false)}
              className="rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-[#94A3B8] hover:text-white cursor-pointer"
            >
              Close
            </button>
          </div>

          {aggregateBusy && (
            <div className="flex items-center gap-2 text-xs text-[#94A3B8] py-2">
              <Loader2 className="h-4 w-4 animate-spin text-[#00E5FF]" />
              <span>Querying all enabled region-compatible providers in parallel...</span>
            </div>
          )}

          {aggregateError && (
            <div className="rounded-lg border border-red-400/35 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              {aggregateError}
            </div>
          )}

          {aggregateResult && (
            <div className="space-y-3 text-[11px]">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-tabular">
                <div className="rounded-lg border border-white/10 bg-[#080B16] p-2.5">
                  <div className="text-[#94A3B8]">Confidence</div>
                  <div className="text-sm font-bold text-[#00E5FF]">
                    {aggregateResult.meta.confidenceScore}% ({aggregateResult.meta.confidenceLevel})
                  </div>
                </div>
                <div className="rounded-lg border border-white/10 bg-[#080B16] p-2.5">
                  <div className="text-[#94A3B8]">Succeeded</div>
                  <div className="text-sm font-bold text-emerald-400">
                    {aggregateResult.meta.providersSucceeded.length} / {aggregateResult.meta.providersAttempted}
                  </div>
                </div>
                <div className="rounded-lg border border-white/10 bg-[#080B16] p-2.5">
                  <div className="text-[#94A3B8]">Failed</div>
                  <div className="text-sm font-bold text-red-300">
                    {aggregateResult.meta.providersFailed.length}
                  </div>
                </div>
                <div className="rounded-lg border border-white/10 bg-[#080B16] p-2.5">
                  <div className="text-[#94A3B8]">Conflicts Resolved</div>
                  <div className="text-sm font-bold text-amber-300">
                    {aggregateResult.meta.conflictsResolved.length}
                  </div>
                </div>
              </div>

              {aggregateResult.profile && Object.keys(aggregateResult.meta.fieldSources).length > 0 && (
                <div className="rounded-lg border border-white/10 bg-[#080B16] p-3 space-y-1.5">
                  <div className="font-bold text-[#F8FAFC] mb-1">Merged Fields & Source Attribution</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                    {Object.entries(aggregateResult.meta.fieldSources).map(([field, src]) => (
                      <div
                        key={field}
                        className="flex items-center justify-between gap-2 rounded border border-white/10 bg-[#0E1326] px-2.5 py-1 font-mono-tabular"
                      >
                        <span className="text-[#CBD5E1] truncate">{field}</span>
                        <span className="rounded bg-[#00E5FF]/15 px-1.5 py-0.5 text-[10px] text-[#00E5FF] shrink-0">
                          {src.providerName}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {aggregateResult.meta.conflictsResolved.length > 0 && (
                <div className="rounded-lg border border-amber-400/25 bg-amber-500/10 p-3 space-y-1">
                  <div className="font-bold text-amber-200">Resolved Field Conflicts</div>
                  {aggregateResult.meta.conflictsResolved.map((c, idx) => (
                    <div key={`${c.field}-${idx}`} className="text-[11px] font-mono-tabular text-amber-100/90 break-words">
                      {c.field}: kept <span className="text-white font-bold">{String(c.chosenValue)}</span> ({c.chosenProviderId}) — {c.reason}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {testAllResults.length > 0 && (
        <div className="rounded-xl border border-[#00E5FF]/25 bg-[#0E1326] p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-display text-xs font-bold text-[#F8FAFC]">
              Live Bulk Test Results (HTTP & Latency)
            </h4>
            <button
              type="button"
              onClick={() => setTestAllResults([])}
              className="rounded-lg border border-white/10 px-2 py-1 text-[10px] text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
            >
              Clear Results
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-start border-collapse text-[11px] font-mono-tabular">
              <thead>
                <tr className="border-b border-white/10 text-[#94A3B8]">
                  <th className="py-1.5 pe-3 text-start">Provider</th>
                  <th className="py-1.5 px-2 text-start">Result</th>
                  <th className="py-1.5 px-2 text-start">HTTP</th>
                  <th className="py-1.5 px-2 text-start">Latency</th>
                  <th className="py-1.5 ps-2 text-start">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {testAllResults.map((r) => (
                  <tr key={r.id}>
                    <td className="py-1.5 pe-3 text-[#F8FAFC] font-sans font-semibold">{r.name}</td>
                    <td className="py-1.5 px-2">
                      <span
                        className={`rounded px-1.5 py-0.5 font-bold ${
                          r.ok
                            ? 'bg-[#00FF87]/15 text-[#00FF87]'
                            : 'bg-red-500/15 text-red-300'
                        }`}
                      >
                        {r.ok ? 'OK' : 'FAIL'}
                      </span>
                    </td>
                    <td className="py-1.5 px-2 text-[#E2E8F0]">{r.httpStatus ?? 'ERR'}</td>
                    <td className="py-1.5 px-2 text-[#00E5FF]">
                      {r.latencyMs != null ? `${r.latencyMs}ms` : '—'}
                    </td>
                    <td className="py-1.5 ps-2 text-[#94A3B8] break-words">{r.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {confirmResetDefault && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3.5 flex flex-wrap items-center justify-between gap-3 text-amber-100">
          <span>
            هل تريد إعادة تعيين سجل المزودات بالكامل إلى الإعداد الافتراضي؟ سيتم استعادة جميع المزودات الافتراضية ويمكنك بعدها اختيار أي مزود أساسي أو احتياطي بحرية.
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busyAction === 'reset'}
              onClick={() => void handleResetDefault()}
              className="rounded-lg bg-amber-400 px-3 py-1.5 font-bold text-[#080B16] cursor-pointer"
            >
              تأكيد إعادة التعيين
            </button>
            <button
              type="button"
              onClick={() => setConfirmResetDefault(false)}
              className="rounded-lg border border-white/10 px-3 py-1.5 text-[#F8FAFC] cursor-pointer"
            >
              إلغاء
            </button>
          </div>
        </div>
      )}

      {/* Official Garena Free Fire API Status Card */}
      <div
        data-testid="garena-official-status-card"
        className="rounded-xl border border-amber-400/35 bg-amber-500/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-300 shrink-0" />
            <h4 className="font-display text-sm font-bold text-[#F8FAFC]">
              Garena Official API Integration
            </h4>
            <span className="rounded border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200 font-mono-tabular">
              OFFICIAL PUBLIC API UNAVAILABLE
            </span>
          </div>
          <p className="text-xs text-[#CBD5E1] leading-relaxed">
            غير متاح حالياً للعامة: لا توفر Garena واجهة REST API عامة رسمية للاستعلام عن ملفات لاعبي Free Fire عبر UID. يقتصر الوصول الرسمي على الشركاء المعتمدين فقط، ولن يتم اختراع مسارات غير موثّقة أو استخدام نقاط نهاية داخلية، ولا يمكن تعيينه كمزود أساسي.
          </p>
        </div>
        <span className="shrink-0 self-start sm:self-center rounded-lg border border-white/10 bg-[#080B16] px-3 py-1.5 text-[11px] font-mono-tabular text-[#94A3B8]">
          Primary Eligible: No
        </span>
      </div>

      {/* Supplementary Providers Section: Priority 2 MobileVerso · Priority 3 NexFF */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#00E5FF]" />
            <h4 className="font-display text-sm font-bold text-[#F8FAFC]">
              Supplementary Providers
            </h4>
            <span className="text-[11px] font-mono-tabular text-[#94A3B8]">
              · Priority Order: 1. {activeProvider?.name || 'Primary Provider'} → 2. MobileVerso → 3. NexFF
            </span>
          </div>
          <span className="text-[11px] text-[#94A3B8]">
            فشل أي مزوّد إضافي لا يؤثر إطلاقاً على المزوّد الأساسي النشط
          </span>
        </div>

        {/* Priority 2: MobileVerso Supplementary Provider */}
        {supplementaryMv && (
          <div
            data-testid="mobileverso-supplementary-panel"
            className="rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4"
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-white/10 pb-3.5">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h5 className="font-display text-sm font-bold text-[#F8FAFC]">
                    {supplementaryMv.name}
                  </h5>
                  <span className="text-[11px] font-mono-tabular text-[#00E5FF]">
                    · Priority 2 (Profile · Images · BR/CS Stats)
                  </span>
                </div>
                <p className="text-[11px] text-[#94A3B8]">
                  مصدر تكميلي اختياري مستقل لصور العناصر والإحصائيات الإضافية مع احترام سياسة الوصول وعدم تجاوز Cloudflare 403 أو حدود الطلبات.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {!supplementaryMv.installed ? (
                  <button
                    type="button"
                    disabled={busyAction === 'mv-reconnect'}
                    onClick={() => void handleReconnectMv()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#00E5FF] px-3.5 py-2 font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    <span>{busyAction === 'mv-reconnect' ? 'Reconnecting...' : 'Reconnect MobileVerso'}</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={busyAction === 'mv-status'}
                      onClick={() => void handleToggleMvStatus(!supplementaryMv.enabled)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold cursor-pointer whitespace-nowrap ${
                        supplementaryMv.enabled
                          ? 'border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]'
                          : 'border-white/10 bg-[#080B16] text-[#94A3B8]'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                      <span>{supplementaryMv.enabled ? 'Enabled' : 'Disabled'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyAction === 'mv-test'}
                      onClick={() => void handleTestMvLookup()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#E2E8F0] px-3 py-1.5 font-bold text-[#080B16] hover:bg-[#FFFDF9] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                    >
                      {busyAction === 'mv-test' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Activity className="h-3.5 w-3.5" />
                      )}
                      <span>Lookup Test</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyAction === 'mv-img-test'}
                      onClick={() => void handleTestMvImages()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#080B16] px-3 py-1.5 font-semibold text-[#F8FAFC] hover:border-[#00E5FF]/50 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                    >
                      {busyAction === 'mv-img-test' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ImageIcon className="h-3.5 w-3.5 text-[#00E5FF]" />
                      )}
                      <span>Image Test</span>
                    </button>

                    {confirmRemoveMv ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyAction === 'mv-remove'}
                          onClick={() => void handleRemoveMv()}
                          className="rounded-lg bg-red-500 px-3 py-1.5 font-bold text-white cursor-pointer whitespace-nowrap"
                        >
                          Confirm Remove
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveMv(false)}
                          className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[#94A3B8] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveMv(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/35 px-3 py-1.5 text-red-300 hover:bg-red-500/10 cursor-pointer whitespace-nowrap"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono-tabular text-[11px]">
              <div className="rounded-lg border border-white/10 bg-[#080B16] p-3">
                <div className="text-[#94A3B8]">Health / Policy Status</div>
                <div
                  className={`mt-1 font-bold ${
                    !supplementaryMv.installed
                      ? 'text-[#94A3B8]'
                      : !supplementaryMv.enabled
                      ? 'text-amber-300'
                      : supplementaryMv.lastStatus === 'ok'
                      ? 'text-emerald-400'
                      : supplementaryMv.accessPolicyStatus === 'blocked_cloudflare_403'
                      ? 'text-amber-300'
                      : supplementaryMv.lastStatus === 'error'
                      ? 'text-red-400'
                      : 'text-[#E2E8F0]'
                  }`}
                >
                  {!supplementaryMv.installed
                    ? 'Removed'
                    : !supplementaryMv.enabled
                    ? 'Disabled'
                    : supplementaryMv.lastStatus === 'ok'
                    ? `Online · HTTP ${supplementaryMv.lastHttpStatus ?? 200}`
                    : supplementaryMv.accessPolicyStatus === 'blocked_cloudflare_403'
                    ? 'Blocked (Cloudflare 403)'
                    : supplementaryMv.lastStatus === 'error'
                    ? `Error · HTTP ${supplementaryMv.lastHttpStatus ?? 'ERR'}`
                    : 'Untested'}
                </div>
              </div>

              <div className="rounded-lg border border-white/10 bg-[#080B16] p-3">
                <div className="text-[#94A3B8]">Response Time</div>
                <div className="mt-1 font-bold text-[#F8FAFC]">
                  Last: {supplementaryMv.lastLatencyMs ?? '—'}ms · Avg: {supplementaryMv.avgLatencyMs}ms
                </div>
              </div>

              <div className="rounded-lg border border-white/10 bg-[#080B16] p-3">
                <div className="text-[#94A3B8]">Last Success / Sync</div>
                <div className="mt-1 font-bold text-[#00E5FF] truncate">
                  {supplementaryMv.lastSyncAt
                    ? supplementaryMv.lastSyncAt.slice(0, 19).replace('T', ' ')
                    : supplementaryMv.lastSuccessAt
                    ? supplementaryMv.lastSuccessAt.slice(0, 19).replace('T', ' ')
                    : 'Never'}
                </div>
              </div>

              <div className="rounded-lg border border-white/10 bg-[#080B16] p-3">
                <div className="text-[#94A3B8]">Checks & Errors</div>
                <div className="mt-1 font-bold">
                  <span className="text-emerald-400">{supplementaryMv.successCount} OK</span>
                  {' · '}
                  <span className="text-red-400">{supplementaryMv.errorsTotal} Err</span>
                  <span className="text-[#94A3B8]">
                    {' '}· Img: {supplementaryMv.lastImageOk === true ? 'OK' : supplementaryMv.lastImageOk === false ? 'Fail' : '—'}
                  </span>
                </div>
              </div>
            </div>

            {supplementaryMv.lastError && supplementaryMv.installed && (
              <div className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-[11px] font-mono-tabular text-amber-100 break-words">
                Last MobileVerso Error (Non-blocking — AuraFFX unaffected): {supplementaryMv.lastError}
              </div>
            )}

            {supplementaryMv.installed ? (
              <form onSubmit={(e) => void handleSaveMvConfig(e)} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                  <div className="lg:col-span-2">
                    <label className="block text-[10px] text-[#94A3B8] mb-1">Base URL (HTTPS)</label>
                    <input
                      type="url"
                      required
                      value={mvDraft.baseUrl}
                      onChange={(e) => setMvDraft({ ...mvDraft, baseUrl: e.target.value })}
                      className="w-full rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 font-mono-tabular text-[#E2E8F0]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#94A3B8] mb-1">Player Path Template</label>
                    <input
                      type="text"
                      required
                      value={mvDraft.playerPathTemplate}
                      onChange={(e) =>
                        setMvDraft({ ...mvDraft, playerPathTemplate: e.target.value })
                      }
                      className="w-full rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 font-mono-tabular text-[#F8FAFC]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#94A3B8] mb-1">Timeout (ms)</label>
                    <input
                      type="number"
                      min={1500}
                      max={20000}
                      value={mvDraft.timeoutMs}
                      onChange={(e) =>
                        setMvDraft({ ...mvDraft, timeoutMs: Number(e.target.value) || 6000 })
                      }
                      className="w-full rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 font-mono-tabular text-[#F8FAFC]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#94A3B8] mb-1">Cache Duration (sec)</label>
                    <input
                      type="number"
                      min={0}
                      max={7200}
                      value={mvDraft.cacheTtlSeconds}
                      onChange={(e) =>
                        setMvDraft({
                          ...mvDraft,
                          cacheTtlSeconds: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 font-mono-tabular text-[#F8FAFC]"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-[#94A3B8]">Test UID:</span>
                    <input
                      type="text"
                      value={mvTestUid}
                      onChange={(e) =>
                        setMvTestUid(e.target.value.replace(/\D/g, '').slice(0, 12))
                      }
                      placeholder="3969086595"
                      className="w-32 rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1 font-mono-tabular text-[11px] text-[#F8FAFC]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busyAction === 'mv-save'}
                    className="rounded-lg bg-[#00E5FF] px-4 py-1.5 font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-60 cursor-pointer"
                  >
                    {busyAction === 'mv-save' ? 'Saving...' : 'Save MobileVerso'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="rounded-lg border border-white/10 bg-[#080B16] p-3 text-[11px] text-[#94A3B8]">
                تمت إزالة مزود MobileVerso بالكامل. يستمر فحص الحسابات عبر{' '}
                <strong className="text-[#F8FAFC]">{activeProvider?.name || 'AuraFFX'}</strong> دون أي فقدان للبيانات.
              </div>
            )}
          </div>
        )}

      {/* Priority 3: Optional & Removable NexFF Supplementary Enrichment Engine */}
      {supplementaryNexff && (
        <div
          data-testid="nexff-supplementary-panel"
          className="rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-white/10 pb-3.5">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h5 className="font-display text-sm font-bold text-[#F8FAFC]">
                  {supplementaryNexff.name}
                </h5>
                <span className="text-[11px] font-mono-tabular text-[#94A3B8]">
                  · Priority 3 (Optional · Never Primary)
                </span>
              </div>
              <p className="text-[11px] text-[#94A3B8]">
                يعمل بالتكامل مع <strong className="text-[#F8FAFC]">{activeProvider?.name || 'AuraFFX'}</strong> لإثراء أسماء الأزياء والأسلحة والأيقونات الموثقة عند نقصها فقط. حالة Health OK لا تُعدّ دليلاً على نجاح Lookup.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!supplementaryNexff.installed ? (
                <button
                  type="button"
                  disabled={busyAction === 'nexff-reconnect'}
                  onClick={() => void handleReconnectNexff()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#00E5FF] px-3.5 py-2 font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>
                    {busyAction === 'nexff-reconnect' ? 'Reconnecting...' : 'Reconnect NexFF'}
                  </span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={busyAction === 'nexff-status'}
                    onClick={() => void handleToggleNexffStatus(!supplementaryNexff.enabled)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold cursor-pointer whitespace-nowrap ${
                      supplementaryNexff.enabled
                        ? 'border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]'
                        : 'border-white/10 bg-[#080B16] text-[#94A3B8]'
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                    <span>{supplementaryNexff.enabled ? 'Enabled (Active)' : 'Disabled'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyAction === 'nexff-test'}
                    onClick={() => void handleTestNexff()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#E2E8F0] px-3 py-1.5 font-bold text-[#080B16] hover:bg-[#FFFDF9] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    {busyAction === 'nexff-test' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Activity className="h-3.5 w-3.5" />
                    )}
                    <span>Lookup Test</span>
                  </button>

                  {confirmRemoveNexff ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyAction === 'nexff-remove'}
                        onClick={() => void handleRemoveNexff()}
                        className="rounded-lg bg-red-500 px-3 py-1.5 font-bold text-white cursor-pointer whitespace-nowrap"
                      >
                        Confirm Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveNexff(false)}
                        className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[#94A3B8] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveNexff(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/35 px-3 py-1.5 text-red-300 hover:bg-red-500/10 cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remove Provider</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Honest Health vs Lookup Readout */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono-tabular text-[11px]">
            <div className="rounded-lg border border-white/10 bg-[#080B16] p-3">
              <div className="text-[#94A3B8]">Health vs Lookup</div>
              <div className="mt-1 space-y-0.5 font-bold">
                <div className={supplementaryNexff.healthStatus === 'ok' ? 'text-emerald-400' : supplementaryNexff.healthStatus === 'error' ? 'text-red-400' : 'text-[#94A3B8]'}>
                  Health: {supplementaryNexff.healthStatus || 'untested'}
                </div>
                <div
                  className={
                    supplementaryNexff.lookupStatus === 'ok'
                      ? 'text-emerald-400'
                      : supplementaryNexff.lookupStatus === 'timeout'
                      ? 'text-amber-300'
                      : supplementaryNexff.lookupStatus === 'error'
                      ? 'text-red-400'
                      : 'text-[#94A3B8]'
                  }
                >
                  Lookup:{' '}
                  {supplementaryNexff.lookupStatus === 'timeout'
                    ? 'Timeout (504)'
                    : supplementaryNexff.lookupStatus || 'untested'}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-[#080B16] p-3">
              <div className="text-[#94A3B8]">Response Time & Cooldown</div>
              <div className="mt-1 font-bold text-[#F8FAFC]">
                Last: {supplementaryNexff.lastLatencyMs ?? '—'}ms · Avg: {supplementaryNexff.avgLatencyMs}ms
              </div>
              {supplementaryNexff.cooldownUntil && (
                <div className="mt-0.5 text-[10px] text-amber-300">
                  Cooldown active until {supplementaryNexff.cooldownUntil.slice(11, 19)} UTC
                </div>
              )}
            </div>

            <div className="rounded-lg border border-white/10 bg-[#080B16] p-3">
              <div className="text-[#94A3B8]">Last Success / Sync</div>
              <div className="mt-1 font-bold text-[#00E5FF] truncate">
                {supplementaryNexff.lastSuccessAt
                  ? supplementaryNexff.lastSuccessAt.slice(0, 19).replace('T', ' ')
                  : 'Never'}
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-[#080B16] p-3">
              <div className="text-[#94A3B8]">Error Statistics</div>
              <div className="mt-1 font-bold">
                <span className="text-emerald-400">{supplementaryNexff.successCount} OK</span>
                {' · '}
                <span className="text-red-400">{supplementaryNexff.errorsTotal} Errors</span>
                <span className="text-[#94A3B8]"> ({supplementaryNexff.requestsTotal} Total)</span>
              </div>
            </div>
          </div>

          {supplementaryNexff.lastError && supplementaryNexff.installed && (
            <div className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-[11px] font-mono-tabular text-red-200 break-words">
              Last NexFF Diagnostic (Non-blocking — AuraFFX unaffected): {supplementaryNexff.lastError}
            </div>
          )}

          {supplementaryNexff.installed ? (
            <form onSubmit={(e) => void handleSaveNexffConfig(e)} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
                <div className="lg:col-span-2">
                  <label className="block text-[10px] text-[#94A3B8] mb-1">NexFF Base URL (HTTPS)</label>
                  <input
                    type="url"
                    required
                    value={nexffDraft.baseUrl}
                    onChange={(e) => setNexffDraft({ ...nexffDraft, baseUrl: e.target.value })}
                    className="w-full rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 font-mono-tabular text-[#E2E8F0]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[#94A3B8] mb-1">Items Endpoint</label>
                  <input
                    type="text"
                    required
                    value={nexffDraft.endpoint}
                    onChange={(e) => setNexffDraft({ ...nexffDraft, endpoint: e.target.value })}
                    className="w-full rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 font-mono-tabular text-[#F8FAFC]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[#94A3B8] mb-1">Banner Endpoint</label>
                  <input
                    type="text"
                    value={nexffDraft.bannerEndpoint}
                    onChange={(e) =>
                      setNexffDraft({ ...nexffDraft, bannerEndpoint: e.target.value })
                    }
                    className="w-full rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 font-mono-tabular text-[#F8FAFC]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[#94A3B8] mb-1">Timeout (ms)</label>
                  <input
                    type="number"
                    min={1500}
                    max={20000}
                    value={nexffDraft.timeoutMs}
                    onChange={(e) =>
                      setNexffDraft({
                        ...nexffDraft,
                        timeoutMs: Number(e.target.value) || 5500,
                      })
                    }
                    className="w-full rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 font-mono-tabular text-[#F8FAFC]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[#94A3B8] mb-1">Cache TTL (sec)</label>
                  <input
                    type="number"
                    min={0}
                    max={3600}
                    value={nexffDraft.cacheTtlSeconds}
                    onChange={(e) =>
                      setNexffDraft({
                        ...nexffDraft,
                        cacheTtlSeconds: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 font-mono-tabular text-[#F8FAFC]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-[#94A3B8]">Test UID & Region:</span>
                  <input
                    type="text"
                    value={nexffTestUid}
                    onChange={(e) =>
                      setNexffTestUid(e.target.value.replace(/\D/g, '').slice(0, 12))
                    }
                    placeholder="608823917"
                    className="w-28 rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1 font-mono-tabular text-[11px] text-[#F8FAFC]"
                  />
                  <select
                    value={nexffTestRegion}
                    onChange={(e) => setNexffTestRegion(e.target.value as ApiRegionCode)}
                    className="rounded-lg border border-white/10 bg-[#080B16] px-2 py-1 text-[11px] text-[#F8FAFC]"
                  >
                    {REGION_OPTIONS.filter((r) => r.code !== 'AUTO').map((r) => (
                      <option key={r.code} value={r.code}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={busyAction === 'nexff-save'}
                  className="rounded-lg bg-[#00E5FF] px-4 py-1.5 font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-60 cursor-pointer"
                >
                  {busyAction === 'nexff-save' ? 'Saving...' : 'Save Configuration'}
                </button>
              </div>
            </form>
          ) : (
            <div className="rounded-lg border border-white/10 bg-[#080B16] p-3 text-[11px] text-[#94A3B8]">
              تمت إزالة مزوّد NexFF الإضافي بالكامل. يستمر فحص حسابات Free Fire عبر{' '}
              <strong className="text-[#F8FAFC]">{activeProvider?.name || 'AuraFFX'}</strong> مع الحفاظ الكامل على جميع سجلات قاعدة البيانات.
            </div>
          )}
        </div>
      )}
      </div>

      {/* Live Connection Diagnostics Box */}
      {diagResult && (
        <div
          className={`rounded-xl border p-4 space-y-2 font-mono-tabular ${
            diagResult.ok
              ? 'border-[#00E5FF]/40 bg-[#080B16] text-[#00E5FF]'
              : 'border-red-400/40 bg-red-500/10 text-red-200'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold">
              {diagResult.ok ? (
                <CheckCircle2 className="h-4 w-4 text-[#00E5FF]" />
              ) : (
                <XCircle className="h-4 w-4 text-red-400" />
              )}
              <span>
                {diagProviderName || 'Provider'} · {diagResult.statusLabel}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px]">
              <span>HTTP: {diagResult.httpStatus}</span>
              <span>Time: {diagResult.latencyMs}ms</span>
              <span>Content-Type: {diagResult.contentType}</span>
            </div>
          </div>
          {diagResult.endpointTested && (
            <div className="text-[11px] text-[#94A3B8] break-all">
              Endpoint Tested: {diagResult.endpointTested}
            </div>
          )}
          <div className="text-xs break-words">{diagResult.message}</div>
          {diagResult.diagnosticDetail && (
            <div className="text-[11px] opacity-85 break-words">
              Diagnostics: {diagResult.diagnosticDetail}
            </div>
          )}
          {diagResult.sampleMappedFields && (
            <div className="rounded-lg border border-white/10 bg-[#0E1326] p-2.5 text-[11px] text-[#F8FAFC]">
              JSON Validation Passed · Mapped Sample:{' '}
              {Object.entries(diagResult.sampleMappedFields)
                .filter(([, v]) => v !== null && v !== undefined)
                .map(([k, v]) => `${k}=${v}`)
                .join(' · ')}
            </div>
          )}
          {diagResult.sanitizedResponsePreview && (
            <div className="space-y-1">
              <div className="text-[10px] text-[#94A3B8]">
                Sanitized Response Preview (Secrets Redacted)
              </div>
              <pre className="max-h-40 overflow-auto rounded-lg border border-white/10 bg-black/40 p-2.5 text-[10px] text-emerald-200 whitespace-pre-wrap break-all">
                {typeof diagResult.sanitizedResponsePreview === 'string'
                  ? diagResult.sanitizedResponsePreview
                  : JSON.stringify(diagResult.sanitizedResponsePreview, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* Phase 3: Server-Side Monitoring, Alerts & Provider Discovery Engine */}
      <ProviderDiscoverySection
        authToken={authToken}
        monitoring={manager?.monitoring}
        alerts={manager?.alerts}
        onManagerUpdated={(next) => {
          setManager(next);
          onProviderChanged();
        }}
        onNotice={onNotice}
        onError={onError}
        onImportDiscovered={(discovered) => {
          setEditorDraft({
            id: null,
            name: '',
            baseUrl: discovered.baseUrl,
            endpoint: discovered.endpoint,
            apiKeyEnvVar: '',
            envKeyConfigured: false,
            httpMethod: discovered.httpMethod,
            authType: discovered.authType,
            authParamName: discovered.authParamName || 'X-API-Key',
            headersJson: discovered.headersJson,
            uidParam: discovered.uidParam || 'uid',
            regionParam: discovered.regionParam,
            extraParamsJson: discovered.extraParamsJson,
            responseMapping: {
              ...DEFAULT_MAPPING_DRAFT,
              ...discovered.mapping,
            },
            timeoutMs: 8000,
            cacheTtlSeconds: 300,
            rateLimitPerMinute: 30,
            supportedRegions:
              discovered.region === 'AUTO'
                ? ['AUTO']
                : [discovered.region, 'AUTO'],
            status: 'disabled',
            testUid: discovered.testUid || '1633864660',
          });
          onNotice('تم استيراد بيانات المزوّد المكتشف إلى نموذج الإنشاء. راجع الاسم واضغط حفظ.');
        }}
      />

      {/* Create / Edit Provider Form */}
      {editorDraft && (
        <form
          onSubmit={(e) => void handleSaveDraft(e)}
          className="rounded-xl border border-[#E2E8F0]/40 bg-[#0E1326] p-5 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div>
              <h4 className="font-display text-sm font-bold text-[#E2E8F0]">
                {editorDraft.id
                  ? `Edit API Provider: ${editorDraft.name}`
                  : 'Add New API Provider'}
              </h4>
              <p className="text-[11px] text-[#94A3B8]">
                يدعم طلبات HTTPS الخارجية مع حماية SSRF، تشفير AES-256-GCM للمفاتيح، وربط حقول JSON.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditorDraft(null)}
              className="rounded-lg border border-white/10 px-3 py-1.5 text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
            >
              Close
            </button>
          </div>

          {/* Quick Preset Selector for Known Providers */}
          {!editorDraft.id && (
            <div className="rounded-lg border border-[#00E5FF]/25 bg-[#080B16] p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-[#00E5FF]">
                  Quick Provider Setup (Auto-Configures Base URL & Endpoint)
                </label>
                <span className="text-[10px] text-[#94A3B8]">
                  اختر مزوداً معروفاً لملء الإعدادات تلقائياً
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {[
                  {
                    label: 'AuraFFX (DevYasinX)',
                    name: 'AuraFFX (DevYasinX) FF API',
                    baseUrl: 'https://auraffxserverinfocheckerapi.onrender.com',
                    endpoint: '/api/player',
                    httpMethod: 'GET' as ApiHttpMethod,
                    authType: 'none' as ApiAuthType,
                    regionParam: '',
                    regions: ['AUTO', 'IND', 'BD', 'ME', 'BR', 'SG', 'ID', 'TH', 'EU'] as ApiRegionCode[],
                  },
                  {
                    label: 'NFTOKEN',
                    name: 'NFTOKEN API',
                    baseUrl: 'https://api2.nftoken.info',
                    endpoint: '/player-info',
                    httpMethod: 'GET' as ApiHttpMethod,
                    authType: 'none' as ApiAuthType,
                    regionParam: 'region',
                    regions: ['AUTO', 'IND', 'BD'] as ApiRegionCode[],
                  },
                  {
                    label: 'mobileVerso',
                    name: 'mobileVerso',
                    baseUrl: 'https://mobileverso.com.br',
                    endpoint: '/en/freefire/player/{uid}',
                    httpMethod: 'GET' as ApiHttpMethod,
                    authType: 'none' as ApiAuthType,
                    regionParam: '',
                    regions: ['AUTO', 'BR', 'ME', 'IND', 'EU', 'SG', 'ID', 'TH'] as ApiRegionCode[],
                  },
                  {
                    label: 'Supplementary (NexFF)',
                    name: 'Supplementary Provider',
                    baseUrl: 'https://nexff.vercel.app',
                    endpoint: '/api/freefire/get',
                    httpMethod: 'GET' as ApiHttpMethod,
                    authType: 'none' as ApiAuthType,
                    regionParam: 'region',
                    regions: ['AUTO', 'ME', 'IND', 'BD', 'BR', 'SG', 'ID', 'TH', 'EU'] as ApiRegionCode[],
                  },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      setEditorDraft({
                        ...editorDraft,
                        name: preset.name,
                        baseUrl: preset.baseUrl,
                        endpoint: preset.endpoint,
                        httpMethod: preset.httpMethod,
                        authType: preset.authType,
                        regionParam: preset.regionParam,
                        supportedRegions: preset.regions,
                        timeoutMs: 8000,
                      })
                    }
                    className="rounded-lg border border-white/15 bg-[#0E1326] px-2.5 py-1.5 text-[11px] font-semibold text-[#F8FAFC] hover:border-[#00E5FF]/60 hover:text-[#00E5FF] cursor-pointer transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Core Connection Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-[#94A3B8] mb-1">Provider Name *</label>
              <input
                type="text"
                required
                value={editorDraft.name}
                onChange={(e) => setEditorDraft({ ...editorDraft, name: e.target.value })}
                placeholder="e.g. Primary FF Node"
                className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-[#F8FAFC]"
              />
            </div>

            <div>
              <label className="block text-[#94A3B8] mb-1">API Base URL (HTTPS) *</label>
              <input
                type="url"
                required
                value={editorDraft.baseUrl}
                onChange={(e) => setEditorDraft({ ...editorDraft, baseUrl: e.target.value })}
                placeholder="https://api.example.com"
                className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#E2E8F0]"
              />
            </div>

            <div>
              <label className="block text-[#94A3B8] mb-1">API Endpoint *</label>
              <input
                type="text"
                required
                value={editorDraft.endpoint}
                onChange={(e) => setEditorDraft({ ...editorDraft, endpoint: e.target.value })}
                placeholder="/player-info"
                className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
              />
            </div>

            <div>
              <label className="block text-[#94A3B8] mb-1">HTTP Method</label>
              <select
                value={editorDraft.httpMethod}
                onChange={(e) =>
                  setEditorDraft({
                    ...editorDraft,
                    httpMethod: e.target.value as ApiHttpMethod,
                  })
                }
                className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-[#F8FAFC]"
              >
                <option value="GET">GET</option>
                <option value="POST">POST (JSON Body)</option>
              </select>
            </div>

            <div>
              <label className="block text-[#94A3B8] mb-1">Authentication Type</label>
              <select
                value={editorDraft.authType}
                onChange={(e) => {
                  const nextAuth = e.target.value as ApiAuthType;
                  setEditorDraft({
                    ...editorDraft,
                    authType: nextAuth,
                    authParamName:
                      nextAuth === 'query'
                        ? editorDraft.authParamName || 'apikey'
                        : nextAuth === 'header'
                        ? editorDraft.authParamName || 'X-API-Key'
                        : editorDraft.authParamName,
                  });
                }}
                className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-[#F8FAFC]"
              >
                <option value="none">None (Keyless)</option>
                <option value="bearer">Bearer Token (Authorization Header)</option>
                <option value="header">Custom Header (e.g. X-API-Key)</option>
                <option value="query">Query Parameter (e.g. ?apikey=...)</option>
              </select>
            </div>

            {(editorDraft.authType === 'header' || editorDraft.authType === 'query') && (
              <div>
                <label className="block text-[#94A3B8] mb-1">
                  {editorDraft.authType === 'header'
                    ? 'Auth Header Name'
                    : 'Auth Query Param Name'}
                </label>
                <input
                  type="text"
                  value={editorDraft.authParamName}
                  onChange={(e) =>
                    setEditorDraft({ ...editorDraft, authParamName: e.target.value })
                  }
                  placeholder={editorDraft.authType === 'header' ? 'X-API-Key' : 'apikey'}
                  className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
                />
              </div>
            )}

            <div className="sm:col-span-2 lg:col-span-2">
              <label className="block text-[#94A3B8] mb-1">
                API Key Env Variable Name (Server <code className="text-[#00E5FF]">process.env</code> Only)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  disabled={editorDraft.authType === 'none'}
                  value={editorDraft.apiKeyEnvVar}
                  onChange={(e) =>
                    setEditorDraft({
                      ...editorDraft,
                      apiKeyEnvVar: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''),
                    })
                  }
                  placeholder={
                    editorDraft.authType === 'none'
                      ? 'Authentication set to None'
                      : 'e.g. CUSTOM_FF_API_KEY'
                  }
                  className="w-full sm:w-auto sm:flex-1 sm:min-w-[200px] min-w-0 rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC] disabled:opacity-50 min-h-[40px]"
                />
                {editorDraft.authType !== 'none' && editorDraft.apiKeyEnvVar && (
                  <span
                    className={`rounded-lg border px-2.5 py-1.5 text-[10px] font-bold ${
                      editorDraft.envKeyConfigured
                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                        : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                    }`}
                  >
                    {editorDraft.envKeyConfigured ? 'Configured on Server' : 'Not Set in Env'}
                  </span>
                )}
              </div>
              <p className="mt-1 text-[10px] text-[#94A3B8]">
                لا تُخزّن أو تُعرض المفاتيح السرية في الواجهة؛ يُقرأ المفتاح مباشرة من متغير البيئة على الخادم.
              </p>
            </div>

            <div>
              <label className="block text-[#94A3B8] mb-1">Provider Status</label>
              <select
                value={editorDraft.status}
                onChange={(e) =>
                  setEditorDraft({
                    ...editorDraft,
                    status: e.target.value as ApiProviderStatus,
                  })
                }
                className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-[#F8FAFC]"
              >
                <option value="active">Active (Enabled)</option>
                <option value="disabled">Disabled</option>
              </select>
            </div>
          </div>

          {/* Timing & Regions */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[#94A3B8] mb-1">Timeout (ms · Max 8000)</label>
              <input
                type="number"
                min={1500}
                max={8000}
                value={editorDraft.timeoutMs}
                onChange={(e) =>
                  setEditorDraft({
                    ...editorDraft,
                    timeoutMs: Math.min(8000, Number(e.target.value) || 8000),
                  })
                }
                className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
              />
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Cache TTL (sec)</label>
              <input
                type="number"
                min={0}
                max={3600}
                value={editorDraft.cacheTtlSeconds}
                onChange={(e) =>
                  setEditorDraft({
                    ...editorDraft,
                    cacheTtlSeconds: Number(e.target.value) || 0,
                  })
                }
                className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
              />
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Rate Limit / Min</label>
              <input
                type="number"
                min={1}
                max={300}
                value={editorDraft.rateLimitPerMinute}
                onChange={(e) =>
                  setEditorDraft({
                    ...editorDraft,
                    rateLimitPerMinute: Number(e.target.value) || 30,
                  })
                }
                className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
              />
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Probe Test UID</label>
              <input
                type="text"
                value={editorDraft.testUid}
                onChange={(e) =>
                  setEditorDraft({
                    ...editorDraft,
                    testUid: e.target.value.replace(/\D/g, '').slice(0, 12),
                  })
                }
                placeholder="338277714"
                className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[#94A3B8] mb-1.5">Supported Regions</label>
            <div className="flex flex-wrap gap-2">
              {REGION_OPTIONS.map((r) => {
                const checked = editorDraft.supportedRegions.includes(r.code);
                return (
                  <button
                    key={r.code}
                    type="button"
                    onClick={() => toggleRegionInDraft(r.code)}
                    className={`rounded-lg border px-2.5 py-1 font-mono-tabular text-[11px] cursor-pointer ${
                      checked
                        ? 'border-[#00E5FF]/60 bg-[#00E5FF]/15 text-[#00E5FF] font-bold'
                        : 'border-white/10 bg-[#080B16] text-[#94A3B8]'
                    }`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Request Parameters & Headers */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-lg border border-white/10 bg-[#080B16] p-3.5 space-y-3">
              <div className="font-bold text-[#F8FAFC]">Request Parameters</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[#94A3B8] mb-1">UID Param Name</label>
                  <input
                    type="text"
                    value={editorDraft.uidParam}
                    onChange={(e) =>
                      setEditorDraft({ ...editorDraft, uidParam: e.target.value })
                    }
                    placeholder="uid"
                    className="w-full rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1.5 font-mono-tabular text-[#F8FAFC]"
                  />
                </div>
                <div>
                  <label className="block text-[#94A3B8] mb-1">Region Param Name</label>
                  <input
                    type="text"
                    value={editorDraft.regionParam}
                    onChange={(e) =>
                      setEditorDraft({ ...editorDraft, regionParam: e.target.value })
                    }
                    placeholder="region (optional)"
                    className="w-full rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1.5 font-mono-tabular text-[#F8FAFC]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[#94A3B8] mb-1">
                  Extra Parameters (JSON Object)
                </label>
                <textarea
                  rows={3}
                  value={editorDraft.extraParamsJson}
                  onChange={(e) =>
                    setEditorDraft({ ...editorDraft, extraParamsJson: e.target.value })
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#0E1326] p-2 font-mono-tabular text-[11px] text-[#F8FAFC]"
                />
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-[#080B16] p-3.5 space-y-3">
              <div className="font-bold text-[#F8FAFC]">Custom HTTP Headers (JSON)</div>
              <p className="text-[10px] text-[#94A3B8]">
                لا تضع المفاتيح السرية هنا؛ استخدم حقل API Key + Authentication Type أعلاه لضمان تشفيرها.
              </p>
              <textarea
                rows={5}
                value={editorDraft.headersJson}
                onChange={(e) =>
                  setEditorDraft({ ...editorDraft, headersJson: e.target.value })
                }
                className="w-full rounded-lg border border-white/10 bg-[#0E1326] p-2 font-mono-tabular text-[11px] text-[#F8FAFC]"
              />
            </div>
          </div>

          {/* Response JSON Mapping */}
          <div className="rounded-lg border border-white/10 bg-[#080B16] p-3.5 space-y-3">
            <div>
              <div className="font-bold text-[#F8FAFC]">Response Mapping (Dot-Paths)</div>
              <p className="text-[10px] text-[#94A3B8]">
                حدد مسارات JSON المرجعة من المزود (مثل basicInfo.nickname أو data.player.name). حقل Nickname إلزامي للتحقق.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {(
                [
                  ['rootDataPath', 'Root Data Path (optional)'],
                  ['nicknamePath', 'Nickname Path *'],
                  ['uidPath', 'UID Path'],
                  ['levelPath', 'Level Path'],
                  ['likesPath', 'Likes Path'],
                  ['regionPath', 'Account Region Path'],
                  ['rankPath', 'BR Rank Path'],
                  ['csRankPath', 'CS Rank Path'],
                  ['guildNamePath', 'Guild Name Path'],
                  ['banStatusPath', 'Ban Status Path'],
                  ['avatarUrlPath', 'Avatar URL Path'],
                  ['bannerUrlPath', 'Banner URL Path'],
                ] as const
              ).map(([field, label]) => (
                <div key={field}>
                  <label className="block text-[#94A3B8] mb-1 text-[10px]">{label}</label>
                  <input
                    type="text"
                    required={field === 'nicknamePath'}
                    value={editorDraft.responseMapping[field] || ''}
                    onChange={(e) =>
                      setEditorDraft({
                        ...editorDraft,
                        responseMapping: {
                          ...editorDraft.responseMapping,
                          [field]: e.target.value,
                        },
                      })
                    }
                    className="w-full rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1.5 font-mono-tabular text-[11px] text-[#F8FAFC]"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={busyAction === 'save-draft'}
                className="rounded-xl bg-[#00E5FF] px-5 py-2.5 font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-60 cursor-pointer"
              >
                {busyAction === 'save-draft'
                  ? 'Saving...'
                  : editorDraft.id
                  ? 'Save Provider Changes'
                  : 'Create API Provider'}
              </button>
              {editorDraft.id && (
                <button
                  type="button"
                  disabled={busyAction === `test:${editorDraft.id}`}
                  onClick={() =>
                    void handleTestProvider(
                      editorDraft.id!,
                      editorDraft.name || 'Draft',
                      editorDraft
                    )
                  }
                  className="rounded-xl bg-[#E2E8F0] px-4 py-2.5 font-bold text-[#080B16] hover:bg-[#FFFDF9] disabled:opacity-60 cursor-pointer"
                >
                  {busyAction === `test:${editorDraft.id}`
                    ? 'Testing Draft...'
                    : 'Test Draft Connection'}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setEditorDraft(null)}
              className="rounded-xl border border-white/10 px-4 py-2 text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Search, Filter & Sort Toolbar */}
      <div className="rounded-xl border border-white/10 bg-[#0E1326] p-3 flex flex-wrap items-center gap-2.5 text-xs">
        <input
          type="text"
          value={providerSearch}
          onChange={(e) => setProviderSearch(e.target.value)}
          placeholder="Search provider name or endpoint..."
          className="flex-1 min-w-[180px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-1.5 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#00E5FF] focus:outline-none"
        />
        <select
          value={providerFilter}
          onChange={(e) => setProviderFilter(e.target.value as 'all' | 'working' | 'down' | 'disabled')}
          className="rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 text-xs text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
        >
          <option value="all">All Status</option>
          <option value="working">Working Only</option>
          <option value="down">Down / Error</option>
          <option value="disabled">Admin Disabled</option>
        </select>
        <select
          value={providerSort}
          onChange={(e) => setProviderSort(e.target.value as 'priority' | 'latency' | 'name')}
          className="rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 text-xs text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
        >
          <option value="priority">Sort: Priority</option>
          <option value="latency">Sort: Latency</option>
          <option value="name">Sort: Name</option>
        </select>
      </div>

      {/* Providers List */}
      <div className="space-y-3">
        {(() => {
          const isFilteredOrCustomSort =
            Boolean(providerSearch.trim()) ||
            providerFilter !== 'all' ||
            providerSort !== 'priority';
          const visibleProviders = (manager?.providers || [])
            .filter((p) => {
              const q = providerSearch.trim().toLowerCase();
              if (
                q &&
                !p.name.toLowerCase().includes(q) &&
                !p.baseUrl.toLowerCase().includes(q) &&
                !(p.endpoint || '').toLowerCase().includes(q)
              ) {
                return false;
              }
              if (providerFilter === 'working') return p.status === 'active' && p.lastStatus === 'ok';
              if (providerFilter === 'down') {
                return p.status === 'active' && (p.lastStatus === 'error' || p.lastStatus === 'degraded' || p.circuitState === 'open');
              }
              if (providerFilter === 'disabled') return p.status === 'disabled' || !p.enabled;
              return true;
            })
            .slice()
            .sort((a, b) => {
              if (providerSort === 'latency') {
                return (a.avgLatencyMs || 999999) - (b.avgLatencyMs || 999999);
              }
              if (providerSort === 'name') {
                return a.name.localeCompare(b.name);
              }
              return (a.priority ?? 99) - (b.priority ?? 99);
            });

          if (visibleProviders.length === 0) {
            return (
              <div className="rounded-xl border border-white/10 bg-[#0E1326] p-6 text-center space-y-2.5 text-xs text-[#94A3B8]">
                <p>No providers match your current search or filter.</p>
                <button
                  type="button"
                  onClick={() => {
                    setProviderSearch('');
                    setProviderFilter('all');
                    setProviderSort('priority');
                  }}
                  className="rounded-lg border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-3 py-1.5 font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20 cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            );
          }

          return visibleProviders.map((prov, index, allProvs) => {
          const isActive = prov.id === manager?.activeProviderId;
          const isFallback = prov.id === manager?.fallbackProviderId;
          const canActivate =
            !isActive && prov.status === 'active' && prov.lastStatus === 'ok';
          const canSetFallback =
            !isActive && !isFallback && prov.status === 'active' && prov.lastStatus === 'ok';
          const badge = resolveHealthBadge(prov);
          const isCircuitOpen =
            prov.circuitState === 'open' || prov.circuitState === 'half_open';
          const lastFailureEntry = (manager?.failureLogs || []).find(
            (entry) => entry.providerId === prov.id
          );

          return (
            <div
              key={prov.id}
              className={`rounded-xl border p-4 space-y-3 transition-colors ${
                isActive
                  ? 'border-[#00E5FF]/45 bg-[#0E1326]'
                  : isFallback
                  ? 'border-[#E2E8F0]/35 bg-[#0E1326]'
                  : 'border-white/10 bg-[#0E1326]'
              }`}
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 font-mono-tabular">
                    <span className="rounded border border-white/15 bg-[#080B16] px-1.5 py-0.5 text-[10px] font-bold text-[#94A3B8]">
                      #{prov.priority ?? index + 1}
                    </span>
                    <span className="font-display text-sm font-bold text-[#F8FAFC]">
                      {prov.name}
                    </span>
                    <span className="text-[10px] text-[#94A3B8]">
                      ·{' '}
                      {prov.providerType === 'nftoken'
                        ? 'NFTOKEN Native'
                        : prov.providerType === 'mobileverso'
                        ? 'mobileVerso Native'
                        : prov.providerType === 'supplementary'
                        ? 'Supplementary (NexFF)'
                        : 'Custom REST'}
                    </span>
                    <span
                      className={`rounded border px-2 py-0.5 text-[10px] font-bold ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                    {isActive && (
                      <span className="rounded bg-[#00E5FF]/15 px-2 py-0.5 text-[10px] font-bold text-[#00E5FF]">
                        PRIMARY
                      </span>
                    )}
                    {isFallback && (
                      <span className="rounded bg-[#E2E8F0]/15 px-2 py-0.5 text-[10px] font-bold text-[#E2E8F0]">
                        FALLBACK
                      </span>
                    )}
                    {isCircuitOpen && (
                      <span className="rounded border border-amber-400/45 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                        {prov.circuitState === 'open' ? 'CIRCUIT OPEN' : 'HALF-OPEN'}
                        {prov.consecutiveFailures ? ` (${prov.consecutiveFailures} fails)` : ''}
                      </span>
                    )}
                    {typeof prov.qualityScore === 'number' && (
                      <span
                        title={
                          prov.qualityBreakdown
                            ? `Reliability ${prov.qualityBreakdown.reliability}/35 · Data ${prov.qualityBreakdown.dataAccuracy}/25 · Latency ${prov.qualityBreakdown.latency}/15 · Stability ${prov.qualityBreakdown.stability}/15 · Regions ${prov.qualityBreakdown.regionCoverage}/10`
                            : 'Quality Score (informational only)'
                        }
                        className={`rounded border px-2 py-0.5 text-[10px] font-bold ${
                          prov.qualityScore >= 75
                            ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300'
                            : prov.qualityScore >= 45
                            ? 'border-amber-400/40 bg-amber-500/10 text-amber-200'
                            : 'border-red-400/40 bg-red-500/10 text-red-300'
                        }`}
                      >
                        Q: {prov.qualityScore}/100
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-tabular text-[11px] text-[#94A3B8]">
                    <span className="text-[#E2E8F0] break-all min-w-0">
                      {prov.httpMethod} {prov.baseUrl}
                      {prov.endpoint || ''}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <KeyRound className="h-3 w-3" />
                      {prov.authType === 'none'
                        ? 'Auth: None (Keyless)'
                        : `Auth: ${prov.authType.toUpperCase()} · ${
                            prov.apiKeyEnvVar
                              ? `Env: ${prov.apiKeyEnvVar} (${prov.envKeyConfigured ? 'Set' : 'Missing'})`
                              : prov.hasApiKey
                              ? 'Server Secret Configured'
                              : 'Missing Env Var'
                          }`}
                    </span>
                    <span>Regions: {prov.supportedRegions.join(', ')}</span>
                    <span>Timeout: {prov.timeoutMs}ms</span>
                    <span>Rate: {prov.rateLimitPerMinute}/min</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-tabular text-[11px]">
                    <span className="text-[#E2E8F0]">
                      Latency: <strong>{prov.lastLatencyMs ?? '—'}ms</strong> (Avg {prov.avgLatencyMs ?? 0}ms)
                    </span>
                    <span className="text-emerald-300">
                      OK: <strong>{prov.successCount ?? 0}</strong>
                    </span>
                    <span className="text-red-300">
                      Failed: <strong>{prov.failedCount ?? 0}</strong>
                    </span>
                    <span className="text-[#00E5FF]">
                      Success Rate: <strong>
                        {typeof prov.successRate === 'number'
                          ? `${prov.successRate}%`
                          : (prov.successCount || 0) + (prov.failedCount || 0) > 0
                          ? `${Math.round(((prov.successCount || 0) / ((prov.successCount || 0) + (prov.failedCount || 0))) * 100)}%`
                          : '—'}
                      </strong>
                    </span>
                    {prov.lastHttpStatus ? (
                      <span className="text-[#94A3B8]">HTTP: {prov.lastHttpStatus}</span>
                    ) : null}
                    <span className="text-[#64748B]">
                      Last Check:{' '}
                      {prov.lastTestedAt
                        ? prov.lastTestedAt.slice(0, 19).replace('T', ' ')
                        : 'Never'}
                    </span>
                    <span className="text-emerald-300/90">
                      Last Success:{' '}
                      {prov.lastSuccessAt
                        ? prov.lastSuccessAt.slice(0, 19).replace('T', ' ')
                        : 'Never'}
                    </span>
                    <span className="text-red-300/90">
                      Last Failure:{' '}
                      {lastFailureEntry?.timestamp
                        ? lastFailureEntry.timestamp.slice(0, 19).replace('T', ' ')
                        : prov.lastError && prov.lastTestedAt
                        ? prov.lastTestedAt.slice(0, 19).replace('T', ' ')
                        : 'None'}
                    </span>
                  </div>

                  {isCircuitOpen && prov.circuitCooldownUntil && (
                    <div className="text-[11px] font-mono-tabular text-amber-200">
                      Cooldown until {prov.circuitCooldownUntil.slice(11, 19)} UTC
                    </div>
                  )}

                  {(prov.lastError || lastFailureEntry?.errorMessage) && (
                    <div className="rounded-lg border border-red-400/25 bg-red-500/10 px-2.5 py-1.5 text-[11px] font-mono-tabular text-red-200 break-words">
                      Last Error: {prov.lastError || lastFailureEntry?.errorMessage}
                    </div>
                  )}
                </div>

                {/* Action Controls */}
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <div className="inline-flex items-center rounded-lg border border-white/10 bg-[#080B16] overflow-hidden">
                    <button
                      type="button"
                      disabled={
                        isFilteredOrCustomSort ||
                        index === 0 ||
                        busyAction === `priority:${prov.id}` ||
                        Boolean(testingAllProgress)
                      }
                      onClick={() => void handleMovePriority(prov.id, 'up')}
                      title={isFilteredOrCustomSort ? 'Clear filter & sort by Priority to reorder' : 'Move priority up'}
                      aria-label={`Move ${prov.name} priority up`}
                      className="px-2 py-1.5 text-[#94A3B8] hover:text-[#00E5FF] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={
                        isFilteredOrCustomSort ||
                        index === allProvs.length - 1 ||
                        busyAction === `priority:${prov.id}` ||
                        Boolean(testingAllProgress)
                      }
                      onClick={() => void handleMovePriority(prov.id, 'down')}
                      title={isFilteredOrCustomSort ? 'Clear filter & sort by Priority to reorder' : 'Move priority down'}
                      aria-label={`Move ${prov.name} priority down`}
                      className="px-2 py-1.5 text-[#94A3B8] hover:text-[#00E5FF] disabled:opacity-30 border-s border-white/10 cursor-pointer"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={busyAction === `test:${prov.id}` || Boolean(testingAllProgress)}
                    onClick={() => void handleTestProvider(prov.id, prov.name)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#E2E8F0] px-3 py-1.5 font-bold text-[#080B16] hover:bg-[#FFFDF9] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {busyAction === `test:${prov.id}` ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Activity className="h-3.5 w-3.5" />
                    )}
                    <span>Test Provider</span>
                  </button>

                  {isCircuitOpen && (
                    <button
                      type="button"
                      disabled={busyAction === `circuit:${prov.id}`}
                      onClick={() => void handleResetCircuit(prov)}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/10 px-2.5 py-1.5 font-semibold text-amber-200 hover:bg-amber-500/20 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reset Circuit</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setEditorDraft(draftFromProvider(prov))}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 text-[#F8FAFC] hover:bg-white/5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Edit3 className="h-3 w-3" />
                    <span>Edit</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyAction === `duplicate:${prov.id}`}
                    onClick={() => void handleDuplicateProvider(prov)}
                    aria-label={`Duplicate ${prov.name}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-1.5 text-[#CBD5E1] hover:border-[#00E5FF]/50 hover:text-white disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {busyAction === `duplicate:${prov.id}` ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    <span>Duplicate</span>
                  </button>

                  {!isActive && (
                    <button
                      type="button"
                      disabled={!canActivate || busyAction === `activate:${prov.id}`}
                      title={
                        canActivate
                          ? 'Set this provider as Primary immediately'
                          : 'Run & pass Test Provider while enabled first'
                      }
                      onClick={() => void handleActivateProvider(prov)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#00E5FF] px-3 py-1.5 font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Zap className="h-3 w-3" />
                      <span>Set as Primary</span>
                    </button>
                  )}

                  {!isActive && (
                    <button
                      type="button"
                      disabled={!canSetFallback || busyAction === 'fallback'}
                      title={
                        canSetFallback
                          ? 'Set as automatic Fallback Provider'
                          : 'Test Provider must pass before assigning fallback'
                      }
                      onClick={() => void handleSetFallback(prov.id)}
                      className="rounded-lg border border-[#E2E8F0]/35 px-2.5 py-1.5 text-[#E2E8F0] hover:bg-[#E2E8F0]/10 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Set Fallback
                    </button>
                  )}

                  {!isActive && (
                    <button
                      type="button"
                      disabled={busyAction === `status:${prov.id}`}
                      onClick={() => void handleToggleStatus(prov)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Power className="h-3 w-3" />
                      <span>{prov.status === 'active' ? 'Disable' : 'Enable'}</span>
                    </button>
                  )}

                  {!isActive && (manager?.providers.length || 0) > 1 && (
                    <button
                      type="button"
                      disabled={busyAction === `delete:${prov.id}`}
                      onClick={() => setConfirmDeleteTarget(prov)}
                      aria-label={`Delete ${prov.name}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-400/35 px-2.5 py-1.5 text-red-300 hover:bg-red-500/10 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {busyAction === `delete:${prov.id}` ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Trash2 className="h-3 w-3" />
                      )}
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
          });
        })()}
      </div>

      {/* Inline Test Account Tool for any configured provider */}
      <form
        onSubmit={(e) => void handleRunAccountTest(e)}
        className="rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4"
      >
        <div>
          <h4 className="font-display text-sm font-bold text-[#F8FAFC]">
            Test Account Lookup (تجربة فحص UID على أي مزود)
          </h4>
          <p className="mt-0.5 text-[11px] text-[#94A3B8]">
            اختر أي مزود لمعاينة استجابة JSON الفعلية والحقول المحوّلة قبل التبديل.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <select
            value={selectedTestProviderId}
            onChange={(e) => setSelectedTestProviderId(e.target.value)}
            className="rounded-xl border border-white/10 bg-[#080B16] px-3 py-2.5 text-xs text-[#F8FAFC]"
          >
            {(manager?.providers || []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} {p.id === manager?.activeProviderId ? '(Active)' : ''}
              </option>
            ))}
          </select>

          <input
            type="text"
            required
            value={accountTestUid}
            onChange={(e) =>
              setAccountTestUid(e.target.value.replace(/\D/g, '').slice(0, 12))
            }
            placeholder="Player UID (e.g. 338277714)"
            className="rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2.5 text-xs font-mono-tabular text-[#F8FAFC]"
          />

          <select
            value={accountTestRegion}
            onChange={(e) => setAccountTestRegion(e.target.value as ApiRegionCode)}
            className="rounded-xl border border-white/10 bg-[#080B16] px-3 py-2.5 text-xs text-[#F8FAFC]"
          >
            {(
              manager?.providers.find((p) => p.id === selectedTestProviderId)
                ?.supportedRegions || ['AUTO', 'IND', 'BD']
            ).map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <button
            type="submit"
            disabled={accountTestLoading}
            className="rounded-xl bg-[#00E5FF] py-2.5 px-4 text-xs font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-60 cursor-pointer"
          >
            {accountTestLoading ? 'Testing...' : 'Test Account'}
          </button>
        </div>

        {accountTestMeta && (
          <div className="text-[11px] font-mono-tabular text-[#94A3B8] flex flex-wrap gap-4">
            <span>HTTP Status: {accountTestMeta.httpStatus}</span>
            <span>Content-Type: {accountTestMeta.contentType}</span>
            <span>Latency: {accountTestMeta.latencyMs}ms</span>
          </div>
        )}

        {accountTestError && (
          <div className="rounded-lg border border-red-400/35 bg-red-500/10 px-3.5 py-2.5 text-red-200 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-300" />
            <span>{accountTestError}</span>
          </div>
        )}

        {accountTestProfile && (
          <div className="rounded-xl border border-[#00E5FF]/35 bg-[#080B16] overflow-hidden">
            <div className="relative h-24 w-full overflow-hidden border-b border-white/10 bg-[#0E1326]">
              <img
                src={
                  accountTestProfile.bannerUrl && !bannerImgErr
                    ? apiUrl(accountTestProfile.bannerUrl)
                    : '/assets/freefire/ff_hero_bg.jpg'
                }
                alt={`${accountTestProfile.nickname} banner`}
                referrerPolicy="no-referrer"
                onError={() => setBannerImgErr(true)}
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#080B16] via-transparent to-transparent" />
              <div className="absolute bottom-2 left-3 right-3 truncate font-display text-sm font-bold text-[#F8FAFC]">
                {accountTestProfile.nickname} · {accountTestProfile.accountRegion || accountTestProfile.region}{' '}
                <span className="text-[11px] font-mono-tabular text-[#E2E8F0]">
                  ({accountTestProfile.providerName})
                </span>
              </div>
            </div>
            <div className="p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-tabular">
              <div>
                <span className="text-[#94A3B8] block">UID:</span>
                <strong className="text-[#F8FAFC]">{accountTestProfile.uid}</strong>
              </div>
              <div>
                <span className="text-[#94A3B8] block">Level:</span>
                <strong className="text-[#00E5FF]">
                  {accountTestProfile.level ? `Lv. ${accountTestProfile.level}` : 'N/A'}
                </strong>
              </div>
              <div>
                <span className="text-[#94A3B8] block">Likes:</span>
                <strong className="text-[#E2E8F0]">
                  {typeof accountTestProfile.likes === 'number'
                    ? accountTestProfile.likes.toLocaleString()
                    : 'N/A'}
                </strong>
              </div>
              <div>
                <span className="text-[#94A3B8] block">Guild / Ban:</span>
                <strong className="text-[#F8FAFC]">
                  {accountTestProfile.guildName || '—'} · {accountTestProfile.banStatus}
                </strong>
              </div>
            </div>
          </div>
        )}
      </form>

      {/* Structured Provider Failure Reports (Cursor-Paginated & Filterable) */}
      <div className="rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-300" />
            <h4 className="font-display text-sm font-bold text-[#F8FAFC]">
              Provider Failure Reports ({failureTotal ?? failureLogs.length})
            </h4>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={failuresLoading}
              onClick={() => void loadFailureLogs({ cursor: null, append: false })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#080B16] px-3 py-1.5 text-[11px] text-[#F8FAFC] hover:bg-white/5 cursor-pointer"
            >
              <Filter className="h-3 w-3" />
              <span>{failuresLoading ? 'Loading...' : 'Apply Filters'}</span>
            </button>
            {failureLogs.length > 0 && (
              <button
                type="button"
                disabled={busyAction === 'clear-failures'}
                onClick={() => void handleClearFailureLogs()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/35 px-3 py-1.5 text-[11px] text-red-300 hover:bg-red-500/10 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
                <span>Clear Logs</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <input
            type="text"
            value={failureSearch}
            onChange={(e) => {
              const next = e.target.value;
              setFailureSearch(next);
              void loadFailureLogs({ search: next, cursor: null, append: false });
            }}
            placeholder="Search path, message, provider..."
            className="rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-2 text-[11px] text-[#F8FAFC]"
          />

          <select
            aria-label="Filter failures by provider"
            value={failureFilterProvider}
            onChange={(e) => {
              const next = e.target.value;
              setFailureFilterProvider(next);
              void loadFailureLogs({ providerId: next, cursor: null, append: false });
            }}
            className="rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-2 text-[11px] text-[#F8FAFC]"
          >
            <option value="">All Providers</option>
            {(manager?.providers || []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter failures by status"
            value={failureFilterStatus}
            onChange={(e) => {
              const next = e.target.value;
              setFailureFilterStatus(next);
              void loadFailureLogs({ status: next, cursor: null, append: false });
            }}
            className="rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-2 text-[11px] text-[#F8FAFC]"
          >
            <option value="">All Statuses</option>
            <option value="auth_failed">Authentication Failed</option>
            <option value="timeout">Timeout</option>
            <option value="invalid_response">Invalid Response</option>
            <option value="server_error">Server Error</option>
            <option value="401">HTTP 401</option>
            <option value="403">HTTP 403</option>
            <option value="404">HTTP 404</option>
            <option value="429">HTTP 429</option>
            <option value="500">HTTP 500</option>
            <option value="502">HTTP 502</option>
            <option value="503">HTTP 503</option>
            <option value="504">HTTP 504</option>
          </select>

          <select
            aria-label="Filter failures by resolution"
            value={failureFilterResolved}
            onChange={(e) => {
              const next = e.target.value as 'all' | 'open' | 'resolved';
              setFailureFilterResolved(next);
              void loadFailureLogs({ resolved: next, cursor: null, append: false });
            }}
            className="rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-2 text-[11px] text-[#F8FAFC]"
          >
            <option value="all">All (Open & Resolved)</option>
            <option value="open">Open Only</option>
            <option value="resolved">Resolved (تم الحل)</option>
          </select>

          <input
            type="date"
            aria-label="Filter failures from date"
            value={failureFilterFrom}
            onChange={(e) => {
              const next = e.target.value;
              setFailureFilterFrom(next);
              void loadFailureLogs({ from: next, cursor: null, append: false });
            }}
            className="rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-2 text-[11px] font-mono-tabular text-[#F8FAFC]"
          />

          <input
            type="date"
            aria-label="Filter failures to date"
            value={failureFilterTo}
            onChange={(e) => {
              const next = e.target.value;
              setFailureFilterTo(next);
              void loadFailureLogs({ to: next, cursor: null, append: false });
            }}
            className="rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-2 text-[11px] font-mono-tabular text-[#F8FAFC]"
          />
        </div>

        <div className="space-y-2 max-h-96 overflow-y-auto font-mono-tabular">
          {failureLogs.length === 0 ? (
            <div className="rounded-lg border border-white/10 bg-[#080B16] px-3 py-3 text-[11px] text-[#94A3B8]">
              لا توجد تقارير أخطاء مطابقة للفلاتر الحالية.
            </div>
          ) : (
            failureLogs.map((entry) => {
              const hMeta =
                HEALTH_STATUS_META[entry.healthStatus] || HEALTH_STATUS_META.server_error;
              return (
                <div
                  key={entry.id}
                  className={`rounded-lg border px-3 py-2.5 space-y-1.5 text-[11px] ${
                    entry.resolved
                      ? 'border-emerald-400/25 bg-[#080B16]/70'
                      : 'border-white/10 bg-[#080B16]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#F8FAFC]">{entry.providerName}</span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${hMeta.className}`}
                      >
                        {hMeta.label}
                      </span>
                      <span className="text-red-300">HTTP {entry.httpStatus}</span>
                      <span className="text-[#94A3B8]">{entry.latencyMs}ms</span>
                      {entry.resolved ? (
                        <span className="rounded border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                          تم الحل (Resolved)
                        </span>
                      ) : (
                        <span className="rounded border border-amber-400/35 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                          Open
                        </span>
                      )}
                      {entry.usedFallback ? (
                        <span className="rounded border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#00E5FF]">
                          Fallback{entry.fallbackProviderName ? `: ${entry.fallbackProviderName}` : ' Used'}
                        </span>
                      ) : (
                        <span className="text-[10px] text-[#64748B]">No Fallback</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-[#64748B]">
                        {entry.timestamp.slice(0, 19).replace('T', ' ')}
                      </span>
                      <button
                        type="button"
                        disabled={resolvingFailureId === entry.id}
                        onClick={() => void handleToggleResolveFailure(entry)}
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                          entry.resolved
                            ? 'border-white/15 text-[#94A3B8] hover:text-[#F8FAFC]'
                            : 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                        }`}
                      >
                        {resolvingFailureId === entry.id
                          ? '...'
                          : entry.resolved
                          ? 'إعادة فتح'
                          : 'تم الحل'}
                      </button>
                    </div>
                  </div>
                  <div className="text-red-200 break-words">{entry.errorMessage}</div>
                  <div className="text-[10px] text-[#64748B] flex flex-wrap gap-3">
                    <span>Path: {entry.path || '/api/freefire/check-account'}</span>
                    <span>Source: {entry.source}</span>
                    {entry.region && <span>Region: {entry.region}</span>}
                    {entry.uidMasked && <span>UID: {entry.uidMasked}</span>}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {failureHasMore && failureNextCursor && (
          <div className="pt-1 flex justify-center">
            <button
              type="button"
              disabled={failuresLoading}
              onClick={() => void loadFailureLogs({ cursor: failureNextCursor, append: true })}
              className="rounded-xl border border-[#00E5FF]/40 bg-[#080B16] px-4 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/10 disabled:opacity-50 cursor-pointer"
            >
              {failuresLoading ? 'Loading...' : 'Load More (25)'}
            </button>
          </div>
        )}
      </div>

      {/* Provider Change Log History */}
      <div className="rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-3">
        <h4 className="font-display text-sm font-bold text-[#F8FAFC]">
          Provider Change & Failover Log ({manager?.changeLogs.length ?? 0})
        </h4>
        <div className="space-y-2 max-h-72 overflow-y-auto font-mono-tabular">
          {(manager?.changeLogs || []).length === 0 ? (
            <div className="text-[11px] text-[#94A3B8]">
              لا توجد تغييرات مسجلة بعد.
            </div>
          ) : (
            manager!.changeLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`font-bold ${
                        log.action === 'PROVIDER_ACTIVATED' ||
                        log.action === 'PROVIDER_CREATED' ||
                        log.action === 'PROVIDER_PRIORITY_UPDATED'
                          ? 'text-[#00E5FF]'
                          : log.action === 'PROVIDER_FAILOVER_USED' ||
                            log.action === 'PROVIDER_CIRCUIT_RESET'
                          ? 'text-amber-300'
                          : log.ok === false
                          ? 'text-red-400'
                          : 'text-[#E2E8F0]'
                      }`}
                    >
                      {log.action}
                    </span>
                    <span className="text-[#F8FAFC] font-semibold break-words">
                      {log.providerName}
                    </span>
                    <span className="text-[#64748B] break-all">by {log.actorEmail}</span>
                  </div>
                  <div className="text-[#94A3B8] break-words">{log.details}</div>
                </div>
                <div className="text-[10px] text-[#64748B] shrink-0">
                  {log.createdAt.slice(0, 19).replace('T', ' ')}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Delete Provider Confirmation Modal */}
      {confirmDeleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-ff-provider-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-red-400/35 bg-[#0E1326] p-5 space-y-4 shadow-2xl">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
              <div>
                <h4
                  id="delete-ff-provider-title"
                  className="font-display text-sm font-bold text-[#F8FAFC]"
                >
                  Confirm Provider Deletion
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-[#CBD5E1]">
                  Are you sure you want to permanently delete{' '}
                  <strong className="text-white">{confirmDeleteTarget.name}</strong> from the
                  database?
                  {manager?.fallbackProviderId === confirmDeleteTarget.id && (
                    <span className="mt-2 block text-amber-300">
                      This provider is currently assigned as the Fallback Provider. Deleting it
                      will clear the fallback slot automatically.
                    </span>
                  )}
                </p>
              </div>
            </div>
            {deleteModalError && (
              <div
                role="alert"
                className="rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-xs text-red-200"
              >
                {deleteModalError}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busyAction === `delete:${confirmDeleteTarget.id}`}
                onClick={() => {
                  setDeleteModalError(null);
                  setConfirmDeleteTarget(null);
                }}
                className="min-h-[40px] rounded-xl border border-white/15 px-4 py-2 text-xs text-[#CBD5E1] disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction === `delete:${confirmDeleteTarget.id}`}
                onClick={() =>
                  void handleDeleteProvider(confirmDeleteTarget.id, confirmDeleteTarget.name)
                }
                className="min-h-[40px] rounded-xl bg-red-500 px-4 py-2 text-xs font-bold text-white hover:bg-red-400 disabled:opacity-50 cursor-pointer"
              >
                {busyAction === `delete:${confirmDeleteTarget.id}`
                  ? 'Deleting...'
                  : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
