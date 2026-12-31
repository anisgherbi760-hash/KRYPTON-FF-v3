import { Loader2, ThumbsUp } from 'lucide-react';
import type { FreeFireLikesCount } from '../types/krypton.ts';

interface LikesCardProps {
  onClick: () => void;
  lang?: 'ar' | 'en' | 'fr';
  loading?: boolean;
  success?: boolean;
  stageMessage?: string | null;
  progressPercent?: number;
  count?: FreeFireLikesCount;
}

export function LikesCard({
  onClick,
  lang = 'ar',
  loading = false,
  success = false,
  stageMessage = null,
  progressPercent = 0,
  count = 25,
}: LikesCardProps) {
  const isAr = lang === 'ar';
  const isFr = lang === 'fr';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      dir={isAr ? 'rtl' : 'ltr'}
      data-testid="home-likes-card"
      className={`relative overflow-hidden flex h-full w-full flex-col justify-between rounded-2xl border bg-[#0b1322] p-4 sm:p-5 text-start transition-all shadow-lg shadow-black/40 ${
        loading
          ? 'border-[#00E5FF]/60 bg-[#0b1322]/95 cursor-wait'
          : success
          ? 'border-emerald-500/60 cursor-pointer'
          : 'border-slate-800 hover:border-[#00E5FF]/60 cursor-pointer active:scale-[0.98]'
      }`}
    >
      <div className="flex items-start gap-3 w-full">
        <div className="mt-0.5 flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-[#00E5FF]/15 border border-[#00E5FF]/30 text-[#00E5FF]">
          {loading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : success ? (
            <span className="text-xs font-mono font-bold text-emerald-400">✓</span>
          ) : (
            <ThumbsUp className="h-4 w-4 sm:h-5 sm:w-5" />
          )}
        </div>
        <span className="min-w-0 flex-1">
          <span className="block font-bold text-white text-sm sm:text-base leading-snug">
            {isAr ? 'زيادة الإعجابات' : isFr ? 'Augmenter les Likes' : 'Boost Likes'}
          </span>
          <span className="block text-xs sm:text-sm text-slate-400 mt-0.5 leading-snug">
            {loading
              ? stageMessage || (isAr ? `جاري إرسال +${count} إعجاب...` : `Sending +${count} likes...`)
              : success
              ? (isAr ? 'تم إرسال الإعجابات بنجاح' : 'Likes sent successfully')
              : (isAr ? `باقات 25 / 50 / 100` : `Packages 25 / 50 / 100`)}
          </span>
        </span>
      </div>

      {loading && (
        <div className="w-full space-y-1.5 mt-3 pt-2.5 border-t border-white/10">
          <div className="flex items-center justify-between text-[11px] font-mono-tabular">
            <span className="text-[#00E5FF] truncate">{stageMessage || (isAr ? 'جاري التنفيذ...' : 'Processing...')}</span>
            <span className="text-slate-400">{Math.max(15, Math.min(98, progressPercent))}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-[#00E5FF] transition-all duration-300 ease-out rounded-full"
              style={{ width: `${Math.max(15, Math.min(100, progressPercent))}%` }}
            />
          </div>
        </div>
      )}
    </button>
  );
}
