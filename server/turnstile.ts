import crypto from 'crypto';
import type { Request, Response } from 'express';
import type {
  ChallengeImageKind,
  ChallengeSequenceToken,
  ChallengeShape,
  HumanChallenge,
  KryptonChallengeOption,
  KryptonChallengeType,
} from '../src/types/krypton.ts';
import {
  getSessionSecret,
  parseCookieHeader,
  setSessionCookie,
} from './auth.ts';
import {
  getDb,
  saveDb,
  type StoredHumanChallengeRecord,
} from './store.ts';
import {
  consumeVerifiedChallengeInSupabase,
  createHumanChallengeInSupabase,
  findHumanChallengeByIdInSupabase,
  isSupabaseConfigured,
  markChallengeVerifiedInSupabase,
  revokePendingChallengesInSupabase,
  updateChallengeAttemptInSupabase,
} from './supabase.ts';

export const CHALLENGE_SESSION_COOKIE = 'krypton_hc_sid';
const CHALLENGE_TTL_MS = 3 * 60 * 1000; // 3 minutes
const CHALLENGE_MAX_ATTEMPTS = 3;

export const VALID_CHALLENGE_TYPES: KryptonChallengeType[] = [
  'image_select',
  'color_match',
  'size_order',
  'pattern_sequence',
  'math',
];

const inFlightChallengeIds = new Set<string>();

export function isTurnstileConfigured(): boolean {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  const siteKey = process.env.VITE_TURNSTILE_SITE_KEY?.trim() || process.env.TURNSTILE_SITE_KEY?.trim();
  return Boolean(
    secret &&
    secret !== 'TURNSTILE_SECRET_KEY' &&
    siteKey &&
    siteKey !== 'VITE_TURNSTILE_SITE_KEY' &&
    siteKey !== 'TURNSTILE_SITE_KEY'
  );
}

export function getTurnstileSiteKey(): string | null {
  const siteKey = process.env.VITE_TURNSTILE_SITE_KEY?.trim() || process.env.TURNSTILE_SITE_KEY?.trim();
  if (!siteKey || siteKey === 'VITE_TURNSTILE_SITE_KEY' || siteKey === 'TURNSTILE_SITE_KEY') {
    return null;
  }
  return siteKey;
}

const usedTurnstileTokens = new Map<string, number>();

export async function verifyCloudflareTurnstileToken(
  token: string,
  remoteIp?: string
): Promise<{ ok: boolean; error?: string }> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret || secret === 'TURNSTILE_SECRET_KEY') {
    return { ok: true };
  }

  const cleanToken = token.trim();
  if (!cleanToken) {
    return { ok: false, error: 'رمز التحقق البشري (Turnstile) مفقود.' };
  }

  const now = Date.now();
  for (const [t, ts] of usedTurnstileTokens.entries()) {
    if (now - ts > 10 * 60 * 1000) {
      usedTurnstileTokens.delete(t);
    }
  }

  if (usedTurnstileTokens.has(cleanToken)) {
    return { ok: false, error: 'تم استهلاك رمز التحقق البشري (Turnstile) مسبقاً.' };
  }

  try {
    const formData = new URLSearchParams();
    formData.append('secret', secret);
    formData.append('response', cleanToken);
    if (remoteIp) {
      formData.append('remoteip', remoteIp);
    }

    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: formData,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return { ok: false, error: 'تعذر الاتصال بخدمة التحقق من Cloudflare Turnstile.' };
    }

    const data = (await response.json()) as { success?: boolean; 'error-codes'?: string[] };
    if (!data.success) {
      return { ok: false, error: 'فشل التحقق البشري من Cloudflare Turnstile. يرجى إعادة المحاولة.' };
    }

    usedTurnstileTokens.set(cleanToken, now);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `خطأ في الاتصال بـ Turnstile: ${err.message}` : 'خطأ غير معروف أثناء التحقق من Turnstile.',
    };
  }
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function generateChallengeKey(): string {
  return crypto.randomBytes(18).toString('base64url');
}

function timingSafeHexEqual(aHex: string, bHex: string): boolean {
  if (!aHex || !bHex || aHex.length !== bHex.length) return false;
  try {
    const aBuf = Buffer.from(aHex, 'hex');
    const bBuf = Buffer.from(bHex, 'hex');
    if (aBuf.length === 0 || aBuf.length !== bBuf.length) return false;
    return crypto.timingSafeEqual(aBuf, bBuf);
  } catch {
    return false;
  }
}

function signSessionId(sessionId: string): string {
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`hc:${sessionId}`)
    .digest('base64url');
  return `${sessionId}.${sig}`;
}

export function readChallengeSessionFromReq(req?: Request): string | null {
  if (!req) return null;
  const raw = parseCookieHeader(req.headers.cookie, CHALLENGE_SESSION_COOKIE);
  if (!raw) return null;
  const dotIdx = raw.indexOf('.');
  if (dotIdx <= 0) return null;
  const sessionId = raw.slice(0, dotIdx);
  const sig = raw.slice(dotIdx + 1);
  if (!sessionId || !sig || sessionId.length > 80) return null;

  let expectedSig: string;
  try {
    expectedSig = crypto
      .createHmac('sha256', getSessionSecret())
      .update(`hc:${sessionId}`)
      .digest('base64url');
  } catch {
    return null;
  }

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  return sessionId;
}

function getOrCreateChallengeSession(req: Request, res: Response): string {
  const existing = readChallengeSessionFromReq(req);
  if (existing) {
    return existing;
  }
  const sessionId = crypto.randomUUID();
  const signed = signSessionId(sessionId);
  setSessionCookie(req, res, CHALLENGE_SESSION_COOKIE, signed, 60 * 60 * 6);
  return sessionId;
}

function shuffle<T>(arr: T[]): T[] {
  const result = [...arr];
  for (let i = result.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

interface ImageKindDef {
  kind: ChallengeImageKind;
  color: string;
  labels: { ar: string; en: string; fr: string };
}

const IMAGE_KIND_DEFS: ImageKindDef[] = [
  {
    kind: 'diamond',
    color: '#22D3EE',
    labels: { ar: 'الجواهر', en: 'Diamonds', fr: 'Diamants' },
  },
  {
    kind: 'car',
    color: '#F59E0B',
    labels: { ar: 'السيارات', en: 'Cars', fr: 'Voitures' },
  },
  {
    kind: 'shield',
    color: '#18B982',
    labels: { ar: 'الدروع', en: 'Shields', fr: 'Boucliers' },
  },
  {
    kind: 'flame',
    color: '#EF4444',
    labels: { ar: 'الشعلات', en: 'Flames', fr: 'Flammes' },
  },
  {
    kind: 'crown',
    color: '#FACC15',
    labels: { ar: 'التيجان', en: 'Crowns', fr: 'Couronnes' },
  },
  {
    kind: 'parachute',
    color: '#A855F7',
    labels: { ar: 'المظلات', en: 'Parachutes', fr: 'Parachutes' },
  },
];

interface HighContrastColorDef {
  hex: string;
  names: { ar: string; en: string; fr: string };
}

const HIGH_CONTRAST_COLORS: HighContrastColorDef[] = [
  { hex: '#EF4444', names: { ar: 'الأحمر', en: 'Red', fr: 'Rouge' } },
  { hex: '#3B82F6', names: { ar: 'الأزرق', en: 'Blue', fr: 'Bleu' } },
  { hex: '#10B981', names: { ar: 'الأخضر', en: 'Green', fr: 'Vert' } },
  { hex: '#FACC15', names: { ar: 'الأصفر', en: 'Yellow', fr: 'Jaune' } },
];

interface ShapeDef {
  shape: ChallengeShape;
  names: { ar: string; en: string; fr: string };
}

const SHAPE_DEFS: ShapeDef[] = [
  { shape: 'circle', names: { ar: 'الدائرة', en: 'Circle', fr: 'Cercle' } },
  { shape: 'square', names: { ar: 'المربع', en: 'Square', fr: 'Carré' } },
  { shape: 'triangle', names: { ar: 'المثلث', en: 'Triangle', fr: 'Triangle' } },
  { shape: 'diamond', names: { ar: 'المعيّن', en: 'Diamond', fr: 'Losange' } },
];

type CorrectAnswerSpec =
  | { type: 'image_select'; correctIds: string[] }
  | { type: 'color_match'; optionId: string }
  | { type: 'size_order'; orderedIds: string[] }
  | { type: 'pattern_sequence'; optionId: string }
  | { type: 'math'; optionId: string; numericValue: string };

interface GeneratedChallengePayload {
  type: KryptonChallengeType;
  title: string;
  prompt: string;
  instruction: { ar: string; en: string; fr: string };
  multiSelect?: boolean;
  orderMode?: 'smallest_to_largest';
  target?: HumanChallenge['target'];
  sequence?: Array<string | ChallengeSequenceToken>;
  options: KryptonChallengeOption[];
  correctAnswerSpec: CorrectAnswerSpec;
}

function generateImageSelectChallenge(): GeneratedChallengePayload {
  const shuffledDefs = shuffle(IMAGE_KIND_DEFS);
  const targetDef = shuffledDefs[0];
  const distractorDefs = shuffledDefs.slice(1);
  const targetCount = 2 + crypto.randomInt(0, 2); // 2 or 3 targets

  const rawItems: Array<{ kind: ChallengeImageKind; color: string; isTarget: boolean }> = [];
  for (let i = 0; i < targetCount; i++) {
    rawItems.push({ kind: targetDef.kind, color: targetDef.color, isTarget: true });
  }
  while (rawItems.length < 6) {
    const dist = distractorDefs[crypto.randomInt(0, distractorDefs.length)];
    rawItems.push({ kind: dist.kind, color: dist.color, isTarget: false });
  }

  const shuffledItems = shuffle(rawItems);
  const correctIds: string[] = [];
  const options: KryptonChallengeOption[] = shuffledItems.map((item, idx) => {
    const id = `opt_${idx + 1}`;
    if (item.isTarget) correctIds.push(id);
    return {
      id,
      imageKind: item.kind,
      color: item.color,
    };
  });

  return {
    type: 'image_select',
    title: 'KRYPTON HUMAN CHECK · IMAGE SELECT',
    prompt: `اختر جميع البطاقات التي تحتوي على ${targetDef.labels.ar}`,
    instruction: {
      ar: `اختر جميع الصور التي تحتوي على ${targetDef.labels.ar}`,
      en: `Select all cards containing ${targetDef.labels.en}`,
      fr: `Sélectionnez toutes les cartes contenant des ${targetDef.labels.fr}`,
    },
    multiSelect: true,
    target: {
      imageKind: targetDef.kind,
      color: targetDef.color,
      label: targetDef.labels.ar,
      labels: targetDef.labels,
    },
    options,
    correctAnswerSpec: {
      type: 'image_select',
      correctIds: correctIds.sort(),
    },
  };
}

function generateColorMatchChallenge(): GeneratedChallengePayload {
  const shuffledColors = shuffle(HIGH_CONTRAST_COLORS);
  const shuffledShapes = shuffle(SHAPE_DEFS);
  const targetColor = shuffledColors[0];
  const targetShape = shuffledShapes[0];

  const items = shuffledColors.map((col, idx) => ({
    color: col.hex,
    shape: shuffledShapes[idx % shuffledShapes.length].shape,
    isTarget: col.hex === targetColor.hex,
  }));

  const shuffledItems = shuffle(items);
  let correctOptionId = '';
  const options: KryptonChallengeOption[] = shuffledItems.map((item, idx) => {
    const id = `opt_${idx + 1}`;
    if (item.isTarget) correctOptionId = id;
    return {
      id,
      color: item.color,
      shape: item.shape,
    };
  });

  return {
    type: 'color_match',
    title: 'KRYPTON HUMAN CHECK · COLOR MATCH',
    prompt: `اختر العنصر ذو اللون ${targetColor.names.ar}`,
    instruction: {
      ar: `اختر العنصر ذو اللون ${targetColor.names.ar} (${targetShape.names.ar})`,
      en: `Select the ${targetColor.names.en} item (${targetShape.names.en})`,
      fr: `Sélectionnez l'élément ${targetColor.names.fr} (${targetShape.names.fr})`,
    },
    target: {
      color: targetColor.hex,
      shape: targetShape.shape,
      label: targetColor.names.ar,
      labels: targetColor.names,
    },
    options,
    correctAnswerSpec: {
      type: 'color_match',
      optionId: correctOptionId,
    },
  };
}

function generateSizeOrderChallenge(): GeneratedChallengePayload {
  const sizes = [18, 30, 44, 58];
  const shapeDef = SHAPE_DEFS[crypto.randomInt(0, SHAPE_DEFS.length)];
  const colorDef = HIGH_CONTRAST_COLORS[crypto.randomInt(0, HIGH_CONTRAST_COLORS.length)];

  const rawItems = shuffle(sizes).map((sizePx, idx) => ({
    id: `opt_${idx + 1}`,
    sizePx,
    shape: shapeDef.shape,
    color: colorDef.hex,
  }));

  const orderedIds = [...rawItems]
    .sort((a, b) => a.sizePx - b.sizePx)
    .map((item) => item.id);

  const options: KryptonChallengeOption[] = rawItems.map((item) => ({
    id: item.id,
    sizePx: item.sizePx,
    shape: item.shape,
    color: item.color,
  }));

  return {
    type: 'size_order',
    title: 'KRYPTON HUMAN CHECK · SIZE ORDER',
    prompt: 'رتّب الأشكال من الأصغر إلى الأكبر',
    instruction: {
      ar: 'اضغط على الأشكال بالترتيب من الأصغر إلى الأكبر (1 ← 4)',
      en: 'Order the shapes from smallest to largest (1 → 4)',
      fr: 'Classez les formes de la plus petite à la plus grande (1 → 4)',
    },
    orderMode: 'smallest_to_largest',
    options,
    correctAnswerSpec: {
      type: 'size_order',
      orderedIds,
    },
  };
}

function generatePatternSequenceChallenge(): GeneratedChallengePayload {
  const shapes = shuffle(SHAPE_DEFS);
  const colors = shuffle(HIGH_CONTRAST_COLORS);

  const tokenA: ChallengeSequenceToken = {
    shape: shapes[0].shape,
    color: colors[0].hex,
  };
  const tokenB: ChallengeSequenceToken = {
    shape: shapes[1].shape,
    color: colors[1].hex,
  };
  const tokenC: ChallengeSequenceToken = {
    shape: shapes[2].shape,
    color: colors[2].hex,
  };
  const tokenD: ChallengeSequenceToken = {
    shape: shapes[3].shape,
    color: colors[3].hex,
  };

  const mode = crypto.randomInt(0, 2); // 0: A B A B -> [A], 1: A B C A B -> [C]
  const sequence: ChallengeSequenceToken[] =
    mode === 0
      ? [tokenA, tokenB, tokenA, tokenB, { isPlaceholder: true, label: '?' }]
      : [tokenA, tokenB, tokenC, tokenA, tokenB, { isPlaceholder: true, label: '?' }];

  const answerToken = mode === 0 ? tokenA : tokenC;
  const distractorPool = [
    mode === 0 ? tokenB : tokenA,
    mode === 0 ? tokenC : tokenB,
    tokenD,
    { shape: answerToken.shape, color: colors[3].hex },
  ];

  // Deduplicate options by shape+color
  const uniqueTokens: Array<ChallengeSequenceToken & { isCorrect: boolean }> = [
    { ...answerToken, isCorrect: true },
  ];
  for (const cand of distractorPool) {
    if (uniqueTokens.length >= 4) break;
    const exists = uniqueTokens.some(
      (u) => u.shape === cand.shape && u.color === cand.color
    );
    if (!exists) {
      uniqueTokens.push({ ...cand, isCorrect: false });
    }
  }

  const shuffledTokens = shuffle(uniqueTokens);
  let correctOptionId = '';
  const options: KryptonChallengeOption[] = shuffledTokens.map((t, idx) => {
    const id = `opt_${idx + 1}`;
    if (t.isCorrect) correctOptionId = id;
    return {
      id,
      shape: t.shape,
      color: t.color,
    };
  });

  return {
    type: 'pattern_sequence',
    title: 'KRYPTON HUMAN CHECK · PATTERN SEQUENCE',
    prompt: 'اختر الشكل الذي يكمل التسلسل',
    instruction: {
      ar: 'اختر الرمز الصحيح الذي يكمل النمط المتسلسل',
      en: 'Select the shape that completes the visual sequence',
      fr: 'Sélectionnez la forme qui complète la suite logique',
    },
    sequence,
    options,
    correctAnswerSpec: {
      type: 'pattern_sequence',
      optionId: correctOptionId,
    },
  };
}

function generateMathChallenge(): GeneratedChallengePayload {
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
    b = 2 + crypto.randomInt(0, a - 3);
    res = a - b;
  } else {
    a = 2 + crypto.randomInt(0, 6);
    b = 2 + crypto.randomInt(0, 8);
    res = a * b;
  }

  const equation = `${a} ${op} ${b} = ?`;
  const distractors = new Set<number>();
  while (distractors.size < 3) {
    const delta = crypto.randomInt(1, 6) * (crypto.randomInt(0, 2) === 0 ? 1 : -1);
    const candidate = res + delta;
    if (candidate > 0 && candidate !== res) {
      distractors.add(candidate);
    }
  }

  const allNumbers = shuffle([res, ...Array.from(distractors)]);
  let correctOptionId = '';
  const options: KryptonChallengeOption[] = allNumbers.map((num, idx) => {
    const id = `opt_${idx + 1}`;
    if (num === res) correctOptionId = id;
    return {
      id,
      label: String(num),
    };
  });

  return {
    type: 'math',
    title: 'KRYPTON HUMAN CHECK · QUICK MATH',
    prompt: `التحقق البشري: ${equation}`,
    instruction: {
      ar: `حل العملية الحسابية التالية: ${equation}`,
      en: `Solve the simple calculation: ${equation}`,
      fr: `Résolvez le calcul suivant : ${equation}`,
    },
    options,
    correctAnswerSpec: {
      type: 'math',
      optionId: correctOptionId,
      numericValue: String(res),
    },
  };
}

function pruneLocalChallenges(nowMs: number): void {
  const db = getDb();
  const cutoff = nowMs - 60 * 60 * 1000;
  db.humanChallenges = db.humanChallenges.filter((c) => {
    const exp = new Date(c.expiresAt).getTime();
    return Number.isFinite(exp) && exp > cutoff;
  });
  if (db.humanChallenges.length > 500) {
    db.humanChallenges = db.humanChallenges.slice(0, 500);
  }
}

export async function createServerHumanChallenge(
  req: Request,
  res: Response,
  allowedTypes?: KryptonChallengeType[]
): Promise<HumanChallenge> {
  const sessionId = getOrCreateChallengeSession(req, res);
  const filteredTypes = Array.isArray(allowedTypes)
    ? allowedTypes.filter((t) => VALID_CHALLENGE_TYPES.includes(t))
    : [];
  const pool = filteredTypes.length > 0 ? filteredTypes : VALID_CHALLENGE_TYPES;
  const chosenType = pool[crypto.randomInt(0, pool.length)];

  let payload: GeneratedChallengePayload;
  switch (chosenType) {
    case 'image_select':
      payload = generateImageSelectChallenge();
      break;
    case 'color_match':
      payload = generateColorMatchChallenge();
      break;
    case 'size_order':
      payload = generateSizeOrderChallenge();
      break;
    case 'pattern_sequence':
      payload = generatePatternSequenceChallenge();
      break;
    case 'math':
    default:
      payload = generateMathChallenge();
      break;
  }

  const challengeId = crypto.randomUUID();
  const challengeKey = generateChallengeKey();
  const challengeKeyHash = sha256Hex(challengeKey);
  const nowMs = Date.now();
  const createdAt = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + CHALLENGE_TTL_MS).toISOString();

  const record: StoredHumanChallengeRecord = {
    id: challengeId,
    sessionId,
    challengeType: payload.type,
    challengeKeyHash,
    correctAnswerJson: JSON.stringify(payload.correctAnswerSpec),
    status: 'active',
    attempts: 0,
    maxAttempts: CHALLENGE_MAX_ATTEMPTS,
    proofTokenHash: null,
    expiresAt,
    verifiedAt: null,
    usedAt: null,
    createdAt,
  };

  let persistedInSupabase = false;
  if (isSupabaseConfigured()) {
    await revokePendingChallengesInSupabase(sessionId).catch(() => {});
    const created = await createHumanChallengeInSupabase(record).catch(() => ({
      ok: false,
    }));
    persistedInSupabase = Boolean(created.ok);
  }

  if (!persistedInSupabase) {
    const db = getDb();
    pruneLocalChallenges(nowMs);
    for (const existing of db.humanChallenges) {
      if (
        existing.sessionId === sessionId &&
        (existing.status === 'active' || existing.status === 'verified')
      ) {
        existing.status = 'revoked';
      }
    }
    db.humanChallenges.unshift(record);
    saveDb();
  }

  return {
    challengeId,
    challengeKey,
    type: payload.type,
    title: payload.title,
    prompt: payload.prompt,
    instruction: payload.instruction,
    expiresAt,
    expiresInSeconds: Math.floor(CHALLENGE_TTL_MS / 1000),
    maxAttempts: CHALLENGE_MAX_ATTEMPTS,
    multiSelect: payload.multiSelect,
    orderMode: payload.orderMode,
    target: payload.target,
    sequence: payload.sequence,
    options: payload.options,
  };
}

export interface ChallengeAnswerPayload {
  optionId?: string;
  selectedIds?: string[];
  orderedIds?: string[];
  text?: string;
}

export type VerifyChallengeAnswerResult =
  | {
      ok: true;
      challengeProof: string;
      expiresAt: string;
      expiresInSeconds: number;
    }
  | {
      ok: false;
      statusCode: number;
      status:
        | 'wrong_answer'
        | 'locked'
        | 'expired'
        | 'invalid_session'
        | 'invalid_key'
        | 'invalid_state'
        | 'not_found';
      attemptsRemaining: number;
      locked: boolean;
      expired: boolean;
      nextChallengeKey?: string;
      error: string;
    };

function evaluateAnswer(
  spec: CorrectAnswerSpec,
  answer: ChallengeAnswerPayload
): boolean {
  switch (spec.type) {
    case 'image_select': {
      if (!Array.isArray(answer.selectedIds)) return false;
      const submitted = Array.from(
        new Set(
          answer.selectedIds
            .map((v) => String(v).trim())
            .filter(Boolean)
        )
      ).sort();
      if (submitted.length !== spec.correctIds.length) return false;
      return submitted.every((id, idx) => id === spec.correctIds[idx]);
    }
    case 'size_order': {
      if (!Array.isArray(answer.orderedIds)) return false;
      const submitted = answer.orderedIds.map((v) => String(v).trim()).filter(Boolean);
      const uniqueCount = new Set(submitted).size;
      if (
        submitted.length !== spec.orderedIds.length ||
        uniqueCount !== spec.orderedIds.length
      ) {
        return false;
      }
      return submitted.every((id, idx) => id === spec.orderedIds[idx]);
    }
    case 'color_match':
    case 'pattern_sequence': {
      const submitted = typeof answer.optionId === 'string' ? answer.optionId.trim() : '';
      return Boolean(submitted && submitted === spec.optionId);
    }
    case 'math': {
      const opt = typeof answer.optionId === 'string' ? answer.optionId.trim() : '';
      const txt = typeof answer.text === 'string' ? answer.text.trim() : '';
      return Boolean(
        (opt && opt === spec.optionId) || (txt && txt === spec.numericValue)
      );
    }
    default:
      return false;
  }
}

async function loadChallengeRecord(
  challengeId: string
): Promise<{ record: StoredHumanChallengeRecord | null; source: 'supabase' | 'local' }> {
  if (isSupabaseConfigured()) {
    const row = await findHumanChallengeByIdInSupabase(challengeId).catch(() => null);
    if (row) {
      return { record: row, source: 'supabase' };
    }
  }
  const db = getDb();
  const local = db.humanChallenges.find((c) => c.id === challengeId) || null;
  return { record: local, source: 'local' };
}

export async function verifyHumanChallengeAnswer(params: {
  req: Request;
  challengeId: string;
  challengeKey?: string;
  answer: ChallengeAnswerPayload;
}): Promise<VerifyChallengeAnswerResult> {
  const sessionId = readChallengeSessionFromReq(params.req);
  if (!sessionId) {
    return {
      ok: false,
      statusCode: 403,
      status: 'invalid_session',
      attemptsRemaining: 0,
      locked: false,
      expired: false,
      error:
        'جلسة التحقق غير صالحة أو منتهية. اضغط تحديث للحصول على تحدٍّ جديد.',
    };
  }

  const challengeId = params.challengeId.trim();
  if (!challengeId) {
    return {
      ok: false,
      statusCode: 400,
      status: 'not_found',
      attemptsRemaining: 0,
      locked: false,
      expired: false,
      error: 'معرّف التحدي مطلوب.',
    };
  }

  if (inFlightChallengeIds.has(challengeId)) {
    return {
      ok: false,
      statusCode: 409,
      status: 'invalid_state',
      attemptsRemaining: 0,
      locked: false,
      expired: false,
      error: 'طلب التحقق قيد المعالجة بالفعل.',
    };
  }

  inFlightChallengeIds.add(challengeId);
  try {
    const { record, source } = await loadChallengeRecord(challengeId);
    if (!record) {
      return {
        ok: false,
        statusCode: 404,
        status: 'not_found',
        attemptsRemaining: 0,
        locked: false,
        expired: true,
        error: 'التحدي غير موجود أو انتهت صلاحيته. اطلب تحدياً جديداً.',
      };
    }

    if (record.sessionId !== sessionId) {
      return {
        ok: false,
        statusCode: 403,
        status: 'invalid_session',
        attemptsRemaining: 0,
        locked: false,
        expired: false,
        error: 'جلسة التحقق لا تطابق هذا التحدي. يرجى طلب تحدٍّ جديد.',
      };
    }

    if (record.status === 'locked') {
      return {
        ok: false,
        statusCode: 423,
        status: 'locked',
        attemptsRemaining: 0,
        locked: true,
        expired: false,
        error:
          'تم استنفاد جميع المحاولات لهذا التحدي. اضغط تحدٍّ جديد للمتابعة.',
      };
    }

    if (record.status === 'used' || record.status === 'revoked' || record.status === 'verified') {
      return {
        ok: false,
        statusCode: 409,
        status: 'invalid_state',
        attemptsRemaining: 0,
        locked: false,
        expired: true,
        error:
          'تم استهلاك أو استبدال هذا التحدي. اضغط تحديث للحصول على تحدٍّ جديد.',
      };
    }

    const nowMs = Date.now();
    const expiresMs = new Date(record.expiresAt).getTime();
    if (record.status === 'expired' || !Number.isFinite(expiresMs) || expiresMs <= nowMs) {
      if (record.status !== 'expired') {
        if (source === 'supabase') {
          await updateChallengeAttemptInSupabase(
            record.id,
            record.status,
            record.attempts,
            'expired'
          ).catch(() => {});
        } else {
          record.status = 'expired';
          saveDb();
        }
      }
      return {
        ok: false,
        statusCode: 410,
        status: 'expired',
        attemptsRemaining: 0,
        locked: false,
        expired: true,
        error:
          'انتهت مهلة التحدي (3 دقائق). اضغط تحديث للحصول على تحدٍّ جديد.',
      };
    }

    if (record.challengeKeyHash) {
      const providedKey = typeof params.challengeKey === 'string' ? params.challengeKey.trim() : '';
      const providedKeyHash = providedKey ? sha256Hex(providedKey) : '';
      if (!providedKeyHash || !timingSafeHexEqual(providedKeyHash, record.challengeKeyHash)) {
        return {
          ok: false,
          statusCode: 403,
          status: 'invalid_key',
          attemptsRemaining: Math.max(0, record.maxAttempts - record.attempts),
          locked: false,
          expired: false,
          error:
            'مفتاح التحقق الديناميكي غير صالح أو تم استبداله. اطلب تحدياً جديداً.',
        };
      }
    }

    let spec: CorrectAnswerSpec;
    try {
      spec = JSON.parse(record.correctAnswerJson) as CorrectAnswerSpec;
    } catch {
      return {
        ok: false,
        statusCode: 500,
        status: 'invalid_state',
        attemptsRemaining: 0,
        locked: false,
        expired: true,
        error: 'تعذر قراءة بيانات التحدي.',
      };
    }

    const rotatedKey = generateChallengeKey();
    const rotatedKeyHash = sha256Hex(rotatedKey);

    const isCorrect = evaluateAnswer(spec, params.answer);
    if (!isCorrect) {
      const nextAttempts = record.attempts + 1;
      const locked = nextAttempts >= record.maxAttempts;
      const nextStatus: StoredHumanChallengeRecord['status'] = locked
        ? 'locked'
        : 'active';
      const attemptsRemaining = Math.max(0, record.maxAttempts - nextAttempts);

      if (source === 'supabase') {
        const updated = await updateChallengeAttemptInSupabase(
          record.id,
          'active',
          nextAttempts,
          nextStatus,
          rotatedKeyHash
        ).catch(() => false);
        if (!updated) {
          return {
            ok: false,
            statusCode: 409,
            status: 'invalid_state',
            attemptsRemaining: 0,
            locked: false,
            expired: false,
            error: 'تغيّرت حالة التحدي بالتزامن. اطلب تحدياً جديداً.',
          };
        }
      } else {
        record.attempts = nextAttempts;
        record.status = nextStatus;
        record.challengeKeyHash = rotatedKeyHash;
        saveDb();
      }

      return {
        ok: false,
        statusCode: locked ? 423 : 400,
        status: locked ? 'locked' : 'wrong_answer',
        attemptsRemaining,
        locked,
        expired: false,
        nextChallengeKey: locked ? undefined : rotatedKey,
        error: locked
          ? 'تجاوزت الحد الأقصى للمحاولات (3). اضغط على تحدٍّ جديد.'
          : `إجابة غير صحيحة. المحاولات المتبقية: ${attemptsRemaining}`,
      };
    }

    const proofSecret = crypto.randomBytes(24).toString('base64url');
    const challengeProof = `${record.id}.${proofSecret}`;
    const proofTokenHash = sha256Hex(challengeProof);
    const verifiedAtIso = new Date(nowMs).toISOString();

    if (source === 'supabase') {
      const marked = await markChallengeVerifiedInSupabase(
        record.id,
        proofTokenHash,
        verifiedAtIso,
        rotatedKeyHash
      ).catch(() => false);
      if (!marked) {
        return {
          ok: false,
          statusCode: 409,
          status: 'invalid_state',
          attemptsRemaining: 0,
          locked: false,
          expired: true,
          error: 'تعذر اعتماد التحدي لأن حالته تغيرت. اطلب تحدياً جديداً.',
        };
      }
    } else {
      if (record.status !== 'active') {
        return {
          ok: false,
          statusCode: 409,
          status: 'invalid_state',
          attemptsRemaining: 0,
          locked: false,
          expired: true,
          error: 'تم استهلاك التحدي مسبقاً.',
        };
      }
      record.status = 'verified';
      record.proofTokenHash = proofTokenHash;
      record.verifiedAt = verifiedAtIso;
      record.challengeKeyHash = rotatedKeyHash;
      saveDb();
    }

    return {
      ok: true,
      challengeProof,
      expiresAt: record.expiresAt,
      expiresInSeconds: Math.max(1, Math.floor((expiresMs - nowMs) / 1000)),
    };
  } finally {
    inFlightChallengeIds.delete(challengeId);
  }
}

export async function verifyHumanCaptcha(params: {
  req?: Request;
  challengeProof?: string;
  turnstileToken?: string;
  challengeToken?: string;
  challengeAnswer?: string;
  remoteIp?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const turnstileToken = (params.turnstileToken || '').trim();
  if (turnstileToken) {
    const cfRes = await verifyCloudflareTurnstileToken(turnstileToken, params.remoteIp);
    if (!cfRes.ok) {
      return cfRes;
    }
    return { ok: true };
  }

  const proof = (
    params.challengeProof ||
    ''
  ).trim();

  if (!proof) {
    return {
      ok: false,
      error: 'يرجى إكمال التحقق البشري (Cloudflare Turnstile أو KRYPTON HUMAN CHECK) والضغط على تحقق أولاً.',
    };
  }

  const dotIdx = proof.indexOf('.');
  if (dotIdx <= 0 || dotIdx === proof.length - 1) {
    return {
      ok: false,
      error: 'رمز إثبات التحقق البشري غير صالح.',
    };
  }
  const challengeId = proof.slice(0, dotIdx);

  const sessionId = readChallengeSessionFromReq(params.req);
  if (!sessionId) {
    return {
      ok: false,
      error: 'جلسة التحقق البشري مفقودة أو منتهية. يرجى إعادة التحقق.',
    };
  }

  if (inFlightChallengeIds.has(challengeId)) {
    return {
      ok: false,
      error: 'يتم معالجة إثبات التحقق بالفعل. يرجى تحديث التحدي.',
    };
  }

  inFlightChallengeIds.add(challengeId);
  try {
    const { record, source } = await loadChallengeRecord(challengeId);
    if (!record) {
      return {
        ok: false,
        error: 'رمز التحقق غير موجود أو منتهي الصلاحية.',
      };
    }

    if (record.sessionId !== sessionId) {
      return {
        ok: false,
        error: 'جلسة التحقق لا تطابق هذا الإثبات الأمني.',
      };
    }

    if (record.status === 'used') {
      return {
        ok: false,
        error: 'تم استخدام إثبات التحقق البشري مسبقاً. يرجى إكمال تحدٍّ جديد.',
      };
    }

    if (record.status !== 'verified' || !record.proofTokenHash) {
      return {
        ok: false,
        error: 'لم يتم اعتماد هذا التحدي بعد أو تم إلغاؤه. أكمل تحدياً جديداً.',
      };
    }

    const nowMs = Date.now();
    const expiresMs = new Date(record.expiresAt).getTime();
    if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) {
      if (source === 'supabase') {
        await updateChallengeAttemptInSupabase(
          record.id,
          record.status,
          record.attempts,
          'expired'
        ).catch(() => {});
      } else {
        record.status = 'expired';
        saveDb();
      }
      return {
        ok: false,
        error: 'انتهت صلاحية إثبات التحقق البشري. يرجى طلب تحدٍّ جديد.',
      };
    }

    const providedHash = sha256Hex(proof);
    const providedBuf = Buffer.from(providedHash, 'hex');
    const storedBuf = Buffer.from(record.proofTokenHash, 'hex');
    if (
      providedBuf.length === 0 ||
      providedBuf.length !== storedBuf.length ||
      !crypto.timingSafeEqual(providedBuf, storedBuf)
    ) {
      return {
        ok: false,
        error: 'توقيع إثبات التحقق البشري غير صحيح.',
      };
    }

    const usedAtIso = new Date(nowMs).toISOString();
    if (source === 'supabase') {
      const consumed = await consumeVerifiedChallengeInSupabase(
        record.id,
        record.proofTokenHash,
        usedAtIso
      ).catch(() => false);
      if (!consumed) {
        return {
          ok: false,
          error: 'تم استهلاك إثبات التحقق مسبقاً أو انتهت صلاحيته.',
        };
      }
    } else {
      if (record.status !== 'verified') {
        return {
          ok: false,
          error: 'تم استهلاك إثبات التحقق مسبقاً.',
        };
      }
      record.status = 'used';
      record.usedAt = usedAtIso;
      saveDb();
    }

    return { ok: true };
  } finally {
    inFlightChallengeIds.delete(challengeId);
  }
}
