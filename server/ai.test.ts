import assert from 'node:assert/strict';
import test from 'node:test';
import type { Complaint, KnowledgeBaseItem } from '../src/types/krypton.ts';
import {
  classifyKryptonIntent,
  generateKryptonAiReply,
  semanticSearchKnowledgeBase,
} from './ai.ts';
import { DEFAULT_AI_SETTINGS } from './store.ts';

const baseUserContext: {
  signedIn: boolean;
  username?: string;
  ffPoints?: number;
  pubgPoints?: number;
  referralCode?: string;
  complaints: Complaint[];
} = {
  signedIn: false,
  ffPoints: 0,
  pubgPoints: 0,
  complaints: [],
};

const sampleKb = DEFAULT_AI_SETTINGS.knowledgeBase || [];

async function ask(
  message: string,
  options?: {
    history?: { role: 'user' | 'assistant'; text: string; createdAt: string }[];
    knowledgeBase?: KnowledgeBaseItem[];
    userContext?: typeof baseUserContext;
  }
) {
  const res = await generateKryptonAiReply({
    message,
    history: options?.history || [],
    userContext: options?.userContext || baseUserContext,
    knowledgeBase: options?.knowledgeBase ?? sampleKb,
  });
  assert.equal(res.ok, true, `Expected ok response for "${message}"`);
  if (!res.ok) throw new Error('Unexpected failure');
  return res;
}

// ==================================================
// 1. MANDATORY CORE QUESTIONS TEST SUITE
// ==================================================

test('Q1: من أنت؟ -> identity without confusing with UID Checker', async () => {
  const res = await ask('من أنت؟');
  assert.equal(res.intent, 'identity');
  assert.equal(res.language, 'ar');
  assert.match(res.reply, /KRYPTON AI/);
  assert.match(res.reply, /KRYPTON/);
});

test('Q2: من مطورك؟ -> developer_tech without inventing external AI vendors', async () => {
  const res = await ask('من مطورك؟');
  assert.equal(res.intent, 'developer_tech');
  assert.match(res.reply, /KRYPTON AI/);
  assert.match(res.reply, /KRYPTON/);
  assert.match(res.reply, /تطويري|تهيئتي/);
  assert.doesNotMatch(res.reply, /Google|OpenAI|Anthropic|Meta/);
});

test('Q3: هل أنت Gemini؟ -> honest denial and real architecture explanation', async () => {
  const res = await ask('هل أنت Gemini؟');
  assert.equal(res.intent, 'developer_tech');
  assert.match(res.reply, /لا، لست Gemini/);
  assert.match(res.reply, /Krypton AI Engine/);
});

test('Q4: ما هي منصة KRYPTON؟ -> dual-game platform overview without store', async () => {
  const res = await ask('ما هي منصة KRYPTON؟');
  assert.equal(res.intent, 'platform_services');
  assert.match(res.reply, /Free Fire/);
  assert.match(res.reply, /PUBG/);
  assert.match(res.reply, /DNA/);
});

test('Q5: هل يوجد شحن جواهر أو فليكسي؟ -> clear confirmation that store/Flexy was removed', async () => {
  const res = await ask('هل يوجد شحن جواهر أو الدفع عبر فليكسي؟');
  assert.equal(res.intent, 'platform_services');
  assert.match(res.reply, /إزالة متجر الجواهر|Flexy Ooredoo/);
});

test('Q6: هل تحتاج إلى كلمة مرور لفحص UID؟ -> clear security denial', async () => {
  const res = await ask('هل تحتاج إلى كلمة مرور لفحص UID؟');
  assert.equal(res.intent, 'account_uid');
  assert.match(res.reply, /لا/);
  assert.match(res.reply, /UID/);
  assert.match(res.reply, /كلمة مرور|OTP/);
});

test('Q7: ما هو قسم PUBG Mobile وبطاقة KRYPTON DNA؟ -> dedicated PUBG & DNA intents', async () => {
  const pubgRes = await ask('كيف أفحص حساب PUBG Mobile في /pubg؟');
  assert.equal(pubgRes.intent, 'pubg_game');
  assert.match(pubgRes.reply, /PUBG Mobile/);

  const dnaRes = await ask('كم تكلفة بطاقة KRYPTON DNA؟');
  assert.equal(dnaRes.intent, 'dna_cards');
  assert.match(dnaRes.reply, /5/);
  assert.match(dnaRes.reply, /PNG/);
});

test('Q8: هل تستطيع تحليل الصور؟ -> honest denial (text-only chat)', async () => {
  const res = await ask('هل تستطيع تحليل الصور؟');
  assert.equal(res.intent, 'developer_tech');
  assert.match(res.reply, /لا/);
  assert.match(res.reply, /بالنصوص فقط|تحلل الصور/);
});

test('Q9: ما الخدمات التي لا تدعمها؟ -> explicitly lists removed store & unsupported services', async () => {
  const res = await ask('ما الخدمات التي لا تدعمها؟');
  assert.equal(res.intent, 'developer_tech');
  assert.match(res.reply, /غير المدعومة|إزالة المتجر/);
  assert.match(res.reply, /تحليل الصور/);
});

// ==================================================
// 2. INTENT ISOLATION, DARJA, FRENCH & ENGLISH ACCURACY
// ==================================================

test('Algerian Darja & typos understood accurately without topic bleed', async () => {
  const res = await ask('كيفاش نفحص حساب بلا باسورد؟');
  assert.equal(res.intent, 'account_uid');
  assert.match(res.reply, /لا/);
  assert.match(res.reply, /UID/);
});

test('French language detection and accurate identity/platform responses', async () => {
  const q1 = await ask('Qui es-tu ?');
  assert.equal(q1.intent, 'identity');
  assert.equal(q1.language, 'fr');
  assert.match(q1.reply, /KRYPTON AI/);

  const q2 = await ask('Est-ce que tu es Gemini ?');
  assert.equal(q2.intent, 'developer_tech');
  assert.equal(q2.language, 'fr');
  assert.match(q2.reply, /Non, je ne suis pas Gemini/);
});

test('English language detection and accurate responses', async () => {
  const q1 = await ask('Who developed you?');
  assert.equal(q1.intent, 'developer_tech');
  assert.equal(q1.language, 'en');
  assert.match(q1.reply, /KRYPTON/);

  const q2 = await ask('What is KRYPTON?');
  assert.equal(q2.intent, 'platform_services');
  assert.equal(q2.language, 'en');
  assert.match(q2.reply, /Free Fire/);
  assert.match(q2.reply, /PUBG/);
});

test('Unknown general knowledge never hallucinates or dumps UID Checker info', async () => {
  const res = await ask('ما هي عاصمة دولة موزمبيق وكم عدد سكانها اليوم؟');
  assert.equal(res.intent, 'general_knowledge');
  assert.match(res.reply, /لا أملك معلومة مؤكدة/);
  assert.doesNotMatch(res.reply, /270 د\.ج/);
});

test('Greeting and ambiguous queries handled properly', async () => {
  const g = await ask('السلام عليكم');
  assert.equal(g.intent, 'greeting_chat');
  assert.match(g.reply, /KRYPTON AI/);

  const a = await ask('مساعدة');
  assert.equal(a.intent, 'ambiguous');
  assert.match(a.reply, /توضيح|تحتاج/);
});

// ==================================================
// 3. ADMIN KNOWLEDGE BASE PRIORITY & ISOLATION
// ==================================================

test('Admin-added KB item takes strict priority and inactive items are ignored', async () => {
  const customKb: KnowledgeBaseItem[] = [
    ...sampleKb,
    {
      id: 'kb-admin-dna-event',
      question: 'ما هو تحديث بطاقة DNA الأسبوعي؟',
      answer: 'تحديث رسمي: تصميم بطاقات DNA يدعم شعارات الكلان الكاملة لـ PUBG وFree Fire.',
      category: 'dna',
      keywords: ['تحديث', 'بطاقة', 'كلان'],
      source: 'admin',
      active: true,
    },
    {
      id: 'kb-inactive-test',
      question: 'هل يوجد نقاط مجانية بلا حدود؟',
      answer: 'هذا العنصر معطل ولا يجب أن يظهر.',
      category: 'points',
      source: 'admin',
      active: false,
    },
  ];

  const promoRes = await ask('ما هو تحديث بطاقة DNA والكلان؟', {
    knowledgeBase: customKb,
  });
  assert.match(promoRes.reply, /شعارات الكلان/);

  const inactiveSearch = semanticSearchKnowledgeBase(
    'هل يوجد نقاط مجانية بلا حدود؟',
    'points_referrals',
    customKb
  );
  assert.equal(
    inactiveSearch.some((m) => m.item.id === 'kb-inactive-test'),
    false
  );
});

// ==================================================
// 4. CONTEXT MEMORY & USER WALLET/COMPLAINT ISOLATION
// ==================================================

test('Follow-up requests preserve topic and switch language cleanly', async () => {
  const history = [
    {
      role: 'user' as const,
      text: 'ما هي منصة KRYPTON؟',
      createdAt: new Date().toISOString(),
    },
    {
      role: 'assistant' as const,
      text: 'منصة KRYPTON متخصصة في فحص حسابات Free Fire وPUBG Mobile...',
      createdAt: new Date().toISOString(),
    },
  ];

  const followUp = await ask('en français', { history });
  assert.equal(followUp.intent, 'platform_services');
  assert.equal(followUp.language, 'fr');
  assert.match(followUp.reply, /KRYPTON est une plateforme/);

  const nextTopic = await ask('من أنت؟', { history });
  assert.equal(nextTopic.intent, 'identity');
  assert.match(nextTopic.reply, /KRYPTON AI/);
});

test('Signed-in user sees their own wallet balances and complaints while guests do not', async () => {
  const signedOutRes = await ask('ما هي حالة شكوتي CMP-AABB11؟');
  assert.match(signedOutRes.reply, /غير مسجّل الدخول|تسجيل الدخول/);

  const signedInRes = await ask('كم رصيد نقاطي ورمز الإحالة؟', {
    userContext: {
      signedIn: true,
      username: 'Anis',
      ffPoints: 25,
      pubgPoints: 15,
      referralCode: 'KRP-TEST99',
      complaints: [],
    },
  });
  assert.equal(signedInRes.intent, 'points_referrals');
  assert.match(signedInRes.reply, /25/);
  assert.match(signedInRes.reply, /15/);
  assert.match(signedInRes.reply, /KRP-TEST99/);
});

test('Intent classification covers core KRYPTON intents accurately', () => {
  assert.equal(classifyKryptonIntent('من أنت؟').intent, 'identity');
  assert.equal(classifyKryptonIntent('من مطورك؟').intent, 'developer_tech');
  assert.equal(classifyKryptonIntent('ما هي منصة KRYPTON؟').intent, 'platform_services');
  assert.equal(classifyKryptonIntent('ما هي لعبة Free Fire؟').intent, 'freefire_game');
  assert.equal(classifyKryptonIntent('كيف أفحص حساب PUBG؟').intent, 'pubg_game');
  assert.equal(classifyKryptonIntent('ماذا يقدم فاحص Free Fire؟').intent, 'account_uid');
  assert.equal(classifyKryptonIntent('كم رصيد نقاطي؟').intent, 'points_referrals');
  assert.equal(classifyKryptonIntent('كيف أصمم بطاقة KRYPTON DNA؟').intent, 'dna_cards');
  assert.equal(classifyKryptonIntent('ما هي عاصمة البرازيل؟').intent, 'general_knowledge');
  assert.equal(classifyKryptonIntent('ما الفرق بين REST API و GraphQL؟').intent, 'technical_programming');
  assert.equal(classifyKryptonIntent('مرحبا').intent, 'greeting_chat');
});
