import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Cpu,
  Database,
  Loader2,
  Send,
  ShieldAlert,
  Sparkles,
  Terminal,
  Trash2,
  Wrench,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import { formatAlgiersTime } from '../lib/dateTime.ts';
import type { SupportedLanguage } from '../lib/i18n.ts';
import type {
  AdminOverviewData,
  AiIntegrationProviderId,
} from '../types/krypton.ts';

interface AdminAiAssistantPanelProps {
  authToken: string | null;
  overview: AdminOverviewData | null;
  lang: SupportedLanguage;
  onOpenIntegrations?: () => void;
}

type AssistantProviderSelection = 'auto' | AiIntegrationProviderId;

interface AdminChatMessage {
  role: 'user' | 'assistant';
  text: string;
  severity?: 'critical' | 'warning' | 'info';
  suggestedFixes?: string[];
  dataSource?: string;
  providerUsed?: string;
  modelUsed?: string;
  httpStatus?: number | null;
  latencyMs?: number;
  createdAt: string;
}

const ADMIN_PROMPTS_BY_LANG: Record<SupportedLanguage, string[]> = {
  ar: [
    'تحليل الأخطاء الأخيرة وحالة مزودي API',
    'فحص حالة قاعدة بيانات Supabase و RLS',
    'تشخيص مشاكل مزودات فحص Free Fire و PUBG',
    'مراجعة تنبيهات الأمان ومحاولات الدخول',
  ],
  en: [
    'Analyze recent technical errors and API health',
    'Check Supabase database and RLS status',
    'Diagnose Free Fire & PUBG API providers',
    'Review security alerts & auth failures',
  ],
  fr: [
    'Analyser les erreurs récentes et la santé API',
    'Vérifier Supabase et l’état RLS',
    'Diagnostiquer les fournisseurs Free Fire & PUBG',
    'Examiner les alertes de sécurité',
  ],
};

export function AdminAiAssistantPanel({
  authToken,
  overview,
  lang,
  onOpenIntegrations,
}: AdminAiAssistantPanelProps) {
  const [selectedProvider, setSelectedProvider] =
    useState<AssistantProviderSelection>('auto');
  const [messages, setMessages] = useState<AdminChatMessage[]>([
    {
      role: 'assistant',
      text:
        lang === 'ar'
          ? 'أهلاً بك يا مشرف النظام. أستطيع قراءة حالة الموقع، سجلات الأخطاء التقنية، حالة مزودي Free Fire وPUBG، وتنبيهات الأمان عبر ChatGPT (OpenAI) أو Claude (Anthropic) أو المحرك التشخيصي المحلي. لا أنفّذ أي حذف أو تعديل حساس دون موافقتك الصريحة.'
          : lang === 'en'
          ? 'Welcome, Administrator. I read live site health, technical error logs, Free Fire & PUBG provider status, and security alerts using ChatGPT (OpenAI), Claude (Anthropic), or the local diagnostic engine. I never execute deletes or sensitive mutations without explicit admin approval.'
          : 'Bienvenue, Administrateur. J’analyse la santé du site, les journaux d’erreurs, les fournisseurs Free Fire & PUBG et les alertes de sécurité via ChatGPT, Claude ou le moteur local, sans jamais exécuter d’action destructive.',
      severity: 'info',
      providerUsed: 'local',
      createdAt: new Date().toISOString(),
    },
  ]);
  const [inputQuery, setInputQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const integrations = overview?.aiIntegrations;
  const openAiReady = Boolean(
    integrations?.providers.openai.configured &&
      integrations.providers.openai.enabled
  );
  const anthropicReady = Boolean(
    integrations?.providers.anthropic.configured &&
      integrations.providers.anthropic.enabled
  );

  const handleSend = useCallback(
    async (queryText?: string) => {
      const q = (queryText !== undefined ? queryText : inputQuery).trim();
      if (!q || loading) return;

      if (queryText === undefined) {
        setInputQuery('');
      }
      setError(null);

      const userMsg: AdminChatMessage = {
        role: 'user',
        text: q,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setLoading(true);

      try {
        const historyPayload = messages.map((m) => ({
          role: m.role,
          text: m.text,
          createdAt: m.createdAt,
        }));
        const res = await fetch(apiUrl('/api/admin/ai/chat'), {
          method: 'POST',
          credentials: 'include',
          headers: getAuthHeaders(authToken, {
            'Content-Type': 'application/json',
          }),
          body: JSON.stringify({
            message: q,
            provider: selectedProvider,
            history: historyPayload,
          }),
        });

        const parsed = await readJsonSafe<{
          reply?: string;
          severity?: 'critical' | 'warning' | 'info';
          suggestedFixes?: string[];
          dataSource?: string;
          providerUsed?: string;
          modelUsed?: string;
          httpStatus?: number | null;
          latencyMs?: number;
          error?: string;
        }>(res);

        const data = parsed.data;
        if (!res.ok || !data?.reply) {
          throw new Error(
            data?.error ||
              parsed.error ||
              (lang === 'ar'
                ? 'تعذّر الاتصال بمساعد الإدارة الذكي.'
                : 'Failed to reach Admin AI Assistant.')
          );
        }

        const assistantMsg: AdminChatMessage = {
          role: 'assistant',
          text: data.reply,
          severity: data.severity || 'info',
          suggestedFixes: data.suggestedFixes,
          dataSource: data.dataSource,
          providerUsed: data.providerUsed,
          modelUsed: data.modelUsed,
          httpStatus: data.httpStatus,
          latencyMs: data.latencyMs,
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, assistantMsg]);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'فشل إرسال الاستعلام.'
        );
      } finally {
        setLoading(false);
      }
    },
    [inputQuery, loading, messages, authToken, selectedProvider, lang]
  );

  const systemSettings = overview?.systemSettings;
  const metrics = overview?.aiSettings?.metrics;

  const formatProviderBadge = (m: AdminChatMessage) => {
    if (m.providerUsed === 'openai') {
      return `OpenAI · ${m.modelUsed || 'ChatGPT'}${
        m.latencyMs ? ` · ${m.latencyMs}ms` : ''
      }`;
    }
    if (m.providerUsed === 'anthropic') {
      return `Anthropic · ${m.modelUsed || 'Claude'}${
        m.latencyMs ? ` · ${m.latencyMs}ms` : ''
      }`;
    }
    return lang === 'ar' ? 'تشخيص محلي آمن' : 'Local Diagnostic';
  };

  return (
    <div className="space-y-6">
      {/* System Health Overview Card */}
      <div className="rounded-2xl border border-white/10 bg-[#0F1423] p-5 sm:p-6 shadow-xl">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-5 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-[#00E5FF]/10 p-3 text-[#00E5FF] border border-[#00E5FF]/30">
              <Bot className="h-6 w-6" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                {lang === 'ar'
                  ? 'مساعد KRYPTON Admin AI الذكي'
                  : 'KRYPTON Admin AI Assistant'}
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                {lang === 'ar'
                  ? 'تشخيص مباشر عبر ChatGPT (OpenAI) أو Claude (Anthropic) باستخدام السجلات المصرح بها فقط.'
                  : 'Live diagnostics powered by ChatGPT (OpenAI) or Claude (Anthropic) using sanitized server context.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenIntegrations && (
              <button
                type="button"
                onClick={onOpenIntegrations}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-3 py-1.5 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>AI Integrations</span>
              </button>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 text-xs font-semibold text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {lang === 'ar' ? 'محمي بـ RBAC' : 'RBAC Secured'}
            </span>
          </div>
        </div>

        {/* Quick Health Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          <div className="rounded-xl border border-white/10 bg-[#080B16] p-4">
            <div className="text-xs text-[#94A3B8]">
              {lang === 'ar' ? 'حالة وضع الصيانة' : 'Maintenance Mode'}
            </div>
            <div className="text-sm font-bold text-white mt-1 flex items-center gap-2">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  systemSettings?.maintenanceMode
                    ? 'bg-amber-400'
                    : 'bg-emerald-400'
                }`}
              />
              {systemSettings?.maintenanceMode
                ? lang === 'ar'
                  ? 'نشط'
                  : 'Active'
                : lang === 'ar'
                ? 'نشط للزوار'
                : 'Live'}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#080B16] p-4">
            <div className="text-xs text-[#94A3B8]">
              {lang === 'ar' ? 'طلبات API الفاشلة' : 'Failed API Requests'}
            </div>
            <div className="text-sm font-bold text-white mt-1 flex items-center gap-2 font-mono-tabular">
              <Terminal className="h-4 w-4 text-[#00E5FF]" />
              {metrics?.externalErrorsTotal ?? 0}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#080B16] p-4">
            <div className="text-xs text-[#94A3B8]">
              {lang === 'ar' ? 'متوسط الاستجابة' : 'Avg Latency'}
            </div>
            <div className="text-sm font-bold text-white mt-1 flex items-center gap-2 font-mono-tabular">
              <Cpu className="h-4 w-4 text-[#00FF87]" />
              {metrics?.avgLatencyMs ?? 0} ms
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#080B16] p-4">
            <div className="text-xs text-[#94A3B8]">
              {lang === 'ar' ? 'قاعدة البيانات' : 'Database Status'}
            </div>
            <div className="text-sm font-bold text-white mt-1 flex items-center gap-2">
              <Database className="h-4 w-4 text-purple-400" />
              {overview?.supabaseConnected
                ? 'Supabase (RLS)'
                : 'Local Store'}
            </div>
          </div>
        </div>
      </div>

      {/* Chat Interface Box */}
      <div className="rounded-2xl border border-white/10 bg-[#0F1423] p-5 sm:p-6 shadow-xl flex flex-col min-h-[560px]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-[#00E5FF]" />
            <span className="font-display text-sm font-bold text-white">
              {lang === 'ar'
                ? 'نافذة التشخيص الإداري'
                : 'Interactive Admin Diagnostic Terminal'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Admin AI Provider Selector"
              value={selectedProvider}
              onChange={(e) =>
                setSelectedProvider(
                  e.target.value as AssistantProviderSelection
                )
              }
              className="rounded-lg border border-white/15 bg-[#080B16] px-3 py-1.5 text-[11px] font-semibold text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
            >
              <option value="auto">
                {lang === 'ar'
                  ? `تلقائي (${
                      integrations?.defaultProvider === 'anthropic'
                        ? 'Claude'
                        : 'ChatGPT'
                    })`
                  : `Auto (${
                      integrations?.defaultProvider === 'anthropic'
                        ? 'Claude'
                        : 'ChatGPT'
                    })`}
              </option>
              <option value="openai">
                OpenAI (ChatGPT) {openAiReady ? '• Ready' : '• Off'}
              </option>
              <option value="anthropic">
                Anthropic (Claude) {anthropicReady ? '• Ready' : '• Off'}
              </option>
            </select>

            <button
              type="button"
              onClick={() =>
                setMessages([
                  {
                    role: 'assistant',
                    text:
                      lang === 'ar'
                        ? 'تم مسح المحادثة.'
                        : 'Admin chat session reset.',
                    severity: 'info',
                    providerUsed: 'local',
                    createdAt: new Date().toISOString(),
                  },
                ])
              }
              className="text-xs text-[#94A3B8] hover:text-white inline-flex items-center gap-1 px-2 py-1 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{lang === 'ar' ? 'مسح' : 'Clear'}</span>
            </button>
          </div>
        </div>

        {/* Messages list */}
        <div className="flex-1 overflow-y-auto space-y-4 py-4 pr-2 max-h-[420px]">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex flex-col ${
                m.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-[88%] rounded-2xl p-4 text-xs leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-[#00E5FF] text-black font-medium'
                    : m.severity === 'critical'
                    ? 'bg-red-500/15 border border-red-500/40 text-red-200'
                    : m.severity === 'warning'
                    ? 'bg-amber-500/15 border border-amber-500/40 text-amber-200'
                    : 'bg-[#182238] border border-white/10 text-white'
                }`}
              >
                {m.severity && m.severity !== 'info' && (
                  <div className="flex items-center gap-1.5 mb-2 font-bold uppercase tracking-wider text-[10px]">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    <span>Severity: {m.severity}</span>
                  </div>
                )}
                <div className="whitespace-pre-wrap break-words">{m.text}</div>

                {m.suggestedFixes && m.suggestedFixes.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-white/10 space-y-1.5">
                    <div className="text-[10px] font-bold text-[#00E5FF] uppercase tracking-wider">
                      {lang === 'ar'
                        ? 'خطوات المراجعة المقترحة:'
                        : 'Suggested Next Steps:'}
                    </div>
                    {m.suggestedFixes.map((fix, fIdx) => (
                      <div
                        key={fIdx}
                        className="flex items-center gap-2 text-[11px] text-emerald-300"
                      >
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                        <span>{fix}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 text-[10px] text-[#94A3B8] mt-1 px-1 font-mono-tabular">
                <span>{formatAlgiersTime(m.createdAt, { includeTz: true })}</span>
                {m.role === 'assistant' && m.providerUsed && (
                  <span className="text-[#00E5FF]/80">
                    · {formatProviderBadge(m)}
                  </span>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-[#00E5FF] p-3">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>
                {lang === 'ar'
                  ? 'جارٍ تحليل الأنظمة والتشخيص...'
                  : 'Analyzing systems & diagnosing...'}
              </span>
            </div>
          )}
          <div ref={scrollRef} />
        </div>

        {error && (
          <div className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
            <span className="break-words">{error}</span>
          </div>
        )}

        {/* Prompt Suggestions */}
        <div className="flex flex-wrap gap-2 pt-3 border-t border-white/10 mb-3">
          {(ADMIN_PROMPTS_BY_LANG[lang] || ADMIN_PROMPTS_BY_LANG.ar).map(
            (prompt, pIdx) => (
              <button
                key={pIdx}
                type="button"
                disabled={loading}
                onClick={() => void handleSend(prompt)}
                className="rounded-xl border border-white/10 bg-[#182238] px-3 py-1.5 text-[11px] text-[#94A3B8] hover:border-[#00E5FF]/40 hover:text-white transition-colors cursor-pointer"
              >
                {prompt}
              </button>
            )
          )}
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={inputQuery}
            onChange={(e) => setInputQuery(e.target.value)}
            disabled={loading}
            placeholder={
              lang === 'ar'
                ? 'اسأل عن الأخطاء، مزودي API، أو أمان النظام...'
                : 'Ask about errors, API providers, or system security...'
            }
            className="flex-1 min-h-[44px] rounded-xl border border-white/10 bg-[#080B16] px-4 py-2.5 text-xs text-white placeholder-[#94A3B8] focus:border-[#00E5FF] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !inputQuery.trim()}
            className="min-h-[44px] rounded-xl bg-[#00E5FF] hover:bg-[#00c4dc] disabled:opacity-50 text-black px-5 py-2.5 font-bold text-xs flex items-center gap-2 transition-all cursor-pointer"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">
              {lang === 'ar' ? 'إرسال' : 'Send'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
