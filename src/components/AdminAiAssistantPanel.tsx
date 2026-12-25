import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Cpu,
  Database,
  Loader2,
  Send,
  ShieldAlert,
  Terminal,
  Trash2,
  Wrench,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import type { SupportedLanguage } from '../lib/i18n.ts';
import type { AdminOverviewData } from '../types/krypton.ts';

interface AdminAiAssistantPanelProps {
  authToken: string | null;
  overview: AdminOverviewData | null;
  lang: SupportedLanguage;
}

interface AdminChatMessage {
  role: 'user' | 'assistant';
  text: string;
  severity?: 'critical' | 'warning' | 'info';
  suggestedFixes?: string[];
  dataSource?: string;
  createdAt: string;
}

const ADMIN_PROMPTS_BY_LANG: Record<SupportedLanguage, string[]> = {
  ar: [
    'تحليل الأخطاء الأخيرة وحالة النظام',
    'فحص حالة قاعدة بيانات Supabase و RLS',
    'تشخيص مشاكل مزودات فحص API',
    'مراجعة حماية المصادقة والجلسات',
  ],
  en: [
    'Analyze recent system errors and health',
    'Check Supabase database and RLS status',
    'Diagnose API provider integration failures',
    'Review authentication security & sessions',
  ],
  fr: [
    'Analyser les erreurs récentes du système',
    'Vérifier Supabase et l’état RLS',
    'Diagnostiquer les pannes de l’API',
    'Examiner la sécurité d’authentification',
  ],
};

export function AdminAiAssistantPanel({ authToken, overview, lang }: AdminAiAssistantPanelProps) {
  const [messages, setMessages] = useState<AdminChatMessage[]>([
    {
      role: 'assistant',
      text:
        lang === 'ar'
          ? 'أهلاً بك يا مشرف النظام. أنا مساعد KRYPTON Admin AI المتخصص في التشخيص المتقدم، تحليل الأخطاء، مراجعة Supabase و RLS، واكتشاف مشاكل مزودات API. كيف يمكنني مساعدتك في صيانة النظام اليوم؟'
          : lang === 'en'
          ? 'Welcome, Administrator. I am your KRYPTON Admin AI Assistant specialized in advanced diagnostics, error analysis, Supabase RLS verification, and API provider troubleshooting. How can I help maintain the system today?'
          : 'Bienvenue, Administrateur. Je suis l’assistant KRYPTON Admin AI spécialisé dans le diagnostic avancé, l’analyse des erreurs et la sécurité Supabase. Comment puis-je vous aider aujourd’hui ?',
      severity: 'info',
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
        const historyPayload = messages.map((m) => ({ role: m.role, text: m.text, createdAt: m.createdAt }));
        const res = await fetch(apiUrl('/api/admin/ai/chat'), {
          method: 'POST',
          headers: {
            ...getAuthHeaders(authToken),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ message: q, history: historyPayload }),
        });

        const parsed = await readJsonSafe<{
          reply?: string;
          severity?: 'critical' | 'warning' | 'info';
          suggestedFixes?: string[];
          dataSource?: string;
          error?: string;
        }>(res);

        const data = parsed.data;
        if (!res.ok || !data?.reply) {
          throw new Error(data?.error || 'تعذّر الاتصال بمساعد الإدارة الذكي.');
        }

        const assistantMsg: AdminChatMessage = {
          role: 'assistant',
          text: data.reply,
          severity: data.severity || 'info',
          suggestedFixes: data.suggestedFixes,
          dataSource: data.dataSource,
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, assistantMsg]);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'فشل إرسال الاستعلام.');
      } finally {
        setLoading(false);
      }
    },
    [inputQuery, loading, messages, authToken]
  );

  const systemSettings = overview?.systemSettings;
  const metrics = overview?.aiSettings?.metrics;

  return (
    <div className="space-y-6">
      {/* System Health Overview Card */}
      <div className="rounded-2xl border border-white/10 bg-[#0F1423] p-6 shadow-xl">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-6 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-[#00E5FF]/10 p-3 text-[#00E5FF] border border-[#00E5FF]/30">
              <Bot className="h-6 w-6" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                {lang === 'ar' ? 'مساعد KRYPTON Admin AI الذكي' : 'KRYPTON Admin AI Assistant'}
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                {lang === 'ar'
                  ? 'مساعد إداري مستقل ومؤمّن بالكامل عبر صلاحيات المشرفين (RBAC) لخدمات التشخيص والإصلاح الآمن.'
                  : 'Independent, RBAC-secured administrative assistant for live diagnostics and safe remediation.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-3 py-1 text-xs font-semibold text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {lang === 'ar' ? 'محمي بصلاحيات Admin' : 'Admin RBAC Secured'}
            </span>
          </div>
        </div>

        {/* Quick Health Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
          <div className="rounded-xl border border-white/10 bg-[#080B16] p-4">
            <div className="text-xs text-[#94A3B8]">{lang === 'ar' ? 'حالة وضع الصيانة' : 'Maintenance Mode'}</div>
            <div className="text-sm font-bold text-white mt-1 flex items-center gap-2">
              <span className={`h-2.5 w-2.5 rounded-full ${systemSettings?.maintenanceMode ? 'bg-amber-400' : 'bg-emerald-400'}`} />
              {systemSettings?.maintenanceMode ? (lang === 'ar' ? 'نشط (مغلق للصيانة)' : 'Active (Maintenance On)') : (lang === 'ar' ? 'موقع نشط 100%' : 'Live 100%')}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#080B16] p-4">
            <div className="text-xs text-[#94A3B8]">{lang === 'ar' ? 'طلبات API الفاشلة' : 'Failed API Requests'}</div>
            <div className="text-sm font-bold text-white mt-1 flex items-center gap-2">
              <Terminal className="h-4 w-4 text-[#00E5FF]" />
              {metrics?.externalErrorsTotal ?? 0} {lang === 'ar' ? 'أخطاء مسجلة' : 'recorded errors'}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#080B16] p-4">
            <div className="text-xs text-[#94A3B8]">{lang === 'ar' ? 'متوسط سرعة الاستجابة' : 'Avg Latency'}</div>
            <div className="text-sm font-bold text-white mt-1 flex items-center gap-2">
              <Cpu className="h-4 w-4 text-[#00FF87]" />
              {metrics?.avgLatencyMs ?? 0} ms
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#080B16] p-4">
            <div className="text-xs text-[#94A3B8]">{lang === 'ar' ? 'قاعدة البيانات (Supabase)' : 'Database Status'}</div>
            <div className="text-sm font-bold text-white mt-1 flex items-center gap-2">
              <Database className="h-4 w-4 text-purple-400" />
              {overview?.supabaseConnected ? 'Connected (RLS)' : 'Configured / Local'}
            </div>
          </div>
        </div>
      </div>

      {/* Chat Interface Box */}
      <div className="rounded-2xl border border-white/10 bg-[#0F1423] p-6 shadow-xl flex flex-col h-[600px]">
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-[#00E5FF]" />
            <span className="font-display text-sm font-bold text-white">
              {lang === 'ar' ? 'نافذة التشخيص الإداري التفاعلي' : 'Interactive Admin Diagnostic Terminal'}
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              setMessages([
                {
                  role: 'assistant',
                  text:
                    lang === 'ar'
                      ? 'تم إعادة ضبط سجل المحادثة الإدارية.'
                      : 'Admin chat session reset.',
                  severity: 'info',
                  createdAt: new Date().toISOString(),
                },
              ])
            }
            className="text-xs text-[#94A3B8] hover:text-white flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{lang === 'ar' ? 'مسح المحادثة' : 'Clear Chat'}</span>
          </button>
        </div>

        {/* Messages list */}
        <div className="flex-1 overflow-y-auto space-y-4 py-4 pr-2">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl p-4 text-xs leading-relaxed ${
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
                <div className="whitespace-pre-wrap">{m.text}</div>

                {m.suggestedFixes && m.suggestedFixes.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-white/10 space-y-1.5">
                    <div className="text-[10px] font-bold text-[#00E5FF] uppercase tracking-wider">
                      {lang === 'ar' ? 'الإصلاحات المقترحة:' : 'Suggested Fixes:'}
                    </div>
                    {m.suggestedFixes.map((fix, fIdx) => (
                      <div key={fIdx} className="flex items-center gap-2 text-[11px] text-emerald-300">
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                        <span>{fix}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <span className="text-[10px] text-[#94A3B8] mt-1 px-1">
                {new Date(m.createdAt).toLocaleTimeString()}
              </span>
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-[#00E5FF] p-3">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{lang === 'ar' ? 'جارٍ تحليل الأنظمة والتشخيص...' : 'Analyzing systems & diagnosing...'}</span>
            </div>
          )}
          <div ref={scrollRef} />
        </div>

        {error && (
          <div className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {/* Prompt Suggestions */}
        <div className="flex flex-wrap gap-2 pt-3 border-t border-white/10 mb-3">
          {(ADMIN_PROMPTS_BY_LANG[lang] || ADMIN_PROMPTS_BY_LANG.ar).map((prompt, pIdx) => (
            <button
              key={pIdx}
              type="button"
              disabled={loading}
              onClick={() => void handleSend(prompt)}
              className="rounded-xl border border-white/10 bg-[#182238] px-3 py-1.5 text-[11px] text-[#94A3B8] hover:border-[#00E5FF]/40 hover:text-white transition-colors cursor-pointer"
            >
              {prompt}
            </button>
          ))}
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
                ? 'اسأل مساعد المشرف الذكي عن الأخطاء، السجلات، أو إصلاحات قاعدة البيانات...'
                : 'Ask Admin AI about errors, logs, or database remediation...'
            }
            className="flex-1 rounded-xl border border-white/15 bg-[#080B16] px-4 py-3 text-xs text-white placeholder-[#94A3B8] focus:border-[#00E5FF] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !inputQuery.trim()}
            className="rounded-xl bg-[#00E5FF] hover:bg-[#00c4dc] disabled:opacity-50 text-black px-5 py-3 font-bold text-xs flex items-center gap-2 transition-all cursor-pointer shadow-lg shadow-[#00E5FF]/20"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">{lang === 'ar' ? 'إرسال' : 'Send'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
