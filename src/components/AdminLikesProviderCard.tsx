import {
  CheckCircle2,
  Heart,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Save,
  Server,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import type {
  ApiAuthType,
  ApiHttpMethod,
  ApiRegionCode,
  FreeFireLikesCount,
  FreeFireLikesLog,
  FreeFireLikesProviderEntry,
  FreeFireLikesProvidersOverview,
  FreeFireLikesTestResult,
} from '../types/krypton.ts';

interface AdminLikesProviderCardProps {
  authToken: string | null;
  onUpdated: () => void;
  onNotice: (msg: string) => void;
  onError: (msg: string | null) => void;
}

const REGION_LIST: ApiRegionCode[] = ['AUTO', 'ME', 'EU', 'IND', 'BD', 'BR', 'SG', 'ID', 'TH'];
const DEFAULT_REGIONS: ApiRegionCode[] = ['AUTO', 'ME', 'EU', 'IND', 'BD', 'BR', 'SG', 'ID', 'TH'];

interface FormState {
  name: string;
  baseUrl: string;
  endpoint: string;
  httpMethod: ApiHttpMethod;
  authType: ApiAuthType;
  authParamName: string;
  apiKey: string;
  clearApiKey: boolean;
  uidParam: string;
  countParam: string;
  regionParam: string;
  timeoutMs: number;
  supportedRegions: ApiRegionCode[];
  enabled: boolean;
}

function createEmptyForm(): FormState {
  return {
    name: '',
    baseUrl: '',
    endpoint: '/likes',
    httpMethod: 'POST',
    authType: 'none',
    authParamName: 'X-API-Key',
    apiKey: '',
    clearApiKey: false,
    uidParam: 'uid',
    countParam: 'count',
    regionParam: 'region',
    timeoutMs: 12000,
    supportedRegions: [...DEFAULT_REGIONS],
    enabled: false,
  };
}

function formFromProvider(p: FreeFireLikesProviderEntry): FormState {
  return {
    name: p.name || '',
    baseUrl: p.baseUrl || '',
    endpoint: p.endpoint || '/likes',
    httpMethod: p.httpMethod === 'GET' ? 'GET' : 'POST',
    authType: p.authType || 'none',
    authParamName: p.authParamName || 'X-API-Key',
    apiKey: '',
    clearApiKey: false,
    uidParam: p.requestParams?.uidParam || 'uid',
    countParam: p.requestParams?.countParam || 'count',
    regionParam: p.requestParams?.regionParam ?? 'region',
    timeoutMs: p.timeoutMs || 12000,
    supportedRegions:
      Array.isArray(p.supportedRegions) && p.supportedRegions.length > 0
        ? p.supportedRegions
        : ['AUTO', 'ME', 'EU', 'IND', 'BD'],
    enabled: Boolean(p.enabled),
  };
}

export function AdminLikesProviderCard({
  authToken,
  onUpdated,
  onNotice,
  onError,
}: AdminLikesProviderCardProps) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyProviderId, setBusyProviderId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [providers, setProviders] = useState<FreeFireLikesProviderEntry[]>([]);
  const [logs, setLogs] = useState<FreeFireLikesLog[]>([]);
  const [encryptionConfigured, setEncryptionConfigured] = useState<boolean>(true);
  const [encryptionSource, setEncryptionSource] =
    useState<FreeFireLikesProvidersOverview['encryptionSource']>('provider_env');

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(createEmptyForm);

  const [testUid, setTestUid] = useState('338277714');
  const [testCount, setTestCount] = useState<FreeFireLikesCount>(25);
  const [testRegion, setTestRegion] = useState<ApiRegionCode>('AUTO');
  const [testResults, setTestResults] = useState<Record<string, FreeFireLikesTestResult>>({});

  const loadRegistry = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/admin/likes-providers'), {
        cache: 'no-store',
        headers: getAuthHeaders(authToken),
        credentials: 'include',
      });
      const parsed = await readJsonSafe<{
        manager?: FreeFireLikesProvidersOverview;
        error?: string;
      }>(res);
      if (parsed.ok && parsed.data?.manager) {
        const list = Array.isArray(parsed.data.manager.providers)
          ? parsed.data.manager.providers
          : [];
        setProviders(list);
        setLogs(Array.isArray(parsed.data.manager.logs) ? parsed.data.manager.logs : []);
        setEncryptionConfigured(Boolean(parsed.data.manager.encryptionConfigured));
        setEncryptionSource(parsed.data.manager.encryptionSource || 'provider_env');
        if (list.length === 0) {
          setShowForm(true);
        }
      } else if (parsed.error) {
        onError(parsed.error);
      }
    } finally {
      setLoading(false);
    }
  }, [authToken, onError]);

  useEffect(() => {
    void loadRegistry();
  }, [loadRegistry]);

  const openAddForm = () => {
    setEditingId(null);
    setForm(createEmptyForm());
    setShowForm(true);
    onError(null);
  };

  const openEditForm = (provider: FreeFireLikesProviderEntry) => {
    setEditingId(provider.id);
    setForm(formFromProvider(provider));
    setShowForm(true);
    onError(null);
  };

  const closeForm = () => {
    setEditingId(null);
    setForm(createEmptyForm());
    setShowForm(false);
  };

  const toggleRegion = (reg: ApiRegionCode) => {
    setForm((prev) => {
      if (prev.supportedRegions.includes(reg)) {
        return prev.supportedRegions.length > 1
          ? { ...prev, supportedRegions: prev.supportedRegions.filter((r) => r !== reg) }
          : prev;
      }
      return { ...prev, supportedRegions: [...prev.supportedRegions, reg] };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      onError('أدخل اسماً واضحاً لمزوّد الإعجابات.');
      return;
    }
    if (!form.baseUrl.trim()) {
      onError('أدخل رابط HTTPS صالحاً لمزوّد الإعجابات.');
      return;
    }

    setSaving(true);
    onError(null);
    try {
      const payload = {
        enabled: form.enabled,
        name: form.name.trim(),
        baseUrl: form.baseUrl.trim(),
        endpoint: form.endpoint.trim() || '/likes',
        httpMethod: form.httpMethod,
        authType: form.authType,
        authParamName: form.authParamName.trim(),
        apiKey: form.apiKey.trim() || undefined,
        clearApiKey: editingId ? form.clearApiKey : false,
        requestParams: {
          uidParam: form.uidParam.trim() || 'uid',
          countParam: form.countParam.trim() || 'count',
          regionParam: form.regionParam.trim(),
        },
        supportedRegions: form.supportedRegions,
        timeoutMs: Math.min(30000, Math.max(2000, Number(form.timeoutMs) || 12000)),
      };

      const url = editingId
        ? apiUrl(`/api/admin/likes-providers/${encodeURIComponent(editingId)}`)
        : apiUrl('/api/admin/likes-providers');
      const method = editingId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        cache: 'no-store',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(authToken),
        },
        body: JSON.stringify(payload),
      });

      const parsed = await readJsonSafe<{
        ok?: boolean;
        provider?: FreeFireLikesProviderEntry;
        error?: string;
        details?: string[];
      }>(res);

      if (!res.ok || !parsed.data?.ok || !parsed.data.provider) {
        const extra =
          Array.isArray(parsed.data?.details) && parsed.data.details.length > 0
            ? ` (${parsed.data.details.join(' | ')})`
            : '';
        onError(`${parsed.error || 'فشل حفظ مزوّد الإعجابات.'}${extra}`);
        return;
      }

      onNotice(
        editingId
          ? 'تم تحديث وتشفير إعدادات مزوّد الإعجابات بنجاح.'
          : 'تمت إضافة مزوّد الإعجابات المستقل بنجاح.'
      );
      closeForm();
      await loadRegistry();
      onUpdated();
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (provider: FreeFireLikesProviderEntry) => {
    setBusyProviderId(provider.id);
    onError(null);
    try {
      const nextEnabled = !provider.enabled;
      const res = await fetch(
        apiUrl(`/api/admin/likes-providers/${encodeURIComponent(provider.id)}/toggle`),
        {
          method: 'PATCH',
          cache: 'no-store',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...getAuthHeaders(authToken),
          },
          body: JSON.stringify({ enabled: nextEnabled }),
        }
      );
      const parsed = await readJsonSafe<{
        ok?: boolean;
        provider?: FreeFireLikesProviderEntry;
        error?: string;
      }>(res);
      if (!res.ok || !parsed.data?.ok || !parsed.data.provider) {
        onError(parsed.error || 'تعذر تغيير حالة مزوّد الإعجابات.');
        return;
      }
      setProviders((prev) =>
        prev.map((item) => (item.id === provider.id ? parsed.data!.provider! : item))
      );
      onNotice(
        nextEnabled
          ? `تم تفعيل مزوّد الإعجابات "${provider.name}".`
          : `تم تعطيل مزوّد الإعجابات "${provider.name}".`
      );
      onUpdated();
    } finally {
      setBusyProviderId(null);
    }
  };

  const handleDelete = async (provider: FreeFireLikesProviderEntry) => {
    setBusyProviderId(provider.id);
    onError(null);
    try {
      const res = await fetch(
        apiUrl(`/api/admin/likes-providers/${encodeURIComponent(provider.id)}`),
        {
          method: 'DELETE',
          cache: 'no-store',
          credentials: 'include',
          headers: getAuthHeaders(authToken),
        }
      );
      const parsed = await readJsonSafe<{ ok?: boolean; error?: string }>(res);
      if (!res.ok || !parsed.data?.ok) {
        onError(parsed.error || 'فشل حذف مزوّد الإعجابات.');
        return;
      }
      setConfirmDeleteId(null);
      if (editingId === provider.id) closeForm();
      setProviders((prev) => prev.filter((item) => item.id !== provider.id));
      onNotice(`تم حذف مزوّد الإعجابات "${provider.name}".`);
      onUpdated();
    } finally {
      setBusyProviderId(null);
    }
  };

  const handleTest = async (provider: FreeFireLikesProviderEntry) => {
    setBusyProviderId(provider.id);
    onError(null);
    try {
      const res = await fetch(
        apiUrl(`/api/admin/likes-providers/${encodeURIComponent(provider.id)}/test`),
        {
          method: 'POST',
          cache: 'no-store',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...getAuthHeaders(authToken),
          },
          body: JSON.stringify({
            uid: /^\d{6,12}$/.test(testUid.trim()) ? testUid.trim() : '338277714',
            count: testCount,
            region: testRegion,
          }),
        }
      );
      const parsed = await readJsonSafe<{
        test?: FreeFireLikesTestResult;
        provider?: FreeFireLikesProviderEntry | null;
        error?: string;
      }>(res);
      if (!res.ok || !parsed.data?.test) {
        onError(parsed.error || 'فشل اختبار الاتصال بمزوّد الإعجابات.');
        return;
      }
      setTestResults((prev) => ({ ...prev, [provider.id]: parsed.data!.test! }));
      if (parsed.data.provider) {
        setProviders((prev) =>
          prev.map((item) => (item.id === provider.id ? parsed.data!.provider! : item))
        );
      }
      if (parsed.data.test.ok) {
        onNotice(`نجح اختبار التحقق من "${provider.name}".`);
      }
    } finally {
      setBusyProviderId(null);
    }
  };

  const editingProvider = editingId
    ? providers.find((item) => item.id === editingId) || null
    : null;

  const enabledCount = providers.filter((p) => p.enabled).length;

  return (
    <div className="rounded-2xl krypton-surface-elevated p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/35">
            <Heart className="h-5 w-5 text-[#00E5FF]" />
          </div>
          <div>
            <h3 className="font-display text-base sm:text-lg font-bold text-[#F8FAFC]">
              إدارة مزوّدي إعجابات Free Fire (مستقل عن الفحص)
            </h3>
            <p className="text-xs text-[#94A3B8]">
              سجل معزول تماماً عن مزوّدي فحص الحسابات · {providers.length} مزوّد · {enabledCount}{' '}
              مفعّل
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openAddForm}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#00E5FF] px-3.5 py-2 text-xs font-extrabold text-[#080B16] hover:bg-[#38EEFF] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>إضافة مزوّد</span>
          </button>
          <button
            type="button"
            onClick={() => void loadRegistry()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-medium text-[#F8FAFC] hover:border-[#00E5FF]/50 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث</span>
          </button>
        </div>
      </div>

      {/* Transparency & Encryption Notice */}
      <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3.5 text-xs text-amber-100/90 space-y-1">
        <div className="font-bold flex flex-wrap items-center justify-between gap-2">
          <span>ملاحظة تقنية وأمنية</span>
          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#00E5FF]">
            <ShieldCheck className="h-3.5 w-3.5" />
            {encryptionConfigured
              ? `AES-256-GCM (${
                  encryptionSource === 'provider_env'
                    ? 'env'
                    : encryptionSource === 'session_fallback'
                      ? 'session'
                      : 'ephemeral'
                })`
              : 'Encryption Key Missing'}
          </span>
        </div>
        <p className="text-[11px] leading-relaxed text-amber-100/80">
          لا توجد واجهة API عامة ورسمية من Garena لزيادة الإعجابات. أي مزوّد يتم إضافته هنا يجب أن
          يكون مصرحاً به، ولا تُعرض أسماء المزوّدين أو مفاتيحهم أو روابطهم للزوار أو المستخدمين
          العاديين. لا يُعد رمز HTTP 200 وحده دليلاً على إرسال الإعجابات دون حقول تأكيد JSON صريحة.
        </p>
      </div>

      {/* Test Parameters Bar */}
      <div className="rounded-xl border border-white/10 bg-[#080B16]/75 p-3.5 flex flex-wrap items-center gap-3">
        <span className="text-xs font-semibold text-[#94A3B8]">معلمات اختبار الاتصال:</span>
        <input
          type="text"
          dir="ltr"
          value={testUid}
          onChange={(e) => setTestUid(e.target.value.replace(/\D/g, '').slice(0, 12))}
          placeholder="338277714"
          className="w-32 rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1.5 text-xs font-mono text-white focus:border-[#00E5FF] focus:outline-none"
        />
        <select
          value={testCount}
          onChange={(e) => setTestCount(Number(e.target.value) as FreeFireLikesCount)}
          className="rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1.5 text-xs font-mono text-white focus:border-[#00E5FF] focus:outline-none"
        >
          <option value={25}>25</option>
          <option value={50}>50</option>
          <option value={100}>100</option>
        </select>
        <select
          value={testRegion}
          onChange={(e) => setTestRegion(e.target.value as ApiRegionCode)}
          className="rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1.5 text-xs font-mono text-white focus:border-[#00E5FF] focus:outline-none"
        >
          {REGION_LIST.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </div>

      {/* Add / Edit Provider Form */}
      {showForm && (
        <form
          onSubmit={handleSave}
          className="rounded-xl border border-[#00E5FF]/35 bg-[#080B16]/90 p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#F8FAFC]">
              <Server className="h-4 w-4 text-[#00E5FF]" />
              <span>
                {editingId ? `تعديل مزوّد الإعجابات: ${form.name}` : 'إضافة مزوّد إعجابات جديد'}
              </span>
            </div>
            <button
              type="button"
              onClick={closeForm}
              className="rounded-lg border border-white/10 p-1.5 text-[#94A3B8] hover:text-white cursor-pointer"
              aria-label="إغلاق النموذج"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-[#94A3B8]">اسم المزوّد (للمشرف فقط)</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full rounded-xl border border-white/10 bg-[#0E1326] px-3 py-2 text-xs text-white focus:border-[#00E5FF] focus:outline-none"
                placeholder="Authorized Likes Gateway"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#94A3B8]">Base URL (HTTPS)</label>
              <input
                type="url"
                dir="ltr"
                required
                value={form.baseUrl}
                onChange={(e) => setForm((p) => ({ ...p, baseUrl: e.target.value }))}
                className="w-full min-w-0 rounded-xl border border-white/10 bg-[#0E1326] px-3 py-2 text-[10px] sm:text-[11px] font-mono tracking-tight text-white focus:border-[#00E5FF] focus:outline-none"
                placeholder="https://likes.example.com"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#94A3B8]">Endpoint</label>
              <input
                type="text"
                dir="ltr"
                value={form.endpoint}
                onChange={(e) => setForm((p) => ({ ...p, endpoint: e.target.value }))}
                className="w-full min-h-[44px] rounded-xl border border-white/10 bg-[#0E1326] px-3 py-2 text-base leading-normal font-mono tracking-normal text-white focus:border-[#00E5FF] focus:outline-none"
                placeholder="/likes"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-[#94A3B8]">HTTP Method</label>
              <select
                value={form.httpMethod}
                onChange={(e) =>
                  setForm((p) => ({ ...p, httpMethod: e.target.value as ApiHttpMethod }))
                }
                className="w-full rounded-xl border border-white/10 bg-[#0E1326] px-3 py-2 text-xs text-white focus:border-[#00E5FF] focus:outline-none"
              >
                <option value="POST">POST (JSON)</option>
                <option value="GET">GET (Query)</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#94A3B8]">Auth Type</label>
              <select
                value={form.authType}
                onChange={(e) => setForm((p) => ({ ...p, authType: e.target.value as ApiAuthType }))}
                className="w-full rounded-xl border border-white/10 bg-[#0E1326] px-3 py-2 text-xs text-white focus:border-[#00E5FF] focus:outline-none"
              >
                <option value="none">بدون مفتاح (None)</option>
                <option value="bearer">Bearer Token</option>
                <option value="header">Custom Header</option>
                <option value="query">Query Param</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#94A3B8]">Auth Header / Query Name</label>
              <input
                type="text"
                dir="ltr"
                value={form.authParamName}
                onChange={(e) => setForm((p) => ({ ...p, authParamName: e.target.value }))}
                disabled={form.authType === 'none' || form.authType === 'bearer'}
                className="w-full rounded-xl border border-white/10 bg-[#0E1326] px-3 py-2 text-xs font-mono text-white disabled:opacity-45"
                placeholder="X-API-Key"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#94A3B8] flex items-center gap-1">
                <KeyRound className="h-3 w-3 text-[#00E5FF]" />
                <span>
                  API Key{' '}
                  {editingProvider?.hasApiKey &&
                    `(محفوظ ••••${editingProvider.apiKeyLast4 || ''})`}
                </span>
              </label>
              <input
                type="password"
                dir="ltr"
                value={form.apiKey}
                onChange={(e) => setForm((p) => ({ ...p, apiKey: e.target.value }))}
                className="w-full rounded-xl border border-white/10 bg-[#0E1326] px-3 py-2 text-xs font-mono text-white focus:border-[#00E5FF] focus:outline-none"
                placeholder={
                  editingProvider?.hasApiKey
                    ? 'اتركه فارغاً للإبقاء على المفتاح'
                    : 'أدخل مفتاح API'
                }
              />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-[#94A3B8]">UID Param</label>
              <input
                type="text"
                dir="ltr"
                value={form.uidParam}
                onChange={(e) => setForm((p) => ({ ...p, uidParam: e.target.value }))}
                className="w-full rounded-xl border border-white/10 bg-[#0E1326] px-3 py-2 text-xs font-mono text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#94A3B8]">Count Param</label>
              <input
                type="text"
                dir="ltr"
                value={form.countParam}
                onChange={(e) => setForm((p) => ({ ...p, countParam: e.target.value }))}
                className="w-full rounded-xl border border-white/10 bg-[#0E1326] px-3 py-2 text-xs font-mono text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#94A3B8]">Region Param</label>
              <input
                type="text"
                dir="ltr"
                value={form.regionParam}
                onChange={(e) => setForm((p) => ({ ...p, regionParam: e.target.value }))}
                className="w-full rounded-xl border border-white/10 bg-[#0E1326] px-3 py-2 text-xs font-mono text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#94A3B8]">Timeout (ms)</label>
              <input
                type="number"
                min={2000}
                max={30000}
                value={form.timeoutMs}
                onChange={(e) =>
                  setForm((p) => ({ ...p, timeoutMs: Number(e.target.value) || 12000 }))
                }
                className="w-full rounded-xl border border-white/10 bg-[#0E1326] px-3 py-2 text-xs font-mono text-white"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs text-[#94A3B8]">المناطق المدعومة</div>
            <div className="flex flex-wrap gap-1.5">
              {REGION_LIST.map((reg) => {
                const active = form.supportedRegions.includes(reg);
                return (
                  <button
                    key={reg}
                    type="button"
                    onClick={() => toggleRegion(reg)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-mono cursor-pointer transition-colors ${
                      active
                        ? 'border-[#00E5FF] bg-[#00E5FF]/20 text-[#00E5FF]'
                        : 'border-white/10 bg-[#0E1326] text-[#94A3B8]'
                    }`}
                  >
                    {reg}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#F8FAFC] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(e) => setForm((p) => ({ ...p, enabled: e.target.checked }))}
                  className="h-4 w-4 accent-[#00E5FF]"
                />
                <span>تفعيل هذا المزوّد</span>
              </label>

              {editingProvider?.hasApiKey && (
                <label className="inline-flex items-center gap-2 text-xs text-[#94A3B8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.clearApiKey}
                    onChange={(e) => setForm((p) => ({ ...p, clearApiKey: e.target.checked }))}
                    className="accent-red-500"
                  />
                  <span>حذف مفتاح API المخزّن</span>
                </label>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={closeForm}
                className="rounded-xl border border-white/10 bg-[#0E1326] px-4 py-2 text-xs font-medium text-[#94A3B8] hover:text-white cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-[#00E5FF] px-5 py-2 text-xs font-extrabold text-[#080B16] hover:bg-[#38EEFF] cursor-pointer disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span>{editingId ? 'حفظ التعديلات' : 'إضافة وتشفير المزوّد'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Providers List */}
      {loading && providers.length === 0 ? (
        <div className="flex items-center justify-center py-8 text-xs text-[#94A3B8] gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-[#00E5FF]" />
          <span>جاري تحميل سجل مزوّدي الإعجابات...</span>
        </div>
      ) : providers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/15 bg-[#080B16]/50 p-6 text-center space-y-2">
          <div className="text-sm font-bold text-[#F8FAFC]">
            لا يوجد أي مزوّد إعجابات مضاف حالياً
          </div>
          <p className="text-xs text-[#94A3B8]">
            ستعرض صفحة /likes رسالة واضحة بأن الخدمة غير مهيأة إلى أن يقوم المشرف بإضافة وتفعيل مزوّد
            موثّق واختبار استجابته بنجاح.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {providers.map((p) => {
            const busy = busyProviderId === p.id;
            const tr = testResults[p.id];
            const statusTone = !p.enabled
              ? 'border-white/10 bg-white/5 text-[#94A3B8]'
              : p.lastStatus === 'ok'
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                : p.lastStatus === 'error'
                  ? 'border-red-500/35 bg-red-500/10 text-red-300'
                  : 'border-amber-400/35 bg-amber-500/10 text-amber-200';
            const statusLabel = !p.enabled
              ? 'معطّل'
              : p.lastStatus === 'ok'
                ? 'متصل'
                : p.lastStatus === 'error'
                  ? 'خطأ'
                  : 'لم يُختبر';

            return (
              <div
                key={p.id}
                className={`rounded-xl border p-4 space-y-3 transition-colors ${
                  p.enabled
                    ? 'border-[#00E5FF]/25 bg-[#080B16]/85'
                    : 'border-white/10 bg-[#080B16]/55 opacity-90'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-[#F8FAFC]">{p.name}</span>
                      <span
                        className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold ${statusTone}`}
                      >
                        {statusLabel}
                      </span>
                      <span className="rounded-lg border border-white/10 bg-[#0E1326] px-2 py-0.5 font-mono text-[10px] text-[#CBD5E1]">
                        {p.httpMethod}
                      </span>
                      {p.hasApiKey && (
                        <span className="rounded-lg border border-[#00E5FF]/25 bg-[#00E5FF]/10 px-2 py-0.5 font-mono text-[10px] text-[#00E5FF]">
                          Key ••••{p.apiKeyLast4 || ''}
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-[11px] text-[#94A3B8] break-all" dir="ltr">
                      {p.baseUrl}
                      {p.endpoint}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggle(p)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-50 ${
                        p.enabled
                          ? 'border-amber-400/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
                          : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                      <span>{p.enabled ? 'تعطيل' : 'تفعيل'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleTest(p)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#00E5FF]/40 bg-[#0E1326] px-2.5 py-1.5 text-[11px] font-bold text-[#00E5FF] hover:bg-[#00E5FF]/10 cursor-pointer disabled:opacity-50"
                    >
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Zap className="h-3.5 w-3.5" />
                      )}
                      <span>اختبار</span>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => openEditForm(p)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1.5 text-[11px] font-medium text-[#E2E8F0] hover:border-white/30 cursor-pointer disabled:opacity-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>تعديل</span>
                    </button>

                    {confirmDeleteId === p.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDelete(p)}
                          className="rounded-lg bg-red-500 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-red-400 cursor-pointer disabled:opacity-50"
                        >
                          تأكيد الحذف
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-white/10 px-2 py-1.5 text-[11px] text-[#94A3B8] hover:text-white cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmDeleteId(p.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-[11px] font-medium text-red-300 hover:bg-red-500/20 cursor-pointer disabled:opacity-50"
                        aria-label={`حذف ${p.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>حذف</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Telemetry row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] pt-2 border-t border-white/5">
                  <div className="text-[#94A3B8]">
                    HTTP:{' '}
                    <span className="font-mono text-[#F8FAFC]">{p.lastHttpStatus ?? '—'}</span>
                  </div>
                  <div className="text-[#94A3B8]">
                    السرعة:{' '}
                    <span className="font-mono text-[#F8FAFC]">
                      {p.lastLatencyMs != null ? `${p.lastLatencyMs}ms` : '—'}
                    </span>
                  </div>
                  <div className="text-[#94A3B8]">
                    نجاح:{' '}
                    <span className="font-mono text-emerald-300">{p.successCount ?? 0}</span>
                  </div>
                  <div className="text-[#94A3B8]">
                    فشل: <span className="font-mono text-red-300">{p.failedCount ?? 0}</span>
                  </div>
                </div>

                {(p.lastResponseSummary || p.lastError) && (
                  <div className="space-y-1 text-[11px]">
                    {p.lastResponseSummary && (
                      <div className="rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1.5 text-[#CBD5E1] font-mono break-all">
                        آخر استجابة: {p.lastResponseSummary}
                      </div>
                    )}
                    {p.lastError && (
                      <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-red-200 break-all">
                        آخر خطأ: {p.lastError}
                      </div>
                    )}
                  </div>
                )}

                {tr && (
                  <div
                    className={`rounded-lg border p-3 text-xs flex items-start gap-2 ${
                      tr.ok
                        ? 'border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#F8FAFC]'
                        : 'border-red-500/35 bg-red-500/10 text-red-200'
                    }`}
                  >
                    {tr.ok ? (
                      <CheckCircle2 className="h-4 w-4 text-[#00E5FF] shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="font-bold">
                        {tr.message} (HTTP {tr.httpStatus} · {tr.latencyMs}ms)
                      </div>
                      {tr.sample && (
                        <pre className="mt-1 max-h-28 overflow-auto rounded-lg bg-[#080B16] p-2 font-mono text-[10px] text-[#E2E8F0]">
                          {JSON.stringify(tr.sample, null, 2)}
                        </pre>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Recent Logs */}
      {logs.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-white/10">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#94A3B8]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#00E5FF]" />
            <span>آخر عمليات الإعجابات المسجلة ({logs.length})</span>
          </div>
          <div className="max-h-48 overflow-auto space-y-1.5">
            {logs.slice(0, 15).map((l) => (
              <div
                key={l.id}
                className="rounded-lg border border-white/10 bg-[#080B16]/75 px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full ${l.success ? 'bg-[#00E5FF]' : 'bg-red-400'}`}
                  />
                  <span className="font-mono font-bold text-white" dir="ltr">
                    {l.uid}
                  </span>
                  <span className="text-[#00E5FF] font-mono">+{l.countRequested}</span>
                  <span className="text-[#94A3B8]">({l.region})</span>
                </div>
                <span className={l.success ? 'text-[#E2E8F0]' : 'text-red-300'}>
                  {l.success
                    ? `${l.likesAdded ?? l.countRequested} Likes · ${l.latencyMs ?? 0}ms`
                    : l.errorMessage || 'Failed'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
