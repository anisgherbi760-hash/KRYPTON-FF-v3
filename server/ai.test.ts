import assert from 'node:assert/strict';
import test from 'node:test';
import type { Complaint, KnowledgeBaseItem } from '../src/types/krypton.ts';
import {
  classifyKryptonIntent,
  diagnoseKnownError,
  generateKryptonAiReply,
  getAiRuntimeMetrics,
  semanticSearchKnowledgeBase,
} from './ai.ts';
import { DEFAULT_AI_SETTINGS } from './store.ts';

const baseUserContext: {
  signedIn: boolean;
  username?: string;
  complaints: Complaint[];
} = {
  signedIn: false,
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
  assert.match(dnaRes.reply, /مجان/);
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
      question: 'هل يوجد تصميم بطاقة DNA سري غير مفعّل؟',
      answer: 'هذا العنصر معطل ولا يجب أن يظهر.',
      category: 'dna',
      source: 'admin',
      active: false,
    },
  ];

  const promoRes = await ask('ما هو تحديث بطاقة DNA والكلان؟', {
    knowledgeBase: customKb,
  });
  assert.match(promoRes.reply, /شعارات الكلان/);

  const inactiveSearch = semanticSearchKnowledgeBase(
    'هل يوجد تصميم بطاقة DNA سري غير مفعّل؟',
    'dna_cards',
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

test('Signed-in user sees their own complaints while guests do not', async () => {
  const signedOutRes = await ask('ما هي حالة شكوتي CMP-AABB11؟');
  assert.match(signedOutRes.reply, /غير مسجّل الدخول|تسجيل الدخول/);

  const signedInRes = await ask('ما هي حالة شكوتي CMP-AABB11؟', {
    userContext: {
      signedIn: true,
      username: 'Anis',
      complaints: [
        {
          id: 'cmp-1',
          complaintCode: 'CMP-AABB11',
          userId: 'u-1',
          userEmail: 'anis@krypton-ff.test',
          userName: 'Anis',
          category: 'account_checker',
          title: 'UID check delay',
          details: 'Checking delayed briefly',
          status: 'replied',
          aiAutoReplied: false,
          escalatedToAdmin: true,
          unreadByUser: true,
          messages: [],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
    },
  });
  assert.equal(signedInRes.intent, 'platform_services');
  assert.match(signedInRes.reply, /CMP-AABB11/);
});

test('Intent classification covers core KRYPTON intents accurately', () => {
  assert.equal(classifyKryptonIntent('من أنت؟').intent, 'identity');
  assert.equal(classifyKryptonIntent('من مطورك؟').intent, 'developer_tech');
  assert.equal(classifyKryptonIntent('ما هي منصة KRYPTON؟').intent, 'platform_services');
  assert.equal(classifyKryptonIntent('ما هي لعبة Free Fire؟').intent, 'freefire_game');
  assert.equal(classifyKryptonIntent('كيف أفحص حساب PUBG؟').intent, 'pubg_game');
  assert.equal(classifyKryptonIntent('ماذا يقدم فاحص Free Fire؟').intent, 'account_uid');
  assert.equal(classifyKryptonIntent('كيف أصمم بطاقة KRYPTON DNA؟').intent, 'dna_cards');
  assert.equal(classifyKryptonIntent('ما هي عاصمة البرازيل؟').intent, 'general_knowledge');
  assert.equal(classifyKryptonIntent('ما الفرق بين REST API و GraphQL؟').intent, 'technical_programming');
  assert.equal(classifyKryptonIntent('مرحبا').intent, 'greeting_chat');
});

// ==================================================
// 5. ERROR DIAGNOSIS, VERIFIED FACTS & FALLBACK TELEMETRY
// ==================================================

test('diagnoseKnownError distinguishes 504/NexFF, 503, 404, 429, 403 VPN vs Cloudflare, INVALID_UID, and REGION_UNSUPPORTED', () => {
  const timeout = diagnoseKnownError({
    query: 'Why did NexFF fail with 504 timeout?',
    language: 'en',
  });
  assert.ok(timeout?.matched);
  assert.equal(timeout.code, 'TIMEOUT_504');
  assert.ok(timeout.verifiedFacts.length > 0);

  const unavailable = diagnoseKnownError({
    query: 'ظهر خطأ 503 PROVIDER_UNAVAILABLE أثناء الفحص',
    language: 'ar',
  });
  assert.ok(unavailable?.matched);
  assert.equal(unavailable.code, 'PROVIDER_UNAVAILABLE');

  const notFound = diagnoseKnownError({
    query: 'ACCOUNT_NOT_FOUND 404',
    language: 'en',
  });
  assert.ok(notFound?.matched);
  assert.equal(notFound.code, 'ACCOUNT_NOT_FOUND');

  const rateLimit = diagnoseKnownError({
    query: 'HTTP 429 too many requests',
    language: 'en',
  });
  assert.ok(rateLimit?.matched);
  assert.equal(rateLimit.code, 'RATE_LIMITED_429');

  const vpnBlock = diagnoseKnownError({
    query: 'Why did I get 403 VPN blocked?',
    language: 'en',
  });
  assert.ok(vpnBlock?.matched);
  assert.equal(vpnBlock.code, 'VPN_OR_PROXY_DETECTED');

  const cloudflareBlock = diagnoseKnownError({
    query: 'HTTP 403 Cloudflare blocked on MobileVerso',
    language: 'en',
  });
  assert.ok(cloudflareBlock?.matched);
  assert.equal(cloudflareBlock.code, 'FORBIDDEN_403');

  const invalidUid = diagnoseKnownError({
    query: 'INVALID_UID',
    language: 'en',
  });
  assert.ok(invalidUid?.matched);
  assert.equal(invalidUid.code, 'INVALID_UID');

  const region = diagnoseKnownError({
    query: 'REGION_UNSUPPORTED',
    language: 'en',
  });
  assert.ok(region?.matched);
  assert.equal(region.code, 'REGION_UNSUPPORTED');
});

test('generateKryptonAiReply uses clientContext for error diagnosis and returns dataSource, verifiedFacts, and suggestions', async () => {
  const before = getAiRuntimeMetrics();
  const res = await generateKryptonAiReply({
    message: 'لماذا فشل الفحص؟',
    history: [],
    userContext: baseUserContext,
    knowledgeBase: sampleKb,
    clientContext: {
      page: 'checker',
      lastCheckedUid: '608823917',
      lastRegion: 'ME',
      lastFailedCode: 'TIMEOUT',
      lastFailedMessage: '504 Gateway Timeout',
    },
  });
  assert.equal(res.ok, true);
  if (!res.ok) throw new Error('Unexpected failure');
  assert.equal(res.dataSource, 'local_diagnostic');
  assert.ok(Array.isArray(res.verifiedFacts) && res.verifiedFacts.length > 0);
  assert.ok(Array.isArray(res.suggestions) && res.suggestions.length > 0);
  assert.match(res.reply, /504|Timeout|المهلة/i);

  const after = getAiRuntimeMetrics();
  assert.ok((after.diagnosticTotal ?? 0) > (before.diagnosticTotal ?? 0));
});

test('generateKryptonAiReply separates verified_user_db for user complaints lookup', async () => {
  const res = await generateKryptonAiReply({
    message: 'ما هي حالة شكوتي؟',
    history: [],
    userContext: {
      signedIn: true,
      username: 'KryptonTester',
      complaints: [],
    },
    knowledgeBase: sampleKb,
  });
  assert.equal(res.ok, true);
  if (!res.ok) throw new Error('Unexpected failure');
  assert.equal(res.dataSource, 'verified_user_db');
  assert.ok(Array.isArray(res.verifiedFacts) && res.verifiedFacts.length > 0);
});

test('External LLM failure records externalErrorsTotal and fallbackTotal honestly', async () => {
  const originalFetch = globalThis.fetch;
  const before = getAiRuntimeMetrics();
  globalThis.fetch = async () =>
    new Response('upstream gateway error', {
      status: 502,
      headers: { 'content-type': 'text/plain' },
    });

  try {
    const res = await generateKryptonAiReply({
      message: 'Explain how quantum entanglement works in detail please',
      history: [],
      userContext: baseUserContext,
      knowledgeBase: sampleKb,
      providerConfig: {
        enabled: true,
        baseUrl: 'https://llm.invalid.local/v1',
        apiKey: 'sk-test-invalid-key-123456',
        model: 'test-model',
      },
    });
    assert.equal(res.ok, true);
    if (!res.ok) throw new Error('Unexpected failure');
    assert.equal(res.usedFallback, true);
    assert.equal(res.dataSource, 'local_fallback');

    const after = getAiRuntimeMetrics();
    assert.ok((after.externalErrorsTotal ?? 0) > (before.externalErrorsTotal ?? 0));
    assert.ok((after.fallbackTotal ?? 0) > (before.fallbackTotal ?? 0));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

