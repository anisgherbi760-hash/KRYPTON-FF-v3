import type {
  AiClientContext,
  AiConversationTurn,
  AiDataSource,
  AiIntegrationProviderId,
  AiRuntimeMetrics,
  Complaint,
  KnowledgeBaseItem,
  KryptonAiIntent,
  OpenAiCompatibleProviderConfig,
} from '../src/types/krypton.ts';
import { callConfiguredAdminLlm, scrubAiSecret } from './ai-integrations.ts';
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
  subIntent?:
    | DeveloperTechSubIntent
    | 'complaints_status'
    | 'store_removed'
    | 'platform_overview'
    | 'uid_password_safety'
    | 'uid_checker_overview'
    | 'pubg_checker_overview'
    | 'dna_generator'
    | 'music_settings';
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
  externalSuccessTotal: 0,
  externalErrorsTotal: 0,
  fallbackTotal: 0,
  diagnosticTotal: 0,
};

const MAX_LATENCY_SAMPLES = 200;
const recentLatenciesMs: number[] = [];

function recordAiOutcome(params: {
  ok: boolean;
  latencyMs: number;
  error?: string;
  isHealthTest?: boolean;
  externalAttempted?: boolean;
  externalOk?: boolean;
  usedFallback?: boolean;
  usedDiagnostic?: boolean;
}) {
  aiRuntimeMetrics.requestsTotal += 1;
  aiRuntimeMetrics.lastLatencyMs = params.latencyMs;
  recentLatenciesMs.push(params.latencyMs);
  if (recentLatenciesMs.length > MAX_LATENCY_SAMPLES) {
    recentLatenciesMs.shift();
  }
  const sum = recentLatenciesMs.reduce((acc, v) => acc + v, 0);
  aiRuntimeMetrics.avgLatencyMs = Math.round(sum / recentLatenciesMs.length);

  if (params.externalAttempted) {
    if (params.externalOk) {
      aiRuntimeMetrics.externalSuccessTotal = (aiRuntimeMetrics.externalSuccessTotal ?? 0) + 1;
    } else {
      aiRuntimeMetrics.externalErrorsTotal = (aiRuntimeMetrics.externalErrorsTotal ?? 0) + 1;
    }
  }
  if (params.usedFallback) {
    aiRuntimeMetrics.fallbackTotal = (aiRuntimeMetrics.fallbackTotal ?? 0) + 1;
  }
  if (params.usedDiagnostic) {
    aiRuntimeMetrics.diagnosticTotal = (aiRuntimeMetrics.diagnosticTotal ?? 0) + 1;
  }

  if (params.ok) {
    aiRuntimeMetrics.successTotal += 1;
  } else {
    aiRuntimeMetrics.errorsTotal += 1;
    aiRuntimeMetrics.lastError = (params.error || 'AI request failed.').slice(0, 240);
    aiRuntimeMetrics.lastErrorAt = new Date().toISOString();
  }

  if (!params.ok && params.externalAttempted && !params.externalOk) {
    // Already recorded above
  } else if (params.externalAttempted && !params.externalOk && params.error) {
    aiRuntimeMetrics.lastError = params.error.slice(0, 240);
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

  return `${baseLine}\n\nالحالة الحالية: جديدة (قيد انتظار مراجعة ورد الإدارة).\nملاحظة: لم يتم حل الشكوى بعد؛ سيقوم المشرف بمراجعة رسالتك والرد عليك مباشرة هنا مع إرسال إشعار لحسابك فور الرد.`;
}

const STOP_WORDS = new Set([
  'ما', 'ماذا', 'من', 'هل', 'كيف', 'كم', 'متى', 'اين', 'لماذا', 'ماهي', 'ماهو',
  'في', 'على', 'عن', 'الى', 'مع', 'او', 'و', 'ثم', 'ان', 'أن', 'لا', 'لم', 'لن',
  'هذا', 'هذه', 'ذلك', 'تلك', 'التي', 'الذي', 'هو', 'هي', 'هم', 'انت', 'انا',
  'لي', 'لك', 'لنا', 'عند', 'عندما', 'اذا', 'لو', 'فقط',
  'واش', 'علاه', 'علاش', 'وين', 'تاع', 'ديال', 'برك', 'راه', 'راهم',
  'the', 'is', 'are', 'am', 'be', 'do', 'does', 'did', 'can', 'could', 'would',
  'what', 'who', 'how', 'when', 'where', 'why', 'which', 'a', 'an', 'in', 'on',
  'at', 'to', 'for', 'of', 'with', 'by', 'and', 'or', 'not', 'you', 'your', 'i', 'me', 'my',
  'le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'et', 'ou', 'est', 'sont',
  'qui', 'que', 'quoi', 'comment', 'combien', 'pourquoi', 'quand', 'pour',
  'avec', 'sans', 'dans', 'sur', 'par', 'je', 'tu', 'il', 'elle', 'nous', 'vous',
  'ce', 'cette', 'ces', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes', 'pas', 'ne',
]);

const SYNONYM_GROUPS: string[][] = [
  ['فحص', 'فاحص', 'تحقق', 'تفتيش', 'تشييك', 'تشيكر', 'يفحص', 'تفحص', 'checker', 'check', 'verify', 'verifier', 'inspect'],
  ['ببجي', 'بابجي', 'pubg', 'bgmi'],
  ['dna', 'بطاقه', 'بطاقات', 'هويه', 'توليد', 'شهاده', 'card', 'cards', 'carte'],
  ['موسيقي', 'صوت', 'اغنيه', 'اعدادات', 'music', 'audio', 'sound', 'musique'],
  ['كلمه مرور', 'باسورد', 'باسوورد', 'مودباس', 'سر', 'password', 'pass', 'mot de passe', 'otp'],
  ['شكوى', 'شكاوي', 'تذكره', 'مشكل', 'مشكله', 'دعم', 'complaint', 'complaints', 'support', 'ticket', 'reclamation'],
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

  s = s
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي');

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
    .replace(/\bجيمني\b|\bجيميني\b|\bجيمناي\b|\bجيماني\b/g, 'gemini')
    .replace(/\bكريبتون\b/g, 'krypton')
    .replace(/\bفري فاير\b|\bفريفاير\b/g, 'free fire')
    .replace(/\bبابجي\b|\bببجي\b/g, 'pubg')
    .replace(/\bتشيكر\b|\bشيكر\b/g, 'فاحص')
    .replace(/\bاي دي\b|\bايدي\b|\bالايدي\b/g, 'uid');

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
      /\b(qui|es-tu|es|tu|vous|comment|combien|quoi|quel|quelle|pourquoi|avec|sans|mot|passe|analyser|images?|developpe|developpeur|plateforme|points?|parrainage|carte|bonjour|salut|bonsoir|merci|je|mon|ma|mes|peux|fais|soutiens|supportes|quand|sais|aide|c'est|est-ce|qu'est)\b/i;
    const rawFrenchAccents = /[éèêëàâçîïôùûü]/i;
    if (frenchSignals.test(norm) || rawFrenchAccents.test(rawText)) {
      return 'fr';
    }
    return 'en';
  }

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

  if (
    /(^من انت$|من انت(?=\s|$)|انت من(?=\s|$)|انت مين|عرف بنفسك|عرفني بنفسك|ما اسمك|هل انت انسان|هل انت بشر|هل انت روبوت|هل انت بوت|who are you|what is your name|introduce yourself|are you human|are you a bot|qui es[- ]tu|quel est ton nom|presente[- ]toi|es[- ]tu humain)/i.test(
      norm
    ) &&
    !/(منصه|موقع|platform|plateforme|website|site|krypton)/i.test(norm)
  ) {
    return {
      intent: 'identity',
      language,
      normalizedQuery: norm,
      confidence: 0.99,
    };
  }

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

  // DNA Cards intent
  if (/(dna|بطاقه.*dna|بطاقه الهويه|توليد بطاقه|dna card|carte dna)/i.test(norm)) {
    return {
      intent: 'dna_cards',
      subIntent: 'dna_generator',
      language,
      normalizedQuery: norm,
      confidence: 0.97,
    };
  }

  // Music / Settings intent
  if (/(موسيقي|اغنيه|صوت الخلفيه|background music|musique)/i.test(norm)) {
    return {
      intent: 'platform_services',
      subIntent: 'music_settings',
      language,
      normalizedQuery: norm,
      confidence: 0.95,
    };
  }

  // Store / Flexy / Diamond queries -> clearly explain store removal
  if (
    /(فليكسي|اوريدو|شحن جواهر|شراء جواهر|باقات الجواهر|اسعار الجواهر|شحن شدات|flexy|ooredoo|buy diamonds|top ?up|diamond pack|recharge)/i.test(
      norm
    )
  ) {
    return {
      intent: 'platform_services',
      subIntent: 'store_removed',
      language,
      normalizedQuery: norm,
      confidence: 0.96,
    };
  }

  // Complaints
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

  // PUBG Mobile section
  if (/\bpubg\b/i.test(norm)) {
    return {
      intent: 'pubg_game',
      subIntent: 'pubg_checker_overview',
      language,
      normalizedQuery: norm,
      confidence: 0.95,
    };
  }

  // Account & UID Checker
  const mentionsUidOrChecker =
    /(?:^|\s)(uid|فاحص|فحص|checker|check|inspect|verifier|verification)(?=\s|$)/i.test(norm);
  const mentionsPasswordOrOtp =
    /(كلمه مرور|كلمه سر|otp|رمز تحقق|باسورد|password|mot de passe)/i.test(norm);

  if (mentionsUidOrChecker || (mentionsPasswordOrOtp && /(حساب|uid|free fire|pubg)/i.test(norm))) {
    return {
      intent: 'account_uid',
      subIntent: mentionsPasswordOrOtp ? 'uid_password_safety' : 'uid_checker_overview',
      language,
      normalizedQuery: norm,
      confidence: 0.96,
    };
  }

  if (
    /\bkrypton\b/i.test(norm) ||
    /(ما هي المنصه|ما هي هذه المنصه|عن الموقع|خدمات الموقع|خدمات المنصه|what is krypton|platform|plateforme|معرض الصور|تسجيل الدخول|انشاء حساب)/i.test(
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

  if (/(?:^|\s)(free fire|booyah pass|بوياه)(?=\s|$)/i.test(norm)) {
    return {
      intent: 'freefire_game',
      language,
      normalizedQuery: norm,
      confidence: 0.9,
    };
  }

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
          prevClass.intent === 'pubg_game' ||
          prevClass.intent === 'dna_cards' ||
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

  return {
    intent: 'general_knowledge',
    language,
    normalizedQuery: norm,
    confidence: 0.75,
  };
}

const CATEGORY_TO_INTENTS: Record<string, KryptonAiIntent[]> = {
  identity: ['identity'],
  developer_tech: ['developer_tech'],
  ai: ['developer_tech', 'identity'],
  capabilities: ['developer_tech'],
  checker: ['account_uid', 'freefire_game'],
  uid: ['account_uid'],
  pubg: ['pubg_game', 'account_uid'],
  dna: ['dna_cards'],
  platform: ['platform_services'],
  complaints: ['platform_services'],
  support: ['platform_services'],
  freefire: ['freefire_game', 'platform_services'],
  game: ['freefire_game', 'pubg_game'],
  technical: ['technical_programming'],
  programming: ['technical_programming'],
  general: ['general_knowledge', 'platform_services', 'freefire_game', 'pubg_game', 'technical_programming'],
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
    if (!categoryMatch && questionCoverage < 0.75) {
      continue;
    }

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
    if (normQuestion.includes(normQuery) || normQuery.includes(normQuestion)) {
      score += 5;
    }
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

function buildUserComplaintsReply(params: {
  query: string;
  language: SupportedAiLanguage;
  userContext: {
    signedIn: boolean;
    complaints: Complaint[];
  };
}): string {
  const { query, language, userContext } = params;
  const cmpCodeMatch = query.toUpperCase().match(/\bCMP-[A-F0-9]{4,8}\b/);

  if (!userContext.signedIn) {
    if (language === 'fr') {
      return "Pour consulter vos réclamations en temps réel, veuillez d'abord vous connecter à votre compte KRYPTON.";
    }
    if (language === 'en') {
      return 'Please sign in to your KRYPTON account to view and submit support complaints (CMP-XXXXXX).';
    }
    return 'لعرض حالة شكاويك المسجّلة أو إرسال شكوى جديدة، يرجى تسجيل الدخول إلى حسابك في KRYPTON أولاً.';
  }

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
  providerConfig?: OpenAiCompatibleProviderConfig;
  userContext: {
    signedIn: boolean;
    username?: string;
    complaints: Complaint[];
  };
  kbMatches: KnowledgeBaseMatch[];
}): { reply: string; escalateSuggested: boolean } {
  const { classification, rawQuery, providerConfig, userContext, kbMatches } = params;
  const { intent, subIntent, language } = classification;
  const externalProviderActive = Boolean(
    providerConfig?.enabled && providerConfig.apiKey?.trim() && providerConfig.baseUrl?.trim()
  );

  if (
    kbMatches.length > 0 &&
    intent !== 'identity' &&
    intent !== 'developer_tech' &&
    subIntent !== 'complaints_status' &&
    subIntent !== 'store_removed'
  ) {
    return {
      reply: kbMatches[0].item.answer,
      escalateSuggested: /شكوى|مشكله|complaint|probl/i.test(classification.normalizedQuery),
    };
  }

  if (intent === 'greeting_chat') {
    if (/شكرا|يعطيك الصحه|بارك الله|merci|thanks|thank you/i.test(classification.normalizedQuery)) {
      return {
        reply:
          language === 'fr'
            ? 'Avec plaisir ! Je suis KRYPTON AI, disponible à tout moment pour vous aider sur KRYPTON.'
            : language === 'en'
            ? "You're welcome! I'm KRYPTON AI, always here to help you on KRYPTON."
            : 'على الرحب والسعة! أنا KRYPTON AI، ويسعدني دائماً مساعدتك في أي استفسار حول منصة KRYPTON.',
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
          ? 'Bonjour ! Je suis KRYPTON AI, l’assistant officiel de la plateforme KRYPTON (Free Fire & PUBG Mobile). Comment puis-je vous aider aujourd’hui ?'
          : language === 'en'
          ? "Hello! I'm KRYPTON AI, the official assistant of KRYPTON (Free Fire & PUBG Mobile). How can I help you today?"
          : 'مرحباً بك! أنا KRYPTON AI، المساعد الذكي الرسمي لمنصة KRYPTON لفحص حسابات Free Fire وPUBG وبطاقات DNA. كيف يمكنني مساعدتك اليوم؟',
      escalateSuggested: false,
    };
  }

  if (intent === 'identity') {
    if (/هل انت انسان|هل انت بشر|are you human|es tu humain/i.test(classification.normalizedQuery)) {
      return {
        reply:
          language === 'fr'
            ? 'Non, je ne suis pas un être humain. Je suis KRYPTON AI, l’assistant intelligent officiel de la plateforme KRYPTON.'
            : language === 'en'
            ? 'No, I am not a human. I am KRYPTON AI, the official smart assistant for KRYPTON.'
            : 'لا، لست إنساناً. أنا KRYPTON AI، المساعد الذكي الرسمي لمنصة KRYPTON.',
        escalateSuggested: false,
      };
    }
    return {
      reply:
        language === 'fr'
          ? 'Je suis KRYPTON AI, l’assistant officiel de KRYPTON. Je vous guide sur la vérification des comptes Free Fire et PUBG (/pubg), les cartes KRYPTON DNA gratuites et vos réclamations.'
          : language === 'en'
          ? 'I am KRYPTON AI, the official assistant for KRYPTON. I help you with Free Fire & PUBG (/pubg) account checks, free KRYPTON DNA cards, and support tickets.'
          : 'أنا KRYPTON AI، المساعد الذكي الرسمي لمنصة KRYPTON.\nأساعدك في التعرف على فحص حسابات Free Fire وPUBG Mobile (/pubg)، إنشاء بطاقات KRYPTON DNA مجاناً، ومتابعة الشكاوى.',
      escalateSuggested: false,
    };
  }

  if (intent === 'developer_tech') {
    switch (subIntent) {
      case 'developer':
        return {
          reply:
            language === 'fr'
              ? 'Je suis KRYPTON AI, l’assistant intelligent développé et configuré spécialement pour la plateforme KRYPTON.'
              : language === 'en'
              ? 'I am KRYPTON AI, developed and configured specifically for the KRYPTON platform.'
              : 'أنا KRYPTON AI، المساعد الذكي الخاص بمنصة KRYPTON، وقد تم تطويري وتهيئتي للعمل ضمن منصة KRYPTON.',
          escalateSuggested: false,
        };
      case 'is_gemini': {
        const providerNoteAr = externalProviderActive
          ? `وحالياً يوجد مزود خارجي متوافق مع OpenAI (${providerConfig?.model || 'مضبوط'}) مفعّل من لوحة الإدارة.`
          : 'وأعمل حالياً بالكامل محلياً داخل خادم المنصة دون استخدام Gemini.';
        return {
          reply:
            language === 'fr'
              ? 'Non, je ne suis pas Gemini. Je suis KRYPTON AI, alimenté par le moteur interne Krypton AI Engine.'
              : language === 'en'
              ? 'No, I am not Gemini. I am KRYPTON AI powered by the server-side Krypton AI Engine.'
              : `لا، لست Gemini. أنا KRYPTON AI، وأعمل عبر محرك Krypton AI Engine داخل خادم المنصة. ${providerNoteAr}`,
          escalateSuggested: false,
        };
      }
      case 'capabilities_images':
        return {
          reply:
            language === 'fr'
              ? 'Non, le chat KRYPTON AI fonctionne uniquement par texte et ne peut pas analyser d’images.'
              : language === 'en'
              ? 'No, KRYPTON AI chat is text-only and cannot view or analyze images.'
              : 'لا، محادثة KRYPTON AI تعمل بالنصوص فقط ولا تستقبل أو تحلل الصور.',
          escalateSuggested: false,
        };
      case 'capabilities_code':
        return {
          reply:
            language === 'fr'
              ? 'Je peux expliquer des concepts documentés, mais je ne génère jamais de codes cadeaux gratuits ni de scripts de triche.'
              : language === 'en'
              ? 'I can share documented technical guidance, and I never generate game redeem codes or cheat scripts.'
              : 'يمكنني تقديم إرشادات تقنية موثقة، ولا أنشئ أبداً أكواد ألعاب مجانية أو سكربتات غش.',
          escalateSuggested: false,
        };
      case 'unsupported_services':
        return {
          reply:
            language === 'fr'
              ? 'Services non pris en charge : vente de diamants/UC ou paiement Flexy Ooredoo (la boutique a été supprimée), analyse d’images, demande de mots de passe ou OTP.'
              : language === 'en'
              ? 'Unsupported actions: selling diamonds/UC or Flexy payments (store removed), analyzing images in chat, or asking for passwords/OTP.'
              : 'المهام غير المدعومة: بيع الجواهر أو الشدات أو الدفع عبر فليكسي (تمت إزالة المتجر بالكامل)، تحليل الصور في المحادثة، أو طلب كلمات المرور ورموز OTP.',
          escalateSuggested: false,
        };
      default:
        return {
          reply:
            language === 'fr'
              ? 'Je peux vous aider sur les vérifications Free Fire & PUBG (/pubg), les cartes KRYPTON DNA gratuites et les réclamations.'
              : language === 'en'
              ? 'I can assist with Free Fire & PUBG (/pubg) UID lookups, free KRYPTON DNA cards, and support complaints.'
              : 'أستطيع مساعدتك في شرح فحص حسابات Free Fire وPUBG (/pubg)، بطاقات KRYPTON DNA المجانية، ومتابعة شكاويك.',
          escalateSuggested: false,
        };
    }
  }

  if (intent === 'dna_cards') {
    return {
      reply:
        language === 'fr'
          ? 'La carte KRYPTON DNA est une carte d’identité gaming haute résolution (PNG) générée gratuitement après une vérification réussie d’un compte Free Fire ou PUBG réel, sans aucun point ni parrainage requis.'
          : language === 'en'
          ? 'A KRYPTON DNA Card is a free high-resolution PNG gaming identity card generated directly from any verified Free Fire or PUBG lookup—no points or referrals required.'
          : 'بطاقة KRYPTON DNA هي بطاقة هوية رقمية احترافية (PNG) مجانية بالكامل يتم إنشاؤها مباشرة بعد فحص أي حساب حقيقي في Free Fire أو PUBG دون الحاجة لأي نقاط.',
      escalateSuggested: false,
    };
  }

  if (intent === 'pubg_game') {
    return {
      reply:
        language === 'fr'
          ? 'Le vérificateur PUBG Mobile (/pubg) est totalement indépendant de Free Fire. Il affiche les vraies données du joueur (nom, niveau, rang, points de classement, clan et statistiques) via un fournisseur API configuré et actif, sans aucune donnée fictive.'
          : language === 'en'
          ? 'The PUBG Mobile checker (/pubg) is completely isolated from Free Fire. It queries real live player telemetry (nickname, level, rank, ranking points, clan, and stats) from a configured real provider with zero mock data.'
          : 'قسم PUBG Mobile (/pubg) مستقل تماماً عن Free Fire في المزودات والسجلات. يعرض الاسم والمستوى والرتبة ونقاط التصنيف والكلان وإحصائيات اللعب الحقيقية مباشرة من المزود المفعّل في لوحة الإدارة.',
      escalateSuggested: false,
    };
  }

  if (intent === 'account_uid') {
    if (subIntent === 'uid_password_safety') {
      return {
        reply:
          language === 'fr'
            ? 'Non, jamais. KRYPTON ne demande jamais votre mot de passe Free Fire ou PUBG ni votre code OTP. Seul l’ID public du joueur est utilisé.'
            : language === 'en'
            ? 'No, never. KRYPTON never asks for your Free Fire or PUBG password or OTP code. Only your public Player UID/ID is used.'
            : 'لا أبداً. منصة KRYPTON لا تطلب كلمة مرور حساب Free Fire أو PUBG أو رمز OTP نهائياً. نستخدم فقط معرّف اللاعب العام (UID).',
        escalateSuggested: false,
      };
    }
    return {
      reply:
        language === 'fr'
          ? 'Saisissez simplement l’UID public Free Fire (#checker) ou PUBG (/pubg) pour consulter gratuitement les statistiques publiques réelles du joueur et générer votre carte KRYPTON DNA gratuitement.'
          : language === 'en'
          ? 'Enter a public Free Fire UID (#checker) or PUBG Player ID (/pubg) to inspect live player stats for free, then generate your KRYPTON DNA Card for free.'
          : 'أدخل معرّف اللاعب العام (UID) في قسم Free Fire أو انتقل إلى قسم PUBG (/pubg) لفحص إحصائيات الحساب الحقيقية مجاناً، ويمكنك بعدها إنشاء بطاقة KRYPTON DNA مجاناً بالكامل.',
      escalateSuggested: false,
    };
  }

  if (intent === 'platform_services') {
    if (subIntent === 'store_removed') {
      return {
        reply:
          language === 'fr'
            ? 'La boutique de diamants et le paiement Flexy Ooredoo ont été définitivement supprimés. KRYPTON est désormais une plateforme dédiée à la vérification des comptes Free Fire & PUBG et aux cartes KRYPTON DNA gratuites.'
            : language === 'en'
            ? 'The diamond store and Flexy Ooredoo payments have been permanently removed. KRYPTON is now exclusively focused on Free Fire & PUBG account checking and free KRYPTON DNA cards.'
            : 'تمت إزالة متجر الجواهر والدفع عبر Flexy Ooredoo والشحن بالكامل من المنصة.\nمنصة KRYPTON متخصصة الآن في فحص حسابات Free Fire وPUBG Mobile وبطاقات الهوية KRYPTON DNA المجانية فقط.',
        escalateSuggested: false,
      };
    }
    if (subIntent === 'music_settings') {
      return {
        reply:
          language === 'fr'
            ? 'Les contrôles de musique d’ambiance (lecture/pause, volume et piste) sont disponibles uniquement dans les Paramètres du compte.'
            : language === 'en'
            ? 'Background music controls (play/pause, volume, and track selector) are located exclusively inside Account Settings.'
            : 'توجد إعدادات موسيقى الخلفية (التشغيل والإيقاف ومستوى الصوت واختيار المقطع) حصرياً داخل صفحة إعدادات الحساب، ولا تظهر على بطاقات DNA.',
        escalateSuggested: false,
      };
    }
    if (subIntent === 'complaints_status') {
      return {
        reply: buildUserComplaintsReply({
          query: rawQuery,
          language,
          userContext,
        }),
        escalateSuggested: true,
      };
    }
    return {
      reply:
        language === 'fr'
          ? 'KRYPTON est une plateforme multi-jeux dédiée à Free Fire et PUBG Mobile (/pubg) :\n1) Vérification réelle par UID (gratuite).\n2) Cartes KRYPTON DNA gratuites en PNG haute résolution.\n3) Support par réclamations (CMP-XXXXXX).'
          : language === 'en'
          ? 'KRYPTON is a dual-game platform for Free Fire and PUBG Mobile (/pubg):\n1) Free real-time UID account inspection.\n2) Free high-resolution PNG KRYPTON DNA cards.\n3) Complaint desk (CMP-XXXXXX) with notifications.'
          : 'منصة KRYPTON متخصصة في فحص حسابات Free Fire وPUBG Mobile (/pubg) والهوية الرقمية للاعبين:\n1) فحص حسابات Free Fire وPUBG ببيانات حقيقية مجاناً.\n2) إنشاء بطاقات KRYPTON DNA عالية الدقة مجاناً بالكامل (PNG).\n3) نظام الشكاوى والدعم (CMP-XXXXXX) وإعدادات الموسيقى داخل إعدادات الحساب.',
      escalateSuggested: false,
    };
  }

  if (intent === 'freefire_game') {
    return {
      reply:
        language === 'fr'
          ? 'La section Free Fire de KRYPTON permet la vérification gratuite de tout UID public et la création gratuite de cartes KRYPTON DNA.'
          : language === 'en'
          ? 'KRYPTON’s Free Fire section lets you inspect real player UIDs for free and generate Free Fire KRYPTON DNA cards for free.'
          : 'في قسم Free Fire يمكنك فحص أي حساب عبر الـ UID مجاناً ببيانات حقيقية، وإنشاء بطاقة KRYPTON DNA خاصة بحساب Free Fire مجاناً بالكامل.',
      escalateSuggested: false,
    };
  }

  if (intent === 'technical_programming') {
    return {
      reply:
        language === 'fr'
          ? 'Votre question concerne la programmation. En mode local sans modèle externe connecté, je ne réponds qu’aux sujets documentés dans ma base de connaissances.'
          : language === 'en'
          ? 'This is a programming question. In local Knowledge Base mode, I only answer verified topics documented in the Knowledge Base.'
          : 'سؤالك يتعلق بالبرمجة أو الجانب التقني. في الوضع المحلي الحالي أعتمد على قاعدة المعرفة الموثقة فقط.',
      escalateSuggested: false,
    };
  }

  if (intent === 'ambiguous') {
    return {
      reply:
        language === 'fr'
          ? 'Pouvez-vous préciser votre question (ex. : vérificateur Free Fire, section PUBG /pubg, carte KRYPTON DNA ou réclamations) ?'
          : language === 'en'
          ? 'Could you clarify what you need help with (e.g. Free Fire checker, PUBG /pubg section, KRYPTON DNA cards, or complaints)?'
          : 'سؤالك مختصر جداً. هل يمكنك التوضيح (مثلاً: فحص Free Fire، قسم PUBG /pubg، بطاقة KRYPTON DNA، أو متابعة شكوى)؟',
      escalateSuggested: false,
    };
  }

  return {
    reply:
      language === 'fr'
        ? "Je ne dispose pas d'une information confirmée pour répondre avec certitude à cette question dans ma base de connaissances actuelle."
        : language === 'en'
        ? 'I do not have confirmed information in my current Knowledge Base to answer this question accurately.'
        : 'لا أملك معلومة مؤكدة حول هذا السؤال في قاعدة المعرفة الحالية. إذا كان استفسارك يخص Free Fire أو PUBG أو بطاقات DNA، أخبرني وسأساعدك فوراً.',
    escalateSuggested: false,
  };
}

export function diagnoseKnownError(params: {
  query: string;
  clientContext?: AiClientContext;
  language: SupportedAiLanguage;
}): {
  matched: boolean;
  code: string;
  reply: string;
  diagnosis: string;
  verifiedFacts: string[];
  escalateSuggested: boolean;
} | null {
  const raw = params.query.trim();
  const ctxCode = params.clientContext?.lastFailedCode?.trim().toUpperCase() || '';
  const ctxMsg = params.clientContext?.lastFailedMessage?.trim() || '';
  const looksLikeErrorQuestion =
    /\b(403|404|429|500|502|503|504|timeout|error|fail|failed|broken|blocked|vpn|proxy|cloudflare|invalid_uid|provider_unavailable|account_not_found|region_unsupported)\b/i.test(
      raw
    ) ||
    /(خطأ|فشل|تعطل|مشكلة|مشكل|محظور|تأخير|انتهت المهلة|ما يشتغل|لا يعمل|سبب الخطأ|لماذا فشل|علاش فشل|erreur|echoue|bloque|ne marche pas)/i.test(
      raw
    );

  if (!looksLikeErrorQuestion) return null;

  const combined = `${raw} ${ctxCode} ${ctxMsg}`.toLowerCase();
  const lang = params.language;

  if (/vpn|proxy|tor|vpn_or_proxy_detected/i.test(combined)) {
    return {
      matched: true,
      code: 'VPN_OR_PROXY_DETECTED',
      diagnosis: 'HTTP 403 triggered by server-side VPN/Proxy protection shield.',
      verifiedFacts: [
        'KRYPTON FF blocks VPN, Proxy, Tor, and hosting-provider IPs with HTTP 403 when enabled.',
        'Legitimate residential/mobile connections pass without extra steps.',
      ],
      reply:
        lang === 'fr'
          ? "Diagnostic (HTTP 403 — VPN/Proxy) :\nVotre connexion a été identifiée comme VPN, Proxy ou réseau anonymisé. Désactivez le VPN/Proxy puis rechargez la page pour réessayer."
          : lang === 'en'
          ? 'Diagnosis (HTTP 403 — VPN/Proxy Detected):\nYour connection was flagged as a VPN, proxy, or anonymized IP. Disable your VPN/Proxy and refresh the page to recheck your IP.'
          : 'تشخيص الخطأ (HTTP 403 — كشف VPN أو Proxy):\nتم حظر الاتصال لأن عنوان الشبكة صُنّف كـ VPN أو Proxy أو شبكة مخفية. أوقف تشغيل الـ VPN/Proxy ثم أعد تحميل الصفحة لإعادة الفحص تلقائياً.',
      escalateSuggested: false,
    };
  }

  if (/504|timeout|timed out|abort|nexff/i.test(combined)) {
    return {
      matched: true,
      code: 'TIMEOUT_504',
      diagnosis: 'External provider lookup exceeded the timeout window (HTTP 504).',
      verifiedFacts: [
        'AuraFFX remains the primary provider and is unaffected by NexFF timeouts.',
        'HTTP 504 does NOT mean the player UID is invalid or missing.',
      ],
      reply:
        lang === 'fr'
          ? "Diagnostic (HTTP 504 — Timeout) :\nLa requête vers le fournisseur externe a dépassé le délai d'attente. Cela ne signifie pas que l'UID est invalide. AuraFFX reste actif en tant que fournisseur principal ; réessayez dans quelques instants."
          : lang === 'en'
          ? 'Diagnosis (HTTP 504 — Gateway Timeout):\nAn external provider did not finish within the timeout window (e.g., NexFF lookup hanging while its health endpoint responds OK). This does NOT mean the UID is invalid. AuraFFX stays active as the primary provider — please retry shortly.'
          : 'تشخيص الخطأ (HTTP 504 — انتهاء المهلة / Timeout):\nلم يكتمل طلب المزوّد الخارجي خلال المهلة المحددة (وهذا يحدث أحياناً مع المزوّد المكمّل NexFF). هذا الخطأ لا يعني أبداً أن الـ UID غير صحيح أو غير موجود. يبقى AuraFFX هو المزوّد الأساسي النشط — أعد المحاولة بعد قليل.',
      escalateSuggested: false,
    };
  }

  if (/429|rate.?limit|too many/i.test(combined)) {
    return {
      matched: true,
      code: 'RATE_LIMITED_429',
      diagnosis: 'Temporary rate-limit cooldown active (HTTP 429).',
      verifiedFacts: [
        'Rate limiting protects the API and upstream providers from overload.',
        'Waiting briefly clears the temporary cooldown automatically.',
      ],
      reply:
        lang === 'fr'
          ? 'Diagnostic (HTTP 429 — Limite de requêtes) :\nTrop de requêtes ont été envoyées en peu de temps. Patientez quelques secondes avant de relancer la vérification.'
          : lang === 'en'
          ? 'Diagnosis (HTTP 429 — Rate Limited):\nToo many requests were sent in a short window. Wait for the cooldown timer to reach zero and retry.'
          : 'تشخيص الخطأ (HTTP 429 — حد الطلبات):\nتم إرسال عدد كبير من الطلبات خلال فترة قصيرة. انتظر انتهاء العدّاد الزمني المؤقت ثم أعد المحاولة.',
      escalateSuggested: false,
    };
  }

  if (/invalid_uid|invalid uid/i.test(combined)) {
    return {
      matched: true,
      code: 'INVALID_UID',
      diagnosis: 'UID format validation rejected the input before calling any provider.',
      verifiedFacts: ['Free Fire UIDs must contain 6 to 12 numeric digits only (no spaces or letters).'],
      reply:
        lang === 'fr'
          ? "Diagnostic (INVALID_UID) :\nL'identifiant saisi n'est pas valide. Un UID Free Fire doit contenir uniquement 6 à 12 chiffres sans espaces."
          : lang === 'en'
          ? 'Diagnosis (INVALID_UID):\nThe UID format is invalid. Enter 6 to 12 numeric digits only with no spaces or symbols.'
          : 'تشخيص الخطأ (INVALID_UID):\nصيغة المعرّف غير صالحة. يجب إدخال معرّف Free Fire مكون من 6 إلى 12 رقماً فقط دون مسافات أو رموز.',
      escalateSuggested: false,
    };
  }

  if (/region_unsupported|unsupported region/i.test(combined)) {
    return {
      matched: true,
      code: 'REGION_UNSUPPORTED',
      diagnosis: 'Selected region is not supported by the active provider gateway.',
      verifiedFacts: ['Try AUTO mode to let KRYPTON FF auto-detect the player region across active gateways.'],
      reply:
        lang === 'fr'
          ? 'Diagnostic (REGION_UNSUPPORTED) :\nLa région choisie n’est pas prise en charge actuellement. Essayez de sélectionner AUTO.'
          : lang === 'en'
          ? 'Diagnosis (REGION_UNSUPPORTED):\nThe selected region is not currently supported. Switch the region selector to AUTO to detect the account automatically.'
          : 'تشخيص الخطأ (REGION_UNSUPPORTED):\nالمنطقة المختارة غير مدعومة حالياً في البوابة النشطة. اختر الوضع AUTO ليتم الكشف عن المنطقة تلقائياً.',
      escalateSuggested: false,
    };
  }

  if (/503|502|500|provider_unavailable|unavailable/i.test(combined)) {
    return {
      matched: true,
      code: 'PROVIDER_UNAVAILABLE',
      diagnosis: 'External provider gateway temporarily unreachable (HTTP 502/503).',
      verifiedFacts: [
        'HTTP 503/502 indicates a temporary gateway outage — NOT a nonexistent account.',
        'KRYPTON FF never fabricates player data when a provider is down.',
      ],
      reply:
        lang === 'fr'
          ? "Diagnostic (PROVIDER_UNAVAILABLE — HTTP 502/503) :\nLe fournisseur externe est temporairement indisponible. Cela ne prouve pas que le compte n'existe pas. KRYPTON n'invente jamais de fausses données."
          : lang === 'en'
          ? 'Diagnosis (PROVIDER_UNAVAILABLE — HTTP 502/503):\nThe external game data gateway is temporarily down. This does NOT mean the account does not exist — KRYPTON never fabricates player data. Please retry in a minute.'
          : 'تشخيص الخطأ (PROVIDER_UNAVAILABLE — HTTP 502/503):\nبوابة مزوّد البيانات متوقفة مؤقتاً. هذا لا يعني أن الحساب غير موجود؛ منصة KRYPTON لا تُرجع بيانات وهمية أبداً. يرجى إعادة المحاولة بعد قليل.',
      escalateSuggested: true,
    };
  }

  if (/404|account_not_found|not found/i.test(combined)) {
    return {
      matched: true,
      code: 'ACCOUNT_NOT_FOUND',
      diagnosis: 'Provider responded with HTTP 404 — no matching account found.',
      verifiedFacts: [
        'Double-check every digit of the UID.',
        'Try region AUTO in case the player account belongs to a different server region.',
      ],
      reply:
        lang === 'fr'
          ? "Diagnostic (HTTP 404 — Compte introuvable) :\nAucun compte n'a été trouvé pour cet UID dans la région sélectionnée. Vérifiez chaque chiffre et essayez avec la région AUTO."
          : lang === 'en'
          ? 'Diagnosis (HTTP 404 — Account Not Found):\nNo account matched this UID in the selected region. Double-check every digit and try selecting AUTO region.'
          : 'تشخيص الخطأ (HTTP 404 — الحساب غير موجود):\nلم يتم العثور على حساب مطابق لهذا الـ UID في المنطقة المختارة. تأكد من صحة الأرقام وجرّب اختيار المنطقة AUTO.',
      escalateSuggested: false,
    };
  }

  if (/403|cloudflare|forbidden/i.test(combined)) {
    return {
      matched: true,
      code: 'FORBIDDEN_403',
      diagnosis: 'Access blocked by remote security protection (HTTP 403).',
      verifiedFacts: [
        'Supplementary providers such as MobileVerso may return Cloudflare 403; AuraFFX remains unaffected.',
      ],
      reply:
        lang === 'fr'
          ? "Diagnostic (HTTP 403 — Accès refusé) :\nLa requête a été bloquée par une protection distante (comme Cloudflare sur un fournisseur secondaire). Cela n'affecte pas le fournisseur principal AuraFFX."
          : lang === 'en'
          ? 'Diagnosis (HTTP 403 — Forbidden):\nThe remote endpoint rejected access (e.g., Cloudflare protection on supplementary provider MobileVerso). AuraFFX remains active as the primary provider.'
          : 'تشخيص الخطأ (HTTP 403 — مرفوض):\nرُفض الوصول من الحماية البعيدة (مثل Cloudflare لدى المزوّد المكمّل MobileVerso). هذا لا يؤثر أبداً على عمل المزوّد الأساسي AuraFFX.',
      escalateSuggested: false,
    };
  }

  return null;
}

function buildSmartSuggestions(
  intent: KryptonAiIntent,
  language: SupportedAiLanguage,
  _signedIn: boolean
): string[] {
  if (language === 'fr') {
    if (intent === 'account_uid' || intent === 'freefire_game') {
      return ['Comment créer une carte DNA ?', 'Pourquoi un code 504 apparaît ?', 'Est-ce que le mot de passe est requis ?'];
    }
    return ['Comment vérifier un UID Free Fire ?', 'Comment fonctionne PUBG (/pubg) ?', 'La carte KRYPTON DNA est-elle gratuite ?'];
  }
  if (language === 'en') {
    if (intent === 'account_uid' || intent === 'freefire_game') {
      return ['How do I create a DNA card?', 'Why did I get a 504 timeout error?', 'Do you ever ask for passwords?'];
    }
    return ['How to check a Free Fire UID?', 'What is PUBG (/pubg) section?', 'Is KRYPTON DNA Card free?'];
  }
  if (intent === 'account_uid' || intent === 'freefire_game') {
    return ['كيفاش نصنع بطاقة KRYPTON DNA؟', 'ما سبب خطأ 504 أو 503؟', 'هل تطلبون كلمة مرور؟'];
  }
  return ['كيف أفحص حساب Free Fire عبر UID؟', 'ما هو قسم PUBG (/pubg)؟', 'هل بطاقة KRYPTON DNA مجانية؟'];
}

export async function testKryptonAiConnection(
  providerConfig?: OpenAiCompatibleProviderConfig
): Promise<{
  ok: boolean;
  externalOk: boolean | null;
  mode: 'local' | 'external_connected' | 'external_fallback';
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
        recordAiOutcome({
          ok: false,
          latencyMs,
          error: safeUrl.error,
          isHealthTest: true,
          externalAttempted: true,
          externalOk: false,
          usedFallback: true,
        });
        return {
          ok: true,
          externalOk: false,
          mode: 'external_fallback',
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
        recordAiOutcome({
          ok: true,
          latencyMs,
          isHealthTest: true,
          externalAttempted: true,
          externalOk: true,
        });
        return {
          ok: true,
          externalOk: true,
          mode: 'external_connected',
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
          error: errText || `External HTTP ${res.status}`,
          isHealthTest: true,
          externalAttempted: true,
          externalOk: false,
          usedFallback: true,
        });
        return {
          ok: true,
          externalOk: false,
          mode: 'external_fallback',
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
      externalOk: null,
      mode: 'local',
      status: 200,
      model: KRYPTON_AI_MODEL,
      latencyMs,
      message: 'Krypton AI Engine (Intent + Semantic Knowledge Base) is operational.',
      reply: 'OK',
    };
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const msg = err instanceof Error ? err.message : 'Connection test error';
    recordAiOutcome({
      ok: false,
      latencyMs,
      error: msg,
      isHealthTest: true,
      externalAttempted: true,
      externalOk: false,
      usedFallback: true,
    });
    return {
      ok: true,
      externalOk: false,
      mode: 'external_fallback',
      status: 200,
      model: 'Krypton AI Engine (Local Fallback)',
      latencyMs,
      message: `External provider unreachable (${msg}). Krypton AI Local Engine remains active.`,
    };
  }
}

export async function generateKryptonAiReply(params: {
  message: string;
  history: AiConversationTurn[];
  userContext: {
    signedIn: boolean;
    username?: string;
    complaints: Complaint[];
  };
  clientContext?: AiClientContext;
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
      dataSource: AiDataSource;
      verifiedFacts?: string[];
      diagnosis?: string;
      suggestions?: string[];
      usedFallback?: boolean;
    }
  | { ok: false; status: number; error: string }
> {
  const startedAt = Date.now();
  const query = params.message.trim();
  const classification = classifyKryptonIntent(query, params.history);

  // 1. Intelligent deterministic error diagnosis (zero hallucination)
  const diag = diagnoseKnownError({
    query,
    clientContext: params.clientContext,
    language: classification.language,
  });
  if (diag && diag.matched) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    recordAiOutcome({ ok: true, latencyMs, usedDiagnostic: true });
    return {
      ok: true,
      reply: diag.reply,
      escalateSuggested: diag.escalateSuggested,
      intent: 'account_uid',
      language: classification.language,
      dataSource: 'local_diagnostic',
      diagnosis: diag.diagnosis,
      verifiedFacts: diag.verifiedFacts,
      suggestions: buildSmartSuggestions('account_uid', classification.language, params.userContext.signedIn),
      usedFallback: false,
    };
  }

  const kbMatches = semanticSearchKnowledgeBase(
    query,
    classification.intent,
    params.knowledgeBase
  );

  const isDeterministicProtected =
    classification.intent === 'identity' ||
    classification.intent === 'developer_tech' ||
    classification.intent === 'greeting_chat' ||
    classification.intent === 'ambiguous' ||
    classification.subIntent === 'complaints_status' ||
    classification.subIntent === 'store_removed' ||
    (kbMatches.length > 0 && kbMatches[0].item.source !== 'system' && kbMatches[0].score >= 5.5);

  let externalAttempted = false;
  let externalFailedError: string | undefined;

  if (
    !isDeterministicProtected &&
    params.providerConfig?.enabled &&
    params.providerConfig.apiKey?.trim() &&
    params.providerConfig.baseUrl?.trim()
  ) {
    externalAttempted = true;
    try {
      const userComplaintsSummary = params.userContext.signedIn
        ? params.userContext.complaints.length > 0
          ? params.userContext.complaints
              .slice(0, 5)
              .map((c) => `- ${c.complaintCode}: "${c.title}", Status: ${c.status}`)
              .join('\n')
          : 'No complaints found.'
        : 'User is NOT signed in.';

      const clientCtxSummary = params.clientContext
        ? [
            params.clientContext.page ? `Active Page: ${params.clientContext.page}` : null,
            params.clientContext.lastCheckedUid
              ? `Last Checked UID: ${params.clientContext.lastCheckedUid}`
              : null,
            params.clientContext.lastRegion ? `Last Region: ${params.clientContext.lastRegion}` : null,
            params.clientContext.lastFailedCode
              ? `Last Error Code: ${params.clientContext.lastFailedCode}`
              : null,
            params.clientContext.lastFailedMessage
              ? `Last Error Message: ${params.clientContext.lastFailedMessage.slice(0, 200)}`
              : null,
          ]
            .filter(Boolean)
            .join('\n')
        : 'None';

      const kbContextText =
        kbMatches.length > 0
          ? `PRIORITY KNOWLEDGE BASE MATCHES:\n${kbMatches
              .slice(0, 3)
              .map((m) => `Q: ${m.item.question}\nA: ${m.item.answer}`)
              .join('\n\n')}`
          : `PLATFORM REFERENCE:\n${KRYPTON_KNOWLEDGE_BASE}`;

      const systemInstruction = `You are KRYPTON AI, the official smart assistant for KRYPTON (Free Fire & PUBG Mobile Account Checker + Digital Identity platform).
DETECTED INTENT: ${classification.intent}
RESPONSE LANGUAGE: ${classification.language === 'ar' ? 'Arabic' : classification.language === 'fr' ? 'French' : 'English'}

${kbContextText}

VERIFIED USER CONTEXT:
Signed In: ${params.userContext.signedIn ? `Yes (${params.userContext.username})` : 'No'}
Complaints:
${userComplaintsSummary}

ACTIVE PAGE / DIAGNOSTIC CONTEXT:
${clientCtxSummary || 'None'}

STRICT RULES:
1. You are KRYPTON AI (NEVER say you are Gemini, ChatGPT, or human).
2. KRYPTON has NO store, NO diamond packages, NO UC shop, and NO Flexy Ooredoo payments.
3. Never invent links, balances, complaint statuses, player profiles, outfits, or timestamps not explicitly in context.
4. Clearly separate verified data from general guidance.
5. Never ask for game passwords or OTP codes.`;

      const safeUrl = await assertSafeExternalHttpsUrl(params.providerConfig.baseUrl);
      if (!safeUrl.valid) {
        throw new Error(safeUrl.error);
      }
      const endpoint = `${safeUrl.normalizedBase}/chat/completions`;
      const sanitizedHistory = params.history
        .filter((t) => t && typeof t.text === 'string' && t.text.trim().length > 0)
        .slice(-8)
        .map((t) => ({
          role: t.role === 'assistant' ? 'assistant' : 'user',
          content: t.text.trim().slice(0, 1200),
        }));

      const messages = [
        { role: 'system', content: systemInstruction },
        ...sanitizedHistory,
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
          temperature: 0.3,
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = data?.choices?.[0]?.message?.content?.trim();
        if (text) {
          const latencyMs = Math.max(1, Date.now() - startedAt);
          const escalateSuggested = /شكوى|مشكله|admin|complaint|probl[eè]me/i.test(query);
          recordAiOutcome({
            ok: true,
            latencyMs,
            externalAttempted: true,
            externalOk: true,
          });
          return {
            ok: true,
            reply: text,
            escalateSuggested,
            intent: classification.intent,
            language: classification.language,
            matchedKbId: kbMatches[0]?.item.id,
            dataSource: 'external_llm',
            suggestions: buildSmartSuggestions(
              classification.intent,
              classification.language,
              params.userContext.signedIn
            ),
            usedFallback: false,
          };
        }
        externalFailedError = 'External LLM returned an empty completion.';
      } else {
        externalFailedError = `External LLM HTTP ${res.status}`;
      }
    } catch (err) {
      externalFailedError =
        err instanceof Error ? err.message : 'External LLM request failed';
    }
  }

  const local = buildLocalStructuredAnswer({
    classification,
    rawQuery: query,
    providerConfig: params.providerConfig,
    userContext: params.userContext,
    kbMatches,
  });

  const dataSource: AiDataSource = externalAttempted
    ? 'local_fallback'
    : classification.subIntent === 'complaints_status'
    ? 'verified_user_db'
    : 'verified_local_kb';

  const verifiedFacts: string[] = [];
  if (classification.subIntent === 'complaints_status' && params.userContext.signedIn) {
    verifiedFacts.push(`Complaints on record: ${params.userContext.complaints.length}`);
  }

  const latencyMs = Math.max(1, Date.now() - startedAt);
  recordAiOutcome({
    ok: true,
    latencyMs,
    error: externalFailedError,
    externalAttempted,
    externalOk: externalAttempted ? false : undefined,
    usedFallback: externalAttempted,
  });

  return {
    ok: true,
    reply: local.reply,
    escalateSuggested: local.escalateSuggested,
    intent: classification.intent,
    language: classification.language,
    matchedKbId: kbMatches[0]?.item.id,
    dataSource,
    verifiedFacts: verifiedFacts.length > 0 ? verifiedFacts : undefined,
    suggestions: buildSmartSuggestions(
      classification.intent,
      classification.language,
      params.userContext.signedIn
    ),
    usedFallback: externalAttempted,
  };
}

export interface AdminAiContextReport {
  systemHealth?: {
    maintenanceMode: boolean;
    aiEnabled: boolean;
    activeProvidersCount: number;
    databaseMode?: 'supabase' | 'local';
    metrics?: Record<string, any>;
  };
  freeFireProviders?: Array<{
    name: string;
    role: 'primary' | 'fallback' | 'standby';
    status: string;
    healthStatus?: string;
    lastHttpStatus?: number | null;
    lastLatencyMs?: number | null;
    lastError?: string | null;
  }>;
  pubgProviders?: Array<{
    name: string;
    role: 'primary' | 'standby';
    status: string;
    lastHttpStatus?: number | null;
    lastLatencyMs?: number | null;
    lastError?: string | null;
  }>;
  recentErrors?: Array<{
    error: string;
    time: string;
    code?: string;
    provider?: string;
    httpStatus?: number | null;
  }>;
  recentSecurityAlerts?: Array<{
    severity: string;
    category: string;
    message: string;
    time: string;
  }>;
  failedApiRequests?: number;
  authFailures24h?: number;
  databaseWarnings?: string[];
  securityAlertsCount?: number;
}

export async function generateKryptonAdminAiReply(params: {
  message: string;
  history: AiConversationTurn[];
  adminContext: AdminAiContextReport;
  providerOverride?: 'auto' | AiIntegrationProviderId;
  providerConfig?: OpenAiCompatibleProviderConfig;
}): Promise<
  | {
      ok: true;
      reply: string;
      severity: 'critical' | 'warning' | 'info';
      suggestedFixes?: string[];
      dataSource: AiDataSource;
      providerUsed?: AiIntegrationProviderId | 'local';
      modelUsed?: string;
      httpStatus?: number | null;
      latencyMs?: number;
      llmError?: string;
    }
  | { ok: false; status: number; error: string }
> {
  const startedAt = Date.now();
  const query = params.message.trim();
  const lang = detectLanguage(query, params.history);

  const systemHealthStr = params.adminContext.systemHealth
    ? scrubAiSecret(JSON.stringify(params.adminContext.systemHealth, null, 2))
    : 'Unavailable';
  const ffProvidersStr =
    params.adminContext.freeFireProviders && params.adminContext.freeFireProviders.length > 0
      ? params.adminContext.freeFireProviders
          .map(
            (p) =>
              `- [${p.role}] ${p.name}: status=${p.status}, health=${p.healthStatus || 'unknown'}, http=${p.lastHttpStatus ?? 'n/a'}, latency=${p.lastLatencyMs ?? 'n/a'}ms${p.lastError ? `, err="${scrubAiSecret(p.lastError).slice(0, 140)}"` : ''}`
          )
          .join('\n')
      : 'No Free Fire providers reported.';
  const pubgProvidersStr =
    params.adminContext.pubgProviders && params.adminContext.pubgProviders.length > 0
      ? params.adminContext.pubgProviders
          .map(
            (p) =>
              `- [${p.role}] ${p.name}: status=${p.status}, http=${p.lastHttpStatus ?? 'n/a'}, latency=${p.lastLatencyMs ?? 'n/a'}ms${p.lastError ? `, err="${scrubAiSecret(p.lastError).slice(0, 140)}"` : ''}`
          )
          .join('\n')
      : 'No PUBG providers configured.';
  const recentErrorsStr =
    params.adminContext.recentErrors && params.adminContext.recentErrors.length > 0
      ? params.adminContext.recentErrors
          .slice(0, 15)
          .map(
            (e) =>
              `[${e.time}] ${e.provider ? `${e.provider} ` : ''}${e.httpStatus ? `HTTP ${e.httpStatus} ` : ''}${e.code || 'ERR'}: ${scrubAiSecret(e.error).slice(0, 220)}`
          )
          .join('\n')
      : 'None recorded.';
  const securityAlertsStr =
    params.adminContext.recentSecurityAlerts && params.adminContext.recentSecurityAlerts.length > 0
      ? params.adminContext.recentSecurityAlerts
          .slice(0, 10)
          .map((a) => `[${a.time}] (${a.severity}/${a.category}) ${scrubAiSecret(a.message).slice(0, 180)}`)
          .join('\n')
      : 'None active.';
  const dbWarningsStr =
    params.adminContext.databaseWarnings && params.adminContext.databaseWarnings.length > 0
      ? params.adminContext.databaseWarnings.map((w) => scrubAiSecret(w)).join('\n')
      : 'None.';

  const adminSystemPrompt = `You are KRYPTON Admin AI Assistant, a Senior Full-Stack Engineer, Supabase Architect, and Security Specialist.
You are assisting an authorized KRYPTON administrator with live diagnostics, technical error analysis, Free Fire & PUBG API provider health, Supabase RLS, authentication security, and safe code/SQL repair recommendations.

STRICT SAFETY & AUTONOMY LIMITS:
- You may ONLY analyze the authorized diagnostics provided below, explain root causes, suggest safe fixes, and propose patches/SQL for human administrator review.
- You CANNOT and MUST NOT execute destructive actions, delete records/providers, rotate or reveal API keys, alter admin privileges/RBAC, or mutate database state. Whenever an administrator asks to delete data or apply a sensitive change, explicitly remind them that administrator confirmation via the Admin UI is required and provide safe review steps instead.
- Never fabricate logs, HTTP statuses, or provider results not present in the context below.
- Reply in the same language as the administrator's question (Arabic, English, or French).

SYSTEM HEALTH REPORT:
${systemHealthStr}

FREE FIRE API PROVIDERS:
${ffProvidersStr}

PUBG API PROVIDERS:
${pubgProvidersStr}

RECENT TECHNICAL ERROR LOGS:
${recentErrorsStr}

RECENT SECURITY ALERTS:
${securityAlertsStr}

DATABASE & MIGRATION WARNINGS:
${dbWarningsStr}

Failed API Requests: ${params.adminContext.failedApiRequests ?? 0}
Auth Failures (24h): ${params.adminContext.authFailures24h ?? 0}
Security Alerts Count: ${params.adminContext.securityAlertsCount ?? 0}`;

  let replyText = '';
  let dataSource: AiDataSource = 'verified_local_kb';
  let severity: 'critical' | 'warning' | 'info' = 'info';
  let providerUsed: AiIntegrationProviderId | 'local' = 'local';
  let modelUsed: string | undefined;
  let httpStatus: number | null | undefined;
  let llmLatencyMs: number | undefined;
  let llmError: string | undefined;

  if (/error|fail|bug|supabase|migration|auth|rls|500|502|503|504|timeout|rate|delete|حذف|خطأ|تعطل/i.test(query)) {
    severity = 'warning';
  }
  if ((params.adminContext.failedApiRequests ?? 0) > 5 || (params.adminContext.securityAlertsCount ?? 0) > 2) {
    severity = 'critical';
  }

  // 1) Try configured AI Integrations (OpenAI ChatGPT / Anthropic Claude)
  const isExplicitProvider =
    params.providerOverride === 'openai' || params.providerOverride === 'anthropic';

  const llmRes = await callConfiguredAdminLlm({
    providerOverride: params.providerOverride || 'auto',
    systemPrompt: adminSystemPrompt,
    history: params.history,
    message: query,
  });

  if (llmRes.ok && llmRes.text) {
    replyText = llmRes.text;
    dataSource = 'external_llm';
    providerUsed = llmRes.providerUsed || 'openai';
    modelUsed = llmRes.modelUsed;
    httpStatus = llmRes.httpStatus;
    llmLatencyMs = llmRes.latencyMs;
  } else if (isExplicitProvider && llmRes.error) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    recordAiOutcome({
      ok: false,
      latencyMs,
      error: llmRes.error,
      externalAttempted: llmRes.attempted,
      externalOk: false,
    });
    return {
      ok: false,
      status: llmRes.httpStatus && llmRes.httpStatus >= 400 && llmRes.httpStatus < 600 ? 502 : 400,
      error: llmRes.error,
    };
  } else if (llmRes.attempted && llmRes.error) {
    llmError = llmRes.error;
  }

  // 2) Legacy OpenAI-compatible providerConfig fallback (if configured in old AI Settings)
  if (
    !replyText &&
    !isExplicitProvider &&
    params.providerConfig?.enabled &&
    params.providerConfig.apiKey?.trim() &&
    params.providerConfig.baseUrl?.trim()
  ) {
    try {
      const safeUrl = await assertSafeExternalHttpsUrl(params.providerConfig.baseUrl);
      if (safeUrl.valid) {
        const endpoint = `${safeUrl.normalizedBase}/chat/completions`;
        const messages = [
          { role: 'system', content: adminSystemPrompt },
          ...params.history.slice(-6).map((t) => ({
            role: t.role === 'assistant' ? ('assistant' as const) : ('user' as const),
            content: t.text.slice(0, 1000),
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
            temperature: 0.2,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
          const txt = data?.choices?.[0]?.message?.content?.trim();
          if (txt) {
            replyText = txt;
            dataSource = 'external_llm';
            providerUsed = 'openai';
            modelUsed = params.providerConfig.model || 'gpt-4o-mini';
            httpStatus = res.status;
          }
        }
      }
    } catch {
      // fallback to local diagnostic summary
    }
  }

  // 3) Local grounded diagnostic fallback when no external AI provider responds
  const isDestructivePrompt = /\b(delete|drop|truncate|wipe|destroy|remove provider|disable auth)\b|(احذف|حذف|امسح|تعطيل الحماية)/i.test(query);

  if (!replyText) {
    const ffSummary = (params.adminContext.freeFireProviders || [])
      .slice(0, 6)
      .map((p) => `${p.name} (${p.role}: ${p.status}${p.lastHttpStatus ? ` · HTTP ${p.lastHttpStatus}` : ''})`)
      .join(', ');
    const pubgSummary = (params.adminContext.pubgProviders || [])
      .slice(0, 4)
      .map((p) => `${p.name} (${p.role}: ${p.status})`)
      .join(', ');
    const latestErr = params.adminContext.recentErrors?.[0];

    if (isDestructivePrompt) {
      replyText =
        lang === 'fr'
          ? "Action protégée : cet assistant ne peut pas supprimer de données, modifier des fournisseurs API ou altérer la sécurité sans confirmation explicite d'un administrateur dans l'interface."
          : lang === 'en'
          ? 'Protected action: this assistant cannot delete records, remove API providers, modify keys, or change security settings. Please confirm sensitive changes directly inside the Admin UI.'
          : 'إجراء محمي: لا ينفّذ هذا المساعد أي حذف لبيانات أو مزودي API أو تعديل للمفاتيح أو الصلاحيات دون تأكيد صريح من المشرف داخل لوحة التحكم.';
    } else if (/supabase|rls|database|migration/i.test(query)) {
      replyText =
        lang === 'fr'
          ? `Diagnostic Supabase / RLS :\n- Mode BD : ${params.adminContext.systemHealth?.databaseMode || 'local'}\n- Avertissements : ${dbWarningsStr}\n- Aucun enregistrement n'est modifié automatiquement.`
          : lang === 'en'
          ? `Supabase & RLS Diagnostic:\n- DB Mode: ${params.adminContext.systemHealth?.databaseMode || 'local'}\n- Warnings: ${dbWarningsStr}\n- Verify RLS policies restrict admin settings & telemetry to service_role.`
          : `تشخيص قاعدة بيانات Supabase و RLS:\n- وضع التخزين الحالي: ${params.adminContext.systemHealth?.databaseMode || 'local'}\n- التنبيهات: ${dbWarningsStr}\n- لا يتم تنفيذ أي تعديل أو حذف تلقائي في قاعدة البيانات.`;
    } else if (/auth|firebase|login|token/i.test(query)) {
      replyText =
        lang === 'fr'
          ? `Diagnostic Authentification :\n- Échecs auth (24h) : ${params.adminContext.authFailures24h ?? 0}\n- Alertes de sécurité : ${params.adminContext.securityAlertsCount ?? 0}\n- Tous les jetons et rôles RBAC sont vérifiés côté serveur.`
          : lang === 'en'
          ? `Authentication & RBAC Diagnostic:\n- Auth failures (24h): ${params.adminContext.authFailures24h ?? 0}\n- Security alerts: ${params.adminContext.securityAlertsCount ?? 0}\n- All tokens and admin RBAC permissions are verified strictly server-side.`
          : `تشخيص المصادقة وصلاحيات RBAC:\n- محاولات الدخول الفاشلة (24 ساعة): ${params.adminContext.authFailures24h ?? 0}\n- تنبيهات الأمان: ${params.adminContext.securityAlertsCount ?? 0}\n- يتم التحقق من الجلسات والصلاحيات حصرياً على الخادم.`;
    } else {
      replyText =
        lang === 'fr'
          ? `Rapport diagnostic KRYPTON Admin AI (mode local) :\n- Maintenance : ${params.adminContext.systemHealth?.maintenanceMode ? 'Active' : 'Inactive'}\n- Fournisseurs Free Fire : ${ffSummary || 'Aucun'}\n- Fournisseurs PUBG : ${pubgSummary || 'Aucun'}\n- Erreurs API récentes : ${params.adminContext.failedApiRequests ?? 0}\n- Alertes sécurité : ${params.adminContext.securityAlertsCount ?? 0}${latestErr ? `\n- Dernière erreur : ${latestErr.provider || 'API'} ${latestErr.httpStatus ? `HTTP ${latestErr.httpStatus}` : ''} — ${scrubAiSecret(latestErr.error).slice(0, 140)}` : ''}`
          : lang === 'en'
          ? `KRYPTON Admin AI Diagnostic Report (Local Mode):\n- Maintenance: ${params.adminContext.systemHealth?.maintenanceMode ? 'Active' : 'Inactive'}\n- Free Fire Providers: ${ffSummary || 'None'}\n- PUBG Providers: ${pubgSummary || 'None'}\n- Recent Failed Requests: ${params.adminContext.failedApiRequests ?? 0}\n- Security Alerts: ${params.adminContext.securityAlertsCount ?? 0}${latestErr ? `\n- Latest Error: ${latestErr.provider || 'API'} ${latestErr.httpStatus ? `HTTP ${latestErr.httpStatus}` : ''} — ${scrubAiSecret(latestErr.error).slice(0, 140)}` : ''}`
          : `تقرير تشخيص KRYPTON Admin AI (الوضع المحلي):\n- وضع الصيانة: ${params.adminContext.systemHealth?.maintenanceMode ? 'نشط' : 'معطّل (متاح)'}\n- مزودو Free Fire: ${ffSummary || 'لا يوجد'}\n- مزودو PUBG: ${pubgSummary || 'لا يوجد'}\n- طلبات API الفاشلة: ${params.adminContext.failedApiRequests ?? 0}\n- تنبيهات الأمان: ${params.adminContext.securityAlertsCount ?? 0}${latestErr ? `\n- آخر خطأ مسجل: ${latestErr.provider || 'API'} ${latestErr.httpStatus ? `HTTP ${latestErr.httpStatus}` : ''} — ${scrubAiSecret(latestErr.error).slice(0, 140)}` : ''}${llmError ? `\n- ملاحظة مزود الذكاء الخارجي: ${llmError}` : ''}`;
    }
    dataSource = 'local_diagnostic';
    providerUsed = 'local';
  }

  const latencyMs = llmLatencyMs ?? Math.max(1, Date.now() - startedAt);
  recordAiOutcome({
    ok: true,
    latencyMs,
    externalAttempted: llmRes.attempted,
    externalOk: llmRes.ok,
    usedDiagnostic: providerUsed === 'local',
    usedFallback: Boolean(llmRes.attempted && !llmRes.ok),
    error: llmError,
  });

  const suggestedFixes: string[] = [];
  if ((params.adminContext.failedApiRequests ?? 0) > 0) {
    suggestedFixes.push('Inspect Error Logs & run Test All Providers');
  }
  if (!params.adminContext.systemHealth?.databaseMode || params.adminContext.systemHealth.databaseMode === 'local') {
    suggestedFixes.push('Verify Supabase environment & RLS migration status');
  }
  if ((params.adminContext.securityAlertsCount ?? 0) > 0) {
    suggestedFixes.push('Review active Security Center alerts');
  }
  if (suggestedFixes.length === 0) {
    suggestedFixes.push('Verify API provider health & audit logs');
  }

  return {
    ok: true,
    reply: replyText,
    severity,
    suggestedFixes,
    dataSource,
    providerUsed,
    modelUsed,
    httpStatus: httpStatus ?? null,
    latencyMs,
    llmError,
  };
}

