import { AlertCircle, Bot, Loader2, Send, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  escalateSuggested?: boolean;
}

interface KryptonAiChatProps {
  authToken: string | null;
  aiConfigured: boolean;
  onGoToComplaints: () => void;
}

const QUICK_PROMPTS = [
  'كيفاش نربح نقاط الإحالة (+10 نقاط)؟',
  'كيفاش نصنع بطاقة KRYPTON DNA لـ Free Fire أو PUBG؟',
  'كيف أستخدم زر زيادة الإعجابات داخل فاحص Free Fire؟',
];

export function KryptonAiChat({
  authToken,
  aiConfigured,
  onGoToComplaints,
}: KryptonAiChatProps) {
  const [open, setOpen] = useState(false);
  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const initialGreeting: ChatMessage = {
    role: 'assistant',
    text: 'مرحباً بك في مساعد KRYPTON AI! اسألني بالعربية، الدارجة الجزائرية، الفرنسية أو الإنجليزية حول فحص حسابات Free Fire وPUBG Mobile، زر زيادة الإعجابات، محافظ النقاط، الدعوات (+10 نقاط)، بطاقات KRYPTON DNA، أو متابعة شكاواك.',
  };
  const [messages, setMessages] = useState<ChatMessage[]>([initialGreeting]);

  useEffect(() => {
    setSessionId(undefined);
    setMessages([initialGreeting]);
    setError(null);
  }, [authToken]);

  useEffect(() => {
    if (!open) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [open, messages, loading, error]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setInput('');
    setError(null);
    setLoading(true);

    try {
      const headers = getAuthHeaders(authToken, {
        'Content-Type': 'application/json',
      });

      const res = await fetch(apiUrl('/api/ai/chat'), {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          sessionId,
          message: trimmed,
        }),
      });
      const parsed = await readJsonSafe<{
        sessionId?: string;
        reply?: string;
        escalateSuggested?: boolean;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.reply) {
        setError(
          parsed.error ||
            parsed.data?.error ||
            'تعذّر الاتصال بمساعد KRYPTON AI.'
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
          },
        ]);
      }
    } catch {
      setError('خطأ في الشبكة أثناء التواصل مع KRYPTON AI.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-3 sm:right-4 z-50">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open KRYPTON AI Assistant"
          className="min-h-[48px] inline-flex items-center gap-2.5 rounded-2xl border border-[#D4AF37]/50 bg-[#1F1F1F] px-4 py-3 text-sm font-bold text-[#F8FAFC] shadow-2xl hover:border-[#D4AF37] hover:bg-[#262626] transition-colors cursor-pointer"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#D4AF37] text-[#171717]">
            <Bot className="h-4 w-4" />
          </span>
          <span className="hidden sm:inline">KRYPTON AI</span>
        </button>
      ) : (
        <div
          dir="rtl"
          className="w-[calc(100vw-1.5rem)] sm:w-96 rounded-2xl border border-white/15 bg-[#171717] shadow-2xl overflow-hidden flex flex-col max-h-[min(80dvh,560px)]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#1F1F1F] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#D4AF37]/15 text-[#D4AF37]">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <div className="font-display text-sm font-bold text-[#F8FAFC]">
                  KRYPTON AI
                </div>
                <div className="text-[11px] text-[#94A3B8]">
                  مساعد الدعم الذكي · الدارجة / العربية / FR / EN
                </div>
              </div>
            </div>
            <button
              type="button"
              aria-label="Close KRYPTON AI"
              onClick={() => setOpen(false)}
              className="rounded-lg p-2 min-h-[40px] min-w-[40px] flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[240px]">
            {!aiConfigured && (
              <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  مساعد KRYPTON AI غير مفعّل حالياً من قبل الإدارة.
                </span>
              </div>
            )}

            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`rounded-xl p-3 text-xs leading-relaxed space-y-2 ${
                  m.role === 'user'
                    ? 'bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-[#F8FAFC] mr-6'
                    : 'bg-[#1F1F1F] border border-white/10 text-[#F8FAFC] ml-4'
                }`}
              >
                <div className="whitespace-pre-wrap">{m.text}</div>
                {m.escalateSuggested && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onGoToComplaints();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5F1E6]/40 bg-[#F5F1E6]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#F5F1E6] hover:bg-[#F5F1E6]/20 cursor-pointer"
                  >
                    <span>فتح قسم الشكاوى للتواصل مع الإدارة</span>
                  </button>
                )}
              </div>
            ))}

            {loading && (
              <div className="inline-flex items-center gap-2 text-xs text-[#F5F1E6] px-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>جاري التفكير...</span>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
                {error}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          <div className="px-3 pb-2 flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void sendMessage(q)}
                className="min-h-[36px] rounded-lg border border-white/10 bg-[#1F1F1F] px-2.5 py-1.5 text-[11px] text-[#94A3B8] hover:border-[#D4AF37] hover:text-[#F8FAFC] cursor-pointer text-start"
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
            className="border-t border-white/10 p-3 flex gap-2 bg-[#171717]"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="اكتب رسالتك هنا..."
              className="flex-1 min-w-0 min-h-[42px] rounded-xl border border-white/15 bg-[#1F1F1F] px-3 py-2 text-xs text-[#F8FAFC] focus:border-[#D4AF37] focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send message"
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-[#D4AF37] px-3.5 py-2 text-[#171717] font-bold hover:bg-[#E5C158] disabled:opacity-50 cursor-pointer shrink-0"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
