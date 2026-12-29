import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Plus,
  Power,
  RefreshCw,
  RotateCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import type { SupportedLanguage } from '../lib/i18n.ts';
import type {
  ApiCredentialAuthMethod,
  ApiCredentialHttpMethod,
  ApiCredentialPublicRecord,
  ApiCredentialServiceType,
  ApiCredentialsOverview,
  ApiCredentialTestResult,
} from '../types/krypton.ts';

interface ApiCredentialsManagerProps {
  authToken: string | null;
  lang: SupportedLanguage;
}

interface CredentialFormState {
  id: string | null;
  name: string;
  serviceType: ApiCredentialServiceType;
  serviceName: string;
  description: string;
  apiKey: string;
  envVarName: string;
  baseUrl: string;
  endpoint: string;
  httpMethod: ApiCredentialHttpMethod;
  authMethod: ApiCredentialAuthMethod;
  authHeader: string;
  authPrefix: string;
  authParamName: string;
  modelName: string;
  headersJson: string;
  queryParamsJson: string;
  jsonBody: string;
  responseMappingJson: string;
  associatedProviderId: string;
  associatedService: string;
  timeoutMs: number;
  maxRetries: number;
  rateLimitPerMinute: number;
  enabled: boolean;
}

const SERVICE_TYPES: Array<{ value: ApiCredentialServiceType; label: string; defaultUrl: string }> = [
  { value: 'openai', label: 'OpenAI (ChatGPT)', defaultUrl: 'https://api.openai.com' },
  { value: 'anthropic', label: 'Anthropic (Claude)', defaultUrl: 'https://api.anthropic.com' },
  { value: 'gemini', label: 'Google Gemini', defaultUrl: 'https://generativelanguage.googleapis.com' },
  { value: 'freefire', label: 'Free Fire Provider', defaultUrl: 'https://' },
  { value: 'pubg', label: 'PUBG Provider', defaultUrl: 'https://' },
  { value: 'custom_rest', label: 'Custom REST API', defaultUrl: 'https://' },
  { value: 'external_website', label: 'External Website API', defaultUrl: 'https://' },
];

function emptyDraft(): CredentialFormState {
  return {
    id: null,
    name: '',
    serviceType: 'openai',
    serviceName: '',
    description: '',
    apiKey: '',
    envVarName: '',
    baseUrl: 'https://api.openai.com',
    endpoint: '/v1/models',
    httpMethod: 'GET',
    authMethod: 'bearer',
    authHeader: 'Authorization',
    authPrefix: 'Bearer ',
    authParamName: 'api_key',
    modelName: 'gpt-4o-mini',
    headersJson: '{}',
    queryParamsJson: '{}',
    jsonBody: '',
    responseMappingJson: '{\n  "external_name": "nickname",\n  "player_level": "level",\n  "total_likes": "likes"\n}',
    associatedProviderId: '',
    associatedService: '',
    timeoutMs: 8000,
    maxRetries: 1,
    rateLimitPerMinute: 60,
    enabled: true,
  };
}

function recordToDraft(c: ApiCredentialPublicRecord): CredentialFormState {
  return {
    id: c.id,
    name: c.name,
    serviceType: c.serviceType,
    serviceName: c.serviceName,
    description: c.description,
    apiKey: '', // Write-only: never prefill secret
    envVarName: c.envVarName || '',
    baseUrl: c.baseUrl,
    endpoint: c.endpoint,
    httpMethod: c.httpMethod,
    authMethod: c.authMethod,
    authHeader: c.authHeader,
    authPrefix: c.authPrefix,
    authParamName: c.authParamName,
    modelName: c.modelName || '',
    headersJson: JSON.stringify(c.headers || {}, null, 2),
    queryParamsJson: JSON.stringify(c.queryParams || {}, null, 2),
    jsonBody: c.jsonBody || '',
    responseMappingJson: JSON.stringify(c.responseMapping || {}, null, 2),
    associatedProviderId: c.associatedProviderId || '',
    associatedService: c.associatedService || '',
    timeoutMs: c.timeoutMs,
    maxRetries: c.maxRetries,
    rateLimitPerMinute: c.rateLimitPerMinute,
    enabled: c.enabled,
  };
}

function parseJsonObject(raw: string, label: string): Record<string, string> {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '{}') return {};
  const parsed = JSON.parse(trimmed);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${label} must be a valid JSON object.`);
  }
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(parsed)) {
    if (k.trim()) out[k.trim()] = String(v ?? '');
  }
  return out;
}

export function ApiCredentialsManager({ authToken, lang }: ApiCredentialsManagerProps) {
  const isAr = lang === 'ar';
  const [overview, setOverview] = useState<ApiCredentialsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | ApiCredentialServiceType>('all');
  const [draft, setDraft] = useState<CredentialFormState | null>(null);
  const [showSecretInput, setShowSecretInput] = useState(false);
  const [detailTarget, setDetailTarget] = useState<ApiCredentialPublicRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ApiCredentialPublicRecord | null>(null);
  const [rotateTarget, setRotateTarget] = useState<ApiCredentialPublicRecord | null>(null);
  const [rotateValue, setRotateValue] = useState('');
  const [testResults, setTestResults] = useState<Record<string, ApiCredentialTestResult>>({});
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<ApiCredentialTestResult | null>(null);
  const [discoveredModels, setDiscoveredModels] = useState<string[]>([]);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const loadCredentials = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/credentials'), {
        cache: 'no-store',
        credentials: 'include',
        headers: getAuthHeaders(authToken),
      });
      const parsed = await readJsonSafe<ApiCredentialsOverview & { error?: string }>(res);
      if (!parsed.ok || !Array.isArray(parsed.data?.credentials)) {
        setError(parsed.data?.error || parsed.error || 'Failed to load API credentials.');
        return;
      }
      setOverview(parsed.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    void loadCredentials();
  }, [loadCredentials]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (overview?.credentials || []).filter((c) => {
      if (typeFilter !== 'all' && c.serviceType !== typeFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.serviceName.toLowerCase().includes(q) ||
        c.baseUrl.toLowerCase().includes(q) ||
        (c.envVarName || '').toLowerCase().includes(q)
      );
    });
  }, [overview, search, typeFilter]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setError(null);
    setNotice(null);

    let headers: Record<string, string>;
    let queryParams: Record<string, string>;
    let responseMapping: Record<string, string>;
    try {
      headers = parseJsonObject(draft.headersJson, 'Headers');
      queryParams = parseJsonObject(draft.queryParamsJson, 'Query Params');
      responseMapping = parseJsonObject(draft.responseMappingJson, 'Response Mapping');
      if (draft.jsonBody.trim()) {
        JSON.parse(draft.jsonBody);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid JSON field.');
      return;
    }

    const isCreate = !draft.id;
    const payload: Record<string, unknown> = {
      name: draft.name.trim(),
      serviceType: draft.serviceType,
      serviceName: draft.serviceName.trim() || draft.serviceType,
      description: draft.description.trim(),
      envVarName: draft.envVarName.trim().toUpperCase() || null,
      baseUrl: draft.baseUrl.trim(),
      endpoint: draft.endpoint.trim() || '/',
      httpMethod: draft.httpMethod,
      authMethod: draft.authMethod,
      authHeader: draft.authHeader.trim(),
      authPrefix: draft.authPrefix,
      authParamName: draft.authParamName.trim() || 'api_key',
      modelName: draft.modelName.trim() || null,
      headers,
      queryParams,
      jsonBody: draft.jsonBody.trim() || null,
      responseMapping,
      associatedProviderId: draft.associatedProviderId.trim() || null,
      associatedService: draft.associatedService.trim() || null,
      timeoutMs: Number(draft.timeoutMs) || 8000,
      maxRetries: Number(draft.maxRetries) || 0,
      rateLimitPerMinute: Number(draft.rateLimitPerMinute) || 60,
      enabled: draft.enabled,
    };
    if (draft.apiKey.trim()) {
      payload.apiKey = draft.apiKey.trim();
    }

    setBusy('save');
    try {
      const endpoint = isCreate
        ? '/api/admin/credentials'
        : `/api/admin/credentials/${encodeURIComponent(draft.id!)}`;
      const res = await fetch(apiUrl(endpoint), {
        method: isCreate ? 'POST' : 'PUT',
        credentials: 'include',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      const parsed = await readJsonSafe<ApiCredentialsOverview & { error?: string; details?: string[] }>(res);
      if (!parsed.ok || !Array.isArray(parsed.data?.credentials)) {
        setError(
          [parsed.data?.error || parsed.error, ...(parsed.data?.details || [])]
            .filter(Boolean)
            .join(' — ') || 'Failed to save API credential.'
        );
        return;
      }
      setOverview(parsed.data);
      setDraft(null);
      setShowSecretInput(false);
      setNotice(
        isAr
          ? isCreate
            ? 'تم حفظ مفتاح API مشفّراً على الخادم بنجاح.'
            : 'تم تحديث إعدادات المفتاح بنجاح.'
          : isCreate
          ? 'API credential saved securely with AES-256-GCM encryption.'
          : 'API credential updated successfully.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setBusy(null);
    }
  };

  const handleTest = async (id: string) => {
    setBusy(`test:${id}`);
    setError(null);
    try {
      const res = await fetch(apiUrl(`/api/admin/credentials/${encodeURIComponent(id)}/test`), {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(authToken),
      });
      const parsed = await readJsonSafe<
        ApiCredentialsOverview & { test?: ApiCredentialTestResult; error?: string }
      >(res);
      if (!parsed.ok || !parsed.data?.test) {
        setError(parsed.data?.error || parsed.error || 'Test request failed.');
        return;
      }
      setOverview({
        credentials: parsed.data.credentials,
        encryptionConfigured: parsed.data.encryptionConfigured,
        encryptionSource: parsed.data.encryptionSource,
      });
      setTestResults((prev) => ({ ...prev, [id]: parsed.data!.test! }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setBusy(null);
    }
  };

  const handleToggle = async (c: ApiCredentialPublicRecord) => {
    setBusy(`toggle:${c.id}`);
    setError(null);
    try {
      const res = await fetch(apiUrl(`/api/admin/credentials/${encodeURIComponent(c.id)}/status`), {
        method: 'PATCH',
        credentials: 'include',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ enabled: !c.enabled }),
      });
      const parsed = await readJsonSafe<ApiCredentialsOverview & { error?: string }>(res);
      if (!parsed.ok || !Array.isArray(parsed.data?.credentials)) {
        setError(parsed.data?.error || parsed.error || 'Failed to update status.');
        return;
      }
      setOverview(parsed.data);
    } finally {
      setBusy(null);
    }
  };

  const handleDuplicate = async (id: string) => {
    setBusy(`dup:${id}`);
    setError(null);
    try {
      const res = await fetch(apiUrl(`/api/admin/credentials/${encodeURIComponent(id)}/duplicate`), {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(authToken),
      });
      const parsed = await readJsonSafe<ApiCredentialsOverview & { error?: string }>(res);
      if (!parsed.ok || !Array.isArray(parsed.data?.credentials)) {
        setError(parsed.data?.error || parsed.error || 'Failed to duplicate credential.');
        return;
      }
      setOverview(parsed.data);
      setNotice(isAr ? 'تم إنشاء نسخة مستقلة دون نسخ المفتاح السري.' : 'Configuration duplicated (secret key was not copied).');
    } finally {
      setBusy(null);
    }
  };

  const handleRotate = async () => {
    if (!rotateTarget || !rotateValue.trim()) return;
    setBusy(`rotate:${rotateTarget.id}`);
    setError(null);
    try {
      const res = await fetch(apiUrl(`/api/admin/credentials/${encodeURIComponent(rotateTarget.id)}/rotate`), {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ apiKey: rotateValue.trim() }),
      });
      const parsed = await readJsonSafe<ApiCredentialsOverview & { error?: string }>(res);
      if (!parsed.ok || !Array.isArray(parsed.data?.credentials)) {
        setError(parsed.data?.error || parsed.error || 'Key rotation failed.');
        return;
      }
      setOverview(parsed.data);
      setRotateTarget(null);
      setRotateValue('');
      setNotice(isAr ? 'تم تدوير المفتاح وتشفيره بنجاح.' : 'API key rotated and re-encrypted successfully.');
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusy(`del:${id}`);
    setError(null);
    try {
      const res = await fetch(apiUrl(`/api/admin/credentials/${encodeURIComponent(id)}`), {
        method: 'DELETE',
        credentials: 'include',
        headers: getAuthHeaders(authToken),
      });
      const parsed = await readJsonSafe<ApiCredentialsOverview & { error?: string }>(res);
      if (!parsed.ok || !Array.isArray(parsed.data?.credentials)) {
        setError(parsed.data?.error || parsed.error || 'Failed to delete credential.');
        return;
      }
      setOverview(parsed.data);
      setDeleteTarget(null);
      setNotice(isAr ? 'تم حذف المفتاح من قاعدة البيانات بنجاح.' : 'Credential deleted from database.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#0E1326] p-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[#00E5FF]">
            <KeyRound className="h-5 w-5" />
            <h2 className="text-lg font-extrabold text-[#F8FAFC]">
              {isAr ? 'مدير مفاتيح API ومنشئ الربط المخصص' : 'API Credentials Manager & Custom REST Builder'}
            </h2>
          </div>
          <p className="text-xs text-[#94A3B8]">
            {isAr
              ? 'إدارة مفاتيح OpenAI وAnthropic ومزودي Free Fire وPUBG والـ APIs الخارجية بتشفير AES-256-GCM على الخادم فقط دون كشفها للمتصفح.'
              : 'Manage encrypted OpenAI, Anthropic, Free Fire, PUBG, and Custom REST API keys strictly on the server with AES-256-GCM.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadCredentials()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#080B16] px-3 py-2 text-xs font-semibold text-[#E2E8F0] hover:border-[#00E5FF]/60 cursor-pointer min-h-[40px]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{isAr ? 'تحديث' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setDraft(emptyDraft());
              setShowSecretInput(false);
            }}
            className="krypton-btn-neon inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer min-h-[40px]"
          >
            <Plus className="h-4 w-4" />
            <span>{isAr ? 'إضافة مفتاح / API' : 'Add Credential / API'}</span>
          </button>
        </div>
      </div>

      {/* Vault status */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4 flex items-center gap-3">
          <ShieldCheck className="h-5 w-5 text-[#00FF87] shrink-0" />
          <div className="min-w-0">
            <div className="text-[11px] text-[#94A3B8]">{isAr ? 'تشفير الخادم' : 'Server Vault'}</div>
            <div className="text-sm font-bold text-[#F8FAFC] truncate">
              {overview?.encryptionConfigured ? 'AES-256-GCM Dedicated' : 'AES-256-GCM Active'}
            </div>
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4">
          <div className="text-[11px] text-[#94A3B8]">{isAr ? 'إجمالي المفاتيح' : 'Total Credentials'}</div>
          <div className="text-xl font-black text-[#F8FAFC] font-mono-tabular">
            {overview?.credentials.length || 0}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4">
          <div className="text-[11px] text-[#94A3B8]">{isAr ? 'المفعّلة' : 'Enabled'}</div>
          <div className="text-xl font-black text-[#00E5FF] font-mono-tabular">
            {(overview?.credentials || []).filter((c) => c.enabled).length}
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 p-3 text-xs text-[#FCA5A5] flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="flex-1">{error}</span>
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl border border-[#00FF87]/40 bg-[#00FF87]/10 p-3 text-xs text-[#86EFAC] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span className="flex-1">{notice}</span>
        </div>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-[#94A3B8] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isAr ? 'ابحث باسم المفتاح أو الرابط أو المتغير...' : 'Search by name, URL, or env var...'}
            className="w-full rounded-xl border border-white/15 bg-[#080B16] ps-9 pe-3 py-2.5 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#00E5FF] focus:outline-none min-h-[42px]"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'all' | ApiCredentialServiceType)}
          className="rounded-xl border border-white/15 bg-[#080B16] px-3 py-2.5 text-xs text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none min-h-[42px]"
        >
          <option value="all">{isAr ? 'جميع الأنواع' : 'All Service Types'}</option>
          {SERVICE_TYPES.map((st) => (
            <option key={st.value} value={st.value}>{st.label}</option>
          ))}
        </select>
      </div>

      {/* Cards Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-12 text-[#94A3B8] gap-2 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>{isAr ? 'جارٍ تحميل المفاتيح...' : 'Loading credentials...'}</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-[#080B16]/60 p-10 text-center space-y-2">
          <KeyRound className="h-8 w-8 mx-auto text-[#64748B]" />
          <div className="text-sm font-bold text-[#E2E8F0]">
            {isAr ? 'لا توجد مفاتيح مطابقة' : 'No API credentials found'}
          </div>
          <p className="text-xs text-[#94A3B8]">
            {isAr
              ? 'أضف مفتاح API حقيقي أو رابط REST مخصص لبدء الاختبار والربط.'
              : 'Add a real API key or custom REST integration to test and connect.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((c) => {
            const liveTest = testResults[c.id];
            const okState = liveTest ? liveTest.ok : c.lastTestOk;
            return (
              <div key={c.id} className="rounded-2xl border border-white/10 bg-[#0E1326] p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-extrabold text-[#F8FAFC] truncate">{c.name}</h3>
                      <span className="rounded-md border border-[#9333EA]/40 bg-[#9333EA]/15 px-2 py-0.5 text-[10px] font-bold uppercase text-[#E9D5FF]">
                        {c.serviceType}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                          c.enabled
                            ? 'bg-[#00FF87]/15 text-[#00FF87] border border-[#00FF87]/35'
                            : 'bg-white/5 text-[#94A3B8] border border-white/15'
                        }`}
                      >
                        {c.enabled ? (isAr ? 'مفعّل' : 'Enabled') : (isAr ? 'معطّل' : 'Disabled')}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-[#94A3B8] break-all">
                      {c.httpMethod} {c.baseUrl}{c.endpoint}
                    </div>
                  </div>
                  <div className="text-end shrink-0">
                    <span className="text-[10px] font-bold text-[#00E5FF]">
                      {c.keySource === 'stored_encrypted'
                        ? 'Vault Encrypted'
                        : c.keySource === 'env'
                        ? `ENV: ${c.envVarName}`
                        : 'No Key'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  <div className="rounded-lg bg-[#080B16] border border-white/5 p-2">
                    <div className="text-[#64748B]">{isAr ? 'الطلبات' : 'Requests'}</div>
                    <div className="font-bold text-[#F8FAFC] font-mono-tabular">{c.totalRequests}</div>
                  </div>
                  <div className="rounded-lg bg-[#080B16] border border-white/5 p-2">
                    <div className="text-[#64748B]">{isAr ? 'الأخطاء' : 'Errors'}</div>
                    <div className="font-bold text-[#FCA5A5] font-mono-tabular">{c.totalErrors}</div>
                  </div>
                  <div className="rounded-lg bg-[#080B16] border border-white/5 p-2">
                    <div className="text-[#64748B]">{isAr ? 'متوسط الزمن' : 'Avg ms'}</div>
                    <div className="font-bold text-[#00E5FF] font-mono-tabular">{c.avgLatencyMs}ms</div>
                  </div>
                  <div className="rounded-lg bg-[#080B16] border border-white/5 p-2">
                    <div className="text-[#64748B]">{isAr ? 'آخر اختبار' : 'Last Test'}</div>
                    <div
                      className={`font-bold ${
                        okState === true ? 'text-[#00FF87]' : okState === false ? 'text-[#F87171]' : 'text-[#94A3B8]'
                      }`}
                    >
                      {liveTest?.classification || c.lastTestStatus || 'untested'}
                    </div>
                  </div>
                </div>

                {(liveTest?.message || c.lastTestMessage) && (
                  <div className="text-[11px] rounded-lg bg-[#080B16] border border-white/10 px-3 py-2 text-[#CBD5E1] break-words">
                    {liveTest?.message || c.lastTestMessage}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy === `test:${c.id}`}
                    onClick={() => void handleTest(c.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#00E5FF]/15 border border-[#00E5FF]/40 px-3 py-1.5 text-xs font-bold text-[#00E5FF] hover:bg-[#00E5FF]/25 cursor-pointer disabled:opacity-50 min-h-[36px]"
                  >
                    {busy === `test:${c.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}
                    <span>{isAr ? 'اختبار المفتاح' : 'Test Key'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(recordToDraft(c));
                      setShowSecretInput(false);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#E2E8F0] hover:bg-white/5 cursor-pointer min-h-[36px]"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>{isAr ? 'تعديل' : 'Edit'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRotateTarget(c);
                      setRotateValue('');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#E2E8F0] hover:bg-white/5 cursor-pointer min-h-[36px]"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    <span>{isAr ? 'تدوير' : 'Rotate'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggle(c)}
                    disabled={busy === `toggle:${c.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#E2E8F0] hover:bg-white/5 cursor-pointer min-h-[36px]"
                  >
                    <Power className="h-3.5 w-3.5" />
                    <span>{c.enabled ? (isAr ? 'تعطيل' : 'Disable') : (isAr ? 'تفعيل' : 'Enable')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDuplicate(c.id)}
                    disabled={busy === `dup:${c.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#E2E8F0] hover:bg-white/5 cursor-pointer min-h-[36px]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{isAr ? 'نسخ' : 'Duplicate'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailTarget(c)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-[#E2E8F0] hover:bg-white/5 cursor-pointer min-h-[36px]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>{isAr ? 'تفاصيل' : 'Details'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(c)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-1.5 text-xs font-bold text-[#FCA5A5] hover:bg-[#EF4444]/20 cursor-pointer min-h-[36px]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{isAr ? 'حذف' : 'Delete'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

  const handleVerifyAutoConfigure = async () => {
    if (!draft || !draft.name.trim() || !draft.apiKey.trim()) {
      setError(isAr ? 'الرجاء إدخال اسم المزود ومفتاح API للتحقق.' : 'Please enter provider name and API key to verify.');
      return;
    }
    setError(null);
    setNotice(null);
    setVerifying(true);
    setVerifyResult(null);

    try {
      const res = await fetch(apiUrl('/api/admin/credentials/verify-autoconfig'), {
        method: 'POST',
        cache: 'no-store',
        credentials: 'include',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          name: draft.name.trim(),
          serviceType: draft.serviceType,
          apiKey: draft.apiKey.trim(),
          baseUrl: draft.baseUrl,
          endpoint: draft.endpoint,
        }),
      });
      const parsed = await readJsonSafe<{
        discoveredBaseUrl?: string;
        discoveredEndpoint?: string;
        authMethod?: ApiCredentialAuthMethod;
        authHeader?: string;
        authParamName?: string;
        models?: string[];
        testResult?: ApiCredentialTestResult;
        error?: string;
      }>(res);

      if (!res.ok || !parsed.ok || !parsed.data?.testResult) {
        setError(parsed.data?.error || parsed.error || 'Verification failed.');
        return;
      }

      setVerifyResult(parsed.data.testResult);
      if (parsed.data.models && parsed.data.models.length > 0) {
        setDiscoveredModels(parsed.data.models);
        setDraft((prev) => (prev ? { ...prev, modelName: parsed.data.models![0] } : prev));
      }
      if (parsed.data.discoveredBaseUrl) {
        setDraft((prev) => (prev ? {
          ...prev,
          baseUrl: parsed.data.discoveredBaseUrl!,
          endpoint: parsed.data.discoveredEndpoint || prev.endpoint,
          authMethod: parsed.data.authMethod || prev.authMethod,
          authHeader: parsed.data.authHeader || prev.authHeader,
          authParamName: parsed.data.authParamName || prev.authParamName,
        } : prev));
      }
      if (parsed.data.testResult.ok) {
        setNotice(isAr ? 'تم التحقق والاكتشاف بنجاح! يمكنك حفظ المزود الآن.' : 'Verified & auto-configured successfully! You can save the provider now.');
      } else {
        setError(parsed.data.testResult.error || parsed.data.testResult.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error verifying credentials.');
    } finally {
      setVerifying(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setError(null);
    setNotice(null);

    let headers: Record<string, string>;
    let queryParams: Record<string, string>;
    let responseMapping: Record<string, string>;
    try {
      headers = parseJsonObject(draft.headersJson, 'Headers');
      queryParams = parseJsonObject(draft.queryParamsJson, 'Query Params');
      responseMapping = parseJsonObject(draft.responseMappingJson, 'Response Mapping');
      if (draft.jsonBody.trim()) {
        JSON.parse(draft.jsonBody);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid JSON field.');
      return;
    }

    const isCreate = !draft.id;
    const payload: Record<string, unknown> = {
      name: draft.name.trim(),
      serviceType: draft.serviceType,
      serviceName: draft.serviceName.trim() || draft.serviceType,
      description: draft.description.trim(),
      envVarName: draft.envVarName.trim().toUpperCase() || null,
      baseUrl: draft.baseUrl.trim(),
      endpoint: draft.endpoint.trim() || '/',
      httpMethod: draft.httpMethod,
      authMethod: draft.authMethod,
      authHeader: draft.authHeader.trim(),
      authPrefix: draft.authPrefix,
      authParamName: draft.authParamName.trim() || 'api_key',
      modelName: draft.modelName.trim() || null,
      headers,
      queryParams,
      jsonBody: draft.jsonBody.trim() || null,
      responseMapping,
      associatedProviderId: draft.associatedProviderId.trim() || null,
      associatedService: draft.associatedService.trim() || null,
      timeoutMs: Number(draft.timeoutMs) || 8000,
      maxRetries: Number(draft.maxRetries) || 0,
      rateLimitPerMinute: Number(draft.rateLimitPerMinute) || 60,
      enabled: draft.enabled,
    };
    if (draft.apiKey.trim()) {
      payload.apiKey = draft.apiKey.trim();
    }

    setBusy('save');
    try {
      const endpointUrl = isCreate
        ? apiUrl('/api/admin/credentials')
        : apiUrl(`/api/admin/credentials/${encodeURIComponent(draft.id!)}`);
      const res = await fetch(endpointUrl, {
        method: isCreate ? 'POST' : 'PUT',
        cache: 'no-store',
        credentials: 'include',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      const parsed = await readJsonSafe<ApiCredentialsOverview & { credential?: ApiCredentialPublicRecord; error?: string }>(res);
      if (!res.ok || !parsed.ok || !Array.isArray(parsed.data?.credentials)) {
        setError(parsed.data?.error || parsed.error || 'Failed to save API credential.');
        return;
      }
      setOverview(parsed.data);
      setDraft(null);
      setNotice(isAr ? 'تم حفظ بيانات الاعتماد ومفتاح API المشفر بنجاح.' : 'API credential and encrypted key saved successfully.');
      void loadCredentials();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setBusy(null);
    }
  };

      {/* Create/Edit Modal with Verify & Auto Configure */}
      {draft && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
          <form
            onSubmit={handleSave}
            className="w-full max-w-2xl rounded-2xl border border-[#00E5FF]/35 bg-[#0B1020] p-6 space-y-4 max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <div className="rounded-lg border border-[#00E5FF]/35 bg-[#00E5FF]/10 p-2 text-[#00E5FF]">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-[#F8FAFC]">
                    {draft.id ? (isAr ? 'تعديل مفتاح API' : 'Edit API Credential') : (isAr ? 'إضافة مزود API جديد (اكتشاف تلقائي)' : 'Add API Provider (Verify & Auto Configure)')}
                  </h3>
                  <p className="text-[11px] text-[#94A3B8]">
                    {isAr ? 'أدخل اسم المزود والمفتاح واضغط على تحقق لاكتشاف الإعدادات والبنود تلقائياً.' : 'Enter provider name & API key, then click Verify to auto-discover settings and models.'}
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setDraft(null)} className="p-1 text-[#94A3B8] hover:text-white cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[#CBD5E1] font-semibold">{isAr ? 'اسم المزود' : 'Provider Name'} *</span>
                  <input required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="e.g. My OpenAI Production" className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3.5 py-2.5 text-[#F8FAFC]" />
                </label>
                <label className="space-y-1">
                  <span className="text-[#CBD5E1] font-semibold">{isAr ? 'نوع المزود' : 'Service Type'}</span>
                  <select
                    value={draft.serviceType}
                    onChange={(e) => {
                      const st = e.target.value as ApiCredentialServiceType;
                      const meta = SERVICE_TYPES.find((x) => x.value === st);
                      setDraft({
                        ...draft,
                        serviceType: st,
                        baseUrl: draft.id ? draft.baseUrl : meta?.defaultUrl || draft.baseUrl,
                        authMethod: st === 'anthropic' ? 'api_key_header' : st === 'gemini' ? 'query_param' : 'bearer',
                        authHeader: st === 'anthropic' ? 'x-api-key' : 'Authorization',
                        authParamName: st === 'gemini' ? 'key' : 'api_key',
                        authPrefix: st === 'anthropic' ? '' : 'Bearer ',
                      });
                      setDiscoveredModels([]);
                      setVerifyResult(null);
                    }}
                    className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3.5 py-2.5 text-[#F8FAFC]"
                  >
                    {SERVICE_TYPES.map((st) => <option key={st.value} value={st.value}>{st.label}</option>)}
                  </select>
                </label>
              </div>

              <label className="space-y-1 block">
                <span className="text-[#CBD5E1] font-semibold">{isAr ? 'مفتاح API (API Key)' : 'API Key'} *</span>
                <div className="relative">
                  <input
                    type={showSecretInput ? 'text' : 'password'}
                    required={!draft.id}
                    autoComplete="new-password"
                    value={draft.apiKey}
                    onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                    placeholder={draft.id ? 'Leave blank to keep existing stored key' : 'sk-... or api_key_...'}
                    className="w-full rounded-xl border border-white/15 bg-[#080B16] ps-3.5 pe-10 py-2.5 font-mono text-[#F8FAFC]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSecretInput((p) => !p)}
                    className="absolute top-1/2 -translate-y-1/2 end-3 text-[#94A3B8] hover:text-white cursor-pointer"
                  >
                    {showSecretInput ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>

              {/* Verify & Auto Configure Action Button */}
              <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={verifying || !draft.name.trim() || !draft.apiKey.trim()}
                  onClick={() => void handleVerifyAutoConfigure()}
                  className="krypton-btn-neon rounded-xl px-4 py-2.5 text-xs font-extrabold cursor-pointer disabled:opacity-50 inline-flex items-center gap-2"
                >
                  {verifying ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4 text-[#00E5FF]" />
                  )}
                  <span>{isAr ? 'تحقق وإعداد تلقائي (Verify & Auto Configure)' : 'Verify & Auto Configure'}</span>
                </button>

                {discoveredModels.length > 0 && (
                  <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                    <span className="text-[11px] text-[#94A3B8] whitespace-nowrap">{isAr ? 'النموذج الافتراضي:' : 'Default Model:'}</span>
                    <select
                      value={draft.modelName}
                      onChange={(e) => setDraft({ ...draft, modelName: e.target.value })}
                      className="w-full rounded-xl border border-[#00E5FF]/40 bg-[#080B16] px-3 py-1.5 text-xs text-[#00E5FF] font-mono"
                    >
                      {discoveredModels.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Verification Result Readout */}
              {verifyResult && (
                <div
                  className={`rounded-xl border px-4 py-3 text-xs font-mono-tabular space-y-1 ${
                    verifyResult.ok
                      ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                      : 'border-red-400/35 bg-red-500/10 text-red-200'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span className="inline-flex items-center gap-1.5">
                      {verifyResult.ok ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <AlertTriangle className="h-4 w-4 text-red-400" />}
                      <span>{verifyResult.ok ? 'Connection Verified Successfully' : 'Verification Failed'}</span>
                    </span>
                    <span>HTTP {verifyResult.httpStatus ?? 'ERR'} · {verifyResult.latencyMs}ms</span>
                  </div>
                  <div className="text-[11px] font-sans opacity-90">{verifyResult.message || verifyResult.error}</div>
                </div>
              )}

              {/* Advanced Settings Accordion */}
              <div className="border-t border-white/10 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((p) => !p)}
                  className="text-xs font-semibold text-[#00E5FF] hover:underline cursor-pointer inline-flex items-center gap-1"
                >
                  <span>{showAdvanced ? (isAr ? 'إخفاء الإعدادات المتقدمة' : 'Hide Advanced Settings') : (isAr ? 'عرض الإعدادات المتقدمة (Base URL, Endpoints, Headers)' : 'Show Advanced Settings (Base URL, Endpoints, Headers)')}</span>
                </button>

                {showAdvanced && (
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl border border-white/10 bg-[#080B16]">
                    <label className="space-y-1">
                      <span className="text-[#CBD5E1] font-semibold">Base URL (HTTPS) *</span>
                      <input required type="url" value={draft.baseUrl} onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })} className="w-full rounded-xl border border-white/15 bg-[#0B1020] px-3 py-2 font-mono text-[#F8FAFC]" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[#CBD5E1] font-semibold">Endpoint</span>
                      <input value={draft.endpoint} onChange={(e) => setDraft({ ...draft, endpoint: e.target.value })} className="w-full rounded-xl border border-white/15 bg-[#0B1020] px-3 py-2 font-mono text-[#F8FAFC]" />
                    </label>

                    <label className="space-y-1">
                      <span className="text-[#CBD5E1] font-semibold">HTTP Method</span>
                      <select value={draft.httpMethod} onChange={(e) => setDraft({ ...draft, httpMethod: e.target.value as ApiCredentialHttpMethod })} className="w-full rounded-xl border border-white/15 bg-[#0B1020] px-3 py-2 text-[#F8FAFC]">
                        {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => <option key={m} value={m}>{m}</option>)}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[#CBD5E1] font-semibold">Auth Method</span>
                      <select value={draft.authMethod} onChange={(e) => setDraft({ ...draft, authMethod: e.target.value as ApiCredentialAuthMethod })} className="w-full rounded-xl border border-white/15 bg-[#0B1020] px-3 py-2 text-[#F8FAFC]">
                        <option value="bearer">Bearer Token</option>
                        <option value="api_key_header">API Key Header</option>
                        <option value="query_param">Query Parameter</option>
                        <option value="none">None</option>
                      </select>
                    </label>

                    <label className="space-y-1">
                      <span className="text-[#CBD5E1] font-semibold">Auth Header / Param Name</span>
                      <input value={draft.authHeader} onChange={(e) => setDraft({ ...draft, authHeader: e.target.value })} className="w-full rounded-xl border border-white/15 bg-[#0B1020] px-3 py-2 font-mono text-[#F8FAFC]" />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[#CBD5E1] font-semibold">Environment Variable Fallback</span>
                      <input value={draft.envVarName} onChange={(e) => setDraft({ ...draft, envVarName: e.target.value })} placeholder="MY_API_KEY_ENV" className="w-full rounded-xl border border-white/15 bg-[#0B1020] px-3 py-2 font-mono text-[#F8FAFC]" />
                    </label>
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
              <button type="button" onClick={() => setDraft(null)} className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-[#E2E8F0] cursor-pointer">
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button type="submit" disabled={busy === 'save'} className="krypton-btn-neon rounded-xl px-5 py-2.5 text-xs font-extrabold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5">
                {busy === 'save' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{isAr ? 'حفظ مشفر آمن' : 'Save Encrypted Securely'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Details Modal */}
      {detailTarget && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#0B1020] p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <h3 className="text-sm font-extrabold text-[#F8FAFC]">{detailTarget.name}</h3>
              <button type="button" onClick={() => setDetailTarget(null)} className="text-[#94A3B8] hover:text-white cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[#CBD5E1]">
              <div><span className="text-[#64748B]">Type:</span> {detailTarget.serviceType}</div>
              <div><span className="text-[#64748B]">Key Source:</span> {detailTarget.keySource}</div>
              <div><span className="text-[#64748B]">Requests:</span> {detailTarget.totalRequests}</div>
              <div><span className="text-[#64748B]">Errors:</span> {detailTarget.totalErrors}</div>
              <div><span className="text-[#64748B]">Avg Latency:</span> {detailTarget.avgLatencyMs}ms</div>
              <div><span className="text-[#64748B]">Timeout:</span> {detailTarget.timeoutMs}ms</div>
              <div className="col-span-2"><span className="text-[#64748B]">Updated:</span> {detailTarget.updatedAt}</div>
              <div className="col-span-2"><span className="text-[#64748B]">Last Error:</span> {detailTarget.lastTestError || '—'}</div>
            </div>
            <p className="text-[11px] text-[#00FF87]">
              {isAr ? 'ملاحظة أمنية: لا تُعرض قيمة المفتاح الخام أبداً بعد الحفظ.' : 'Security note: Raw API key values are never returned after saving.'}
            </p>
          </div>
        </div>
      )}

      {/* Rotate Modal */}
      {rotateTarget && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#00E5FF]/35 bg-[#0B1020] p-5 space-y-4">
            <h3 className="text-sm font-extrabold text-[#F8FAFC]">{isAr ? 'تدوير مفتاح API' : 'Rotate API Key'}: {rotateTarget.name}</h3>
            <input
              type="password"
              value={rotateValue}
              onChange={(e) => setRotateValue(e.target.value)}
              placeholder="Enter new secret API key..."
              className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3 py-2 text-xs font-mono text-[#F8FAFC]"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRotateTarget(null)} className="rounded-xl border border-white/15 px-4 py-2 text-xs text-[#E2E8F0] cursor-pointer">{isAr ? 'إلغاء' : 'Cancel'}</button>
              <button type="button" onClick={() => void handleRotate()} disabled={!rotateValue.trim() || busy === `rotate:${rotateTarget.id}`} className="krypton-btn-neon rounded-xl px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-50">{isAr ? 'حفظ المفتاح الجديد' : 'Save New Key'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#EF4444]/40 bg-[#0B1020] p-5 space-y-4">
            <h3 className="text-sm font-extrabold text-[#F8FAFC]">{isAr ? 'تأكيد حذف المفتاح' : 'Confirm Delete Credential'}</h3>
            <p className="text-xs text-[#CBD5E1]">
              {isAr ? 'هل أنت متأكد من حذف' : 'Permanently delete'} <strong className="text-white">{deleteTarget.name}</strong>?
              {(deleteTarget.associatedProviderId || deleteTarget.associatedService) && (
                <span className="block mt-2 text-[#FCD34D]">
                  {isAr ? 'تحذير: هذا المفتاح مرتبط بخدمة وسيتم فك الارتباط تلقائياً.' : 'Warning: This credential is linked to a service and will be unlinked automatically.'}
                </span>
              )}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} className="rounded-xl border border-white/15 px-4 py-2 text-xs text-[#E2E8F0] cursor-pointer">{isAr ? 'إلغاء' : 'Cancel'}</button>
              <button type="button" onClick={() => void handleDelete(deleteTarget.id)} disabled={busy === `del:${deleteTarget.id}`} className="rounded-xl bg-[#EF4444] px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50">{isAr ? 'تأكيد الحذف' : 'Confirm Delete'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
