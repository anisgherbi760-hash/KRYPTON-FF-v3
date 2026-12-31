import { Swords } from 'lucide-react';

interface CompareCardProps {
  onClick: () => void;
  lang?: 'ar' | 'en' | 'fr';
}

export function CompareCard({ onClick, lang = 'ar' }: CompareCardProps) {
  const isAr = lang === 'ar';
  const isFr = lang === 'fr';

  return (
    <button
      type="button"
      onClick={onClick}
      dir={isAr ? 'rtl' : 'ltr'}
      data-testid="home-compare-card"
      className="flex h-full w-full items-start gap-3 rounded-2xl border border-slate-800 bg-[#0b1322] p-4 sm:p-5 text-start transition active:scale-[0.98] hover:border-blue-500/60 cursor-pointer shadow-lg shadow-black/40"
    >
      <Swords className="mt-0.5 h-5 w-5 sm:h-6 sm:w-6 shrink-0 text-blue-400" />
      <span className="min-w-0 flex-1">
        <span className="block font-bold text-white text-sm sm:text-base leading-snug">
          {isAr ? 'مقارنة لاعبين' : isFr ? 'Comparaison de joueurs' : 'Player Comparison'}
        </span>
        <span className="block text-xs sm:text-sm text-slate-400 mt-0.5 leading-snug">
          {isAr ? 'مواجهة 1v1' : isFr ? 'Duel 1v1' : '1v1 Matchup'}
        </span>
      </span>
    </button>
  );
}
