import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiUrl, readJsonSafe } from '../lib/api.ts';
import type {
  ChallengeImageKind,
  ChallengeSequenceToken,
  ChallengeShape,
  HumanChallenge,
  KryptonChallengeOption,
  PublicAppConfig,
} from '../types/krypton.ts';

export interface CaptchaPayload {
  challengeProof?: string;
}

interface HumanVerificationWidgetProps {
  config?: PublicAppConfig | null;
  refreshSignal: number;
  onChange: (payload: CaptchaPayload) => void;
  required?: boolean;
}

type Lang = 'ar' | 'en' | 'fr';

const COPY: Record<
  Lang,
  {
    subtitle: string;
    newChallenge: string;
    loading: string;
    loadError: string;
    retry: string;
    targetLabel: string;
    selectedCount: string;
    resetOrder: string;
    mathOrType: string;
    mathPlaceholder: string;
    verifyBtn: string;
    verifyingBtn: string;
    verifiedBadge: string;
    verifiedBanner: string;
    attemptsLeft: string;
    selectHint: string;
    sizeOrderHint: string;
    expiredNotice: string;
    lockedNotice: string;
    invalidKeyNotice: string;
    networkError: string;
  }
> = {
  ar: {
    subtitle: 'نظام التحقق الأمني التفاعلي',
    newChallenge: 'تحدٍّ جديد',
    loading: 'جاري تجهيز التحدي الأمني...',
    loadError: 'تعذّر تحميل التحدي من الخادم.',
    retry: 'إعادة المحاولة',
    targetLabel: 'المطلوب:',
    selectedCount: 'المحدد:',
    resetOrder: 'إعادة الترتيب',
    mathOrType: 'أو اكتب النتيجة:',
    mathPlaceholder: 'الناتج',
    verifyBtn: 'تحقق الآن',
    verifyingBtn: 'جاري التحقق...',
    verifiedBadge: 'تم التحقق',
    verifiedBanner: 'تم تأكيد التحقق البشري بنجاح. يمكنك متابعة الإرسال الآن.',
    attemptsLeft: 'المحاولات المتبقية:',
    selectHint: 'اختر إجابتك ثم اضغط على «تحقق الآن».',
    sizeOrderHint: 'اضغط الأشكال من الأصغر إلى الأكبر (1 ← 4).',
    expiredNotice: 'انتهت صلاحية التحدي. اضغط على «تحدٍّ جديد».',
    lockedNotice: 'تم قفل التحدي بعد 3 محاولات خاطئة. اضغط على «تحدٍّ جديد».',
    invalidKeyNotice: 'انتهت صلاحية مفتاح التحدي الأمني. يرجى الضغط على «تحدٍّ جديد».',
    networkError: 'خطأ في الاتصال بالخادم أثناء التحقق. حاول مرة أخرى.',
  },
  en: {
    subtitle: 'Interactive Security Verification',
    newChallenge: 'New Challenge',
    loading: 'Preparing security challenge...',
    loadError: 'Unable to load human check challenge.',
    retry: 'Retry',
    targetLabel: 'Target:',
    selectedCount: 'Selected:',
    resetOrder: 'Reset Order',
    mathOrType: 'Or type result:',
    mathPlaceholder: 'Answer',
    verifyBtn: 'Verify',
    verifyingBtn: 'Verifying...',
    verifiedBadge: 'Verified',
    verifiedBanner: 'Human check verified. You can continue now.',
    attemptsLeft: 'Attempts left:',
    selectHint: 'Select your answer, then click Verify.',
    sizeOrderHint: 'Tap or drag shapes from smallest to largest (1 → 4).',
    expiredNotice: 'Challenge expired. Click New Challenge.',
    lockedNotice: 'Challenge locked after 3 failed attempts. Request a New Challenge.',
    invalidKeyNotice: 'Challenge security key changed or expired. Request a New Challenge.',
    networkError: 'Network error during verification. Please try again.',
  },
  fr: {
    subtitle: 'Vérification interactive sécurisée',
    newChallenge: 'Nouveau défi',
    loading: 'Préparation du défi...',
    loadError: 'Impossible de charger le défi de vérification.',
    retry: 'Réessayer',
    targetLabel: 'Cible :',
    selectedCount: 'Sélection :',
    resetOrder: 'Réinitialiser',
    mathOrType: 'Ou saisissez :',
    mathPlaceholder: 'Résultat',
    verifyBtn: 'Vérifier',
    verifyingBtn: 'Vérification...',
    verifiedBadge: 'Vérifié',
    verifiedBanner: 'Vérification humaine réussie. Vous pouvez continuer.',
    attemptsLeft: 'Essais restants :',
    selectHint: 'Choisissez votre réponse puis cliquez sur Vérifier.',
    sizeOrderHint: 'Cliquez ou glissez du plus petit au plus grand (1 → 4).',
    expiredNotice: 'Défi expiré. Cliquez sur Nouveau défi.',
    lockedNotice: 'Défi verrouillé après 3 erreurs. Demandez un Nouveau défi.',
    invalidKeyNotice: 'Clé de sécurité expirée. Demandez un Nouveau défi.',
    networkError: 'Erreur réseau lors de la vérification. Réessayez.',
  },
};

function ShapeSvg({
  shape,
  color,
  sizePx,
  className = 'h-8 w-8',
}: {
  shape?: ChallengeShape;
  color?: string;
  sizePx?: number;
  className?: string;
}) {
  const fillColor = color || '#18B982';
  const style = sizePx ? { width: `${sizePx}px`, height: `${sizePx}px` } : undefined;
  const cls = sizePx ? 'shrink-0 transition-transform' : `${className} shrink-0 transition-transform`;

  switch (shape) {
    case 'square':
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true" style={style} className={cls} fill="none">
          <rect
            x="4"
            y="4"
            width="24"
            height="24"
            rx="5"
            fill={fillColor}
            fillOpacity="0.28"
            stroke={fillColor}
            strokeWidth="2.5"
          />
        </svg>
      );
    case 'triangle':
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true" style={style} className={cls} fill="none">
          <polygon
            points="16,4 28,27 4,27"
            fill={fillColor}
            fillOpacity="0.28"
            stroke={fillColor}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'diamond':
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true" style={style} className={cls} fill="none">
          <polygon
            points="16,3 29,16 16,29 3,16"
            fill={fillColor}
            fillOpacity="0.28"
            stroke={fillColor}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'star':
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true" style={style} className={cls} fill="none">
          <polygon
            points="16,2 20.5,11.5 30.5,12.5 23,19.5 25.5,29.5 16,24 6.5,29.5 9,19.5 1.5,12.5 11.5,11.5"
            fill={fillColor}
            fillOpacity="0.28"
            stroke={fillColor}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'circle':
    default:
      return (
        <svg viewBox="0 0 32 32" aria-hidden="true" style={style} className={cls} fill="none">
          <circle
            cx="16"
            cy="16"
            r="12"
            fill={fillColor}
            fillOpacity="0.28"
            stroke={fillColor}
            strokeWidth="2.5"
          />
        </svg>
      );
  }
}

function ChallengeImageSvg({
  kind,
  color,
  className = 'h-9 w-9',
}: {
  kind?: ChallengeImageKind;
  color?: string;
  className?: string;
}) {
  const c = color || '#22D3EE';
  switch (kind) {
    case 'diamond':
      return (
        <svg viewBox="0 0 36 36" aria-hidden="true" className={className} fill="none">
          <polygon
            points="10,6 26,6 32,14 18,31 4,14"
            fill={c}
            fillOpacity="0.22"
            stroke={c}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <polyline points="4,14 32,14" stroke={c} strokeWidth="1.8" />
          <polyline points="10,6 14,14 18,31 22,14 26,6" stroke={c} strokeWidth="1.6" />
        </svg>
      );
    case 'car':
      return (
        <svg viewBox="0 0 36 36" aria-hidden="true" className={className} fill="none">
          <path
            d="M5 20l3-7c.6-1.4 1.9-2 3.4-2h13.2c1.5 0 2.8.6 3.4 2l3 7v6a1.5 1.5 0 01-1.5 1.5H28a1.5 1.5 0 01-1.5-1.5v-1h-17v1A1.5 1.5 0 018 27.5H6.5A1.5 1.5 0 015 26v-6z"
            fill={c}
            fillOpacity="0.22"
            stroke={c}
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <circle cx="10.5" cy="21" r="2" fill={c} />
          <circle cx="25.5" cy="21" r="2" fill={c} />
          <path d="M9.5 17l1.8-3.8h13.4l1.8 3.8H9.5z" fill={c} fillOpacity="0.35" />
        </svg>
      );
    case 'shield':
      return (
        <svg viewBox="0 0 36 36" aria-hidden="true" className={className} fill="none">
          <path
            d="M18 4L6 9v8.5c0 7.2 5.1 12.6 12 14.5 6.9-1.9 12-7.3 12-14.5V9L18 4z"
            fill={c}
            fillOpacity="0.22"
            stroke={c}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <polyline
            points="13,18 16.5,21.5 23.5,14.5"
            stroke={c}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'flame':
      return (
        <svg viewBox="0 0 36 36" aria-hidden="true" className={className} fill="none">
          <path
            d="M19 4c.8 4.4-2.5 6.8-4.5 9.2-2.2 2.6-3.5 5.1-3.5 8.1A7 7 0 0018 28.5a7 7 0 007-7c0-3.4-1.7-6.4-4-8.7.2 2.1-.9 3.6-2.2 4.3.7-2.6.9-5.9.2-13.1z"
            fill={c}
            fillOpacity="0.24"
            stroke={c}
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <path
            d="M18 28.5a3.5 3.5 0 01-3.5-3.5c0-1.9 1.3-3.1 3.5-5 2.2 1.9 3.5 3.1 3.5 5a3.5 3.5 0 01-3.5 3.5z"
            fill={c}
            fillOpacity="0.45"
          />
        </svg>
      );
    case 'crown':
      return (
        <svg viewBox="0 0 36 36" aria-hidden="true" className={className} fill="none">
          <path
            d="M5 26L7.5 11l7 6.5L18 9l3.5 8.5 7-6.5L31 26H5z"
            fill={c}
            fillOpacity="0.24"
            stroke={c}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <line x1="6" y1="29.5" x2="30" y2="29.5" stroke={c} strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'parachute':
    default:
      return (
        <svg viewBox="0 0 36 36" aria-hidden="true" className={className} fill="none">
          <path
            d="M5 16a13 13 0 0126 0H5z"
            fill={c}
            fillOpacity="0.24"
            stroke={c}
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <line x1="7" y1="16" x2="15" y2="25" stroke={c} strokeWidth="1.6" />
          <line x1="18" y1="16" x2="18" y2="25" stroke={c} strokeWidth="1.6" />
          <line x1="29" y1="16" x2="21" y2="25" stroke={c} strokeWidth="1.6" />
          <rect
            x="13"
            y="25"
            width="10"
            height="7"
            rx="1.5"
            fill={c}
            fillOpacity="0.35"
            stroke={c}
            strokeWidth="1.8"
          />
        </svg>
      );
  }
}

export function HumanVerificationWidget({
  refreshSignal,
  onChange,
}: HumanVerificationWidgetProps) {
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const verifyingRef = useRef(false);

  const [lang, setLang] = useState<Lang>('ar');
  const [challenge, setChallenge] = useState<HumanChallenge | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Answer states per challenge type
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [orderedIds, setOrderedIds] = useState<string[]>([]);
  const [draggedOrderId, setDraggedOrderId] = useState<string | null>(null);
  const [customAnswer, setCustomAnswer] = useState<string>('');

  // Verification lifecycle state
  const [verifying, setVerifying] = useState<boolean>(false);
  const [verifiedProof, setVerifiedProof] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [attemptsRemaining, setAttemptsRemaining] = useState<number>(3);
  const [locked, setLocked] = useState<boolean>(false);
  const [expired, setExpired] = useState<boolean>(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(180);

  const c = COPY[lang];

  const resetInteractionState = useCallback((nextMaxAttempts = 3, nextSeconds = 180) => {
    setSelectedOptionId(null);
    setSelectedIds([]);
    setOrderedIds([]);
    setCustomAnswer('');
    setVerifiedProof(null);
    setVerifyError(null);
    setAttemptsRemaining(nextMaxAttempts);
    setLocked(false);
    setExpired(false);
    setSecondsLeft(nextSeconds);
    verifyingRef.current = false;
    setVerifying(false);
    onChangeRef.current({});
  }, []);

  const loadChallenge = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    resetInteractionState(3, 180);

    try {
      const res = await fetch(apiUrl('/api/auth/challenge'), {
        credentials: 'include',
      });
      const parsed = await readJsonSafe<{
        challenge?: HumanChallenge;
        error?: string;
      }>(res);

      if (parsed.ok && parsed.data?.challenge) {
        const ch = parsed.data.challenge;
        setChallenge(ch);
        setAttemptsRemaining(ch.maxAttempts || 3);
        setSecondsLeft(ch.expiresInSeconds || 180);
      } else {
        setChallenge(null);
        setLoadError(parsed.error || parsed.data?.error || COPY.ar.loadError);
      }
    } catch {
      setChallenge(null);
      setLoadError(COPY.ar.networkError);
    } finally {
      setLoading(false);
    }
  }, [resetInteractionState]);

  useEffect(() => {
    void loadChallenge();
  }, [refreshSignal, loadChallenge]);

  // Countdown timer tied to challenge expiresAt
  useEffect(() => {
    if (!challenge || verifiedProof || locked || expired) return;
    const expiresMs = new Date(challenge.expiresAt).getTime();
    if (!Number.isFinite(expiresMs)) return;

    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.floor((expiresMs - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining <= 0) {
        setExpired(true);
        setVerifiedProof(null);
        onChangeRef.current({});
        window.clearInterval(timer);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [challenge, verifiedProof, locked, expired]);

  const invalidateVerifiedProofIfEdited = () => {
    if (verifiedProof) {
      setVerifiedProof(null);
      onChangeRef.current({});
    }
    setVerifyError(null);
  };

  const handleSingleOptionClick = (opt: KryptonChallengeOption) => {
    if (!challenge || locked || expired || verifying) return;
    invalidateVerifiedProofIfEdited();
    setSelectedOptionId(opt.id);
    setCustomAnswer('');
  };

  const handleMultiToggle = (optId: string) => {
    if (!challenge || locked || expired || verifying) return;
    invalidateVerifiedProofIfEdited();
    setSelectedIds((prev) =>
      prev.includes(optId) ? prev.filter((id) => id !== optId) : [...prev, optId]
    );
  };

  const handleSizeOrderTap = (optId: string) => {
    if (!challenge || locked || expired || verifying) return;
    invalidateVerifiedProofIfEdited();
    setOrderedIds((prev) =>
      prev.includes(optId) ? prev.filter((id) => id !== optId) : [...prev, optId]
    );
  };

  const handleMoveOrderedItem = (optId: string, dir: -1 | 1) => {
    if (!challenge || locked || expired || verifying) return;
    invalidateVerifiedProofIfEdited();
    setOrderedIds((prev) => {
      const idx = prev.indexOf(optId);
      if (idx === -1) return prev;
      const targetIdx = idx + dir;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[targetIdx]] = [copy[targetIdx], copy[idx]];
      return copy;
    });
  };

  const handleSizeOrderDrop = (targetId: string) => {
    if (!challenge || locked || expired || verifying || !draggedOrderId || draggedOrderId === targetId) {
      setDraggedOrderId(null);
      return;
    }
    invalidateVerifiedProofIfEdited();
    const draggedId = draggedOrderId;
    setDraggedOrderId(null);
    setOrderedIds((prev) => {
      const copy = [...prev];
      const fromIdx = copy.indexOf(draggedId);
      const toIdx = copy.indexOf(targetId);
      if (fromIdx !== -1 && toIdx !== -1) {
        copy.splice(fromIdx, 1);
        copy.splice(toIdx, 0, draggedId);
        return copy;
      }
      if (fromIdx === -1 && toIdx !== -1) {
        copy.splice(toIdx, 0, draggedId);
        return copy;
      }
      if (fromIdx === -1 && toIdx === -1) {
        return [...copy, draggedId, targetId];
      }
      return [...copy.filter((id) => id !== draggedId), draggedId];
    });
  };

  const handleMathInputChange = (val: string) => {
    if (!challenge || locked || expired || verifying) return;
    invalidateVerifiedProofIfEdited();
    setCustomAnswer(val.replace(/[^\d-]/g, ''));
    setSelectedOptionId(null);
  };

  const hasCompleteSelection = (() => {
    if (!challenge) return false;
    switch (challenge.type) {
      case 'image_select':
        return selectedIds.length > 0;
      case 'size_order':
        return orderedIds.length === challenge.options.length;
      case 'math':
        return Boolean(selectedOptionId || customAnswer.trim());
      case 'color_match':
      case 'pattern_sequence':
      default:
        return Boolean(selectedOptionId);
    }
  })();

  const handleVerifyAnswer = async () => {
    if (!challenge || !hasCompleteSelection || locked || expired || verifiedProof) {
      return;
    }
    if (verifyingRef.current) return;
    verifyingRef.current = true;
    setVerifying(true);
    setVerifyError(null);

    const answerPayload: Record<string, unknown> = {};
    if (challenge.type === 'image_select') {
      answerPayload.selectedIds = selectedIds;
    } else if (challenge.type === 'size_order') {
      answerPayload.orderedIds = orderedIds;
    } else if (challenge.type === 'math') {
      if (selectedOptionId) answerPayload.optionId = selectedOptionId;
      if (customAnswer.trim()) answerPayload.text = customAnswer.trim();
    } else {
      answerPayload.optionId = selectedOptionId;
    }

    try {
      const res = await fetch(apiUrl('/api/auth/challenge/verify'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          challengeId: challenge.challengeId,
          challengeKey: challenge.challengeKey,
          answer: answerPayload,
        }),
      });
      const parsed = await readJsonSafe<{
        ok?: boolean;
        status?: 'verified' | 'wrong_answer' | 'expired' | 'locked' | 'invalid_key' | 'invalid_session';
        challengeProof?: string;
        nextChallengeKey?: string;
        attemptsRemaining?: number;
        locked?: boolean;
        expired?: boolean;
        error?: string;
      }>(res);

      if (parsed.ok && parsed.data?.challengeProof) {
        setVerifiedProof(parsed.data.challengeProof);
        setVerifyError(null);
        onChangeRef.current({ challengeProof: parsed.data.challengeProof });
        return;
      }

      const data = parsed.data;
      if (data?.nextChallengeKey) {
        const rotatedKey = data.nextChallengeKey;
        setChallenge((prev) =>
          prev ? { ...prev, challengeKey: rotatedKey } : prev
        );
      }
      if (typeof data?.attemptsRemaining === 'number') {
        setAttemptsRemaining(data.attemptsRemaining);
      }
      if (data?.locked || data?.status === 'locked') {
        setLocked(true);
        setVerifyError(data.error || c.lockedNotice);
      } else if (data?.expired || data?.status === 'expired') {
        setExpired(true);
        setVerifyError(data.error || c.expiredNotice);
      } else if (data?.status === 'invalid_key' || data?.status === 'invalid_session') {
        setExpired(true);
        setVerifyError(data.error || c.invalidKeyNotice);
      } else {
        setVerifyError(data?.error || parsed.error || c.networkError);
      }
      setVerifiedProof(null);
      onChangeRef.current({});
    } catch {
      setVerifyError(c.networkError);
      setVerifiedProof(null);
      onChangeRef.current({});
    } finally {
      verifyingRef.current = false;
      setVerifying(false);
    }
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const getInstruction = () => {
    if (!challenge?.instruction) return challenge?.prompt || '';
    return challenge.instruction[lang] || challenge.instruction.ar;
  };

  return (
    <div
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="rounded-2xl border border-white/10 bg-[#06090D] p-3.5 sm:p-4 space-y-3 shadow-inner transition-colors"
    >
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
        <div className="flex items-center gap-2">
          <div
            className={`flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
              verifiedProof
                ? 'bg-[#18B982]/15 border-[#18B982]/45 text-[#18B982]'
                : locked || expired
                ? 'bg-red-500/15 border-red-400/40 text-red-300'
                : 'bg-[#111820] border-white/10 text-[#22D3EE]'
            }`}
          >
            {verifiedProof ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : locked || expired ? (
              <ShieldAlert className="h-4 w-4" />
            ) : (
              <ShieldCheck className="h-4 w-4" />
            )}
          </div>
          <div>
            <div className="font-display text-xs font-bold text-[#F8FAFC] tracking-wide flex items-center gap-1.5">
              <span>KRYPTON HUMAN CHECK</span>
              {verifiedProof && (
                <span className="inline-flex items-center gap-1 rounded-md bg-[#18B982]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#18B982]">
                  <Check className="h-2.5 w-2.5" />
                  <span>{c.verifiedBadge}</span>
                </span>
              )}
            </div>
            <p className="text-[10px] text-[#94A3B8]">{c.subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {/* AR / EN / FR Switcher */}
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

          <button
            type="button"
            onClick={() => void loadChallenge()}
            disabled={loading || verifying}
            title={c.newChallenge}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#111820] px-2.5 py-1 text-[11px] font-semibold text-[#F8FAFC] hover:border-[#18B982] hover:text-[#18B982] transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            <span>{c.newChallenge}</span>
          </button>
        </div>
      </div>

      {/* Body */}
      {loading ? (
        <div className="flex items-center justify-center py-6 gap-2 text-xs text-[#94A3B8]">
          <Loader2 className="h-4 w-4 animate-spin text-[#18B982]" />
          <span>{c.loading}</span>
        </div>
      ) : loadError ? (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-center space-y-2">
          <p className="text-xs text-red-300">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadChallenge()}
            className="rounded-lg bg-[#18B982] px-3 py-1.5 text-xs font-bold text-[#06090D] cursor-pointer"
          >
            {c.retry}
          </button>
        </div>
      ) : challenge ? (
        <div className="space-y-3">
          {/* Instruction Banner */}
          <div className="rounded-xl border border-white/10 bg-[#111820] p-2.5 flex items-center justify-between gap-2.5">
            <div className="space-y-0.5 min-w-0">
              <span className="text-[10px] font-semibold tracking-wider text-[#22D3EE] uppercase block">
                {challenge.title}
              </span>
              <p className="text-xs sm:text-sm font-bold text-[#F8FAFC] leading-snug">
                {getInstruction()}
              </p>
              {challenge.type === 'size_order' && (
                <p className="text-[11px] text-[#94A3B8]">{c.sizeOrderHint}</p>
              )}
            </div>

            {challenge.target && (
              <div className="shrink-0 flex items-center gap-1.5 rounded-lg border border-[#18B982]/40 bg-[#06090D] px-2.5 py-1.5">
                <span className="text-[10px] text-[#94A3B8] font-medium hidden sm:inline">
                  {c.targetLabel}
                </span>
                {challenge.target.imageKind ? (
                  <ChallengeImageSvg
                    kind={challenge.target.imageKind}
                    color={challenge.target.color}
                    className="h-6 w-6"
                  />
                ) : challenge.target.shape ? (
                  <ShapeSvg
                    shape={challenge.target.shape}
                    color={challenge.target.color}
                    className="h-6 w-6"
                  />
                ) : null}
              </div>
            )}
          </div>

          {/* Visual Pattern Sequence Strip */}
          {challenge.type === 'pattern_sequence' &&
            challenge.sequence &&
            challenge.sequence.length > 0 && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 py-1">
                {challenge.sequence.map((rawToken, idx) => {
                  const token: ChallengeSequenceToken =
                    typeof rawToken === 'string'
                      ? {
                          label: rawToken,
                          isPlaceholder: rawToken === '?',
                        }
                      : rawToken;
                  const isMissing = Boolean(token.isPlaceholder);
                  return (
                    <div
                      key={idx}
                      className={`flex h-11 min-w-11 items-center justify-center rounded-xl border px-2 transition-all ${
                        isMissing
                          ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-[#22D3EE] ring-2 ring-[#22D3EE]/25'
                          : 'border-white/10 bg-[#111820]'
                      }`}
                    >
                      {isMissing ? (
                        <span className="font-mono-tabular text-sm font-bold">?</span>
                      ) : token.shape ? (
                        <ShapeSvg
                          shape={token.shape}
                          color={token.color}
                          className="h-6 w-6"
                        />
                      ) : (
                        <span className="font-mono-tabular text-xs font-bold text-[#F8FAFC]">
                          {token.label}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

          {/* Type 1: Image Select (Multi-select 3x2 grid) */}
          {challenge.type === 'image_select' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                <span>{c.selectHint}</span>
                <span className="font-mono-tabular text-[#22D3EE] font-semibold">
                  {c.selectedCount} {selectedIds.length}
                </span>
              </div>
              <div
                role="group"
                aria-label={getInstruction()}
                className="grid grid-cols-3 gap-2"
              >
                {challenge.options.map((opt, idx) => {
                  const active = selectedIds.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={locked || expired || verifying}
                      aria-pressed={active}
                      aria-label={`Card ${idx + 1}`}
                      onClick={() => handleMultiToggle(opt.id)}
                      className={`relative flex flex-col items-center justify-center rounded-xl border p-3 min-h-[68px] transition-all cursor-pointer select-none disabled:opacity-50 ${
                        active
                          ? 'border-[#18B982] bg-[#18B982]/15 ring-2 ring-[#18B982]/30'
                          : 'border-white/10 bg-[#111820] hover:border-white/25 hover:bg-[#16202b]'
                      }`}
                    >
                      <ChallengeImageSvg
                        kind={opt.imageKind}
                        color={opt.color}
                        className="h-9 w-9"
                      />
                      {active && (
                        <span className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#18B982] text-[#06090D]">
                          <Check className="h-2.5 w-2.5 stroke-[3]" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Type 3: Size Order (Tap to assign 1..4 + move controls) */}
          {challenge.type === 'size_order' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                <span>
                  {c.selectedCount} {orderedIds.length} / {challenge.options.length}
                </span>
                {orderedIds.length > 0 && !verifiedProof && (
                  <button
                    type="button"
                    disabled={locked || expired || verifying}
                    onClick={() => {
                      invalidateVerifiedProofIfEdited();
                      setOrderedIds([]);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-[#22D3EE] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>{c.resetOrder}</span>
                  </button>
                )}
              </div>

              <div
                role="group"
                aria-label={getInstruction()}
                className="grid grid-cols-2 sm:grid-cols-4 gap-2"
              >
                {challenge.options.map((opt, idx) => {
                  const orderIdx = orderedIds.indexOf(opt.id);
                  const isOrdered = orderIdx !== -1;
                  return (
                    <div
                      key={opt.id}
                      draggable={!locked && !expired && !verifying && !verifiedProof}
                      onDragStart={() => setDraggedOrderId(opt.id)}
                      onDragOver={(e) => {
                        if (!locked && !expired && !verifying && !verifiedProof) {
                          e.preventDefault();
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleSizeOrderDrop(opt.id);
                      }}
                      onDragEnd={() => setDraggedOrderId(null)}
                      className={`relative flex flex-col items-center justify-between rounded-xl border p-2 min-h-[86px] transition-all ${
                        draggedOrderId === opt.id
                          ? 'opacity-60 border-[#22D3EE] scale-[0.98]'
                          : isOrdered
                          ? 'border-[#18B982] bg-[#18B982]/12 ring-2 ring-[#18B982]/25'
                          : 'border-white/10 bg-[#111820] hover:border-white/25'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={locked || expired || verifying}
                        aria-label={`Shape ${idx + 1}`}
                        onClick={() => handleSizeOrderTap(opt.id)}
                        className="w-full flex-1 flex items-center justify-center cursor-pointer disabled:opacity-50"
                      >
                        <ShapeSvg
                          shape={opt.shape}
                          color={opt.color}
                          sizePx={opt.sizePx || 32}
                        />
                      </button>

                      {isOrdered && (
                        <>
                          <span className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#18B982] text-[11px] font-mono-tabular font-bold text-[#06090D]">
                            {orderIdx + 1}
                          </span>
                          {!verifiedProof && (
                            <div className="flex items-center gap-1 pt-1">
                              <button
                                type="button"
                                disabled={orderIdx === 0 || locked || expired || verifying}
                                onClick={() => handleMoveOrderedItem(opt.id, -1)}
                                aria-label="Move earlier"
                                className="rounded border border-white/15 bg-[#06090D] p-1 text-[#94A3B8] hover:text-[#F8FAFC] disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                disabled={
                                  orderIdx === orderedIds.length - 1 ||
                                  locked ||
                                  expired ||
                                  verifying
                                }
                                onClick={() => handleMoveOrderedItem(opt.id, 1)}
                                aria-label="Move later"
                                className="rounded border border-white/15 bg-[#06090D] p-1 text-[#94A3B8] hover:text-[#F8FAFC] disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Types 2, 4, 5: Single-choice grid (color_match, pattern_sequence, math) */}
          {(challenge.type === 'color_match' ||
            challenge.type === 'pattern_sequence' ||
            challenge.type === 'math') && (
            <div
              role="group"
              aria-label={getInstruction()}
              className="grid grid-cols-2 sm:grid-cols-4 gap-2"
            >
              {challenge.options.map((opt, idx) => {
                const isSelected = selectedOptionId === opt.id;
                const isColorMatch = challenge.type === 'color_match';
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={locked || expired || verifying}
                    aria-pressed={isSelected}
                    aria-label={opt.label || `Option ${idx + 1}`}
                    onClick={() => handleSingleOptionClick(opt)}
                    className={`relative flex flex-col items-center justify-center gap-1.5 rounded-xl border p-3 min-h-[60px] transition-all cursor-pointer select-none disabled:opacity-50 ${
                      isSelected
                        ? 'border-[#18B982] bg-[#18B982]/15 ring-2 ring-[#18B982]/30'
                        : 'border-white/10 bg-[#111820] hover:border-white/25 hover:bg-[#16202b]'
                    }`}
                  >
                    {isColorMatch && opt.color ? (
                      <div className="flex items-center gap-2">
                        <span
                          className="h-6 w-6 rounded-full border border-white/30 shadow-inner"
                          style={{ backgroundColor: opt.color }}
                        />
                        {opt.shape && (
                          <ShapeSvg
                            shape={opt.shape}
                            color={opt.color}
                            className="h-6 w-6"
                          />
                        )}
                      </div>
                    ) : opt.shape ? (
                      <ShapeSvg
                        shape={opt.shape}
                        color={opt.color}
                        className="h-7 w-7"
                      />
                    ) : null}

                    {opt.label && (
                      <span className="font-mono-tabular text-sm font-bold text-[#F8FAFC]">
                        {opt.label}
                      </span>
                    )}

                    {isSelected && (
                      <span className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#18B982] text-[#06090D]">
                        <Check className="h-2.5 w-2.5 stroke-[3]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Optional keyboard numeric input for math */}
          {challenge.type === 'math' && (
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/5 text-[11px] text-[#94A3B8]">
              <span>{c.mathOrType}</span>
              <input
                type="text"
                inputMode="numeric"
                disabled={locked || expired || verifying}
                value={customAnswer}
                onChange={(e) => handleMathInputChange(e.target.value)}
                placeholder={c.mathPlaceholder}
                className="w-24 rounded-lg border border-white/15 bg-[#111820] px-2.5 py-1 text-center font-mono-tabular text-xs text-[#F8FAFC] focus:border-[#18B982] focus:outline-none disabled:opacity-50"
              />
            </div>
          )}

          {/* Verification feedback message */}
          {verifyError && (
            <div className="rounded-xl border border-red-400/35 bg-red-500/10 px-3 py-2 text-[11px] text-red-200 flex items-center gap-2">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              <span>{verifyError}</span>
            </div>
          )}

          {verifiedProof && (
            <div className="rounded-xl border border-[#18B982]/40 bg-[#18B982]/10 px-3 py-2 text-[11px] text-[#18B982] flex items-center gap-2 font-medium">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>{c.verifiedBanner}</span>
            </div>
          )}

          {/* Footer: Timer, Attempts & Explicit Verify Button */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
            <div className="flex items-center gap-3 text-[11px] text-[#94A3B8] font-mono-tabular">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3 text-[#22D3EE]" />
                <span>{formatTimer(secondsLeft)}</span>
              </span>
              <span>
                {c.attemptsLeft}{' '}
                <strong
                  className={
                    attemptsRemaining <= 1 ? 'text-amber-300' : 'text-[#F8FAFC]'
                  }
                >
                  {attemptsRemaining}/{challenge.maxAttempts}
                </strong>
              </span>
            </div>

            {!verifiedProof && (
              <button
                type="button"
                disabled={
                  !hasCompleteSelection || verifying || locked || expired
                }
                onClick={() => void handleVerifyAnswer()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#18B982] px-4 py-2 text-xs font-bold text-[#06090D] hover:bg-[#1fd195] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                {verifying ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>{c.verifyingBtn}</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>{c.verifyBtn}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
