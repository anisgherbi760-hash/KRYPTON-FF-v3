export type SymbolGroupId =
  | 'all'
  | 'stars'
  | 'crowns'
  | 'gaming'
  | 'brackets'
  | 'hearts'
  | 'wings'
  | 'dividers'
  | 'power'
  | 'clan_badges';

export type InsertPosition = 'start' | 'middle' | 'end' | 'wrap';

export interface SymbolGroupDef {
  id: SymbolGroupId;
  labelAr: string;
  labelEn: string;
  labelFr: string;
  keywords: string[];
  symbols: string[];
}

export interface SymbolPairPreset {
  id: string;
  left: string;
  right: string;
  labelAr: string;
  labelEn: string;
}

export interface ManualDecorationTemplate {
  id: string;
  labelAr: string;
  labelEn: string;
  prefix: string;
  middle: string;
  suffix: string;
  sampleAr: string;
  sampleEn: string;
}

export const SYMBOL_GROUPS: SymbolGroupDef[] = [
  {
    id: 'stars',
    labelAr: 'نجوم وبريق',
    labelEn: 'Stars',
    labelFr: 'Étoiles',
    keywords: ['star', 'stars', 'spark', 'sparkle', 'نجمة', 'نجوم', 'بريق', 'لمعة'],
    symbols: [
      '★', '☆', '✦', '✧', '✨', '✩', '✪', '✫', '✬', '✭', '✮', '✯',
      '✰', '✵', '✶', '✷', '✸', '✹', '✺', '✻', '✼', '❄', '❅', '❆',
    ],
  },
  {
    id: 'crowns',
    labelAr: 'تيجان وملوك',
    labelEn: 'Crowns',
    labelFr: 'Couronnes',
    keywords: ['crown', 'king', 'royal', 'monarch', 'تاج', 'تيجان', 'ملك', 'ملكي'],
    symbols: [
      '♛', '♕', '♔', '♚', '⚜', '☤', '⛨', '𖤓', '𖤍', '♜', '♝', '♞', '🜲', '♛✦',
    ],
  },
  {
    id: 'gaming',
    labelAr: 'رموز يابانية وألعاب',
    labelEn: 'Gaming & JP',
    labelFr: 'Gaming & JP',
    keywords: ['game', 'gaming', 'ff', 'free fire', 'jp', 'japan', 'ninja', 'ياباني', 'العاب', 'فري فاير', 'نينجا'],
    symbols: [
      '么', '彡', '乂', 'ツ', 'シ', 'ヅ', 'ッ', '々', '〆', '乛', '个', '乡',
      '亗', '卍', '乙', '丹', '乃', '己', '尺', '匕', '口', '卄', 'ㄥ', '山',
      'え', 'の', 'む', 'ね', 'ろ', 'メ', 'モ', 'ミ', 'ヲ', '〤', '父', 'ム',
    ],
  },
  {
    id: 'brackets',
    labelAr: 'أقواس وإطارات',
    labelEn: 'Brackets',
    labelFr: 'Cadres',
    keywords: ['bracket', 'frame', 'brackets', 'border', 'قوس', 'أقواس', 'اطار', 'إطارات'],
    symbols: [
      '『', '』', '【', '】', '〘', '〙', '《', '》', '「', '」', '〚', '〛',
      '꧁', '꧂', '╭', '╮', '╰', '╯', '⟦', '⟧', '❪', '❫', '﴾', '﴿',
      '〈', '〉', '〖', '〗', '⟮', '⟯', '⸨', '⸩', '〔', '〕',
    ],
  },
  {
    id: 'hearts',
    labelAr: 'قلوب ومعينات',
    labelEn: 'Hearts & Gems',
    labelFr: 'Cœurs',
    keywords: ['heart', 'hearts', 'love', 'gem', 'diamond', 'قلب', 'قلوب', 'حب', 'ماس', 'جوهرة'],
    symbols: [
      '♡', '♥', '❤', '❣', '❦', '❧', '❖', '◆', '◇', '◈', '◉', '◎',
      '●', '○', '◊', '⟡', '⬡', '⬢', '♦', '♢', '♠', '♤', '♣', '♧',
    ],
  },
  {
    id: 'wings',
    labelAr: 'زخارف وأجنحة',
    labelEn: 'Wings & Ornaments',
    labelFr: 'Ailes & Ornements',
    keywords: ['wing', 'wings', 'ornament', 'arab', 'feather', 'جناح', 'أجنحة', 'زخرفة', 'زخارف'],
    symbols: [
      '࿐', '࿔', '꧁', '꧂', '༺', '༻', '☬', '༒', '۝', '۩', '۞', '⸎',
      'ᨊ', '᯾', 'ꔛ', 'ꕺ', 'ꕻ', '𐄁', '𓃵', '𓃠', '𓅓', '𓆉', '꧁༒', '༒꧂',
    ],
  },
  {
    id: 'dividers',
    labelAr: 'فواصل وخطوط',
    labelEn: 'Dividers',
    labelFr: 'Séparateurs',
    keywords: ['divider', 'line', 'separator', 'space', 'dot', 'فاصل', 'فواصل', 'خط', 'نقطة'],
    symbols: [
      '•', '·', '‧', '∘', '・', '━', '─', '═', '▬', '┼', '╋', '彡', '≋',
      '≂', '≃', '≈', '〰', '⋮', '⋯', '⁘', '⁙', '▪', '▫', '▰', 'ㅤ',
    ],
  },
  {
    id: 'power',
    labelAr: 'قوة وأسهم',
    labelEn: 'Power & Arrows',
    labelFr: 'Flèches & Force',
    keywords: ['power', 'sword', 'arrow', 'lightning', 'skull', 'سيف', 'قوة', 'سهم', 'صاعقة', 'جمجمة'],
    symbols: [
      '⚔', '⌖', '☠', '☣', '☢', '⚡', '☄', '➔', '➜', '➤', '➣', '➢',
      '⟶', '⟵', '⇄', '⟾', '⟽', '»', '«', '›', '‹', '↑', '↓', '†',
    ],
  },
  {
    id: 'clan_badges',
    labelAr: 'شارات الكلانات',
    labelEn: 'Clan Badges',
    labelFr: 'Badges Clan',
    keywords: ['clan', 'tag', 'mvp', 'pro', 'vip', 'badge', 'guild', 'كلان', 'كتيبة', 'شارة', 'محترف'],
    symbols: [
      'ᴾᴿᴼ', 'ᴹⱽᴾ', 'ⱽᴵᴾ', 'ᶠᶠ', 'ᵀᴼᴾ', 'ᴳᵒᵈ', 'ᴷⁱⁿᵍ', 'ᴮᵒˢˢ', 'ˣᴰ', 'ᴮᴿ',
      '『PRO』', '【FF】', '『VIP』', '亗', '々', '丹',
    ],
  },
];

// Deduplicate symbols inside each group while preserving order
export const NORMALIZED_SYMBOL_GROUPS: SymbolGroupDef[] = SYMBOL_GROUPS.map((g) => ({
  ...g,
  symbols: Array.from(new Set(g.symbols)),
}));

export const BRACKET_PAIRS: SymbolPairPreset[] = [
  { id: 'jp-corner', left: '『', right: '』', labelAr: '『 』', labelEn: '『 』' },
  { id: 'bold-jp', left: '【', right: '】', labelAr: '【 】', labelEn: '【 】' },
  { id: 'shell', left: '〘', right: '〙', labelAr: '〘 〙', labelEn: '〘 〙' },
  { id: 'royal-wings', left: '꧁', right: '꧂', labelAr: '꧁ ꧂', labelEn: '꧁ ꧂' },
  { id: 'ornate-tib', left: '༺', right: '༻', labelAr: '༺ ༻', labelEn: '༺ ༻' },
  { id: 'double-angle', left: '《', right: '》', labelAr: '《 》', labelEn: '《 》' },
  { id: 'arab-ornate', left: '﴾', right: '﴿', labelAr: '﴾ ﴿', labelEn: '﴾ ﴿' },
  { id: 'star-crown', left: '♛✦', right: '✦♛', labelAr: '♛✦ ✦♛', labelEn: '♛✦ ✦♛' },
  { id: 'katana', left: '彡乂', right: '乂彡', labelAr: '彡乂 乂彡', labelEn: '彡乂 乂彡' },
  { id: 'tibet-star', left: '꧁༒', right: '༒꧂', labelAr: '꧁༒ ༒꧂', labelEn: '꧁༒ ༒꧂' },
  { id: 'heart-spark', left: '♡✧', right: '✧♡', labelAr: '♡✧ ✧♡', labelEn: '♡✧ ✧♡' },
  { id: 'diamond', left: '❖◆', right: '◆❖', labelAr: '❖◆ ◆❖', labelEn: '❖◆ ◆❖' },
  { id: 'esports-aim', left: '▸ ', right: ' ◂', labelAr: '▸ ◂', labelEn: '▸ ◂' },
  { id: 'dark-fangs', left: '◥ ', right: ' ◤', labelAr: '◥ ◤', labelEn: '◥ ◤' },
];

export const EDITABLE_TEMPLATES: ManualDecorationTemplate[] = [
  {
    id: 'royal-crown',
    labelAr: 'ملكي تاج',
    labelEn: 'Royal Crown',
    prefix: '꧁♛ ',
    middle: ' ✦ ',
    suffix: ' ♛꧂',
    sampleAr: 'الزعيم',
    sampleEn: 'KING',
  },
  {
    id: 'ff-shadow',
    labelAr: 'شبح فري فاير',
    labelEn: 'FF Shadow',
    prefix: '『么』 ',
    middle: '彡',
    suffix: ' ツ',
    sampleAr: 'شبح الليل',
    sampleEn: 'SHADOW',
  },
  {
    id: 'pro-bracket',
    labelAr: 'إطار محترفين',
    labelEn: 'Pro Bracket',
    prefix: '【★ ',
    middle: ' ❖ ',
    suffix: ' ★】',
    sampleAr: 'صقر العرب',
    sampleEn: 'VIPER',
  },
  {
    id: 'soft-heart',
    labelAr: 'قلوب وبريق',
    labelEn: 'Heart Sparkle',
    prefix: '♡✧ ',
    middle: ' ࿐ ',
    suffix: ' ✧♡',
    sampleAr: 'نجمة',
    sampleEn: 'NOVA',
  },
  {
    id: 'clan-legend',
    labelAr: 'كلان أسطوري',
    labelEn: 'Clan Legend',
    prefix: '〘亗 ',
    middle: ' 乂 ',
    suffix: ' 亗〙',
    sampleAr: 'كريبتون',
    sampleEn: 'KRYPTON',
  },
  {
    id: 'arab-frame',
    labelAr: 'إطار عربي فخم',
    labelEn: 'Ornate Frame',
    prefix: '﴾ ❖ ',
    middle: ' • ',
    suffix: ' ❖ ﴿',
    sampleAr: 'أسطورة',
    sampleEn: 'LEGEND',
  },
  {
    id: 'dark-sword',
    labelAr: 'سيوف وقوة',
    labelEn: 'Dark Blade',
    prefix: '༺⚔ ',
    middle: ' ⚡ ',
    suffix: ' ⚔༻',
    sampleAr: 'قناص',
    sampleEn: 'SNIPER',
  },
  {
    id: 'clean-spark',
    labelAr: 'ناعم وأنيق',
    labelEn: 'Clean Sparkle',
    prefix: '✨ ',
    middle: ' ࿔ ',
    suffix: ' ✨',
    sampleAr: 'محترف',
    sampleEn: 'PRO',
  },
  {
    id: 'esports-mvp',
    labelAr: 'بطولات MVP',
    labelEn: 'Esports MVP',
    prefix: '▸ ',
    middle: '・',
    suffix: ' ᴹⱽᴾ ◂',
    sampleAr: 'القائد',
    sampleEn: 'STRIKER',
  },
  {
    id: 'samurai-edge',
    labelAr: 'ساموراي حاد',
    labelEn: 'Samurai Edge',
    prefix: 'メ ',
    middle: ' × ',
    suffix: ' メ',
    sampleAr: 'الشبح',
    sampleEn: 'RONIN',
  },
];

export function composeManualDecoration(parts: {
  prefix: string;
  text: string;
  middle: string;
  suffix: string;
  applyMiddleBetweenWords?: boolean;
}): string {
  const { prefix, middle, suffix, applyMiddleBetweenWords = true } = parts;
  const rawText = parts.text;
  let body = rawText;

  if (middle && rawText.trim().length > 0 && applyMiddleBetweenWords) {
    const trimmed = rawText.trim();
    if (/\s+/.test(trimmed)) {
      body = trimmed.split(/\s+/).join(middle);
    } else {
      // Single word: place the middle symbol cleanly in the visual center between characters
      const chars = Array.from(trimmed);
      if (chars.length >= 2) {
        const splitIdx = Math.ceil(chars.length / 2);
        // Only split Latin words automatically if caller inserts a middle symbol; preserve Arabic joined ligatures!
        const hasArabic = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(trimmed);
        body = hasArabic
          ? trimmed
          : `${chars.slice(0, splitIdx).join('')}${middle}${chars.slice(splitIdx).join('')}`;
      }
    }
  }

  return `${prefix}${body}${suffix}`;
}
