import { CheckCircle2, Cpu, Loader2, Server, ShieldCheck } from 'lucide-react';
import type { AccountCheckStage } from '../lib/checkStream.ts';

interface AccountCheckProgressBarProps {
  game: 'freefire' | 'pubg' | 'likes';
  stage: AccountCheckStage;
  percent: number;
  lang?: 'ar' | 'en' | 'fr';
  providerLabel?: string | null;
}

const STAGES_ORDER: ('connecting' | 'fetching' | 'processing' | 'completed')[] = [
  'connecting',
  'fetching',
  'processing',
  'completed',
];

function getStageLabels(game: 'freefire' | 'pubg' | 'likes', lang: 'ar' | 'en' | 'fr') {
  if (game === 'likes') {
    if (lang === 'fr') {
      return {
        connecting: 'Connexion au serveur',
        fetching: 'Validation du UID joueur',
        processing: 'Envoi des Likes sélectionnés',
        completed: 'Commande exécutée avec succès',
      };
    }
    if (lang === 'en') {
      return {
        connecting: 'Connecting to Likes server',
        fetching: 'Validating Player UID',
        processing: 'Delivering selected Likes',
        completed: 'Order completed successfully',
      };
    }
    return {
      connecting: 'الاتصال بخادم الإعجابات',
      fetching: 'التحقق من معرّف اللاعب UID',
      processing: 'تنفيذ وإرسال الإعجابات',
      completed: 'اكتمل التنفيذ بنجاح',
    };
  }

  if (lang === 'fr') {
    return {
      connecting: 'Connexion au serveur',
      fetching: 'Vérification du compte',
      processing: 'Traitement des données',
      completed: 'Vérification terminée avec succès',
    };
  }
  if (lang === 'en') {
    return {
      connecting: 'Connecting to server',
      fetching: 'Verifying account info',
      processing: 'Processing data',
      completed: 'Check completed successfully',
    };
  }
  return {
    connecting: 'جاري الاتصال بالخادم',
    fetching: 'جاري التحقق من معلومات الحساب',
    processing: 'جاري معالجة البيانات',
    completed: 'اكتمل الفحص بنجاح',
  };
}

export function AccountCheckProgressBar({
  game,
  stage,
  percent,
  lang = 'ar',
  providerLabel,
}: AccountCheckProgressBarProps) {
  if (stage === 'idle' || stage === 'error') return null;

  const isComplete = stage === 'completed';
  const clampedPercent = isComplete ? 100 : Math.max(0, Math.min(99, Math.round(percent)));
  const activeIdx = STAGES_ORDER.indexOf(stage);
  const labels = getStageLabels(game, lang);

  const isPubg = game === 'pubg';
  const accentText = isComplete
    ? 'text-[#D4AF37]'
    : isPubg
    ? 'text-amber-300'
    : 'text-[#F5F1E6]';

  const borderTone = isComplete
    ? 'border-[#D4AF37]/50'
    : isPubg
    ? 'border-amber-400/40'
    : 'border-[#D4AF37]/40';

  const barGradient = isComplete
    ? 'bg-gradient-to-r from-[#D4AF37] to-[#F5F1E6]'
    : isPubg
    ? 'bg-gradient-to-r from-amber-500 via-amber-400 to-[#F5F1E6]'
    : 'bg-gradient-to-r from-[#D4AF37] via-[#F5F1E6] to-[#D4AF37]';

  const currentStageLabel =
    stage === 'connecting'
      ? labels.connecting
      : stage === 'fetching'
      ? labels.fetching
      : stage === 'processing'
      ? labels.processing
      : labels.completed;

  const stageIcons = {
    connecting: Server,
    fetching: ShieldCheck,
    processing: Cpu,
    completed: CheckCircle2,
  } as const;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="account-check-progress"
      className={`rounded-xl border ${borderTone} bg-[#171717]/95 p-4 sm:p-5 space-y-3.5 transition-colors`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {isComplete ? (
            <CheckCircle2 className="h-4 w-4 text-[#D4AF37] shrink-0" />
          ) : (
            <Loader2 className={`h-4 w-4 animate-spin shrink-0 ${accentText}`} />
          )}
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold text-[#F8FAFC] truncate">
              {currentStageLabel}
            </div>
            {providerLabel && (
              <div className="text-[11px] font-mono-tabular text-[#94A3B8] truncate">
                {providerLabel}
              </div>
            )}
          </div>
        </div>

        <div
          className={`font-mono-tabular text-base sm:text-lg font-extrabold tracking-tight shrink-0 ${accentText}`}
        >
          {clampedPercent}%
        </div>
      </div>

      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clampedPercent}
        className="relative h-3 w-full overflow-hidden rounded-full border border-white/10 bg-[#1F1F1F]"
      >
        <div
          style={{ width: `${clampedPercent}%` }}
          className={`relative h-full rounded-full ${barGradient} transition-[width] duration-300 ease-out overflow-hidden`}
        >
          {!isComplete && (
            <div className="krypton-progress-sheen pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/35 to-transparent" />
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5">
        {STAGES_ORDER.map((stepKey, idx) => {
          const Icon = stageIcons[stepKey];
          const stepDone = isComplete || idx < activeIdx;
          const stepActive = !isComplete && idx === activeIdx;

          const cardStyle = stepDone
            ? 'border-[#D4AF37]/40 bg-[#D4AF37]/12 text-[#F8FAFC]'
            : stepActive
            ? 'border-[#F5F1E6]/50 bg-[#F5F1E6]/10 text-[#F8FAFC]'
            : 'border-white/5 bg-[#1F1F1F]/70 text-[#94A3B8]/70';

          const iconColor = stepDone
            ? 'text-[#D4AF37]'
            : stepActive
            ? 'text-[#F5F1E6]'
            : 'text-[#94A3B8]/50';

          return (
            <div
              key={stepKey}
              className={`rounded-lg border px-2.5 py-2 flex items-center gap-2 transition-colors min-w-0 ${cardStyle}`}
            >
              <Icon className={`h-3.5 w-3.5 shrink-0 ${iconColor}`} />
              <span className="text-[11px] font-medium leading-tight truncate">
                {labels[stepKey]}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
