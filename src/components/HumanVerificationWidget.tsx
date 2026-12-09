import {
  Check,
  CheckCircle2,
  Crosshair,
  Crown,
  Flame,
  Gem,
  HelpCircle,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiUrl, readJsonSafe } from '../lib/api.ts';
import type {
  ChallengeIcon,
  ChallengeShape,
  HumanChallenge,
  KryptonChallengeOption,
  PublicAppConfig,
} from '../types/krypton.ts';

export interface CaptchaPayload {
  turnstileToken?: string;
  challengeToken?: string;
  challengeAnswer?: string;
}

interface HumanVerificationWidgetProps {
  config?: PublicAppConfig | null;
  refreshSignal: number;
  onChange: (payload: CaptchaPayload) => void;
  required?: boolean;
}

type Lang = 'ar' | 'en' | 'fr';

function ShapeSvg({
  shape,
  color,
  className = 'h-7 w-7',
}: {
  shape?: ChallengeShape;
  color?: string;
  className?: string;
}) {
  const fillColor = color || '#18B982';
  switch (shape) {
    case 'square':
      return (
        <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true" className={className} fill="none">
          <rect
            x="4"
            y="4"
            width="24"
            height="24"
            rx="5"
            fill={fillColor}
            fillOpacity="0.22"
            stroke={fillColor}
            strokeWidth="2.5"
          />
        </svg>
      );
    case 'triangle':
      return (
        <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true" className={className} fill="none">
          <polygon
            points="16,4 28,27 4,27"
            fill={fillColor}
            fillOpacity="0.22"
            stroke={fillColor}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'diamond':
      return (
        <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true" className={className} fill="none">
          <polygon
            points="16,3 29,16 16,29 3,16"
            fill={fillColor}
            fillOpacity="0.22"
            stroke={fillColor}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'star':
      return (
        <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true" className={className} fill="none">
          <polygon
            points="16,2 20.5,11.5 30.5,12.5 23,19.5 25.5,29.5 16,24 6.5,29.5 9,19.5 1.5,12.5 11.5,11.5"
            fill={fillColor}
            fillOpacity="0.22"
            stroke={fillColor}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'circle':
    default:
      return (
        <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true" className={className} fill="none">
          <circle
            cx="16"
            cy="16"
            r="12"
            fill={fillColor}
            fillOpacity="0.22"
            stroke={fillColor}
            strokeWidth="2.5"
          />
        </svg>
      );
  }
}

function IconGlyph({
  icon,
  color,
  className = 'h-6 w-6',
}: {
  icon?: ChallengeIcon;
  color?: string;
  className?: string;
}) {
  const iconColor = color || '#18B982';
  const style = { color: iconColor };

  switch (icon) {
    case 'gem':
      return <Gem aria-hidden="true" className={className} style={style} />;
    case 'shield':
      return <ShieldCheck aria-hidden="true" className={className} style={style} />;
    case 'flame':
      return <Flame aria-hidden="true" className={className} style={style} />;
    case 'zap':
      return <Zap aria-hidden="true" className={className} style={style} />;
    case 'crosshair':
      return <Crosshair aria-hidden="true" className={className} style={style} />;
    case 'crown':
      return <Crown aria-hidden="true" className={className} style={style} />;
    default:
      return <HelpCircle aria-hidden="true" className={className} style={style} />;
  }
}

export function HumanVerificationWidget({
  refreshSignal,
  onChange,
  required = true,
}: HumanVerificationWidgetProps) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [challenge, setChallenge] = useState<HumanChallenge | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [customAnswer, setCustomAnswer] = useState<string>('');
  const [lang, setLang] = useState<Lang>('ar');

  const loadChallenge = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSelectedOptionId(null);
    setCustomAnswer('');
    onChangeRef.current({});

    try {
      const res = await fetch(apiUrl('/api/auth/challenge'));
      const parsed = await readJsonSafe<{
        challenge?: HumanChallenge;
        error?: string;
      }>(res);

      if (parsed.ok && parsed.data?.challenge) {
        setChallenge(parsed.data.challenge);
      } else {
        setChallenge(null);
        setError(
          parsed.error ||
            parsed.data?.error ||
            'تعذّر تحميل تحدي التحقق البشري من الخادم.'
        );
      }
    } catch {
      setChallenge(null);
      setError('خطأ في الاتصال بالخادم لتحميل التحدي الأمني.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadChallenge();
  }, [refreshSignal, loadChallenge]);

  const handleSelectOption = (option: KryptonChallengeOption) => {
    if (!challenge) return;
    setSelectedOptionId(option.id);
    setCustomAnswer('');
    onChangeRef.current({
      challengeToken: challenge.token,
      challengeAnswer: option.id,
    });
  };

  const handleCustomAnswerChange = (val: string) => {
    if (!challenge) return;
    const clean = val.trim();
    setCustomAnswer(clean);
    setSelectedOptionId(null);
    onChangeRef.current({
      challengeToken: challenge.token,
      challengeAnswer: clean,
    });
  };

  const getInstruction = () => {
    if (!challenge?.instruction) return challenge?.prompt || '';
    return challenge.instruction[lang] || challenge.instruction.ar;
  };

  const isSolved = Boolean(selectedOptionId || customAnswer.trim());

  return (
    <div
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="rounded-2xl border border-white/10 bg-[#06090D] p-3.5 sm:p-4 space-y-3.5 transition-all shadow-inner hover:border-white/20"
    >
      {/* Header bar: Brand, Status, Language Switcher, Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
        <div className="flex items-center gap-2">
          <div
            className={`flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
              isSolved
                ? 'bg-[#18B982]/15 border-[#18B982]/40 text-[#18B982]'
                : 'bg-[#111820] border-white/10 text-[#22D3EE]'
            }`}
          >
            {isSolved ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <ShieldCheck className="h-4 w-4" />
            )}
          </div>
          <div>
            <div className="font-display text-xs font-bold text-[#F8FAFC] tracking-wide flex items-center gap-1.5">
              <span>KRYPTON HUMAN CHECK</span>
              {isSolved && (
                <span className="inline-flex items-center gap-1 rounded-md bg-[#18B982]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#18B982]">
                  <Check className="h-2.5 w-2.5" />
                  <span>{lang === 'ar' ? 'مكتمل' : lang === 'fr' ? 'Prêt' : 'Ready'}</span>
                </span>
              )}
            </div>
            <p className="text-[10px] text-[#94A3B8]">
              {lang === 'ar'
                ? 'تحدٍّ أمني تفاعلي مباشر'
                : lang === 'fr'
                ? 'Défi interactif sécurisé'
                : 'Interactive Human Check'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Language Switcher */}
          <div className="inline-flex items-center rounded-lg bg-[#111820] p-0.5 border border-white/10 text-[10px] font-mono-tabular font-semibold">
            {(['ar', 'en', 'fr'] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLang(l)}
                className={`rounded px-1.5 py-0.5 transition-colors cursor-pointer ${
                  lang === l
                    ? 'bg-[#18B982] text-[#06090D] font-bold'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {l.toUpperCase()}
              </button>
            ))}
          </div>

          {/* New Challenge Refresh Button */}
          <button
            type="button"
            onClick={() => void loadChallenge()}
            disabled={loading}
            title={lang === 'ar' ? 'تحدٍّ جديد' : lang === 'fr' ? 'Nouveau défi' : 'New challenge'}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#111820] px-2 py-1 text-[11px] font-semibold text-[#F8FAFC] hover:border-[#18B982] hover:text-[#18B982] transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">
              {lang === 'ar' ? 'تحدٍّ جديد' : lang === 'fr' ? 'Nouveau' : 'New'}
            </span>
          </button>
        </div>
      </div>

      {/* Challenge Content Area */}
      {loading ? (
        <div className="flex items-center justify-center py-6 gap-2 text-xs text-[#94A3B8]">
          <Loader2 className="h-4 w-4 animate-spin text-[#18B982]" />
          <span>
            {lang === 'ar'
              ? 'جاري تجهيز التحدي البشري...'
              : lang === 'fr'
              ? 'Génération du défi...'
              : 'Preparing challenge...'}
          </span>
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-center space-y-2">
          <p className="text-xs text-red-300">{error}</p>
          <button
            type="button"
            onClick={() => void loadChallenge()}
            className="rounded-lg bg-[#18B982] px-3 py-1 text-xs font-bold text-[#06090D] cursor-pointer"
          >
            {lang === 'ar' ? 'إعادة المحاولة' : lang === 'fr' ? 'Réessayer' : 'Retry'}
          </button>
        </div>
      ) : challenge ? (
        <div className="space-y-3">
          {/* Instruction banner */}
          <div className="rounded-xl border border-white/10 bg-[#111820] p-2.5 flex items-center justify-between gap-2">
            <div className="space-y-0.5">
              <span className="text-[10px] font-semibold tracking-wider text-[#22D3EE] uppercase">
                {challenge.title}
              </span>
              <p className="text-xs sm:text-sm font-bold text-[#F8FAFC] leading-snug">
                {getInstruction()}
              </p>
            </div>

            {/* Target model preview badge (for pattern_match or color_match) */}
            {challenge.target && (
              <div className="shrink-0 flex items-center gap-1.5 rounded-lg border border-[#18B982]/40 bg-[#06090D] px-2.5 py-1.5 shadow-sm">
                <span className="text-[10px] text-[#94A3B8] font-medium hidden sm:inline">
                  {lang === 'ar' ? 'النموذج:' : 'Target:'}
                </span>
                {challenge.target.shape ? (
                  <ShapeSvg
                    shape={challenge.target.shape}
                    color={challenge.target.color}
                    className="h-6 w-6"
                  />
                ) : challenge.target.icon ? (
                  <IconGlyph
                    icon={challenge.target.icon}
                    color={challenge.target.color}
                    className="h-6 w-6"
                  />
                ) : null}
              </div>
            )}
          </div>

          {/* Sequence visual chips (for sequence type) */}
          {challenge.sequence && challenge.sequence.length > 0 && (
            <div className="flex items-center justify-center gap-1.5 sm:gap-2 py-1">
              {challenge.sequence.map((item, idx) => {
                const isTarget = item === '?';
                return (
                  <div
                    key={idx}
                    className={`flex h-9 min-w-9 sm:h-10 sm:min-w-10 items-center justify-center rounded-xl border px-2.5 font-mono-tabular text-xs sm:text-sm font-bold transition-all ${
                      isTarget
                        ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-[#22D3EE] animate-pulse ring-2 ring-[#22D3EE]/20'
                        : 'border-white/10 bg-[#111820] text-[#F8FAFC]'
                    }`}
                  >
                    {item}
                  </div>
                );
              })}
            </div>
          )}

          {/* Interactive Options Grid */}
          <div
            role="group"
            aria-label={getInstruction()}
            className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5"
          >
            {challenge.options.map((opt, idx) => {
              const isSelected = selectedOptionId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={opt.label || `Option ${idx + 1}`}
                  onClick={() => handleSelectOption(opt)}
                  className={`group relative flex flex-col items-center justify-center gap-2 rounded-xl border p-3 text-center transition-all cursor-pointer select-none min-h-[60px] ${
                    isSelected
                      ? 'border-[#18B982] bg-[#18B982]/15 ring-2 ring-[#18B982]/30 shadow-lg shadow-[#18B982]/10'
                      : 'border-white/10 bg-[#111820] hover:border-white/25 hover:bg-[#16202b]'
                  }`}
                >
                  {/* Visual Shape */}
                  {opt.shape && (
                    <ShapeSvg
                      shape={opt.shape}
                      color={opt.color}
                      className="h-8 w-8 transition-transform group-hover:scale-110"
                    />
                  )}

                  {/* Visual Icon */}
                  {opt.icon && (
                    <IconGlyph
                      icon={opt.icon}
                      color={opt.color}
                      className="h-8 w-8 transition-transform group-hover:scale-110"
                    />
                  )}

                  {/* Text / Numeric Label */}
                  {opt.label && (
                    <span className="font-mono-tabular text-sm font-bold text-[#F8FAFC]">
                      {opt.label}
                    </span>
                  )}

                  {/* Active selection dot indicator */}
                  {isSelected && (
                    <div className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#18B982] text-[#06090D]">
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Optional manual text input (shown for math challenge for keyboard accessibility) */}
          {challenge.type === 'math' && (
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/5 text-[11px] text-[#94A3B8]">
              <span>
                {lang === 'ar'
                  ? 'أو اكتب النتيجة مباشرة:'
                  : lang === 'fr'
                  ? 'Ou saisissez la réponse :'
                  : 'Or enter result directly:'}
              </span>
              <input
                type="text"
                inputMode="numeric"
                required={required && !isSolved}
                value={customAnswer}
                onChange={(e) => handleCustomAnswerChange(e.target.value)}
                placeholder={lang === 'ar' ? 'الناتج' : 'Result'}
                className="w-24 rounded-lg border border-white/15 bg-[#111820] px-2.5 py-1 text-center font-mono-tabular text-xs text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
              />
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
