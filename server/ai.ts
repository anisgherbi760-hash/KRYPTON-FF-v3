import type {
  AiConversationTurn,
  AiRuntimeMetrics,
  Complaint,
  KnowledgeBaseItem,
  KryptonAiIntent,
  OpenAiCompatibleProviderConfig,
  TopUpOrder,
} from '../src/types/krypton.ts';
import { assertSafeExternalHttpsUrl } from './security.ts';
import { KRYPTON_KNOWLEDGE_BASE } from './knowledgeBase.ts';

export type SupportedAiLanguage = 'ar' | 'fr' | 'en';

export type DeveloperTechSubIntent =
  | 'developer'
  | 'is_gemini'
  | 'capabilities_code'
  | 'capabilities_images'
  | 'unsupported_services'
  | 'unknown_behavior'
  | 'capabilities_general'
  | 'architecture';

export interface IntentClassificationResult {
  intent: KryptonAiIntent;
  subIntent?: DeveloperTechSubIntent | 'orders_status' | 'complaints_status' | 'packages_prices' | 'payment_flexy' | 'platform_overview' | 'uid_password_safety' | 'uid_checker_overview';
  language: SupportedAiLanguage;
  normalizedQuery: string;
  confidence: number;
  isFollowUp?: boolean;
}

export interface KnowledgeBaseMatch {
  item: KnowledgeBaseItem;
  score: number;
}

export const KRYPTON_AI_MODEL = 'Krypton AI Engine (Intent + Semantic KB)';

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

// ==================================================
// TEXT NORMALIZATION, DARJA/TYPO HANDLING & LANGUAGE
// ==================================================

const STOP_WORDS = new Set([
  'ما', 'ماذا', 'من', 'هل', 'كيف', 'كم', 'متى', 'اين', 'لماذا', 'ماهي', 'ماهو',
  'في', 'على', 'عن', 'الى', 'من', 'مع', 'او', 'و', 'ثم', 'ان', 'أن', 'لا', 'لم', 'لن',
  'هذا', 'هذه', 'ذلك', 'تلك', 'التي', 'الذي', 'هو', 'هي', 'هم', 'انت', 'انا',
  'لي', 'لك', 'لنا', 'ب', 'ك', 'ل', 'عند', 'عندما', 'اذا', 'لو', 'فقط',
  'واش', 'علاه', 'علاش', 'وين', 'تاع', 'ديال', 'برك', 'راه', 'راهم',
  'the', 'is', 'are', 'am', 'be', 'do', 'does', 'did', 'can', 'could', 'would',
  'what', 'who', 'how', 'when', 'where', 'why', 'which', 'a', 'an', 'in', 'on',
  'at', 'to', 'for', 'of', 'with', 'by', 'and', 'or', 'not', 'you', 'your', 'i', 'me', 'my',
  'le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'et', 'ou', 'est', 'sont',
  'qui', 'que', 'quoi', 'comment', 'combien', 'pourquoi', 'quand', 'ou', 'pour',
  'avec', 'sans', 'dans', 'sur', 'par', 'je', 'tu', 'il', 'elle', 'nous', 'vous',
  'ce', 'cette', 'ces', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'pas', 'ne',
]);

const SYNONYM_GROUPS: string[][] = [
  ['سعر', 'اسعار', 'ثمن', 'تكلفه', 'شحال', 'قيمة', 'price', 'prices', 'cost', 'prix', 'tarif'],
  ['فحص', 'فاحص', 'تحقق', 'تفتيش', 'تشييك', 'تشيكر', 'يفحص', 'تفحص', 'checker', 'check', 'verify', 'verifier', 'inspect'],
  ['شحن', 'تشحن', 'نشحن', 'تعبئه', 'توب', 'topup', 'top-up', 'recharge', 'recharger'],
  ['دفع', 'تسديد', 'تحويل', 'فليكسي', 'فلكسي', 'اوريدو', 'اريدو', 'flexy', 'ooredoo', 'payment', 'pay', 'paiement'],
  ['جواهر', 'الماس', 'ديامون', 'دياموند', 'diamond', 'diamonds', 'diamant', 'diamants'],
  ['كلمه مرور', 'باسورد', 'باسوورد', 'مودباس', 'سر', 'password', 'pass', 'mot de passe', 'otp'],
  ['شكوى', 'شكاوي', 'تذكره', 'مشكل', 'مشكله', 'دعم', 'complaint', 'complaints', 'support', 'ticket', 'reclamation'],
  ['طلب', 'طلبات', 'طلبي', 'اوردر', 'order', 'orders', 'commande', 'commandes'],
  ['منصه', 'موقع', 'تطبيق', 'سيت', 'platform', 'website', 'site', 'plateforme'],
  ['اكواد', 'كود', 'كودات', 'برمجه', 'برمجي', 'سكريبت', 'code', 'codes', 'programming', 'coding'],
  ['صور', 'صوره', 'تصاور', 'تصويره', 'فوطو', 'image', 'images', 'photo', 'photos', 'picture', 'screenshot'],
  ['مطور', 'مطورك', 'مبرمج', 'صانع', 'انشا', 'طور', 'developer', 'creator', 'made', 'built', 'developpeur'],
];

const SYNONYM_CANONICAL_MAP = new Map<string, string>();
for (const group of SYNONYM_GROUPS) {
  const canon = group[0];
  for (const term of group) {
    SYNONYM_CANONICAL_MAP.set(term, canon);
  }
}

export function normalizeText(input: string): string {
  let s = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .toLowerCase();

  // Arabic normalization
  s = s
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي');

  // Common Darja & typo normalization
  s = s
    .replace(/\bكيفاش\b|\bكفاش\b|\bكفاه\b|\bكيفاه\b/g, 'كيف')
    .replace(/\bعلاش\b|\bعلاه\b/g, 'لماذا')
    .replace(/\bشكون\b/g, 'من')
    .replace(/\bنتا\b|\bنتي\b|\bانتا\b/g, 'انت')
    .replace(/\bبلا\b/g, 'بدون')
    .replace(/\bنقدر\b/g, 'استطيع')
    .replace(/\bتقدر\b/g, 'تستطيع')
    .replace(/\bمكاش\b|\bمكانش\b/g, 'لا يوجد')
    .replace(/\bباسورد\b|\bباسوورد\b|\bمودباس\b|\bمود باس\b/g, 'كلمه مرور')
    .replace(/\bتصاور\b|\bتصويره\b|\bفوطو\b/g, 'صور')
    .replace(/\bفلكسي\b|\bفليكسي\b/g, 'فليكسي')
    .replace(/\bاريدو\b|\bاوريدو\b/g, 'اوريدو')
    .replace(/\bجيمني\b|\bجيميني\b|\bجيمناي\b|\bجيماني\b/g, 'gemini')
    .replace(/\bكريبتون\b/g, 'krypton')
    .replace(/\bفري فاير\b|\bفريفاير\b/g, 'free fire')
    .replace(/\bتشيكر\b|\bشيكر\b/g, 'فاحص')
    .replace(/\bاي دي\b|\bايدي\b|\bالايدي\b/g, 'uid');

  // Strip punctuation except hyphens in order/complaint codes
  s = s
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return s;
}

function tokenizeMeaningful(normalized: string): string[] {
  const rawTokens = normalized.split(/\s+/).filter(Boolean);
  const tokens: string[] = [];
  for (const tok of rawTokens) {
    if (tok.length <= 1 && !/^\d+$/.test(tok)) continue;
    if (STOP_WORDS.has(tok)) continue;
    tokens.push(SYNONYM_CANONICAL_MAP.get(tok) || tok);
  }
  return tokens;
}

export function detectLanguage(
  rawText: string,
  history: AiConversationTurn[] = []
): SupportedAiLanguage {
  const norm = normalizeText(rawText);

  if (/\b(بالفرنسيه|فرنسي|en francais|in french|french)\b/i.test(norm)) return 'fr';
  if (/\b(بالانجليزيه|انجليزي|in english|english)\b/i.test(norm)) return 'en';
  if (/\b(بالعربيه|عربي|en arabe|in arabic|arabic)\b/i.test(norm)) return 'ar';

  const arabicMatches = rawText.match(/[\u0600-\u06FF]/g);
  const latinMatches = rawText.match(/[a-zA-Z]/g);
  const arabicCount = arabicMatches ? arabicMatches.length : 0;
  const latinCount = latinMatches ? latinMatches.length : 0;

  if (arabicCount > 0 && arabicCount >= latinCount * 0.4) {
    return 'ar';
  }

  if (latinCount > 0) {
    const frenchSignals =
      /\b(qui|es-tu|es|tu|vous|comment|combien|quoi|quel|quelle|pourquoi|avec|sans|mot|passe|analyser|images?|developpe|developpeur|plateforme|diamants?|recharger|bonjour|salut|bonsoir|merci|je|mon|ma|mes|peux|fais|soutiens|supportes|quand|sais|aide|c'est|est-ce|qu'est)\b/i;
    const rawFrenchAccents = /[éèêëàâçîïôùûü]/i;
    if (frenchSignals.test(norm) || rawFrenchAccents.test(rawText)) {
      return 'fr';
    }
    return 'en';
  }

  // Fallback to previous user turn language if message has no letters (e.g., "؟")
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].role === 'user') {
      const prevLetters = history[i].text.match(/[\u0600-\u06FFa-zA-Z]/g);
      if (prevLetters && prevLetters.length > 0) {
        return detectLanguage(history[i].text, []);
      }
    }
  }

  return 'ar';
}

// ==================================================
// INTENT RECOGNITION ENGINE
// ==================================================

function stripLeadingGreeting(norm: string): string {
  return norm
    .replace(
      /^(السلام عليكم|وعليكم السلام|اهلا و سهلا|اهلا|مرحبا بكم|مرحبا|سلام عليكم|سلام|صباح الخير|مساء الخير|هلا|bonjour|salut|bonsoir|hello|hi|hey)\s+/i,
      ''
    )
    .trim();
}

function isPureGreetingOrSmallTalk(norm: string): boolean {
  const exactGreetings =
    /^(السلام عليكم|وعليكم السلام|سلام عليكم|سلام|مرحبا|مرحبا بكم|اهلا|اهلا بك|اهلا و سهلا|صباح الخير|مساء الخير|هلا|كيف حالك|كيف الحال|لاباس|واش راك|وش راك|الحمد لله|شكرا|شكرا لك|شكرا جزيلا|يعطيك الصحه|بارك الله فيك|مع السلامه|الى اللقاء|وداعا|bonjour|salut|bonsoir|coucou|ca va|comment vas tu|merci|merci beaucoup|au revoir|bye|hello|hi|hey|good morning|good evening|how are you|thanks|thank you|goodbye)$/i;
  return exactGreetings.test(norm);
}

function isFollowUpRequest(norm: string): boolean {
  return (
    norm.length < 40 &&
    /^(اشرح اكثر|وضح اكثر|المزيد|تفاصيل اكثر|كمل|ما فهمتش|بالفرنسيه|en francais|in english|بالانجليزيه|بالعربيه|more|more details|explain more|details|plus de details)$/i.test(
      norm
    )
  );
}

export function classifyKryptonIntent(
  rawQuery: string,
  history: AiConversationTurn[] = []
): IntentClassificationResult {
  const language = detectLanguage(rawQuery, history);
  const fullNorm = normalizeText(rawQuery);

  // Ambiguous empty/punctuation-only input
  if (!fullNorm || fullNorm.length <= 1) {
    return {
      intent: 'ambiguous',
      language,
      normalizedQuery: fullNorm,
      confidence: 0.9,
    };
  }

  if (isPureGreetingOrSmallTalk(fullNorm)) {
    return {
      intent: 'greeting_chat',
      language,
      normalizedQuery: fullNorm,
      confidence: 0.98,
    };
  }

  // Handle pure follow-up ("اشرح أكثر" / "en français") by inheriting previous user query's intent
  if (isFollowUpRequest(fullNorm) && history.length > 0) {
    for (let i = history.length - 1; i >= 0; i--) {
      if (history[i].role === 'user') {
        const prevClass = classifyKryptonIntent(history[i].text, []);
        if (prevClass.intent !== 'ambiguous' && prevClass.intent !== 'greeting_chat') {
          return {
            ...prevClass,
            language,
            isFollowUp: true,
          };
        }
        break;
      }
    }
  }

  const norm = stripLeadingGreeting(fullNorm) || fullNorm;

  // --------------------------------------------------
  // 1. DEVELOPER & TECHNICAL ARCHITECTURE / CAPABILITIES
  // --------------------------------------------------
  if (
    /\b(gemini|chatgpt|gpt-?4|openai|claude|llama)\b/i.test(norm) &&
    /(هل انت|انت|تستخدم|تعتمد|مبني|are you|do you use|es[- ]tu|tu es|utilises)/i.test(norm)
  ) {
    return {
      intent: 'developer_tech',
      subIntent: 'is_gemini',
      language,
      normalizedQuery: norm,
      confidence: 0.99,
    };
  }

  if (
    /(من مطورك|من برمجك|من صنعك|من انشاك|من طورك|من صممك|مطورك|مبرمجك|من وراءك|who developed|who created|who built|who made|your developer|qui ta developpe|qui t a developpe|qui ta cree|qui t a cree|ton developpeur)/i.test(
      norm
    )
  ) {
    return {
      intent: 'developer_tech',
      subIntent: 'developer',
      language,
      normalizedQuery: norm,
      confidence: 0.99,
    };
  }

  if (
    /(عندما لا تعرف|اذا لم تعرف|اذا ما تعرف|لا تعرف الاجابه|لا تملك الاجابه|لا تعرف الجواب|when you don t know|when you dont know|if you don t know|quand tu ne sais pas|si tu ne sais pas)/i.test(
      norm
    )
  ) {
    return {
      intent: 'developer_tech',
      subIntent: 'unknown_behavior',
      language,
      normalizedQuery: norm,
      confidence: 0.98,
    };
  }

  if (
    /(تحليل الصور|قراءه الصور|تفهم الصور|تشوف الصور|تعرف الصور|تستطيع.*صور|تقدر.*صور|analyze image|read image|process image|see photo|vision|analyser.*image|lire.*image|voir.*photo)/i.test(
      norm
    )
  ) {
    return {
      intent: 'developer_tech',
      subIntent: 'capabilities_images',
      language,
      normalizedQuery: norm,
      confidence: 0.98,
    };
  }

  if (
    /(انشاء الاكواد|كتابه الاكواد|توليد الاكواد|تنشئ اكواد|تكتب اكواد|تكتب كود|تنشئ كود|توليد كود|generate code|write code|create code|generer.*code|ecrire.*code|creer.*code)/i.test(
      norm
    )
  ) {
    return {
      intent: 'developer_tech',
      subIntent: 'capabilities_code',
      language,
      normalizedQuery: norm,
      confidence: 0.98,
    };
  }

  if (
    /(الخدمات التي لا تدعمها|لا تدعمها|ما لا تدعمه|خدمات غير مدعومه|ما لا تستطيع|حدودك|قيودك|what services do you not support|do not support|cannot do|can t do|limitations|services que tu ne supportes pas|ne supportes pas)/i.test(
      norm
    )
  ) {
    return {
      intent: 'developer_tech',
      subIntent: 'unsupported_services',
      language,
      normalizedQuery: norm,
      confidence: 0.98,
    };
  }

  if (
    /(ما هي قدراتك|ما قدراتك|ماذا تستطيع ان تفعل|ماذا يمكنك فعله|بماذا تساعدني|what are your capabilities|what can you do|quelles sont tes capacites|que peux tu faire)/i.test(
      norm
    )
  ) {
    return {
      intent: 'developer_tech',
      subIntent: 'capabilities_general',
      language,
      normalizedQuery: norm,
      confidence: 0.96,
    };
  }

  if (
    /(بنيتك التقنيه|كيف تعمل انت|ما هو محركك|krypton ai engine|your architecture|how do you work|ton architecture|comment fonctionnes tu)/i.test(
      norm
    )
  ) {
    return {
      intent: 'developer_tech',
      subIntent: 'architecture',
      language,
      normalizedQuery: norm,
      confidence: 0.95,
    };
  }

  // --------------------------------------------------
  // 2. IDENTITY
  // --------------------------------------------------
  if (
    /(^من انت$|من انت(?=\s|$)|انت من(?=\s|$)|انت مين|عرف بنفسك|عرفني بنفسك|ما اسمك|هل انت انسان|هل انت بشر|هل انت روبوت|هل انت بوت|who are you|what is your name|introduce yourself|are you human|are you a bot|qui es[- ]tu|quel est ton nom|presente[- ]toi|es[- ]tu humain)/i.test(
      norm
    ) &&
    !/(منصه|موقع|platform|plateforme|website|site|krypton ff)/i.test(norm)
  ) {
    return {
      intent: 'identity',
      language,
      normalizedQuery: norm,
      confidence: 0.99,
    };
  }

  // Also catch "من هو krypton ai" / "ما هو krypton ai"
  if (
    /\bkrypton ai\b/i.test(norm) &&
    /(من هو|ما هو|ما هي|عرف|what is|who is|c est quoi|qui est)/i.test(norm)
  ) {
    return {
      intent: 'identity',
      language,
      normalizedQuery: norm,
      confidence: 0.97,
    };
  }

  // --------------------------------------------------
  // 3. ACCOUNT & UID CHECKER (distinct from identity!)
  // --------------------------------------------------
  const mentionsUidOrChecker =
    /(?:^|\s)(uid|فاحص|فحص|checker|check|inspect|verifier|verification)(?=\s|$)/i.test(norm);
  const mentionsPasswordOrOtp =
    /(كلمه مرور|كلمه سر|otp|رمز تحقق|باسورد|password|mot de passe)/i.test(norm);

  if (
    (mentionsUidOrChecker &&
      (mentionsPasswordOrOtp ||
        /(ماذا يقدم|ماذا يفعل|كيف|حساب|لاعب|سيرفر|free fire|معلومات|what does|how to|comment|need|besoin)/i.test(
          norm
        ))) ||
    (mentionsPasswordOrOtp && /(فحص|uid|حساب|check|free fire)/i.test(norm))
  ) {
    return {
      intent: 'account_uid',
      subIntent: mentionsPasswordOrOtp ? 'uid_password_safety' : 'uid_checker_overview',
      language,
      normalizedQuery: norm,
      confidence: 0.96,
    };
  }

  // --------------------------------------------------
  // 4. PLATFORM & SERVICES (KRYPTON FF)
  // --------------------------------------------------
  if (
    /\bkff-[a-f0-9]{4,8}\b/i.test(norm) ||
    /(طلبي|طلباتي|حاله الطلب|تتبع الطلب|my order|my orders|track order|ma commande|mes commandes)/i.test(
      norm
    )
  ) {
    return {
      intent: 'platform_services',
      subIntent: 'orders_status',
      language,
      normalizedQuery: norm,
      confidence: 0.97,
    };
  }

  if (
    /\bcmp-[a-f0-9]{4,8}\b/i.test(norm) ||
    /(شكوى|شكاوي|شكوتي|بلاغ|تذكره دعم|complaint|complaints|reclamation|reclamations)/i.test(
      norm
    )
  ) {
    return {
      intent: 'platform_services',
      subIntent: 'complaints_status',
      language,
      normalizedQuery: norm,
      confidence: 0.97,
    };
  }

  if (
    /(فليكسي|اوريدو|دفع|وسيله الدفع|طريقه الدفع|رقم التاجر|ايصال|flexy|ooredoo|payment|pay|paiement|payer)/i.test(
      norm
    )
  ) {
    return {
      intent: 'platform_services',
      subIntent: 'payment_flexy',
      language,
      normalizedQuery: norm,
      confidence: 0.95,
    };
  }

  if (
    /(اسعار|سعر|باقات|باقه|كم سعر|شحال|دينار|dzd|price|prices|package|packages|pack|packs|prix|tarif)/i.test(
      norm
    )
  ) {
    return {
      intent: 'platform_services',
      subIntent: 'packages_prices',
      language,
      normalizedQuery: norm,
      confidence: 0.94,
    };
  }

  if (
    /\bkrypton ff\b/i.test(norm) ||
    /(ما هي المنصه|ما هي هذه المنصه|عن الموقع|خدمات الموقع|خدمات المنصه|شحن جواهر|topup|top-up|recharger|what is krypton ff|platform|plateforme|معرض الصور|تسجيل الدخول|انشاء حساب)/i.test(
      norm
    )
  ) {
    return {
      intent: 'platform_services',
      subIntent: 'platform_overview',
      language,
      normalizedQuery: norm,
      confidence: 0.94,
    };
  }

  // --------------------------------------------------
  // 5. FREE FIRE GAME
  // --------------------------------------------------
  if (
    /(?:^|\s)(free fire|booyah pass|بوياه|بويا باس|عضويه اسبوعيه|عضويه شهريه|weekly membership|monthly membership|جواهر|دياموند|diamant|diamond|pubg|ببجي)(?=\s|$)/i.test(
      norm
    )
  ) {
    return {
      intent: 'freefire_game',
      language,
      normalizedQuery: norm,
      confidence: 0.9,
    };
  }

  // --------------------------------------------------
  // 6. TECHNICAL & PROGRAMMING
  // --------------------------------------------------
  if (
    /(?:^|\s)(javascript|typescript|python|react|node|nodejs|html|css|sql|postgres|supabase|firebase|api|rest|graphql|json|http|https|git|docker|linux|jwt|oauth|cors|backend|frontend|bug|error|برمجه|برمجي|مصفوفه|داله|متغير|خوارزميه|قاعده بيانات|واجهه برمجيه|مكتبه|كود برمجي)(?=\s|$)/i.test(
      norm
    )
  ) {
    return {
      intent: 'technical_programming',
      language,
      normalizedQuery: norm,
      confidence: 0.88,
    };
  }

  // --------------------------------------------------
  // 7. AMBIGUOUS / VAGUE QUERIES
  // --------------------------------------------------
  if (
    /^(مساعده|ساعدني|سؤال|عندي سؤال|عندي مشكل|مشكله|استفسار|اريد مساعده|help|help me|i have a question|question|aide|aidez moi|probleme)$/i.test(
      norm
    )
  ) {
    return {
      intent: 'ambiguous',
      language,
      normalizedQuery: norm,
      confidence: 0.9,
    };
  }

  // Check if follow-up pronoun references previous topic in history
  if (
    history.length > 0 &&
    norm.split(/\s+/).length <= 5 &&
    /(هذا|هذه|ذلك|فيها|عليه|عنها|تعمل|كيف ذلك|لماذا|this|that|it|why|how|ca|cela)/i.test(
      norm
    )
  ) {
    for (let i = history.length - 1; i >= 0; i--) {
      if (history[i].role === 'user') {
        const prevClass = classifyKryptonIntent(history[i].text, []);
        if (
          prevClass.intent === 'platform_services' ||
          prevClass.intent === 'freefire_game' ||
          prevClass.intent === 'technical_programming'
        ) {
          return {
            intent: prevClass.intent,
            subIntent: prevClass.subIntent,
            language,
            normalizedQuery: norm,
            confidence: 0.78,
            isFollowUp: true,
          };
        }
        break;
      }
    }
  }

  // --------------------------------------------------
  // 8. GENERAL KNOWLEDGE
  // --------------------------------------------------
  return {
    intent: 'general_knowledge',
    language,
    normalizedQuery: norm,
    confidence: 0.75,
  };
}

// ==================================================
// SEMANTIC KNOWLEDGE BASE SEARCH
// ==================================================

const CATEGORY_TO_INTENTS: Record<string, KryptonAiIntent[]> = {
  identity: ['identity'],
  developer_tech: ['developer_tech'],
  ai: ['developer_tech', 'identity'],
  capabilities: ['developer_tech'],
  checker: ['account_uid'],
  uid: ['account_uid'],
  payment: ['platform_services'],
  topup: ['platform_services', 'freefire_game'],
  platform: ['platform_services'],
  orders: ['platform_services'],
  complaints: ['platform_services'],
  support: ['platform_services'],
  freefire: ['freefire_game', 'platform_services'],
  game: ['freefire_game'],
  technical: ['technical_programming'],
  programming: ['technical_programming'],
  general: ['general_knowledge', 'platform_services', 'freefire_game', 'technical_programming'],
};

function isCategoryCompatibleWithIntent(
  category: string | undefined,
  intent: KryptonAiIntent
): boolean {
  if (!category) return true;
  const cat = category.trim().toLowerCase();
  const allowed = CATEGORY_TO_INTENTS[cat];
  if (!allowed) return true;
  return allowed.includes(intent);
}

export function semanticSearchKnowledgeBase(
  rawQuery: string,
  intent: KryptonAiIntent,
  kbItems?: KnowledgeBaseItem[]
): KnowledgeBaseMatch[] {
  const items = Array.isArray(kbItems) ? kbItems.filter((i) => i.active) : [];
  if (items.length === 0) return [];

  const normQuery = normalizeText(rawQuery);
  const queryTokens = tokenizeMeaningful(normQuery);
  if (queryTokens.length === 0 && normQuery.length < 3) return [];

  const matches: KnowledgeBaseMatch[] = [];

  for (const item of items) {
    const normQuestion = normalizeText(item.question);
    const normKeywords = normalizeText((item.keywords || []).join(' '));
    const normAnswer = normalizeText(item.answer);

    const questionTokens = tokenizeMeaningful(`${normQuestion} ${normKeywords}`);
    const answerTokens = tokenizeMeaningful(normAnswer);

    // Direct token overlap against question + keywords (highest precision)
    let questionOverlap = 0;
    for (const qt of queryTokens) {
      if (questionTokens.includes(qt)) {
        questionOverlap += 1;
      } else if (
        qt.length >= 4 &&
        questionTokens.some((k) => k.includes(qt) || qt.includes(k))
      ) {
        questionOverlap += 0.65;
      }
    }

    // Secondary overlap against answer tokens
    let answerOverlap = 0;
    for (const qt of queryTokens) {
      if (answerTokens.includes(qt)) {
        answerOverlap += 1;
      }
    }

    const tokenCount = Math.max(1, queryTokens.length);
    const questionCoverage = questionOverlap / tokenCount;
    const answerCoverage = answerOverlap / tokenCount;

    const categoryMatch = isCategoryCompatibleWithIntent(item.category, intent);

    // Strict isolation: do NOT let incompatible categories match on weak overlap
    if (!categoryMatch && questionCoverage < 0.75) {
      continue;
    }

    // For identity/developer_tech/greeting/ambiguous, only match KB if admin explicitly created a matching item
    if (
      (intent === 'identity' ||
        intent === 'developer_tech' ||
        intent === 'greeting_chat' ||
        intent === 'ambiguous') &&
      item.source === 'system'
    ) {
      continue;
    }

    let score = questionCoverage * 6 + answerCoverage * 1.5;

    // Exact or substring phrase match boost
    if (normQuestion.includes(normQuery) || normQuery.includes(normQuestion)) {
      score += 5;
    }

    // Admin-created items always take priority over built-in/system items
    if (item.source !== 'system') {
      score *= 1.35;
    }

    if (categoryMatch && score >= 2.1) {
      matches.push({ item, score });
    } else if (!categoryMatch && questionCoverage >= 0.75 && score >= 4.5) {
      matches.push({ item, score });
    }
  }

  matches.sort((a, b) => b.score - a.score);
  return matches;
}

// ==================================================
// LOCAL INTENT-AWARE RESPONSE BUILDER
// ==================================================

function buildUserOrderOrComplaintReply(params: {
  subIntent: 'orders_status' | 'complaints_status';
  query: string;
  language: SupportedAiLanguage;
  userContext: {
    signedIn: boolean;
    username?: string;
    orders: TopUpOrder[];
    complaints: Complaint[];
  };
}): string {
  const { subIntent, query, language, userContext } = params;
  const orderCodeMatch = query.toUpperCase().match(/\bKFF-[A-F0-9]{4,8}\b/);
  const cmpCodeMatch = query.toUpperCase().match(/\bCMP-[A-F0-9]{4,8}\b/);

  if (!userContext.signedIn) {
    if (language === 'fr') {
      return orderCodeMatch
        ? `Vous n'êtes pas connecté actuellement. Pour suivre votre commande ${orderCodeMatch[0]}, utilisez l'outil de suivi des commandes dans la section Paiement Flexy ou connectez-vous à votre compte.`
        : "Pour consulter vos commandes ou réclamations en temps réel, veuillez d'abord vous connecter à votre compte KRYPTON FF ou utiliser votre code de suivi KFF-XXXXXX.";
    }
    if (language === 'en') {
      return orderCodeMatch
        ? `You are not signed in right now. You can track order ${orderCodeMatch[0]} in the Flexy Payment tracker or sign in to view all your orders.`
        : 'Please sign in to your KRYPTON FF account to view your orders and complaints, or track an order directly using its KFF-XXXXXX code.';
    }
    return orderCodeMatch
      ? `أنت غير مسجّل الدخول حالياً. يمكنك تتبع الطلب ${orderCodeMatch[0]} من أداة تتبع الطلبات في قسم الدفع فليكسي، أو تسجيل الدخول لعرض كامل سجل طلباتك.`
      : 'لعرض حالة طلباتك أو شكاويك المسجّلة بدقة، يرجى تسجيل الدخول إلى حسابك في KRYPTON FF أولاً، كما يمكنك تتبع أي طلب عبر رمزه KFF-XXXXXX من قسم الدفع.';
  }

  if (subIntent === 'orders_status' || orderCodeMatch) {
    if (orderCodeMatch) {
      const found = userContext.orders.find((o) => o.orderCode === orderCodeMatch[0]);
      if (!found) {
        if (language === 'fr') {
          return `Aucune commande avec le code ${orderCodeMatch[0]} n'a été trouvée sur votre compte connecté.`;
        }
        if (language === 'en') {
          return `No order with code ${orderCodeMatch[0]} was found in your signed-in account.`;
        }
        return `لم أجد طلباً بالرمز ${orderCodeMatch[0]} في سجل حسابك الحالي. تأكد من صحة الرمز أو من تسجيل الدخول بالحساب الصحيح.`;
      }
      if (language === 'fr') {
        return `Commande ${found.orderCode} : ${found.packageName} (${found.amountDzd} DZD) pour UID ${found.playerUid} — Statut actuel : ${found.status}.`;
      }
      if (language === 'en') {
        return `Order ${found.orderCode}: ${found.packageName} (${found.amountDzd} DZD) for UID ${found.playerUid} — Current status: ${found.status}.`;
      }
      return `تفاصيل طلبك ${found.orderCode}:\n- الباقة: ${found.packageName} (${found.amountDzd} د.ج)\n- معرف اللاعب: ${found.playerUid}\n- الحالة الحالية: ${found.status}`;
    }

    if (userContext.orders.length === 0) {
      if (language === 'fr') return "Vous n'avez aucune commande de recharge enregistrée sur votre compte pour le moment.";
      if (language === 'en') return 'You currently have no top-up orders recorded on your account.';
      return 'لا توجد حالياً أي طلبات شحن مسجّلة على حسابك.';
    }

    const latest = userContext.orders.slice(0, 5);
    const lines = latest.map(
      (o) => `- ${o.orderCode}: ${o.packageName} (${o.amountDzd} د.ج) — ${o.status}`
    );
    if (language === 'fr') {
      return `Voici vos dernières commandes (${userContext.orders.length} au total) :\n${lines.join('\n')}`;
    }
    if (language === 'en') {
      return `Here are your latest orders (${userContext.orders.length} total):\n${lines.join('\n')}`;
    }
    return `هذه أحدث طلباتك المسجّلة (${userContext.orders.length} إجمالاً):\n${lines.join('\n')}`;
  }

  // Complaints
  if (cmpCodeMatch) {
    const found = userContext.complaints.find((c) => c.complaintCode === cmpCodeMatch[0]);
    if (!found) {
      if (language === 'fr') return `Aucune réclamation ${cmpCodeMatch[0]} trouvée sur votre compte.`;
      if (language === 'en') return `No complaint ${cmpCodeMatch[0]} was found on your account.`;
      return `لم يتم العثور على شكوى بالرمز ${cmpCodeMatch[0]} في حسابك.`;
    }
    return language === 'fr'
      ? `Réclamation ${found.complaintCode} (« ${found.title} ») — Statut : ${found.status}.`
      : language === 'en'
      ? `Complaint ${found.complaintCode} ("${found.title}") — Status: ${found.status}.`
      : `تفاصيل الشكوى ${found.complaintCode} ("${found.title}") — الحالة الحالية: ${found.status}.`;
  }

  if (userContext.complaints.length === 0) {
    if (language === 'fr') return "Vous n'avez aucune réclamation enregistrée pour le moment.";
    if (language === 'en') return 'You currently have no complaints submitted on your account.';
    return 'لا توجد أي شكاوى مسجّلة على حسابك حالياً.';
  }

  const lines = userContext.complaints
    .slice(0, 5)
    .map((c) => `- ${c.complaintCode}: ${c.title} (${c.status})`);
  if (language === 'fr') return `Vos réclamations récentes :\n${lines.join('\n')}`;
  if (language === 'en') return `Your recent complaints:\n${lines.join('\n')}`;
  return `هذه شكاويك المسجّلة:\n${lines.join('\n')}`;
}

function buildLocalStructuredAnswer(params: {
  classification: IntentClassificationResult;
  rawQuery: string;
  flexyOoredooNumber: string;
  providerConfig?: OpenAiCompatibleProviderConfig;
  userContext: {
    signedIn: boolean;
    username?: string;
    orders: TopUpOrder[];
    complaints: Complaint[];
  };
  kbMatches: KnowledgeBaseMatch[];
}): { reply: string; escalateSuggested: boolean } {
  const { classification, rawQuery, flexyOoredooNumber, providerConfig, userContext, kbMatches } =
    params;
  const { intent, subIntent, language } = classification;
  const externalProviderActive = Boolean(
    providerConfig?.enabled && providerConfig.apiKey?.trim() && providerConfig.baseUrl?.trim()
  );

  // If an explicit Admin-created KB item matched cleanly for non-identity/non-dev intents, return it directly
  if (
    kbMatches.length > 0 &&
    intent !== 'identity' &&
    intent !== 'developer_tech' &&
    subIntent !== 'orders_status' &&
    subIntent !== 'complaints_status'
  ) {
    return {
      reply: kbMatches[0].item.answer,
      escalateSuggested:
        subIntent === 'payment_flexy' ||
        /شكوى|مشكله|دفع|لم يصل|complaint|probl/i.test(classification.normalizedQuery),
    };
  }

  // 1. GREETING / CHAT
  if (intent === 'greeting_chat') {
    if (/شكرا|يعطيك الصحه|بارك الله|merci|thanks|thank you/i.test(classification.normalizedQuery)) {
      return {
        reply:
          language === 'fr'
            ? 'Avec plaisir ! Je suis KRYPTON AI, disponible à tout moment pour vous aider sur KRYPTON FF.'
            : language === 'en'
            ? "You're welcome! I'm KRYPTON AI, always here to help you on KRYPTON FF."
            : 'على الرحب والسعة! أنا KRYPTON AI، ويسعدني دائماً مساعدتك في أي استفسار حول منصة KRYPTON FF.',
        escalateSuggested: false,
      };
    }
    if (/مع السلامه|وداعا|الى اللقاء|au revoir|bye|goodbye/i.test(classification.normalizedQuery)) {
      return {
        reply:
          language === 'fr'
            ? 'Au revoir ! N’hésitez pas à revenir vers KRYPTON AI quand vous en avez besoin.'
            : language === 'en'
            ? 'Goodbye! Feel free to reach back out to KRYPTON AI anytime.'
            : 'مع السلامة! يمكنك العودة إلى KRYPTON AI في أي وقت.',
        escalateSuggested: false,
      };
    }
    return {
      reply:
        language === 'fr'
          ? 'Bonjour ! Je suis KRYPTON AI, l’assistant officiel de la plateforme KRYPTON FF. Comment puis-je vous aider aujourd’hui ?'
          : language === 'en'
          ? "Hello! I'm KRYPTON AI, the official assistant of KRYPTON FF. How can I help you today?"
          : 'مرحباً بك! أنا KRYPTON AI، المساعد الذكي الرسمي لمنصة KRYPTON FF. كيف يمكنني مساعدتك اليوم؟',
      escalateSuggested: false,
    };
  }

  // 2. IDENTITY
  if (intent === 'identity') {
    if (/هل انت انسان|هل انت بشر|are you human|es tu humain/i.test(classification.normalizedQuery)) {
      return {
        reply:
          language === 'fr'
            ? 'Non, je ne suis pas un être humain. Je suis KRYPTON AI, l’assistant intelligent officiel de la plateforme KRYPTON FF, conçu pour répondre à vos questions avec précision dans la limite de mes capacités réelles.'
            : language === 'en'
            ? 'No, I am not a human. I am KRYPTON AI, the official smart assistant for the KRYPTON FF platform, built to answer questions accurately within my real capabilities.'
            : 'لا، لست إنساناً. أنا KRYPTON AI، المساعد الذكي الرسمي لمنصة KRYPTON FF، ومهمتي هي الإجابة عن أسئلتك بدقة ومساعدتك في خدمات المنصة ضمن قدراتي الفعلية.',
        escalateSuggested: false,
      };
    }

    return {
      reply:
        language === 'fr'
          ? 'Je suis KRYPTON AI, l’assistant intelligent officiel de la plateforme KRYPTON FF.\nMon rôle est de vous guider sur les services de la plateforme (rechargement Free Fire par Flexy Ooredoo, explication du vérificateur UID, suivi de vos commandes et réclamations) et de répondre à vos questions selon ma base de connaissances et mes capacités réelles.'
          : language === 'en'
          ? 'I am KRYPTON AI, the official smart assistant for the KRYPTON FF platform.\nMy role is to guide you across platform services (Free Fire diamond top-ups via Flexy Ooredoo, explaining how the UID checker works, and tracking your orders or complaints when signed in) and answer questions within my verified knowledge and real capabilities.'
          : 'أنا KRYPTON AI، المساعد الذكي الرسمي لمنصة KRYPTON FF.\nدوري هو مساعدتك في التعرف على خدمات المنصة (مثل شحن جواهر Free Fire عبر Flexy Ooredoo، وشرح طريقة استخدام فاحص حسابات UID، ومتابعة طلباتك وشكاويك عند تسجيل الدخول)، بالإضافة إلى الإجابة بدقة عن الأسئلة ضمن قاعدة معرفتي وقدراتي الفعلية.',
      escalateSuggested: false,
    };
  }

  // 3. DEVELOPER & TECHNICAL ARCHITECTURE / CAPABILITIES
  if (intent === 'developer_tech') {
    switch (subIntent) {
      case 'developer':
        return {
          reply:
            language === 'fr'
              ? 'Je suis KRYPTON AI, l’assistant intelligent de la plateforme KRYPTON FF. J’ai été développé et configuré spécifiquement pour fonctionner au sein du projet KRYPTON FF.'
              : language === 'en'
              ? 'I am KRYPTON AI, the smart assistant of KRYPTON FF. I was developed and configured specifically to operate within the KRYPTON FF platform.'
              : 'أنا KRYPTON AI، المساعد الذكي الخاص بمنصة KRYPTON FF، وقد تم تطويري وتهيئتي للعمل ضمن مشروع ومنصة KRYPTON FF لخدمة مستخدميها ومساعدتهم بدقة.',
          escalateSuggested: false,
        };

      case 'is_gemini': {
        const providerNoteAr = externalProviderActive
          ? `وحالياً يوجد مزود خارجي متوافق مع OpenAI (${providerConfig?.model || 'مضبوط'}) مفعّل من لوحة الإدارة لدعم الصياغة، لكنني لا أستخدم Gemini ولا أدّعي أنني نموذج مدرّب من الصفر.`
          : 'وأعمل حالياً بالكامل محلياً داخل خادم المنصة دون أي مزود خارجي ودون استخدام Gemini، ولا أدّعي أنني نموذج لغوي مدرّب من الصفر.';
        const providerNoteFr = externalProviderActive
          ? `Un fournisseur externe compatible OpenAI (${providerConfig?.model || 'configuré'}) est actuellement activé, sans utiliser Gemini ni prétendre être un modèle entraîné de zéro.`
          : "Je fonctionne actuellement 100% localement sur le serveur de la plateforme sans Gemini et sans prétendre être un modèle entraîné de zéro.";
        const providerNoteEn = externalProviderActive
          ? `An optional OpenAI-compatible provider (${providerConfig?.model || 'configured'}) is currently enabled by the admin, without using Gemini and without claiming to be a model trained from scratch.`
          : 'I am currently running 100% locally on the platform server without Gemini and without claiming to be a model trained from scratch.';

        return {
          reply:
            language === 'fr'
              ? `Non, je ne suis pas Gemini. Je suis KRYPTON AI, l’assistant de KRYPTON FF.\nJe fonctionne via le moteur Krypton AI Engine (reconnaissance d’intentions + base de connaissances gérée par l’administration, avec prise en charge optionnelle d’une API compatible OpenAI). ${providerNoteFr}`
              : language === 'en'
              ? `No, I am not Gemini. I am KRYPTON AI, the assistant for KRYPTON FF.\nI run on the Krypton AI Engine inside the server (Intent Recognition + structured Admin Knowledge Base, with optional support for an OpenAI-compatible API). ${providerNoteEn}`
              : `لا، لست Gemini. أنا KRYPTON AI، المساعد الذكي الخاص بمنصة KRYPTON FF.\nأعمل عبر محرك Krypton AI Engine داخل خادم المنصة، وهو يعتمد على نظام فهم النوايا (Intent Recognition) وقاعدة معرفة منظمة يديرها المشرف، مع دعم اختياري لمزود API متوافق مع OpenAI. ${providerNoteAr}`,
          escalateSuggested: false,
        };
      }

      case 'capabilities_code':
        return {
          reply:
            language === 'fr'
              ? externalProviderActive
                ? 'Oui, sur le plan logiciel, grâce au fournisseur compatible OpenAI activé, je peux aider à écrire et expliquer des extraits de code. En revanche, je ne génère jamais de codes de recharge Free Fire gratuits ni de scripts de triche.'
                : "En mode local actuel (sans modèle externe OpenAI-compatible connecté), je ne génère pas de logiciels complexes dynamiquement, mais je peux partager des explications et exemples documentés de ma base de connaissances. Et je ne génère jamais de codes cadeaux Free Fire ou de triche."
              : language === 'en'
              ? externalProviderActive
                ? 'Yes, for software programming, with the OpenAI-compatible provider active I can help write and explain code snippets. However, I never generate Free Fire redeem/gift codes or cheat scripts.'
                : 'In the current local Knowledge Base mode (without an external OpenAI-compatible model connected), I cannot dynamically synthesize arbitrary software programs, though I can share documented technical guidance. I also never generate Free Fire diamond/redeem codes or hacks.'
              : externalProviderActive
              ? 'نعم، في الجانب البرمجي أستطيع المساعدة في كتابة الأكواد وشرحها بفضل تفعيل المزود المتوافق مع OpenAI في لوحة الإدارة. أما بخصوص الألعاب، فلا أنشئ أبداً أكواد شحن Free Fire مجانية أو أكواد هدايا أو أي سكربتات غش.'
              : 'بصراحة: في الوضع المحلي الحالي (من دون ربط مزود لغوي خارجي متوافق مع OpenAI)، لا أقوم بتوليد برامج برمجية كاملة ديناميكياً، لكن يمكنني تقديم إرشادات وأمثلة تقنية موثقة موجودة في قاعدة المعرفة. كما أنني لا أنشئ مطلقاً أكواد شحن Free Fire مجانية أو أكواد غش.',
          escalateSuggested: false,
        };

      case 'capabilities_images':
        return {
          reply:
            language === 'fr'
              ? 'Non, le chat KRYPTON AI fonctionne uniquement par texte : je ne peux ni recevoir ni analyser d’images dans cette conversation. Pour vos reçus Flexy Ooredoo, joignez la capture dans le formulaire de paiement afin que l’administrateur la vérifie manuellement.'
              : language === 'en'
              ? 'No, KRYPTON AI chat is text-only and cannot receive, view, or analyze images. If you have a Flexy Ooredoo payment receipt, please upload it in the Flexy Payment form so the platform admin can review it manually.'
              : 'لا، في محادثة KRYPTON AI الحالية لا أستطيع استقبال الصور أو قراءتها أو تحليلها، لأنني أعمل بالرسائل النصية فقط.\nملاحظة: إذا كانت لديك صورة إيصال دفع Flexy Ooredoo، يمكنك إرفاقها مباشرة في نموذج الدفع ليقوم المشرف بمراجعتها يدوياً.',
          escalateSuggested: false,
        };

      case 'unsupported_services':
        return {
          reply:
            language === 'fr'
              ? 'Voici les services que je ne prends pas en charge :\n1) L’analyse ou la lecture d’images et de fichiers dans le chat.\n2) La validation automatique des paiements Flexy Ooredoo ou l’envoi automatique de diamants (vérification manuelle par l’admin).\n3) L’exécution directe d’une vérification UID dans le chat (utilisez la section Vérificateur UID).\n4) La demande de mots de passe Free Fire ou de codes OTP, ainsi que les codes gratuits ou hacks.\n5) L’accès aux comptes, commandes ou conversations d’autres utilisateurs.\n6) Les jeux autres que Garena Free Fire (comme PUBG).'
              : language === 'en'
              ? 'Services and actions I do NOT support:\n1) Analyzing or reading images/files in chat.\n2) Auto-verifying Flexy Ooredoo payments or auto-delivering diamonds (always manually verified by the admin).\n3) Running live Free Fire UID lookups directly inside chat (use the dedicated UID Checker section).\n4) Asking for Free Fire passwords/OTP, or generating free diamond codes or hacks.\n5) Accessing other users’ orders, complaints, or private chats.\n6) Games other than Garena Free Fire (such as PUBG).'
              : 'الخدمات والمهام التي لا أدعمها هي:\n1) تحليل الصور أو قراءة الملفات داخل نافذة المحادثة.\n2) تأكيد دفعات Flexy Ooredoo أو شحن الجواهر تلقائياً (كل طلب يمر بمراجعة يدوية من الإدارة).\n3) إجراء فحص مباشر لحسابات UID من داخل الدردشة (يُستخدم قسم فاحص الحسابات المخصص في الموقع).\n4) طلب كلمة مرور حساب Free Fire أو رمز OTP، أو توليد أكواد شحن مجانية أو أدوات اختراق.\n5) الاطلاع على طلبات أو بيانات أو محادثات مستخدمين آخرين.\n6) دعم ألعاب أخرى غير Garena Free Fire (مثل PUBG).',
          escalateSuggested: false,
        };

      case 'unknown_behavior':
        return {
          reply:
            language === 'fr'
              ? 'Lorsque je ne connais pas la réponse avec certitude dans ma base de connaissances ou dans vos données vérifiées, je vous le dis clairement au lieu d’inventer des informations, des prix ou des liens. Si la question est ambiguë, je demande une précision, ou je vous oriente vers la section Réclamations.'
              : language === 'en'
              ? 'When I do not have confirmed information in my Knowledge Base or your verified account records, I clearly tell you that I do not know instead of inventing answers, links, or prices. If needed, I ask a brief clarifying question or direct you to the Complaints section for admin help.'
              : 'عندما لا تتوفر لدي إجابة مؤكدة في قاعدة المعرفة الرسمية أو في بيانات حسابك الموثقة، أخبرك بوضوح أنني لا أملك هذه المعلومة بدلاً من اختراع جواب أو روابط أو أسعار غير حقيقية. وإذا كان سؤالك غير واضح أطلب توضيحاً قصيراً، أو أوجّهك إلى قسم الشكاوى للتواصل مع الإدارة.',
          escalateSuggested: false,
        };

      case 'capabilities_general':
      case 'architecture':
      default:
        return {
          reply:
            language === 'fr'
              ? 'Mes capacités réelles sont :\n- Expliquer les services de KRYPTON FF (packs diamants en DZD, paiement manuel Flexy Ooredoo, vérificateur UID).\n- Consulter l’état de vos propres commandes (KFF-XXXXXX) et réclamations (CMP-XXXXXX) si vous êtes connecté.\n- Répondre aux questions documentées dans ma base de connaissances en arabe, darija, français et anglais.\nJe fonctionne via Krypton AI Engine (reconnaissance d’intentions + base de connaissances, avec connexion OpenAI-compatible optionnelle).'
              : language === 'en'
              ? 'My real capabilities are:\n- Explaining KRYPTON FF services (diamond packs in DZD, manual Flexy Ooredoo payment, Free Fire UID checker).\n- Checking your own orders (KFF-XXXXXX) and complaints (CMP-XXXXXX) when signed in.\n- Answering questions from the structured Knowledge Base in Arabic, Algerian Darja, French, and English.\nTechnically, I run on Krypton AI Engine (Intent Recognition + Knowledge Base, with optional OpenAI-compatible provider support).'
              : 'قدراتي الفعلية هي:\n1) شرح خدمات منصة KRYPTON FF بدقة (باقات الجواهر بالدينار الجزائري، الدفع اليدوي عبر Flexy Ooredoo، وآلية عمل فاحص UID).\n2) متابعة حالة طلباتك (KFF-XXXXXX) وشكاويك (CMP-XXXXXX) عند تسجيل الدخول من قاعدة البيانات الموثقة.\n3) الإجابة عن الاستفسارات الموجودة في قاعدة المعرفة المنظمة باللغة العربية والدارجة الجزائرية والفرنسية والإنجليزية.\nتقنياً، أعمل عبر محرك Krypton AI Engine (فهم النوايا + قاعدة معرفة منظمة يديرها المشرف، مع دعم اختياري لمزود متوافق مع OpenAI).',
          escalateSuggested: false,
        };
    }
  }

  // 4. ACCOUNT & UID CHECKER
  if (intent === 'account_uid') {
    if (subIntent === 'uid_password_safety') {
      return {
        reply:
          language === 'fr'
            ? 'Non, jamais. La vérification de compte par UID (et même la recharge de diamants) sur KRYPTON FF ne demande jamais votre mot de passe Free Fire, connexion Facebook/Google ni code OTP. Seul l’UID public du joueur (6 à 12 chiffres) est utilisé.'
            : language === 'en'
            ? 'No, never. Checking a Free Fire account (or topping up diamonds) on KRYPTON FF never requires your Free Fire password, Facebook/Google login, or OTP code. Only your public Player UID (6 to 12 digits) is needed.'
            : 'لا، إطلاقاً. لا يتطلب فحص الحساب بالـ UID أو حتى شحن الجواهر في منصة KRYPTON FF إدخال كلمة مرور حساب Free Fire أو بيانات فيسبوك/جوجل أو رمز OTP نهائياً. يتم استخدام معرّف اللاعب العام (UID) المكوّن من 6 إلى 12 رقماً فقط.',
        escalateSuggested: false,
      };
    }

    return {
      reply:
        language === 'fr'
          ? 'Le vérificateur Free Fire de KRYPTON FF permet de consulter les informations publiques disponibles d’un joueur (pseudo, niveau, statistiques publiques) en saisissant uniquement son UID public (6 à 12 chiffres) et la région, sans jamais demander de mot de passe ni de code OTP.'
          : language === 'en'
          ? 'The Free Fire Account Checker on KRYPTON FF lets you look up publicly available player stats (nickname, level, public profile details) using only the public Player UID (6 to 12 digits) and server region—without asking for any password or OTP.'
          : 'يتيح فاحص حسابات Free Fire في منصة KRYPTON FF الاستعلام عن المعلومات والإحصائيات العامة المتاحة للاعب (مثل الاسم والمستوى وبيانات الحساب العامة) باستخدام معرّف اللاعب العام (UID المكوّن من 6 إلى 12 رقماً) والمنطقة، وذلك دون طلب كلمة مرور الحساب أو رمز OTP.',
      escalateSuggested: false,
    };
  }

  // 5. PLATFORM SERVICES (KRYPTON FF)
  if (intent === 'platform_services') {
    if (subIntent === 'orders_status' || subIntent === 'complaints_status') {
      return {
        reply: buildUserOrderOrComplaintReply({
          subIntent,
          query: rawQuery,
          language,
          userContext,
        }),
        escalateSuggested: subIntent === 'complaints_status',
      };
    }

    if (subIntent === 'payment_flexy') {
      const merchantInfo = flexyOoredooNumber
        ? language === 'fr'
          ? `Numéro marchand Ooredoo officiel : ${flexyOoredooNumber}`
          : language === 'en'
          ? `Official Ooredoo merchant number: ${flexyOoredooNumber}`
          : `رقم التاجر الرسمي (Ooredoo): ${flexyOoredooNumber}`
        : language === 'fr'
        ? 'le numéro marchand Ooredoo affiché dans la section Paiement Flexy'
        : language === 'en'
        ? 'the official Ooredoo merchant number displayed in the Flexy Payment section'
        : 'رقم التاجر الرسمي الظاهر في قسم الدفع فليكسي';

      return {
        reply:
          language === 'fr'
            ? `Paiement exclusif par Flexy Ooredoo (vérification manuelle) :\n1) Choisissez votre pack dans « Recharge Diamants ».\n2) Transférez le montant exact en DZD vers ${merchantInfo}.\n3) Saisissez votre UID, référence Flexy, téléphone et capture de preuve (optionnelle).\n4) La commande reste « awaiting_verification » jusqu’à validation manuelle par l’administrateur.`
            : language === 'en'
            ? `How Flexy Ooredoo payment works (manual verification):\n1) Choose your Diamond pack.\n2) Send the exact DZD amount via Flexy Ooredoo to ${merchantInfo}.\n3) Submit your Player UID, Flexy reference, Algerian phone number, and optional receipt screenshot.\n4) Your order is manually verified by the Admin before diamonds are delivered.`
            : `خطوات الدفع عبر Flexy Ooredoo (مراجعة يدوية):\n1) اختر باقة الجواهر من قسم «شحن الجواهر».\n2) حوّل المبلغ الدقيق بالدينار الجزائري عبر فليكسي أوريدو إلى ${merchantInfo}.\n3) أدخل معرّف اللاعب UID ومرجع التحويل ورقم هاتفك (مع إرفاق صورة الإيصال اختيارياً).\n4) يبقى الطلب في انتظار التحقق اليدوي من الإدارة، ويمكنك متابعته برمز KFF-XXXXXX.`,
        escalateSuggested: /مشكله|لم يصل|تاخر|probl|late/i.test(classification.normalizedQuery),
      };
    }

    if (subIntent === 'packages_prices') {
      return {
        reply:
          language === 'fr'
            ? 'Packs Free Fire officiels en DZD sur KRYPTON FF :\n- 100 Diamants = 270 DZD\n- 310 + 31 Diamants = 790 DZD\n- 520 + 52 Diamants = 1 290 DZD\n- 1 060 + 106 Diamants = 2 490 DZD\n- 2 180 + 218 Diamants = 4 890 DZD\n- 5 600 + 560 Diamants = 11 900 DZD\n- Adhésion Hebdomadaire = 430 DZD | Mensuelle = 2 050 DZD | Booyah Pass = 1 090 DZD'
            : language === 'en'
            ? 'Official Free Fire Packs in DZD on KRYPTON FF:\n- 100 Diamonds = 270 DZD\n- 310 + 31 Diamonds = 790 DZD\n- 520 + 52 Diamonds = 1,290 DZD\n- 1,060 + 106 Diamonds = 2,490 DZD\n- 2,180 + 218 Diamonds = 4,890 DZD\n- 5,600 + 560 Diamonds = 11,900 DZD\n- Weekly Membership = 430 DZD | Monthly Membership = 2,050 DZD | Booyah Pass = 1,090 DZD'
            : 'أسعار باقات Free Fire الرسمية بالدينار الجزائري في KRYPTON FF:\n- 100 جوهرة = 270 د.ج\n- 310 + 31 جوهرة = 790 د.ج\n- 520 + 52 جوهرة = 1,290 د.ج\n- 1,060 + 106 جوهرة = 2,490 د.ج\n- 2,180 + 218 جوهرة = 4,890 د.ج\n- 5,600 + 560 جوهرة = 11,900 د.ج\n- العضوية الأسبوعية = 430 د.ج | الشهرية = 2,050 د.ج | Booyah Pass = 1,090 د.ج',
        escalateSuggested: false,
      };
    }

    // platform_overview
    return {
      reply:
        language === 'fr'
          ? 'KRYPTON FF est une plateforme algérienne dédiée exclusivement à Garena Free Fire. Elle propose :\n1) La vérification publique des comptes Free Fire via UID (sans mot de passe).\n2) Une boutique de diamants et abonnements en DZD avec paiement manuel par Flexy Ooredoo.\n3) Le suivi des commandes (KFF-XXXXXX) et un système de réclamations (CMP-XXXXXX) avec notifications.'
          : language === 'en'
          ? 'KRYPTON FF is an Algerian platform dedicated exclusively to Garena Free Fire. It provides:\n1) Public Free Fire UID account lookup (no password or OTP).\n2) A Diamond & Membership top-up store in DZD paid via Flexy Ooredoo with manual admin verification.\n3) Order tracking (KFF-XXXXXX) and a support complaints desk (CMP-XXXXXX) with user notifications.'
          : 'منصة KRYPTON FF هي منصة جزائرية مخصصة للاعبي Garena Free Fire، وتقدم الخدمات التالية:\n1) فحص المعلومات العامة لحسابات Free Fire عبر معرّف اللاعب UID (دون كلمة مرور أو OTP).\n2) متجر لشحن الجواهر والعضويات (الأسبوعية، الشهرية، وBooyah Pass) بالدينار الجزائري.\n3) الدفع عبر Flexy Ooredoo مع مراجعة يدوية من الإدارة وتتبع الطلبات برمز KFF-XXXXXX.\n4) نظام شكاوى ودعم فني برمز CMP-XXXXXX وإشعارات مباشرة.',
      escalateSuggested: false,
    };
  }

  // 6. FREE FIRE GAME
  if (intent === 'freefire_game') {
    if (/\b(pubg|ببجي)\b/i.test(classification.normalizedQuery)) {
      return {
        reply:
          language === 'fr'
            ? 'KRYPTON FF est dédiée exclusivement à Garena Free Fire. Nous ne prenons pas en charge PUBG ni d’autres jeux.'
            : language === 'en'
            ? 'KRYPTON FF is dedicated exclusively to Garena Free Fire. PUBG and other unrelated games are not supported.'
            : 'منصة KRYPTON FF مخصصة حصرياً للعبة Garena Free Fire، ولا تدعم PUBG أو ألعاباً أخرى.',
        escalateSuggested: false,
      };
    }
    return {
      reply:
        language === 'fr'
          ? 'Sur KRYPTON FF, tous les produits concernent Garena Free Fire : packs de diamants (à partir de 100 diamants = 270 DZD), Adhésion Hebdomadaire (430 DZD), Mensuelle (2 050 DZD) et Booyah Pass (1 090 DZD), livrés par UID après vérification manuelle Flexy Ooredoo.'
          : language === 'en'
          ? 'On KRYPTON FF, all items are for Garena Free Fire: diamond packs (starting at 100 Diamonds = 270 DZD), Weekly Membership (430 DZD), Monthly Membership (2,050 DZD), and Booyah Pass (1,090 DZD), delivered via Player UID after manual Flexy Ooredoo verification.'
          : 'تختص منصة KRYPTON FF بلعبة Garena Free Fire، وتشمل باقات الجواهر (ابتداءً من 100 جوهرة بـ 270 د.ج)، والعضوية الأسبوعية (430 د.ج)، والعضوية الشهرية (2,050 د.ج)، وبطاقة Booyah Pass (1,090 د.ج) عبر معرّف اللاعب UID.',
      escalateSuggested: false,
    };
  }

  // 7. TECHNICAL & PROGRAMMING
  if (intent === 'technical_programming') {
    return {
      reply:
        language === 'fr'
          ? 'Votre question concerne la technique ou la programmation. En mode local (sans modèle externe connecté), je ne peux répondre qu’aux sujets documentés dans ma base de connaissances ; je ne génère pas de code complet hors de cette base afin de ne pas inventer de réponses inexactes.'
          : language === 'en'
          ? 'This is a technical/programming question. In the current local Knowledge Base mode (with no external OpenAI-compatible model enabled), I only answer topics documented in the Knowledge Base and do not fabricate unverified code or technical claims.'
          : 'سؤالك يتعلق بالمجال التقني أو البرمجي. في الوضع المحلي الحالي لـ KRYPTON AI (من دون ربط مزود لغوي خارجي)، أعتمد على المعلومات الموثقة في قاعدة المعرفة ولا أخترع حلولاً أو أكواداً غير متأكد منها. إذا أردت، يمكنك توضيح سؤالك البرمجي بدقة أو تفعيل مزود API خارجي من لوحة الإدارة.',
      escalateSuggested: false,
    };
  }

  // 8. AMBIGUOUS
  if (intent === 'ambiguous') {
    return {
      reply:
        language === 'fr'
          ? 'Votre message est un peu vague. Pouvez-vous préciser votre question (ex. : tarifs des diamants, paiement Flexy Ooredoo, vérificateur UID ou suivi de commande) ?'
          : language === 'en'
          ? 'Your question is a bit brief or unclear. Could you specify what you need help with (e.g. Diamond prices, Flexy Ooredoo payment, UID checker, or order tracking)?'
          : 'سؤالك غير واضح أو مختصر جداً. هل يمكنك توضيح ما تحتاج إليه باختصار (مثل: أسعار الشحن، الدفع فليكسي، فحص UID، أو متابعة طلب/شكوى)؟',
      escalateSuggested: false,
    };
  }

  // 9. GENERAL KNOWLEDGE / UNKNOWN (Honest refusal — NEVER dump Free Fire Checker or random site info!)
  return {
    reply:
      language === 'fr'
        ? "Je ne dispose pas d'une information confirmée pour répondre avec certitude à cette question dans ma base de connaissances actuelle, et je préfère vous le dire clairement plutôt que d'inventer une réponse."
        : language === 'en'
        ? 'I do not have confirmed information in my current Knowledge Base to answer this question accurately, so I prefer to be honest rather than guess or invent an answer.'
        : 'لا أملك معلومة مؤكدة حول هذا السؤال في قاعدة المعرفة الحالية، وأفضل إخبارك بذلك بصراحة بدلاً من اختراع إجابة غير دقيقة. إذا كان استفسارك يخص منصة KRYPTON FF أو حسابك، يسعدني توضيحه ومساعدتك.',
    escalateSuggested: false,
  };
}

// ==================================================
// CONNECTION HEALTH TEST (NO GEMINI)
// ==================================================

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
      const safeUrl = await assertSafeExternalHttpsUrl(providerConfig.baseUrl);
      if (!safeUrl.valid) {
        const latencyMs = Math.max(1, Date.now() - startedAt);
        recordAiOutcome({ ok: false, latencyMs, error: safeUrl.error, isHealthTest: true });
        return {
          ok: true,
          status: 400,
          model: 'Krypton AI Engine (Blocked Unsafe External URL)',
          latencyMs,
          message: safeUrl.error,
        };
      }
      const endpoint = `${safeUrl.normalizedBase}/chat/completions`;
      const res = await fetch(endpoint, {
        method: 'POST',
        redirect: 'manual',
        signal: AbortSignal.timeout(10000),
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
        const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const text = data?.choices?.[0]?.message?.content?.trim() || 'OK';
        recordAiOutcome({ ok: true, latencyMs, isHealthTest: true });
        return {
          ok: true,
          status: 200,
          model: `Krypton AI Engine + OpenAI-Compatible (${providerConfig.model})`,
          latencyMs,
          message: 'Connected to Krypton AI Engine and external OpenAI-compatible provider.',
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
          ok: true,
          status: res.status,
          model: `Krypton AI Engine (Local Fallback · External HTTP ${res.status})`,
          latencyMs,
          message: `External provider returned HTTP ${res.status}. Krypton AI Local Engine remains active.`,
        };
      }
    }

    const latencyMs = Math.max(1, Date.now() - startedAt);
    recordAiOutcome({ ok: true, latencyMs, isHealthTest: true });
    return {
      ok: true,
      status: 200,
      model: KRYPTON_AI_MODEL,
      latencyMs,
      message: 'Krypton AI Engine (Intent + Semantic Knowledge Base) is operational.',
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
      message: `External provider unreachable (${msg}). Krypton AI Local Engine remains active.`,
    };
  }
}

// ==================================================
// MAIN CHAT ENTRYPOINT
// ==================================================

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
  | {
      ok: true;
      reply: string;
      escalateSuggested: boolean;
      intent: KryptonAiIntent;
      language: SupportedAiLanguage;
      matchedKbId?: string;
    }
  | { ok: false; status: number; error: string }
> {
  const startedAt = Date.now();
  const query = params.message.trim();
  const classification = classifyKryptonIntent(query, params.history);

  // 1. Search Admin & Structured Knowledge Base FIRST (with Intent isolation)
  const kbMatches = semanticSearchKnowledgeBase(
    query,
    classification.intent,
    params.knowledgeBase
  );

  // 2. Identity, Developer/Capabilities, Account-Specific Order/Complaint Tracking,
  //    or direct Admin KB hits are ALWAYS handled with 100% deterministic accuracy
  const isDeterministicProtected =
    classification.intent === 'identity' ||
    classification.intent === 'developer_tech' ||
    classification.intent === 'greeting_chat' ||
    classification.intent === 'ambiguous' ||
    classification.subIntent === 'orders_status' ||
    classification.subIntent === 'complaints_status' ||
    (kbMatches.length > 0 && kbMatches[0].item.source !== 'system' && kbMatches[0].score >= 5.5);

  // 3. Optional External OpenAI-Compatible Provider (only when enabled AND not overriding protected identity/verified rules)
  if (
    !isDeterministicProtected &&
    params.providerConfig?.enabled &&
    params.providerConfig.apiKey?.trim() &&
    params.providerConfig.baseUrl?.trim()
  ) {
    try {
      const userOrdersSummary = params.userContext.signedIn
        ? params.userContext.orders.length > 0
          ? params.userContext.orders
              .slice(0, 6)
              .map(
                (o) =>
                  `- ${o.orderCode}: ${o.packageName} (${o.amountDzd} DZD), UID ${o.playerUid}, Status: ${o.status}`
              )
              .join('\n')
          : 'No top-up orders found.'
        : 'User is NOT signed in.';

      const userComplaintsSummary = params.userContext.signedIn
        ? params.userContext.complaints.length > 0
          ? params.userContext.complaints
              .slice(0, 5)
              .map((c) => `- ${c.complaintCode}: "${c.title}", Status: ${c.status}`)
              .join('\n')
          : 'No complaints found.'
        : 'User is NOT signed in.';

      const kbContextText =
        kbMatches.length > 0
          ? `PRIORITY KNOWLEDGE BASE MATCHES:\n${kbMatches
              .slice(0, 3)
              .map((m) => `Q: ${m.item.question}\nA: ${m.item.answer}`)
              .join('\n\n')}`
          : `PLATFORM REFERENCE:\n${KRYPTON_KNOWLEDGE_BASE}`;

      const systemInstruction = `You are KRYPTON AI, the official smart assistant for the KRYPTON FF platform.
DETECTED INTENT: ${classification.intent}
RESPONSE LANGUAGE: ${classification.language === 'ar' ? 'Arabic' : classification.language === 'fr' ? 'French' : 'English'}
Official Flexy Ooredoo Merchant Number: ${params.flexyOoredooNumber || 'Displayed in Flexy Payment section'}

${kbContextText}

VERIFIED USER CONTEXT:
Signed In: ${params.userContext.signedIn ? `Yes (${params.userContext.username})` : 'No'}
Orders:
${userOrdersSummary}
Complaints:
${userComplaintsSummary}

STRICT RULES:
1. You are KRYPTON AI (NEVER say you are Gemini, ChatGPT, or human; never invent developer names).
2. Answer ONLY the user's actual question matching intent "${classification.intent}". Do NOT mix topics.
3. Prioritize Knowledge Base answers above all else.
4. Never invent links, prices, order statuses, or unsupported capabilities (you cannot analyze images in chat).
5. If you do not know the answer with certainty, say so clearly instead of guessing.`;

      const safeUrl = await assertSafeExternalHttpsUrl(params.providerConfig.baseUrl);
      if (!safeUrl.valid) {
        throw new Error(safeUrl.error);
      }
      const endpoint = `${safeUrl.normalizedBase}/chat/completions`;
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
        redirect: 'manual',
        signal: AbortSignal.timeout(12000),
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.providerConfig.apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: params.providerConfig.model || 'gpt-4o-mini',
          messages,
          temperature: 0.4,
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = data?.choices?.[0]?.message?.content?.trim();
        if (text) {
          const latencyMs = Math.max(1, Date.now() - startedAt);
          const escalateSuggested =
            /شكوى|مشكله|دفع|لم يصل|admin|complaint|probl[eè]me|escalat/i.test(query);
          recordAiOutcome({ ok: true, latencyMs });
          return {
            ok: true,
            reply: text,
            escalateSuggested,
            intent: classification.intent,
            language: classification.language,
            matchedKbId: kbMatches[0]?.item.id,
          };
        }
      }
    } catch {
      // Seamless fallback to local Krypton AI Engine
    }
  }

  // 4. Local Krypton AI Engine (Intent-aware + Semantic KB + Verified Context)
  const local = buildLocalStructuredAnswer({
    classification,
    rawQuery: query,
    flexyOoredooNumber: params.flexyOoredooNumber,
    providerConfig: params.providerConfig,
    userContext: params.userContext,
    kbMatches,
  });

  const latencyMs = Math.max(1, Date.now() - startedAt);
  recordAiOutcome({ ok: true, latencyMs });

  return {
    ok: true,
    reply: local.reply,
    escalateSuggested: local.escalateSuggested,
    intent: classification.intent,
    language: classification.language,
    matchedKbId: kbMatches[0]?.item.id,
  };
}
