import {
  CheckCircle2,
  Cpu,
  Database,
  Gamepad2,
  Loader2,
  MessageSquare,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import {
  getServiceUnavailableMessage,
  markServerOnline,
  probeServerReachability,
  useServerConnectivity,
} from '../lib/connectivity.ts';
import { useI18n, type SupportedLanguage } from '../lib/i18n.ts';
import {
  generateOfflineAiReply,
  getOfflineGreeting,
  type OfflineGameId,
} from '../lib/offlineAiEngine.ts';
import type { AiClientContext, AiDataSource } from '../types/krypton.ts';

const OfflineAiGames = lazy(() =>
  import('./OfflineAiGames.tsx').then((m) => ({ default: m.OfflineAiGames }))
);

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
        fill="#F8FAFC"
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
  openGamesTab?: OfflineGameId | true;
}

interface KryptonAiChatProps {
  authToken: string | null;
  aiConfigured?: boolean;
  clientContext?: AiClientContext;
  openSignal?: number;
  onGoToComplaints: () => void;
}

const OFFLINE_CHAT_STORAGE_KEY = 'krypton_offline_chat_v1';

const ONLINE_GREETING_BY_LANG: Record<SupportedLanguage, string> = {
  ar: 'مرحباً بك في مساعد KRYPTON AI! اسألني حول فحص حسابات Free Fire وPUBG Mobile، تشخيص أخطاء الاتصال (503 / 504 / VPN 403)، زيادة الإعجابات، وبطاقات KRYPTON DNA المجانية.',
  en: 'Welcome to KRYPTON AI! Ask me about Free Fire & PUBG checks, connection diagnostics (503, 504, VPN 403), Likes & free DNA cards.',
  fr: 'Bienvenue sur KRYPTON AI ! Posez vos questions sur Free Fire & PUBG, diagnostics (503, 504, VPN 403), Likes & cartes DNA gratuites.',
};

const ONLINE_PROMPTS_BY_LANG: Record<SupportedLanguage, string[]> = {
  ar: [
    'لماذا ظهر خطأ 503 أو 504؟',
    'كيف أنشئ بطاقة DNA مجاناً؟',
    'ما الفرق بين فاحص Free Fire وPUBG؟',
    'كيفاش نبعث لايكات لـ Free Fire؟',
  ],
  en: [
    'Why did error 503 or 504 happen?',
    'How do I generate a free DNA Card?',
    'Free Fire vs PUBG Checker?',
    'How do Free Fire Likes work?',
  ],
  fr: [
    'Pourquoi l’erreur 503 ou 504 ?',
    'Comment générer une carte DNA gratuite ?',
    'Différence Free Fire vs PUBG ?',
    'Comment envoyer des Likes Free Fire ?',
  ],
};

const OFFLINE_PROMPTS_BY_LANG: Record<SupportedLanguage, string[]> = {
  ar: [
    'العب معي XO',
    'قولي نكتة',
    'اعطيني لغز',
    'إعدادات هيدشوت Free Fire',
  ],
  en: [
    'Play XO with me',
    'Tell me a joke',
    'Give me a riddle',
    'Free Fire headshot settings',
  ],
  fr: [
    'Jouer au Morpion',
    'Raconte une blague',
    'Une énigme',
    'Sensibilité Free Fire',
  ],
};

const DATA_SOURCE_META: Record<
  AiDataSource,
  {
    labels: Record<SupportedLanguage, string>;
    className: string;
    icon: 'kb' | 'db' | 'diag' | 'llm' | 'fallback';
  }
> = {
  verified_local_kb: {
    labels: { ar: 'قاعدة معرفة موثّقة', en: 'Verified KB', fr: 'Base vérifiée' },
    className: 'border-[#00FF87]/35 bg-[#00FF87]/10 text-[#7EFFBE]',
    icon: 'kb',
  },
  verified_user_db: {
    labels: {
      ar: 'بيانات حساب موثّقة',
      en: 'Verified Account Data',
      fr: 'Données vérifiées',
    },
    className: 'border-[#00E5FF]/35 bg-[#00E5FF]/10 text-[#8FF2FF]',
    icon: 'db',
  },
  local_diagnostic: {
    labels: {
      ar: 'تشخيص تقني فوري',
      en: 'Live Diagnostic',
      fr: 'Diagnostic direct',
    },
    className: 'border-[#00E5FF]/40 bg-[#00E5FF]/15 text-[#D8B4FE]',
    icon: 'diag',
  },
  external_llm: {
    labels: { ar: 'تحليل ذكي AI', en: 'AI Analysis', fr: 'Analyse IA' },
    className: 'border-[#00E5FF]/45 bg-[#00E5FF]/15 text-[#93C5FD]',
    icon: 'llm',
  },
  local_fallback: {
    labels: {
      ar: 'محرك محلي أوفلاين',
      en: 'Local Offline Engine',
      fr: 'Moteur local',
    },
    className: 'border-amber-400/35 bg-amber-500/10 text-amber-200',
    icon: 'fallback',
  },
};

const CHAT_REQUEST_TIMEOUT_MS = 15000;

function SourceIcon({
  kind,
}: {
  kind: 'kb' | 'db' | 'diag' | 'llm' | 'fallback';
}) {
  if (kind === 'db') return <Database className="h-3 w-3 shrink-0" />;
  if (kind === 'diag') return <Wrench className="h-3 w-3 shrink-0" />;
  if (kind === 'llm') return <Sparkles className="h-3 w-3 shrink-0" />;
  if (kind === 'fallback') return <Cpu className="h-3 w-3 shrink-0" />;
  return <ShieldCheck className="h-3 w-3 shrink-0" />;
}

function loadSavedOfflineChat(lang: SupportedLanguage): ChatMessage[] {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(OFFLINE_CHAT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ChatMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.slice(-30);
        }
      }
    } catch {
      // ignore storage errors
    }
  }
  return [
    {
      role: 'assistant',
      text: getOfflineGreeting(lang),
      dataSource: 'local_fallback',
    },
  ];
}

function makeOnlineGreeting(lang: SupportedLanguage): ChatMessage[] {
  return [
    {
      role: 'assistant',
      text: ONLINE_GREETING_BY_LANG[lang],
      dataSource: 'verified_local_kb',
    },
  ];
}

export function KryptonAiChat({
  authToken,
  clientContext,
  openSignal,
  onGoToComplaints,
}: KryptonAiChatProps) {
  const { lang, dir } = useI18n();
  const [open, setOpen] = useState(false);
  const { isOnline: networkOnline, checkNow: checkConnectivityNow } =
    useServerConnectivity();
  // Hidden by default when online; user activates it via the toggle button beside X.
  const [manualOffline, setManualOffline] = useState(false);
  const [activeTab, setActiveTab] = useState<'chat' | 'games'>('chat');
  const [launchGame, setLaunchGame] = useState<OfflineGameId | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [onlineMessages, setOnlineMessages] = useState<ChatMessage[]>(() =>
    makeOnlineGreeting(lang)
  );
  const [offlineMessages, setOfflineMessages] = useState<ChatMessage[]>(() =>
    loadSavedOfflineChat(lang)
  );

  const isOfflineMode = !networkOnline || manualOffline;
  const messages = isOfflineMode ? offlineMessages : onlineMessages;

  const noticeTimerRef = useRef<number | null>(null);
  const localReplyTimerRef = useRef<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const timedOutRef = useRef(false);

  const flashNotice = useCallback((msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
      noticeTimerRef.current = null;
    }, 3200);
  }, []);

  const cancelActiveRequest = useCallback(() => {
    if (activeAbortRef.current) {
      activeAbortRef.current.abort();
      activeAbortRef.current = null;
    }
    if (localReplyTimerRef.current !== null) {
      window.clearTimeout(localReplyTimerRef.current);
      localReplyTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cancelActiveRequest();
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, [cancelActiveRequest]);

  useEffect(() => {
    if (networkOnline && !manualOffline) {
      setActiveTab('chat');
    }
  }, [networkOnline, manualOffline]);

  useEffect(() => {
    if (!isOfflineMode) {
      setActiveTab('chat');
    }
  }, [isOfflineMode]);

  useEffect(() => {
    if (openSignal && openSignal > 0) {
      setOpen(true);
      setActiveTab('chat');
      void checkConnectivityNow();
    }
  }, [openSignal, checkConnectivityNow]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        OFFLINE_CHAT_STORAGE_KEY,
        JSON.stringify(offlineMessages.slice(-30))
      );
    } catch {
      // ignore quota errors
    }
  }, [offlineMessages]);

  useEffect(() => {
    setOnlineMessages((prev) =>
      prev.length === 1 && prev[0].role === 'assistant'
        ? makeOnlineGreeting(lang)
        : prev
    );
    setOfflineMessages((prev) =>
      prev.length === 1 && prev[0].role === 'assistant'
        ? [
            {
              ...prev[0],
              text: getOfflineGreeting(lang),
            },
          ]
        : prev
    );
  }, [lang]);

  const langRef = useRef<SupportedLanguage>(lang);
  langRef.current = lang;
  const prevAuthTokenRef = useRef<string | null>(authToken);

  useEffect(() => {
    if (prevAuthTokenRef.current === authToken) return;
    prevAuthTokenRef.current = authToken;
    cancelActiveRequest();
    setSessionId(undefined);
    setOnlineMessages(makeOnlineGreeting(langRef.current));
    setLoading(false);
  }, [authToken, cancelActiveRequest]);

  useEffect(() => {
    if (!open || activeTab !== 'chat') return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [open, activeTab, messages, loading]);

  const isAr = lang === 'ar';
  const isFr = lang === 'fr';

  const handleToggleOfflineMode = () => {
    cancelActiveRequest();
    setLoading(false);

    if (!networkOnline) {
      // Already offline — keep automatic offline mode active and inform cleanly
      flashNotice(
        isAr
          ? 'لا يوجد اتصال بالإنترنت — وضع أوفلاين مفعّل تلقائياً.'
          : isFr
          ? 'Aucune connexion — le mode hors-ligne reste actif.'
          : 'No internet connection — offline mode stays active.'
      );
      return;
    }

    setManualOffline((prev) => {
      const next = !prev;
      if (next) {
        flashNotice(
          isAr
            ? 'تم تفعيل وضع أوفلاين — دردشة وألعاب محلية بالكامل.'
            : isFr
            ? 'Mode hors-ligne activé — chat & jeux locaux.'
            : 'Offline mode enabled — local chat & games ready.'
        );
      } else {
        setActiveTab('chat');
        flashNotice(
          isAr
            ? 'تمت العودة للوضع المباشر.'
            : isFr
            ? 'Retour au mode en ligne.'
            : 'Switched back to online mode.'
        );
      }
      return next;
    });
  };

  const handleResetChat = () => {
    cancelActiveRequest();
    setLoading(false);
    if (isOfflineMode) {
      setOfflineMessages([
        {
          role: 'assistant',
          text: getOfflineGreeting(lang),
          dataSource: 'local_fallback',
        },
      ]);
      try {
        window.localStorage.removeItem(OFFLINE_CHAT_STORAGE_KEY);
      } catch {
        // ignore
      }
    } else {
      setSessionId(undefined);
      setOnlineMessages(makeOnlineGreeting(lang));
    }
  };

  const appendOfflineReply = useCallback(
    (trimmed: string, offlineFlag: boolean, instant = false) => {
      const emit = () => {
        const local = generateOfflineAiReply(trimmed, lang, offlineFlag);
        setOfflineMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: local.text,
            dataSource: 'local_fallback',
            verifiedFacts: local.verifiedFacts,
            suggestions: local.suggestions,
            openGamesTab: local.openGamesTab,
          },
        ]);
        if (local.openGamesTab && local.openGamesTab !== true) {
          setLaunchGame(local.openGamesTab);
          setActiveTab('games');
        }
        setLoading(false);
      };

      if (instant) {
        emit();
        return;
      }

      setLoading(true);
      localReplyTimerRef.current = window.setTimeout(() => {
        localReplyTimerRef.current = null;
        emit();
      }, 260);
    },
    [lang]
  );

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || loading) return;

      setInput('');
      setActiveTab('chat');

      if (isOfflineMode) {
        setOfflineMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
        appendOfflineReply(trimmed, !networkOnline);
        return;
      }

      setOnlineMessages((prev) => [...prev, { role: 'user', text: trimmed }]);

      cancelActiveRequest();
      const controller = new AbortController();
      activeAbortRef.current = controller;
      timedOutRef.current = false;

      const timeoutId = window.setTimeout(() => {
        timedOutRef.current = true;
        controller.abort();
      }, CHAT_REQUEST_TIMEOUT_MS);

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
        markServerOnline();

        if (!parsed.ok || !parsed.data?.reply) {
          // Server is reachable: AI service itself had an issue — keep site/chat Online
          const local = generateOfflineAiReply(trimmed, lang, false);
          const aiNote = getServiceUnavailableMessage('ai', lang);
          setOnlineMessages((prev) => [
            ...prev,
            {
              role: 'assistant',
              text: `${aiNote}\n\n${local.text}`,
              dataSource: 'local_fallback',
              verifiedFacts: local.verifiedFacts,
              suggestions: local.suggestions,
              usedFallback: true,
            },
          ]);
        } else {
          const data = parsed.data;
          if (data.sessionId) setSessionId(data.sessionId);
          setOnlineMessages((prev) => [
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
        if (
          (err as { name?: string })?.name === 'AbortError' &&
          !timedOutRef.current
        ) {
          return;
        }
        // Distinguish real internet outage vs single AI service failure via /api/health
        const serverReachable = await probeServerReachability({ force: true });
        const local = generateOfflineAiReply(trimmed, lang, !serverReachable);
        const prefix = serverReachable
          ? `${getServiceUnavailableMessage('ai', lang)}\n\n`
          : '';
        setOnlineMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: `${prefix}${local.text}`,
            dataSource: 'local_fallback',
            verifiedFacts: local.verifiedFacts,
            suggestions: local.suggestions,
            usedFallback: serverReachable,
          },
        ]);
      } finally {
        window.clearTimeout(timeoutId);
        if (activeAbortRef.current === controller) {
          activeAbortRef.current = null;
        }
        setLoading(false);
      }
    },
    [
      appendOfflineReply,
      authToken,
      cancelActiveRequest,
      clientContext,
      isOfflineMode,
      lang,
      loading,
      networkOnline,
      sessionId,
    ]
  );

  const quickPrompts = isOfflineMode
    ? OFFLINE_PROMPTS_BY_LANG[lang] || OFFLINE_PROMPTS_BY_LANG.ar
    : ONLINE_PROMPTS_BY_LANG[lang] || ONLINE_PROMPTS_BY_LANG.ar;

  const offlineToggleTitle = isOfflineMode
    ? networkOnline
      ? isAr
        ? 'إيقاف وضع أوفلاين والعودة للاتصال'
        : isFr
        ? 'Revenir au mode en ligne'
        : 'Exit Offline Mode'
      : isAr
      ? 'وضع أوفلاين مفعّل (لا يوجد إنترنت)'
      : isFr
      ? 'Mode hors-ligne actif (sans réseau)'
      : 'Offline Mode active (no internet)'
    : isAr
    ? 'تفعيل وضع أوفلاين'
    : isFr
    ? 'Activer le mode hors-ligne'
    : 'Enable Offline Mode';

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
          className="min-h-[48px] inline-flex items-center gap-2.5 rounded-2xl border border-[#00E5FF]/45 bg-[#0E1326]/95 backdrop-blur-md px-4 py-3 text-sm font-bold text-[#F8FAFC] hover:border-[#00E5FF] hover:bg-[#131A35] transition-colors cursor-pointer"
        >
          <span className="relative flex h-8 w-8 items-center justify-center overflow-hidden rounded-xl border border-[#00E5FF]/45 bg-[#080B16] shrink-0">
            <img
              src="/assets/aistudio/krypton-ai-avatar.webp"
              alt="KRYPTON AI"
              width={32}
              height={32}
              loading="lazy"
              decoding="async"
              draggable={false}
              className="h-full w-full object-cover select-none pointer-events-none"
            />
            {!networkOnline && (
              <span
                aria-hidden="true"
                className="absolute -bottom-0.5 -end-0.5 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-[#0E1326]"
              />
            )}
          </span>
          <span className="hidden sm:inline-flex items-center gap-1.5 tracking-wide">
            <span>KRYPTON AI</span>
            <FacebookVerifiedBadge label={isAr ? 'حساب موثّق' : 'Verified'} />
          </span>
        </button>
      ) : (
        <div
          dir={dir}
          className={`w-[calc(100vw-1.5rem)] max-w-[400px] rounded-2xl border bg-[#080B16]/98 backdrop-blur-xl shadow-[0_24px_64px_rgba(0,0,0,0.7)] overflow-hidden flex flex-col max-h-[min(82dvh,600px)] transition-colors ${
            isOfflineMode
              ? 'border-amber-400/35 shadow-[0_24px_64px_rgba(0,0,0,0.72),0_0_28px_rgba(245,158,11,0.08)]'
              : 'border-[#00E5FF]/30'
          }`}
        >
          {/* Header */}
          <div
            className={`flex items-center justify-between gap-2 border-b border-white/10 px-3.5 py-3 transition-colors ${
              isOfflineMode
                ? 'bg-gradient-to-l from-[#121322] to-[#17162A]'
                : 'bg-gradient-to-l from-[#0E1326] to-[#131A35]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl border bg-[#080B16] shrink-0 ${
                  isOfflineMode
                    ? 'border-amber-400/50'
                    : 'border-[#00E5FF]/45'
                }`}
              >
                <img
                  src="/assets/aistudio/krypton-ai-avatar.webp"
                  alt="KRYPTON AI"
                  width={36}
                  height={36}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  className="h-full w-full object-cover select-none pointer-events-none"
                />
              </div>
              <div className="min-w-0">
                <div className="font-display text-sm font-bold text-[#F8FAFC] tracking-wide inline-flex items-center gap-1.5">
                  <span>KRYPTON AI</span>
                  <FacebookVerifiedBadge
                    label={isAr ? 'حساب موثّق' : 'Verified'}
                  />
                </div>
                <div className="text-[10.5px] truncate flex items-center gap-1.5">
                  {isOfflineMode ? (
                    <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                      <span>
                        {!networkOnline
                          ? isAr
                            ? 'لا يوجد إنترنت · محلي نشط'
                            : isFr
                            ? 'Sans réseau · local actif'
                            : 'No internet · local active'
                          : isAr
                          ? 'وضع أوفلاين نشط'
                          : isFr
                          ? 'Mode hors-ligne actif'
                          : 'Offline mode active'}
                      </span>
                    </span>
                  ) : (
                    <span className="text-[#94A3B8]">
                      {isAr
                        ? 'مساعد المنصة الذكي'
                        : isFr
                        ? 'Assistant intelligent'
                        : 'Platform AI Assistant'}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {activeTab === 'chat' && messages.length > 1 && (
                <button
                  type="button"
                  onClick={handleResetChat}
                  aria-label={
                    isAr
                      ? 'محادثة جديدة'
                      : isFr
                      ? 'Nouvelle discussion'
                      : 'New chat'
                  }
                  title={
                    isAr
                      ? 'محادثة جديدة'
                      : isFr
                      ? 'Nouvelle discussion'
                      : 'New chat'
                  }
                  className="rounded-lg h-9 w-9 flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/5 cursor-pointer transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}

              {/* Offline Mode toggle placed directly beside X */}
              <button
                type="button"
                onClick={handleToggleOfflineMode}
                aria-pressed={isOfflineMode}
                aria-label={offlineToggleTitle}
                title={offlineToggleTitle}
                className={`rounded-lg h-9 w-9 flex items-center justify-center border transition-all cursor-pointer shrink-0 ${
                  isOfflineMode
                    ? 'border-amber-400/55 bg-amber-500/15 text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.2)] hover:bg-amber-500/25'
                    : 'border-white/10 bg-white/5 text-[#94A3B8] hover:border-[#00E5FF]/45 hover:text-[#00E5FF] hover:bg-[#00E5FF]/10'
                }`}
              >
                <WifiOff className="h-4 w-4" />
              </button>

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
                className="rounded-lg h-9 w-9 flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/5 cursor-pointer shrink-0 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {notice && (
            <div
              role="status"
              aria-live="polite"
              className="border-b border-white/10 bg-[#0E1326] px-3.5 py-1.5 text-[10.5px] font-medium text-amber-200 text-center"
            >
              {notice}
            </div>
          )}

          {/* Offline Studio segmented switcher — visible ONLY when Offline Mode is active */}
          {isOfflineMode && (
            <div className="p-2 border-b border-white/10 bg-[#0A0E1B]">
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#060913] p-1 border border-white/5">
                <button
                  type="button"
                  onClick={() => setActiveTab('chat')}
                  className={`py-2 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    activeTab === 'chat'
                      ? 'bg-[#00E5FF]/15 text-[#8FF2FF] border border-[#00E5FF]/35'
                      : 'border border-transparent text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>
                    {isAr
                      ? 'محادثة محلية'
                      : isFr
                      ? 'Chat local'
                      : 'Local Chat'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('games')}
                  className={`py-2 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    activeTab === 'games'
                      ? 'bg-[#00FF87]/15 text-[#7EFFBE] border border-[#00FF87]/35'
                      : 'border border-transparent text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  <Gamepad2 className="h-3.5 w-3.5" />
                  <span>
                    {isAr
                      ? 'ألعاب أوفلاين'
                      : isFr
                      ? 'Jeux hors-ligne'
                      : 'Offline Games'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {isOfflineMode && activeTab === 'games' ? (
            <Suspense
              fallback={
                <div className="flex flex-1 items-center justify-center p-8 text-xs text-[#94A3B8]">
                  <Loader2 className="h-5 w-5 animate-spin text-[#00FF87]" />
                </div>
              }
            >
              <OfflineAiGames lang={lang} initialGame={launchGame} />
            </Suspense>
          ) : (
            <>
              <div className="flex-1 overflow-y-auto p-3.5 space-y-3 min-h-[230px]">
                {!isOfflineMode && clientContext?.lastFailedCode && (
                  <div className="rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-3 py-2 text-[11px] text-[#00FF87] flex items-center justify-between gap-2">
                    <span className="truncate">
                      {isAr
                        ? 'تم رصد آخر خطأ فحص:'
                        : isFr
                        ? 'Dernière erreur :'
                        : 'Last check error:'}{' '}
                      <strong className="font-mono-tabular">
                        {clientContext.lastFailedCode}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void sendMessage(
                          isAr
                            ? `لماذا ظهر الخطأ ${clientContext.lastFailedCode}${
                                clientContext.lastCheckedUid
                                  ? ` للحساب ${clientContext.lastCheckedUid}`
                                  : ''
                              }؟`
                            : isFr
                            ? `Pourquoi l’erreur ${clientContext.lastFailedCode}${
                                clientContext.lastCheckedUid
                                  ? ` pour le compte ${clientContext.lastCheckedUid}`
                                  : ''
                              } est-elle apparue ?`
                            : `Why did error ${clientContext.lastFailedCode}${
                                clientContext.lastCheckedUid
                                  ? ` for UID ${clientContext.lastCheckedUid}`
                                  : ''
                              } happen?`
                        )
                      }
                      disabled={loading}
                      className="shrink-0 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/15 px-2.5 py-1 text-[10px] font-bold text-[#8FF2FF] hover:bg-[#00E5FF]/25 cursor-pointer disabled:opacity-50"
                    >
                      {isAr
                        ? 'تشخيص الخطأ'
                        : isFr
                        ? 'Diagnostiquer'
                        : 'Diagnose Error'}
                    </button>
                  </div>
                )}

                {messages.map((m, idx) => {
                  const sourceMeta = m.dataSource
                    ? DATA_SOURCE_META[m.dataSource]
                    : null;
                  const isLastAssistant =
                    m.role === 'assistant' && idx === messages.length - 1;
                  return (
                    <div
                      key={idx}
                      className={`rounded-xl p-3 text-xs leading-relaxed space-y-2.5 ${
                        m.role === 'user'
                          ? 'bg-gradient-to-l from-[#00E5FF]/25 to-[#00E5FF]/15 border border-[#00E5FF]/35 text-[#F8FAFC] ms-6'
                          : 'bg-[#0E1326] border border-white/10 text-[#E2E8F0] me-3'
                      }`}
                    >
                      {m.role === 'assistant' && sourceMeta && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${sourceMeta.className}`}
                          >
                            <SourceIcon kind={sourceMeta.icon} />
                            <span>
                              {sourceMeta.labels[lang] || sourceMeta.labels.ar}
                            </span>
                          </span>
                          {m.usedFallback &&
                            m.dataSource !== 'local_fallback' && (
                              <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-200">
                                {isAr
                                  ? 'مسار بديل نشط'
                                  : isFr
                                  ? 'Relais actif'
                                  : 'Fallback active'}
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
                                ? 'معلومات محفوظة محلياً'
                                : isFr
                                ? 'Données locales vérifiées'
                                : 'Verified facts'}
                            </span>
                          </div>
                          <ul className="space-y-1 text-[11px] text-[#CBD5E1] list-disc list-inside">
                            {m.verifiedFacts.map((fact, fIdx) => (
                              <li key={fIdx}>{fact}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {isOfflineMode && m.openGamesTab && (
                        <button
                          type="button"
                          onClick={() => {
                            setLaunchGame(
                              m.openGamesTab === true
                                ? null
                                : (m.openGamesTab ?? null)
                            );
                            setActiveTab('games');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#00FF87]/45 bg-[#00FF87]/12 px-2.5 py-1.5 text-[11px] font-bold text-[#7EFFBE] hover:bg-[#00FF87]/20 cursor-pointer"
                        >
                          <Gamepad2 className="h-3.5 w-3.5" />
                          <span>
                            {isAr
                              ? 'فتح ألعاب أوفلاين'
                              : isFr
                              ? 'Ouvrir les jeux'
                              : 'Open Offline Games'}
                          </span>
                        </button>
                      )}

                      {m.escalateSuggested && !isOfflineMode && (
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

                      {isLastAssistant &&
                        m.suggestions &&
                        m.suggestions.length > 0 && (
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
                    <span>
                      {isOfflineMode
                        ? isAr
                          ? 'جاري التفكير محلياً...'
                          : isFr
                          ? 'Réponse locale...'
                          : 'Thinking locally...'
                        : isAr
                        ? 'جاري التحليل...'
                        : isFr
                        ? 'Analyse...'
                        : 'Analyzing...'}
                    </span>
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
                    className="min-h-[30px] rounded-lg border border-white/10 bg-[#0E1326] px-2.5 py-1 text-[10px] text-[#94A3B8] hover:border-[#00E5FF]/55 hover:text-[#F8FAFC] cursor-pointer text-start disabled:opacity-50 transition-colors"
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
                    isOfflineMode
                      ? isAr
                        ? 'دردش أو اطلب لعبة أوفلاين...'
                        : isFr
                        ? 'Discute ou lance un jeu...'
                        : 'Chat or launch a local game...'
                      : isAr
                      ? 'اكتب سؤالك أو رمز الخطأ...'
                      : isFr
                      ? 'Posez votre question ou code...'
                      : 'Type your question or error code...'
                  }
                  className="flex-1 min-w-0 min-h-[42px] rounded-xl border border-white/10 bg-[#0E1326] px-3 py-2 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#00E5FF] focus:outline-none transition-colors"
                />
                <button
                  type="submit"
                  disabled={loading || !input.trim()}
                  aria-label={
                    isAr
                      ? 'إرسال الرسالة'
                      : isFr
                      ? 'Envoyer le message'
                      : 'Send message'
                  }
                  className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-[#00E5FF] px-3.5 py-2 text-[#080B16] font-bold hover:brightness-110 disabled:opacity-50 cursor-pointer shrink-0 transition"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </>
          )}
        </div>
      )}
    </div>
  );
}
