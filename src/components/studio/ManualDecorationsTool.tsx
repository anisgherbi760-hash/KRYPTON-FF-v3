import {
  Check,
  CheckCircle2,
  Copy,
  Eraser,
  Sparkles,
  Undo2,
  Wand2,
} from 'lucide-react';
import { useCallback, useMemo, useRef, useState } from 'react';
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
}

type TextDirection = 'auto' | 'rtl' | 'ltr';

export function ManualDecorationsTool({ lang, theme }: ManualDecorationsToolProps) {
  const isAr = lang === 'ar';
  const isFr = lang === 'fr';
  const isDark = theme === 'dark';

  const [value, setValue] = useState(
    isAr ? '꧁♛ الزعيم ♛꧂' : '꧁♛ KRYPTON ♛꧂'
  );
  const [textDir, setTextDir] = useState<TextDirection>('auto');
  const [activeGroup, setActiveGroup] = useState<SymbolGroupId>('all');
  const [history, setHistory] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const editorRef = useRef<HTMLTextAreaElement | null>(null);
  const selectionRef = useRef<{ start: number; end: number }>({
    start: 0,
    end: 0,
  });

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
    if (activeGroup === 'all') {
      return Array.from(
        new Set(NORMALIZED_SYMBOL_GROUPS.flatMap((g) => g.symbols))
      );
    }
    return (
      NORMALIZED_SYMBOL_GROUPS.find((g) => g.id === activeGroup)?.symbols ?? []
    );
  }, [activeGroup]);

  const handleChangeValue = (next: string) => {
    pushHistory(value);
    setValue(next);
    window.requestAnimationFrame(syncSelection);
  };

  const handleInsertSymbol = (sym: string) => {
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

  return (
    <section
      aria-labelledby="manual-decorations-heading"
      className="space-y-6"
    >
      {/* Unified Free-Form Editor & Actions */}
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
                  ? 'الزخارف اليدوية بالرموز'
                  : isFr
                  ? 'Décorations Manuelles'
                  : 'Manual Symbol Decorations'}
              </span>
            </h2>
            <p className={`text-xs sm:text-sm ${mutedCls}`}>
              {isAr
                ? 'اكتب بحرية في خانة واحدة وضع المؤشر في أي مكان ثم اضغط على أي رمز لإدراجه مباشرة.'
                : isFr
                ? 'Écrivez librement dans un seul champ, placez le curseur où vous voulez et cliquez sur un symbole pour l’insérer.'
                : 'Write freely in one box, place your cursor anywhere, and click any symbol to insert it directly.'}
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

        {/* Single Unified Writing & Preview Field */}
        <div
          className={`rounded-2xl border p-4 sm:p-5 space-y-3.5 transition-colors ${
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
                ? 'خانة الكتابة الحرة'
                : isFr
                ? 'Zone d’écriture libre'
                : 'Free-Form Editor'}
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
                {isAr ? 'الطول:' : isFr ? 'Longueur :' : 'Length:'}{' '}
                {Array.from(value).length}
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
            <span>
              {isAr
                ? 'ضع المؤشر في أي مكان داخل الخانة ثم اضغط على أي رمز لإدراجه مباشرة.'
                : isFr
                ? 'Placez le curseur dans le champ puis cliquez sur un symbole.'
                : 'Place the cursor anywhere in the box, then click a symbol to insert.'}
            </span>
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

      {/* Quick Symmetric Pairs & Symbol Library */}
      <div className={`rounded-2xl border p-5 sm:p-6 space-y-5 ${surfaceCls}`}>
        <div className="space-y-2">
          <div className={`text-xs font-bold ${mutedCls}`}>
            {isAr
              ? 'أطر متناظرة سريعة (تحيط بالنص المحدد أو كامل الخانة)'
              : isFr
              ? 'Cadres symétriques (autour de la sélection ou du texte)'
              : 'Quick Symmetric Pairs (wraps selection or entire text)'}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {BRACKET_PAIRS.map((pair) => (
              <button
                key={pair.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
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

        {/* Symbol Group Filter */}
        <div
          className={`flex flex-wrap gap-2 pt-3 border-t ${
            isDark ? 'border-white/10' : 'border-slate-200'
          }`}
        >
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

        {/* Interactive Symbol Library Grid */}
        <div className="grid grid-cols-6 sm:grid-cols-9 md:grid-cols-12 gap-2">
          {visibleSymbols.map((sym) => (
            <button
              key={sym}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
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
          <Sparkles
            className={`h-4 w-4 shrink-0 ${
              isDark ? 'text-[#00FF87]' : 'text-emerald-600'
            }`}
          />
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
              text: value.trim() || (isAr ? tpl.sampleAr : tpl.sampleEn),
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
