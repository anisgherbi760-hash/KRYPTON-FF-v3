/**
 * KRYPTON STUDIO – Name & Bio Generator
 * Pure local library: zero external APIs, zero login, zero points required.
 * Includes:
 *   1. Unicode Name Generator engine (Arabic-safe + English styled alphabets, frames, deduplication)
 *   2. Free Fire Colorful Bio syntax parser, validator & curated templates
 *   3. Curated Professional Bio Library (AR / EN across pro, clan, luxury, short, esports)
 */

export type StudioLang = 'ar' | 'en' | 'fr';

export type NameStyleCategory =
  | 'all'
  | 'luxury'
  | 'horror'
  | 'legendary'
  | 'pro'
  | 'clan'
  | 'esports';

export type NameScriptMode = 'auto' | 'en' | 'ar';

export interface NameFramePattern {
  id: string;
  category: Exclude<NameStyleCategory, 'all'>;
  prefix: string;
  suffix: string;
  label: { ar: string; en: string; fr: string };
  scripts: ('en' | 'ar')[];
  /** Hint on whether the frame relies on widely supported glyphs vs stylized symbols */
  glyphTier: 'safe' | 'stylized';
}

export interface GeneratedNameResult {
  id: string;
  value: string;
  category: Exclude<NameStyleCategory, 'all'>;
  styleLabel: string;
  fontLabel: string;
  charCount: number;
  utf16Length: number;
  compatibility: UnicodeCompatibilityReport;
  isArabic: boolean;
}

export interface UnicodeCompatibilityReport {
  level: 'high' | 'medium' | 'low';
  label: { ar: string; en: string; fr: string };
  note: { ar: string; en: string; fr: string };
  hasExtendedSymbols: boolean;
  hasCombiningMarks: boolean;
  hasMathematicalAlpha: boolean;
}

// ---------------------------------------------------------------------------
// 1. VERIFIED UNICODE ALPHABET MAPS (ENGLISH / LATIN + DIGITS)
// ---------------------------------------------------------------------------

interface FontTransformDef {
  id: string;
  label: { ar: string; en: string; fr: string };
  categories: Exclude<NameStyleCategory, 'all'>[];
  /** Applied to Latin letters/digits only */
  transform: (text: string) => string;
  /** Whether it uses BMP/SMP math symbols that occasionally vary on older devices */
  glyphTier: 'safe' | 'stylized';
}

const ASCII_UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const ASCII_LOWER = 'abcdefghijklmnopqrstuvwxyz';
const ASCII_DIGIT = '0123456789';

function buildCharMap(upperTarget: string[], lowerTarget: string[], digitTarget?: string[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (let i = 0; i < 26; i++) {
    if (upperTarget[i]) map[ASCII_UPPER[i]] = upperTarget[i];
    if (lowerTarget[i]) map[ASCII_LOWER[i]] = lowerTarget[i];
  }
  if (digitTarget) {
    for (let i = 0; i < 10; i++) {
      if (digitTarget[i]) map[ASCII_DIGIT[i]] = digitTarget[i];
    }
  }
  return map;
}

function fromCodePointRange(start: number, count: number): string[] {
  return Array.from({ length: count }, (_, i) => String.fromCodePoint(start + i));
}

function applyMap(input: string, map: Record<string, string>): string {
  let out = '';
  for (const ch of input) {
    out += map[ch] ?? ch;
  }
  return out;
}

const BOLD_SERIF_MAP = buildCharMap(
  fromCodePointRange(0x1d400, 26),
  fromCodePointRange(0x1d41a, 26),
  fromCodePointRange(0x1d7ce, 10)
);

const BOLD_ITALIC_MAP = buildCharMap(
  fromCodePointRange(0x1d468, 26),
  fromCodePointRange(0x1d482, 26)
);

const SANS_BOLD_MAP = buildCharMap(
  fromCodePointRange(0x1d5d4, 26),
  fromCodePointRange(0x1d5ee, 26),
  fromCodePointRange(0x1d7ec, 10)
);

const SANS_BOLD_ITALIC_MAP = buildCharMap(
  fromCodePointRange(0x1d63c, 26),
  fromCodePointRange(0x1d656, 26)
);

const MONO_MAP = buildCharMap(
  fromCodePointRange(0x1d670, 26),
  fromCodePointRange(0x1d68a, 26),
  fromCodePointRange(0x1d7f6, 10)
);

// Verified script map (includes BMP exceptions so no missing characters)
const BOLD_SCRIPT_UPPER = fromCodePointRange(0x1d4d0, 26);
const BOLD_SCRIPT_LOWER = fromCodePointRange(0x1d4ea, 26);
const BOLD_SCRIPT_MAP = buildCharMap(BOLD_SCRIPT_UPPER, BOLD_SCRIPT_LOWER);

// Verified Fraktur / Gothic with exact Unicode BMP exceptions
const FRAKTUR_UPPER = [
  '𝔄', '𝔅', 'ℭ', '𝔇', '𝔈', '𝔉', '𝔊', 'ℌ', 'ℑ', '𝔍', '𝔎', '𝔏', '𝔐',
  '𝔑', '𝔒', '𝔓', '𝔔', 'ℜ', '𝔖', '𝔗', '𝔘', '𝔙', '𝔚', '𝔛', '𝔜', 'ℨ',
];
const FRAKTUR_LOWER = fromCodePointRange(0x1d51e, 26);
const FRAKTUR_MAP = buildCharMap(FRAKTUR_UPPER, FRAKTUR_LOWER);

const BOLD_FRAKTUR_MAP = buildCharMap(
  fromCodePointRange(0x1d56c, 26),
  fromCodePointRange(0x1d586, 26)
);

// Double-Struck with exact Unicode BMP exceptions (C, H, N, P, Q, R, Z)
const DOUBLE_STRUCK_UPPER = [
  '𝔸', '𝔹', 'ℂ', '𝔻', '𝔼', '𝔽', '𝔾', 'ℍ', '𝕀', '𝕁', '𝕂', '𝕃', '𝕄',
  'ℕ', '𝕆', 'ℙ', 'ℚ', 'ℝ', '𝕊', '𝕋', '𝕌', '𝕍', '𝕎', '𝕏', '𝕐', 'ℤ',
];
const DOUBLE_STRUCK_LOWER = fromCodePointRange(0x1d552, 26);
const DOUBLE_STRUCK_MAP = buildCharMap(
  DOUBLE_STRUCK_UPPER,
  DOUBLE_STRUCK_LOWER,
  fromCodePointRange(0x1d7d8, 10)
);

const SMALL_CAPS_MAP = buildCharMap(
  ['ᴀ', 'ʙ', 'ᴄ', 'ᴅ', 'ᴇ', 'ꜰ', 'ɢ', 'ʜ', 'ɪ', 'ᴊ', 'ᴋ', 'ʟ', 'ᴍ', 'ɴ', 'ᴏ', 'ᴘ', 'ǫ', 'ʀ', 'ꜱ', 'ᴛ', 'ᴜ', 'ᴠ', 'ᴡ', 'x', 'ʏ', 'ᴢ'],
  ['ᴀ', 'ʙ', 'ᴄ', 'ᴅ', 'ᴇ', 'ꜰ', 'ɢ', 'ʜ', 'ɪ', 'ᴊ', 'ᴋ', 'ʟ', 'ᴍ', 'ɴ', 'ᴏ', 'ᴘ', 'ǫ', 'ʀ', 'ꜱ', 'ᴛ', 'ᴜ', 'ᴠ', 'ᴡ', 'x', 'ʏ', 'ᴢ']
);

const FULLWIDTH_MAP = buildCharMap(
  fromCodePointRange(0xff21, 26),
  fromCodePointRange(0xff41, 26),
  fromCodePointRange(0xff10, 10)
);

const CIRCLED_MAP = buildCharMap(
  fromCodePointRange(0x24b6, 26),
  fromCodePointRange(0x24d0, 26),
  ['⓪', '①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨']
);

const DARK_CIRCLED_MAP = buildCharMap(
  fromCodePointRange(0x1f150, 26),
  fromCodePointRange(0x1f150, 26),
  ['⓿', '❶', '❷', '❸', '❹', '❺', '❻', '❼', '❽', '❾']
);

const SQUARED_MAP = buildCharMap(
  fromCodePointRange(0x1f130, 26),
  fromCodePointRange(0x1f130, 26)
);

const SUPERSCRIPT_LIKE_MAP: Record<string, string> = {
  A: 'ᴬ', B: 'ᴮ', C: 'ᶜ', D: 'ᴰ', E: 'ᴱ', F: 'ᶠ', G: 'ᴳ', H: 'ᴴ', I: 'ᴵ', J: 'ᴶ',
  K: 'ᴷ', L: 'ᴸ', M: 'ᴹ', N: 'ᴺ', O: 'ᴼ', P: 'ᴾ', Q: 'Q', R: 'ᴿ', S: 'ˢ', T: 'ᵀ',
  U: 'ᵁ', V: 'ⱽ', W: 'ᵂ', X: 'ˣ', Y: 'ʸ', Z: 'ᶻ',
  a: 'ᵃ', b: 'ᵇ', c: 'ᶜ', d: 'ᵈ', e: 'ᵉ', f: 'ᶠ', g: 'ᵍ', h: 'ʰ', i: 'ⁱ', j: 'ʲ',
  k: 'ᵏ', l: 'ˡ', m: 'ᵐ', n: 'ⁿ', o: 'ᵒ', p: 'ᵖ', q: 'q', r: 'ʳ', s: 'ˢ', t: 'ᵗ',
  u: 'ᵘ', v: 'ᵛ', w: 'ʷ', x: 'ˣ', y: 'ʸ', z: 'ᶻ',
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
};

const GAMING_LEET_MAP: Record<string, string> = {
  A: 'Λ', a: 'λ', B: 'Ɓ', b: 'в', C: '¢', c: 'ς', D: 'Ð', d: 'ɗ', E: 'Ξ', e: 'ε',
  F: 'Ƒ', f: 'ƒ', G: 'Ǥ', g: 'ğ', H: 'Ħ', h: 'н', I: 'Ɨ', i: 'ι', J: 'Ɉ', j: 'נ',
  K: 'Ҝ', k: 'к', L: 'Ł', l: 'ℓ', M: '爪', m: 'м', N: 'И', n: 'η', O: 'Ø', o: 'σ',
  P: 'Ƥ', p: 'ρ', Q: 'Q', q: 'φ', R: '尺', r: 'я', S: 'Ƨ', s: 'ѕ', T: 'Ŧ', t: 'т',
  U: 'Ц', u: 'υ', V: 'V', v: 'ν', W: 'Ш', w: 'ω', X: 'Ж', x: 'χ', Y: 'Ұ', y: 'ч',
  Z: '乙', z: 'ž',
};

const ROYAL_LATIN_MAP: Record<string, string> = {
  A: 'Ắ', a: 'ą', B: 'Ḅ', b: 'ḅ', C: 'Ƈ', c: 'ƈ', D: 'Đ', d: 'đ', E: 'Ē', e: 'ē',
  F: '₣', f: 'ƒ', G: 'Ğ', g: 'ğ', H: 'Ḩ', h: 'ḩ', I: 'Ī', i: 'ī', J: 'Ĵ', j: 'ĵ',
  K: 'Ķ', k: 'ķ', L: 'Ŀ', l: 'ŀ', M: 'Ṃ', m: 'ṃ', N: 'Ň', n: 'ň', O: 'Ō', o: 'ō',
  P: 'Ṗ', p: 'ṗ', Q: 'Q', q: 'q', R: 'Ř', r: 'ř', S: 'Ş', s: 'ş', T: 'Ţ', t: 'ţ',
  U: 'Ū', u: 'ū', V: 'Ṿ', v: 'ṿ', W: 'Ŵ', w: 'ŵ', X: 'Ẋ', x: 'ẋ', Y: 'Ȳ', y: 'ȳ',
  Z: 'Ž', z: 'ž',
};

export const LATIN_FONT_STYLES: FontTransformDef[] = [
  {
    id: 'small_caps',
    label: { ar: 'أحرف صغيرة فخمة', en: 'Small Caps', fr: 'Petites capitales' },
    categories: ['pro', 'esports', 'clan', 'luxury'],
    transform: (t) => applyMap(t, SMALL_CAPS_MAP),
    glyphTier: 'safe',
  },
  {
    id: 'sans_bold',
    label: { ar: 'عريض عصري', en: 'Sans Bold', fr: 'Gras moderne' },
    categories: ['pro', 'esports', 'clan'],
    transform: (t) => applyMap(t, SANS_BOLD_MAP),
    glyphTier: 'safe',
  },
  {
    id: 'sans_bold_italic',
    label: { ar: 'مائل عريض احترافي', en: 'Bold Italic', fr: 'Gras italique' },
    categories: ['pro', 'esports', 'legendary'],
    transform: (t) => applyMap(t, SANS_BOLD_ITALIC_MAP),
    glyphTier: 'safe',
  },
  {
    id: 'bold_serif',
    label: { ar: 'كلاسيكي فخم', en: 'Bold Serif', fr: 'Serif gras' },
    categories: ['luxury', 'clan', 'legendary'],
    transform: (t) => applyMap(t, BOLD_SERIF_MAP),
    glyphTier: 'safe',
  },
  {
    id: 'bold_italic',
    label: { ar: 'إيطالي ملكي', en: 'Royal Italic', fr: 'Italique royal' },
    categories: ['luxury', 'legendary'],
    transform: (t) => applyMap(t, BOLD_ITALIC_MAP),
    glyphTier: 'safe',
  },
  {
    id: 'bold_script',
    label: { ar: 'خط توقيع فخم', en: 'Bold Script', fr: 'Cursive grasse' },
    categories: ['luxury', 'legendary'],
    transform: (t) => applyMap(t, BOLD_SCRIPT_MAP),
    glyphTier: 'stylized',
  },
  {
    id: 'fraktur',
    label: { ar: 'قوطي مرعب', en: 'Gothic Fraktur', fr: 'Gothique' },
    categories: ['horror', 'legendary'],
    transform: (t) => applyMap(t, FRAKTUR_MAP),
    glyphTier: 'stylized',
  },
  {
    id: 'bold_fraktur',
    label: { ar: 'قوطي داكن ثقيل', en: 'Dark Gothic', fr: 'Gothique sombre' },
    categories: ['horror', 'legendary'],
    transform: (t) => applyMap(t, BOLD_FRAKTUR_MAP),
    glyphTier: 'stylized',
  },
  {
    id: 'double_struck',
    label: { ar: 'خط مزدوج نادر', en: 'Double Struck', fr: 'Double trait' },
    categories: ['luxury', 'clan', 'legendary'],
    transform: (t) => applyMap(t, DOUBLE_STRUCK_MAP),
    glyphTier: 'stylized',
  },
  {
    id: 'monospace',
    label: { ar: 'Esports أحادي', en: 'Mono Tactical', fr: 'Monospace' },
    categories: ['esports', 'pro', 'clan'],
    transform: (t) => applyMap(t, MONO_MAP),
    glyphTier: 'safe',
  },
  {
    id: 'fullwidth',
    label: { ar: 'متباعد أنيق', en: 'Wide Aesthetic', fr: 'Chasse large' },
    categories: ['esports', 'pro', 'luxury'],
    transform: (t) => applyMap(t, FULLWIDTH_MAP),
    glyphTier: 'safe',
  },
  {
    id: 'spaced_upper',
    label: { ar: 'كابيتال متباعد', en: 'Spaced Caps', fr: 'Capitales espacées' },
    categories: ['esports', 'pro', 'clan'],
    transform: (t) => t.toUpperCase().split('').join(' '),
    glyphTier: 'safe',
  },
  {
    id: 'dotted_pro',
    label: { ar: 'مفصول بنقاط', en: 'Dot Tactical', fr: 'Points tactiques' },
    categories: ['esports', 'pro', 'clan'],
    transform: (t) => t.toUpperCase().replace(/\s+/g, ' ').split('').join('·').replace(/· ·/g, ' '),
    glyphTier: 'safe',
  },
  {
    id: 'circled',
    label: { ar: 'داخل دوائر', en: 'Circled', fr: 'Cerclé' },
    categories: ['pro', 'clan'],
    transform: (t) => applyMap(t, CIRCLED_MAP),
    glyphTier: 'stylized',
  },
  {
    id: 'dark_circled',
    label: { ar: 'دوائر داكنة', en: 'Solid Circled', fr: 'Cercles pleins' },
    categories: ['horror', 'clan'],
    transform: (t) => applyMap(t, DARK_CIRCLED_MAP),
    glyphTier: 'stylized',
  },
  {
    id: 'squared',
    label: { ar: 'داخل مربعات', en: 'Squared', fr: 'Encadré' },
    categories: ['esports', 'clan'],
    transform: (t) => applyMap(t, SQUARED_MAP),
    glyphTier: 'stylized',
  },
  {
    id: 'gaming_stylized',
    label: { ar: 'رموز حروب وغيمرز', en: 'Cyber Blade', fr: 'Cyber lame' },
    categories: ['horror', 'legendary', 'esports'],
    transform: (t) => applyMap(t, GAMING_LEET_MAP),
    glyphTier: 'stylized',
  },
  {
    id: 'royal_accent',
    label: { ar: 'ملكي مزخرف', en: 'Royal Accent', fr: 'Accent royal' },
    categories: ['luxury', 'legendary'],
    transform: (t) => applyMap(t, ROYAL_LATIN_MAP),
    glyphTier: 'stylized',
  },
  {
    id: 'mini_caps',
    label: { ar: 'مصغّر مرتفع', en: 'Mini Sky', fr: 'Mini exposant' },
    categories: ['pro', 'esports'],
    transform: (t) => applyMap(t, SUPERSCRIPT_LIKE_MAP),
    glyphTier: 'stylized',
  },
];

// ---------------------------------------------------------------------------
// 2. ARABIC-SAFE ORNAMENTATION TRANSFORMS
//    IMPORTANT: Never replace Arabic cursive letters with disconnected forms
//    or random Latin combining marks that break RTL joining.
// ---------------------------------------------------------------------------

/** Arabic letters that legally connect to the NEXT letter on the left */
const ARABIC_CONNECTING_LETTERS = new Set([
  'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ',
  'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'ي', 'ئ',
]);

function stretchArabicWithKashida(input: string, repeatCount = 1, maxStretches = 3): string {
  const kashida = 'ـ'.repeat(repeatCount);
  const chars = Array.from(input);
  let stretches = 0;
  let result = '';
  for (let i = 0; i < chars.length; i++) {
    const cur = chars[i];
    const next = chars[i + 1];
    result += cur;
    if (
      stretches < maxStretches &&
      ARABIC_CONNECTING_LETTERS.has(cur) &&
      next &&
      /[\u0621-\u064A]/.test(next)
    ) {
      result += kashida;
      stretches += 1;
    }
  }
  return result;
}

function addSelectiveTashkeel(
  input: string,
  pattern: 'fatha' | 'sukun' | 'royal'
): string {
  const marks =
    pattern === 'fatha'
      ? ['َ', 'ْ', 'ِ', 'ُ']
      : pattern === 'sukun'
      ? ['ْ', 'ّ', 'ٰ']
      : ['ٌ', 'ٍ', 'ٰ', 'َ', 'ْ'];
  const chars = Array.from(input);
  let out = '';
  let idx = 0;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    out += ch;
    const isArabicLetter = /[\u0621-\u064A]/.test(ch);
    const nextIsMark = chars[i + 1] && /[\u064B-\u065F\u0670]/.test(chars[i + 1]);
    if (isArabicLetter && !nextIsMark && ch !== 'ا' && ch !== 'ى' && ch !== 'و' && ch !== 'ي') {
      if (idx % 2 === 0) {
        out += marks[idx % marks.length];
      }
      idx += 1;
    }
  }
  return out;
}

interface ArabicTransformDef {
  id: string;
  label: { ar: string; en: string; fr: string };
  categories: Exclude<NameStyleCategory, 'all'>[];
  transform: (text: string) => string;
  glyphTier: 'safe' | 'stylized';
}

export const ARABIC_FONT_STYLES: ArabicTransformDef[] = [
  {
    id: 'ar_clean',
    label: { ar: 'عربي نقي واضح', en: 'Clean Arabic', fr: 'Arabe net' },
    categories: ['pro', 'esports', 'clan', 'luxury', 'horror', 'legendary'],
    transform: (t) => t,
    glyphTier: 'safe',
  },
  {
    id: 'ar_kashida_soft',
    label: { ar: 'تطويل كشيدة أنيق', en: 'Soft Kashida', fr: 'Kashida doux' },
    categories: ['luxury', 'legendary', 'clan'],
    transform: (t) => stretchArabicWithKashida(t, 1, 3),
    glyphTier: 'safe',
  },
  {
    id: 'ar_kashida_royal',
    label: { ar: 'تطويل ملكي ممتد', en: 'Royal Kashida', fr: 'Kashida royal' },
    categories: ['luxury', 'legendary'],
    transform: (t) => stretchArabicWithKashida(t, 2, 2),
    glyphTier: 'safe',
  },
  {
    id: 'ar_tashkeel_fatha',
    label: { ar: 'تشكيل كلاسيكي متوازن', en: 'Classic Diacritics', fr: 'Diacritiques classiques' },
    categories: ['luxury', 'legendary', 'pro'],
    transform: (t) => addSelectiveTashkeel(t, 'fatha'),
    glyphTier: 'stylized',
  },
  {
    id: 'ar_tashkeel_dark',
    label: { ar: 'تشكيل حاد ومخيف', en: 'Dark Diacritics', fr: 'Diacritiques sombres' },
    categories: ['horror', 'legendary'],
    transform: (t) => addSelectiveTashkeel(t, 'sukun'),
    glyphTier: 'stylized',
  },
  {
    id: 'ar_kashida_tashkeel',
    label: { ar: 'كشيدة مع تشكيل فخم', en: 'Kashida + Marks', fr: 'Kashida + accents' },
    categories: ['luxury', 'legendary', 'clan'],
    transform: (t) => addSelectiveTashkeel(stretchArabicWithKashida(t, 1, 2), 'royal'),
    glyphTier: 'stylized',
  },
  {
    id: 'ar_dotted_spacer',
    label: { ar: 'فصل إيقاعي بين الكلمات', en: 'Word Separator', fr: 'Séparateur stylé' },
    categories: ['esports', 'clan', 'pro'],
    transform: (t) => t.replace(/\s+/g, '・'),
    glyphTier: 'safe',
  },
];

// ---------------------------------------------------------------------------
// 3. CURATED UNIQUE SYMBOL FRAMES BY STYLE CATEGORY
// ---------------------------------------------------------------------------

export const NAME_FRAMES: NameFramePattern[] = [
  // LUXURY (فخم)
  { id: 'lux-1', category: 'luxury', prefix: '꧁', suffix: '꧂', label: { ar: 'إطار تاج فخم', en: 'Royal Wings', fr: 'Ailes royales' }, scripts: ['en', 'ar'], glyphTier: 'stylized' },
  { id: 'lux-2', category: 'luxury', prefix: '♛ ', suffix: ' ♛', label: { ar: 'تاج مزدوج', en: 'Double Crown', fr: 'Double couronne' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'lux-3', category: 'luxury', prefix: '♔『', suffix: '』♔', label: { ar: 'قوس ملكي', en: 'Monarch Bracket', fr: 'Crochet monarque' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'lux-4', category: 'luxury', prefix: '✦ ', suffix: ' ✦', label: { ar: 'بريق ناعم', en: 'Twin Spark', fr: 'Éclat double' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'lux-5', category: 'luxury', prefix: '༺ ', suffix: ' ༻', label: { ar: 'زخرفة أرستقراطية', en: 'Imperial Crest', fr: 'Blason impérial' }, scripts: ['en', 'ar'], glyphTier: 'stylized' },
  { id: 'lux-6', category: 'luxury', prefix: '◈ ', suffix: ' ◈', label: { ar: 'ماس مصقول', en: 'Diamond Cut', fr: 'Taille diamant' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'lux-7', category: 'luxury', prefix: '╰☆ ', suffix: ' ☆╮', label: { ar: 'قوس النجم', en: 'Star Arc', fr: 'Arc étoilé' }, scripts: ['en', 'ar'], glyphTier: 'stylized' },
  { id: 'lux-8', category: 'luxury', prefix: '۝ ', suffix: ' ۝', label: { ar: 'زخرفة عربية ملكية', en: 'Heritage Mark', fr: 'Emblème classique' }, scripts: ['ar'], glyphTier: 'stylized' },

  // HORROR / DARK (مرعب)
  { id: 'hor-1', category: 'horror', prefix: '† ', suffix: ' †', label: { ar: 'شفرة الظلام', en: 'Dark Blade', fr: 'Lame sombre' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'hor-2', category: 'horror', prefix: '☠ ', suffix: ' ☠', label: { ar: 'جمجمة مزدوجة', en: 'Skull Crest', fr: 'Emblème crâne' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'hor-3', category: 'horror', prefix: '◥ ', suffix: ' ◤', label: { ar: 'أنياب حادة', en: 'Shadow Fangs', fr: 'Crocs de l’ombre' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'hor-4', category: 'horror', prefix: '乂 ', suffix: ' 乂', label: { ar: 'نصل مزدوج', en: 'Cross Blades', fr: 'Lames croisées' }, scripts: ['en', 'ar'], glyphTier: 'stylized' },
  { id: 'hor-5', category: 'horror', prefix: '×͜× ', suffix: ' ×͜×', label: { ar: 'نظرة الرعب', en: 'Grim Stare', fr: 'Regard sombre' }, scripts: ['en', 'ar'], glyphTier: 'stylized' },
  { id: 'hor-6', category: 'horror', prefix: '彡 ', suffix: ' 彡', label: { ar: 'مخالب الظل', en: 'Ghost Claws', fr: 'Griffes fantôme' }, scripts: ['en', 'ar'], glyphTier: 'stylized' },
  { id: 'hor-7', category: 'horror', prefix: '▼ ', suffix: ' ▼', label: { ar: 'سهم داكن', en: 'Dark Fang', fr: 'Pointe noire' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'hor-8', category: 'horror', prefix: '『☠』', suffix: '', label: { ar: 'وسم الجحيم', en: 'Reaper Tag', fr: 'Tag faucheur' }, scripts: ['en', 'ar'], glyphTier: 'safe' },

  // LEGENDARY (أسطوري)
  { id: 'leg-1', category: 'legendary', prefix: '亗 ', suffix: ' 亗', label: { ar: 'ختم الأسطورة', en: 'Legend Seal', fr: 'Sceau légende' }, scripts: ['en', 'ar'], glyphTier: 'stylized' },
  { id: 'leg-2', category: 'legendary', prefix: 'メ ', suffix: ' メ', label: { ar: 'نجم الساموراي', en: 'Samurai Mark', fr: 'Marque samouraï' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'leg-3', category: 'legendary', prefix: '⚡ ', suffix: ' ⚡', label: { ar: 'صاعقة أسطورية', en: 'Storm Bolt', fr: 'Éclair' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'leg-4', category: 'legendary', prefix: '꧁༒ ', suffix: ' ༒꧂', label: { ar: 'إطار الزعيم', en: 'Emperor Frame', fr: 'Cadre empereur' }, scripts: ['en', 'ar'], glyphTier: 'stylized' },
  { id: 'leg-5', category: 'legendary', prefix: '★彡 ', suffix: ' 彡★', label: { ar: 'نجم الذروة', en: 'Apex Star', fr: 'Étoile apex' }, scripts: ['en', 'ar'], glyphTier: 'stylized' },
  { id: 'leg-6', category: 'legendary', prefix: '父 ', suffix: ' 父', label: { ar: 'سيد الساحة', en: 'Arena Master', fr: 'Maître arène' }, scripts: ['en', 'ar'], glyphTier: 'stylized' },
  { id: 'leg-7', category: 'legendary', prefix: '〆 ', suffix: ' 〆', label: { ar: 'توقيع محارب', en: 'Warrior Seal', fr: 'Sceau guerrier' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'leg-8', category: 'legendary', prefix: 'ム ', suffix: ' ム', label: { ar: 'رمز الشبح', en: 'Phantom Glyph', fr: 'Glyphe fantôme' }, scripts: ['en', 'ar'], glyphTier: 'stylized' },

  // PRO (احترافي)
  { id: 'pro-1', category: 'pro', prefix: '', suffix: ' ツ', label: { ar: 'توقيع نظيف', en: 'Clean Signature', fr: 'Signature nette' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'pro-2', category: 'pro', prefix: '• ', suffix: ' •', label: { ar: 'توازن نقطي', en: 'Minimal Dots', fr: 'Points minimalistes' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'pro-3', category: 'pro', prefix: '『', suffix: '』', label: { ar: 'قوس ياباني نظيف', en: 'Clean Brackets', fr: 'Crochets propres' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'pro-4', category: 'pro', prefix: '乡 ', suffix: ' 乡', label: { ar: 'شارة لاعب متمرس', en: 'Veteran Mark', fr: 'Marque vétéran' }, scripts: ['en', 'ar'], glyphTier: 'stylized' },
  { id: 'pro-5', category: 'pro', prefix: '么 ', suffix: ' 么', label: { ar: 'رمز هادئ', en: 'Sleek Edge', fr: 'Bord sobre' }, scripts: ['en', 'ar'], glyphTier: 'stylized' },
  { id: 'pro-6', category: 'pro', prefix: '「', suffix: '」', label: { ar: 'قوس دقيق', en: 'Corner Quotes', fr: 'Guillemets angle' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'pro-7', category: 'pro', prefix: '•°', suffix: '°•', label: { ar: 'لمسة ناعمة', en: 'Halo Dot', fr: 'Halo discret' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'pro-8', category: 'pro', prefix: '々', suffix: '', label: { ar: 'بادئة برو', en: 'Pro Prefix', fr: 'Préfixe pro' }, scripts: ['en', 'ar'], glyphTier: 'stylized' },

  // CLAN (كلانات)
  { id: 'cln-1', category: 'clan', prefix: '【', suffix: '】', label: { ar: 'وسم كلان بارز', en: 'Heavy Clan Frame', fr: 'Cadre clan' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'cln-2', category: 'clan', prefix: '〔', suffix: '〕', label: { ar: 'إطار فريق مرتب', en: 'Squad Frame', fr: 'Cadre escouade' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'cln-3', category: 'clan', prefix: '〖', suffix: '〗', label: { ar: 'شارة كتيبة', en: 'Guild Crest', fr: 'Blason guilde' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'cln-4', category: 'clan', prefix: '々 ', suffix: ' 々', label: { ar: 'وسم مزدوج للكلان', en: 'Twin Clan Mark', fr: 'Double marque clan' }, scripts: ['en', 'ar'], glyphTier: 'stylized' },
  { id: 'cln-5', category: 'clan', prefix: '丹 ', suffix: ' 丹', label: { ar: 'ختم أخوّة', en: 'Brotherhood Tag', fr: 'Tag confrérie' }, scripts: ['en', 'ar'], glyphTier: 'stylized' },
  { id: 'cln-6', category: 'clan', prefix: '《', suffix: '》', label: { ar: 'أقواس قيادة', en: 'Leader Arrows', fr: 'Flèches chef' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'cln-7', category: 'clan', prefix: '⟮', suffix: '⟯', label: { ar: 'قوس تكتيكي', en: 'Tactical Arc', fr: 'Arc tactique' }, scripts: ['en', 'ar'], glyphTier: 'stylized' },

  // ESPORTS (بطولات)
  { id: 'esp-1', category: 'esports', prefix: 'V° ', suffix: '', label: { ar: 'طراز بطولات عالمية', en: 'Esports Prefix', fr: 'Préfixe esports' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'esp-2', category: 'esports', prefix: '× ', suffix: ' ×', label: { ar: 'علامة تقاطع', en: 'Cross Marker', fr: 'Croix esports' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'esp-3', category: 'esports', prefix: '▸ ', suffix: ' ◂', label: { ar: 'تصويب مركزي', en: 'Center Aim', fr: 'Visée centrale' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'esp-4', category: 'esports', prefix: '', suffix: ' ˣ', label: { ar: 'لاحقة دقيقة', en: 'Precision X', fr: 'Suffixe X' }, scripts: ['en'], glyphTier: 'safe' },
  { id: 'esp-5', category: 'esports', prefix: '°', suffix: '°', label: { ar: 'إطار نظيف للبث', en: 'Broadcast Clean', fr: 'Épuré stream' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'esp-6', category: 'esports', prefix: '| ', suffix: ' |', label: { ar: 'حواف مسرحية', en: 'Stage Pipes', fr: 'Barres scène' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'esp-7', category: 'esports', prefix: '◇ ', suffix: ' ◇', label: { ar: 'معين تنافسي', en: 'Comp Diamond', fr: 'Losange comp' }, scripts: ['en', 'ar'], glyphTier: 'safe' },
  { id: 'esp-8', category: 'esports', prefix: '', suffix: ' ᴹⱽᴾ', label: { ar: 'وسم MVP', en: 'MVP Badge', fr: 'Tag MVP' }, scripts: ['en', 'ar'], glyphTier: 'stylized' },
];

export const NAME_CATEGORY_META: Record<
  NameStyleCategory,
  { ar: string; en: string; fr: string }
> = {
  all: { ar: 'الكل', en: 'All', fr: 'Tous' },
  luxury: { ar: 'فخم', en: 'Luxury', fr: 'Luxe' },
  horror: { ar: 'مرعب', en: 'Horror', fr: 'Sombre' },
  legendary: { ar: 'أسطوري', en: 'Legendary', fr: 'Légendaire' },
  pro: { ar: 'احترافي', en: 'Pro', fr: 'Pro' },
  clan: { ar: 'كلانات', en: 'Clan', fr: 'Clan' },
  esports: { ar: 'Esports', en: 'Esports', fr: 'Esports' },
};

// ---------------------------------------------------------------------------
// 4. UNICODE COMPATIBILITY & SCRIPT DETECTION HELPERS
// ---------------------------------------------------------------------------

export function containsArabicScript(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(text);
}

export function checkUnicodeCompatibility(value: string): UnicodeCompatibilityReport {
  let hasExtendedSymbols = false;
  let hasCombiningMarks = false;
  let hasMathematicalAlpha = false;
  let rareCount = 0;

  for (const ch of value) {
    const cp = ch.codePointAt(0);
    if (cp === undefined) continue;
    // Mathematical Alphanumeric Symbols block (SMP)
    if (cp >= 0x1d400 && cp <= 0x1d7ff) {
      hasMathematicalAlpha = true;
    }
    // Arabic tashkeel / combining diacritics
    else if ((cp >= 0x064b && cp <= 0x065f) || cp === 0x0670 || (cp >= 0x0300 && cp <= 0x036f)) {
      hasCombiningMarks = true;
    }
    // Enclosed alphanumerics supplement / exotic frames
    else if (cp >= 0x1f100 || (cp >= 0x0f00 && cp <= 0x0fff) || (cp >= 0x0fd0 && cp <= 0x0fdf)) {
      hasExtendedSymbols = true;
      rareCount += 1;
    }
    // Other non-ASCII decorative symbols (safe CJK/punctuation/arrows)
    else if (cp > 0x06ff && cp < 0x1d400) {
      const isCommonSafe =
        (cp >= 0x2000 && cp <= 0x206f) ||
        (cp >= 0x2190 && cp <= 0x21ff) ||
        (cp >= 0x2500 && cp <= 0x27bf) ||
        (cp >= 0x3000 && cp <= 0x303f) ||
        cp === 0x00b7 ||
        cp === 0x00d7 ||
        cp === 0x00b0;
      if (!isCommonSafe) {
        rareCount += 1;
      }
    }
  }

  if (rareCount >= 3 || (hasExtendedSymbols && hasMathematicalAlpha)) {
    return {
      level: 'low',
      label: { ar: 'قد يختلف شكله', en: 'Device-dependent', fr: 'Variable selon appareil' },
      note: {
        ar: 'يحتوي على رموز Unicode نادرة قد تظهر كمربعات (□) في بعض الأجهزة القديمة أو داخل اللعبة.',
        en: 'Contains stylized Unicode glyphs that may render as boxes (□) on older phones or game fonts.',
        fr: 'Contient des symboles rares pouvant apparaître en carrés (□) sur certains appareils.',
      },
      hasExtendedSymbols,
      hasCombiningMarks,
      hasMathematicalAlpha,
    };
  }

  if (hasMathematicalAlpha || hasCombiningMarks || hasExtendedSymbols) {
    return {
      level: 'medium',
      label: { ar: 'دعم جيد', en: 'Good support', fr: 'Bon support' },
      note: {
        ar: 'مدعوم في أغلب الهواتف الحديثة؛ يُنصح بالتحقق من شكله داخل اللعبة قبل تأكيد تغيير الاسم.',
        en: 'Supported on most modern phones; verify preview in-game before spending a rename card.',
        fr: 'Supporté sur la plupart des téléphones récents ; vérifiez en jeu avant de valider.',
      },
      hasExtendedSymbols,
      hasCombiningMarks,
      hasMathematicalAlpha,
    };
  }

  return {
    level: 'high',
    label: { ar: 'دعم ممتاز', en: 'Wide support', fr: 'Large support' },
    note: {
      ar: 'يستخدم أحرفاً ورموزاً شائعة ومدعومة بشكل واسع في أغلب الأنظمة والألعاب.',
      en: 'Uses widely supported standard characters and symbols across mobile systems.',
      fr: 'Utilise des caractères standards largement pris en charge.',
    },
    hasExtendedSymbols,
    hasCombiningMarks,
    hasMathematicalAlpha,
  };
}

/** Seeded deterministic PRNG (Mulberry32) for clean regeneration */
function createSeededRandom(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithSeed<T>(items: T[], rand: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface GenerateNamesOptions {
  rawName: string;
  clanTag?: string;
  category?: NameStyleCategory;
  scriptMode?: NameScriptMode;
  includeFrames?: boolean;
  safeOnly?: boolean;
  seed?: number;
  limit?: number;
}

export function generateDecoratedNames(opts: GenerateNamesOptions): GeneratedNameResult[] {
  const cleanedName = opts.rawName.trim().replace(/\s+/g, ' ').slice(0, 28);
  const cleanedTag = (opts.clanTag || '').trim().replace(/\s+/g, '').slice(0, 8);
  if (!cleanedName) return [];

  const category = opts.category || 'all';
  const includeFrames = opts.includeFrames !== false;
  const limit = Math.min(Math.max(opts.limit || 24, 6), 48);
  const rand = createSeededRandom(opts.seed ?? 1);

  const detectedArabic = containsArabicScript(cleanedName);
  const effectiveScript: 'ar' | 'en' =
    opts.scriptMode === 'ar'
      ? 'ar'
      : opts.scriptMode === 'en'
      ? 'en'
      : detectedArabic
      ? 'ar'
      : 'en';

  const fontsPool =
    effectiveScript === 'ar'
      ? ARABIC_FONT_STYLES.filter(
          (f) =>
            (category === 'all' || f.categories.includes(category)) &&
            (!opts.safeOnly || f.glyphTier === 'safe')
        )
      : LATIN_FONT_STYLES.filter(
          (f) =>
            (category === 'all' || f.categories.includes(category)) &&
            (!opts.safeOnly || f.glyphTier === 'safe')
        );

  const activeFonts =
    fontsPool.length > 0
      ? shuffleWithSeed(fontsPool, rand)
      : effectiveScript === 'ar'
      ? [ARABIC_FONT_STYLES[0]]
      : [LATIN_FONT_STYLES[0]];

  const framesPool = NAME_FRAMES.filter(
    (fr) =>
      fr.scripts.includes(effectiveScript) &&
      (category === 'all' || fr.category === category) &&
      (!opts.safeOnly || fr.glyphTier === 'safe')
  );
  const activeFrames = shuffleWithSeed(
    framesPool.length > 0 ? framesPool : NAME_FRAMES.filter((fr) => fr.scripts.includes(effectiveScript)),
    rand
  );

  const seen = new Set<string>();
  const results: GeneratedNameResult[] = [];

  const pushCandidate = (
    value: string,
    cat: Exclude<NameStyleCategory, 'all'>,
    styleLabel: string,
    fontLabel: string
  ) => {
    const normalized = value.trim();
    if (!normalized || seen.has(normalized)) return;
    const compat = checkUnicodeCompatibility(normalized);
    if (opts.safeOnly && compat.level === 'low') return;
    seen.add(normalized);
    results.push({
      id: `name-${results.length}-${normalized.slice(0, 6).replace(/\s/g, '_')}`,
      value: normalized,
      category: cat,
      styleLabel,
      fontLabel,
      charCount: Array.from(normalized).length,
      utf16Length: normalized.length,
      compatibility: compat,
      isArabic: effectiveScript === 'ar',
    });
  };

  // Pass 1: Pure font transforms (or with clan tag) so users always get clean non-cluttered options
  const formattedTag = cleanedTag ? `${cleanedTag}・` : '';
  for (const font of activeFonts) {
    if (results.length >= limit) break;
    const transformed = font.transform(cleanedName);
    const cat = category === 'all' ? font.categories[0] : category;
    pushCandidate(
      `${formattedTag}${transformed}`,
      cat,
      NAME_CATEGORY_META[cat].ar,
      font.label.en
    );
  }

  // Pass 2: Combine diverse frames + fonts without repeating frame+font pairs
  if (includeFrames && activeFrames.length > 0) {
    const maxAttempts = limit * 4;
    let attempts = 0;
    while (results.length < limit && attempts < maxAttempts) {
      const frame = activeFrames[attempts % activeFrames.length];
      const font = activeFonts[(attempts + Math.floor(attempts / activeFrames.length)) % activeFonts.length];
      attempts += 1;

      const core = font.transform(cleanedName);
      const tagged = cleanedTag
        ? frame.category === 'clan' || frame.category === 'esports'
          ? `${cleanedTag}・${core}`
          : `${core}・${cleanedTag}`
        : core;

      const composed = `${frame.prefix}${tagged}${frame.suffix}`;
      pushCandidate(composed, frame.category, frame.label.ar, font.label.en);
    }
  }

  return results.slice(0, limit);
}

// ---------------------------------------------------------------------------
// 5. COLORFUL FREE FIRE BIO GENERATOR — VERIFIED SYNTAX & VALIDATOR
// ---------------------------------------------------------------------------

export interface BioColorSwatch {
  hex: string; // 6 uppercase hex digits without '#'
  name: { ar: string; en: string; fr: string };
}

export const VERIFIED_BIO_HEX_COLORS: BioColorSwatch[] = [
  { hex: '00E5FF', name: { ar: 'سماوي نيون', en: 'Neon Cyan', fr: 'Cyan néon' } },
  { hex: 'FFD700', name: { ar: 'ذهبي ملكي', en: 'Royal Gold', fr: 'Or royal' } },
  { hex: 'FF3355', name: { ar: 'أحمر قرمزي', en: 'Crimson Red', fr: 'Rouge carmin' } },
  { hex: '00FF87', name: { ar: 'أخضر زمردي', en: 'Emerald Glow', fr: 'Émeraude' } },
  { hex: 'A855F7', name: { ar: 'بنفسجي ملكي', en: 'Royal Purple', fr: 'Violet royal' } },
  { hex: 'FFFFFF', name: { ar: 'أبيض نقي', en: 'Pure White', fr: 'Blanc pur' } },
  { hex: 'FF8C00', name: { ar: 'برتقالي ناري', en: 'Solar Orange', fr: 'Orange solaire' } },
  { hex: 'FF4DB8', name: { ar: 'وردي لامع', en: 'Electric Pink', fr: 'Rose électrique' } },
  { hex: '38BDF8', name: { ar: 'أزرق سماوي', en: 'Sky Blue', fr: 'Bleu ciel' } },
  { hex: 'FACC15', name: { ar: 'أصفر فاقع', en: 'Amber Yellow', fr: 'Jaune ambre' } },
  { hex: '22D3EE', name: { ar: 'تركواز', en: 'Turquoise', fr: 'Turquoise' } },
  { hex: 'CBD5E1', name: { ar: 'فضي هادئ', en: 'Silver Mist', fr: 'Argent doux' } },
];

export interface ColorBioTemplate {
  id: string;
  category: 'pro' | 'clan' | 'luxury' | 'short' | 'esports';
  lang: 'ar' | 'en' | 'mixed';
  title: { ar: string; en: string; fr: string };
  code: string;
}

export const COLOR_BIO_TEMPLATES: ColorBioTemplate[] = [
  {
    id: 'cb-1',
    category: 'pro',
    lang: 'en',
    title: { ar: 'نيون هيدشوت', en: 'Neon Headshot', fr: 'Headshot néon' },
    code: '[b][00E5FF]KRYPTON [FFFFFF]PLAYER [c]· [FF3355]AIM [FFD700]ONLY',
  },
  {
    id: 'cb-2',
    category: 'luxury',
    lang: 'ar',
    title: { ar: 'فخامة ملكية', en: 'Royal Gold AR', fr: 'Or royal AR' },
    code: '[b][FFD700]الهدوء [FFFFFF]قبل [FF3355]العاصفة [c]· [00E5FF]مجد بلا حدود',
  },
  {
    id: 'cb-3',
    category: 'esports',
    lang: 'en',
    title: { ar: 'وسم Esports نظيف', en: 'Clean Esports', fr: 'Esports épuré' },
    code: '[b][00FF87]RUSHER [FFFFFF]| [00E5FF]IGL [c]— [FFD700]SCRIMS & TOURNAMENTS',
  },
  {
    id: 'cb-4',
    category: 'clan',
    lang: 'mixed',
    title: { ar: 'قائد كلان', en: 'Guild Leader', fr: 'Chef de guilde' },
    code: '[b][A855F7]『CLAN』 [FFFFFF]القيادة [FFD700]ليست لقباً [c]· [00E5FF]بل أفعال',
  },
  {
    id: 'cb-5',
    category: 'short',
    lang: 'en',
    title: { ar: 'قصير وحاد', en: 'Short & Sharp', fr: 'Court et net' },
    code: '[b][FF3355]NO MERCY [c][FFFFFF]· [00E5FF]NO EXCUSES',
  },
  {
    id: 'cb-6',
    category: 'luxury',
    lang: 'en',
    title: { ar: 'لمسة ذهبية وفضية', en: 'Gold & Silver', fr: 'Or et argent' },
    code: '[b][FFD700]♕ [FFFFFF]PLAY [FFD700]SMART [c][CBD5E1]· [00E5FF]STAY HUMBLE',
  },
  {
    id: 'cb-7',
    category: 'pro',
    lang: 'ar',
    title: { ar: 'قنّاص صامت', en: 'Silent Sniper', fr: 'Sniper silencieux' },
    code: '[b][FF3355]طلقة واحدة [FFFFFF]· [00E5FF]انتهت الجولة [c][CBD5E1]— [FFD700]SNIPER',
  },
  {
    id: 'cb-8',
    category: 'esports',
    lang: 'mixed',
    title: { ar: 'حالة البطولات', en: 'Competitive Tag', fr: 'Tag compétitif' },
    code: '[b][00E5FF]FF [FFFFFF]· [00FF87]OPEN FOR SCRIMS [c][FFD700]★',
  },
  {
    id: 'cb-9',
    category: 'short',
    lang: 'ar',
    title: { ar: 'عربي مختصر فخم', en: 'Minimal Arabic', fr: 'Arabe minimal' },
    code: '[b][00E5FF]صمتٌ [FFFFFF]يليقُ [FFD700]بالكبار',
  },
  {
    id: 'cb-10',
    category: 'clan',
    lang: 'en',
    title: { ar: 'تجنيد الكلان', en: 'Clan Recruiting', fr: 'Recrutement clan' },
    code: '[b][FF8C00]CLAN [FFFFFF]RECRUITING [c]· [00FF87]KD 3+ [FFFFFF]· [00E5FF]ACTIVE',
  },
  {
    id: 'cb-11',
    category: 'luxury',
    lang: 'mixed',
    title: { ar: 'وردي وسماوي نيون', en: 'Cyber Rose', fr: 'Rose cyber' },
    code: '[b][FF4DB8]KRYPTON [00E5FF]✦ [FFFFFF]STYLE & SKILL',
  },
  {
    id: 'cb-12',
    category: 'pro',
    lang: 'en',
    title: { ar: 'تصنيف جاد', en: 'Rank Grinder', fr: 'Rush rang' },
    code: '[b][FFD700]GRANDMASTER [c][FFFFFF]MINDSET · [00FF87]ZERO TOXIC',
  },
];

export interface BioRenderSegment {
  text: string;
  color: string | null; // '#RRGGBB'
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikethrough: boolean;
}

export interface BioValidationIssue {
  severity: 'error' | 'warning';
  token: string;
  message: { ar: string; en: string; fr: string };
}

export interface ParsedFreeFireBio {
  segments: BioRenderSegment[];
  plainText: string;
  rawLength: number;
  visibleLength: number;
  isValidSyntax: boolean;
  colorCodesUsed: string[];
  issues: BioValidationIssue[];
}

/**
 * Parses and validates Free Fire rich-text signature codes.
 * Confirmed syntax: [RRGGBB] (6 hex digits), [b], [i], [u], [s], [c], [-].
 * Flags HTML tags (<font>, <b>), CSS properties, 3/8-digit hex, and malformed brackets
 * honestly as unconfirmed or invalid in Free Fire.
 */
export function parseFreeFireColorBio(input: string): ParsedFreeFireBio {
  const issues: BioValidationIssue[] = [];
  const colorCodesUsed: string[] = [];
  const segments: BioRenderSegment[] = [];

  // Check for unconfirmed HTML / CSS patterns
  if (/<\/?[a-z][^>]*>/i.test(input)) {
    const match = input.match(/<\/?[a-z][^>]*>/i)?.[0] || '<tag>';
    issues.push({
      severity: 'error',
      token: match,
      message: {
        ar: 'وسوم HTML مثل <font> غير مؤكدة في بايو Free Fire. استخدم صيغة [RRGGBB] بدلاً منها.',
        en: 'HTML tags like <font> are not confirmed in Free Fire bios. Use [RRGGBB] hex format instead.',
        fr: 'Les balises HTML comme <font> ne sont pas confirmées dans Free Fire. Utilisez [RRGGBB].',
      },
    });
  }

  if (/#[0-9a-fA-F]{3,8}\b/.test(input)) {
    const match = input.match(/#[0-9a-fA-F]{3,8}\b/)?.[0] || '#color';
    issues.push({
      severity: 'warning',
      token: match,
      message: {
        ar: 'صيغة #HEX غير مخصصة لتلوين البايو؛ يجب استخدام الأقواس المربعة مثل [00E5FF].',
        en: '#HEX syntax does not color Free Fire bios; wrap 6 digits in brackets like [00E5FF].',
        fr: 'La syntaxe #HEX ne colore pas la bio ; utilisez 6 caractères entre crochets ex. [00E5FF].',
      },
    });
  }

  let color: string | null = null;
  let bold = false;
  let italic = false;
  let underline = false;
  let strikethrough = false;

  const tokenRegex = /(\[[^\]]*\])/g;
  const parts = input.split(tokenRegex);

  let plainText = '';

  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('[') && part.endsWith(']')) {
      const inner = part.slice(1, -1);

      if (/^[0-9A-Fa-f]{6}$/.test(inner)) {
        const upperHex = inner.toUpperCase();
        color = `#${upperHex}`;
        if (!colorCodesUsed.includes(upperHex)) colorCodesUsed.push(upperHex);
        continue;
      }
      if (/^[0-9A-Fa-f]{3}$/.test(inner) || /^[0-9A-Fa-f]{8}$/.test(inner)) {
        issues.push({
          severity: 'error',
          token: part,
          message: {
            ar: `كود اللون ${part} غير مؤكد. استخدم 6 خانات HEX فقط مثل [00E5FF] أو [FFD700].`,
            en: `Color code ${part} is not confirmed. Use strictly 6 hex digits like [00E5FF].`,
            fr: `Le code couleur ${part} n’est pas confirmé. Utilisez exactement 6 chiffres hexadécimaux.`,
          },
        });
        continue;
      }
      if (inner === 'b' || inner === 'B') {
        bold = true;
        continue;
      }
      if (inner === '/b' || inner === '/B') {
        bold = false;
        continue;
      }
      if (inner === 'i' || inner === 'I') {
        italic = true;
        continue;
      }
      if (inner === '/i' || inner === '/I') {
        italic = false;
        continue;
      }
      if (inner === 'u' || inner === 'U') {
        underline = true;
        continue;
      }
      if (inner === '/u' || inner === '/U') {
        underline = false;
        continue;
      }
      if (inner === 's' || inner === 'S') {
        strikethrough = true;
        continue;
      }
      if (inner === '/s' || inner === '/S') {
        strikethrough = false;
        continue;
      }
      if (inner === 'c' || inner === 'C' || inner === '-') {
        color = null;
        bold = false;
        italic = false;
        underline = false;
        strikethrough = false;
        continue;
      }
      if (inner.toLowerCase().startsWith('color=') || inner.toLowerCase().startsWith('sup') || inner.toLowerCase().startsWith('sub') || inner.toLowerCase().startsWith('size')) {
        issues.push({
          severity: 'warning',
          token: part,
          message: {
            ar: `الوسم ${part} غير مؤكد الدعم داخل كل تحديثات Free Fire.`,
            en: `Tag ${part} is not confirmed across all Free Fire client versions.`,
            fr: `La balise ${part} n’est pas confirmée sur toutes les versions de Free Fire.`,
          },
        });
        continue;
      }

      // Check for malformed hex-like bracket token
      if (/^[0-9A-Za-z]+$/.test(inner) && inner.length >= 4 && inner.length <= 7 && !/^(pro|ff|ig|mvp|clan|vip|igl)$/i.test(inner)) {
        issues.push({
          severity: 'warning',
          token: part,
          message: {
            ar: `القوس ${part} قد يُقرأ كنص عادي أو كود غير صالح (الألوان تقبل 0-9 وA-F فقط).`,
            en: `Bracket ${part} is not a valid hex color (valid hex digits are 0–9 and A–F only).`,
            fr: `Le bloc ${part} n’est pas un code couleur hexadécimal valide (0–9, A–F).`,
          },
        });
      }

      // Treat unknown plain brackets like [CLAN] or [MVP] as literal text
      plainText += part;
      segments.push({ text: part, color, bold, italic, underline, strikethrough });
      continue;
    }

    // Check unclosed '[' in plain text segment
    if (part.includes('[')) {
      issues.push({
        severity: 'error',
        token: '[',
        message: {
          ar: 'يوجد قوس فتح "[" غير مغلق قد يعطّل تنسيق اللون في البايو.',
          en: 'Unclosed "[" bracket detected — this may break color rendering in-game.',
          fr: 'Crochet ouvrant "[" non fermé détecté.',
        },
      });
    }

    plainText += part;
    segments.push({ text: part, color, bold, italic, underline, strikethrough });
  }

  const rawLength = input.length;
  const visibleLength = Array.from(plainText).length;

  if (rawLength > 50 && rawLength <= 150) {
    // Informational only: standard FF bios often cap raw chars tightly depending on update
  } else if (rawLength > 150) {
    issues.push({
      severity: 'warning',
      token: `${rawLength} chars`,
      message: {
        ar: 'طول الكود الخام مرتفع جداً؛ قد يقتطع Free Fire البايو تلقائياً عند الحفظ داخل اللعبة.',
        en: 'Raw bio code length exceeds typical in-game limits; Free Fire may truncate extra characters.',
        fr: 'La longueur brute du code risque d’être tronquée par Free Fire.',
      },
    });
  }

  return {
    segments,
    plainText,
    rawLength,
    visibleLength,
    isValidSyntax: !issues.some((i) => i.severity === 'error'),
    colorCodesUsed,
    issues,
  };
}

// ---------------------------------------------------------------------------
// 6. PROFESSIONAL BIO LIBRARY (CURATED, NON-DUPLICATE, AR & EN)
// ---------------------------------------------------------------------------

export type BioLibraryCategory = 'all' | 'pro' | 'clan' | 'luxury' | 'short' | 'esports';
export type BioLanguageFilter = 'all' | 'ar' | 'en';

export interface BioLibraryItem {
  id: string;
  category: Exclude<BioLibraryCategory, 'all'>;
  lang: 'ar' | 'en';
  title: string;
  text: string;
  /** Optional suggested colorized version using confirmed [RRGGBB] codes */
  colorCode?: string;
}

export const BIO_CATEGORY_META: Record<
  BioLibraryCategory,
  { ar: string; en: string; fr: string }
> = {
  all: { ar: 'الكل', en: 'All', fr: 'Tous' },
  pro: { ar: 'لاعبون محترفون', en: 'Pro Players', fr: 'Joueurs Pro' },
  clan: { ar: 'كلانات', en: 'Clans & Guilds', fr: 'Clans' },
  luxury: { ar: 'فخم', en: 'Luxury', fr: 'Luxe' },
  short: { ar: 'قصير', en: 'Short', fr: 'Court' },
  esports: { ar: 'Esports', en: 'Esports', fr: 'Esports' },
};

export const BIO_LIBRARY_ITEMS: BioLibraryItem[] = [
  // PRO PLAYERS — ARABIC
  {
    id: 'bio-pro-ar-1',
    category: 'pro',
    lang: 'ar',
    title: 'قناص صامت',
    text: 'لا أبحث عن الضجيج في اللوبي، النتائج في ساحة المعركة تتكلم عني.',
    colorCode: '[b][00E5FF]لا أبحث عن الضجيج [c]· [FFD700]النتائج تتكلم عني',
  },
  {
    id: 'bio-pro-ar-2',
    category: 'pro',
    lang: 'ar',
    title: 'دقة وثبات',
    text: 'الفرق بين الهاوي والمحترف ليس في الأسلحة، بل في هدوء القرار عند آخر زون.',
    colorCode: '[b][FFFFFF]هدوء القرار [00FF87]عند آخر زون',
  },
  {
    id: 'bio-pro-ar-3',
    category: 'pro',
    lang: 'ar',
    title: 'أسلوب هجومي',
    text: 'اندفاع محسوب · تغطية ذكية · حسم الجولة بأقل عدد من الأخطاء.',
    colorCode: '[b][FF3355]اندفاع محسوب [c]· [00E5FF]حسم الجولة',
  },
  {
    id: 'bio-pro-ar-4',
    category: 'pro',
    lang: 'ar',
    title: 'بلا أعذار',
    text: 'الخصم القوي يرفع مستواي، والخسارة تُعلّمني ما لا تُعلّمه الانتصارات السهلة.',
    colorCode: '[b][FFD700]اللعب النظيف [FFFFFF]أولاً · [00FF87]التطور دائماً',
  },
  {
    id: 'bio-pro-ar-5',
    category: 'pro',
    lang: 'ar',
    title: 'تحكّم كامل',
    text: 'لا تعتمد على الحظ في جولة مصيرية؛ المدرّب جيداً يخلق فرصته بنفسه.',
    colorCode: '[b][00E5FF]المهارة [FFFFFF]تصنع الفارق [FFD700]★',
  },
  {
    id: 'bio-pro-ar-6',
    category: 'pro',
    lang: 'ar',
    title: 'احترام قبل الفوز',
    text: 'نقاتل بكل شراسة داخل الماب، ونحترم كل لاعب خارجها.',
    colorCode: '[b][00FF87]تنافس شريف [FFFFFF]· [00E5FF]أداء ثابت',
  },

  // PRO PLAYERS — ENGLISH
  {
    id: 'bio-pro-en-1',
    category: 'pro',
    lang: 'en',
    title: 'Cold Precision',
    text: 'Quiet lobby, loud scoreboard. Every shot earns its place.',
    colorCode: '[b][00E5FF]QUIET LOBBY [FFFFFF]· [FF3355]LOUD SCOREBOARD',
  },
  {
    id: 'bio-pro-en-2',
    category: 'pro',
    lang: 'en',
    title: 'Final Circle',
    text: 'Stay calm when the circle closes. Good positioning beats panic every time.',
    colorCode: '[b][00FF87]CALM AIM [FFFFFF]· [FFD700]FINAL CIRCLE',
  },
  {
    id: 'bio-pro-en-3',
    category: 'pro',
    lang: 'en',
    title: 'Rusher Mentality',
    text: 'First entry, clean reset, zero hesitation. Built for close-range pressure.',
    colorCode: '[b][FF3355]FIRST ENTRY [FFFFFF]· [00E5FF]ZERO HESITATION',
  },
  {
    id: 'bio-pro-en-4',
    category: 'pro',
    lang: 'en',
    title: 'Consistency',
    text: 'Highlights are lucky once. Consistency wins rooms every night.',
    colorCode: '[b][FFD700]CONSISTENCY [FFFFFF]> [CBD5E1]HIGHLIGHTS',
  },
  {
    id: 'bio-pro-en-5',
    category: 'pro',
    lang: 'en',
    title: 'Pure Skill',
    text: 'No toxicity, no shortcuts. Just hours of aim drills and clean teamplay.',
    colorCode: '[b][00FF87]CLEAN PLAY [FFFFFF]· [00E5FF]NO SHORTCUTS',
  },
  {
    id: 'bio-pro-en-6',
    category: 'pro',
    lang: 'en',
    title: 'Sniper Focus',
    text: 'One breath, one angle, one knock. Patience wins duels.',
    colorCode: '[b][FF3355]ONE ANGLE [FFFFFF]· [FFD700]ONE KNOCK',
  },

  // CLANS & GUILDS — ARABIC
  {
    id: 'bio-clan-ar-1',
    category: 'clan',
    lang: 'ar',
    title: 'ميثاق الكلان',
    text: 'عائلة واحدة · احترام متبادل · لعب جماعي منظم في البطولات والرومات.',
    colorCode: '[b][A855F7]عائلة واحدة [FFFFFF]· [FFD700]لعب جماعي',
  },
  {
    id: 'bio-clan-ar-2',
    category: 'clan',
    lang: 'ar',
    title: 'دعوة انضمام راقية',
    text: 'نفتح باب الانضمام للاعبين الملتزمين بالأخلاق العالية والروح التنافسية.',
    colorCode: '[b][00FF87]التجنيد مفتوح [FFFFFF]· [00E5FF]أخلاق ومهارة',
  },
  {
    id: 'bio-clan-ar-3',
    category: 'clan',
    lang: 'ar',
    title: 'روح الفريق',
    text: 'الاسم على السيرفر ليس للزينة؛ نحمل شعار الكلان بالعمل والانضباط.',
    colorCode: '[b][FFD700]انضباط [FFFFFF]· [00E5FF]تعاون [FFFFFF]· [FF3355]حسم',
  },
  {
    id: 'bio-clan-ar-4',
    category: 'clan',
    lang: 'ar',
    title: 'القيادة',
    text: 'القائد الحقيقي يرفع مستوى فريقه قبل أن يطلب منهم المجد.',
    colorCode: '[b][A855F7]قيادة هادئة [FFFFFF]· [FFD700]نتائج قوية',
  },
  {
    id: 'bio-clan-ar-5',
    category: 'clan',
    lang: 'ar',
    title: 'سكواد ثابت',
    text: 'أربعة لاعبين، خطة واحدة، تواصل واضح — نحن لا نترك أحداً خلفنا.',
    colorCode: '[b][00E5FF]4 لاعبين [FFFFFF]· [00FF87]خطة واحدة',
  },

  // CLANS & GUILDS — ENGLISH
  {
    id: 'bio-clan-en-1',
    category: 'clan',
    lang: 'en',
    title: 'Guild Standard',
    text: 'Four players, one callout, zero ego. Win together, review together.',
    colorCode: '[b][A855F7]ONE CALLOUT [FFFFFF]· [FFD700]ZERO EGO',
  },
  {
    id: 'bio-clan-en-2',
    category: 'clan',
    lang: 'en',
    title: 'Recruiting Notice',
    text: 'Active clan open for disciplined players. Respect first, stats second.',
    colorCode: '[b][00FF87]RECRUITING [FFFFFF]· [00E5FF]RESPECT FIRST',
  },
  {
    id: 'bio-clan-en-3',
    category: 'clan',
    lang: 'en',
    title: 'Built Together',
    text: 'No solo heroes. Every round belongs to the squad that trades together.',
    colorCode: '[b][FF8C00]TEAM FIRST [FFFFFF]· [00E5FF]ALWAYS',
  },
  {
    id: 'bio-clan-en-4',
    category: 'clan',
    lang: 'en',
    title: 'Legacy Tag',
    text: 'Wearing this tag means showing up sharp, humble, and ready for scrims.',
    colorCode: '[b][FFD700]SHARP [FFFFFF]· [00FF87]HUMBLE [FFFFFF]· [00E5FF]READY',
  },

  // LUXURY — ARABIC
  {
    id: 'bio-lux-ar-1',
    category: 'luxury',
    lang: 'ar',
    title: 'هيبة الصمت',
    text: 'الهدوء أبلغ من الاستعراض، والأفعال الراقية تترك أثراً لا يُمحى.',
    colorCode: '[b][FFD700]الهدوء هيبة [c]· [FFFFFF]والأثر يبقى',
  },
  {
    id: 'bio-lux-ar-2',
    category: 'luxury',
    lang: 'ar',
    title: 'أناقة نادرة',
    text: 'ذوقٌ رفيع في اللعب والحضور، لا أقلّد أحداً بل أصنع طريقي.',
    colorCode: '[b][FFD700]♕ [FFFFFF]أصنع طريقي [00E5FF]بهدوء',
  },
  {
    id: 'bio-lux-ar-3',
    category: 'luxury',
    lang: 'ar',
    title: 'مقام عالٍ',
    text: 'القليل الذي يُصنع بإتقان أجمل بكثير من الكثير العابر.',
    colorCode: '[b][E2E8F0]إتقان [FFD700]· [FFFFFF]بساطة · [00E5FF]تميّز',
  },
  {
    id: 'bio-lux-ar-4',
    category: 'luxury',
    lang: 'ar',
    title: 'ثقة متزنة',
    text: 'أعرف قيمتي دون حاجة لصوتٍ عالٍ أو إثباتٍ لأحد.',
    colorCode: '[b][FFD700]ثقة هادئة [FFFFFF]· [A855F7]حضور لافت',
  },

  // LUXURY — ENGLISH
  {
    id: 'bio-lux-en-1',
    category: 'luxury',
    lang: 'en',
    title: 'Minimal Prestige',
    text: 'Less noise, sharper standards. Presence speaks before words do.',
    colorCode: '[b][FFD700]LESS NOISE [FFFFFF]· [00E5FF]SHARPER STANDARDS',
  },
  {
    id: 'bio-lux-en-2',
    category: 'luxury',
    lang: 'en',
    title: 'Timeless Aura',
    text: 'Built on taste, patience, and discipline — never rushing the crown.',
    colorCode: '[b][FFD700]♕ [FFFFFF]TASTE · PATIENCE · DISCIPLINE',
  },
  {
    id: 'bio-lux-en-3',
    category: 'luxury',
    lang: 'en',
    title: 'Rare Breed',
    text: 'I don’t chase trends in the lobby; I set my own pace.',
    colorCode: '[b][A855F7]OWN PACE [FFFFFF]· [FFD700]OWN RULES',
  },
  {
    id: 'bio-lux-en-4',
    category: 'luxury',
    lang: 'en',
    title: 'Golden Silence',
    text: 'Refined energy. Unbothered focus. Only quality matches.',
    colorCode: '[b][FFD700]REFINED [FFFFFF]· [00E5FF]UNBOTHERED',
  },

  // SHORT — ARABIC
  {
    id: 'bio-short-ar-1',
    category: 'short',
    lang: 'ar',
    title: 'قليل الكلام',
    text: 'حضورٌ هادئ، لعبٌ حاسم.',
    colorCode: '[b][00E5FF]حضور هادئ [FFFFFF]· [FFD700]لعب حاسم',
  },
  {
    id: 'bio-short-ar-2',
    category: 'short',
    lang: 'ar',
    title: 'خطوة واحدة',
    text: 'لا تستهين بمن يبتسم قبل الجولة.',
    colorCode: '[b][FFFFFF]التركيز [FFD700]هو السلاح',
  },
  {
    id: 'bio-short-ar-3',
    category: 'short',
    lang: 'ar',
    title: 'الهدوء التام',
    text: 'صمتٌ يليق بالكبار.',
    colorCode: '[b][FFD700]صمتٌ يليق بالكبار',
  },
  {
    id: 'bio-short-ar-4',
    category: 'short',
    lang: 'ar',
    title: 'نقطة فارقة',
    text: 'تعلّم · اصبر · انتصر.',
    colorCode: '[b][00E5FF]تعلّم [FFFFFF]· [FFD700]اصبر [FFFFFF]· [00FF87]انتصر',
  },
  {
    id: 'bio-short-ar-5',
    category: 'short',
    lang: 'ar',
    title: 'مختصر',
    text: 'الأفعال دائماً أصدق من الوعود.',
    colorCode: '[b][FFFFFF]الأفعال أصدق من الوعود',
  },

  // SHORT — ENGLISH
  {
    id: 'bio-short-en-1',
    category: 'short',
    lang: 'en',
    title: 'Clean Line',
    text: 'Stay sharp. Stay silent.',
    colorCode: '[b][00E5FF]STAY SHARP [FFFFFF]· [FFD700]STAY SILENT',
  },
  {
    id: 'bio-short-en-2',
    category: 'short',
    lang: 'en',
    title: 'No Noise',
    text: 'Pure focus. Zero drama.',
    colorCode: '[b][00FF87]PURE FOCUS [FFFFFF]· [CBD5E1]ZERO DRAMA',
  },
  {
    id: 'bio-short-en-3',
    category: 'short',
    lang: 'en',
    title: 'Brief Edge',
    text: 'Earned, never handed.',
    colorCode: '[b][FFD700]EARNED [FFFFFF]· [FF3355]NEVER HANDED',
  },
  {
    id: 'bio-short-en-4',
    category: 'short',
    lang: 'en',
    title: 'Two Words',
    text: 'Aim. Execute.',
    colorCode: '[b][FF3355]AIM [FFFFFF]· [00E5FF]EXECUTE',
  },
  {
    id: 'bio-short-en-5',
    category: 'short',
    lang: 'en',
    title: 'Calm & Ready',
    text: 'Play clean. Respect the lobby.',
    colorCode: '[b][00E5FF]PLAY CLEAN [FFFFFF]· [00FF87]GG',
  },

  // ESPORTS — ARABIC
  {
    id: 'bio-esp-ar-1',
    category: 'esports',
    lang: 'ar',
    title: 'دور IGL',
    text: 'قائد خطة (IGL) · قراءة خرائط · تنسيق تناوب السكواد في الرومات التنافسية.',
    colorCode: '[b][00E5FF]IGL [FFFFFF]· قراءة خرائط · [00FF87]تواصل نظيف',
  },
  {
    id: 'bio-esp-ar-2',
    category: 'esports',
    lang: 'ar',
    title: 'جاهز للبطولات',
    text: 'لاعب تنافسي متفرغ للسكريمز والتصفيات الرسمية — للتواصل عبر الخاص.',
    colorCode: '[b][FFD700]ESPORTS [FFFFFF]· [00FF87]جاهز للسكريمز',
  },
  {
    id: 'bio-esp-ar-3',
    category: 'esports',
    lang: 'ar',
    title: 'صانع محتوى وتنافس',
    text: 'تغطية بطولات · تدريبات يومية · مراجعة أخطاء الجولات لتحقيق الأفضل.',
    colorCode: '[b][A855F7]COMPETITIVE [FFFFFF]· [00E5FF]تدريب يومي',
  },

  // ESPORTS — ENGLISH
  {
    id: 'bio-esp-en-1',
    category: 'esports',
    lang: 'en',
    title: 'IGL Profile',
    text: 'IGL & Shot-Caller | Zone rotations, comms discipline, calm late-game calls.',
    colorCode: '[b][00E5FF]IGL [FFFFFF]| [00FF87]ROTATIONS [FFFFFF]| [FFD700]COMMS',
  },
  {
    id: 'bio-esp-en-2',
    category: 'esports',
    lang: 'en',
    title: 'Scrim Ready',
    text: 'Entry Fragger · Daily scrims · Looking for an organized competitive roster.',
    colorCode: '[b][FF3355]ENTRY [FFFFFF]· [00FF87]SCRIM READY',
  },
  {
    id: 'bio-esp-en-3',
    category: 'esports',
    lang: 'en',
    title: 'Support Role',
    text: 'Utility & Cover Support | Trading kills, holding angles, securing revives.',
    colorCode: '[b][38BDF8]SUPPORT [FFFFFF]| [00FF87]TEAM UTILITY',
  },
  {
    id: 'bio-esp-en-4',
    category: 'esports',
    lang: 'en',
    title: 'Tournament Grind',
    text: 'Focused on custom rooms & regional qualifiers. Serious inquiries only.',
    colorCode: '[b][FFD700]TOURNAMENTS [FFFFFF]· [00E5FF]FOCUSED',
  },
];

// ---------------------------------------------------------------------------
// 7. SAFE CLIPBOARD COPY HELPER (WITH REAL SUCCESS / ERROR REPORTING)
// ---------------------------------------------------------------------------

export async function copyTextSafely(text: string): Promise<{ ok: boolean; error?: string }> {
  if (!text) return { ok: false, error: 'empty' };
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return { ok: true };
    }
  } catch {
    // Fall through to execCommand fallback
  }

  try {
    if (typeof document === 'undefined') {
      return { ok: false, error: 'unavailable' };
    }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied ? { ok: true } : { ok: false, error: 'exec_failed' };
  } catch {
    return { ok: false, error: 'copy_failed' };
  }
}
