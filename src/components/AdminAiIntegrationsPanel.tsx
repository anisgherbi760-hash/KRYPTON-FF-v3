import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import type { SupportedLanguage } from '../lib/i18n.ts';
import type {
  AiIntegrationProviderId,
  AiIntegrationPublicProvider,
  AiIntegrationsOverview,
  AiIntegrationTestResult,
} from '../types/krypton.ts';

interface AdminAiIntegrationsPanelProps {
  authToken: string | null;
  lang: SupportedLanguage;
  onUpdated?: (overview: AiIntegrationsOverview) => void;
}

interface ProviderDraftState {
  enabled: boolean;
  model: string;
  customModel: string;
  baseUrl: string;
  apiKeyInput: string;
  timeoutMs: string;
  maxOutputTokens: string;
  temperature: string;
}

function buildDraft(prov: AiIntegrationPublicProvider): ProviderDraftState {
  const isPreset = prov.defaultModels.includes(prov.model);
  return {
    enabled: prov.enabled,
    model: isPreset ? prov.model : '__custom__',
    customModel: isPreset ? '' : prov.model,
    baseUrl: prov.baseUrl,
    apiKeyInput: '',
    timeoutMs: String(prov.timeoutMs ?? 20000),
    maxOutputTokens: String(prov.maxOutputTokens ?? 1024),
    temperature: String(prov.temperature ?? 0.3),
  };
}

export function AdminAiIntegrationsPanel({
  authToken,
  lang,
  onUpdated,
}: AdminAiIntegrationsPanelProps) {
  const [overview, setOverview] = useState<AiIntegrationsOverview | null>(null);
  const [drafts, setDrafts] = useState<
    Record<AiIntegrationProviderId, ProviderDraftState> | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<
    Partial<Record<AiIntegrationProviderId, AiIntegrationTestResult>>
  >({});
  const [confirmClearProvider, setConfirmClearProvider] =
    useState<AiIntegrationProviderId | null>(null);

  const isAr = lang === 'ar';

  const applyOverview = useCallback(
    (next: AiIntegrationsOverview) => {
      setOverview(next);
      setDrafts({
        openai: buildDraft(next.providers.openai),
        anthropic: buildDraft(next.providers.anthropic),
      });
      onUpdated?.(next);
    },
    [onUpdated]
  );

  const loadIntegrations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/ai-integrations'), {
        cache: 'no-store',
        credentials: 'include',
        headers: getAuthHeaders(authToken),
      });
      const parsed = await readJsonSafe<{
        integrations?: AiIntegrationsOverview;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.integrations) {
        setError(
          parsed.data?.error ||
            parsed.error ||
            (isAr
              ? 'تعذّر تحميل إعدادات تكاملات الذكاء الاصطناعي.'
              : 'Failed to load AI Integrations settings.')
        );
        return;
      }
      applyOverview(parsed.data.integrations);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isAr
          ? 'تعذّر الاتصال بالخادم.'
          : 'Network error loading AI Integrations.'
      );
    } finally {
      setLoading(false);
    }
  }, [authToken, applyOverview, isAr]);

  useEffect(() => {
    void loadIntegrations();
  }, [loadIntegrations]);

  const updateDraft = (
    provider: AiIntegrationProviderId,
    patch: Partial<ProviderDraftState>
  ) => {
    setDrafts((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        [provider]: { ...prev[provider], ...patch },
      };
    });
  };

  const resolveModel = (draft: ProviderDraftState, fallback: string) => {
    const val =
      draft.model === '__custom__' ? draft.customModel.trim() : draft.model.trim();
    return val || fallback;
  };

  const handleSaveProvider = async (provider: AiIntegrationProviderId) => {
    if (!drafts || !overview) return;
    const draft = drafts[provider];
    const current = overview.providers[provider];
    const model = resolveModel(draft, current.model);

    setError(null);
    setNotice(null);
    setBusyKey(`save:${provider}`);

    try {
      const parsedTimeout = Number(draft.timeoutMs);
      const parsedMaxTokens = Number(draft.maxOutputTokens);
      const parsedTemp = Number(draft.temperature);
      const body: Record<string, unknown> = {
        enabled: draft.enabled,
        model,
        baseUrl: draft.baseUrl.trim() || current.baseUrl,
      };
      if (Number.isFinite(parsedTimeout) && parsedTimeout >= 3000) {
        body.timeoutMs = Math.round(parsedTimeout);
      }
      if (Number.isFinite(parsedMaxTokens) && parsedMaxTokens >= 64) {
        body.maxOutputTokens = Math.round(parsedMaxTokens);
      }
      if (current.supportsTemperature && Number.isFinite(parsedTemp) && parsedTemp >= 0 && parsedTemp <= 2) {
        body.temperature = parsedTemp;
      }
      if (draft.apiKeyInput.trim()) {
        body.apiKey = draft.apiKeyInput.trim();
      }

      const res = await fetch(
        apiUrl(`/api/admin/ai-integrations/providers/${provider}`),
        {
          method: 'PUT',
          cache: 'no-store',
          credentials: 'include',
          headers: getAuthHeaders(authToken, {
            'Content-Type': 'application/json',
          }),
          body: JSON.stringify(body),
        }
      );
      const parsed = await readJsonSafe<{
        integrations?: AiIntegrationsOverview;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.integrations) {
        setError(
          parsed.data?.error ||
            parsed.error ||
            (isAr ? 'تعذّر حفظ الإعدادات.' : 'Failed to save provider settings.')
        );
        return;
      }
      applyOverview(parsed.data.integrations);
      setNotice(
        isAr
          ? `تم حفظ إعدادات ${current.label} بأمان وتشفير المفتاح على الخادم.`
          : `${current.label} settings saved securely (keys stay server-encrypted).`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Network error saving settings.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleClearKey = async (provider: AiIntegrationProviderId) => {
    if (!overview) return;
    const current = overview.providers[provider];
    setConfirmClearProvider(null);
    setError(null);
    setNotice(null);
    setBusyKey(`clear:${provider}`);
    try {
      const res = await fetch(
        apiUrl(`/api/admin/ai-integrations/providers/${provider}`),
        {
          method: 'PUT',
          cache: 'no-store',
          credentials: 'include',
          headers: getAuthHeaders(authToken, {
            'Content-Type': 'application/json',
          }),
          body: JSON.stringify({ clearApiKey: true, enabled: false }),
        }
      );
      const parsed = await readJsonSafe<{
        integrations?: AiIntegrationsOverview;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.integrations) {
        setError(
          parsed.data?.error ||
            parsed.error ||
            (isAr ? 'تعذّر مسح المفتاح.' : 'Failed to clear stored key.')
        );
        return;
      }
      applyOverview(parsed.data.integrations);
      setNotice(
        isAr
          ? `تم مسح المفتاح المخزّن لـ ${current.label}.`
          : `Cleared stored API key for ${current.label}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error clearing key.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleTestConnection = async (provider: AiIntegrationProviderId) => {
    if (!drafts || !overview) return;
    const draft = drafts[provider];
    const current = overview.providers[provider];
    const model = resolveModel(draft, current.model);

    setError(null);
    setNotice(null);
    setBusyKey(`test:${provider}`);
    try {
      const body: Record<string, unknown> = {
        model,
        baseUrl: draft.baseUrl.trim() || current.baseUrl,
      };
      if (draft.apiKeyInput.trim()) {
        body.apiKey = draft.apiKeyInput.trim();
      }
      const res = await fetch(
        apiUrl(`/api/admin/ai-integrations/providers/${provider}/test`),
        {
          method: 'POST',
          cache: 'no-store',
          credentials: 'include',
          headers: getAuthHeaders(authToken, {
            'Content-Type': 'application/json',
          }),
          body: JSON.stringify(body),
        }
      );
      const parsed = await readJsonSafe<{
        test?: AiIntegrationTestResult;
        integrations?: AiIntegrationsOverview;
        error?: string;
      }>(res);
      if (parsed.data?.integrations) {
        setOverview(parsed.data.integrations);
        onUpdated?.(parsed.data.integrations);
      }
      if (!parsed.data?.test) {
        setError(
          parsed.data?.error ||
            parsed.error ||
            (isAr ? 'تعذّر اختبار الاتصال.' : 'Failed to run connection test.')
        );
        return;
      }
      setTestResults((prev) => ({ ...prev, [provider]: parsed.data!.test }));
      if (parsed.data.test.ok) {
        setNotice(parsed.data.test.message);
      } else {
        setError(`${current.label}: ${parsed.data.test.message}`);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Network error testing connection.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleSetDefault = async (provider: AiIntegrationProviderId) => {
    setError(null);
    setNotice(null);
    setBusyKey(`default:${provider}`);
    try {
      const res = await fetch(apiUrl('/api/admin/ai-integrations/default'), {
        method: 'POST',
        cache: 'no-store',
        credentials: 'include',
        headers: getAuthHeaders(authToken, {
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({ provider }),
      });
      const parsed = await readJsonSafe<{
        integrations?: AiIntegrationsOverview;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.integrations) {
        setError(
          parsed.data?.error ||
            parsed.error ||
            (isAr
              ? 'تعذّر تغيير المزود الافتراضي.'
              : 'Failed to switch default AI provider.')
        );
        return;
      }
      setOverview(parsed.data.integrations);
      onUpdated?.(parsed.data.integrations);
      setNotice(
        isAr
          ? `تم تعيين ${provider === 'openai' ? 'OpenAI (ChatGPT)' : 'Anthropic (Claude)'} كمزود افتراضي.`
          : `Default AI provider switched to ${
              provider === 'openai' ? 'OpenAI (ChatGPT)' : 'Anthropic (Claude)'
            }.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Network error updating default.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleUpdateRouting = async (patch: {
    fallbackProvider?: AiIntegrationProviderId | null;
    automaticFailover?: boolean;
  }) => {
    setError(null);
    setNotice(null);
    setBusyKey('routing');
    try {
      const res = await fetch(apiUrl('/api/admin/ai-integrations/routing'), {
        method: 'POST',
        cache: 'no-store',
        credentials: 'include',
        headers: getAuthHeaders(authToken, {
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify(patch),
      });
      const parsed = await readJsonSafe<{
        integrations?: AiIntegrationsOverview;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.integrations) {
        setError(
          parsed.data?.error ||
            parsed.error ||
            (isAr
              ? 'تعذّر تحديث إعدادات التوجيه الاحتياطي.'
              : 'Failed to update AI failover routing settings.')
        );
        return;
      }
      setOverview(parsed.data.integrations);
      onUpdated?.(parsed.data.integrations);
      setNotice(
        isAr
          ? 'تم تحديث سياسة التوجيه والتحويل التلقائي بنجاح.'
          : 'AI routing and failover policy updated.'
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Network error updating routing.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  if (loading && !overview) {
    return (
      <div className="rounded-xl border border-white/10 bg-[#0E1326] p-8 flex items-center justify-center gap-3 text-xs text-[#94A3B8]">
        <Loader2 className="h-4 w-4 animate-spin text-[#00E5FF]" />
        <span>{isAr ? 'جارٍ تحميل AI Integrations...' : 'Loading AI Integrations...'}</span>
      </div>
    );
  }

  const providerOrder: AiIntegrationProviderId[] = ['openai', 'anthropic'];

  return (
    <div className="space-y-5 text-xs">
      {/* Header & Security Summary */}
      <div className="rounded-xl border border-white/10 bg-[#0E1326] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 p-2.5 text-[#00E5FF] shrink-0">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-[#F8FAFC]">
              AI Integrations · OpenAI (ChatGPT) & Anthropic (Claude)
            </h3>
            <p className="mt-1 text-[11px] leading-relaxed text-[#94A3B8]">
              {isAr
                ? 'اربط مفاتيح OpenAI وAnthropic رسمياً مع تشفير AES-256-GCM على الخادم فقط. لا تُرسل المفاتيح إلى المتصفح ولا تظهر كاملةً أو جزئياً في الواجهة.'
                : 'Connect official OpenAI (ChatGPT) and Anthropic (Claude) APIs using server-side AES-256-GCM encryption. Keys are never returned to the browser or exposed in logs.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-[11px] font-mono-tabular text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>
              {overview?.encryptionConfigured
                ? 'AES-256-GCM (Env Secret)'
                : 'AES-256-GCM (Server Secret)'}
            </span>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadIntegrations()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-[#F8FAFC] hover:bg-white/5 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isAr ? 'تحديث' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Inline Feedback Banners */}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-xs text-red-200 flex items-start gap-2.5"
        >
          <AlertTriangle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
          <span className="break-words">{error}</span>
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 flex items-start gap-2.5"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
          <span className="break-words">{notice}</span>
        </div>
      )}

      {/* Default Provider Switcher & Failover Routing */}
      {overview && (
        <div className="rounded-xl border border-white/10 bg-[#0E1326] p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="font-display text-sm font-bold text-[#F8FAFC]">
                {isAr ? 'المزود الافتراضي لمساعد الإدارة الذكي' : 'Default Admin AI Provider'}
              </div>
              <div className="text-[11px] text-[#94A3B8] mt-0.5">
                {isAr
                  ? 'عند اختيار Auto في نافذة المساعد الإداري، يتم استخدام هذا المزود أولاً وفق سياسة التحويل التلقائي أدناه.'
                  : 'Used first when Admin AI Assistant is set to Auto, honoring the failover policy below.'}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:w-auto w-full shrink-0">
              {providerOrder.map((pid) => {
                const isDefault = overview.defaultProvider === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    disabled={busyKey === `default:${pid}` || isDefault}
                    onClick={() => void handleSetDefault(pid)}
                    className={`min-h-[40px] rounded-xl px-4 py-2 text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                      isDefault
                        ? 'bg-[#00E5FF] text-[#080B16]'
                        : 'border border-white/15 bg-[#080B16] text-[#CBD5E1] hover:border-[#00E5FF]/50 hover:text-white'
                    }`}
                  >
                    {busyKey === `default:${pid}` ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Zap className="h-3.5 w-3.5" />
                    )}
                    <span>{pid === 'openai' ? 'ChatGPT (OpenAI)' : 'Claude (Anthropic)'}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-white/10 pt-3">
            <div>
              <label className="block text-[11px] text-[#94A3B8] mb-1">
                {isAr ? 'المزود الاحتياطي (Fallback Provider)' : 'Fallback Provider'}
              </label>
              <select
                value={overview.fallbackProvider || ''}
                disabled={busyKey === 'routing'}
                onChange={(e) => {
                  const val = e.target.value;
                  void handleUpdateRouting({
                    fallbackProvider: val ? (val as AiIntegrationProviderId) : null,
                  });
                }}
                aria-label="Fallback AI Provider"
                className="w-full min-h-[40px] rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none disabled:opacity-60"
              >
                <option value="">{isAr ? 'بدون مزود احتياطي' : 'None (No fallback)'}</option>
                <option value="openai">OpenAI (ChatGPT)</option>
                <option value="anthropic">Anthropic (Claude)</option>
              </select>
            </div>

            <div className="flex items-end">
              <label className="w-full min-h-[40px] inline-flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2 cursor-pointer select-none">
                <span className="text-[11px] font-semibold text-[#F8FAFC]">
                  {isAr ? 'التحويل التلقائي عند الفشل (Automatic Failover)' : 'Automatic Failover'}
                </span>
                <input
                  type="checkbox"
                  checked={overview.automaticFailover}
                  disabled={busyKey === 'routing'}
                  onChange={(e) =>
                    void handleUpdateRouting({ automaticFailover: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#00E5FF]"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Provider Configuration Cards */}
      {overview && drafts && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {providerOrder.map((pid) => {
            const prov = overview.providers[pid];
            const draft = drafts[pid];
            const isDefault = overview.defaultProvider === pid;
            const liveTest = testResults[pid];
            const statusOk = liveTest ? liveTest.ok : prov.lastTestOk;
            const statusHttp = liveTest ? liveTest.httpStatus : prov.lastTestHttpStatus;
            const statusLatency = liveTest ? liveTest.latencyMs : prov.lastTestLatencyMs;
            const statusMsg = liveTest ? liveTest.message : prov.lastTestMessage;

            return (
              <div
                key={pid}
                className={`rounded-xl border bg-[#0E1326] p-5 space-y-4 ${
                  isDefault ? 'border-[#00E5FF]/50' : 'border-white/10'
                }`}
              >
                {/* Card Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="rounded-lg border border-white/10 bg-[#080B16] p-2 text-[#00E5FF]">
                      <Cpu className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-display text-sm font-bold text-[#F8FAFC]">
                          {prov.label}
                        </h4>
                        {isDefault && (
                          <span className="rounded border border-[#00E5FF]/40 bg-[#00E5FF]/15 px-2 py-0.5 text-[10px] font-bold text-[#00E5FF]">
                            {isAr ? 'افتراضي' : 'DEFAULT'}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] font-mono-tabular text-[#94A3B8]">
                        ENV Fallback: {prov.envVarName}{' '}
                        {prov.envConfigured ? '· Detected' : '· Not Set'}
                      </div>
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#080B16] px-3 py-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={draft.enabled}
                      onChange={(e) =>
                        updateDraft(pid, { enabled: e.target.checked })
                      }
                      className="h-4 w-4 accent-[#00E5FF]"
                    />
                    <span className="text-[11px] font-semibold text-[#F8FAFC]">
                      {draft.enabled
                        ? isAr
                          ? 'مفعّل'
                          : 'Enabled'
                        : isAr
                        ? 'معطّل'
                        : 'Disabled'}
                    </span>
                  </label>
                </div>

                {/* Key Vault Status */}
                <div className="rounded-lg border border-white/10 bg-[#080B16] p-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <KeyRound
                      className={`h-4 w-4 ${
                        prov.configured ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    />
                    <div className="text-[11px]">
                      <div className="font-bold text-[#F8FAFC]">
                        {prov.keySource === 'stored_encrypted'
                          ? isAr
                            ? 'المفتاح محفوظ ومشفّر على الخادم'
                            : 'Key Configured (Server Encrypted)'
                          : prov.keySource === 'env'
                          ? isAr
                            ? `مربوط بمتغير البيئة ${prov.envVarName}`
                            : `Using Env Variable (${prov.envVarName})`
                          : isAr
                          ? 'لم يتم ضبط مفتاح API بعد'
                          : 'No API Key Configured'}
                      </div>
                      <div className="text-[10px] text-[#94A3B8]">
                        {isAr
                          ? 'المفتاح محجوب تماماً عن الواجهة ولا يُعرض منه أي حرف.'
                          : 'Key value is strictly write-only and never returned.'}
                      </div>
                    </div>
                  </div>

                  {prov.keySource === 'stored_encrypted' && (
                    <button
                      type="button"
                      disabled={busyKey === `clear:${pid}`}
                      onClick={() => setConfirmClearProvider(pid)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-400/35 px-2.5 py-1.5 text-[11px] text-red-300 hover:bg-red-500/10 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>{isAr ? 'مسح المفتاح' : 'Clear Key'}</span>
                    </button>
                  )}
                </div>

                {/* Inputs */}
                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] text-[#94A3B8] mb-1">
                      {isAr
                        ? 'مفتاح API جديد (اتركه فارغاً للإبقاء على المفتاح الحالي)'
                        : 'New API Key (leave blank to keep existing key)'}
                    </label>
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={draft.apiKeyInput}
                      onChange={(e) =>
                        updateDraft(pid, { apiKeyInput: e.target.value })
                      }
                      placeholder={
                        pid === 'openai'
                          ? 'sk-...'
                          : 'sk-ant-...'
                      }
                      className="w-full min-h-[42px] rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2 font-mono-tabular text-xs text-[#F8FAFC] placeholder-[#64748B] focus:border-[#00E5FF] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-[#94A3B8] mb-1">
                        {isAr ? 'النموذج (Model)' : 'Model'}
                      </label>
                      <select
                        value={draft.model}
                        onChange={(e) =>
                          updateDraft(pid, { model: e.target.value })
                        }
                        className="w-full min-h-[42px] rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
                      >
                        {prov.defaultModels.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                        <option value="__custom__">
                          {isAr ? 'نموذج مخصص...' : 'Custom Model...'}
                        </option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] text-[#94A3B8] mb-1">
                        {isAr ? 'الرابط الأساسي (HTTPS)' : 'API Base URL (HTTPS)'}
                      </label>
                      <input
                        type="url"
                        value={draft.baseUrl}
                        onChange={(e) =>
                          updateDraft(pid, { baseUrl: e.target.value })
                        }
                        className="w-full min-h-[42px] rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-xs text-[#E2E8F0] focus:border-[#00E5FF] focus:outline-none"
                      />
                    </div>
                  </div>

                  {draft.model === '__custom__' && (
                    <div>
                      <label className="block text-[11px] text-[#94A3B8] mb-1">
                        {isAr ? 'اسم النموذج المخصص' : 'Custom Model Name'}
                      </label>
                      <input
                        type="text"
                        value={draft.customModel}
                        onChange={(e) =>
                          updateDraft(pid, { customModel: e.target.value })
                        }
                        placeholder={
                          pid === 'openai' ? 'e.g. gpt-4o' : 'e.g. claude-sonnet-4-20250514'
                        }
                        className="w-full min-h-[42px] rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2 font-mono-tabular text-xs text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
                      />
                    </div>
                  )}

                  {/* Request Tuning Controls */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    <div>
                      <label className="block text-[11px] text-[#94A3B8] mb-1">
                        {isAr ? 'المهلة (ms)' : 'Timeout (ms)'}
                      </label>
                      <input
                        type="number"
                        min={3000}
                        max={60000}
                        step={500}
                        value={draft.timeoutMs}
                        onChange={(e) =>
                          updateDraft(pid, { timeoutMs: e.target.value })
                        }
                        className="w-full min-h-[38px] rounded-xl border border-white/10 bg-[#080B16] px-3 py-1.5 font-mono-tabular text-xs text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-[#94A3B8] mb-1">
                        {isAr ? 'الحد الأقصى للرموز' : 'Max Output Tokens'}
                      </label>
                      <input
                        type="number"
                        min={64}
                        max={8192}
                        step={64}
                        value={draft.maxOutputTokens}
                        onChange={(e) =>
                          updateDraft(pid, { maxOutputTokens: e.target.value })
                        }
                        className="w-full min-h-[38px] rounded-xl border border-white/10 bg-[#080B16] px-3 py-1.5 font-mono-tabular text-xs text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-[#94A3B8] mb-1">
                        Temperature
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={2}
                        step={0.1}
                        disabled={!prov.supportsTemperature}
                        value={draft.temperature}
                        onChange={(e) =>
                          updateDraft(pid, { temperature: e.target.value })
                        }
                        title={
                          prov.supportsTemperature
                            ? 'Sampling temperature (0 - 2)'
                            : 'Omitted automatically for reasoning models'
                        }
                        className="w-full min-h-[38px] rounded-xl border border-white/10 bg-[#080B16] px-3 py-1.5 font-mono-tabular text-xs text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none disabled:opacity-45 disabled:cursor-not-allowed"
                      />
                      {!prov.supportsTemperature && (
                        <div className="mt-1 text-[10px] text-amber-300/90">
                          {isAr
                            ? 'يُحذف تلقائياً مع نماذج التفكير (o1/o3/o4).'
                            : 'Auto-omitted for reasoning models (o1/o3/o4).'}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Last Connection Test Readout */}
                {(statusOk !== null || statusMsg) && (
                  <div
                    className={`rounded-lg border px-3 py-2.5 text-[11px] font-mono-tabular space-y-1 ${
                      statusOk
                        ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                        : 'border-red-400/30 bg-red-500/10 text-red-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                      <span className="inline-flex items-center gap-1.5">
                        {statusOk ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 text-red-400" />
                        )}
                        <span>{statusOk ? 'Connection OK' : 'Connection Failed'}</span>
                      </span>
                      <span>
                        HTTP {statusHttp ?? 'ERR'} ·{' '}
                        {statusLatency != null ? `${statusLatency}ms` : '—'}
                      </span>
                    </div>
                    {statusMsg && (
                      <div className="text-[11px] font-sans break-words opacity-90">
                        {statusMsg}
                      </div>
                    )}
                  </div>
                )}

                {/* Actions */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={busyKey === `test:${pid}` || busyKey === `save:${pid}`}
                    onClick={() => void handleTestConnection(pid)}
                    className="min-h-[42px] w-full rounded-xl border border-white/15 bg-[#080B16] px-4 py-2 font-bold text-[#F8FAFC] hover:border-[#00E5FF]/50 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {busyKey === `test:${pid}` ? (
                      <Loader2 className="h-4 w-4 animate-spin text-[#00E5FF]" />
                    ) : (
                      <Zap className="h-4 w-4 text-[#00E5FF]" />
                    )}
                    <span>{isAr ? 'اختبار الاتصال' : 'Test Connection'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyKey === `save:${pid}` || busyKey === `test:${pid}`}
                    onClick={() => void handleSaveProvider(pid)}
                    className="min-h-[42px] w-full rounded-xl bg-[#00E5FF] px-4 py-2 font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {busyKey === `save:${pid}` ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="h-4 w-4" />
                    )}
                    <span>{isAr ? 'حفظ الإعدادات' : 'Save Settings'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Clear Stored Key Confirmation Modal */}
      {confirmClearProvider && overview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-ai-key-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0E1326] p-5 space-y-4 shadow-2xl">
            <h4
              id="clear-ai-key-title"
              className="font-display text-sm font-bold text-[#F8FAFC]"
            >
              {isAr ? 'تأكيد مسح مفتاح API المخزّن' : 'Confirm Clear Stored API Key'}
            </h4>
            <p className="text-xs leading-relaxed text-[#CBD5E1]">
              {isAr
                ? `هل أنت متأكد من مسح المفتاح المشفّر لـ ${overview.providers[confirmClearProvider].label} وتعطيله؟ لن تتأثر مفاتيح البيئة (.env) إن وُجدت.`
                : `Clear the encrypted stored API key for ${overview.providers[confirmClearProvider].label} and disable it? Environment variable fallbacks are unaffected.`}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmClearProvider(null)}
                className="min-h-[40px] rounded-xl border border-white/15 px-4 py-2 text-xs text-[#CBD5E1] cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => void handleClearKey(confirmClearProvider)}
                className="min-h-[40px] rounded-xl bg-red-500 px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                {isAr ? 'تأكيد المسح' : 'Confirm Clear'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
