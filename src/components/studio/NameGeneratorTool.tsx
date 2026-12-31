import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  RefreshCw,
  Search,
  ShieldCheck,
  Type,
  Wand2,
  X,
} from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import {
  copyTextSafely,
  generateDecoratedNames,
  NAME_CATEGORY_META,
  type GeneratedNameResult,
  type NameScriptMode,
  type NameStyleCategory,
  type StudioLang,
} from '../../lib/kryptonStudioData.ts';

interface NameGeneratorToolProps {
  lang: StudioLang;
  theme: 'dark' | 'light';
  onSendToManualEditor?: (decoratedName: string) => void;
}

const CATEGORIES: NameStyleCategory[] = [
  'all',
  'luxury',
  'horror',
  'legendary',
  'pro',
  'clan',
  'esports',
];

const QUICK_SAMPLES: Record<'ar' | 'en', string[]> = {
  ar: ['الزعيم', 'شبح الليل', 'صقر'],
  en: ['KRYPTON', 'SHADOW', 'VIPER'],
};

export function NameGeneratorTool({
  lang,
  theme,
  onSendToManualEditor,
}: NameGeneratorToolProps) {
  const isAr = lang === 'ar';
  const isFr = lang === 'fr';
  const isDark = theme === 'dark';

  const [rawName, setRawName] = useState(isAr ? 'الزعيم' : 'KRYPTON');
  const [clanTag, setClanTag] = useState('');
  const [category, setCategory] = useState<NameStyleCategory>('all');
  const [scriptMode, setScriptMode] = useState<NameScriptMode>('auto');
  const [includeFrames, setIncludeFrames] = useState(true);
  const [safeOnly, setSafeOnly] = useState(false);
  const [styleSearch, setStyleSearch] = useState('');
  const [seed, setSeed] = useState(1);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const generatedResults: GeneratedNameResult[] = useMemo(
    () =>
      generateDecoratedNames({
        rawName,
        clanTag,
        category,
        scriptMode,
        includeFrames,
        safeOnly,
        seed,
        limit: 30,
      }),
    [rawName, clanTag, category, scriptMode, includeFrames, safeOnly, seed]
  );

  const results = useMemo(() => {
    const q = styleSearch.trim().toLowerCase();
    if (!q) return generatedResults;
    return generatedResults.filter(
      (item) =>
        item.value.toLowerCase().includes(q) ||
        item.styleLabel.toLowerCase().includes(q) ||
        item.fontLabel.toLowerCase().includes(q) ||
        NAME_CATEGORY_META[item.category][lang].toLowerCase().includes(q)
    );
  }, [generatedResults, styleSearch, lang]);

  const handleCopy = useCallback(
    async (item: GeneratedNameResult) => {
      const res = await copyTextSafely(item.value);
      if (res.ok) {
        setCopiedId(item.id);
        setCopyFeedback({
          type: 'success',
          message: isAr
            ? `تم نسخ الاسم: ${item.value}`
            : isFr
            ? `Pseudo copié : ${item.value}`
            : `Copied: ${item.value}`,
        });
        window.setTimeout(() => {
          setCopiedId((prev) => (prev === item.id ? null : prev));
        }, 1800);
      } else {
        setCopyFeedback({
          type: 'error',
          message: isAr
            ? 'تعذّر النسخ تلقائياً. اضغط مطولاً على الاسم وانسخه يدوياً.'
            : isFr
            ? 'Échec de la copie automatique. Sélectionnez le texte manuellement.'
            : 'Automatic copy failed. Please select and copy the name manually.',
        });
      }
      window.setTimeout(() => {
        setCopyFeedback(null);
      }, 3200);
    },
    [isAr, isFr]
  );

  const handleRegenerate = () => {
    setSeed((prev) => prev + 17);
  };

  const surfaceCls = isDark
    ? 'bg-[#0E1326] border-white/10 text-[#F8FAFC]'
    : 'bg-white border-slate-200 text-slate-900 shadow-sm';
  const inputCls = isDark
    ? 'bg-[#080B16] border-white/10 text-[#F8FAFC] placeholder-[#64748B] focus:border-[#00E5FF]'
    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:border-sky-600';
  const mutedCls = isDark ? 'text-[#94A3B8]' : 'text-slate-600';
  const dividerCls = isDark ? 'border-white/10' : 'border-slate-200';

  return (
    <section
      aria-labelledby="studio-name-gen-heading"
      className="space-y-6"
    >
      {/* Controls Panel */}
      <div className={`rounded-2xl border p-5 sm:p-6 space-y-5 ${surfaceCls}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <h2
              id="studio-name-gen-heading"
              className="font-display text-lg sm:text-xl font-bold flex items-center gap-2"
            >
              <Type className={`h-5 w-5 shrink-0 ${isDark ? 'text-[#00E5FF]' : 'text-sky-600'}`} />
              <span>
                {isAr
                  ? 'مولّد الأسماء المزخرفة الاحترافي'
                  : isFr
                  ? 'Générateur de Pseudos Unicode'
                  : 'Professional Name Generator'}
              </span>
            </h2>
            <p className={`text-xs sm:text-sm ${mutedCls}`}>
              {isAr
                ? 'أدخل اسمك بالعربية أو الإنجليزية لتوليد زخارف Unicode متنوعة وآمنة للتشكيل العربي ومتوافقة مع أجهزة اللعبة.'
                : isFr
                ? 'Saisissez votre pseudo en arabe ou en anglais pour générer des styles Unicode uniques.'
                : 'Enter an Arabic or English name to generate unique Unicode styles with live device compatibility indicators.'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleRegenerate}
            disabled={!rawName.trim()}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 transition-all ${
              isDark
                ? 'krypton-btn-neon'
                : 'bg-sky-600 hover:bg-sky-700 text-white shadow-sm'
            }`}
          >
            <RefreshCw className="h-4 w-4 shrink-0" />
            <span>
              {isAr ? 'توليد تشكيلة جديدة' : isFr ? 'Régénérer' : 'Regenerate'}
            </span>
          </button>
        </div>

        {/* Name, Clan Tag, Script & Search */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-5 space-y-1.5">
            <label
              htmlFor="studio-name-input"
              className={`block text-xs font-semibold ${mutedCls}`}
            >
              {isAr ? 'الاسم الأساسي (عربي أو إنجليزي)' : isFr ? 'Nom de base' : 'Base Name (Arabic or English)'}
            </label>
            <div className="relative">
              <input
                id="studio-name-input"
                type="text"
                maxLength={28}
                dir="auto"
                value={rawName}
                onChange={(e) => setRawName(e.target.value)}
                placeholder={isAr ? 'مثال: الزعيم أو KRYPTON' : 'e.g. KRYPTON or الزعيم'}
                className={`w-full rounded-xl border px-4 py-3 pe-10 text-sm font-semibold focus:outline-none transition-colors ${inputCls}`}
              />
              {rawName && (
                <button
                  type="button"
                  onClick={() => setRawName('')}
                  aria-label={isAr ? 'مسح الاسم' : 'Clear name'}
                  className={`absolute top-1/2 -translate-y-1/2 end-2.5 p-1 rounded-lg cursor-pointer ${
                    isDark ? 'text-[#94A3B8] hover:text-white' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5 text-[11px]">
              <span className={mutedCls}>
                {isAr ? 'تجربة سريعة:' : isFr ? 'Exemples :' : 'Quick samples:'}
              </span>
              {[...QUICK_SAMPLES.en, ...QUICK_SAMPLES.ar].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setRawName(sample)}
                  className={`font-semibold underline-offset-2 hover:underline cursor-pointer ${
                    isDark ? 'text-[#00E5FF]' : 'text-sky-700'
                  }`}
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <label
              htmlFor="studio-clan-tag-input"
              className={`block text-xs font-semibold ${mutedCls}`}
            >
              {isAr ? 'وسم الكلان (اختياري)' : isFr ? 'Tag du clan (optionnel)' : 'Clan Tag (Optional)'}
            </label>
            <input
              id="studio-clan-tag-input"
              type="text"
              maxLength={8}
              dir="auto"
              value={clanTag}
              onChange={(e) => setClanTag(e.target.value)}
              placeholder={isAr ? 'مثال: KFF' : 'e.g. KFF'}
              className={`w-full rounded-xl border px-3.5 py-3 text-sm font-semibold focus:outline-none transition-colors ${inputCls}`}
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label
              htmlFor="studio-script-select"
              className={`block text-xs font-semibold ${mutedCls}`}
            >
              {isAr ? 'نمط الحروف' : isFr ? 'Écriture' : 'Script'}
            </label>
            <select
              id="studio-script-select"
              value={scriptMode}
              onChange={(e) => setScriptMode(e.target.value as NameScriptMode)}
              className={`w-full rounded-xl border px-3 py-3 text-sm font-medium focus:outline-none cursor-pointer ${inputCls}`}
            >
              <option value="auto">{isAr ? 'تلقائي' : isFr ? 'Auto' : 'Auto'}</option>
              <option value="en">{isAr ? 'إنجليزي' : isFr ? 'Latin' : 'English'}</option>
              <option value="ar">{isAr ? 'عربي' : isFr ? 'Arabe' : 'Arabic'}</option>
            </select>
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label
              htmlFor="studio-style-search"
              className={`block text-xs font-semibold ${mutedCls}`}
            >
              {isAr ? 'بحث في الزخارف' : isFr ? 'Filtrer styles' : 'Search Styles'}
            </label>
            <div className="relative">
              <Search className={`h-3.5 w-3.5 absolute top-1/2 -translate-y-1/2 start-3 ${mutedCls}`} />
              <input
                id="studio-style-search"
                type="text"
                value={styleSearch}
                onChange={(e) => setStyleSearch(e.target.value)}
                placeholder={isAr ? 'تاج، قوطي...' : 'Crown, Bold...'}
                className={`w-full rounded-xl border ps-8 pe-3 py-3 text-xs font-medium focus:outline-none transition-colors ${inputCls}`}
              />
            </div>
          </div>
        </div>

        {/* Category Tabs & Toggles */}
        <div className={`pt-4 border-t flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${dividerCls}`}>
          <div
            role="tablist"
            aria-label={isAr ? 'تصنيفات الأسماء' : 'Name style categories'}
            className="flex flex-wrap items-center gap-1.5"
          >
            {CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(cat)}
                  className={`px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? isDark
                        ? 'bg-[#00E5FF] text-[#080B16]'
                        : 'bg-sky-600 text-white'
                      : isDark
                      ? 'bg-[#080B16] text-[#CBD5E1] hover:text-white hover:bg-[#131A35]'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {NAME_CATEGORY_META[cat][lang]}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none min-h-[36px]">
              <input
                type="checkbox"
                checked={includeFrames}
                onChange={(e) => setIncludeFrames(e.target.checked)}
                className="h-4 w-4 accent-[#00E5FF]"
              />
              <span>
                {isAr ? 'إضافة رموز وإطارات' : isFr ? 'Ajouter symboles' : 'Add symbols & frames'}
              </span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer select-none min-h-[36px]">
              <input
                type="checkbox"
                checked={safeOnly}
                onChange={(e) => setSafeOnly(e.target.checked)}
                className="h-4 w-4 accent-[#00FF87]"
              />
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-[#00FF87]" />
                {isAr ? 'توافق عالٍ مع جميع الأجهزة' : isFr ? 'Compatibilité élevée' : 'Device-safe only'}
              </span>
            </label>
          </div>
        </div>
      </div>

      {/* Copy Feedback Banner */}
      {copyFeedback && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-medium flex items-center gap-2.5 ${
            copyFeedback.type === 'success'
              ? isDark
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                : 'border-emerald-300 bg-emerald-50 text-emerald-900'
              : isDark
              ? 'border-red-500/35 bg-red-500/10 text-red-200'
              : 'border-red-300 bg-red-50 text-red-900'
          }`}
        >
          {copyFeedback.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-500" />
          )}
          <span className="min-w-0 break-words" dir="auto">
            {copyFeedback.message}
          </span>
        </div>
      )}

      {/* Results Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className={`text-xs font-medium ${mutedCls}`}>
          {results.length > 0 ? (
            <span>
              {isAr
                ? `تم توليد ${results.length} نتيجة مختلفة`
                : isFr
                ? `${results.length} résultats uniques générés`
                : `${results.length} unique results generated`}
            </span>
          ) : (
            <span>
              {isAr
                ? 'لا توجد نتائج مطابقة حالياً.'
                : isFr
                ? 'Aucun résultat correspondant.'
                : 'No matching results right now.'}
            </span>
          )}
          {rawName.trim() && (
            <>
              <span className="mx-2 opacity-50" aria-hidden="true">
                ·
              </span>
              <span>
                {isAr
                  ? 'اضغط على نسخ للاحتفاظ بالاسم أو تخصيص لتعديله يدوياً.'
                  : isFr
                  ? 'Copiez directement ou personnalisez dans l’éditeur manuel.'
                  : 'Copy directly or send any style to the Manual Composer to tweak symbols.'}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Results Grid */}
      {results.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {results.map((item) => {
            const isCopied = copiedId === item.id;
            const compatColor =
              item.compatibility.level === 'high'
                ? isDark
                  ? 'text-[#00FF87]'
                  : 'text-emerald-700'
                : item.compatibility.level === 'medium'
                ? isDark
                  ? 'text-amber-300'
                  : 'text-amber-700'
                : isDark
                ? 'text-rose-300'
                : 'text-rose-700';

            return (
              <article
                key={item.id}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                  isDark
                    ? 'bg-[#0E1326] border-white/10 hover:border-[#00E5FF]/45'
                    : 'bg-white border-slate-200 hover:border-sky-400 shadow-sm'
                }`}
              >
                <div className="space-y-2 min-w-0">
                  <div
                    dir={item.isArabic ? 'rtl' : 'ltr'}
                    className="text-base sm:text-lg font-bold tracking-wide break-words leading-snug select-all"
                  >
                    {item.value}
                  </div>
                  <div className={`text-[11px] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 ${mutedCls}`}>
                    <span>{item.fontLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {item.charCount} {isAr ? 'حرف' : isFr ? 'car.' : 'chars'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={`font-semibold ${compatColor}`} title={item.compatibility.note[lang]}>
                      {item.compatibility.label[lang]}
                    </span>
                  </div>
                </div>

                <div className={`pt-3 border-t flex items-center justify-between gap-2 ${dividerCls}`}>
                  <span className={`text-[11px] truncate ${mutedCls}`}>
                    {NAME_CATEGORY_META[item.category][lang]}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onSendToManualEditor && (
                      <button
                        type="button"
                        onClick={() => onSendToManualEditor(item.value)}
                        title={isAr ? 'تعديل ودمج الرموز يدوياً' : 'Customize in Manual Editor'}
                        className={`inline-flex items-center justify-center gap-1 rounded-lg px-2.5 py-2 min-h-[38px] text-xs font-bold cursor-pointer transition-colors ${
                          isDark
                            ? 'bg-[#080B16] text-[#CBD5E1] border border-white/10 hover:border-[#9333EA] hover:text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        <Wand2 className="h-3.5 w-3.5 shrink-0" />
                        <span className="hidden sm:inline">
                          {isAr ? 'تخصيص' : isFr ? 'Éditer' : 'Edit'}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopy(item)}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 min-h-[38px] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        isCopied
                          ? 'bg-emerald-500 text-black'
                          : isDark
                          ? 'bg-[#131A35] text-[#F8FAFC] border border-white/10 hover:border-[#00E5FF] hover:text-[#00E5FF]'
                          : 'bg-slate-900 text-white hover:bg-sky-700'
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3.5 w-3.5 shrink-0" />
                          <span>{isAr ? 'تم النسخ' : isFr ? 'Copié' : 'Copied'}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 shrink-0" />
                          <span>{isAr ? 'نسخ' : isFr ? 'Copier' : 'Copy'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div
          className={`rounded-2xl border border-dashed p-10 text-center space-y-2 ${
            isDark
              ? 'border-white/10 bg-[#0E1326]/60 text-[#94A3B8]'
              : 'border-slate-300 bg-white text-slate-600'
          }`}
        >
          <Type className="h-7 w-7 mx-auto opacity-60" />
          <p className="text-sm font-semibold">
            {isAr
              ? 'لا توجد أسماء لعرضها حالياً'
              : isFr
              ? 'Aucun résultat à afficher'
              : 'No names to display yet'}
          </p>
          <p className="text-xs">
            {isAr
              ? 'أدخل اسماً في الخانة أعلاه أو خفّف كلمة البحث أو فلتر التوافق.'
              : isFr
              ? 'Saisissez un nom ci-dessus ou désactivez le filtre strict.'
              : 'Type a name above, clear search, or turn off the strict compatibility filter.'}
          </p>
        </div>
      )}
    </section>
  );
}
