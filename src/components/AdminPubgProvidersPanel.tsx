import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Edit3,
  KeyRound,
  Loader2,
  Plus,
  Power,
  RefreshCw,
  Server,
  ShieldCheck,
  Trash2,
  XCircle,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import { formatAlgiersDateTime } from '../lib/dateTime.ts';
import type {
  ApiAuthType,
  ApiHttpMethod,
  ApiProviderStatus,
  PubgAccountProfile,
  PubgApiProviderPublicConfig,
  PubgProviderDiagnosticsResult,
  PubgProvidersOverview,
  PubgRegionCode,
  PubgResponseMapping,
} from '../types/krypton.ts';

interface AdminPubgProvidersPanelProps {
  authToken: string | null;
  onProviderChanged: () => void;
  onNotice: (msg: string) => void;
  onError: (msg: string | null) => void;
}

const PUBG_REGIONS: PubgRegionCode[] = [
  'AUTO',
  'GLOBAL',
  'ME',
  'EU',
  'NA',
  'ASIA',
  'KRJP',
  'TW',
  'VN',
];

const DEFAULT_PUBG_MAPPING_DRAFT: PubgResponseMapping = {
  rootDataPath: '',
  nicknamePath: 'nickname',
  playerIdPath: 'playerId',
  levelPath: 'level',
  rankPath: 'rank',
  rankingPointsPath: 'rankingPoints',
  regionPath: 'region',
  avatarUrlPath: 'avatarUrl',
  clanNamePath: 'clan.name',
  clanIdPath: 'clan.id',
  clanTagPath: 'clan.tag',
  clanLevelPath: 'clan.level',
  clanRolePath: 'clan.role',
  matchesPath: 'statistics.matches',
  winsPath: 'statistics.wins',
  top10Path: 'statistics.top10',
  killsPath: 'statistics.kills',
  kdRatioPath: 'statistics.kdRatio',
  winRatePath: 'statistics.winRate',
  headshotRatePath: 'statistics.headshotRate',
  avgDamagePath: 'statistics.avgDamage',
};

interface PubgProviderDraft {
  id: string | null;
  name: string;
  baseUrl: string;
  endpoint: string;
  apiKey: string;
  clearApiKey: boolean;
  hasExistingKey: boolean;
  existingKeyLast4: string | null;
  httpMethod: ApiHttpMethod;
  authType: ApiAuthType;
  authParamName: string;
  headersJson: string;
  uidParam: string;
  regionParam: string;
  extraParamsJson: string;
  responseMapping: PubgResponseMapping;
  timeoutMs: number;
  cacheTtlSeconds: number;
  rateLimitPerMinute: number;
  supportedRegions: PubgRegionCode[];
  status: ApiProviderStatus;
  testUid: string;
}

function emptyPubgDraft(): PubgProviderDraft {
  return {
    id: null,
    name: '',
    baseUrl: 'https://',
    endpoint: '/player',
    apiKey: '',
    clearApiKey: false,
    hasExistingKey: false,
    existingKeyLast4: null,
    httpMethod: 'GET',
    authType: 'header',
    authParamName: 'X-API-Key',
    headersJson: '{}',
    uidParam: 'uid',
    regionParam: 'region',
    extraParamsJson: '{}',
    responseMapping: { ...DEFAULT_PUBG_MAPPING_DRAFT },
    timeoutMs: 8000,
    cacheTtlSeconds: 300,
    rateLimitPerMinute: 30,
    supportedRegions: ['AUTO', 'GLOBAL', 'ME', 'EU', 'NA', 'ASIA'],
    status: 'active',
    testUid: '5123456789',
  };
}

function draftFromPubgProvider(p: PubgApiProviderPublicConfig): PubgProviderDraft {
  return {
    id: p.id,
    name: p.name,
    baseUrl: p.baseUrl,
    endpoint: p.endpoint || '/player',
    apiKey: '',
    clearApiKey: false,
    hasExistingKey: p.hasApiKey,
    existingKeyLast4: p.apiKeyLast4 || null,
    httpMethod: p.httpMethod || 'GET',
    authType: p.authType || 'none',
    authParamName:
      p.authParamName || (p.authType === 'query' ? 'apikey' : 'X-API-Key'),
    headersJson: JSON.stringify(p.headers || {}, null, 2),
    uidParam: p.requestParams?.uidParam || 'uid',
    regionParam: p.requestParams?.regionParam ?? 'region',
    extraParamsJson: JSON.stringify(p.requestParams?.extraParams || {}, null, 2),
    responseMapping: {
      ...DEFAULT_PUBG_MAPPING_DRAFT,
      ...(p.responseMapping || {}),
    },
    timeoutMs: p.timeoutMs || 8000,
    cacheTtlSeconds:
      typeof p.cacheTtlSeconds === 'number' ? p.cacheTtlSeconds : 300,
    rateLimitPerMinute: p.rateLimitPerMinute || 30,
    supportedRegions:
      Array.isArray(p.supportedRegions) && p.supportedRegions.length > 0
        ? p.supportedRegions
        : ['AUTO', 'GLOBAL'],
    status: p.status || (p.enabled ? 'active' : 'disabled'),
    testUid: p.testUid || '5123456789',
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

const MAPPING_FIELD_META: {
  key: keyof PubgResponseMapping;
  label: string;
  placeholder: string;
}[] = [
  { key: 'rootDataPath', label: 'Root Data Path (optional)', placeholder: 'data' },
  { key: 'nicknamePath', label: 'Nickname Path *', placeholder: 'nickname' },
  { key: 'playerIdPath', label: 'Player ID Path', placeholder: 'playerId' },
  { key: 'levelPath', label: 'Level Path', placeholder: 'level' },
  { key: 'rankPath', label: 'Rank / Tier Path', placeholder: 'rank' },
  { key: 'rankingPointsPath', label: 'Ranking Points Path', placeholder: 'rankingPoints' },
  { key: 'regionPath', label: 'Region Path', placeholder: 'region' },
  { key: 'avatarUrlPath', label: 'Avatar URL Path', placeholder: 'avatarUrl' },
  { key: 'clanNamePath', label: 'Clan Name Path', placeholder: 'clan.name' },
  { key: 'clanTagPath', label: 'Clan Tag Path', placeholder: 'clan.tag' },
  { key: 'clanIdPath', label: 'Clan ID Path', placeholder: 'clan.id' },
  { key: 'clanLevelPath', label: 'Clan Level Path', placeholder: 'clan.level' },
  { key: 'clanRolePath', label: 'Clan Role Path', placeholder: 'clan.role' },
  { key: 'matchesPath', label: 'Stats Matches Path', placeholder: 'statistics.matches' },
  { key: 'winsPath', label: 'Stats Wins Path', placeholder: 'statistics.wins' },
  { key: 'top10Path', label: 'Stats Top 10 Path', placeholder: 'statistics.top10' },
  { key: 'killsPath', label: 'Stats Kills Path', placeholder: 'statistics.kills' },
  { key: 'kdRatioPath', label: 'Stats K/D Ratio Path', placeholder: 'statistics.kdRatio' },
  { key: 'winRatePath', label: 'Stats Win Rate Path', placeholder: 'statistics.winRate' },
  { key: 'headshotRatePath', label: 'Stats Headshot % Path', placeholder: 'statistics.headshotRate' },
  { key: 'avgDamagePath', label: 'Stats Avg Damage Path', placeholder: 'statistics.avgDamage' },
];

export function AdminPubgProvidersPanel({
  authToken,
  onProviderChanged,
  onNotice,
  onError,
}: AdminPubgProvidersPanelProps) {
  const [manager, setManager] = useState<PubgProvidersOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [editorDraft, setEditorDraft] = useState<PubgProviderDraft | null>(null);
  const [confirmDeleteTarget, setConfirmDeleteTarget] =
    useState<PubgApiProviderPublicConfig | null>(null);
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
  const [diagResult, setDiagResult] = useState<PubgProviderDiagnosticsResult | null>(null);

  const [selectedTestProviderId, setSelectedTestProviderId] = useState('');
  const [accountTestUid, setAccountTestUid] = useState('5123456789');
  const [accountTestRegion, setAccountTestRegion] = useState<PubgRegionCode>('AUTO');
  const [accountTestLoading, setAccountTestLoading] = useState(false);
  const [accountTestProfile, setAccountTestProfile] =
    useState<PubgAccountProfile | null>(null);
  const [accountTestError, setAccountTestError] = useState<string | null>(null);
  const [accountTestMeta, setAccountTestMeta] = useState<{
    httpStatus: number;
    contentType: string;
    latencyMs: number;
  } | null>(null);

  const loadManager = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/admin/pubg-providers'), {
        cache: 'no-store',
        headers: getAuthHeaders(authToken),
        credentials: 'include',
      });
      const parsed = await readJsonSafe<{
        manager?: PubgProvidersOverview;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.manager) {
        onError(parsed.error || 'تعذّر تحميل مزودي PUBG API.');
        return;
      }
      setManager(parsed.data.manager);
      setSelectedTestProviderId((prev) =>
        prev && parsed.data!.manager!.providers.some((p) => p.id === prev)
          ? prev
          : parsed.data!.manager!.providers[0]?.id || ''
      );
    } finally {
      setLoading(false);
    }
  }, [authToken, onError]);

  useEffect(() => {
    void loadManager();
  }, [loadManager]);

  const buildPayloadFromDraft = (draft: PubgProviderDraft) => {
    const headers = parseRecordJson(draft.headersJson, 'Headers');
    const extraParams = parseRecordJson(draft.extraParamsJson, 'Extra Params');
    return {
      name: draft.name.trim(),
      baseUrl: draft.baseUrl.trim(),
      endpoint: draft.endpoint.trim() || '/',
      apiKey: draft.apiKey.trim() || undefined,
      clearApiKey: draft.clearApiKey || undefined,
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
        nicknamePath: draft.responseMapping.nicknamePath.trim() || 'nickname',
      },
      supportedRegions: draft.supportedRegions,
      timeoutMs: Math.min(30_000, Math.max(1500, Number(draft.timeoutMs) || 8000)),
      cacheTtlSeconds: Math.min(3600, Math.max(0, Number(draft.cacheTtlSeconds) || 0)),
      rateLimitPerMinute: Math.min(300, Math.max(1, Number(draft.rateLimitPerMinute) || 30)),
      status: draft.status,
      enabled: draft.status === 'active',
      testUid: /^\d{5,15}$/.test(draft.testUid.trim())
        ? draft.testUid.trim()
        : '5123456789',
    };
  };

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editorDraft) return;
    onError(null);
    let payload: ReturnType<typeof buildPayloadFromDraft>;
    try {
      payload = buildPayloadFromDraft(editorDraft);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Invalid JSON in Headers or Extra Params.');
      return;
    }

    setBusyAction('save-draft');
    try {
      const isCreate = !editorDraft.id;
      const endpoint = isCreate
        ? '/api/admin/pubg-providers'
        : `/api/admin/pubg-providers/${encodeURIComponent(editorDraft.id!)}`;
      const res = await fetch(apiUrl(endpoint), {
        method: isCreate ? 'POST' : 'PUT',
        cache: 'no-store',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const parsed = await readJsonSafe<{
        manager?: PubgProvidersOverview;
        provider?: PubgApiProviderPublicConfig;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.manager) {
        onError(parsed.error || 'تعذّر حفظ إعدادات مزود PUBG API.');
        return;
      }
      setManager(parsed.data.manager);
      setEditorDraft(null);
      if (parsed.data.provider?.id) {
        setSelectedTestProviderId(parsed.data.provider.id);
      }
      onProviderChanged();
      onNotice(
        isCreate
          ? `تمت إضافة مزود PUBG (${parsed.data.provider?.name}). شغّل اختبار الاتصال ثم قم بالتفعيل.`
          : `تم تحديث مزود PUBG (${parsed.data.provider?.name}) بنجاح.`
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleTestProvider = async (
    providerId: string,
    providerName: string,
    draftOverrides?: PubgProviderDraft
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
        apiUrl(`/api/admin/pubg-providers/${encodeURIComponent(providerId)}/test`),
        {
          method: 'POST',
          cache: 'no-store',
          headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
          credentials: 'include',
          body: JSON.stringify(body),
        }
      );
      const parsed = await readJsonSafe<{
        test?: PubgProviderDiagnosticsResult;
        manager?: PubgProvidersOverview;
        error?: string;
      }>(res);

      if (parsed.data?.manager) {
        setManager(parsed.data.manager);
      }
      if (parsed.data?.test) {
        setDiagProviderName(providerName);
        setDiagResult(parsed.data.test);
        if (parsed.data.test.ok) {
          onNotice(
            `نجح اختبار الاتصال بمزود PUBG ${providerName} (${parsed.data.test.latencyMs}ms).`
          );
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
    onError(null);
    setBusyAction('test-all');
    try {
      const res = await fetch(apiUrl('/api/admin/pubg-providers/test-all'), {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(authToken),
        },
        credentials: 'include',
        body: JSON.stringify({}),
      });
      const parsed = await readJsonSafe<{
        results?: Array<{ providerId: string; providerName: string; test: PubgProviderDiagnosticsResult }>;
        manager?: PubgProvidersOverview;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.manager) {
        onError(parsed.error || 'تعذّر اختبار جميع مزودي PUBG.');
        return;
      }
      setManager(parsed.data.manager);
      onProviderChanged();
      const passed = (parsed.data.results || []).filter((r) => r.test.ok).length;
      const total = (parsed.data.results || []).length;
      onNotice(`اكتمل اختبار جميع مزودي PUBG: ${passed}/${total} متصل بنجاح.`);
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleStatus = async (p: PubgApiProviderPublicConfig) => {
    const nextStatus: ApiProviderStatus = p.status === 'active' ? 'disabled' : 'active';
    onError(null);
    setBusyAction(`status:${p.id}`);
    try {
      const res = await fetch(
        apiUrl(`/api/admin/pubg-providers/${encodeURIComponent(p.id)}/status`),
        {
          method: 'POST',
          cache: 'no-store',
          headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
          credentials: 'include',
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      const parsed = await readJsonSafe<{
        manager?: PubgProvidersOverview;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.manager) {
        onError(parsed.error || 'تعذّر تغيير حالة مزود PUBG.');
        return;
      }
      setManager(parsed.data.manager);
      onProviderChanged();
      onNotice(
        nextStatus === 'disabled'
          ? `تم تعطيل مزود PUBG: ${p.name}.`
          : `تم تمكين مزود PUBG: ${p.name}.`
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteProvider = async (id: string, name: string) => {
    reportError(null);
    setConfirmDeleteTarget(null);
    setBusyAction(`delete:${id}`);
    try {
      const res = await fetch(
        apiUrl(`/api/admin/pubg-providers/${encodeURIComponent(id)}`),
        {
          method: 'DELETE',
          cache: 'no-store',
          headers: getAuthHeaders(authToken),
          credentials: 'include',
        }
      );
      const parsed = await readJsonSafe<{
        manager?: PubgProvidersOverview;
        error?: string;
      }>(res);
      if (!res.ok || !parsed.ok || !parsed.data?.manager) {
        reportError(
          parsed.data?.error ||
            parsed.error ||
            `تعذّر حذف مزود PUBG (${name}).`
        );
        return;
      }
      setManager(parsed.data.manager);
      onProviderChanged();
      reportNotice(`تم حذف مزود PUBG (${name}) من قاعدة البيانات بنجاح.`);
    } catch (err) {
      reportError(
        err instanceof Error ? err.message : 'تعذّر الاتصال بالخادم لحذف مزود PUBG.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunAccountTest = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = selectedTestProviderId || manager?.providers[0]?.id;
    if (!targetId) {
      setAccountTestError('أضف مزود PUBG أولاً لتشغيل اختبار الفحص.');
      return;
    }
    const cleanUid = accountTestUid.trim();
    if (!/^\d{5,15}$/.test(cleanUid)) {
      setAccountTestError('أدخل معرف PUBG Player ID صحيح (5 إلى 15 رقماً).');
      return;
    }
    setAccountTestLoading(true);
    setAccountTestError(null);
    setAccountTestProfile(null);
    setAccountTestMeta(null);

    try {
      const res = await fetch(
        apiUrl(`/api/admin/pubg-providers/${encodeURIComponent(targetId)}/test-account`),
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
        profile?: PubgAccountProfile;
        error?: string;
        httpStatus?: number;
        contentType?: string;
        latencyMs?: number;
      }>(res);

      setAccountTestMeta({
        httpStatus: parsed.data?.httpStatus ?? res.status,
        contentType: parsed.data?.contentType || 'unknown',
        latencyMs: parsed.data?.latencyMs ?? 0,
      });

      if (!res.ok || !parsed.data?.profile) {
        setAccountTestError(
          parsed.data?.error || parsed.error || 'فشل اختبار فحص حساب PUBG.'
        );
        return;
      }
      setAccountTestProfile(parsed.data.profile);
    } catch (err) {
      setAccountTestError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setAccountTestLoading(false);
    }
  };

  const toggleRegionInDraft = (code: PubgRegionCode) => {
    if (!editorDraft) return;
    const exists = editorDraft.supportedRegions.includes(code);
    const next = exists
      ? editorDraft.supportedRegions.filter((r) => r !== code)
      : [...editorDraft.supportedRegions, code];
    if (next.length === 0) return;
    setEditorDraft({ ...editorDraft, supportedRegions: next });
  };

  return (
    <div className="space-y-6 text-xs">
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

      {/* Header Bar */}
      <div className="rounded-xl border border-amber-400/25 bg-[#0E1326] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Crosshair className="h-4 w-4 text-amber-300" />
            <h2 className="font-display text-base font-bold text-[#F8FAFC]">
              PUBG API PROVIDERS
            </h2>
            <span className="rounded-md border border-amber-400/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-mono text-amber-300">
              ISOLATED FROM FREE FIRE
            </span>
          </div>
          <p className="text-[11px] text-[#94A3B8]">
            إدارة مزودي API لفحص حسابات PUBG Mobile (/pubg) بنظام التجميع المتوازي الذكي (Parallel Smart Aggregation) — جميع المزودين المفعّلين متساوون بدون مزود أساسي ثابت.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleTestAllProviders()}
            disabled={busyAction === 'test-all' || (manager?.providers || []).filter((p) => p.enabled && p.status === 'active').length === 0}
            className="min-h-[38px] rounded-lg border border-cyan-400/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:border-cyan-400 disabled:opacity-45 inline-flex items-center gap-1.5 cursor-pointer"
          >
            {busyAction === 'test-all' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Zap className="h-3.5 w-3.5" />
            )}
            <span>Test All Providers</span>
          </button>

          <button
            type="button"
            onClick={() => void loadManager()}
            disabled={loading}
            className="min-h-[38px] rounded-lg border border-white/10 bg-[#0E1326] px-3 py-1.5 text-xs text-[#E2E8F0] hover:border-amber-400/60 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => setEditorDraft(emptyPubgDraft())}
            className="min-h-[38px] rounded-lg bg-amber-400 px-3.5 py-1.5 text-xs font-bold text-[#080B16] hover:bg-amber-300 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add PUBG Provider</span>
          </button>
        </div>
      </div>

      {/* Parallel Aggregation Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-1">
          <div className="text-[11px] text-[#94A3B8]">Aggregation Mode</div>
          <div className="font-display text-sm font-bold text-[#F8FAFC]">
            Parallel Equal-Peer
          </div>
          <div className="text-[11px] font-mono-tabular text-amber-300">
            {(manager?.providers || []).filter((p) => p.enabled && p.status === 'active').length} Enabled Peers · No Primary
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-1">
          <div className="text-[11px] text-[#94A3B8]">Matched Results</div>
          <div className="font-mono-tabular text-xl font-bold text-emerald-300">
            {(manager?.providers || []).reduce((acc, p) => acc + (p.matchedCount || 0), 0)}
          </div>
          <div className="text-[11px] text-[#94A3B8]">
            {manager?.providers.length ?? 0} total providers · Isolated registry
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-1">
          <div className="text-[11px] text-[#94A3B8]">Key Encryption Status</div>
          <div className="flex items-center gap-1.5 font-mono-tabular text-sm font-bold text-[#00E5FF]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              {manager?.encryptionConfigured
                ? `Active (${manager.encryptionSource})`
                : 'Server Secret Active'}
            </span>
          </div>
          <div className="text-[11px] text-[#94A3B8]">
            Secret keys never returned to frontend
          </div>
        </div>
      </div>

      {/* Connection Test Diagnostics Banner */}
      {diagResult && (
        <div
          className={`rounded-xl border p-4 space-y-2 ${
            diagResult.ok
              ? 'border-[#00E5FF]/40 bg-[#00E5FF]/10'
              : 'border-red-400/40 bg-red-500/10'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-[#F8FAFC]">
              {diagResult.ok ? (
                <CheckCircle2 className="h-4 w-4 text-[#00E5FF]" />
              ) : (
                <XCircle className="h-4 w-4 text-red-400" />
              )}
              <span>
                Connection Test ({diagProviderName}): {diagResult.statusLabel}
              </span>
            </div>
            <div className="font-mono-tabular text-[11px] text-[#CBD5E1]">
              HTTP {diagResult.httpStatus ?? 0} · {diagResult.latencyMs}ms ·{' '}
              {diagResult.contentType}
            </div>
          </div>
          <p className="text-xs text-[#E2E8F0]">{diagResult.message}</p>
          {diagResult.diagnosticDetail && !diagResult.ok && (
            <div className="text-[11px] font-mono text-red-200 bg-black/30 rounded-lg p-2 break-all">
              {diagResult.diagnosticDetail}
            </div>
          )}
          {diagResult.sampleMappedFields && (
            <div className="text-[11px] font-mono-tabular text-[#CBD5E1] bg-black/30 rounded-lg p-2.5">
              Mapped Preview: Nickname=<strong>{diagResult.sampleMappedFields.nickname}</strong> ·
              PlayerID=<strong>{diagResult.sampleMappedFields.uid}</strong>
              {diagResult.sampleMappedFields.level !== undefined &&
                ` · Level=${diagResult.sampleMappedFields.level}`}
              {diagResult.sampleMappedFields.rank && ` · Rank=${diagResult.sampleMappedFields.rank}`}
              {diagResult.sampleMappedFields.region &&
                ` · Region=${diagResult.sampleMappedFields.region}`}
            </div>
          )}
        </div>
      )}

      {/* Provider Editor Modal / Card */}
      {editorDraft && (
        <form
          onSubmit={handleSaveDraft}
          className="rounded-xl border border-amber-400/40 bg-[#0E1326] p-5 space-y-5"
        >
          <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
            <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
              {editorDraft.id
                ? `Edit PUBG Provider: ${editorDraft.name}`
                : 'Add New PUBG Mobile API Provider'}
            </h3>
            <button
              type="button"
              onClick={() => setEditorDraft(null)}
              className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] text-[#94A3B8] mb-1">
                Provider Name *
              </label>
              <input
                type="text"
                required
                value={editorDraft.name}
                onChange={(e) =>
                  setEditorDraft({ ...editorDraft, name: e.target.value })
                }
                placeholder="e.g. PUBG Official Stats API"
                className="w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC]"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[#94A3B8] mb-1">
                API Base URL (HTTPS) *
              </label>
              <input
                type="url"
                required
                value={editorDraft.baseUrl}
                onChange={(e) =>
                  setEditorDraft({ ...editorDraft, baseUrl: e.target.value })
                }
                placeholder="https://api.example.com"
                className="w-full min-h-[44px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-base leading-normal font-mono tracking-normal text-[#F8FAFC]"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[#94A3B8] mb-1">
                API Endpoint Path
              </label>
              <input
                type="text"
                value={editorDraft.endpoint}
                onChange={(e) =>
                  setEditorDraft({ ...editorDraft, endpoint: e.target.value })
                }
                placeholder="/v1/player/{uid}"
                className="w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono text-[#F8FAFC]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] text-[#94A3B8] mb-1">
                HTTP Method
              </label>
              <select
                value={editorDraft.httpMethod}
                onChange={(e) =>
                  setEditorDraft({
                    ...editorDraft,
                    httpMethod: e.target.value === 'POST' ? 'POST' : 'GET',
                  })
                }
                className="w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC]"
              >
                <option value="GET">GET</option>
                <option value="POST">POST</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-[#94A3B8] mb-1">
                Authentication Type
              </label>
              <select
                value={editorDraft.authType}
                onChange={(e) =>
                  setEditorDraft({
                    ...editorDraft,
                    authType: e.target.value as ApiAuthType,
                  })
                }
                className="w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC]"
              >
                <option value="none">None</option>
                <option value="bearer">Bearer Token</option>
                <option value="header">Header API Key</option>
                <option value="query">Query Parameter</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-[#94A3B8] mb-1">
                Auth Header / Query Param
              </label>
              <input
                type="text"
                disabled={editorDraft.authType === 'none' || editorDraft.authType === 'bearer'}
                value={editorDraft.authParamName}
                onChange={(e) =>
                  setEditorDraft({ ...editorDraft, authParamName: e.target.value })
                }
                placeholder="X-API-Key"
                className="w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono text-[#F8FAFC] disabled:opacity-50"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[#94A3B8] mb-1">
                API Key (Encrypted Server-Side)
              </label>
              <input
                type="password"
                autoComplete="new-password"
                value={editorDraft.apiKey}
                onChange={(e) =>
                  setEditorDraft({
                    ...editorDraft,
                    apiKey: e.target.value,
                    clearApiKey: false,
                  })
                }
                placeholder={
                  editorDraft.hasExistingKey
                    ? `Stored (••••${editorDraft.existingKeyLast4 || '****'}) — leave blank to keep`
                    : 'Enter secret API key'
                }
                className="w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono text-[#F8FAFC]"
              />
              {editorDraft.hasExistingKey && (
                <label className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-[#94A3B8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editorDraft.clearApiKey}
                    onChange={(e) =>
                      setEditorDraft({
                        ...editorDraft,
                        clearApiKey: e.target.checked,
                        apiKey: e.target.checked ? '' : editorDraft.apiKey,
                      })
                    }
                  />
                  <span>Clear stored API key</span>
                </label>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] text-[#94A3B8] mb-1">
                UID Parameter Name
              </label>
              <input
                type="text"
                value={editorDraft.uidParam}
                onChange={(e) =>
                  setEditorDraft({ ...editorDraft, uidParam: e.target.value })
                }
                placeholder="uid"
                className="w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono text-[#F8FAFC]"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[#94A3B8] mb-1">
                Region Parameter Name
              </label>
              <input
                type="text"
                value={editorDraft.regionParam}
                onChange={(e) =>
                  setEditorDraft({ ...editorDraft, regionParam: e.target.value })
                }
                placeholder="region (optional)"
                className="w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono text-[#F8FAFC]"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[#94A3B8] mb-1">
                Timeout (ms)
              </label>
              <input
                type="number"
                min={1500}
                max={30000}
                value={editorDraft.timeoutMs}
                onChange={(e) =>
                  setEditorDraft({
                    ...editorDraft,
                    timeoutMs: Number(e.target.value) || 8000,
                  })
                }
                className="w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono-tabular text-[#F8FAFC]"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[#94A3B8] mb-1">
                Cache TTL (s) / Rate Limit (/min)
              </label>
              <div className="grid grid-cols-2 gap-2">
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
                  title="Cache TTL Seconds"
                  className="w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-2 text-xs font-mono-tabular text-[#F8FAFC]"
                />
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
                  title="Rate Limit Per Minute"
                  className="w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-2.5 py-2 text-xs font-mono-tabular text-[#F8FAFC]"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] text-[#94A3B8] mb-1">
                Custom Headers (JSON)
              </label>
              <textarea
                rows={3}
                value={editorDraft.headersJson}
                onChange={(e) =>
                  setEditorDraft({ ...editorDraft, headersJson: e.target.value })
                }
                className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono text-[#F8FAFC]"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[#94A3B8] mb-1">
                Extra Query / Body Params (JSON)
              </label>
              <textarea
                rows={3}
                value={editorDraft.extraParamsJson}
                onChange={(e) =>
                  setEditorDraft({
                    ...editorDraft,
                    extraParamsJson: e.target.value,
                  })
                }
                className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono text-[#F8FAFC]"
              />
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] text-[#94A3B8] mb-1">
                  Test Player ID (5–15 digits)
                </label>
                <input
                  type="text"
                  value={editorDraft.testUid}
                  onChange={(e) =>
                    setEditorDraft({
                      ...editorDraft,
                      testUid: e.target.value.replace(/[^\d]/g, '').slice(0, 15),
                    })
                  }
                  className="w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono-tabular text-[#F8FAFC]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#94A3B8] mb-1">
                  Provider Status
                </label>
                <select
                  value={editorDraft.status}
                  onChange={(e) =>
                    setEditorDraft({
                      ...editorDraft,
                      status: e.target.value === 'disabled' ? 'disabled' : 'active',
                    })
                  }
                  className="w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC]"
                >
                  <option value="active">Enabled</option>
                  <option value="disabled">Disabled</option>
                </select>
              </div>
            </div>
          </div>

          {/* Supported Regions */}
          <div>
            <div className="text-[11px] text-[#94A3B8] mb-1.5">
              Supported PUBG Regions
            </div>
            <div className="flex flex-wrap gap-2">
              {PUBG_REGIONS.map((code) => {
                const selected = editorDraft.supportedRegions.includes(code);
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => toggleRegionInDraft(code)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-mono font-semibold cursor-pointer ${
                      selected
                        ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                        : 'border-white/10 bg-[#080B16] text-[#94A3B8]'
                    }`}
                  >
                    {code}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Response Mapping */}
          <div className="rounded-xl border border-white/10 bg-[#080B16] p-4 space-y-3">
            <div className="text-xs font-bold text-[#F8FAFC]">
              PUBG Response Field Mapping (Dot-Notation JSON Paths)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {MAPPING_FIELD_META.map((field) => (
                <div key={field.key}>
                  <label className="block text-[10px] text-[#94A3B8] mb-1">
                    {field.label}
                  </label>
                  <input
                    type="text"
                    value={editorDraft.responseMapping[field.key] ?? ''}
                    onChange={(e) =>
                      setEditorDraft({
                        ...editorDraft,
                        responseMapping: {
                          ...editorDraft.responseMapping,
                          [field.key]: e.target.value,
                        },
                      })
                    }
                    placeholder={field.placeholder}
                    className="w-full min-h-[34px] rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1 text-[11px] font-mono text-[#F8FAFC]"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5">
            {editorDraft.id && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  void handleTestProvider(
                    editorDraft.id!,
                    editorDraft.name || 'Draft',
                    editorDraft
                  )
                }
                className="min-h-[40px] rounded-lg border border-cyan-400/40 bg-cyan-500/10 px-4 py-2 text-xs font-semibold text-cyan-200 hover:border-cyan-400 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Zap className="h-3.5 w-3.5" />
                <span>Test Draft Connection</span>
              </button>
            )}

            <button
              type="submit"
              disabled={busyAction === 'save-draft'}
              className="min-h-[40px] rounded-lg bg-amber-400 px-5 py-2 text-xs font-bold text-[#080B16] hover:bg-amber-300 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {busyAction === 'save-draft' && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              <span>{editorDraft.id ? 'Save Provider Changes' : 'Create PUBG Provider'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Providers List */}
      <div className="space-y-3">
        {(manager?.providers || []).length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#0E1326] p-8 text-center space-y-2">
            <Server className="h-8 w-8 mx-auto text-amber-300/70" />
            <div className="text-sm font-bold text-[#F8FAFC]">
              No PUBG API Providers Configured
            </div>
            <p className="text-xs text-[#94A3B8] max-w-md mx-auto">
              Add one or more PUBG Mobile API providers and enable them — all enabled providers run in parallel automatically.
            </p>
          </div>
        ) : (
          (manager?.providers || []).map((p) => {
            const isBusy = busyAction?.endsWith(`:${p.id}`) ?? false;
            return (
              <div
                key={p.id}
                className="rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-bold text-[#F8FAFC]">
                        {p.name}
                      </span>
                      <span className="rounded-md border border-cyan-400/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-bold text-cyan-200">
                        EQUAL PEER
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                          p.status === 'active'
                            ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
                            : 'bg-red-500/15 text-red-300'
                        }`}
                      >
                        {p.status === 'active' ? 'Enabled' : 'Disabled'}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-mono ${
                          p.lastStatus === 'ok'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : p.lastStatus === 'error'
                            ? 'bg-red-500/15 text-red-300'
                            : 'bg-white/10 text-[#94A3B8]'
                        }`}
                      >
                        Test: {p.lastStatus}
                      </span>
                    </div>

                    <div className="text-[11px] font-mono text-[#CBD5E1] break-all">
                      {p.httpMethod} {p.baseUrl}
                      {p.endpoint}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono-tabular text-[#94A3B8]">
                      <span>Auth: {p.authType}</span>
                      {p.hasApiKey && (
                        <span className="inline-flex items-center gap-1 text-amber-200">
                          <KeyRound className="h-3 w-3" />
                          ••••{p.apiKeyLast4 || '****'}
                        </span>
                      )}
                      <span>Latency: <strong className="text-[#E2E8F0]">{p.lastLatencyMs ?? '—'}ms</strong> (Avg {p.avgLatencyMs ?? 0}ms)</span>
                      <span className="text-emerald-300">OK: <strong>{p.successCount ?? 0}</strong></span>
                      <span className="text-red-300">Failed: <strong>{p.failedCount ?? 0}</strong></span>
                      <span className="text-cyan-300">Matched: <strong>{p.matchedCount ?? 0}</strong></span>
                      <span>
                        Last Success:{' '}
                        {p.lastSuccessAt
                          ? formatAlgiersDateTime(p.lastSuccessAt, { includeTz: true })
                          : 'Never'}
                      </span>
                      <span>Timeout: {p.timeoutMs}ms</span>
                      <span>Rate: {p.rateLimitPerMinute}/m</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleTestProvider(p.id, p.name)}
                      className="min-h-[36px] rounded-lg border border-cyan-400/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:border-cyan-400 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Zap className="h-3.5 w-3.5" />
                      <span>Test Connection</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleStatus(p)}
                      className="min-h-[36px] rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1.5 text-xs text-[#E2E8F0] hover:border-white/30 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Power className="h-3.5 w-3.5" />
                      <span>{p.status === 'active' ? 'Disable' : 'Enable'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setEditorDraft(draftFromPubgProvider(p))}
                      className="min-h-[36px] rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1.5 text-xs text-[#E2E8F0] hover:border-amber-400/60 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmDeleteTarget(p)}
                      aria-label={`Delete ${p.name}`}
                      className="min-h-[36px] rounded-lg border border-red-400/30 bg-red-500/10 px-2.5 py-1.5 text-xs text-red-300 hover:border-red-400 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>

                {p.lastError && p.lastStatus === 'error' && (
                  <div className="rounded-lg border border-red-400/25 bg-red-500/10 px-3 py-2 text-[11px] text-red-200 flex items-center gap-2">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{p.lastError}</span>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Live PUBG Account Lookup Test Console */}
      {(manager?.providers.length || 0) > 0 && (
        <div className="rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4">
          <div className="flex items-center gap-2 font-display text-sm font-bold text-[#F8FAFC]">
            <Activity className="h-4 w-4 text-amber-300" />
            <span>Live PUBG Mobile Player Lookup Console</span>
          </div>

          <form
            onSubmit={handleRunAccountTest}
            className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-4">
              <label className="block text-[11px] text-[#94A3B8] mb-1">
                Provider
              </label>
              <select
                value={selectedTestProviderId}
                onChange={(e) => setSelectedTestProviderId(e.target.value)}
                className="w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC]"
              >
                {(manager?.providers || []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[11px] text-[#94A3B8] mb-1">
                Player ID (UID)
              </label>
              <input
                type="text"
                value={accountTestUid}
                onChange={(e) =>
                  setAccountTestUid(
                    e.target.value.replace(/[^\d]/g, '').slice(0, 15)
                  )
                }
                className="w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-mono-tabular text-[#F8FAFC]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] text-[#94A3B8] mb-1">
                Region
              </label>
              <select
                value={accountTestRegion}
                onChange={(e) =>
                  setAccountTestRegion(e.target.value as PubgRegionCode)
                }
                className="w-full min-h-[40px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC]"
              >
                {PUBG_REGIONS.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={accountTestLoading}
                className="w-full min-h-[40px] rounded-lg bg-amber-400 px-4 py-2 text-xs font-bold text-[#080B16] hover:bg-amber-300 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {accountTestLoading && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>Test Account Lookup</span>
              </button>
            </div>
          </form>

          {accountTestMeta && (
            <div className="text-[11px] font-mono-tabular text-[#94A3B8]">
              HTTP {accountTestMeta.httpStatus} · {accountTestMeta.latencyMs}ms ·{' '}
              {accountTestMeta.contentType}
            </div>
          )}

          {accountTestError && (
            <div className="rounded-lg border border-red-400/35 bg-red-500/10 p-3 text-xs text-red-200">
              {accountTestError}
            </div>
          )}

          {accountTestProfile && (
            <div className="rounded-lg border border-[#00E5FF]/35 bg-[#080B16] p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono-tabular">
              <div>
                <div className="text-[10px] text-[#94A3B8]">Nickname</div>
                <div className="font-bold text-[#F8FAFC]">
                  {accountTestProfile.nickname}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#94A3B8]">Player ID</div>
                <div className="font-bold text-[#F8FAFC]">
                  {accountTestProfile.uid}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#94A3B8]">Level / Rank</div>
                <div className="font-bold text-amber-300">
                  {accountTestProfile.level ?? 'N/A'} /{' '}
                  {accountTestProfile.rank ?? 'N/A'}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#94A3B8]">Clan / Region</div>
                <div className="font-bold text-[#00E5FF]">
                  {accountTestProfile.clan?.name ?? 'N/A'} /{' '}
                  {accountTestProfile.region ?? 'N/A'}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Provider Change Logs */}
      {(manager?.changeLogs.length || 0) > 0 && (
        <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-2.5">
          <div className="text-xs font-bold text-[#F8FAFC]">
            PUBG Provider Activity Log
          </div>
          <div className="space-y-1.5 max-h-52 overflow-y-auto">
            {(manager?.changeLogs || []).slice(0, 15).map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/5 bg-[#080B16] px-3 py-2 text-[11px]"
              >
                <div className="min-w-0">
                  <span className="font-mono font-bold text-amber-300">
                    {entry.action}
                  </span>{' '}
                  <span className="text-[#F8FAFC]">({entry.providerName})</span>{' '}
                  <span className="text-[#94A3B8]">— {entry.details}</span>
                </div>
                <span className="font-mono-tabular text-[10px] text-[#94A3B8]" dir="ltr">
                  {formatAlgiersDateTime(entry.createdAt, { includeTz: true })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Delete PUBG Provider Confirmation Modal */}
      {confirmDeleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-pubg-provider-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-red-400/35 bg-[#0E1326] p-5 space-y-4 shadow-2xl">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
              <div>
                <h4
                  id="delete-pubg-provider-title"
                  className="font-display text-sm font-bold text-[#F8FAFC]"
                >
                  Confirm PUBG Provider Deletion
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-[#CBD5E1]">
                  Are you sure you want to permanently delete{' '}
                  <strong className="text-white">{confirmDeleteTarget.name}</strong> from the
                  database?
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteTarget(null)}
                className="min-h-[40px] rounded-xl border border-white/15 px-4 py-2 text-xs text-[#CBD5E1] cursor-pointer"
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
