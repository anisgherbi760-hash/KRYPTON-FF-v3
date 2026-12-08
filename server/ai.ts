import { GoogleGenAI } from '@google/genai';
import type {
  AiConversationTurn,
  Complaint,
  TopUpOrder,
} from '../src/types/krypton.ts';
import { KRYPTON_KNOWLEDGE_BASE } from './knowledgeBase.ts';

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
          .replace(/\{code\}/g, complaint.complaintCode)
          .replace(/\{name\}/g, complaint.userName)
          .replace(/\{title\}/g, complaint.title)
      : `تم استلام شكواك بنجاح وتسجيلها في قاعدة البيانات برقم المتابعة ${complaint.complaintCode}.`;

  return `${baseLine}\n\nالحالة الحالية: جديدة (قيد انتظار مراجعة ورد الإدارة).\nملاحظة: لم يتم حل الشكوى بعد؛ سيقوم المدير بمراجعة رسالتك والرد عليك مباشرة هنا مع إرسال إشعار لحسابك فور الرد.`;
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
    return {
      ok: false,
      status: 503,
      error:
        'KRYPTON AI model API key (GEMINI_API_KEY) is not configured on the server.',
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

  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('GEMINI_TIMEOUT')), 15_000);
    });

    const response = await Promise.race([
      ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: conversationContents,
        config: {
          systemInstruction,
        },
      }),
      timeoutPromise,
    ]);

    const text = response.text?.trim();
    if (!text) {
      return {
        ok: false,
        status: 502,
        error: 'KRYPTON AI returned an empty response.',
      };
    }

    const escalateSuggested =
      /شكوى|مشكلة|دفع|لم يصل|admin|complaint|probl[eè]me|escalat/i.test(
        params.message
      );

    return { ok: true, reply: text, escalateSuggested };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'AI service request failed.';
    if (msg.includes('GEMINI_TIMEOUT')) {
      return {
        ok: false,
        status: 504,
        error:
          'انتهت مهلة الاتصال بخدمة KRYPTON AI (15 ثانية). يرجى إعادة المحاولة.',
      };
    }
    if (
      msg.includes('429') ||
      msg.includes('RESOURCE_EXHAUSTED') ||
      msg.toLowerCase().includes('rate limit')
    ) {
      return {
        ok: false,
        status: 429,
        error:
          'تم بلوغ الحد المؤقت لطلبات KRYPTON AI (429). انتظر قليلاً ثم أعد المحاولة.',
      };
    }
    if (
      msg.includes('401') ||
      msg.includes('403') ||
      msg.includes('API_KEY_INVALID')
    ) {
      return {
        ok: false,
        status: 503,
        error:
          'مفتاح خدمة KRYPTON AI غير صالح أو غير مصرح به حالياً على الخادم.',
      };
    }
    if (msg.includes('503') || msg.includes('UNAVAILABLE')) {
      return {
        ok: false,
        status: 503,
        error:
          'خدمة KRYPTON AI تشهد ضغطاً مؤقتاً حالياً (503). يرجى المحاولة بعد لحظات أو إرسال شكوى للإدارة.',
      };
    }
    return {
      ok: false,
      status: 502,
      error: 'تعذّر الاتصال بخدمة KRYPTON AI حالياً. حاول مرة أخرى لاحقاً.',
    };
  }
}
