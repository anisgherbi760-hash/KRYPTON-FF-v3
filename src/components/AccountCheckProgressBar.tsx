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
      connecting: 'Connexion aux services du jeu...',
      fetching: 'Recherche des informations du compte...',
      processing: 'Vérification des données du joueur...',
      completed: 'Récupération des détails du compte...',
    };
  }
  if (lang === 'en') {
    return {
      connecting: 'Connecting to game services...',
      fetching: 'Searching for account information...',
      processing: 'Verifying player data...',
      completed: 'Retrieving account details...',
    };
  }
  return {
    connecting: 'جاري الاتصال بخدمات اللعبة...',
    fetching: 'جاري البحث عن معلومات الحساب...',
    processing: 'جاري التحقق من بيانات اللاعب...',
    completed: 'جاري استرجاع تفاصيل الحساب...',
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

  const accentText = isComplete ? 'text-[#00FF87]' : 'text-[#00E5FF]';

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
      className="rounded-xl border border-[#00E5FF]/40 bg-[#080B16]/95 p-4 sm:p-5 space-y-3.5 transition-colors shadow-[0_0_28px_-12px_rgba(0,229,255,0.45),0_0_18px_-10px_rgba(0,229,255,0.45)]"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {isComplete ? (
            <CheckCircle2 className="h-4 w-4 text-[#00FF87] shrink-0 drop-shadow-[0_0_8px_rgba(0,255,135,0.75)]" />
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
          className="font-mono-tabular text-base sm:text-lg font-extrabold tracking-tight shrink-0 text-[#00E5FF]"
        >
          {clampedPercent}%
        </div>
      </div>

      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clampedPercent}
        className="relative h-3.5 w-full overflow-hidden rounded-full border border-[#00E5FF]/30 bg-[#0E1326] shadow-inner"
      >
        <div
          style={{ width: `${clampedPercent}%` }}
          className={`relative h-full rounded-full transition-[width] duration-300 ease-out overflow-hidden ${
            isComplete ? 'krypton-neon-bar-done' : 'krypton-neon-bar-flow'
          }`}
        >
          {!isComplete && (
            <div className="krypton-progress-sheen pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/55 to-transparent" />
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5">
        {STAGES_ORDER.map((stepKey, idx) => {
          const Icon = stageIcons[stepKey];
          const stepDone = isComplete || idx < activeIdx;
          const stepActive = !isComplete && idx === activeIdx;

          const cardStyle = stepDone
            ? 'border-[#00FF87]/45 bg-[#00FF87]/10 text-[#F8FAFC]'
            : stepActive
            ? 'border-[#00E5FF]/60 bg-gradient-to-r from-[#00E5FF]/20 via-[#00E5FF]/15 to-[#00E5FF]/20 text-[#F8FAFC] shadow-[0_0_16px_-6px_rgba(0,229,255,0.5)]'
            : 'border-white/8 bg-[#0E1326]/75 text-[#94A3B8]/70';

          const iconColor = stepDone
            ? 'text-[#00FF87]'
            : stepActive
            ? 'text-[#00E5FF]'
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
