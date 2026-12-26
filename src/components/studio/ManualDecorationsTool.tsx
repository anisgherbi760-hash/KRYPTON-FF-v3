import {
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Copy,
  Eraser,
  Sparkles,
  Undo2,
  Wand2,
} from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import {
  checkUnicodeCompatibility,
  copyTextSafely,
  type StudioLang,
} from '../../lib/kryptonStudioData.ts';
import {
  BRACKET_PAIRS,
  composeManualDecoration,
  EDITABLE_TEMPLATES,
  NORMALIZED_SYMBOL_GROUPS,
  type InsertPosition,
  type ManualDecorationTemplate,
  type SymbolGroupId,
} from '../../lib/manualDecorationsData.ts';

interface ManualDecorationsToolProps {
  lang: StudioLang;
  theme: 'dark' | 'light';
}

interface EditorSnapshot {
  prefix: string;
  text: string;
  middle: string;
  suffix: string;
}

export function ManualDecorationsTool({ lang, theme }: ManualDecorationsToolProps) {
  const isAr = lang === 'ar';
  const isFr = lang === 'fr';
  const isDark = theme === 'dark';

  const [prefix, setPrefix] = useState('꧁♛ ');
  const [text, setText] = useState(isAr ? 'الزعيم' : 'KRYPTON');
  const [middle, setMiddle] = useState(' ✦ ');
  const [suffix, setSuffix] = useState(' ♛꧂');
  const [insertPos, setInsertPos] = useState<InsertPosition>('wrap');
  const [activeGroup, setActiveGroup] = useState<SymbolGroupId>('all');
  const [history, setHistory] = useState<EditorSnapshot[]>([]);
  const [copied, setCopied] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const pushHistory = useCallback(() => {
    setHistory((prev) => [
      { prefix, text, middle, suffix },
      ...prev.slice(0, 24),
    ]);
  }, [prefix, text, middle, suffix]);

  const preview = useMemo(
    () =>
      composeManualDecoration({
        prefix,
        text,
        middle,
        suffix,
        applyMiddleBetweenWords: true,
      }),
    [prefix, text, middle, suffix]
  );

  const compat = useMemo(() => checkUnicodeCompatibility(preview), [preview]);

  const visibleSymbols = useMemo(() => {
    if (activeGroup === 'all') {
      return Array.from(
        new Set(NORMALIZED_SYMBOL_GROUPS.flatMap((g) => g.symbols))
      );
    }
    return (
      NORMALIZED_SYMBOL_GROUPS.find((g) => g.id === activeGroup)?.symbols ?? []
    );
  }, [activeGroup]);

  const handleInsertSymbol = (sym: string) => {
    pushHistory();
    if (insertPos === 'start') {
      setPrefix((p) => `${p}${sym}`);
    } else if (insertPos === 'end') {
      setSuffix((s) => `${sym}${s}`);
    } else if (insertPos === 'middle') {
      setMiddle((m) => `${m}${sym}`);
    } else {
      // wrap symmetrically around text
      setPrefix((p) => `${p}${sym}`);
      setSuffix((s) => `${sym}${s}`);
    }
  };

  const handleInsertPair = (left: string, right: string) => {
    pushHistory();
    setPrefix((p) => `${left}${p}`);
    setSuffix((s) => `${s}${right}`);
  };

  const handleApplyTemplate = (tpl: ManualDecorationTemplate) => {
    pushHistory();
    setPrefix(tpl.prefix);
    setMiddle(tpl.middle);
    setSuffix(tpl.suffix);
    if (!text.trim()) {
      setText(isAr ? tpl.sampleAr : tpl.sampleEn);
    }
  };

  const handleSwapEdges = () => {
    pushHistory();
    const prevP = prefix;
    setPrefix(suffix);
    setSuffix(prevP);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const [last, ...rest] = history;
    setPrefix(last.prefix);
    setText(last.text);
    setMiddle(last.middle);
    setSuffix(last.suffix);
    setHistory(rest);
  };

  const handleClearSymbols = () => {
    pushHistory();
    setPrefix('');
    setMiddle('');
    setSuffix('');
  };

  const handleCopy = async () => {
    if (!preview.trim()) return;
    const res = await copyTextSafely(preview);
    if (res.ok) {
      setCopied(true);
      setCopyFeedback({
        type: 'success',
        message: isAr
          ? `تم نسخ الزخرفة بنجاح: ${preview}`
          : isFr
          ? `Décoration copiée : ${preview}`
          : `Copied: ${preview}`,
      });
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      setCopyFeedback({
        type: 'error',
        message: isAr
          ? 'تعذّر النسخ تلقائياً. يرجى تحديد النص ونسخه يدوياً.'
          : 'Automatic copy failed. Please copy manually.',
      });
    }
    window.setTimeout(() => setCopyFeedback(null), 3000);
  };

  const surfaceCls = isDark
    ? 'bg-[#0E1326] border-white/10 text-[#F8FAFC]'
    : 'bg-white border-slate-200 text-slate-900 shadow-sm';
  const inputCls = isDark
    ? 'bg-[#080B16] border-white/10 text-[#F8FAFC] placeholder-[#64748B] focus:border-[#00E5FF]'
    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:border-sky-600';
  const mutedCls = isDark ? 'text-[#94A3B8]' : 'text-slate-600';

  const positions: Array<{ id: InsertPosition; label: string }> = [
    { id: 'start', label: isAr ? 'في البداية' : isFr ? 'Début' : 'Start' },
    { id: 'middle', label: isAr ? 'في الوسط' : isFr ? 'Milieu' : 'Middle' },
    { id: 'end', label: isAr ? 'في النهاية' : isFr ? 'Fin' : 'End' },
    { id: 'wrap', label: isAr ? 'حول النص' : isFr ? 'Autour' : 'Wrap' },
  ];

  return (
    <section
      aria-labelledby="manual-decorations-heading"
      className="space-y-6"
    >
      {/* Live Preview & Builder Inputs */}
      <div className={`rounded-2xl border p-5 sm:p-6 space-y-5 ${surfaceCls}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h2
              id="manual-decorations-heading"
              className="font-display text-lg sm:text-xl font-bold flex items-center gap-2"
            >
              <Wand2 className={`h-5 w-5 shrink-0 ${isDark ? 'text-[#00E5FF]' : 'text-sky-600'}`} />
              <span>
                {isAr
                  ? 'الزخارف اليدوية بالرموز'
                  : isFr
                  ? 'Décorations Manuelles'
                  : 'Manual Symbol Decorations'}
              </span>
            </h2>
            <p className={`text-xs sm:text-sm ${mutedCls}`}>
              {isAr
                ? 'ركّب زخرفتك الخاصة بدمج أي عدد من الرموز في بداية النص ووسطه ونهايته أو حوله مباشرةً.'
                : isFr
                ? 'Composez librement votre pseudo en combinant des symboles au début, au milieu, à la fin ou autour du texte.'
                : 'Freely combine multiple symbols at the start, middle, end, or wrapped around your custom Arabic or English text.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 min-h-[40px] text-xs font-bold cursor-pointer disabled:opacity-40 ${
                isDark
                  ? 'border-white/15 bg-[#080B16] text-[#CBD5E1] hover:border-[#00E5FF]'
                  : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>{isAr ? 'تراجع' : isFr ? 'Annuler' : 'Undo'}</span>
            </button>
            <button
              type="button"
              onClick={handleSwapEdges}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 min-h-[40px] text-xs font-bold cursor-pointer ${
                isDark
                  ? 'border-white/15 bg-[#080B16] text-[#CBD5E1] hover:border-[#00E5FF]'
                  : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span>{isAr ? 'عكس الأطراف' : isFr ? 'Inverser' : 'Swap'}</span>
            </button>
            <button
              type="button"
              onClick={handleClearSymbols}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 min-h-[40px] text-xs font-bold cursor-pointer ${
                isDark
                  ? 'border-red-500/35 bg-red-500/10 text-red-300 hover:bg-red-500/20'
                  : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
              }`}
            >
              <Eraser className="h-3.5 w-3.5" />
              <span>{isAr ? 'مسح الرموز' : isFr ? 'Effacer' : 'Clear Symbols'}</span>
            </button>
          </div>
        </div>

        {/* Live Preview Box */}
        <div
          className={`rounded-2xl border p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            isDark
              ? 'border-[#00E5FF]/40 bg-[#080B16]'
              : 'border-sky-300 bg-sky-50/70'
          }`}
        >
          <div className="min-w-0 flex-1 space-y-2">
            <div className={`text-[11px] font-bold uppercase tracking-wider ${isDark ? 'text-[#00E5FF]' : 'text-sky-700'}`}>
              {isAr ? 'المعاينة المباشرة' : isFr ? 'Aperçu en direct' : 'Live Preview'}
            </div>
            <div
              dir="auto"
              className="text-2xl sm:text-3xl font-extrabold tracking-wide break-all select-all leading-relaxed"
            >
              {preview || (
                <span className={`text-sm font-medium ${mutedCls}`}>
                  {isAr ? 'اكتب نصاً أو اضغط على أي رمز لبدء التركيب...' : 'Type text or click symbols to compose...'}
                </span>
              )}
            </div>
            <div className={`flex flex-wrap items-center gap-3 text-[11px] ${mutedCls}`}>
              <span className="font-mono-tabular">
                {isAr ? 'الطول:' : 'Length:'} {Array.from(preview).length}
              </span>
              <span
                className={`inline-flex items-center gap-1 font-semibold ${
                  compat.level === 'high'
                    ? isDark
                      ? 'text-[#00FF87]'
                      : 'text-emerald-700'
                    : compat.level === 'medium'
                    ? isDark
                      ? 'text-amber-300'
                      : 'text-amber-700'
                    : isDark
                    ? 'text-red-300'
                    : 'text-red-700'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {compat.label[lang]}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleCopy()}
            disabled={!preview.trim()}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 min-h-[48px] text-sm font-extrabold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 transition-all ${
              copied
                ? 'bg-[#00FF87] text-[#080B16]'
                : isDark
                ? 'krypton-btn-neon'
                : 'bg-sky-600 hover:bg-sky-700 text-white'
            }`}
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            <span>
              {copied
                ? isAr
                  ? 'تم النسخ!'
                  : isFr
                  ? 'Copié !'
                  : 'Copied!'
                : isAr
                ? 'نسخ الزخرفة'
                : isFr
                ? 'Copier'
                : 'Copy Decoration'}
            </span>
          </button>
        </div>

        {copyFeedback && (
          <div
            role="status"
            className={`rounded-xl border px-3.5 py-2 text-xs font-semibold ${
              copyFeedback.type === 'success'
                ? isDark
                  ? 'border-[#00FF87]/40 bg-[#00FF87]/10 text-[#00FF87]'
                  : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                : 'border-red-500/40 bg-red-500/10 text-red-300'
            }`}
          >
            {copyFeedback.message}
          </div>
        )}

        {/* 4 Editable Composer Fields */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
          <div className="md:col-span-3 space-y-1.5">
            <label htmlFor="manual-prefix-input" className={`block text-xs font-semibold ${mutedCls}`}>
              {isAr ? 'رموز البداية' : isFr ? 'Début' : 'Start Symbols'}
            </label>
            <input
              id="manual-prefix-input"
              type="text"
              dir="auto"
              value={prefix}
              onChange={(e) => setPrefix(e.target.value)}
              placeholder="『♛ "
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm font-semibold focus:outline-none ${inputCls}`}
            />
          </div>

          <div className="md:col-span-4 space-y-1.5">
            <label htmlFor="manual-text-input" className={`block text-xs font-semibold ${mutedCls}`}>
              {isAr ? 'النص الأساسي (عربي أو إنجليزي)' : isFr ? 'Texte personnalisé' : 'Custom Text (AR / EN)'}
            </label>
            <input
              id="manual-text-input"
              type="text"
              dir="auto"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={isAr ? 'اكتب اسمك هنا...' : 'Enter your text...'}
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm font-bold focus:outline-none ${inputCls}`}
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label htmlFor="manual-middle-input" className={`block text-xs font-semibold ${mutedCls}`}>
              {isAr ? 'رمز الوسط' : isFr ? 'Milieu' : 'Middle Symbol'}
            </label>
            <input
              id="manual-middle-input"
              type="text"
              dir="auto"
              value={middle}
              onChange={(e) => setMiddle(e.target.value)}
              placeholder=" ✦ "
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm font-semibold focus:outline-none ${inputCls}`}
            />
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <label htmlFor="manual-suffix-input" className={`block text-xs font-semibold ${mutedCls}`}>
              {isAr ? 'رموز النهاية' : isFr ? 'Fin' : 'End Symbols'}
            </label>
            <input
              id="manual-suffix-input"
              type="text"
              dir="auto"
              value={suffix}
              onChange={(e) => setSuffix(e.target.value)}
              placeholder=" ♛』"
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm font-semibold focus:outline-none ${inputCls}`}
            />
          </div>
        </div>
        {isAr && (
          <p className={`text-[11px] ${mutedCls}`}>
            ملاحظة: يوضع رمز الوسط بين الكلمات تلقائياً؛ وعند كتابة كلمة إنجليزية واحدة يُدرَج في منتصفها مع الحفاظ على اتصال الحروف العربية.
          </p>
        )}
      </div>

      {/* Insertion Mode + Quick Symmetric Pairs */}
      <div className={`rounded-2xl border p-5 sm:p-6 space-y-5 ${surfaceCls}`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className={`text-xs font-bold ${mutedCls}`}>
              {isAr ? 'أين تريد إضافة الرمز عند النقر؟' : isFr ? 'Position d’insertion :' : 'Where to insert clicked symbols:'}
            </div>
            <div className="flex flex-wrap gap-2">
              {positions.map((pos) => {
                const active = insertPos === pos.id;
                return (
                  <button
                    key={pos.id}
                    type="button"
                    onClick={() => setInsertPos(pos.id)}
                    className={`rounded-xl border px-3.5 py-2 min-h-[38px] text-xs font-bold cursor-pointer transition-colors ${
                      active
                        ? isDark
                          ? 'border-[#00E5FF] bg-[#00E5FF] text-[#080B16]'
                          : 'border-sky-600 bg-sky-600 text-white'
                        : isDark
                        ? 'border-white/10 bg-[#080B16] text-[#CBD5E1] hover:border-[#00E5FF]/50'
                        : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {pos.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className={`text-xs font-bold ${mutedCls}`}>
              {isAr ? 'أطر متناظرة سريعة (حول النص)' : isFr ? 'Cadres symétriques :' : 'Quick Symmetric Pairs:'}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {BRACKET_PAIRS.map((pair) => (
                <button
                  key={pair.id}
                  type="button"
                  onClick={() => handleInsertPair(pair.left, pair.right)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                    isDark
                      ? 'border-white/10 bg-[#080B16] text-[#F8FAFC] hover:border-[#9333EA] hover:bg-[#9333EA]/15'
                      : 'border-slate-300 bg-slate-50 text-slate-800 hover:border-sky-500 hover:bg-sky-50'
                  }`}
                >
                  {isAr ? pair.labelAr : pair.labelEn}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Symbol Group Filter */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={() => setActiveGroup('all')}
            className={`rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
              activeGroup === 'all'
                ? isDark
                  ? 'border-[#9333EA] bg-[#9333EA]/20 text-[#F8FAFC]'
                  : 'border-sky-600 bg-sky-50 text-sky-800'
                : isDark
                ? 'border-white/10 bg-[#080B16] text-[#94A3B8] hover:text-white'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900'
            }`}
          >
            {isAr ? 'كل الرموز' : isFr ? 'Tous' : 'All'} ({Array.from(new Set(NORMALIZED_SYMBOL_GROUPS.flatMap((g) => g.symbols))).length})
          </button>
          {NORMALIZED_SYMBOL_GROUPS.map((group) => (
            <button
              key={group.id}
              type="button"
              onClick={() => setActiveGroup(group.id)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                activeGroup === group.id
                  ? isDark
                    ? 'border-[#9333EA] bg-[#9333EA]/20 text-[#F8FAFC]'
                    : 'border-sky-600 bg-sky-50 text-sky-800'
                  : isDark
                  ? 'border-white/10 bg-[#080B16] text-[#94A3B8] hover:text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900'
              }`}
            >
              {isAr ? group.labelAr : isFr ? group.labelFr : group.labelEn}
            </button>
          ))}
        </div>

        {/* Interactive Symbol Library Grid */}
        <div className="grid grid-cols-6 sm:grid-cols-9 md:grid-cols-12 gap-2">
          {visibleSymbols.map((sym) => (
            <button
              key={sym}
              type="button"
              onClick={() => handleInsertSymbol(sym)}
              title={isAr ? `إدراج ${sym}` : `Insert ${sym}`}
              className={`flex h-11 items-center justify-center rounded-xl border text-lg font-medium transition-all cursor-pointer active:scale-95 ${
                isDark
                  ? 'border-white/10 bg-[#080B16] text-[#F8FAFC] hover:border-[#00E5FF] hover:bg-[#00E5FF]/12 hover:text-[#00E5FF]'
                  : 'border-slate-200 bg-slate-50 text-slate-900 hover:border-sky-500 hover:bg-sky-50 hover:text-sky-700'
              }`}
            >
              {sym}
            </button>
          ))}
        </div>
      </div>

      {/* Editable Decoration Templates */}
      <div className={`rounded-2xl border p-5 sm:p-6 space-y-4 ${surfaceCls}`}>
        <div className="flex items-center gap-2">
          <Sparkles className={`h-4 w-4 shrink-0 ${isDark ? 'text-[#00FF87]' : 'text-emerald-600'}`} />
          <h3 className="font-display text-sm sm:text-base font-bold">
            {isAr
              ? 'نماذج جاهزة قابلة للتعديل والدمج'
              : isFr
              ? 'Modèles modifiables'
              : 'Editable Starter Templates'}
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {EDITABLE_TEMPLATES.map((tpl) => {
            const sample = composeManualDecoration({
              prefix: tpl.prefix,
              text: text.trim() || (isAr ? tpl.sampleAr : tpl.sampleEn),
              middle: tpl.middle,
              suffix: tpl.suffix,
              applyMiddleBetweenWords: true,
            });
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => handleApplyTemplate(tpl)}
                className={`rounded-xl border p-3.5 text-start transition-all cursor-pointer space-y-1.5 ${
                  isDark
                    ? 'border-white/10 bg-[#080B16] hover:border-[#00E5FF]/60 hover:bg-[#00E5FF]/8'
                    : 'border-slate-200 bg-slate-50 hover:border-sky-500 hover:bg-sky-50'
                }`}
              >
                <div className={`text-[11px] font-bold ${isDark ? 'text-[#00E5FF]' : 'text-sky-700'}`}>
                  {isAr ? tpl.labelAr : tpl.labelEn}
                </div>
                <div dir="auto" className="text-sm font-bold truncate">
                  {sample}
                </div>
                <div className={`text-[10px] ${mutedCls}`}>
                  {isAr ? 'اضغط لتحميله وتعديله' : 'Click to load & customize'}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
