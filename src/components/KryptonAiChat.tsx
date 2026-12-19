import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Cpu,
  Database,
  Loader2,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import { useI18n, type SupportedLanguage } from '../lib/i18n.ts';
import type { AiClientContext, AiDataSource } from '../types/krypton.ts';

function FacebookVerifiedBadge({ label }: { label: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-label={label}
      role="img"
      className="h-4 w-4 shrink-0 inline-block"
    >
      <title>{label}</title>
      <circle cx="12" cy="12" r="10.5" fill="#1877F2" />
      <path
        d="M9.8 16.2L6.2 12.6a.9.9 0 0 1 1.28-1.27l2.33 2.33 6.11-6.11a.9.9 0 0 1 1.28 1.27l-6.76 6.76a.9.9 0 0 1-1.27 0z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  escalateSuggested?: boolean;
  dataSource?: AiDataSource;
  verifiedFacts?: string[];
  suggestions?: string[];
  usedFallback?: boolean;
}

interface KryptonAiChatProps {
  authToken: string | null;
  aiConfigured?: boolean;
  clientContext?: AiClientContext;
  onGoToComplaints: () => void;
}

const GREETING_BY_LANG: Record<SupportedLanguage, string> = {
  ar: 'مرحباً بك في مساعد KRYPTON AI! اسألني بالعربية، الدارجة الجزائرية، الفرنسية أو الإنجليزية حول فحص حسابات Free Fire وPUBG Mobile، تشخيص أخطاء الاتصال (مثل 503 أو 504 أو VPN 403)، زر زيادة الإعجابات، محافظ النقاط، الدعوات (+10 نقاط)، بطاقات KRYPTON DNA، أو متابعة شكاواك.',
  en: 'Welcome to KRYPTON AI! Ask me about Free Fire & PUBG Mobile UID checks, connection diagnostics (503, 504, VPN 403), Free Fire Likes, point wallets, referrals (+10 pts), KRYPTON DNA cards, or tracking your support tickets.',
  fr: 'Bienvenue sur KRYPTON AI ! Posez vos questions sur les vérifications Free Fire et PUBG Mobile, le diagnostic d’erreurs (503, 504, VPN 403), les Likes Free Fire, les portefeuilles, les parrainages (+10 pts), les cartes KRYPTON DNA ou vos tickets de support.',
};

const QUICK_PROMPTS_BY_LANG: Record<SupportedLanguage, string[]> = {
  ar: [
    'كيفاش نربح نقاط الإحالة (+10 نقاط)؟',
    'كيفاش نصنع بطاقة KRYPTON DNA لـ Free Fire أو PUBG؟',
    'لماذا ظهر خطأ 504 أو 503 أثناء الفحص؟',
    'كيف أستخدم زر زيادة الإعجابات داخل فاحص Free Fire؟',
  ],
  en: [
    'How do I earn referral points (+10 pts)?',
    'How do I create a KRYPTON DNA card?',
    'Why did a 504 or 503 error happen during check?',
    'How do I send Free Fire likes from the checker?',
  ],
  fr: [
    'Comment gagner des points de parrainage (+10 pts) ?',
    'Comment créer une carte KRYPTON DNA ?',
    'Pourquoi une erreur 504 ou 503 est apparue ?',
    'Comment envoyer des Likes Free Fire ?',
  ],
};

const DATA_SOURCE_META: Record<
  AiDataSource,
  { labels: Record<SupportedLanguage, string>; className: string; icon: 'kb' | 'db' | 'diag' | 'llm' | 'fallback' }
> = {
  verified_local_kb: {
    labels: { ar: 'قاعدة معرفة موثّقة', en: 'Verified KB', fr: 'Base vérifiée' },
    className: 'border-[#00FF87]/35 bg-[#00FF87]/10 text-[#7EFFBE]',
    icon: 'kb',
  },
  verified_user_db: {
    labels: { ar: 'بيانات حساب موثّقة', en: 'Verified Account Data', fr: 'Données vérifiées' },
    className: 'border-[#00E5FF]/35 bg-[#00E5FF]/10 text-[#8FF2FF]',
    icon: 'db',
  },
  local_diagnostic: {
    labels: { ar: 'تشخيص تقني فوري', en: 'Live Diagnostic', fr: 'Diagnostic direct' },
    className: 'border-[#9333EA]/40 bg-[#9333EA]/15 text-[#D8B4FE]',
    icon: 'diag',
  },
  external_llm: {
    labels: { ar: 'تحليل ذكي AI', en: 'AI Analysis', fr: 'Analyse IA' },
    className: 'border-[#2563EB]/45 bg-[#2563EB]/15 text-[#93C5FD]',
    icon: 'llm',
  },
  local_fallback: {
    labels: { ar: 'محرك KRYPTON المحلي', en: 'Local Engine', fr: 'Moteur local' },
    className: 'border-amber-400/35 bg-amber-500/10 text-amber-200',
    icon: 'fallback',
  },
};

const CHAT_REQUEST_TIMEOUT_MS = 15000;

function SourceIcon({ kind }: { kind: 'kb' | 'db' | 'diag' | 'llm' | 'fallback' }) {
  if (kind === 'db') return <Database className="h-3 w-3 shrink-0" />;
  if (kind === 'diag') return <Wrench className="h-3 w-3 shrink-0" />;
  if (kind === 'llm') return <Sparkles className="h-3 w-3 shrink-0" />;
  if (kind === 'fallback') return <Cpu className="h-3 w-3 shrink-0" />;
  return <ShieldCheck className="h-3 w-3 shrink-0" />;
}

export function KryptonAiChat({
  authToken,
  clientContext,
  onGoToComplaints,
}: KryptonAiChatProps) {
  const { lang, dir } = useI18n();
  const [open, setOpen] = useState(false);
  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedPrompt, setFailedPrompt] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      role: 'assistant',
      text: GREETING_BY_LANG[lang],
      dataSource: 'verified_local_kb',
    },
  ]);

  useEffect(() => {
    setMessages((prev) =>
      prev.length === 1 && prev[0].role === 'assistant'
        ? [{ ...prev[0], text: GREETING_BY_LANG[lang] }]
        : prev
    );
  }, [lang]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const timedOutRef = useRef(false);

  const cancelActiveRequest = useCallback(() => {
    if (activeAbortRef.current) {
      activeAbortRef.current.abort();
      activeAbortRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cancelActiveRequest();
    };
  }, [cancelActiveRequest]);

  const langRef = useRef<SupportedLanguage>(lang);
  langRef.current = lang;

  useEffect(() => {
    cancelActiveRequest();
    setSessionId(undefined);
    setMessages([
      {
        role: 'assistant',
        text: GREETING_BY_LANG[langRef.current],
        dataSource: 'verified_local_kb',
      },
    ]);
    setError(null);
    setFailedPrompt(null);
    setLoading(false);
  }, [authToken, cancelActiveRequest]);

  useEffect(() => {
    if (!open) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [open, messages, loading, error]);

  const sendMessage = useCallback(
    async (text: string, options?: { isRetry?: boolean }) => {
      const trimmed = text.trim();
      if (!trimmed || loading) return;

      cancelActiveRequest();
      const controller = new AbortController();
      activeAbortRef.current = controller;
      timedOutRef.current = false;

      const timeoutId = window.setTimeout(() => {
        timedOutRef.current = true;
        controller.abort();
      }, CHAT_REQUEST_TIMEOUT_MS);

      if (!options?.isRetry) {
        setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
        setInput('');
      }
      setError(null);
      setFailedPrompt(null);
      setLoading(true);

      try {
        const headers = getAuthHeaders(authToken, {
          'Content-Type': 'application/json',
        });

        const payload: Record<string, unknown> = {
          sessionId,
          message: trimmed,
        };
        if (
          clientContext &&
          (clientContext.page ||
            clientContext.lastFailedCode ||
            clientContext.lastFailedMessage ||
            clientContext.lastCheckedUid ||
            clientContext.lastRegion)
        ) {
          payload.clientContext = clientContext;
        }

        const res = await fetch(apiUrl('/api/ai/chat'), {
          method: 'POST',
          credentials: 'include',
          headers,
          signal: controller.signal,
          body: JSON.stringify(payload),
        });

        const parsed = await readJsonSafe<{
          sessionId?: string;
          reply?: string;
          escalateSuggested?: boolean;
          dataSource?: AiDataSource;
          verifiedFacts?: string[];
          suggestions?: string[];
          usedFallback?: boolean;
          error?: string;
        }>(res);

        if (controller.signal.aborted) return;

        if (!parsed.ok || !parsed.data?.reply) {
          setFailedPrompt(trimmed);
          setError(
            parsed.error ||
              parsed.data?.error ||
              (lang === 'ar'
                ? 'تعذّر الحصول على رد من مساعد KRYPTON AI.'
                : lang === 'fr'
                ? 'Impossible d’obtenir une réponse de KRYPTON AI.'
                : 'Unable to get a response from KRYPTON AI.')
          );
        } else {
          const data = parsed.data;
          if (data.sessionId) setSessionId(data.sessionId);
          setMessages((prev) => [
            ...prev,
            {
              role: 'assistant',
              text: data.reply!,
              escalateSuggested: data.escalateSuggested,
              dataSource: data.dataSource,
              verifiedFacts: Array.isArray(data.verifiedFacts)
                ? data.verifiedFacts.slice(0, 6)
                : undefined,
              suggestions: Array.isArray(data.suggestions)
                ? data.suggestions.slice(0, 4)
                : undefined,
              usedFallback: data.usedFallback,
            },
          ]);
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          if (timedOutRef.current) {
            setFailedPrompt(trimmed);
            setError(
              lang === 'ar'
                ? 'انتهت مهلة الاتصال بمساعد KRYPTON AI. حاول مجدداً.'
                : lang === 'fr'
                ? 'Le délai de connexion à KRYPTON AI a expiré. Réessayez.'
                : 'KRYPTON AI request timed out. Please try again.'
            );
          }
          return;
        }
        setFailedPrompt(trimmed);
        setError(
          lang === 'ar'
            ? 'خطأ في الشبكة أثناء التواصل مع KRYPTON AI.'
            : lang === 'fr'
            ? 'Erreur réseau lors de la communication avec KRYPTON AI.'
            : 'Network error while contacting KRYPTON AI.'
        );
      } finally {
        window.clearTimeout(timeoutId);
        if (activeAbortRef.current === controller) {
          activeAbortRef.current = null;
        }
        setLoading(false);
      }
    },
    [authToken, cancelActiveRequest, clientContext, lang, loading, sessionId]
  );

  const isAr = lang === 'ar';
  const isFr = lang === 'fr';
  const quickPrompts = QUICK_PROMPTS_BY_LANG[lang] || QUICK_PROMPTS_BY_LANG.ar;

  return (
    <div className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] end-3 sm:end-4 z-50">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={
            isAr
              ? 'فتح مساعد KRYPTON AI'
              : isFr
              ? 'Ouvrir l’assistant KRYPTON AI'
              : 'Open KRYPTON AI Assistant'
          }
          className="min-h-[48px] inline-flex items-center gap-2.5 rounded-2xl border border-[#00E5FF]/45 bg-[#0E1326]/95 backdrop-blur-md px-4 py-3 text-sm font-bold text-[#F8FAFC] shadow-[0_10px_30px_rgba(0,0,0,0.45),0_0_24px_rgba(0,229,255,0.18)] hover:border-[#00E5FF] hover:bg-[#131A35] transition-colors cursor-pointer"
        >
          <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-xl border border-[#00E5FF]/45 bg-[#080B16] shrink-0">
            <img
              src="/assets/aistudio/726f6f6b-63d7-4b59-81b8-774853ccdad1_cc4d1e38.jpeg"
              alt="KRYPTON AI"
              loading="lazy"
              decoding="async"
              draggable={false}
              className="h-full w-full object-cover select-none pointer-events-none"
            />
          </span>
          <span className="hidden sm:inline-flex items-center gap-1.5 tracking-wide">
            <span>KRYPTON AI</span>
            <FacebookVerifiedBadge label={isAr ? 'حساب موثّق' : 'Verified'} />
          </span>
        </button>
      ) : (
        <div
          dir={dir}
          className="w-[calc(100vw-1.5rem)] max-w-[400px] rounded-2xl border border-[#00E5FF]/30 bg-[#080B16]/98 backdrop-blur-xl shadow-[0_20px_60px_rgba(0,0,0,0.65),0_0_32px_rgba(0,229,255,0.12)] overflow-hidden flex flex-col max-h-[min(82dvh,590px)]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-gradient-to-l from-[#0E1326] to-[#131A35] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl border border-[#00E5FF]/45 bg-[#080B16] shrink-0">
                <img
                  src="/assets/aistudio/726f6f6b-63d7-4b59-81b8-774853ccdad1_cc4d1e38.jpeg"
                  alt="KRYPTON AI"
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  className="h-full w-full object-cover select-none pointer-events-none"
                />
              </div>
              <div>
                <div className="font-display text-sm font-bold text-[#F8FAFC] tracking-wide inline-flex items-center gap-1.5">
                  <span>KRYPTON AI</span>
                  <FacebookVerifiedBadge label={isAr ? 'حساب موثّق' : 'Verified'} />
                </div>
                <div className="text-[11px] text-[#94A3B8]">
                  {isAr
                    ? 'مساعد ذكي وتشخيص فوري · AR / Darja / FR / EN'
                    : isFr
                    ? 'Assistant intelligent & diagnostic'
                    : 'Smart Assistant & Live Diagnostics'}
                </div>
              </div>
            </div>
            <button
              type="button"
              aria-label={
                isAr
                  ? 'إغلاق KRYPTON AI'
                  : isFr
                  ? 'Fermer KRYPTON AI'
                  : 'Close KRYPTON AI'
              }
              onClick={() => setOpen(false)}
              className="rounded-lg p-2 min-h-[40px] min-w-[40px] flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/5 cursor-pointer shrink-0 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[220px]">
            {clientContext?.lastFailedCode && (
              <div className="rounded-xl border border-[#9333EA]/35 bg-[#9333EA]/10 px-3 py-2 text-[11px] text-[#E9D5FF] flex items-center justify-between gap-2">
                <span className="truncate">
                  {isAr ? 'تم رصد آخر خطأ فحص:' : isFr ? 'Dernière erreur :' : 'Last check error:'}{' '}
                  <strong className="font-mono-tabular">{clientContext.lastFailedCode}</strong>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void sendMessage(
                      isAr
                        ? `لماذا ظهر الخطأ ${clientContext.lastFailedCode}${clientContext.lastCheckedUid ? ` للحساب ${clientContext.lastCheckedUid}` : ''}؟`
                        : isFr
                        ? `Pourquoi l’erreur ${clientContext.lastFailedCode}${clientContext.lastCheckedUid ? ` pour le compte ${clientContext.lastCheckedUid}` : ''} est-elle apparue ?`
                        : `Why did error ${clientContext.lastFailedCode}${clientContext.lastCheckedUid ? ` for UID ${clientContext.lastCheckedUid}` : ''} happen?`
                    )
                  }
                  disabled={loading}
                  className="shrink-0 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/15 px-2.5 py-1 text-[10px] font-bold text-[#8FF2FF] hover:bg-[#00E5FF]/25 cursor-pointer disabled:opacity-50"
                >
                  {isAr ? 'تشخيص الخطأ' : isFr ? 'Diagnostiquer' : 'Diagnose Error'}
                </button>
              </div>
            )}

            {messages.map((m, idx) => {
              const sourceMeta = m.dataSource ? DATA_SOURCE_META[m.dataSource] : null;
              const isLastAssistant =
                m.role === 'assistant' && idx === messages.length - 1;
              return (
                <div
                  key={idx}
                  className={`rounded-xl p-3 text-xs leading-relaxed space-y-2.5 ${
                    m.role === 'user'
                      ? 'bg-gradient-to-l from-[#2563EB]/25 to-[#00E5FF]/15 border border-[#00E5FF]/35 text-[#F8FAFC] ms-6'
                      : 'bg-[#0E1326] border border-white/10 text-[#E2E8F0] me-3'
                  }`}
                >
                  {m.role === 'assistant' && sourceMeta && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${sourceMeta.className}`}
                      >
                        <SourceIcon kind={sourceMeta.icon} />
                        <span>{sourceMeta.labels[lang] || sourceMeta.labels.ar}</span>
                      </span>
                      {m.usedFallback && m.dataSource !== 'local_fallback' && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-200">
                          {isAr ? 'مسار بديل نشط' : isFr ? 'Relais actif' : 'Fallback active'}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="whitespace-pre-wrap">{m.text}</div>

                  {m.verifiedFacts && m.verifiedFacts.length > 0 && (
                    <div className="rounded-lg border border-[#00FF87]/25 bg-[#00FF87]/5 p-2 space-y-1">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#7EFFBE]">
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                        <span>
                          {isAr
                            ? 'حقائق موثّقة من النظام'
                            : isFr
                            ? 'Données système vérifiées'
                            : 'Verified system facts'}
                        </span>
                      </div>
                      <ul className="space-y-1 text-[11px] text-[#CBD5E1] list-disc list-inside">
                        {m.verifiedFacts.map((fact, fIdx) => (
                          <li key={fIdx}>{fact}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {m.escalateSuggested && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onGoToComplaints();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#8FF2FF] hover:bg-[#00E5FF]/20 cursor-pointer"
                    >
                      <span>
                        {isAr
                          ? 'فتح قسم الشكاوى للتواصل مع الإدارة'
                          : isFr
                          ? 'Ouvrir le support pour contacter l’admin'
                          : 'Open support to contact admin'}
                      </span>
                    </button>
                  )}

                  {isLastAssistant && m.suggestions && m.suggestions.length > 0 && (
                    <div className="pt-1 flex flex-wrap gap-1.5">
                      {m.suggestions.map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          disabled={loading}
                          onClick={() => void sendMessage(suggestion)}
                          className="rounded-lg border border-[#00E5FF]/25 bg-[#080B16]/70 px-2.5 py-1 text-[10px] text-[#93C5FD] hover:border-[#00E5FF]/60 hover:text-[#F8FAFC] cursor-pointer disabled:opacity-50 transition-colors text-start"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {loading && (
              <div className="inline-flex items-center gap-2 text-xs text-[#00E5FF] px-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>{isAr ? 'جاري التحليل...' : isFr ? 'Analyse...' : 'Analyzing...'}</span>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-200 space-y-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-300" />
                  <span>{error}</span>
                </div>
                {failedPrompt && (
                  <button
                    type="button"
                    onClick={() => void sendMessage(failedPrompt, { isRetry: true })}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/40 bg-red-500/20 px-2.5 py-1 text-[11px] font-semibold text-red-100 hover:bg-red-500/30 cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>{isAr ? 'إعادة المحاولة' : isFr ? 'Réessayer' : 'Retry'}</span>
                  </button>
                )}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          <div className="px-3 pb-2 flex flex-wrap gap-1.5 border-t border-white/5 pt-2">
            {quickPrompts.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => void sendMessage(q)}
                className="min-h-[32px] rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1 text-[10px] text-[#94A3B8] hover:border-[#00E5FF]/55 hover:text-[#F8FAFC] cursor-pointer text-start disabled:opacity-50 transition-colors"
              >
                {q}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="border-t border-white/10 p-3 flex gap-2 bg-[#080B16]"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                isAr
                  ? 'اكتب سؤالك أو رمز الخطأ...'
                  : isFr
                  ? 'Posez votre question ou code...'
                  : 'Type your question or error code...'
              }
              className="flex-1 min-w-0 min-h-[42px] rounded-xl border border-white/15 bg-[#0E1326] px-3 py-2 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#00E5FF] focus:outline-none transition-colors"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label={isAr ? 'إرسال الرسالة' : isFr ? 'Envoyer le message' : 'Send message'}
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-gradient-to-br from-[#00E5FF] to-[#2563EB] px-3.5 py-2 text-[#080B16] font-bold hover:brightness-110 disabled:opacity-50 cursor-pointer shrink-0 transition"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
