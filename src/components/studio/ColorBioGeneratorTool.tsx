import {
  AlertTriangle,
  Bold,
  Check,
  CheckCircle2,
  Copy,
  Eraser,
  Eye,
  Info,
  Italic,
  Loader2,
  Palette,
  RefreshCw,
  RotateCcw,
  Strikethrough,
  Underline,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  containsArabicScript,
  copyTextSafely,
  parseFreeFireColorBio,
  VERIFIED_BIO_HEX_COLORS,
  type StudioLang,
} from '../../lib/kryptonStudioData.ts';
import type { ExternalBiosState } from '../../lib/useExternalBios.ts';

interface ColorBioGeneratorToolProps {
  lang: StudioLang;
  theme: 'dark' | 'light';
  /** Optional bio code pushed from the Bio Library tool */
  incomingCode?: { id: number; code: string } | null;
  externalBios: ExternalBiosState;
}

export function ColorBioGeneratorTool({
  lang,
  theme,
  incomingCode,
  externalBios,
}: ColorBioGeneratorToolProps) {
  const isAr = lang === 'ar';
  const isFr = lang === 'fr';
  const isDark = theme === 'dark';

  const colorTemplates = useMemo(() => {
    const withColor = externalBios.items.filter((item) => Boolean(item.colorCode));
    const preferredLang = isAr ? 'ar' : 'en';
    const preferred = withColor.filter((item) => item.lang === preferredLang);
    const others = withColor.filter((item) => item.lang !== preferredLang);
    // Interleave lightly after the first 6 so both Arabic & English templates are immediately visible
    return [...preferred.slice(0, 6), ...others.slice(0, 6), ...preferred.slice(6), ...others.slice(6)];
  }, [externalBios.items, isAr]);

  const [bioCode, setBioCode] = useState('');
  const [showAllTemplates, setShowAllTemplates] = useState(false);
  const [customHex, setCustomHex] = useState('#00E5FF');
  const [previewSurface, setPreviewSurface] = useState<'dark' | 'light'>('dark');
  const [copiedMode, setCopiedMode] = useState<'code' | 'plain' | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (incomingCode?.code) {
      setBioCode(incomingCode.code);
      textareaRef.current?.focus();
    }
  }, [incomingCode]);

  const parsed = useMemo(() => parseFreeFireColorBio(bioCode), [bioCode]);
  const previewIsRtl = containsArabicScript(parsed.plainText);

  const insertToken = useCallback(
    (token: string) => {
      const el = textareaRef.current;
      if (!el) {
        setBioCode((prev) => `${prev}${token}`);
        return;
      }
      const start = el.selectionStart ?? bioCode.length;
      const end = el.selectionEnd ?? bioCode.length;
      const selected = bioCode.slice(start, end);

      let nextValue = '';
      let nextCursor = start + token.length;

      if (token === '[b]' && selected) {
        nextValue = `${bioCode.slice(0, start)}[b]${selected}[/b]${bioCode.slice(end)}`;
        nextCursor = end + 7;
      } else if (token === '[i]' && selected) {
        nextValue = `${bioCode.slice(0, start)}[i]${selected}[/i]${bioCode.slice(end)}`;
        nextCursor = end + 7;
      } else if (token === '[u]' && selected) {
        nextValue = `${bioCode.slice(0, start)}[u]${selected}[/u]${bioCode.slice(end)}`;
        nextCursor = end + 7;
      } else if (token === '[s]' && selected) {
        nextValue = `${bioCode.slice(0, start)}[s]${selected}[/s]${bioCode.slice(end)}`;
        nextCursor = end + 7;
      } else {
        nextValue = `${bioCode.slice(0, start)}${token}${bioCode.slice(end)}`;
      }

      setBioCode(nextValue);
      window.requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(nextCursor, nextCursor);
      });
    },
    [bioCode]
  );

  const handleInsertCustomHex = () => {
    const clean = customHex.replace('#', '').toUpperCase().slice(0, 6);
    if (/^[0-9A-F]{6}$/.test(clean)) {
      insertToken(`[${clean}]`);
    }
  };

  const handleCopy = useCallback(
    async (mode: 'code' | 'plain') => {
      const text = mode === 'code' ? bioCode : parsed.plainText;
      const res = await copyTextSafely(text);
      if (res.ok) {
        setCopiedMode(mode);
        setCopyFeedback({
          type: 'success',
          message:
            mode === 'code'
              ? isAr
                ? 'تم نسخ كود البايو الملوّن بنجاح.'
                : isFr
                ? 'Code bio coloré copié avec succès.'
                : 'Colorful bio code copied successfully.'
              : isAr
              ? 'تم نسخ النص الصافي بدون أكواد.'
              : isFr
              ? 'Texte brut copié sans balises.'
              : 'Plain bio text copied without color codes.',
        });
        window.setTimeout(() => setCopiedMode(null), 1800);
      } else {
        setCopyFeedback({
          type: 'error',
          message: isAr
            ? 'تعذّر النسخ تلقائياً. يرجى تحديد النص ونسخه يدوياً.'
            : isFr
            ? 'Échec de la copie automatique. Sélectionnez le code manuellement.'
            : 'Automatic copy failed. Please select and copy the text manually.',
        });
      }
      window.setTimeout(() => setCopyFeedback(null), 3200);
    },
    [bioCode, parsed.plainText, isAr, isFr]
  );

  const surfaceCls = isDark
    ? 'bg-[#0E1326] border-white/10 text-[#F8FAFC]'
    : 'bg-white border-slate-200 text-slate-900 shadow-sm';
  const inputCls = isDark
    ? 'bg-[#080B16] border-white/10 text-[#F8FAFC] placeholder-[#64748B] focus:border-[#00E5FF]'
    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:border-sky-600';
  const mutedCls = isDark ? 'text-[#94A3B8]' : 'text-slate-600';
  const dividerCls = isDark ? 'border-white/10' : 'border-slate-200';
  const toolBtnCls = isDark
    ? 'border-white/10 bg-[#080B16] text-[#E2E8F0] hover:border-[#00E5FF] hover:text-[#00E5FF]'
    : 'border-slate-300 bg-slate-50 text-slate-800 hover:border-sky-500 hover:text-sky-700';

  return (
    <section
      aria-labelledby="studio-color-bio-heading"
      className="space-y-6"
    >
      {/* Honest Syntax Scope Note */}
      <div
        className={`rounded-xl border px-4 py-3 text-xs leading-relaxed flex items-start gap-2.5 ${
          isDark
            ? 'border-[#00E5FF]/25 bg-[#0E1326] text-[#CBD5E1]'
            : 'border-sky-200 bg-sky-50 text-slate-700'
        }`}
      >
        <Info className={`h-4 w-4 shrink-0 mt-0.5 ${isDark ? 'text-[#00E5FF]' : 'text-sky-600'}`} />
        <p>
          {isAr
            ? 'ملاحظة تقنية دقيقة: الصيغة الموثقة لتلوين البايو في Free Fire تعتمد على أكواد HEX سداسية بين أقواس مربعة مثل [00E5FF] مع وسوم [b] و[i] و[u] و[s] و[c]. قد يختلف العرض الفعلي من تحديث لآخر داخل اللعبة؛ الصيغ غير المؤكدة (مثل HTML أو #HEX أو 8 خانات) يتم تنبيهك بشأنها أدناه ولا ندّعي دعمها.'
            : isFr
            ? 'Note technique : la syntaxe documentée dans Free Fire utilise 6 chiffres hexadécimaux entre crochets ex. [00E5FF] et les balises [b], [i], [u], [s], [c]. Le rendu peut varier selon la version du jeu ; les balises HTML ou non confirmées sont signalées automatiquement.'
            : 'Technical accuracy note: Free Fire’s documented signature syntax uses 6-digit hex brackets like [00E5FF] with [b], [i], [u], [s], and [c] tags. Actual rendering may vary by game client update; unconfirmed HTML, #HEX, or 8-digit formats are explicitly flagged below.'}
        </p>
      </div>

      {/* Main Editor & Preview Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left / Start: Editor */}
        <div className={`lg:col-span-7 rounded-2xl border p-5 sm:p-6 space-y-5 ${surfaceCls}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="studio-color-bio-heading"
              className="font-display text-lg font-bold flex items-center gap-2"
            >
              <Palette className={`h-5 w-5 shrink-0 ${isDark ? 'text-[#00E5FF]' : 'text-sky-600'}`} />
              <span>
                {isAr
                  ? 'محرر البايو الملوّن'
                  : isFr
                  ? 'Éditeur de Bio Colorée'
                  : 'Colorful Bio Editor'}
              </span>
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={colorTemplates.length === 0}
                onClick={() => {
                  const preferred =
                    (isAr
                      ? colorTemplates.find((t) => t.lang === 'ar')
                      : colorTemplates.find((t) => t.lang === 'en')) ??
                    colorTemplates[0];
                  if (preferred?.colorCode) setBioCode(preferred.colorCode);
                }}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-40 ${toolBtnCls}`}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{isAr ? 'مثال خارجي' : isFr ? 'Exemple' : 'Load sample'}</span>
              </button>
              <button
                type="button"
                onClick={() => setBioCode('')}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${toolBtnCls}`}
              >
                <Eraser className="h-3.5 w-3.5" />
                <span>{isAr ? 'مسح' : isFr ? 'Vider' : 'Clear'}</span>
              </button>
            </div>
          </div>

          {/* Format Toolbar */}
          <div className="space-y-2">
            <span className={`block text-[11px] font-semibold ${mutedCls}`}>
              {isAr ? 'أدوات التنسيق المؤكدة:' : isFr ? 'Balises de style :' : 'Formatting tags:'}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => insertToken('[b]')}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 min-h-[38px] text-xs font-bold cursor-pointer ${toolBtnCls}`}
                title="Bold [b]"
              >
                <Bold className="h-3.5 w-3.5" />
                <span className="font-mono">[b]</span>
              </button>
              <button
                type="button"
                onClick={() => insertToken('[i]')}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 min-h-[38px] text-xs font-bold cursor-pointer ${toolBtnCls}`}
                title="Italic [i]"
              >
                <Italic className="h-3.5 w-3.5" />
                <span className="font-mono">[i]</span>
              </button>
              <button
                type="button"
                onClick={() => insertToken('[u]')}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 min-h-[38px] text-xs font-bold cursor-pointer ${toolBtnCls}`}
                title="Underline [u]"
              >
                <Underline className="h-3.5 w-3.5" />
                <span className="font-mono">[u]</span>
              </button>
              <button
                type="button"
                onClick={() => insertToken('[s]')}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 min-h-[38px] text-xs font-bold cursor-pointer ${toolBtnCls}`}
                title="Strikethrough [s]"
              >
                <Strikethrough className="h-3.5 w-3.5" />
                <span className="font-mono">[s]</span>
              </button>
              <button
                type="button"
                onClick={() => insertToken('[c]')}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 min-h-[38px] text-xs font-bold cursor-pointer ${toolBtnCls}`}
                title="Reset color & style [c]"
              >
                <span className="font-mono">[c]</span>
                <span>{isAr ? 'إعادة ضبط' : isFr ? 'Reset' : 'Reset'}</span>
              </button>
            </div>
          </div>

          {/* HEX Color Palette + Custom Color Picker */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={`text-[11px] font-semibold ${mutedCls}`}>
                {isAr
                  ? 'ألوان HEX جاهزة (اضغط لإدراج الكود):'
                  : isFr
                  ? 'Palette HEX rapide :'
                  : 'Quick HEX swatches (click to insert):'}
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  aria-label={isAr ? 'اختيار لون مخصص' : 'Custom HEX color'}
                  value={customHex}
                  onChange={(e) => setCustomHex(e.target.value.toUpperCase())}
                  className="h-8 w-8 rounded border border-white/10 bg-transparent cursor-pointer"
                />
                <input
                  type="text"
                  maxLength={7}
                  value={customHex}
                  onChange={(e) => setCustomHex(e.target.value.toUpperCase())}
                  aria-label="HEX input"
                  className={`w-24 rounded-lg border px-2 py-1.5 text-xs font-mono uppercase focus:outline-none ${inputCls}`}
                />
                <button
                  type="button"
                  onClick={handleInsertCustomHex}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap ${toolBtnCls}`}
                >
                  {isAr ? 'إدراج' : isFr ? 'Insérer' : 'Insert'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
              {VERIFIED_BIO_HEX_COLORS.map((swatch) => (
                <button
                  key={swatch.hex}
                  type="button"
                  onClick={() => insertToken(`[${swatch.hex}]`)}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 min-h-[38px] text-start text-xs cursor-pointer transition-colors ${toolBtnCls}`}
                >
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 rounded-sm border border-black/20 shrink-0"
                    style={{ backgroundColor: `#${swatch.hex}` }}
                  />
                  <span className="min-w-0 truncate">
                    <span className="font-mono text-[11px] font-semibold">[{swatch.hex}]</span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Code Textarea */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="studio-color-bio-input"
                className={`text-xs font-semibold ${mutedCls}`}
              >
                {isAr ? 'كود البايو النهائي' : isFr ? 'Code bio final' : 'Bio Code'}
              </label>
              <div className={`text-[11px] font-mono tabular-nums ${mutedCls}`}>
                <span>
                  {isAr ? 'الكود:' : 'Raw:'} {parsed.rawLength}
                </span>
                <span className="mx-1.5 opacity-50">·</span>
                <span>
                  {isAr ? 'النص الظاهر:' : 'Visible:'} {parsed.visibleLength}
                </span>
              </div>
            </div>
            <textarea
              ref={textareaRef}
              id="studio-color-bio-input"
              rows={4}
              dir="auto"
              value={bioCode}
              onChange={(e) => setBioCode(e.target.value)}
              placeholder="[b][00E5FF]KRYPTON [FFFFFF]PLAYER"
              className={`w-full rounded-xl border p-3.5 text-sm font-mono leading-relaxed focus:outline-none resize-y ${inputCls}`}
            />
          </div>

          {/* Copy Actions */}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={!bioCode.trim()}
              onClick={() => void handleCopy('code')}
              className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 min-h-[44px] text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-50 transition-all ${
                copiedMode === 'code'
                  ? 'bg-emerald-500 text-black'
                  : isDark
                  ? 'krypton-btn-neon'
                  : 'bg-sky-600 hover:bg-sky-700 text-white shadow-sm'
              }`}
            >
              {copiedMode === 'code' ? (
                <Check className="h-4 w-4 shrink-0" />
              ) : (
                <Copy className="h-4 w-4 shrink-0" />
              )}
              <span>
                {copiedMode === 'code'
                  ? isAr
                    ? 'تم نسخ الكود'
                    : isFr
                    ? 'Code copié'
                    : 'Code Copied'
                  : isAr
                  ? 'نسخ الكود الملوّن'
                  : isFr
                  ? 'Copier le code'
                  : 'Copy Color Code'}
              </span>
            </button>

            <button
              type="button"
              disabled={!parsed.plainText.trim()}
              onClick={() => void handleCopy('plain')}
              className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-3 min-h-[44px] text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-50 transition-colors ${toolBtnCls}`}
            >
              <Copy className="h-4 w-4 shrink-0" />
              <span>
                {isAr
                  ? 'نسخ النص فقط'
                  : isFr
                  ? 'Copier texte brut'
                  : 'Copy Plain Text'}
              </span>
            </button>
          </div>

          {copyFeedback && (
            <div
              role="status"
              aria-live="polite"
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium flex items-center gap-2 ${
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
        </div>

        {/* Right / End: Live Preview & Validation */}
        <div className="lg:col-span-5 space-y-5">
          {/* Live Preview Card */}
          <div className={`rounded-2xl border p-5 sm:p-6 space-y-4 ${surfaceCls}`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold flex items-center gap-2">
                <Eye className={`h-4 w-4 shrink-0 ${isDark ? 'text-[#00E5FF]' : 'text-sky-600'}`} />
                <span>
                  {isAr ? 'معاينة النتيجة' : isFr ? 'Aperçu en direct' : 'Live Preview'}
                </span>
              </h3>
              <div className="flex items-center gap-1 rounded-lg border border-white/10 p-0.5 bg-slate-500/10">
                <button
                  type="button"
                  onClick={() => setPreviewSurface('dark')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                    previewSurface === 'dark'
                      ? 'bg-slate-900 text-white'
                      : mutedCls
                  }`}
                >
                  {isAr ? 'داكن' : isFr ? 'Sombre' : 'Dark'}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewSurface('light')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                    previewSurface === 'light'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : mutedCls
                  }`}
                >
                  {isAr ? 'فاتح' : isFr ? 'Clair' : 'Light'}
                </button>
              </div>
            </div>

            <div
              dir={previewIsRtl ? 'rtl' : 'ltr'}
              className={`rounded-xl border p-5 min-h-[120px] flex items-center justify-center text-center transition-colors ${
                previewSurface === 'dark'
                  ? 'border-white/10 bg-[#080B16] text-white'
                  : 'border-slate-300 bg-slate-100 text-slate-900'
              }`}
            >
              {parsed.segments.length > 0 ? (
                <p className="text-base sm:text-lg leading-relaxed break-words">
                  {parsed.segments.map((seg, idx) => (
                    <span
                      key={idx}
                      style={{
                        color: seg.color || undefined,
                        fontWeight: seg.bold ? 800 : 500,
                        fontStyle: seg.italic ? 'italic' : 'normal',
                        textDecoration: [
                          seg.underline ? 'underline' : '',
                          seg.strikethrough ? 'line-through' : '',
                        ]
                          .filter(Boolean)
                          .join(' ') || undefined,
                      }}
                    >
                      {seg.text}
                    </span>
                  ))}
                </p>
              ) : (
                <span className="text-xs opacity-60">
                  {isAr
                    ? 'اكتب نصاً أو اختر قالباً لمعاينة الألوان'
                    : isFr
                    ? 'Saisissez un texte ou choisissez un modèle'
                    : 'Type text or select a template to preview colors'}
                </span>
              )}
            </div>

            {/* Active HEX colors summary */}
            {parsed.colorCodesUsed.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px]">
                <span className={mutedCls}>
                  {isAr ? 'الألوان المستخدمة:' : isFr ? 'Couleurs :' : 'Colors used:'}
                </span>
                {parsed.colorCodesUsed.map((hex) => (
                  <span key={hex} className="inline-flex items-center gap-1 font-mono font-semibold">
                    <span
                      aria-hidden="true"
                      className="h-3 w-3 rounded-sm border border-black/25"
                      style={{ backgroundColor: `#${hex}` }}
                    />
                    #{hex}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Live Validation Diagnostics */}
          <div className={`rounded-2xl border p-5 space-y-3 ${surfaceCls}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold flex items-center gap-2">
                {parsed.isValidSyntax && parsed.issues.length === 0 ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                )}
                <span>
                  {isAr
                    ? 'فحص صيغة الأكواد'
                    : isFr
                    ? 'Vérification syntaxique'
                    : 'Syntax Validator'}
                </span>
              </span>
              <span
                className={`text-[11px] font-semibold ${
                  parsed.issues.length === 0
                    ? isDark
                      ? 'text-emerald-400'
                      : 'text-emerald-700'
                    : parsed.isValidSyntax
                    ? isDark
                      ? 'text-amber-300'
                      : 'text-amber-700'
                    : isDark
                    ? 'text-rose-400'
                    : 'text-rose-700'
                }`}
              >
                {parsed.issues.length === 0
                  ? isAr
                    ? 'صيغة مؤكدة ونظيفة'
                    : isFr
                    ? 'Syntaxe valide'
                    : 'Confirmed syntax'
                  : parsed.isValidSyntax
                  ? isAr
                    ? `${parsed.issues.length} تنبيه`
                    : `${parsed.issues.length} warning(s)`
                  : isAr
                  ? 'يوجد خطأ صيغة'
                  : 'Syntax error'}
              </span>
            </div>

            {parsed.issues.length === 0 ? (
              <p className={`text-xs leading-relaxed ${mutedCls}`}>
                {isAr
                  ? 'جميع أكواد الألوان والتنسيق المستخدمة بصيغة قياسية ([RRGGBB] / [b] / [i] / [c]).'
                  : isFr
                  ? 'Tous les codes utilisés suivent la syntaxe standard ([RRGGBB] / [b] / [i] / [c]).'
                  : 'All tags follow standard 6-digit hex and basic formatting syntax.'}
              </p>
            ) : (
              <ul className="space-y-2 text-xs">
                {parsed.issues.map((issue, idx) => (
                  <li
                    key={`${issue.token}-${idx}`}
                    className={`rounded-lg border p-2.5 leading-relaxed ${
                      issue.severity === 'error'
                        ? isDark
                          ? 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                          : 'border-rose-200 bg-rose-50 text-rose-900'
                        : isDark
                        ? 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                        : 'border-amber-200 bg-amber-50 text-amber-900'
                    }`}
                  >
                    <span className="font-mono font-bold me-1.5">{issue.token}</span>
                    {issue.message[lang]}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Colorful Free Fire Bio Templates */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="space-y-0.5">
            <h3 className="font-display text-base font-bold">
              {isAr
                ? 'قوالب بايو ملوّنة لـ Free Fire'
                : isFr
                ? 'Modèles de bios colorées Free Fire'
                : 'Colorful Free Fire Bio Templates'}
            </h3>
            <p className={`text-[11px] ${mutedCls}`}>
              {isAr
                ? 'اختر أي قالب ملوّن لتعديله داخل المحرر أو نسخه مباشرةً إلى اللعبة.'
                : isFr
                ? 'Choisissez un modèle coloré pour le modifier dans l’éditeur ou le copier directement.'
                : 'Pick any colorful template to customize in the editor or copy directly.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`text-xs ${mutedCls}`}>
              {colorTemplates.length}{' '}
              {isAr ? 'قالب' : isFr ? 'modèles' : 'templates'}
            </span>
            <button
              type="button"
              disabled={externalBios.loading || externalBios.refreshing}
              onClick={() => void externalBios.refresh(true)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50 ${toolBtnCls}`}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  externalBios.refreshing ? 'animate-spin' : ''
                }`}
              />
              <span>{isAr ? 'تحديث' : isFr ? 'Actualiser' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {externalBios.loading ? (
          <div
            className={`rounded-2xl border p-8 flex items-center justify-center gap-2.5 text-xs sm:text-sm ${surfaceCls}`}
          >
            <Loader2 className="h-4 w-4 animate-spin text-[#00E5FF]" />
            <span>
              {isAr
                ? 'جاري تحميل قوالب البايو الملوّنة...'
                : isFr
                ? 'Chargement des modèles colorés...'
                : 'Loading colorful bio templates...'}
            </span>
          </div>
        ) : externalBios.error && colorTemplates.length === 0 ? (
          <div
            className={`rounded-2xl border p-6 text-center space-y-3 ${
              isDark
                ? 'border-rose-500/35 bg-rose-500/10 text-rose-200'
                : 'border-rose-200 bg-rose-50 text-rose-900'
            }`}
          >
            <AlertTriangle className="h-6 w-6 mx-auto text-rose-500" />
            <p className="text-xs sm:text-sm font-semibold">
              {isAr
                ? 'تعذّر تحميل القوالب الملوّنة حالياً.'
                : isFr
                ? 'Impossible de charger les modèles colorés pour le moment.'
                : 'Unable to load colorful templates right now.'}
            </p>
            <button
              type="button"
              onClick={() => void externalBios.refresh(true)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-bold cursor-pointer ${toolBtnCls}`}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{isAr ? 'إعادة المحاولة' : isFr ? 'Réessayer' : 'Retry'}</span>
            </button>
          </div>
        ) : colorTemplates.length === 0 ? (
          <div className={`rounded-2xl border border-dashed p-8 text-center text-xs sm:text-sm ${surfaceCls}`}>
            {isAr
              ? 'لا توجد قوالب ملوّنة متاحة حالياً.'
              : isFr
              ? 'Aucun modèle coloré disponible actuellement.'
              : 'No colorful templates available right now.'}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {(showAllTemplates ? colorTemplates : colorTemplates.slice(0, 18)).map((tpl) => {
              const rawCode = tpl.colorCode || '';
              const p = parseFreeFireColorBio(rawCode);
              const rtl = containsArabicScript(p.plainText);
              return (
                <article
                  key={tpl.id}
                  className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                    isDark
                      ? 'bg-[#0E1326] border-white/10 hover:border-[#00E5FF]/45'
                      : 'bg-white border-slate-200 hover:border-sky-400 shadow-sm'
                  }`}
                >
                  <div className="space-y-2.5 min-w-0">
                    <div className={`text-[11px] flex items-center justify-between gap-2 ${mutedCls}`}>
                      <span className="font-semibold truncate">{tpl.title}</span>
                    </div>
                    <div
                      dir={rtl ? 'rtl' : 'ltr'}
                      className={`rounded-lg px-3 py-2.5 text-sm leading-relaxed break-words whitespace-pre-line ${
                        isDark ? 'bg-[#080B16]' : 'bg-slate-900 text-white'
                      }`}
                    >
                      {p.segments.map((seg, i) => (
                        <span
                          key={i}
                          style={{
                            color: seg.color || '#F8FAFC',
                            fontWeight: seg.bold ? 800 : 500,
                          }}
                        >
                          {seg.text}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className={`pt-2.5 border-t flex items-center justify-between gap-2 ${dividerCls}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setBioCode(rawCode);
                        textareaRef.current?.focus();
                        textareaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }}
                      className={`text-xs font-bold cursor-pointer hover:underline underline-offset-2 ${
                        isDark ? 'text-[#00E5FF]' : 'text-sky-700'
                      }`}
                    >
                      {isAr ? 'تعديل في المحرر' : isFr ? 'Modifier' : 'Edit template'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void copyTextSafely(rawCode).then((r) => {
                          setCopyFeedback({
                            type: r.ok ? 'success' : 'error',
                            message: r.ok
                              ? isAr
                                ? `تم نسخ قالب "${tpl.title}".`
                                : `Copied "${tpl.title}".`
                              : isAr
                              ? 'تعذّر النسخ تلقائياً.'
                              : 'Copy failed.',
                          });
                          window.setTimeout(() => setCopyFeedback(null), 2600);
                        });
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 min-h-[34px] text-xs font-bold cursor-pointer ${toolBtnCls}`}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>{isAr ? 'نسخ' : isFr ? 'Copier' : 'Copy'}</span>
                    </button>
                  </div>
                </article>
              );
            })}
            </div>
            {colorTemplates.length > 18 && (
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={() => setShowAllTemplates((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold cursor-pointer ${toolBtnCls}`}
                >
                  {showAllTemplates
                    ? isAr
                      ? 'عرض أقل'
                      : isFr
                      ? 'Voir moins'
                      : 'Show fewer'
                    : isAr
                    ? `عرض جميع القوالب (${colorTemplates.length})`
                    : isFr
                    ? `Voir tous les modèles (${colorTemplates.length})`
                    : `Show all templates (${colorTemplates.length})`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
