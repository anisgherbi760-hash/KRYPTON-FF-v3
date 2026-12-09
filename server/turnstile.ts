import crypto from 'crypto';
import type {
  ChallengeIcon,
  ChallengeShape,
  HumanChallenge,
  KryptonChallengeOption,
  KryptonChallengeType,
} from '../src/types/krypton.ts';
import { getSessionSecret } from './auth.ts';
import { getSupabaseAdmin, isSupabaseConfigured } from './supabase.ts';

const usedNoncesMemory = new Map<string, number>();

function pruneMemoryNonces(now: number): void {
  if (usedNoncesMemory.size > 5000) {
    usedNoncesMemory.clear();
    return;
  }
  for (const [nonce, exp] of usedNoncesMemory.entries()) {
    if (exp <= now) {
      usedNoncesMemory.delete(nonce);
    }
  }
}

// Backward compatibility helper
export function isTurnstileConfigured(): boolean {
  return false;
}

export function getTurnstileSiteKey(): string | null {
  return null;
}

function hashAnswer(nonce: string, answer: string, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${nonce}:${answer.trim().toLowerCase()}`)
    .digest('hex');
}

function shuffle<T>(arr: T[]): T[] {
  const result = [...arr];
  for (let i = result.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

interface ColorDef {
  hex: string;
  names: { ar: string; en: string; fr: string };
}

const COLOR_PALETTE: ColorDef[] = [
  { hex: '#18B982', names: { ar: 'الأخضر', en: 'Green', fr: 'Vert' } },
  { hex: '#22D3EE', names: { ar: 'الأزرق السماوي', en: 'Cyan', fr: 'Cyan' } },
  { hex: '#9333EA', names: { ar: 'البنفسجي', en: 'Purple', fr: 'Violet' } },
  { hex: '#F59E0B', names: { ar: 'البرتقالي', en: 'Amber', fr: 'Orange' } },
  { hex: '#F43F5E', names: { ar: 'الأحمر الوردي', en: 'Rose', fr: 'Rose' } },
];

interface ShapeDef {
  shape: ChallengeShape;
  names: { ar: string; en: string; fr: string };
}

const SHAPE_DEFS: ShapeDef[] = [
  { shape: 'circle', names: { ar: 'الدائرة', en: 'Circle', fr: 'Cercle' } },
  { shape: 'square', names: { ar: 'المربع', en: 'Square', fr: 'Carré' } },
  { shape: 'triangle', names: { ar: 'المثلث', en: 'Triangle', fr: 'Triangle' } },
  { shape: 'diamond', names: { ar: 'الجوهرة', en: 'Diamond', fr: 'Diamant' } },
  { shape: 'star', names: { ar: 'النجمة', en: 'Star', fr: 'Étoile' } },
];

interface IconDef {
  icon: ChallengeIcon;
  names: { ar: string; en: string; fr: string };
}

const ICON_DEFS: IconDef[] = [
  { icon: 'gem', names: { ar: 'جوهرة Free Fire', en: 'FF Gem', fr: 'Diamant FF' } },
  { icon: 'shield', names: { ar: 'درع الأمان', en: 'Security Shield', fr: 'Bouclier' } },
  { icon: 'flame', names: { ar: 'شعلة المعركة', en: 'Battle Flame', fr: 'Flamme' } },
  { icon: 'zap', names: { ar: 'صاعقة الطاقة', en: 'Lightning Zap', fr: 'Éclair' } },
  { icon: 'crosshair', names: { ar: 'عدسة القناص', en: 'Sniper Scope', fr: 'Viseur' } },
  { icon: 'crown', names: { ar: 'تاج البطولة', en: 'Victory Crown', fr: 'Couronne' } },
];

function generateMathChallenge(): {
  prompt: string;
  title: string;
  instruction: { ar: string; en: string; fr: string };
  options: KryptonChallengeOption[];
  correctAnswer: string;
  altAnswer: string;
} {
  const ops = ['+', '-', '×'] as const;
  const op = ops[crypto.randomInt(0, ops.length)];

  let a = 0;
  let b = 0;
  let res = 0;

  if (op === '+') {
    a = 3 + crypto.randomInt(0, 15);
    b = 2 + crypto.randomInt(0, 14);
    res = a + b;
  } else if (op === '-') {
    a = 12 + crypto.randomInt(0, 20);
    b = 2 + crypto.randomInt(0, a - 2);
    res = a - b;
  } else {
    a = 2 + crypto.randomInt(0, 5);
    b = 2 + crypto.randomInt(0, 8);
    res = a * b;
  }

  const prompt = `${a} ${op} ${b} = ?`;
  const distractors = new Set<number>();
  while (distractors.size < 3) {
    const delta = crypto.randomInt(1, 6) * (crypto.randomInt(0, 2) === 0 ? 1 : -1);
    const candidate = res + delta;
    if (candidate > 0 && candidate !== res) {
      distractors.add(candidate);
    }
  }

  const allNumbers = shuffle([res, ...Array.from(distractors)]);
  const options: KryptonChallengeOption[] = allNumbers.map((num, idx) => ({
    id: `opt_${idx + 1}`,
    label: String(num),
  }));

  const correctOption = options.find((o) => o.label === String(res))!;

  return {
    prompt: `التحقق البشري: ${prompt}`,
    title: 'KRYPTON HUMAN CHECK · تحدي حسابي',
    instruction: {
      ar: `حل العملية الحسابية البسيطة: ${prompt}`,
      en: `Solve the simple arithmetic: ${prompt}`,
      fr: `Résolvez ce calcul simple : ${prompt}`,
    },
    options,
    correctAnswer: correctOption.id,
    altAnswer: String(res),
  };
}

function generateColorMatchChallenge(): {
  prompt: string;
  title: string;
  instruction: { ar: string; en: string; fr: string };
  target: { shape: ChallengeShape; color: string; label: string };
  options: KryptonChallengeOption[];
  correctAnswer: string;
} {
  const targetShapeDef = SHAPE_DEFS[crypto.randomInt(0, SHAPE_DEFS.length)];
  const targetColorDef = COLOR_PALETTE[crypto.randomInt(0, COLOR_PALETTE.length)];

  const correctOption: KryptonChallengeOption = {
    id: 'opt_target',
    shape: targetShapeDef.shape,
    color: targetColorDef.hex,
    label: targetShapeDef.names.ar,
  };

  const otherShapes = SHAPE_DEFS.filter((s) => s.shape !== targetShapeDef.shape);
  const otherColors = COLOR_PALETTE.filter((c) => c.hex !== targetColorDef.hex);

  const d1: KryptonChallengeOption = {
    id: 'opt_d1',
    shape: targetShapeDef.shape,
    color: otherColors[crypto.randomInt(0, otherColors.length)].hex,
  };

  const d2: KryptonChallengeOption = {
    id: 'opt_d2',
    shape: otherShapes[crypto.randomInt(0, otherShapes.length)].shape,
    color: targetColorDef.hex,
  };

  const otherShape2 = otherShapes.filter((s) => s.shape !== d2.shape)[0] || otherShapes[0];
  const otherColor2 = otherColors.filter((c) => c.hex !== d1.color)[0] || otherColors[0];
  const d3: KryptonChallengeOption = {
    id: 'opt_d3',
    shape: otherShape2.shape,
    color: otherColor2.hex,
  };

  const options = shuffle([correctOption, d1, d2, d3]).map((o, idx) => ({
    ...o,
    id: `opt_${idx + 1}`,
  }));

  const finalCorrect = options.find(
    (o) => o.shape === targetShapeDef.shape && o.color === targetColorDef.hex
  )!;

  return {
    prompt: `اختر ${targetShapeDef.names.ar} باللون ${targetColorDef.names.ar}`,
    title: 'KRYPTON HUMAN CHECK · مطابقة الأشكال والألوان',
    instruction: {
      ar: `اختر ${targetShapeDef.names.ar} ذات اللون ${targetColorDef.names.ar}`,
      en: `Select the ${targetColorDef.names.en} ${targetShapeDef.names.en}`,
      fr: `Sélectionnez le/la ${targetShapeDef.names.fr} ${targetColorDef.names.fr}`,
    },
    target: {
      shape: targetShapeDef.shape,
      color: targetColorDef.hex,
      label: `${targetShapeDef.names.ar} (${targetColorDef.names.ar})`,
    },
    options,
    correctAnswer: finalCorrect.id,
  };
}

function generateOddOneOutChallenge(): {
  prompt: string;
  title: string;
  instruction: { ar: string; en: string; fr: string };
  options: KryptonChallengeOption[];
  correctAnswer: string;
} {
  const mode = crypto.randomInt(0, 2); // 0: shape odd, 1: color odd

  let majorityShape: ShapeDef;
  let majorityColor: ColorDef;
  let oddShape: ShapeDef;
  let oddColor: ColorDef;

  if (mode === 0) {
    majorityColor = COLOR_PALETTE[crypto.randomInt(0, COLOR_PALETTE.length)];
    oddColor = majorityColor;
    const shuffledShapes = shuffle(SHAPE_DEFS);
    majorityShape = shuffledShapes[0];
    oddShape = shuffledShapes[1];
  } else {
    majorityShape = SHAPE_DEFS[crypto.randomInt(0, SHAPE_DEFS.length)];
    oddShape = majorityShape;
    const shuffledColors = shuffle(COLOR_PALETTE);
    majorityColor = shuffledColors[0];
    oddColor = shuffledColors[1];
  }

  const items = [
    { isOdd: false, shape: majorityShape.shape, color: majorityColor.hex },
    { isOdd: false, shape: majorityShape.shape, color: majorityColor.hex },
    { isOdd: false, shape: majorityShape.shape, color: majorityColor.hex },
    { isOdd: true, shape: oddShape.shape, color: oddColor.hex },
  ];

  const shuffledItems = shuffle(items);
  const options: KryptonChallengeOption[] = shuffledItems.map((item, idx) => ({
    id: `opt_${idx + 1}`,
    shape: item.shape,
    color: item.color,
  }));

  const correctIdx = shuffledItems.findIndex((it) => it.isOdd);
  const correctAnswer = `opt_${correctIdx + 1}`;

  return {
    prompt: 'حدد العنصر المختلف عن بقية المجموعة',
    title: 'KRYPTON HUMAN CHECK · العنصر المختلف',
    instruction: {
      ar: 'حدد العنصر الوحيد المختلف عن بقية المجموعة',
      en: 'Identify the single item that is different from the rest',
      fr: "Identifiez l'unique élément différent des autres",
    },
    options,
    correctAnswer,
  };
}

function generateSequenceChallenge(): {
  prompt: string;
  title: string;
  instruction: { ar: string; en: string; fr: string };
  sequence: string[];
  options: KryptonChallengeOption[];
  correctAnswer: string;
  altAnswer: string;
} {
  const patterns = [
    { start: 2, step: 2, name: '+2' },
    { start: 5, step: 5, name: '+5' },
    { start: 10, step: 10, name: '+10' },
    { start: 3, step: 3, name: '+3' },
    { start: 40, step: -5, name: '-5' },
    { start: 20, step: -2, name: '-2' },
  ];
  const pat = patterns[crypto.randomInt(0, patterns.length)];
  const seqNums = [
    pat.start,
    pat.start + pat.step,
    pat.start + pat.step * 2,
    pat.start + pat.step * 3,
  ];
  const nextNum = pat.start + pat.step * 4;

  const distractors = new Set<number>();
  while (distractors.size < 3) {
    const delta = crypto.randomInt(1, 4) * (crypto.randomInt(0, 2) === 0 ? 1 : -1);
    const candidate = nextNum + delta * Math.abs(pat.step);
    if (candidate !== nextNum && candidate > 0) {
      distractors.add(candidate);
    }
  }

  const allNumbers = shuffle([nextNum, ...Array.from(distractors)]);
  const options: KryptonChallengeOption[] = allNumbers.map((num, idx) => ({
    id: `opt_${idx + 1}`,
    label: String(num),
  }));

  const correctOption = options.find((o) => o.label === String(nextNum))!;

  return {
    prompt: `التسلسل: ${seqNums.join(' , ')} , [ ? ]`,
    title: 'KRYPTON HUMAN CHECK · إكمال النمط',
    instruction: {
      ar: 'ما هو الرقم الصحيح الذي يكمل التسلسل التالي؟',
      en: 'Which number correctly completes the sequence below?',
      fr: 'Quel nombre complète logiquement cette suite ?',
    },
    sequence: [...seqNums.map(String), '?'],
    options,
    correctAnswer: correctOption.id,
    altAnswer: String(nextNum),
  };
}

function generatePatternMatchChallenge(): {
  prompt: string;
  title: string;
  instruction: { ar: string; en: string; fr: string };
  target: { icon: ChallengeIcon; color: string; label: string };
  options: KryptonChallengeOption[];
  correctAnswer: string;
} {
  const targetIconDef = ICON_DEFS[crypto.randomInt(0, ICON_DEFS.length)];
  const targetColorDef = COLOR_PALETTE[crypto.randomInt(0, COLOR_PALETTE.length)];

  const correctOption: KryptonChallengeOption = {
    id: 'opt_match',
    icon: targetIconDef.icon,
    color: targetColorDef.hex,
    label: targetIconDef.names.ar,
  };

  const otherIcons = ICON_DEFS.filter((i) => i.icon !== targetIconDef.icon);
  const otherColors = COLOR_PALETTE.filter((c) => c.hex !== targetColorDef.hex);

  const d1: KryptonChallengeOption = {
    id: 'opt_d1',
    icon: targetIconDef.icon,
    color: otherColors[crypto.randomInt(0, otherColors.length)].hex,
  };

  const d2: KryptonChallengeOption = {
    id: 'opt_d2',
    icon: otherIcons[crypto.randomInt(0, otherIcons.length)].icon,
    color: targetColorDef.hex,
  };

  const otherIcon2 = otherIcons.filter((i) => i.icon !== d2.icon)[0] || otherIcons[0];
  const otherColor2 = otherColors.filter((c) => c.hex !== d1.color)[0] || otherColors[0];
  const d3: KryptonChallengeOption = {
    id: 'opt_d3',
    icon: otherIcon2.icon,
    color: otherColor2.hex,
  };

  const options = shuffle([correctOption, d1, d2, d3]).map((o, idx) => ({
    ...o,
    id: `opt_${idx + 1}`,
  }));

  const finalCorrect = options.find(
    (o) => o.icon === targetIconDef.icon && o.color === targetColorDef.hex
  )!;

  return {
    prompt: `اختر الرمز المطابق لنموذج ${targetIconDef.names.ar}`,
    title: 'KRYPTON HUMAN CHECK · مطابقة الرمز النموذجي',
    instruction: {
      ar: `اختر الرمز المطابق لنموذج التحقق KRYPTON أدناه`,
      en: `Select the symbol matching the KRYPTON target model below`,
      fr: `Sélectionnez le symbole identique au modèle KRYPTON ci-dessous`,
    },
    target: {
      icon: targetIconDef.icon,
      color: targetColorDef.hex,
      label: targetIconDef.names.ar,
    },
    options,
    correctAnswer: finalCorrect.id,
  };
}

export function createServerHumanChallenge(): HumanChallenge {
  const secret = getSessionSecret();
  const challengeTypes: KryptonChallengeType[] = [
    'math',
    'color_match',
    'odd_one_out',
    'sequence',
    'pattern_match',
  ];
  const chosenType = challengeTypes[crypto.randomInt(0, challengeTypes.length)];

  let data: {
    prompt: string;
    title: string;
    instruction: { ar: string; en: string; fr: string };
    target?: {
      shape?: ChallengeShape;
      color?: string;
      icon?: ChallengeIcon;
      label?: string;
    };
    sequence?: string[];
    options: KryptonChallengeOption[];
    correctAnswer: string;
    altAnswer?: string;
  };

  switch (chosenType) {
    case 'color_match':
      data = generateColorMatchChallenge();
      break;
    case 'odd_one_out':
      data = generateOddOneOutChallenge();
      break;
    case 'sequence':
      data = generateSequenceChallenge();
      break;
    case 'pattern_match':
      data = generatePatternMatchChallenge();
      break;
    case 'math':
    default:
      data = generateMathChallenge();
      break;
  }

  const nonce = crypto.randomBytes(16).toString('hex');
  const exp = Date.now() + 1000 * 60 * 4; // 4 minutes
  const answerHash = hashAnswer(nonce, data.correctAnswer, secret);
  const altHash = data.altAnswer ? hashAnswer(nonce, data.altAnswer, secret) : undefined;

  const payload = Buffer.from(
    JSON.stringify({ nonce, answerHash, altHash, exp })
  ).toString('base64url');

  const sig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');

  return {
    challengeId: nonce,
    prompt: data.prompt,
    token: `${payload}.${sig}`,
    type: chosenType,
    title: data.title,
    instruction: data.instruction,
    target: data.target,
    sequence: data.sequence,
    options: data.options,
  };
}

async function consumeChallengeNonce(
  nonce: string,
  expMs: number
): Promise<{ ok: boolean; error?: string }> {
  const now = Date.now();
  pruneMemoryNonces(now);

  if (isSupabaseConfigured()) {
    const admin = getSupabaseAdmin();
    if (admin) {
      try {
        const expiresAtIso = new Date(
          Math.max(expMs, now + 10 * 60_000)
        ).toISOString();
        const { error } = await admin
          .from('used_challenges')
          .insert({ nonce, expires_at: expiresAtIso });

        if (!error) {
          void admin
            .from('used_challenges')
            .delete()
            .lt('expires_at', new Date(now).toISOString())
            .then(() => {});
          return { ok: true };
        }

        if (error.code === '23505') {
          return {
            ok: false,
            error: 'تم استخدام رمز التحقق مسبقاً. يرجى تجربة تحدٍّ جديد.',
          };
        }
      } catch {
        // Fall through to memory guard
      }
    }
  }

  if (usedNoncesMemory.has(nonce)) {
    return {
      ok: false,
      error: 'تم استخدام رمز التحقق مسبقاً. يرجى تجربة تحدٍّ جديد.',
    };
  }
  usedNoncesMemory.set(nonce, expMs);
  return { ok: true };
}

export async function verifyHumanCaptcha(params: {
  turnstileToken?: string;
  challengeToken?: string;
  challengeAnswer?: string;
  remoteIp?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const token = params.challengeToken?.trim() || params.turnstileToken?.trim();
  const answer = params.challengeAnswer?.trim();

  if (!token || !answer) {
    return {
      ok: false,
      error: 'يرجى إكمال تحدي التحقق البشري (KRYPTON HUMAN CHECK) أولاً.',
    };
  }

  const parts = token.split('.');
  if (parts.length !== 2) {
    return { ok: false, error: 'رمز التحقق البشري غير صالح.' };
  }
  const [payload, sig] = parts;

  let secret: string;
  try {
    secret = getSessionSecret();
  } catch {
    return {
      ok: false,
      error: 'إعدادات الأمان (SESSION_SECRET) غير مكتملة على الخادم.',
    };
  }

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expBuf)
  ) {
    return { ok: false, error: 'توقيع التحقق البشري غير صالح أو تم التلاعب به.' };
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as {
      nonce: string;
      answerHash: string;
      altHash?: string;
      exp: number;
    };

    if (!parsed.exp || parsed.exp < Date.now()) {
      return {
        ok: false,
        error: 'انتهت صلاحية تحدي التحقق البشري. اضغط تحديث للحصول على تحدٍّ جديد.',
      };
    }

    const candidateHash = hashAnswer(parsed.nonce, answer, secret);
    const candidateBuf = Buffer.from(candidateHash, 'hex');

    const expectedBuf = Buffer.from(String(parsed.answerHash || ''), 'hex');
    const isDirectMatch =
      candidateBuf.length > 0 &&
      candidateBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(candidateBuf, expectedBuf);

    let isAltMatch = false;
    if (!isDirectMatch && parsed.altHash) {
      const altBuf = Buffer.from(String(parsed.altHash), 'hex');
      isAltMatch =
        candidateBuf.length > 0 &&
        candidateBuf.length === altBuf.length &&
        crypto.timingSafeEqual(candidateBuf, altBuf);
    }

    if (!isDirectMatch && !isAltMatch) {
      return {
        ok: false,
        error: 'إجابة التحقق غير صحيحة. يرجى تجربة الاختيار مرة أخرى.',
      };
    }

    const nonceCheck = await consumeChallengeNonce(parsed.nonce, parsed.exp);
    if (!nonceCheck.ok) {
      return nonceCheck;
    }

    return { ok: true };
  } catch {
    return { ok: false, error: 'بيانات التحقق البشري غير صالحة.' };
  }
}
