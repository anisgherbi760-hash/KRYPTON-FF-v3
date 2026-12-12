import { GoogleGenAI } from '@google/genai';
import type {
  AiConversationTurn,
  AiRuntimeMetrics,
  Complaint,
  TopUpOrder,
} from '../src/types/krypton.ts';
import { KRYPTON_KNOWLEDGE_BASE } from './knowledgeBase.ts';

export const KRYPTON_AI_MODEL = 'gemini-4-hydrogen';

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

function getGeminiApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return key;
}

export function isAiAssistantConfigured(): boolean {
  return Boolean(getGeminiApiKey());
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

function mapGeminiErrorMessage(rawMessage: string): { status: number; error: string } {
  if (rawMessage.includes('GEMINI_TIMEOUT')) {
    return {
      status: 504,
      error:
        'انتهت مهلة الاتصال بخدمة KRYPTON AI (15 ثانية). يرجى إعادة المحاولة.',
    };
  }
  if (
    rawMessage.includes('429') ||
    rawMessage.includes('RESOURCE_EXHAUSTED') ||
    rawMessage.toLowerCase().includes('rate limit')
  ) {
    return {
      status: 429,
      error:
        'تم بلوغ الحد المؤقت لطلبات KRYPTON AI (429). انتظر قليلاً ثم أعد المحاولة.',
    };
  }
  if (
    rawMessage.includes('401') ||
    rawMessage.includes('403') ||
    rawMessage.includes('API_KEY_INVALID')
  ) {
    return {
      status: 503,
      error:
        'مفتاح خدمة KRYPTON AI غير صالح أو غير مصرح به حالياً على الخادم.',
    };
  }
  if (rawMessage.includes('503') || rawMessage.includes('UNAVAILABLE')) {
    return {
      status: 503,
      error:
        'خدمة KRYPTON AI تشهد ضغطاً مؤقتاً حالياً (503). يرجى المحاولة بعد لحظات أو إرسال شكوى للإدارة.',
    };
  }
  return {
    status: 502,
    error: 'تعذّر الاتصال بخدمة KRYPTON AI حالياً. حاول مرة أخرى لاحقاً.',
  };
}

export async function testGeminiConnection(): Promise<{
  ok: boolean;
  status: number;
  model: string;
  latencyMs: number;
  message: string;
  reply?: string;
}> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    const errorMsg =
      'GEMINI_API_KEY غير مضبوط في متغيرات البيئة على الخادم.';
    recordAiOutcome({ ok: false, latencyMs: 0, error: errorMsg, isHealthTest: true });
    return {
      ok: false,
      status: 503,
      model: KRYPTON_AI_MODEL,
      latencyMs: 0,
      message: errorMsg,
    };
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const startedAt = Date.now();
  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('GEMINI_TIMEOUT')), 15_000);
    });

    const response = await Promise.race([
      ai.models.generateContent({
        model: KRYPTON_AI_MODEL,
        contents: [
          {
            role: 'user',
            parts: [{ text: 'Reply with exactly: OK' }],
          },
        ],
      }),
      timeoutPromise,
    ]);

    const latencyMs = Math.max(1, Date.now() - startedAt);
    const text = response.text?.trim() || '';
    if (!text) {
      const errMsg = 'KRYPTON AI returned an empty test response.';
      recordAiOutcome({ ok: false, latencyMs, error: errMsg, isHealthTest: true });
      return {
        ok: false,
        status: 502,
        model: KRYPTON_AI_MODEL,
        latencyMs,
        message: errMsg,
      };
    }

    recordAiOutcome({ ok: true, latencyMs, isHealthTest: true });
    return {
      ok: true,
      status: 200,
      model: KRYPTON_AI_MODEL,
      latencyMs,
      message: `Connected to ${KRYPTON_AI_MODEL} successfully.`,
      reply: text,
    };
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const rawMsg =
      err instanceof Error ? err.message : 'AI connection test failed.';
    const mapped = mapGeminiErrorMessage(rawMsg);
    recordAiOutcome({
      ok: false,
      latencyMs,
      error: mapped.error,
      isHealthTest: true,
    });
    return {
      ok: false,
      status: mapped.status,
      model: KRYPTON_AI_MODEL,
      latencyMs,
      message: mapped.error,
    };
  }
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
}): Promise<
  | { ok: true; reply: string; escalateSuggested: boolean }
  | { ok: false; status: number; error: string }
> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    const errMsg =
      'KRYPTON AI model API key (GEMINI_API_KEY) is not configured on the server.';
    recordAiOutcome({ ok: false, latencyMs: 0, error: errMsg });
    return {
      ok: false,
      status: 503,
      error: errMsg,
    };
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const userOrdersSummary = params.userContext.signedIn
    ? params.userContext.orders.length > 0
      ? params.userContext.orders
          .slice(0, 8)
          .map(
            (o) =>
              `- Order ${o.orderCode}: ${o.packageName} (${o.amountDzd} DZD), UID ${o.playerUid} (${o.playerNickname}), Payment Flexy Ooredoo Ref ${o.paymentReference}, Status: ${o.status}`
          )
          .join('\n')
      : 'No top-up orders found for this user.'
    : 'User is NOT signed in. Do not reveal or invent any personal orders.';

  const userComplaintsSummary = params.userContext.signedIn
    ? params.userContext.complaints.length > 0
      ? params.userContext.complaints
          .slice(0, 6)
          .map(
            (c) =>
              `- Complaint ${c.complaintCode}: "${c.title}" (${c.category}), Status: ${c.status}, Messages: ${c.messages.length}`
          )
          .join('\n')
      : 'No complaints found for this user.'
    : 'User is NOT signed in. Do not reveal or invent any complaints.';

  const systemInstruction = `You are KRYPTON AI, the official support assistant for KRYPTON FF (Algeria Free Fire Account Checker & Diamond Top-Up Platform).
Official Flexy Ooredoo Merchant Number: ${params.flexyOoredooNumber}

AUTHORITATIVE KNOWLEDGE BASE:
${KRYPTON_KNOWLEDGE_BASE}

AUTHENTICATED USER VERIFIED DATABASE CONTEXT (strictly scoped to current user):
Signed In: ${params.userContext.signedIn ? `Yes (${params.userContext.username})` : 'No'}
User Orders:
${userOrdersSummary}

User Complaints:
${userComplaintsSummary}

RESPONSE RULES:
1. Reply concisely, clearly, and politely in the language of the user's message (Arabic, Algerian Darja, French, or English).
2. Rely strictly on the Knowledge Base and the Verified Database Context above. Never fabricate an order status, payment verification, complaint resolution, or UID check result.
3. If the user has an unresolved payment issue or asks for human/admin intervention, advise them to submit or check their complaint in the Complaints section and note that the Admin will review it.
4. Keep responses practical and directly actionable.`;

  const conversationContents = [
    ...params.history.slice(-10).map((turn) => ({
      role: turn.role === 'assistant' ? ('model' as const) : ('user' as const),
      parts: [{ text: turn.text }],
    })),
    {
      role: 'user' as const,
      parts: [{ text: params.message }],
    },
  ];

  const startedAt = Date.now();
  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('GEMINI_TIMEOUT')), 15_000);
    });

    const response = await Promise.race([
      ai.models.generateContent({
        model: KRYPTON_AI_MODEL,
        contents: conversationContents,
        config: {
          systemInstruction,
        },
      }),
      timeoutPromise,
    ]);

    const latencyMs = Math.max(1, Date.now() - startedAt);
    const text = response.text?.trim();
    if (!text) {
      const errMsg = 'KRYPTON AI returned an empty response.';
      recordAiOutcome({ ok: false, latencyMs, error: errMsg });
      return {
        ok: false,
        status: 502,
        error: errMsg,
      };
    }

    const escalateSuggested =
      /شكوى|مشكلة|دفع|لم يصل|admin|complaint|probl[eè]me|escalat/i.test(
        params.message
      );

    recordAiOutcome({ ok: true, latencyMs });
    return { ok: true, reply: text, escalateSuggested };
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const rawMsg =
      err instanceof Error ? err.message : 'AI service request failed.';
    const mapped = mapGeminiErrorMessage(rawMsg);
    recordAiOutcome({ ok: false, latencyMs, error: mapped.error });
    return {
      ok: false,
      status: mapped.status,
      error: mapped.error,
    };
  }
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

