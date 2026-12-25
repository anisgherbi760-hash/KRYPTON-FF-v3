import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Palette,
  Pencil,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import {
  BIO_CATEGORY_META,
  containsArabicScript,
  copyTextSafely,
  parseFreeFireColorBio,
  type BioLanguageFilter,
  type BioLibraryCategory,
  type BioLibraryItem,
  type StudioLang,
} from '../../lib/kryptonStudioData.ts';
import type { ExternalBiosState } from '../../lib/useExternalBios.ts';

interface BioLibraryToolProps {
  lang: StudioLang;
  theme: 'dark' | 'light';
  onSendToColorEditor: (code: string) => void;
  externalBios: ExternalBiosState;
}

const CATEGORIES: BioLibraryCategory[] = ['all', 'pro', 'clan', 'luxury', 'short', 'esports'];

export function BioLibraryTool({
  lang,
  theme,
  onSendToColorEditor,
  externalBios,
}: BioLibraryToolProps) {
  const isAr = lang === 'ar';
  const isFr = lang === 'fr';
  const isDark = theme === 'dark';

  const [category, setCategory] = useState<BioLibraryCategory>('all');
  const [bioLangFilter, setBioLangFilter] = useState<BioLanguageFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return externalBios.items.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (bioLangFilter !== 'all' && item.lang !== bioLangFilter) return false;
      if (q) {
        const currentText = drafts[item.id] ?? item.text;
        return (
          item.title.toLowerCase().includes(q) ||
          currentText.toLowerCase().includes(q) ||
          BIO_CATEGORY_META[item.category][lang].toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [externalBios.items, category, bioLangFilter, searchQuery, drafts, lang]);

  const handleCopy = useCallback(
    async (item: BioLibraryItem) => {
      const currentText = (drafts[item.id] ?? item.text).trim();
      const value =
        item.colorCode && currentText === item.text.trim()
          ? item.colorCode
          : currentText;
      const res = await copyTextSafely(value);
      if (res.ok) {
        setCopiedId(item.id);
        setCopyFeedback({
          type: 'success',
          message: isAr
            ? `تم نسخ بايو "${item.title}" بنجاح.`
            : isFr
            ? `Bio « ${item.title} » copiée.`
            : `Copied bio "${item.title}".`,
        });
        window.setTimeout(() => {
          setCopiedId((prev) => (prev === item.id ? null : prev));
        }, 1800);
      } else {
        setCopyFeedback({
          type: 'error',
          message: isAr
            ? 'تعذّر النسخ تلقائياً. يرجى تحديد النص ونسخه يدوياً.'
            : isFr
            ? 'Échec de la copie automatique.'
            : 'Automatic copy failed. Please copy the text manually.',
        });
      }
      window.setTimeout(() => setCopyFeedback(null), 3000);
    },
    [drafts, isAr, isFr]
  );

  const surfaceCls = isDark
    ? 'bg-[#0E1326] border-white/10 text-[#F8FAFC]'
    : 'bg-white border-slate-200 text-slate-900 shadow-sm';
  const inputCls = isDark
    ? 'bg-[#080B16] border-white/10 text-[#F8FAFC] placeholder-[#64748B] focus:border-[#00E5FF]'
    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:border-sky-600';
  const mutedCls = isDark ? 'text-[#94A3B8]' : 'text-slate-600';
  const dividerCls = isDark ? 'border-white/10' : 'border-slate-200';
  const btnOutlineCls = isDark
    ? 'border-white/10 bg-[#080B16] text-[#E2E8F0] hover:border-[#00E5FF] hover:text-[#00E5FF]'
    : 'border-slate-300 bg-slate-50 text-slate-800 hover:border-sky-500 hover:text-sky-700';

  return (
    <section
      aria-labelledby="studio-bio-library-heading"
      className="space-y-6"
    >
      {/* Filters Header */}
      <div className={`rounded-2xl border p-5 sm:p-6 space-y-4 ${surfaceCls}`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <h2
              id="studio-bio-library-heading"
              className="font-display text-lg sm:text-xl font-bold flex items-center gap-2"
            >
              <BookOpen className={`h-5 w-5 shrink-0 ${isDark ? 'text-[#00E5FF]' : 'text-sky-600'}`} />
              <span>
                {isAr
                  ? 'مكتبة البايوهات الاحترافية'
                  : isFr
                  ? 'Bibliothèque de Bios Pro'
                  : 'Professional Bio Library'}
              </span>
            </h2>
            <p className={`text-xs sm:text-sm ${mutedCls}`}>
              {isAr
                ? 'بايوهات جاهزة وملوّنة مناسبة لـ Free Fire للمحترفين والكلانات، قابلة للتعديل والنسخ بضغطة واحدة.'
                : isFr
                ? 'Bios prêtes et colorées adaptées à Free Fire pour joueurs pro et clans, modifiables et copiables en un clic.'
                : 'Ready-to-use colorful Free Fire bios for pro players and clans—edit, customize, and copy in one tap.'}
            </p>
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto">
            <div className="relative flex-1 md:w-64">
              <Search className={`h-4 w-4 absolute top-1/2 -translate-y-1/2 start-3 ${mutedCls}`} />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isAr ? 'ابحث في البايوهات...' : isFr ? 'Rechercher...' : 'Search bios...'
                }
                className={`w-full rounded-xl border ps-9 pe-8 py-2.5 text-xs sm:text-sm focus:outline-none ${inputCls}`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className={`absolute top-1/2 -translate-y-1/2 end-2.5 p-0.5 cursor-pointer ${mutedCls}`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={externalBios.loading || externalBios.refreshing}
              onClick={() => void externalBios.refresh(true)}
              aria-label={isAr ? 'تحديث البايوهات' : isFr ? 'Actualiser les bios' : 'Refresh bios'}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2.5 min-h-[40px] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${btnOutlineCls}`}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  externalBios.refreshing ? 'animate-spin' : ''
                }`}
              />
              <span className="hidden sm:inline">
                {isAr ? 'تحديث' : isFr ? 'Actualiser' : 'Refresh'}
              </span>
            </button>
          </div>
        </div>

        <div className={`pt-4 border-t flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${dividerCls}`}>
          {/* Category tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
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
                  {BIO_CATEGORY_META[cat][lang]}
                </button>
              );
            })}
          </div>

          {/* Language filter */}
          <div className="flex items-center gap-1.5 shrink-0">
            {(
              [
                { id: 'all', label: isAr ? 'الكل' : isFr ? 'Toutes' : 'All' },
                { id: 'ar', label: isAr ? 'العربية' : 'Arabic' },
                { id: 'en', label: isAr ? 'الإنجليزية' : 'English' },
              ] as const
            ).map((opt) => {
              const active = bioLangFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setBioLangFilter(opt.id)}
                  className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold cursor-pointer border transition-colors ${
                    active
                      ? isDark
                        ? 'border-[#00E5FF]/60 bg-[#00E5FF]/15 text-[#00E5FF]'
                        : 'border-sky-500 bg-sky-50 text-sky-800'
                      : isDark
                      ? 'border-white/10 bg-[#080B16] text-[#94A3B8] hover:text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {copyFeedback && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-medium flex items-center gap-2 ${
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
          <span>{copyFeedback.message}</span>
        </div>
      )}

      {/* Results Count */}
      {!externalBios.loading && (
        <div className={`flex flex-wrap items-center justify-between gap-2 text-xs font-medium px-1 ${mutedCls}`}>
          <span>
            {isAr
              ? `عرض ${filteredItems.length} بايو من أصل ${externalBios.items.length}`
              : isFr
              ? `${filteredItems.length} bios affichées sur ${externalBios.items.length}`
              : `Showing ${filteredItems.length} of ${externalBios.items.length} bios`}
          </span>
        </div>
      )}

      {/* Loading / Error / Grid */}
      {externalBios.loading ? (
        <div className={`rounded-2xl border p-12 flex flex-col items-center justify-center gap-3 text-sm ${surfaceCls}`}>
          <Loader2 className="h-6 w-6 animate-spin text-[#00E5FF]" />
          <p className="font-semibold">
            {isAr
              ? 'جاري تحميل البايوهات...'
              : isFr
              ? 'Chargement des bios...'
              : 'Loading bios...'}
          </p>
        </div>
      ) : externalBios.error && externalBios.items.length === 0 ? (
        <div
          className={`rounded-2xl border p-10 text-center space-y-3 ${
            isDark
              ? 'border-rose-500/35 bg-rose-500/10 text-rose-200'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <AlertTriangle className="h-7 w-7 mx-auto text-rose-500" />
          <p className="text-sm font-semibold">
            {isAr
              ? 'تعذّر تحديث البايوهات حالياً.'
              : isFr
              ? 'Impossible de charger les bios pour le moment.'
              : 'Unable to load bios right now.'}
          </p>
          <button
            type="button"
            onClick={() => void externalBios.refresh(true)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold cursor-pointer ${btnOutlineCls}`}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{isAr ? 'إعادة المحاولة' : isFr ? 'Réessayer' : 'Retry'}</span>
          </button>
        </div>
      ) : filteredItems.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredItems.map((item) => {
            const isEditing = editingId === item.id;
            const currentText = drafts[item.id] ?? item.text;
            const isCopied = copiedId === item.id;

            return (
              <article
                key={item.id}
                className={`rounded-xl border p-4 sm:p-5 flex flex-col justify-between gap-4 transition-colors ${
                  isDark
                    ? 'bg-[#0E1326] border-white/10 hover:border-[#00E5FF]/40'
                    : 'bg-white border-slate-200 hover:border-sky-400 shadow-sm'
                }`}
              >
                <div className="space-y-2.5 min-w-0">
                  <div className={`flex flex-wrap items-center justify-between gap-2 text-[11px] ${mutedCls}`}>
                    <span className="font-bold truncate">{item.title}</span>
                    <span className="shrink-0">
                      {BIO_CATEGORY_META[item.category][lang]} · {item.lang.toUpperCase()}
                    </span>
                  </div>

                  {isEditing ? (
                    <textarea
                      rows={3}
                      dir={item.lang === 'ar' ? 'rtl' : 'ltr'}
                      value={currentText}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [item.id]: e.target.value,
                        }))
                      }
                      className={`w-full rounded-lg border p-2.5 text-sm leading-relaxed focus:outline-none ${inputCls}`}
                    />
                  ) : item.colorCode && currentText === item.text ? (
                    (() => {
                      const parsedColor = parseFreeFireColorBio(item.colorCode);
                      const rtl = containsArabicScript(parsedColor.plainText);
                      return (
                        <div
                          dir={rtl ? 'rtl' : 'ltr'}
                          className={`rounded-lg px-3 py-2.5 text-sm leading-relaxed break-words whitespace-pre-line ${
                            isDark ? 'bg-[#080B16]' : 'bg-slate-900 text-white'
                          }`}
                        >
                          {parsedColor.segments.map((seg, segIdx) => (
                            <span
                              key={segIdx}
                              style={{
                                color: seg.color || '#F8FAFC',
                                fontWeight: seg.bold ? 800 : 500,
                              }}
                            >
                              {seg.text}
                            </span>
                          ))}
                        </div>
                      );
                    })()
                  ) : (
                    <p
                      dir={item.lang === 'ar' ? 'rtl' : 'ltr'}
                      className="text-sm leading-relaxed break-words whitespace-pre-line"
                    >
                      {currentText}
                    </p>
                  )}
                </div>

                <div className={`pt-3 border-t flex flex-wrap items-center justify-between gap-2 ${dividerCls}`}>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(isEditing ? null : item.id)}
                      className={`inline-flex items-center gap-1 text-xs font-semibold cursor-pointer hover:underline underline-offset-2 ${
                        isDark ? 'text-[#CBD5E1]' : 'text-slate-700'
                      }`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>
                        {isEditing
                          ? isAr
                            ? 'تم'
                            : isFr
                            ? 'Fait'
                            : 'Done'
                          : isAr
                          ? 'تعديل'
                          : isFr
                          ? 'Modifier'
                          : 'Edit'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onSendToColorEditor(
                          item.colorCode && currentText === item.text
                            ? item.colorCode
                            : `[b][00E5FF]${currentText}`
                        )
                      }
                      className={`inline-flex items-center gap-1 text-xs font-semibold cursor-pointer hover:underline underline-offset-2 ${
                        isDark ? 'text-[#00E5FF]' : 'text-sky-700'
                      }`}
                    >
                      <Palette className="h-3.5 w-3.5" />
                      <span>
                        {isAr ? 'تلوين' : isFr ? 'Colorer' : 'Colorize'}
                      </span>
                    </button>
                  </div>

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
          <BookOpen className="h-7 w-7 mx-auto opacity-60" />
          <p className="text-sm font-semibold">
            {isAr
              ? 'لم يتم العثور على بايوهات مطابقة'
              : isFr
              ? 'Aucune bio correspondante'
              : 'No matching bios found'}
          </p>
        </div>
      )}
    </section>
  );
}
