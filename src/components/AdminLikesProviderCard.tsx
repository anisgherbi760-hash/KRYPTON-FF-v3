import {
  CheckCircle2,
  Heart,
  KeyRound,
  Loader2,
  RefreshCw,
  Save,
  Server,
  ShieldCheck,
  XCircle,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import type {
  ApiAuthType,
  ApiHttpMethod,
  ApiRegionCode,
  FreeFireLikesLog,
  FreeFireLikesProviderPublicConfig,
  FreeFireLikesTestResult,
} from '../types/krypton.ts';

interface AdminLikesProviderCardProps {
  authToken: string | null;
  onUpdated: () => void;
  onNotice: (msg: string) => void;
  onError: (msg: string | null) => void;
}

const REGION_LIST: ApiRegionCode[] = ['AUTO', 'ME', 'EU', 'IND', 'BD', 'BR', 'SG', 'ID', 'TH'];

export function AdminLikesProviderCard({
  authToken,
  onUpdated,
  onNotice,
  onError,
}: AdminLikesProviderCardProps) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const [provider, setProvider] = useState<FreeFireLikesProviderPublicConfig | null>(null);
  const [logs, setLogs] = useState<FreeFireLikesLog[]>([]);
  const [testResult, setTestResult] = useState<FreeFireLikesTestResult | null>(null);

  const [enabled, setEnabled] = useState(false);
  const [name, setName] = useState('Free Fire Likes API');
  const [baseUrl, setBaseUrl] = useState('');
  const [endpoint, setEndpoint] = useState('/likes');
  const [httpMethod, setHttpMethod] = useState<ApiHttpMethod>('POST');
  const [authType, setAuthType] = useState<ApiAuthType>('none');
  const [authParamName, setAuthParamName] = useState('X-API-Key');
  const [apiKey, setApiKey] = useState('');
  const [clearApiKey, setClearApiKey] = useState(false);
  const [uidParam, setUidParam] = useState('uid');
  const [countParam, setCountParam] = useState('count');
  const [regionParam, setRegionParam] = useState('region');
  const [timeoutMs, setTimeoutMs] = useState(12000);
  const [supportedRegions, setSupportedRegions] = useState<ApiRegionCode[]>([
    'AUTO',
    'ME',
    'EU',
    'IND',
    'BD',
    'BR',
    'SG',
    'ID',
    'TH',
  ]);
  const [testUid, setTestUid] = useState('338277714');

  const hydrateForm = (p: FreeFireLikesProviderPublicConfig) => {
    setProvider(p);
    setEnabled(Boolean(p.enabled));
    setName(p.name || 'Free Fire Likes API');
    setBaseUrl(p.baseUrl || '');
    setEndpoint(p.endpoint || '/likes');
    setHttpMethod(p.httpMethod === 'GET' ? 'GET' : 'POST');
    setAuthType(p.authType || 'none');
    setAuthParamName(p.authParamName || 'X-API-Key');
    setApiKey('');
    setClearApiKey(false);
    setUidParam(p.requestParams?.uidParam || 'uid');
    setCountParam(p.requestParams?.countParam || 'count');
    setRegionParam(p.requestParams?.regionParam ?? 'region');
    setTimeoutMs(p.timeoutMs || 12000);
    setSupportedRegions(
      Array.isArray(p.supportedRegions) && p.supportedRegions.length > 0
        ? p.supportedRegions
        : ['AUTO', 'ME', 'EU', 'IND', 'BD']
    );
  };

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/admin/likes-provider'), {
        cache: 'no-store',
        headers: getAuthHeaders(authToken),
        credentials: 'include',
      });
      const parsed = await readJsonSafe<{
        provider?: FreeFireLikesProviderPublicConfig;
        logs?: FreeFireLikesLog[];
        error?: string;
      }>(res);
      if (parsed.ok && parsed.data?.provider) {
        hydrateForm(parsed.data.provider);
        setLogs(Array.isArray(parsed.data.logs) ? parsed.data.logs : []);
      } else if (parsed.error) {
        onError(parsed.error);
      }
    } finally {
      setLoading(false);
    }
  }, [authToken, onError]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    onError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/likes-provider'), {
        method: 'PUT',
        cache: 'no-store',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(authToken),
        },
        body: JSON.stringify({
          enabled,
          name: name.trim(),
          baseUrl: baseUrl.trim(),
          endpoint: endpoint.trim(),
          httpMethod,
          authType,
          authParamName: authParamName.trim(),
          apiKey: apiKey.trim() || undefined,
          clearApiKey,
          requestParams: {
            uidParam: uidParam.trim() || 'uid',
            countParam: countParam.trim() || 'count',
            regionParam: regionParam.trim(),
          },
          supportedRegions,
          timeoutMs,
        }),
      });
      const parsed = await readJsonSafe<{
        ok?: boolean;
        provider?: FreeFireLikesProviderPublicConfig;
        error?: string;
      }>(res);
      if (!res.ok || !parsed.data?.ok || !parsed.data.provider) {
        onError(parsed.error || 'فشل حفظ إعدادات مزود الإعجابات.');
        return;
      }
      hydrateForm(parsed.data.provider);
      onNotice('تم حفظ وتشفير إعدادات مزود إعجابات Free Fire بنجاح.');
      onUpdated();
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    onError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/likes-provider/test'), {
        method: 'POST',
        cache: 'no-store',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(authToken),
        },
        body: JSON.stringify({
          uid: testUid.trim() || '338277714',
          count: 25,
          region: 'AUTO',
        }),
      });
      const parsed = await readJsonSafe<{
        test?: FreeFireLikesTestResult;
        provider?: FreeFireLikesProviderPublicConfig;
        error?: string;
      }>(res);
      if (parsed.data?.test) {
        setTestResult(parsed.data.test);
        if (parsed.data.provider) hydrateForm(parsed.data.provider);
        if (parsed.data.test.ok) {
          onNotice(parsed.data.test.message);
        }
      } else {
        onError(parsed.error || 'فشل اختبار الاتصال بمزود الإعجابات.');
      }
    } finally {
      setTesting(false);
    }
  };

  const toggleRegion = (reg: ApiRegionCode) => {
    setSupportedRegions((prev) => {
      if (prev.includes(reg)) {
        return prev.length > 1 ? prev.filter((r) => r !== reg) : prev;
      }
      return [...prev, reg];
    });
  };

  return (
    <div className="rounded-2xl krypton-surface-elevated p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/35">
            <Heart className="h-5 w-5 text-[#00E5FF]" />
          </div>
          <div>
            <h3 className="font-display text-base sm:text-lg font-bold text-[#F8FAFC]">
              إدارة مزوّد إعجابات Free Fire (Likes API)
            </h3>
            <p className="text-xs text-[#94A3B8]">
              ربط وتشفير مزود إرسال الإعجابات الفعلي (25 / 50 / 100) على الخادم فقط
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadConfig()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#080B16] px-3 py-2 text-xs font-medium text-[#F8FAFC] hover:border-[#00E5FF]/50 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>تحديث</span>
        </button>
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#080B16]/80 p-3.5">
          <div className="flex items-center gap-2 text-xs">
            <Server className="h-4 w-4 text-[#00E5FF]" />
            <span className="font-semibold text-[#F8FAFC]">تفعيل خدمة إرسال الإعجابات</span>
            {provider?.source === 'env' && (
              <span className="text-[11px] text-[#00E5FF]">(مضبوط عبر متغيرات البيئة)</span>
            )}
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#00E5FF] cursor-pointer"
            />
            <span className={enabled ? 'text-[#00E5FF]' : 'text-[#94A3B8]'}>
              {enabled ? 'مفعّل' : 'متوقف'}
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-xs text-[#94A3B8]">اسم المزوّد</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3 py-2 text-xs text-white focus:border-[#00E5FF] focus:outline-none"
              placeholder="Free Fire Likes API"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-[#94A3B8]">Base URL (HTTPS)</label>
            <input
              type="url"
              dir="ltr"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3 py-2 text-xs font-mono text-white focus:border-[#00E5FF] focus:outline-none"
              placeholder="https://api.example.com"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-[#94A3B8]">Endpoint</label>
            <input
              type="text"
              dir="ltr"
              value={endpoint}
              onChange={(e) => setEndpoint(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3 py-2 text-xs font-mono text-white focus:border-[#00E5FF] focus:outline-none"
              placeholder="/likes"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="space-y-1">
            <label className="text-xs text-[#94A3B8]">HTTP Method</label>
            <select
              value={httpMethod}
              onChange={(e) => setHttpMethod(e.target.value as ApiHttpMethod)}
              className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3 py-2 text-xs text-white focus:border-[#00E5FF] focus:outline-none"
            >
              <option value="POST">POST (JSON)</option>
              <option value="GET">GET (Query)</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-[#94A3B8]">Auth Type</label>
            <select
              value={authType}
              onChange={(e) => setAuthType(e.target.value as ApiAuthType)}
              className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3 py-2 text-xs text-white focus:border-[#00E5FF] focus:outline-none"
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
              value={authParamName}
              onChange={(e) => setAuthParamName(e.target.value)}
              disabled={authType === 'none' || authType === 'bearer'}
              className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3 py-2 text-xs font-mono text-white disabled:opacity-45"
              placeholder="X-API-Key"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-[#94A3B8] flex items-center gap-1">
              <KeyRound className="h-3 w-3 text-[#00E5FF]" />
              <span>
                API Key{' '}
                {provider?.hasApiKey && `(محفوظ ••••${provider.apiKeyLast4 || ''})`}
              </span>
            </label>
            <input
              type="password"
              dir="ltr"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3 py-2 text-xs font-mono text-white focus:border-[#00E5FF] focus:outline-none"
              placeholder={provider?.hasApiKey ? 'اتركه فارغاً للإبقاء على المفتاح' : 'أدخل مفتاح API'}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="space-y-1">
            <label className="text-xs text-[#94A3B8]">UID Param</label>
            <input
              type="text"
              dir="ltr"
              value={uidParam}
              onChange={(e) => setUidParam(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3 py-2 text-xs font-mono text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-[#94A3B8]">Count Param</label>
            <input
              type="text"
              dir="ltr"
              value={countParam}
              onChange={(e) => setCountParam(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3 py-2 text-xs font-mono text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-[#94A3B8]">Region Param</label>
            <input
              type="text"
              dir="ltr"
              value={regionParam}
              onChange={(e) => setRegionParam(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3 py-2 text-xs font-mono text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-[#94A3B8]">Timeout (ms)</label>
            <input
              type="number"
              min={2000}
              max={30000}
              value={timeoutMs}
              onChange={(e) => setTimeoutMs(Number(e.target.value) || 12000)}
              className="w-full rounded-xl border border-white/15 bg-[#080B16] px-3 py-2 text-xs font-mono text-white"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-xs text-[#94A3B8]">المناطق المدعومة</div>
          <div className="flex flex-wrap gap-1.5">
            {REGION_LIST.map((reg) => {
              const active = supportedRegions.includes(reg);
              return (
                <button
                  key={reg}
                  type="button"
                  onClick={() => toggleRegion(reg)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-mono cursor-pointer transition-colors ${
                    active
                      ? 'border-[#00E5FF] bg-[#00E5FF]/20 text-[#00E5FF]'
                      : 'border-white/10 bg-[#080B16] text-[#94A3B8]'
                  }`}
                >
                  {reg}
                </button>
              );
            })}
          </div>
        </div>

        {provider?.hasApiKey && (
          <label className="inline-flex items-center gap-2 text-xs text-[#94A3B8] cursor-pointer">
            <input
              type="checkbox"
              checked={clearApiKey}
              onChange={(e) => setClearApiKey(e.target.checked)}
              className="accent-red-500"
            />
            <span>حذف مفتاح API المخزّن حالياً</span>
          </label>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              dir="ltr"
              value={testUid}
              onChange={(e) => setTestUid(e.target.value.replace(/\D/g, '').slice(0, 12))}
              placeholder="338277714"
              className="w-32 rounded-xl border border-white/15 bg-[#080B16] px-3 py-2 text-xs font-mono text-white"
            />
            <button
              type="button"
              onClick={() => void handleTest()}
              disabled={testing || saving}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#00E5FF]/45 bg-[#080B16] px-3.5 py-2 text-xs font-bold text-[#00E5FF] hover:bg-[#00E5FF]/10 cursor-pointer disabled:opacity-50"
            >
              {testing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Zap className="h-3.5 w-3.5" />
              )}
              <span>اختبار الاتصال</span>
            </button>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#00E5FF] px-5 py-2.5 text-xs font-extrabold text-[#080B16] hover:bg-[#38EEFF] cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>حفظ وتشفير الإعدادات</span>
          </button>
        </div>
      </form>

      {testResult && (
        <div
          className={`rounded-xl border p-3.5 text-xs flex items-start gap-2.5 ${
            testResult.ok
              ? 'border-[#00E5FF]/45 bg-[#00E5FF]/10 text-[#F8FAFC]'
              : 'border-red-500/40 bg-red-500/10 text-red-200'
          }`}
        >
          {testResult.ok ? (
            <CheckCircle2 className="h-4 w-4 text-[#00E5FF] shrink-0 mt-0.5" />
          ) : (
            <XCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1 min-w-0">
            <div className="font-bold">
              {testResult.message} (HTTP {testResult.httpStatus} · {testResult.latencyMs}ms)
            </div>
            {testResult.sample && (
              <pre className="mt-1 max-h-28 overflow-auto rounded-lg bg-[#080B16] p-2 font-mono text-[10px] text-[#E2E8F0]">
                {JSON.stringify(testResult.sample, null, 2)}
              </pre>
            )}
          </div>
        </div>
      )}

      {logs.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-white/10">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#94A3B8]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#00E5FF]" />
            <span>آخر عمليات الإعجابات المسجلة ({logs.length})</span>
          </div>
          <div className="max-h-44 overflow-auto space-y-1.5">
            {logs.slice(0, 12).map((l) => (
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
