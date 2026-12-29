import {
  Ban,
  BookOpen,
  Check,
  Copy,
  KeyRound,
  Loader2,
  Plus,
  Power,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';

interface GatewayKeyRow {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  rateLimitPerMinute: number;
  enabled: boolean;
  status: 'active' | 'disabled' | 'revoked';
  createdAt: string;
  lastUsedAt: string | null;
  totalRequests: number;
  successCount: number;
  failureCount: number;
  avgLatencyMs: number;
}

interface GatewayPayload {
  summary: {
    totalKeys: number;
    activeKeys: number;
    disabledKeys: number;
    revokedKeys: number;
    totalRequests: number;
    totalSuccess: number;
    totalFailures: number;
    successRate: number;
    avgLatencyMs: number;
  };
  keys: GatewayKeyRow[];
  recentLogs: Array<{
    id: string;
    keyPrefix: string;
    endpoint: string;
    method: string;
    status: number;
    success: boolean;
    latencyMs: number;
    errorCode?: string;
    timestamp: string;
  }>;
  documentation: {
    authHeader: string;
    endpoints: Array<{
      method: string;
      path: string;
      scope: string;
      params: string;
      example: string;
    }>;
    errorCodes: Array<{ code: string; status: number; desc: string }>;
  };
}

interface AdminApiGatewayPanelProps {
  authToken?: string | null;
  lang: 'ar' | 'en' | 'fr';
}

export function AdminApiGatewayPanel({ authToken, lang }: AdminApiGatewayPanelProps) {
  const isAr = lang === 'ar';
  const [data, setData] = useState<GatewayPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [rateLimit, setRateLimit] = useState(60);
  const [scopes, setScopes] = useState<string[]>(['freefire:read', 'stats:read']);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadGateway = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/gateway'), {
        credentials: 'include',
        headers: getAuthHeaders(authToken),
        cache: 'no-store',
      });
      const parsed = await readJsonSafe<GatewayPayload & { error?: string }>(res);
      if (!res.ok || !parsed.data?.summary) {
        setError(parsed.data?.error || 'Failed to load API Gateway analytics.');
        return;
      }
      setData(parsed.data);
    } catch {
      setError('Network error loading API Gateway.');
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    void loadGateway();
  }, [loadGateway]);

  const toggleScope = (scope: string) => {
    setScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || scopes.length === 0) return;
    setCreating(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/gateway/keys'), {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(authToken),
        },
        body: JSON.stringify({
          name: name.trim(),
          scopes,
          rateLimitPerMinute: Number(rateLimit) || 60,
        }),
      });
      const parsed = await readJsonSafe<{ plaintextKey?: string; error?: string }>(res);
      if (!res.ok || !parsed.data?.plaintextKey) {
        setError(parsed.data?.error || 'Could not create API key.');
        return;
      }
      setRevealedKey(parsed.data.plaintextKey);
      setCopied(false);
      setName('');
      await loadGateway();
    } catch {
      setError('Network error creating API key.');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleEnabled = async (key: GatewayKeyRow) => {
    const res = await fetch(apiUrl(`/api/admin/gateway/keys/${encodeURIComponent(key.id)}`), {
      method: 'PATCH',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeaders(authToken),
      },
      body: JSON.stringify({ enabled: !key.enabled }),
    });
    if (res.ok) await loadGateway();
  };

  const handleRevoke = async (key: GatewayKeyRow) => {
    const res = await fetch(
      apiUrl(`/api/admin/gateway/keys/${encodeURIComponent(key.id)}/revoke`),
      {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(authToken),
      }
    );
    if (res.ok) await loadGateway();
  };

  const handleDelete = async (key: GatewayKeyRow) => {
    const res = await fetch(apiUrl(`/api/admin/gateway/keys/${encodeURIComponent(key.id)}`), {
      method: 'DELETE',
      credentials: 'include',
      headers: getAuthHeaders(authToken),
    });
    if (res.ok) await loadGateway();
  };

  const handleCopy = async () => {
    if (!revealedKey) return;
    try {
      await navigator.clipboard.writeText(revealedKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-white/10 bg-[#0E1326] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-[#FF8C33]" />
            <div>
              <h3 className="font-display text-base font-bold text-[#F8FAFC]">
                {isAr ? 'بوابة KRYPTON API Gateway' : 'KRYPTON API Gateway'}
              </h3>
              <p className="text-xs text-[#94A3B8]">
                {isAr
                  ? 'مفاتيح API موحدة ومشفرة (SHA-256) مع تحديد الصلاحيات وRate Limiting وحماية مفاتيح المزودين الأصلية'
                  : 'Unified hashed API keys (SHA-256) with scopes, rate limits, and zero exposure of upstream provider keys.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadGateway()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#080B16] px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] hover:border-[#00E5FF]/50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isAr ? 'تحديث' : 'Refresh'}</span>
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
            {error}
          </div>
        )}

        {data && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl border border-white/10 bg-[#080B16] p-3">
              <div className="text-[#94A3B8]">{isAr ? 'المفاتيح النشطة' : 'Active Keys'}</div>
              <div className="mt-1 font-mono-tabular text-lg font-bold text-[#00FF87]">
                {data.summary.activeKeys} / {data.summary.totalKeys}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#080B16] p-3">
              <div className="text-[#94A3B8]">{isAr ? 'إجمالي الطلبات' : 'Total Requests'}</div>
              <div className="mt-1 font-mono-tabular text-lg font-bold text-[#00E5FF]">
                {data.summary.totalRequests.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#080B16] p-3">
              <div className="text-[#94A3B8]">{isAr ? 'نسبة النجاح' : 'Success Rate'}</div>
              <div className="mt-1 font-mono-tabular text-lg font-bold text-[#F8FAFC]">
                {data.summary.successRate}%
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#080B16] p-3">
              <div className="text-[#94A3B8]">{isAr ? 'متوسط الاستجابة' : 'Avg Latency'}</div>
              <div className="mt-1 font-mono-tabular text-lg font-bold text-[#FF8C33]">
                {data.summary.avgLatencyMs} ms
              </div>
            </div>
          </div>
        )}

        {/* Create new API key */}
        <form onSubmit={(e) => void handleCreate(e)} className="rounded-xl border border-white/10 bg-[#080B16] p-4 space-y-3">
          <div className="text-xs font-bold text-[#F8FAFC]">
            {isAr ? 'إنشاء مفتاح API جديد' : 'Create New API Key'}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isAr ? 'اسم المفتاح (مثال: Discord Bot)' : 'Key name (e.g. Discord Bot)'}
              className="md:col-span-5 min-h-[40px] rounded-xl border border-white/10 bg-[#0E1326] px-3 text-xs text-[#F8FAFC]"
              required
            />
            <input
              type="number"
              min={1}
              max={600}
              value={rateLimit}
              onChange={(e) => setRateLimit(Number(e.target.value))}
              className="md:col-span-2 min-h-[40px] rounded-xl border border-white/10 bg-[#0E1326] px-3 text-xs font-mono-tabular text-[#F8FAFC]"
              title="Rate limit per minute"
            />
            <div className="md:col-span-5 flex flex-wrap items-center gap-1.5">
              {(['freefire:read', 'pubg:read', 'stats:read'] as const).map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => toggleScope(sc)}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-mono-tabular cursor-pointer ${
                    scopes.includes(sc)
                      ? 'border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF]'
                      : 'border-white/10 bg-[#0E1326] text-[#94A3B8]'
                  }`}
                >
                  {sc}
                </button>
              ))}
              <button
                type="submit"
                disabled={creating || !name.trim() || scopes.length === 0}
                className="ms-auto inline-flex items-center gap-1.5 rounded-xl bg-[#00E5FF] px-3.5 py-2 text-xs font-bold text-[#080B16] disabled:opacity-50 cursor-pointer"
              >
                {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                <span>{isAr ? 'إنشاء' : 'Create'}</span>
              </button>
            </div>
          </div>

          {revealedKey && (
            <div className="rounded-xl border border-[#00FF87]/40 bg-[#00FF87]/10 p-3 space-y-1.5">
              <div className="text-[11px] font-bold text-[#00FF87]">
                {isAr
                  ? 'انسخ هذا المفتاح الآن — لن يظهر مرة أخرى:'
                  : 'Copy this key now — it will never be shown again:'}
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 truncate rounded-lg bg-black/40 px-2.5 py-1.5 text-xs font-mono-tabular text-[#F8FAFC]">
                  {revealedKey}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0E1326] px-2.5 py-1.5 text-xs text-[#F8FAFC] cursor-pointer"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-[#00FF87]" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          )}
        </form>

        {/* Keys Table */}
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full text-start text-xs font-mono-tabular">
            <thead className="bg-[#080B16] text-[#94A3B8]">
              <tr>
                <th className="py-2.5 px-3 text-start">{isAr ? 'الاسم / البادئة' : 'Name / Prefix'}</th>
                <th className="py-2.5 px-3 text-start">{isAr ? 'الصلاحيات' : 'Scopes'}</th>
                <th className="py-2.5 px-3 text-start">{isAr ? 'الحد/دقيقة' : 'Rate/min'}</th>
                <th className="py-2.5 px-3 text-start">{isAr ? 'الاستخدام' : 'Usage'}</th>
                <th className="py-2.5 px-3 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                <th className="py-2.5 px-3 text-end">{isAr ? 'إجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {(data?.keys || []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-[#94A3B8] font-sans">
                    {loading
                      ? isAr ? 'جاري التحميل...' : 'Loading...'
                      : isAr ? 'لا توجد مفاتيح API بعد.' : 'No API keys created yet.'}
                  </td>
                </tr>
              ) : (
                data!.keys.map((k) => (
                  <tr key={k.id}>
                    <td className="py-2.5 px-3">
                      <div className="font-sans font-bold text-[#F8FAFC]">{k.name}</div>
                      <div className="text-[11px] text-[#94A3B8]">{k.keyPrefix}•••</div>
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-[#00E5FF]">
                      {k.scopes.join(', ')}
                    </td>
                    <td className="py-2.5 px-3">{k.rateLimitPerMinute}/m</td>
                    <td className="py-2.5 px-3">
                      {k.totalRequests} ({k.successCount} ok / {k.failureCount} err)
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                          k.status === 'active'
                            ? 'bg-[#00FF87]/15 text-[#00FF87]'
                            : k.status === 'revoked'
                            ? 'bg-red-500/15 text-red-300'
                            : 'bg-amber-400/15 text-amber-300'
                        }`}
                      >
                        {k.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-end">
                      <div className="inline-flex items-center gap-1.5">
                        {k.status !== 'revoked' && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleToggleEnabled(k)}
                              title={k.enabled ? 'Disable' : 'Enable'}
                              className="rounded-lg border border-white/10 p-1.5 text-[#CBD5E1] hover:border-[#00E5FF]/50 cursor-pointer"
                            >
                              <Power className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleRevoke(k)}
                              title="Revoke"
                              className="rounded-lg border border-amber-400/25 p-1.5 text-amber-300 hover:bg-amber-400/10 cursor-pointer"
                            >
                              <Ban className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDelete(k)}
                          title="Delete"
                          className="rounded-lg border border-red-500/25 p-1.5 text-red-300 hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Built-in API Documentation */}
      {data?.documentation && (
        <div className="rounded-2xl border border-white/10 bg-[#0E1326] p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#F8FAFC]">
            <BookOpen className="h-4 w-4 text-[#00E5FF]" />
            <span>{isAr ? 'توثيق API Gateway الموحّد' : 'Unified API Gateway Documentation'}</span>
          </div>
          <div className="rounded-lg bg-[#080B16] border border-white/10 px-3 py-2 text-xs font-mono-tabular text-[#00E5FF]">
            {data.documentation.authHeader}
          </div>
          <div className="space-y-2.5">
            {data.documentation.endpoints.map((ep) => (
              <div key={ep.path} className="rounded-xl border border-white/10 bg-[#080B16] p-3 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tabular">
                  <span className="rounded bg-[#00FF87]/15 px-1.5 py-0.5 font-bold text-[#00FF87]">{ep.method}</span>
                  <span className="font-bold text-[#F8FAFC]">{ep.path}</span>
                  <span className="text-[#94A3B8]">scope: {ep.scope}</span>
                </div>
                <div className="text-[11px] text-[#94A3B8]">{ep.params}</div>
                <code className="block overflow-x-auto text-[11px] text-[#00E5FF]">{ep.example}</code>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
