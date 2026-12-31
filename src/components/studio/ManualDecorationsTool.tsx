import {
  Check,
  CheckCircle2,
  Copy,
  Eraser,
  Search,
  Sparkles,
  Undo2,
  Wand2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  type ManualDecorationTemplate,
  type SymbolGroupId,
} from '../../lib/manualDecorationsData.ts';

interface ManualDecorationsToolProps {
  lang: StudioLang;
  theme: 'dark' | 'light';
  incomingText?: { id: number; text: string } | null;
}

type TextDirection = 'auto' | 'rtl' | 'ltr';
type SymbolClickAction = 'insert' | 'copy';

export function ManualDecorationsTool({
  lang,
  theme,
  incomingText,
}: ManualDecorationsToolProps) {
  const isAr = lang === 'ar';
  const isFr = lang === 'fr';
  const isDark = theme === 'dark';

  const [value, setValue] = useState(
    isAr ? '꧁♛ الزعيم ♛꧂' : '꧁♛ KRYPTON ♛꧂'
  );
  const [textDir, setTextDir] = useState<TextDirection>('auto');
  const [activeGroup, setActiveGroup] = useState<SymbolGroupId>('all');
  const [symbolSearch, setSymbolSearch] = useState('');
  const [symbolAction, setSymbolAction] = useState<SymbolClickAction>('insert');
  const [history, setHistory] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [copiedItemKey, setCopiedItemKey] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const editorRef = useRef<HTMLTextAreaElement | null>(null);
  const selectionRef = useRef<{ start: number; end: number }>({
    start: 0,
    end: 0,
  });

  useEffect(() => {
    if (!incomingText?.text) return;
    setValue((prev) => {
      if (prev && prev !== incomingText.text) {
        setHistory((h) => [prev, ...h.slice(0, 29)]);
      }
      return incomingText.text;
    });
  }, [incomingText?.id, incomingText?.text]);

  const syncSelection = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    selectionRef.current = {
      start: el.selectionStart ?? el.value.length,
      end: el.selectionEnd ?? el.value.length,
    };
  }, []);

  const focusAndPlaceCursor = useCallback((start: number, end: number = start) => {
    window.requestAnimationFrame(() => {
      const el = editorRef.current;
      if (!el) return;
      el.focus();
      try {
        el.setSelectionRange(start, end);
      } catch {
        // Ignore browsers that reject selection range on detached elements
      }
      selectionRef.current = { start, end };
    });
  }, []);

  const pushHistory = useCallback((snapshot: string) => {
    setHistory((prev) => [snapshot, ...prev.slice(0, 29)]);
  }, []);

  const compat = useMemo(() => checkUnicodeCompatibility(value), [value]);

  const visibleSymbols = useMemo(() => {
    const q = symbolSearch.trim().toLowerCase();
    if (!q) {
      if (activeGroup === 'all') {
        return Array.from(
          new Set(NORMALIZED_SYMBOL_GROUPS.flatMap((g) => g.symbols))
        );
      }
      return (
        NORMALIZED_SYMBOL_GROUPS.find((g) => g.id === activeGroup)?.symbols ?? []
      );
    }

    const matchingGroups = NORMALIZED_SYMBOL_GROUPS.filter((g) => {
      if (activeGroup !== 'all' && g.id !== activeGroup) return false;
      const inLabels =
        g.labelAr.toLowerCase().includes(q) ||
        g.labelEn.toLowerCase().includes(q) ||
        g.labelFr.toLowerCase().includes(q) ||
        g.keywords.some((kw) => kw.toLowerCase().includes(q));
      const inSymbols = g.symbols.some((s) => s.toLowerCase().includes(q));
      return inLabels || inSymbols;
    });

    const pool = matchingGroups.flatMap((g) => {
      const groupMatchesKeyword =
        g.labelAr.toLowerCase().includes(q) ||
        g.labelEn.toLowerCase().includes(q) ||
        g.keywords.some((kw) => kw.toLowerCase().includes(q));
      return groupMatchesKeyword
        ? g.symbols
        : g.symbols.filter((s) => s.toLowerCase().includes(q));
    });
    return Array.from(new Set(pool));
  }, [activeGroup, symbolSearch]);

  const handleChangeValue = (next: string) => {
    pushHistory(value);
    setValue(next);
    window.requestAnimationFrame(syncSelection);
  };

  const copyArbitraryText = async (text: string, itemKey?: string) => {
    const res = await copyTextSafely(text);
    if (res.ok) {
      if (itemKey) {
        setCopiedItemKey(itemKey);
        window.setTimeout(() => {
          setCopiedItemKey((prev) => (prev === itemKey ? null : prev));
        }, 1600);
      }
      setCopyFeedback({
        type: 'success',
        message: isAr
          ? `تم النسخ بنجاح: ${text}`
          : isFr
          ? `Copié : ${text}`
          : `Copied: ${text}`,
      });
    } else {
      setCopyFeedback({
        type: 'error',
        message: isAr
          ? 'تعذّر النسخ تلقائياً. يرجى النسخ يدوياً.'
          : 'Automatic copy failed. Please copy manually.',
      });
    }
    window.setTimeout(() => setCopyFeedback(null), 2800);
  };

  const handleInsertSymbol = (sym: string) => {
    if (symbolAction === 'copy') {
      void copyArbitraryText(sym, `sym-${sym}`);
      return;
    }

    const el = editorRef.current;
    const rawStart = el ? el.selectionStart : selectionRef.current.start;
    const rawEnd = el ? el.selectionEnd : selectionRef.current.end;
    const start = Math.max(0, Math.min(rawStart ?? value.length, value.length));
    const end = Math.max(start, Math.min(rawEnd ?? start, value.length));

    pushHistory(value);
    const next = `${value.slice(0, start)}${sym}${value.slice(end)}`;
    setValue(next);
    focusAndPlaceCursor(start + sym.length);
  };

  const handleInsertPair = (left: string, right: string) => {
    const el = editorRef.current;
    const rawStart = el ? el.selectionStart : selectionRef.current.start;
    const rawEnd = el ? el.selectionEnd : selectionRef.current.end;
    const start = Math.max(0, Math.min(rawStart ?? 0, value.length));
    const end = Math.max(start, Math.min(rawEnd ?? 0, value.length));

    pushHistory(value);

    if (end > start) {
      const selected = value.slice(start, end);
      const next = `${value.slice(0, start)}${left}${selected}${right}${value.slice(end)}`;
      setValue(next);
      focusAndPlaceCursor(start + left.length, start + left.length + selected.length);
      return;
    }

    if (value.trim().length > 0) {
      const next = `${left}${value}${right}`;
      setValue(next);
      focusAndPlaceCursor(next.length);
      return;
    }

    const next = `${left}${right}`;
    setValue(next);
    focusAndPlaceCursor(left.length);
  };

  const handleApplyTemplate = (tpl: ManualDecorationTemplate) => {
    const baseText = value.trim() || (isAr ? tpl.sampleAr : tpl.sampleEn);
    const next = composeManualDecoration({
      prefix: tpl.prefix,
      text: baseText,
      middle: tpl.middle,
      suffix: tpl.suffix,
      applyMiddleBetweenWords: true,
    });
    pushHistory(value);
    setValue(next);
    focusAndPlaceCursor(next.length);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const [last, ...rest] = history;
    setValue(last);
    setHistory(rest);
    focusAndPlaceCursor(last.length);
  };

  const handleClearAll = () => {
    if (!value) return;
    pushHistory(value);
    setValue('');
    focusAndPlaceCursor(0);
  };

  const handleCopy = async () => {
    if (!value.trim()) return;
    const res = await copyTextSafely(value);
    if (res.ok) {
      setCopied(true);
      setCopyFeedback({
        type: 'success',
        message: isAr
          ? `تم نسخ الزخرفة بنجاح: ${value}`
          : isFr
          ? `Décoration copiée : ${value}`
          : `Copied: ${value}`,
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
  const mutedCls = isDark ? 'text-[#94A3B8]' : 'text-slate-600';

  const dirOptions: Array<{ id: TextDirection; label: string }> = [
    { id: 'auto', label: isAr ? 'تلقائي' : isFr ? 'Auto' : 'Auto' },
    { id: 'rtl', label: isAr ? 'يمين لليسار' : isFr ? 'Droite → Gauche' : 'RTL' },
    { id: 'ltr', label: isAr ? 'يسار لليمين' : isFr ? 'Gauche → Droite' : 'LTR' },
  ];

  const totalSymbolCount = useMemo(
    () =>
      Array.from(
        new Set(NORMALIZED_SYMBOL_GROUPS.flatMap((g) => g.symbols))
      ).length,
    []
  );

  const charLength = Array.from(value).length;

  return (
    <section
      aria-labelledby="manual-decorations-heading"
      className="space-y-6"
    >
      {/* Unified Free-Form Editor & Live In-Game Preview */}
      <div className={`rounded-2xl border p-5 sm:p-6 space-y-5 ${surfaceCls}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h2
              id="manual-decorations-heading"
              className="font-display text-lg sm:text-xl font-bold flex items-center gap-2"
            >
              <Wand2
                className={`h-5 w-5 shrink-0 ${
                  isDark ? 'text-[#00E5FF]' : 'text-sky-600'
                }`}
              />
              <span>
                {isAr
                  ? 'مكتبة الزخارف والدمج اليدوي'
                  : isFr
                  ? 'Décorations Manuelles & Bibliothèque'
                  : 'Decorations Library & Composer'}
              </span>
            </h2>
            <p className={`text-xs sm:text-sm ${mutedCls}`}>
              {isAr
                ? 'اكتب اسمك، عاينه مباشرة، وابحث في الرموز والأطر المتوافقة مع Free Fire للإدراج أو النسخ الفوري.'
                : isFr
                ? 'Composez votre nom avec aperçu en direct, recherchez des symboles et copiez en un clic.'
                : 'Compose your nickname with live preview, search FF-compatible symbols & frames, and copy in one click.'}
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
              onClick={handleClearAll}
              disabled={!value}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 min-h-[40px] text-xs font-bold cursor-pointer disabled:opacity-40 ${
                isDark
                  ? 'border-red-500/35 bg-red-500/10 text-red-300 hover:bg-red-500/20'
                  : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
              }`}
            >
              <Eraser className="h-3.5 w-3.5" />
              <span>{isAr ? 'مسح الكل' : isFr ? 'Effacer' : 'Clear'}</span>
            </button>
          </div>
        </div>

        {/* Editor & Live FF Profile Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div
            className={`lg:col-span-8 rounded-2xl border p-4 sm:p-5 space-y-3.5 transition-colors ${
              isDark
                ? 'border-[#00E5FF]/40 bg-[#080B16] focus-within:border-[#00E5FF]'
                : 'border-sky-300 bg-sky-50/60 focus-within:border-sky-600'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="manual-single-editor"
                className={`text-[11px] font-bold uppercase tracking-wider ${
                  isDark ? 'text-[#00E5FF]' : 'text-sky-700'
                }`}
              >
                {isAr
                  ? 'خانة الكتابة الحرة والدمج'
                  : isFr
                  ? 'Zone d’écriture libre'
                  : 'Free-Form Composer'}
              </label>

              <div className="flex items-center gap-1.5">
                <span className={`text-[11px] font-semibold ${mutedCls}`}>
                  {isAr ? 'الاتجاه:' : isFr ? 'Sens :' : 'Direction:'}
                </span>
                <div
                  role="group"
                  aria-label={isAr ? 'اتجاه الكتابة' : 'Text direction'}
                  className="flex items-center gap-1"
                >
                  {dirOptions.map((opt) => {
                    const active = textDir === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setTextDir(opt.id);
                          editorRef.current?.focus();
                        }}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
                          active
                            ? isDark
                              ? 'border-[#00E5FF] bg-[#00E5FF] text-[#080B16]'
                              : 'border-sky-600 bg-sky-600 text-white'
                            : isDark
                            ? 'border-white/10 bg-[#0E1326] text-[#CBD5E1] hover:border-[#00E5FF]/50'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-stretch gap-3">
              <textarea
                ref={editorRef}
                id="manual-single-editor"
                rows={2}
                dir={textDir}
                value={value}
                onChange={(e) => handleChangeValue(e.target.value)}
                onSelect={syncSelection}
                onClick={syncSelection}
                onKeyUp={syncSelection}
                placeholder={
                  isAr
                    ? 'اكتب اسمك أو جملتك هنا وأضف الرموز في أي مكان...'
                    : isFr
                    ? 'Écrivez votre pseudo ici et insérez des symboles n’importe où...'
                    : 'Type your name or bio here and insert symbols anywhere...'
                }
                className={`min-w-0 flex-1 resize-none rounded-xl border px-4 py-3 text-xl sm:text-2xl font-extrabold tracking-wide leading-relaxed focus:outline-none ${
                  isDark
                    ? 'border-white/10 bg-[#0E1326] text-[#F8FAFC] placeholder-[#64748B] focus:border-[#00E5FF]'
                    : 'border-slate-300 bg-white text-slate-900 placeholder-slate-400 focus:border-sky-600'
                }`}
              />

              <button
                type="button"
                onClick={() => void handleCopy()}
                disabled={!value.trim()}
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

            <div className={`flex flex-wrap items-center justify-between gap-2 text-[11px] ${mutedCls}`}>
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono-tabular">
                  {isAr ? 'الطول:' : isFr ? 'Longueur :' : 'Length:'} {charLength}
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
              <span>{compat.note[lang]}</span>
            </div>
          </div>

          {/* Live Free Fire Profile Preview Card */}
          <div
            className={`lg:col-span-4 rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
              isDark
                ? 'border-white/10 bg-[#080B16]'
                : 'border-slate-200 bg-slate-50'
            }`}
          >
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#FF6B00]">
              {isAr ? 'معاينة فورية للاسم' : isFr ? 'Aperçu en direct' : 'Live Name Preview'}
            </div>
            <div
              className={`rounded-xl border p-3.5 flex items-center gap-3 ${
                isDark
                  ? 'border-[#FF6B00]/30 bg-gradient-to-br from-[#141414] to-[#0E1326]'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-[#FF6B00] to-[#00E5FF] flex items-center justify-center text-sm font-black text-[#080B16] shrink-0">
                FF
              </div>
              <div className="min-w-0 flex-1">
                <div
                  dir={textDir}
                  className="text-sm sm:text-base font-extrabold truncate"
                >
                  {value.trim() || (isAr ? 'اسمك المزخرف' : 'Your Decorated Name')}
                </div>
                <div className={`text-[10px] font-mono-tabular mt-0.5 ${mutedCls}`}>
                  {charLength <= 12
                    ? isAr
                      ? 'مثالي لطول اسم Free Fire (≤12)'
                      : 'Optimal FF Nickname Length (≤12)'
                    : charLength <= 24
                    ? isAr
                      ? 'مناسب لاسم طويل أو بايو'
                      : 'Good for Extended Name / Bio'
                    : isAr
                    ? 'طويل نسبياً لاسم داخل اللعبة'
                    : 'Long for standard in-game nickname'}
                </div>
              </div>
            </div>
            <div className={`text-[11px] ${mutedCls}`}>
              {isAr
                ? 'اضغط على أي رمز للإدراج أو بدّل إلى وضع النسخ السريع للنسخ بضغطة واحدة.'
                : 'Insert symbols at cursor or switch to Copy Mode for 1-click symbol copying.'}
            </div>
          </div>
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
      </div>

      {/* Quick Symmetric Pairs & Symbol Library with Search + Insert/Copy toggle */}
      <div className={`rounded-2xl border p-5 sm:p-6 space-y-5 ${surfaceCls}`}>
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className={`text-xs font-bold ${mutedCls}`}>
              {isAr
                ? 'أطر وأقواس متناظرة سريعة (تطبيق أو نسخ بضغطة واحدة)'
                : isFr
                ? 'Cadres symétriques (appliquer ou copier)'
                : 'Quick Symmetric Frames (Apply to Name or 1-Click Copy)'}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {BRACKET_PAIRS.map((pair) => {
              const pairPreview = `${pair.left} ${pair.right}`.trim();
              const isPairCopied = copiedItemKey === `pair-${pair.id}`;
              return (
                <div
                  key={pair.id}
                  className={`inline-flex items-center rounded-xl border overflow-hidden ${
                    isDark
                      ? 'border-white/10 bg-[#080B16]'
                      : 'border-slate-300 bg-slate-50'
                  }`}
                >
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleInsertPair(pair.left, pair.right)}
                    title={isAr ? 'دمج حول الاسم' : 'Wrap current text'}
                    className={`px-2.5 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                      isDark
                        ? 'text-[#F8FAFC] hover:bg-[#9333EA]/20'
                        : 'text-slate-800 hover:bg-sky-50'
                    }`}
                  >
                    {isAr ? pair.labelAr : pair.labelEn}
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyArbitraryText(pairPreview, `pair-${pair.id}`)}
                    aria-label={isAr ? `نسخ الإطار ${pairPreview}` : `Copy frame ${pairPreview}`}
                    title={isAr ? 'نسخ مباشر' : 'Direct Copy'}
                    className={`px-2 py-1.5 border-s cursor-pointer transition-colors ${
                      isDark ? 'border-white/10' : 'border-slate-300'
                    } ${
                      isPairCopied
                        ? 'bg-[#00FF87]/20 text-[#00FF87]'
                        : isDark
                        ? 'text-[#94A3B8] hover:text-[#00E5FF]'
                        : 'text-slate-500 hover:text-sky-700'
                    }`}
                  >
                    {isPairCopied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Search + Insert/Copy Mode + Symbol Group Filter */}
        <div
          className={`space-y-3 pt-4 border-t ${
            isDark ? 'border-white/10' : 'border-slate-200'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className={`h-4 w-4 absolute top-1/2 -translate-y-1/2 start-3 ${mutedCls}`} />
              <input
                type="text"
                value={symbolSearch}
                onChange={(e) => setSymbolSearch(e.target.value)}
                placeholder={
                  isAr
                    ? 'ابحث عن رمز: تاج، نجمة، سيف، كلان، فاصل...'
                    : 'Search symbols: crown, star, sword, clan...'
                }
                className={`w-full rounded-xl border ps-9 pe-8 py-2 text-xs font-medium focus:outline-none ${
                  isDark
                    ? 'border-white/10 bg-[#080B16] text-[#F8FAFC] placeholder-[#64748B] focus:border-[#00E5FF]'
                    : 'border-slate-300 bg-slate-50 text-slate-900 placeholder-slate-400 focus:border-sky-600'
                }`}
              />
              {symbolSearch && (
                <button
                  type="button"
                  onClick={() => setSymbolSearch('')}
                  aria-label="Clear symbol search"
                  className={`absolute top-1/2 -translate-y-1/2 end-2.5 ${mutedCls} hover:text-white cursor-pointer`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="inline-flex items-center rounded-xl border border-white/10 bg-[#080B16]/70 p-1 gap-1 self-start">
              <button
                type="button"
                onClick={() => setSymbolAction('insert')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                  symbolAction === 'insert'
                    ? 'bg-[#00E5FF] text-[#080B16]'
                    : isDark
                    ? 'text-[#94A3B8] hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isAr ? 'وضع الإدراج في الاسم' : 'Insert Mode'}
              </button>
              <button
                type="button"
                onClick={() => setSymbolAction('copy')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                  symbolAction === 'copy'
                    ? 'bg-[#FF6B00] text-white'
                    : isDark
                    ? 'text-[#94A3B8] hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isAr ? 'وضع النسخ المباشر' : '1-Click Copy Mode'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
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
              {isAr ? 'كل الرموز' : isFr ? 'Tous' : 'All'} ({totalSymbolCount})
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
        </div>

        {/* Interactive Symbol Library Grid */}
        {visibleSymbols.length > 0 ? (
          <div className="grid grid-cols-5 min-[420px]:grid-cols-6 sm:grid-cols-9 md:grid-cols-12 gap-2">
            {visibleSymbols.map((sym) => {
              const isSymCopied = copiedItemKey === `sym-${sym}`;
              return (
                <button
                  key={sym}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleInsertSymbol(sym)}
                  title={
                    symbolAction === 'copy'
                      ? isAr
                        ? `نسخ ${sym}`
                        : `Copy ${sym}`
                      : isAr
                      ? `إدراج ${sym}`
                      : `Insert ${sym}`
                  }
                  className={`flex h-11 items-center justify-center rounded-xl border text-base sm:text-lg font-medium transition-all cursor-pointer active:scale-95 px-1 truncate ${
                    isSymCopied
                      ? 'border-[#00FF87] bg-[#00FF87]/20 text-[#00FF87]'
                      : isDark
                      ? 'border-white/10 bg-[#080B16] text-[#F8FAFC] hover:border-[#00E5FF] hover:bg-[#00E5FF]/12 hover:text-[#00E5FF]'
                      : 'border-slate-200 bg-slate-50 text-slate-900 hover:border-sky-500 hover:bg-sky-50 hover:text-sky-700'
                  }`}
                >
                  {sym}
                </button>
              );
            })}
          </div>
        ) : (
          <div className={`rounded-xl border border-dashed p-6 text-center text-xs ${mutedCls} ${isDark ? 'border-white/10' : 'border-slate-300'}`}>
            {isAr ? 'لا توجد رموز مطابقة لكلمة البحث.' : 'No symbols match your search.'}
          </div>
        )}
      </div>

      {/* Editable Decoration Templates */}
      <div className={`rounded-2xl border p-5 sm:p-6 space-y-4 ${surfaceCls}`}>
        <div className="flex items-center gap-2">
          <Sparkles
            className={`h-4 w-4 shrink-0 ${
              isDark ? 'text-[#00FF87]' : 'text-emerald-600'
            }`}
          />
          <h3 className="font-display text-sm sm:text-base font-bold">
            {isAr
              ? 'نماذج جاهزة قابلة للتعديل والنسخ'
              : isFr
              ? 'Modèles modifiables'
              : 'Editable Starter Templates'}
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {EDITABLE_TEMPLATES.map((tpl) => {
            const sample = composeManualDecoration({
              prefix: tpl.prefix,
              text: value.trim() || (isAr ? tpl.sampleAr : tpl.sampleEn),
              middle: tpl.middle,
              suffix: tpl.suffix,
              applyMiddleBetweenWords: true,
            });
            const isTplCopied = copiedItemKey === `tpl-${tpl.id}`;
            return (
              <div
                key={tpl.id}
                className={`rounded-xl border p-3.5 transition-all space-y-2 flex flex-col justify-between ${
                  isDark
                    ? 'border-white/10 bg-[#080B16] hover:border-[#00E5FF]/50'
                    : 'border-slate-200 bg-slate-50 hover:border-sky-500'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleApplyTemplate(tpl)}
                  className="text-start cursor-pointer space-y-1 min-w-0"
                >
                  <div
                    className={`text-[11px] font-bold ${
                      isDark ? 'text-[#00E5FF]' : 'text-sky-700'
                    }`}
                  >
                    {isAr ? tpl.labelAr : tpl.labelEn}
                  </div>
                  <div dir="auto" className="text-sm font-bold truncate">
                    {sample}
                  </div>
                </button>
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => handleApplyTemplate(tpl)}
                    className={`text-[10px] font-semibold cursor-pointer hover:underline ${mutedCls}`}
                  >
                    {isAr ? 'تحميل وتعديل' : 'Apply'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyArbitraryText(sample, `tpl-${tpl.id}`)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold cursor-pointer ${
                      isTplCopied
                        ? 'bg-[#00FF87]/20 text-[#00FF87]'
                        : isDark
                        ? 'bg-white/5 text-[#CBD5E1] hover:text-[#00E5FF]'
                        : 'bg-slate-200 text-slate-800 hover:bg-sky-100'
                    }`}
                  >
                    {isTplCopied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span>{isTplCopied ? (isAr ? 'تم' : 'Copied') : isAr ? 'نسخ' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
