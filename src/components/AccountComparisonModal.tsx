import { CheckCircle2, GitCompare, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { apiUrl } from '../lib/api.ts';
import { isImageUrlFailed, markImageUrlFailed } from '../lib/imageCache.ts';
import type { ApiRegionCode, FreeFireAccountProfile } from '../types/krypton.ts';

export interface CompareSlot {
  id: string;
  uid: string;
  region: ApiRegionCode;
  loading: boolean;
  profile: FreeFireAccountProfile | null;
  error: string | null;
  bannerFailed: boolean;
}

interface AccountComparisonCardProps {
  slots: CompareSlot[];
  onUpdateSlot: (id: string, patch: Partial<{ uid: string; region: ApiRegionCode }>) => void;
  onAddSlot: () => void;
  onRemoveSlot: (id: string) => void;
  onCompare: (e: React.FormEvent) => void;
  onReset: () => void;
  onRetrySlot: (slotId: string) => void;
  anyLoading: boolean;
  hasCompared: boolean;
  hasDuplicateUids: boolean;
  canSubmit: boolean;
  lang: 'ar' | 'en' | 'fr';
}

const REGION_OPTIONS: ApiRegionCode[] = ['AUTO', 'IND', 'BD', 'ME', 'EU', 'BR', 'SG', 'ID', 'TH'];
const DEFAULT_BANNER_WEBP = '/assets/freefire/ff_hero_bg.webp';

const SLOT_COLORS = [
  'text-[#00E5FF]',
  'text-purple-400',
  'text-[#FF6B00]',
  'text-emerald-400',
];

const SLOT_BADGE_BORDERS = [
  'border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF]',
  'border-purple-400/40 bg-purple-400/10 text-purple-300',
  'border-[#FF6B00]/40 bg-[#FF6B00]/10 text-[#FF8C33]',
  'border-emerald-400/40 bg-emerald-400/10 text-emerald-300',
];

function hasValidMetric(val: unknown): boolean {
  if (val === null || val === undefined) return false;
  if (typeof val === 'number') return Number.isFinite(val);
  if (typeof val === 'boolean') return true;
  if (typeof val === 'string') {
    const trimmed = val.trim().toLowerCase();
    if (!trimmed) return false;
    return !['n/a', 'none', 'null', 'undefined', 'غير متاح', '—', '-'].includes(trimmed);
  }
  return true;
}

interface ComparisonRowDef {
  key: string;
  label: { ar: string; en: string; fr: string };
  numericCompare: 'higher_is_better' | 'none';
  getNumeric?: (p: FreeFireAccountProfile) => number | null;
  format: (p: FreeFireAccountProfile | null) => string | null;
}

const COMPARISON_ROWS: ComparisonRowDef[] = [
  {
    key: 'level',
    label: { ar: 'المستوى (Level)', en: 'Level', fr: 'Niveau' },
    numericCompare: 'higher_is_better',
    getNumeric: (p) => (typeof p.level === 'number' && Number.isFinite(p.level) ? p.level : null),
    format: (p) =>
      p && typeof p.level === 'number' && Number.isFinite(p.level) ? String(p.level) : null,
  },
  {
    key: 'likes',
    label: { ar: 'الإعجابات (Likes)', en: 'Likes', fr: 'Likes' },
    numericCompare: 'higher_is_better',
    getNumeric: (p) => (typeof p.likes === 'number' && Number.isFinite(p.likes) ? p.likes : null),
    format: (p) =>
      p && typeof p.likes === 'number' && Number.isFinite(p.likes) ? p.likes.toLocaleString() : null,
  },
  {
    key: 'brRank',
    label: { ar: 'BR Rank', en: 'BR Rank', fr: 'Rang BR' },
    numericCompare: 'none',
    format: (p) => {
      if (!p) return null;
      const base = hasValidMetric(p.brRank) ? String(p.brRank).trim() : '';
      const pts =
        typeof p.brPoints === 'number' && Number.isFinite(p.brPoints)
          ? `${p.brPoints.toLocaleString()} pts`
          : '';
      if (!base && !pts) return null;
      if (base && pts) return `${base} (${pts})`;
      return base || pts;
    },
  },
  {
    key: 'brPoints',
    label: { ar: 'نقاط BR', en: 'BR Points', fr: 'Points BR' },
    numericCompare: 'higher_is_better',
    getNumeric: (p) => (typeof p.brPoints === 'number' && Number.isFinite(p.brPoints) ? p.brPoints : null),
    format: (p) =>
      p && typeof p.brPoints === 'number' && Number.isFinite(p.brPoints)
        ? p.brPoints.toLocaleString()
        : null,
  },
  {
    key: 'csRank',
    label: { ar: 'CS Rank', en: 'CS Rank', fr: 'Rang CS' },
    numericCompare: 'none',
    format: (p) => {
      if (!p) return null;
      const base = hasValidMetric(p.csRank) ? String(p.csRank).trim() : '';
      const stars =
        typeof p.csStars === 'number' && Number.isFinite(p.csStars) ? `${p.csStars} ★` : '';
      if (!base && !stars) return null;
      if (base && stars) return `${base} (${stars})`;
      return base || stars;
    },
  },
  {
    key: 'csStars',
    label: { ar: 'نجوم CS', en: 'CS Stars', fr: 'Étoiles CS' },
    numericCompare: 'higher_is_better',
    getNumeric: (p) => (typeof p.csStars === 'number' && Number.isFinite(p.csStars) ? p.csStars : null),
    format: (p) =>
      p && typeof p.csStars === 'number' && Number.isFinite(p.csStars)
        ? p.csStars.toLocaleString()
        : null,
  },
  {
    key: 'exp',
    label: { ar: 'الخبرة (Experience)', en: 'Experience (EXP)', fr: 'Expérience (EXP)' },
    numericCompare: 'higher_is_better',
    getNumeric: (p) => (typeof p.exp === 'number' && Number.isFinite(p.exp) ? p.exp : null),
    format: (p) =>
      p && typeof p.exp === 'number' && Number.isFinite(p.exp) ? p.exp.toLocaleString() : null,
  },
  {
    key: 'region',
    label: { ar: 'المنطقة (Region)', en: 'Region', fr: 'Région' },
    numericCompare: 'none',
    format: (p) => {
      if (!p) return null;
      const code = p.accountRegion || p.region;
      if (!hasValidMetric(code)) return null;
      return hasValidMetric(p.regionName)
        ? `${p.regionFlag ? `${p.regionFlag} ` : ''}${p.regionName} (${code})`
        : String(code);
    },
  },
  {
    key: 'guildName',
    label: { ar: 'اسم النقابة (Guild Name)', en: 'Guild Name', fr: 'Nom de guilde' },
    numericCompare: 'none',
    format: (p) => (p && hasValidMetric(p.guildName) ? String(p.guildName) : null),
  },
  {
    key: 'guildLevel',
    label: { ar: 'مستوى النقابة (Guild Level)', en: 'Guild Level', fr: 'Niveau de guilde' },
    numericCompare: 'higher_is_better',
    getNumeric: (p) =>
      typeof p.guildLevel === 'number' && Number.isFinite(p.guildLevel) ? p.guildLevel : null,
    format: (p) =>
      p && typeof p.guildLevel === 'number' && Number.isFinite(p.guildLevel)
        ? String(p.guildLevel)
        : null,
  },
  {
    key: 'booyahPassBadges',
    label: { ar: 'شارات Booyah Pass', en: 'Booyah Pass Badges', fr: 'Badges Booyah Pass' },
    numericCompare: 'higher_is_better',
    getNumeric: (p) =>
      typeof p.booyahPassBadges === 'number' && Number.isFinite(p.booyahPassBadges)
        ? p.booyahPassBadges
        : null,
    format: (p) =>
      p && typeof p.booyahPassBadges === 'number' && Number.isFinite(p.booyahPassBadges)
        ? p.booyahPassBadges.toLocaleString()
        : null,
  },
  {
    key: 'creditScore',
    label: { ar: 'نقاط السمعة (Credit Score)', en: 'Credit Score', fr: 'Score de crédit' },
    numericCompare: 'higher_is_better',
    getNumeric: (p) =>
      typeof p.creditScore === 'number' && Number.isFinite(p.creditScore) ? p.creditScore : null,
    format: (p) =>
      p && typeof p.creditScore === 'number' && Number.isFinite(p.creditScore)
        ? String(p.creditScore)
        : null,
  },
];

export function AccountComparisonModal({
  slots,
  onUpdateSlot,
  onAddSlot,
  onRemoveSlot,
  onCompare,
  onReset,
  onRetrySlot,
  anyLoading,
  hasCompared,
  hasDuplicateUids,
  canSubmit,
  lang,
}: AccountComparisonCardProps) {
  const isAr = lang === 'ar';
  const isFr = lang === 'fr';

  const txt = {
    title: isAr ? 'مقارنة حسابات Free Fire' : isFr ? 'Comparaison de Comptes Free Fire' : 'Free Fire Account Comparison',
    subtitle: isAr ? 'مقارنة مباشرة لإحصائيات الحسابات الحقيقية' : isFr ? 'Comparaison directe des statistiques réelles' : 'Side-by-side comparison of real account statistics',
    playerLabel: (i: number) => (isAr ? `اللاعب ${i + 1}` : isFr ? `Joueur ${i + 1}` : `Player ${i + 1}`),
    uidPlaceholder: isAr ? 'أدخل UID (6 إلى 12 رقماً)' : isFr ? 'UID (6–12 chiffres)' : 'Enter 6–12 digit UID',
    addPlayer: isAr ? 'إضافة لاعب' : isFr ? 'Ajouter un joueur' : 'Add Player',
    startCompare: isAr ? 'بدء المقارنة' : isFr ? 'Lancer la comparaison' : 'Compare Accounts',
    newCompare: isAr ? 'مقارنة جديدة' : isFr ? 'Nouvelle comparaison' : 'New Comparison',
    statCol: isAr ? 'الإحصائية' : isFr ? 'Statistique' : 'Statistic',
    regionLabel: isAr ? 'السيرفر' : isFr ? 'Région' : 'Region',
  };

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="rounded-3xl border border-[#00E5FF]/30 bg-[#080B16] p-4 sm:p-6 shadow-2xl shadow-[#00E5FF]/10 text-[#F8FAFC] space-y-5"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#00E5FF]/15 border border-[#00E5FF]/40 text-[#00E5FF]">
            <GitCompare className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-[#F8FAFC] truncate">
              {txt.title}
            </h3>
            <p className="text-xs text-[#94A3B8]">{txt.subtitle}</p>
          </div>
        </div>

        {hasCompared && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-3.5 py-2 text-xs font-bold text-[#00E5FF] hover:bg-[#00E5FF]/20 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{txt.newCompare}</span>
          </button>
        )}
      </div>

      {/* Input Form */}
      {!hasCompared && (
        <form onSubmit={onCompare} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {slots.map((slot, idx) => (
              <div
                key={slot.id}
                className="rounded-2xl border border-white/10 bg-[#0E1326] p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-bold uppercase tracking-wider ${SLOT_COLORS[idx % SLOT_COLORS.length]}`}>
                    {txt.playerLabel(idx)}
                  </span>
                  {slots.length > 2 && (
                    <button
                      type="button"
                      onClick={() => onRemoveSlot(slot.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-500/25 bg-red-500/10 px-2 py-1 text-[11px] text-red-300 hover:bg-red-500/20 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <div className="sm:col-span-8">
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      value={slot.uid}
                      onChange={(e) =>
                        onUpdateSlot(slot.id, {
                          uid: e.target.value.replace(/[^\d]/g, '').slice(0, 12),
                        })
                      }
                      placeholder={txt.uidPlaceholder}
                      className="w-full min-h-[44px] rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2 text-sm font-mono-tabular text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:border-[#00E5FF] focus:outline-none"
                      required
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <select
                      value={slot.region}
                      onChange={(e) =>
                        onUpdateSlot(slot.id, { region: e.target.value as ApiRegionCode })
                      }
                      className="w-full min-h-[44px] rounded-xl border border-white/10 bg-[#080B16] px-2.5 py-2 text-xs font-mono-tabular font-semibold text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
                    >
                      {REGION_OPTIONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {hasDuplicateUids && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
              <span>{isAr ? 'يوجد معرّف UID مكرر.' : 'Duplicate UID detected.'}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-1">
            <button
              type="button"
              disabled={slots.length >= 4}
              onClick={onAddSlot}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-700 font-bold text-slate-200 hover:bg-white/10 disabled:opacity-40 cursor-pointer transition-colors"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span>{txt.addPlayer} ({slots.length}/4)</span>
            </button>

            <button
              type="submit"
              disabled={!canSubmit || anyLoading}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#00E5FF] font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-50 transition-all cursor-pointer shadow-lg shadow-[#00E5FF]/20"
            >
              <GitCompare className="h-4 w-4 shrink-0" />
              <span>{txt.startCompare}</span>
            </button>
          </div>
        </form>
      )}

      {/* Comparison Results */}
      {hasCompared && (
        <div className="space-y-5">
          <div className={`grid grid-cols-1 gap-3 ${slots.length >= 3 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-2'}`}>
            {slots.map((slot, idx) => {
              const candidateBanner = slot.profile?.bannerUrl
                ? slot.profile.bannerUrl.startsWith('/api/')
                  ? apiUrl(slot.profile.bannerUrl)
                  : slot.profile.bannerUrl
                : null;
              const bannerSrc =
                candidateBanner && !slot.bannerFailed && !isImageUrlFailed(candidateBanner)
                  ? candidateBanner
                  : DEFAULT_BANNER_WEBP;
              return (
                <div
                  key={slot.id}
                  className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0E1326]"
                >
                  <div className="relative h-20 w-full overflow-hidden bg-[#080B16]">
                    <img
                      src={bannerSrc}
                      alt={slot.profile?.nickname || slot.uid}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        if (candidateBanner && bannerSrc === candidateBanner) {
                          markImageUrlFailed(candidateBanner);
                          e.currentTarget.src = DEFAULT_BANNER_WEBP;
                        }
                      }}
                      className="h-full w-full object-cover opacity-80"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0E1326] via-[#0E1326]/40 to-transparent" />
                    <span
                      className={`absolute top-2 start-2 rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${SLOT_BADGE_BORDERS[idx % SLOT_BADGE_BORDERS.length]}`}
                    >
                      {txt.playerLabel(idx)}
                    </span>
                  </div>

                  <div className="relative px-3.5 pb-3.5 -mt-6 flex items-end gap-3">
                    <div className="min-w-0 flex-1 pt-1">
                      {slot.loading ? (
                        <div className="text-xs text-[#94A3B8]">Loading...</div>
                      ) : slot.profile ? (
                        <>
                          <div className="text-sm font-bold text-[#F8FAFC] truncate">
                            {slot.profile.nickname}
                          </div>
                          <div className="text-[11px] font-mono-tabular text-[#94A3B8] truncate">
                            UID: {slot.profile.uid}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="text-xs font-bold text-red-300 truncate">
                            UID: {slot.uid}
                          </div>
                          <button
                            type="button"
                            onClick={() => onRetrySlot(slot.id)}
                            className="mt-1 text-[11px] font-semibold text-[#00E5FF] hover:underline cursor-pointer"
                          >
                            {isAr ? 'إعادة المحاولة' : 'Retry'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Comparison Table */}
          <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#0B1020]">
            <table className="w-full text-start border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/10 bg-[#0E1529] text-[11px] uppercase tracking-wider text-[#94A3B8]">
                  <th className="py-3 px-3.5 text-start font-bold min-w-[160px] sticky start-0 bg-[#0E1529] z-10">
                    {txt.statCol}
                  </th>
                  {slots.map((slot, idx) => (
                    <th
                      key={slot.id}
                      className={`py-3 px-3.5 text-start font-bold min-w-[140px] ${SLOT_COLORS[idx % SLOT_COLORS.length]}`}
                    >
                      <div className="truncate max-w-[180px]">
                        {slot.profile?.nickname || txt.playerLabel(idx)}
                      </div>
                      <div className="text-[10px] font-mono-tabular font-normal text-[#94A3B8]">
                        {slot.profile?.uid || slot.uid}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 font-mono-tabular">
                {COMPARISON_ROWS.filter((row) => {
                  const hasAnyLoaded = slots.some((s) => s.loading || s.profile);
                  if (!hasAnyLoaded) return true;
                  if (slots.some((s) => s.loading)) return true;
                  return slots.some((s) => s.profile && row.format(s.profile) !== null);
                }).map((row) => {
                  let maxValue: number | null = null;
                  let hasDistinctValues = false;
                  if (row.numericCompare === 'higher_is_better' && row.getNumeric) {
                    const nums = slots
                      .map((s) => (s.profile ? row.getNumeric!(s.profile) : null))
                      .filter((v): v is number => v !== null);
                    if (nums.length >= 2 && new Set(nums).size > 1) {
                      maxValue = Math.max(...nums);
                      hasDistinctValues = true;
                    }
                  }

                  return (
                    <tr key={row.key} className="hover:bg-white/[0.025] transition-colors">
                      <td className="py-2.5 px-3.5 font-sans font-semibold text-[#CBD5E1] sticky start-0 bg-[#0B1020] z-10">
                        {row.label[lang] || row.label.en}
                      </td>
                      {slots.map((slot) => {
                        const display = slot.loading
                          ? '...'
                          : slot.profile
                          ? row.format(slot.profile)
                          : null;
                        const rawNum =
                          hasDistinctValues && slot.profile && row.getNumeric
                            ? row.getNumeric(slot.profile)
                            : null;
                        const isHigher = rawNum !== null && maxValue !== null && rawNum === maxValue;

                        return (
                          <td key={slot.id} className="py-2.5 px-3.5">
                            {display === null ? (
                              <span className="text-[#94A3B8]/50">—</span>
                            ) : isHigher ? (
                              <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#00FF87]/12 border border-[#00FF87]/35 px-2 py-0.5 font-bold text-[#00FF87]">
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                <span>{display}</span>
                              </span>
                            ) : (
                              <span className="text-[#F8FAFC]">{display}</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
