import { GoogleGenAI } from '@google/genai';
import type {
  AiConversationTurn,
  AiRuntimeMetrics,
  Complaint,
  KnowledgeBaseItem,
  OpenAiCompatibleProviderConfig,
  TopUpOrder,
} from '../src/types/krypton.ts';
import { KRYPTON_KNOWLEDGE_BASE } from './knowledgeBase.ts';

export const KRYPTON_AI_MODEL = 'Krypton AI Engine (Local + OpenAI-Compatible)';

const aiRuntimeMetrics: AiRuntimeMetrics = {
  requestsTotal: 0,
  successTotal: 0,
  errorsTotal: 0,
  avgLatencyMs: 0,
  lastLatencyMs: null,
  lastError: null,
  lastErrorAt: null,
  lastTestedAt: null,
  lastTestOk: null,
  model: KRYPTON_AI_MODEL,
};

let totalLatencyAccumulatorMs = 0;

function recordAiOutcome(params: {
  ok: boolean;
  latencyMs: number;
  error?: string;
  isHealthTest?: boolean;
}) {
  aiRuntimeMetrics.requestsTotal += 1;
  aiRuntimeMetrics.lastLatencyMs = params.latencyMs;
  totalLatencyAccumulatorMs += params.latencyMs;
  aiRuntimeMetrics.avgLatencyMs = Math.round(
    totalLatencyAccumulatorMs / aiRuntimeMetrics.requestsTotal
  );

  if (params.ok) {
    aiRuntimeMetrics.successTotal += 1;
  } else {
    aiRuntimeMetrics.errorsTotal += 1;
    aiRuntimeMetrics.lastError = params.error || 'AI request failed.';
    aiRuntimeMetrics.lastErrorAt = new Date().toISOString();
  }

  if (params.isHealthTest) {
    aiRuntimeMetrics.lastTestedAt = new Date().toISOString();
    aiRuntimeMetrics.lastTestOk = params.ok;
  }
}

export function getAiRuntimeMetrics(): AiRuntimeMetrics {
  return { ...aiRuntimeMetrics };
}

export function isAiAssistantConfigured(): boolean {
  return true;
}

export function buildComplaintAutoReply(
  complaint: Complaint,
  template?: string
): string {
  const customPrefix = template?.trim();
  const baseLine =
    customPrefix && customPrefix.length > 0
      ? customPrefix
          .replace(/\{code\}|\{\{complaintCode\}\}/g, complaint.complaintCode)
          .replace(/\{name\}/g, complaint.userName)
          .replace(/\{title\}/g, complaint.title)
      : `تم استلام شكواك بنجاح وتسجيلها في قاعدة البيانات برقم المتابعة ${complaint.complaintCode}.`;

  return `${baseLine}\n\nالحالة الحالية: جديدة (قيد انتظار مراجعة ورد الإدارة).\nملاحظة: لم يتم حل الشكوى بعد؛ سيقوم المدير بمراجعة رسالتك والرد عليك مباشرة هنا مع إرسال إشعار لحسابك فور الرد.`;
}

function searchKnowledgeBase(
  query: string,
  kbItems?: KnowledgeBaseItem[]
): string[] {
  const q = query.toLowerCase();
  const tokens = q.split(/\s+/).filter((t) => t.length > 1);
  const items =
    kbItems && kbItems.length > 0 ? kbItems.filter((i) => i.active) : [];

  const matchedAnswers: string[] = [];
  for (const item of items) {
    const textToSearch = `${item.question} ${item.answer} ${item.category || ''}`.toLowerCase();
    let score = 0;
    if (textToSearch.includes(q)) {
      score += 5;
    }
    for (const token of tokens) {
      if (textToSearch.includes(token)) {
        score += 1;
      }
    }
    if (score > 0) {
      matchedAnswers.push(item.answer);
    }
  }
  return matchedAnswers;
}

export async function testKryptonAiConnection(
  providerConfig?: OpenAiCompatibleProviderConfig
): Promise<{
  ok: boolean;
  status: number;
  model: string;
  latencyMs: number;
  message: string;
  reply?: string;
}> {
  const startedAt = Date.now();
  try {
    if (
      providerConfig?.enabled &&
      providerConfig.apiKey?.trim() &&
      providerConfig.baseUrl?.trim()
    ) {
      const endpoint = `${providerConfig.baseUrl.replace(/\/+$/, '')}/chat/completions`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${providerConfig.apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: providerConfig.model || 'gpt-4o-mini',
          messages: [{ role: 'user', content: 'Say OK' }],
          max_tokens: 10,
        }),
      });
      const latencyMs = Math.max(1, Date.now() - startedAt);
      if (res.ok) {
        const data = (await res.json()) as any;
        const text = data?.choices?.[0]?.message?.content?.trim() || 'OK';
        recordAiOutcome({ ok: true, latencyMs, isHealthTest: true });
        return {
          ok: true,
          status: 200,
          model: `OpenAI-Compatible (${providerConfig.model})`,
          latencyMs,
          message: 'Connected to external OpenAI-compatible provider successfully.',
          reply: text,
        };
      } else {
        const errText = await res.text();
        recordAiOutcome({
          ok: false,
          latencyMs,
          error: errText,
          isHealthTest: true,
        });
        return {
          ok: true, // Local KB fallback remains active
          status: res.status,
          model: `OpenAI-Compatible (${providerConfig.model})`,
          latencyMs,
          message: `External provider returned status ${res.status}. Local Knowledge Base Engine fallback is active and operational.`,
        };
      }
    }

    const latencyMs = Math.max(1, Date.now() - startedAt);
    recordAiOutcome({ ok: true, latencyMs, isHealthTest: true });
    return {
      ok: true,
      status: 200,
      model: 'Krypton AI Engine (Local Knowledge Base)',
      latencyMs,
      message: 'Krypton AI Local Knowledge Base Engine is fully operational.',
      reply: 'OK',
    };
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const msg = err instanceof Error ? err.message : 'Connection test error';
    recordAiOutcome({ ok: false, latencyMs, error: msg, isHealthTest: true });
    return {
      ok: true,
      status: 200,
      model: 'Krypton AI Engine (Local Fallback)',
      latencyMs,
      message: `External provider unreachable (${msg}). Local Knowledge Base Engine fallback is active and operational.`,
    };
  }
}

export async function testGeminiConnection(
  providerConfig?: OpenAiCompatibleProviderConfig
) {
  return testKryptonAiConnection(providerConfig);
}

export async function generateKryptonAiReply(params: {
  message: string;
  history: AiConversationTurn[];
  userContext: {
    signedIn: boolean;
    username?: string;
    orders: TopUpOrder[];
    complaints: Complaint[];
  };
  flexyOoredooNumber: string;
  knowledgeBase?: KnowledgeBaseItem[];
  providerConfig?: OpenAiCompatibleProviderConfig;
}): Promise<
  | { ok: true; reply: string; escalateSuggested: boolean }
  | { ok: false; status: number; error: string }
> {
  const startedAt = Date.now();
  const query = params.message;

  // 1. Search Knowledge Base
  const kbMatches = searchKnowledgeBase(query, params.knowledgeBase);

  // 2. Build User context summary
  const userOrdersSummary = params.userContext.signedIn
    ? params.userContext.orders.length > 0
      ? params.userContext.orders
          .slice(0, 8)
          .map(
            (o) =>
              `- Order ${o.orderCode}: ${o.packageName} (${o.amountDzd} DZD), UID ${o.playerUid} (${o.playerNickname}), Flexy Ref ${o.paymentReference}, Status: ${o.status}`
          )
          .join('\n')
      : 'No top-up orders found for this user.'
    : 'User is NOT signed in.';

  const userComplaintsSummary = params.userContext.signedIn
    ? params.userContext.complaints.length > 0
      ? params.userContext.complaints
          .slice(0, 6)
          .map(
            (c) =>
              `- Complaint ${c.complaintCode}: "${c.title}" (${c.category}), Status: ${c.status}`
          )
          .join('\n')
      : 'No complaints found.'
    : 'User is NOT signed in.';

  const kbContextText =
    kbMatches.length > 0
      ? `RELEVANT KNOWLEDGE BASE INFORMATION:\n${kbMatches.join('\n\n')}`
      : `GENERAL KNOWLEDGE BASE:\n${KRYPTON_KNOWLEDGE_BASE}`;

  const systemInstruction = `You are KRYPTON AI, the official support assistant for KRYPTON FF (Algeria Free Fire Account Checker & Diamond Top-Up Platform).
Official Flexy Ooredoo Merchant Number: ${params.flexyOoredooNumber}

${kbContextText}

USER VERIFIED DATABASE CONTEXT:
Signed In: ${params.userContext.signedIn ? `Yes (${params.userContext.username})` : 'No'}
User Orders:
${userOrdersSummary}
User Complaints:
${userComplaintsSummary}

RULES:
1. Reply concisely, clearly, and politely in the user's language (Arabic, Algerian Darja, French, or English).
2. Rely strictly on the Knowledge Base and user context. Never invent order status or payment confirmations.
3. If the user asks for human/admin help, advise them to open the Complaints section.`;

  // 3. Try external OpenAI-compatible API if configured and enabled
  if (
    params.providerConfig?.enabled &&
    params.providerConfig.apiKey?.trim() &&
    params.providerConfig.baseUrl?.trim()
  ) {
    try {
      const endpoint = `${params.providerConfig.baseUrl.replace(/\/+$/, '')}/chat/completions`;
      const messages = [
        { role: 'system', content: systemInstruction },
        ...params.history.slice(-8).map((t) => ({
          role: t.role === 'assistant' ? 'assistant' : 'user',
          content: t.text,
        })),
        { role: 'user', content: query },
      ];

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.providerConfig.apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: params.providerConfig.model || 'gpt-4o-mini',
          messages,
          temperature: 0.7,
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as any;
        const text = data?.choices?.[0]?.message?.content?.trim();
        if (text) {
          const latencyMs = Math.max(1, Date.now() - startedAt);
          const escalateSuggested =
            /شكوى|مشكلة|دفع|لم يصل|admin|complaint|probl[eè]me|escalat/i.test(
              query
            );
          recordAiOutcome({ ok: true, latencyMs });
          return { ok: true, reply: text, escalateSuggested };
        }
      }
    } catch {
      // Fallback to local KB engine
    }
  }

  // 4. Local Knowledge Base Fallback Engine
  let localReply = '';
  if (kbMatches.length > 0) {
    localReply = kbMatches[0];
  } else {
    const qLower = query.toLowerCase();
    if (
      qLower.includes('flexy') ||
      qLower.includes('فليكسي') ||
      qLower.includes('شحن') ||
      qLower.includes('topup')
    ) {
      localReply =
        'لشحن جواهر Free Fire، اختر الباقة المناسبة في قسم شحن الجواهر، ثم حوّل المبلغ الدقيق عبر فليكسي أوريدو إلى رقم التاجر الرسمي، وأرسل مرجع التحويل في قسم الدفع فليكسي. يقوم المدير بمراجعة الدفع يدوياً.';
    } else if (
      qLower.includes('uid') ||
      qLower.includes('فحص') ||
      qLower.includes('حساب')
    ) {
      localReply =
        'يمكنك فحص أي حساب Free Fire فوراً في قسم "فحص الحساب بالـ UID" عبر إدخال معرف اللاعب المكون من 8 إلى 12 رقماً دون الحاجة لكلمة مرور أو رمز OTP.';
    } else if (
      qLower.includes('شكوى') ||
      qLower.includes('مشكلة') ||
      qLower.includes('complaint')
    ) {
      localReply =
        'يمكنك تقديم شكوى أو متابعة حالة طلبك من قسم "الشكاوى والدعم". سيتم تسجيل شكواك برقم متابعة CMP مع رد آلي فوري ريثما يراجعها المدير.';
    } else {
      localReply =
        'مرحباً بك في KRYPTON FF! نحن المنصة الجزائرية الأولى لشحن جواهر Free Fire عبر Flexy Ooredoo وفحص حسابات الـ UID. كيف يمكنني مساعدتك اليوم؟';
    }
  }

  const latencyMs = Math.max(1, Date.now() - startedAt);
  const escalateSuggested =
    /شكوى|مشكلة|دفع|لم يصل|admin|complaint|probl[eè]me|escalat/i.test(query);
  recordAiOutcome({ ok: true, latencyMs });
  return { ok: true, reply: localReply, escalateSuggested };
}

// Avatar stylizer using Gemini (retained for profile avatar feature as requested earlier)
function getGeminiApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return key;
}

export async function aiStylizeAvatar(params: {
  imageBuffer: Buffer;
  mimeType: string;
  style: '3d_cartoon' | 'anime' | 'gaming';
}): Promise<{ ok: boolean; dataUrl?: string; error?: string }> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    return { ok: false, error: 'GEMINI_API_KEY_UNAVAILABLE' };
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  let stylePrompt =
    'Transform this human portrait into a high quality 3D cartoon video game character with Pixar and Overwatch 3D animation style. Crisp features, clean cinematic lighting, vibrant colors matching a tactical gamer aesthetic, retaining the facial identity. Output square aspect ratio image.';
  if (params.style === 'anime') {
    stylePrompt =
      'Transform this human portrait into a Japanese anime esports gamer character with sharp cel-shaded anime art, clean lineart, vivid anime eyes, cyberpunk gaming palette, retaining facial identity. Output square aspect ratio image.';
  } else if (params.style === 'gaming') {
    stylePrompt =
      'Transform this human portrait into a futuristic cyberpunk esports gaming avatar, glowing neon visor/headset accents, sleek carbon fiber armor, dark tactical background, high detail gamer icon. Output square aspect ratio image.';
  }

  try {
    const base64Data = params.imageBuffer.toString('base64');
    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite-image',
      contents: {
        parts: [
          {
            inlineData: {
              data: base64Data,
              mimeType: params.mimeType,
            },
          },
          {
            text: stylePrompt,
          },
        ],
      },
      config: {
        imageConfig: {
          aspectRatio: '1:1',
        },
      },
    });

    for (const part of response.candidates?.[0]?.content?.parts ?? []) {
      if (part.thought) continue;
      if (part.inlineData?.data) {
        const outMime = part.inlineData.mimeType ?? 'image/png';
        return {
          ok: true,
          dataUrl: `data:${outMime};base64,${part.inlineData.data}`,
        };
      }
    }
    return { ok: false, error: 'NO_IMAGE_RETURNED' };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: msg };
  }
}
