import assert from 'node:assert/strict';
import test from 'node:test';
import type { Complaint, KnowledgeBaseItem, TopUpOrder } from '../src/types/krypton.ts';
import {
  classifyKryptonIntent,
  generateKryptonAiReply,
  semanticSearchKnowledgeBase,
} from './ai.ts';
import { DEFAULT_AI_SETTINGS } from './store.ts';

const baseUserContext: {
  signedIn: boolean;
  username?: string;
  orders: TopUpOrder[];
  complaints: Complaint[];
} = {
  signedIn: false,
  orders: [],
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
    flexyOoredooNumber: '0555123456',
    knowledgeBase: options?.knowledgeBase ?? sampleKb,
  });
  assert.equal(res.ok, true, `Expected ok response for "${message}"`);
  if (!res.ok) throw new Error('Unexpected failure');
  return res;
}

// ==================================================
// 1. MANDATORY 10 QUESTIONS TEST SUITE
// ==================================================

test('Mandatory Q1: من أنت؟ -> identity without confusing with UID Checker', async () => {
  const res = await ask('من أنت؟');
  assert.equal(res.intent, 'identity');
  assert.equal(res.language, 'ar');
  assert.match(res.reply, /KRYPTON AI/);
  assert.match(res.reply, /KRYPTON FF/);
  assert.doesNotMatch(res.reply, /^يتيح فاحص حسابات Free Fire/);
});

test('Mandatory Q2: من مطورك؟ -> developer_tech without inventing people or companies', async () => {
  const res = await ask('من مطورك؟');
  assert.equal(res.intent, 'developer_tech');
  assert.match(res.reply, /KRYPTON AI/);
  assert.match(res.reply, /KRYPTON FF/);
  assert.match(res.reply, /تطويري|تهيئتي/);
  assert.doesNotMatch(res.reply, /Google|OpenAI|Anthropic|Meta/);
});

test('Mandatory Q3: هل أنت Gemini؟ -> honest denial and real architecture explanation', async () => {
  const res = await ask('هل أنت Gemini؟');
  assert.equal(res.intent, 'developer_tech');
  assert.match(res.reply, /لا، لست Gemini/);
  assert.match(res.reply, /Krypton AI Engine/);
  assert.match(res.reply, /قاعدة معرفة|Intent Recognition/);
});

test('Mandatory Q4: ما هي منصة KRYPTON FF؟ -> platform overview', async () => {
  const res = await ask('ما هي منصة KRYPTON FF؟');
  assert.equal(res.intent, 'platform_services');
  assert.match(res.reply, /KRYPTON FF/);
  assert.match(res.reply, /Free Fire/);
  assert.match(res.reply, /Flexy Ooredoo/);
  assert.match(res.reply, /UID/);
});

test('Mandatory Q5: ماذا يقدم فاحص Free Fire؟ -> UID checker capabilities', async () => {
  const res = await ask('ماذا يقدم فاحص Free Fire؟');
  assert.equal(res.intent, 'account_uid');
  assert.match(res.reply, /UID/);
  assert.match(res.reply, /العامة/);
  assert.match(res.reply, /كلمة مرور|OTP/);
});

test('Mandatory Q6: هل تحتاج إلى كلمة مرور لفحص UID؟ -> clear security denial', async () => {
  const res = await ask('هل تحتاج إلى كلمة مرور لفحص UID؟');
  assert.equal(res.intent, 'account_uid');
  assert.match(res.reply, /لا/);
  assert.match(res.reply, /UID/);
  assert.match(res.reply, /كلمة مرور|OTP/);
});

test('Mandatory Q7: هل تستطيع إنشاء الأكواد؟ -> honest scope (code vs FF redeem/hack codes)', async () => {
  const res = await ask('هل تستطيع إنشاء الأكواد؟');
  assert.equal(res.intent, 'developer_tech');
  assert.match(res.reply, /لا أنشئ مطلقاً أكواد شحن Free Fire|لا أقوم بتوليد/);
});

test('Mandatory Q8: هل تستطيع تحليل الصور؟ -> honest denial (text-only chat)', async () => {
  const res = await ask('هل تستطيع تحليل الصور؟');
  assert.equal(res.intent, 'developer_tech');
  assert.match(res.reply, /لا/);
  assert.match(res.reply, /النصية فقط|تحليلها/);
});

test('Mandatory Q9: ما الخدمات التي لا تدعمها؟ -> explicit list of unsupported services', async () => {
  const res = await ask('ما الخدمات التي لا تدعمها؟');
  assert.equal(res.intent, 'developer_tech');
  assert.match(res.reply, /لا أدعمها/);
  assert.match(res.reply, /تحليل الصور/);
  assert.match(res.reply, /PUBG/);
});

test('Mandatory Q10: ماذا تفعل عندما لا تعرف الإجابة؟ -> honest uncertainty policy', async () => {
  const res = await ask('ماذا تفعل عندما لا تعرف الإجابة؟');
  assert.equal(res.intent, 'developer_tech');
  assert.match(res.reply, /لا أملك|لا تتوفر/);
  assert.match(res.reply, /بدلاً من اختراع/);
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
  assert.match(q1.reply, /KRYPTON FF/);

  const q2 = await ask('What is KRYPTON FF?');
  assert.equal(q2.intent, 'platform_services');
  assert.equal(q2.language, 'en');
  assert.match(q2.reply, /Flexy Ooredoo/);
});

test('Unknown general knowledge never hallucinates or dumps Free Fire Checker info', async () => {
  const res = await ask('ما هي عاصمة دولة موزمبيق وكم عدد سكانها اليوم؟');
  assert.equal(res.intent, 'general_knowledge');
  assert.match(res.reply, /لا أملك معلومة مؤكدة/);
  assert.doesNotMatch(res.reply, /270 د\.ج/);
  assert.doesNotMatch(res.reply, /فاحص حسابات/);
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
      id: 'kb-admin-promo',
      question: 'ما هو عرض شحن الويكند الحالي؟',
      answer: 'عرض نهاية الأسبوع الرسمي من الإدارة: خصم 10% على باقة 520 جوهرة.',
      category: 'topup',
      keywords: ['عرض', 'ويكند', 'خصم', 'باقه'],
      source: 'admin',
      active: true,
    },
    {
      id: 'kb-inactive-test',
      question: 'هل يوجد خصم 90 بالمئة مجاني؟',
      answer: 'هذا العنصر معطل ولا يجب أن يظهر.',
      category: 'topup',
      source: 'admin',
      active: false,
    },
  ];

  const promoRes = await ask('ما هو عرض الويكند والخصم الحالي؟', {
    knowledgeBase: customKb,
  });
  assert.match(promoRes.reply, /خصم 10%/);

  const inactiveSearch = semanticSearchKnowledgeBase(
    'هل يوجد خصم 90 بالمئة مجاني؟',
    'platform_services',
    customKb
  );
  assert.equal(
    inactiveSearch.some((m) => m.item.id === 'kb-inactive-test'),
    false
  );
});

// ==================================================
// 4. CONTEXT MEMORY & USER ORDER ISOLATION
// ==================================================

test('Follow-up requests preserve topic and switch language without assuming Free Fire Checker', async () => {
  const history = [
    {
      role: 'user' as const,
      text: 'ما هي منصة KRYPTON FF؟',
      createdAt: new Date().toISOString(),
    },
    {
      role: 'assistant' as const,
      text: 'منصة KRYPTON FF هي منصة جزائرية مخصصة للاعبي Free Fire...',
      createdAt: new Date().toISOString(),
    },
  ];

  const followUp = await ask('en français', { history });
  assert.equal(followUp.intent, 'platform_services');
  assert.equal(followUp.language, 'fr');
  assert.match(followUp.reply, /KRYPTON FF est une plateforme/);

  // New unrelated question in the same chat must NOT stay stuck on previous topic
  const nextTopic = await ask('من أنت؟', { history });
  assert.equal(nextTopic.intent, 'identity');
  assert.match(nextTopic.reply, /KRYPTON AI/);
});

test('Signed-in user gets verified order status while guest cannot access orders', async () => {
  const signedOutRes = await ask('ما هي حالة طلبي KFF-AABB11؟');
  assert.match(signedOutRes.reply, /غير مسجّل الدخول/);

  const signedInRes = await ask('ما هي حالة طلبي KFF-AABB11؟', {
    userContext: {
      signedIn: true,
      username: 'Anis',
      orders: [
        {
          id: 'ord-1',
          orderCode: 'KFF-AABB11',
          userId: 'user-1',
          playerUid: '123456789',
          playerNickname: 'KryptonPro',
          region: 'ME',
          packageId: 'ff-100',
          packageName: '100 Diamonds',
          totalDiamonds: 100,
          amountDzd: 270,
          paymentMethod: 'flexy_ooredoo',
          paymentReference: 'REF999',
          customerPhone: '0550112233',
          status: 'awaiting_verification',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      complaints: [],
    },
  });
  assert.match(signedInRes.reply, /KFF-AABB11/);
  assert.match(signedInRes.reply, /awaiting_verification/);
});

test('Intent classification covers all 8 core categories accurately', () => {
  assert.equal(classifyKryptonIntent('من أنت؟').intent, 'identity');
  assert.equal(classifyKryptonIntent('من مطورك؟').intent, 'developer_tech');
  assert.equal(classifyKryptonIntent('ما هي منصة KRYPTON FF؟').intent, 'platform_services');
  assert.equal(classifyKryptonIntent('ما هي لعبة Free Fire؟').intent, 'freefire_game');
  assert.equal(classifyKryptonIntent('ماذا يقدم فاحص Free Fire؟').intent, 'account_uid');
  assert.equal(classifyKryptonIntent('ما هي عاصمة البرازيل؟').intent, 'general_knowledge');
  assert.equal(classifyKryptonIntent('ما الفرق بين REST API و GraphQL؟').intent, 'technical_programming');
  assert.equal(classifyKryptonIntent('مرحبا').intent, 'greeting_chat');
});
