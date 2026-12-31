import { ThumbsUp } from 'lucide-react';

interface LikesCardProps {
  onClick: () => void;
  lang?: 'ar' | 'en' | 'fr';
}

export function LikesCard({ onClick, lang = 'ar' }: LikesCardProps) {
  const isAr = lang === 'ar';
  const isFr = lang === 'fr';

  return (
    <button
      type="button"
      onClick={onClick}
      dir={isAr ? 'rtl' : 'ltr'}
      data-testid="home-likes-card"
      className="flex h-full w-full items-start gap-3 rounded-2xl border border-slate-800 bg-[#0b1322] p-4 sm:p-5 text-start transition active:scale-[0.98] hover:border-[#00E5FF]/60 cursor-pointer shadow-lg shadow-black/40"
    >
      <ThumbsUp className="mt-0.5 h-5 w-5 sm:h-6 sm:w-6 shrink-0 text-[#00E5FF]" />
      <span className="min-w-0 flex-1">
        <span className="block font-bold text-white text-sm sm:text-base leading-snug">
          {isAr ? 'زيادة الإعجابات' : isFr ? 'Augmenter les Likes' : 'Boost Likes'}
        </span>
        <span className="block text-xs sm:text-sm text-slate-400 mt-0.5 leading-snug">
          {isAr ? 'خدمة الإعجابات' : isFr ? 'Service de Likes' : 'Likes Service'}
        </span>
      </span>
    </button>
  );
}
