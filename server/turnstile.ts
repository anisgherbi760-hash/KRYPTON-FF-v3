import type { Request } from 'express';

export type TurnstileLang = 'ar' | 'en' | 'fr';

const usedTurnstileTokens = new Map<string, number>();

const TEST_KEY_PATTERN = /^[123]x0{8,}[a-z0-9]*$/i;

const PLACEHOLDER_VALUES = new Set([
  'TURNSTILE_SECRET_KEY',
  'VITE_TURNSTILE_SITE_KEY',
  'TURNSTILE_SITE_KEY',
  'MY_TURNSTILE_SECRET_KEY',
  'MY_TURNSTILE_SITE_KEY',
  'YOUR_TURNSTILE_SECRET_KEY',
  'YOUR_TURNSTILE_SITE_KEY',
]);

export function isCloudflareTestKey(value: string | undefined | null): boolean {
  const trimmed = value?.trim();
  if (!trimmed) return false;
  return TEST_KEY_PATTERN.test(trimmed);
}

function normalizeRawKey(value: string | undefined): {
  value: string | null;
  isTestKey: boolean;
} {
  const trimmed = value?.trim().replace(/^["']|["']$/g, '').trim();
  if (!trimmed || PLACEHOLDER_VALUES.has(trimmed)) {
    return { value: null, isTestKey: false };
  }
  if (isCloudflareTestKey(trimmed)) {
    return { value: null, isTestKey: true };
  }
  return { value: trimmed, isTestKey: false };
}

export function getTurnstileSecretKey(): string | null {
  return normalizeRawKey(process.env.TURNSTILE_SECRET_KEY).value;
}

export function getTurnstileSiteKey(): string | null {
  const viteKey = normalizeRawKey(process.env.VITE_TURNSTILE_SITE_KEY);
  if (viteKey.value) return viteKey.value;
  const serverKey = normalizeRawKey(process.env.TURNSTILE_SITE_KEY);
  return serverKey.value;
}

export function hasTurnstileTestKeyConfigured(): boolean {
  return (
    normalizeRawKey(process.env.TURNSTILE_SECRET_KEY).isTestKey ||
    normalizeRawKey(process.env.VITE_TURNSTILE_SITE_KEY).isTestKey ||
    normalizeRawKey(process.env.TURNSTILE_SITE_KEY).isTestKey
  );
}

export function isTurnstileConfigured(): boolean {
  return (
    !hasTurnstileTestKeyConfigured() &&
    Boolean(getTurnstileSecretKey() && getTurnstileSiteKey())
  );
}

export function resolveTurnstileLang(
  req?: Request,
  explicitLang?: string
): TurnstileLang {
  if (explicitLang === 'ar' || explicitLang === 'en' || explicitLang === 'fr') {
    return explicitLang;
  }
  const accept = req?.headers['accept-language']?.toString().toLowerCase() || '';
  if (accept.startsWith('fr') || accept.includes(',fr')) return 'fr';
  if (accept.startsWith('en') || accept.includes(',en')) return 'en';
  return 'ar';
}

const MESSAGES: Record<
  | 'test_key_forbidden'
  | 'missing_secret'
  | 'missing_token'
  | 'replay_token'
  | 'upstream_unreachable'
  | 'expired_or_duplicate'
  | 'invalid_secret'
  | 'invalid_token'
  | 'action_mismatch'
  | 'hostname_mismatch'
  | 'verification_failed'
  | 'network_error',
  Record<TurnstileLang, string>
> = {
  test_key_forbidden: {
    ar: 'تم رفض التحقق: تم اكتشاف مفتاح اختبار Cloudflare Turnstile. وضع الاختبار معطّل في الإنتاج ويجب استخدام مفاتيح الإنتاج الحقيقية.',
    fr: 'Vérification refusée : une clé de test Cloudflare Turnstile a été détectée. Le mode test est interdit en production ; utilisez de vraies clés de production.',
    en: 'Verification rejected: a Cloudflare Turnstile test key is configured. Test mode is disabled in production; please configure real production keys.',
  },
  missing_secret: {
    ar: 'مفتاح Cloudflare Turnstile السري (TURNSTILE_SECRET_KEY) غير مضبوط على الخادم.',
    fr: 'La clé secrète Cloudflare Turnstile (TURNSTILE_SECRET_KEY) n’est pas configurée sur le serveur.',
    en: 'Cloudflare Turnstile secret key (TURNSTILE_SECRET_KEY) is not configured on the server.',
  },
  missing_token: {
    ar: 'يرجى إكمال التحقق البشري (Cloudflare Turnstile) أولاً.',
    fr: 'Veuillez d’abord compléter la vérification humaine (Cloudflare Turnstile).',
    en: 'Please complete the Cloudflare Turnstile human verification first.',
  },
  replay_token: {
    ar: 'تم استخدام رمز التحقق البشري مسبقاً. يرجى إعادة التحقق.',
    fr: 'Ce jeton de vérification a déjà été utilisé. Veuillez recommencer la vérification.',
    en: 'This human verification token has already been used. Please verify again.',
  },
  upstream_unreachable: {
    ar: 'تعذّر الاتصال بخدمة التحقق من Cloudflare Turnstile. يرجى المحاولة مرة أخرى.',
    fr: 'Impossible de joindre le service de vérification Cloudflare Turnstile. Veuillez réessayer.',
    en: 'Unable to reach Cloudflare Turnstile verification service. Please try again.',
  },
  expired_or_duplicate: {
    ar: 'انتهت صلاحية رمز التحقق البشري أو تم استخدامه مسبقاً. يرجى إعادة التحقق.',
    fr: 'Le jeton de vérification a expiré ou a déjà été utilisé. Veuillez réessayer.',
    en: 'Human verification token expired or was already used. Please verify again.',
  },
  invalid_secret: {
    ar: 'مفتاح Cloudflare Turnstile السري على الخادم غير صالح. يرجى مراجعة إعدادات الخادم.',
    fr: 'La clé secrète Cloudflare Turnstile du serveur est invalide.',
    en: 'Server Cloudflare Turnstile secret key is invalid.',
  },
  invalid_token: {
    ar: 'رمز التحقق البشري غير صالح. يرجى تحديث التحدي والمحاولة مجدداً.',
    fr: 'Jeton de vérification humaine invalide. Veuillez actualiser et réessayer.',
    en: 'Invalid human verification token. Please refresh and try again.',
  },
  action_mismatch: {
    ar: 'رمز التحقق لا يطابق الإجراء المطلوب. يرجى إعادة التحقق.',
    fr: 'Le jeton de vérification ne correspond pas à l’action demandée. Veuillez réessayer.',
    en: 'Human verification token action mismatch. Please verify again.',
  },
  hostname_mismatch: {
    ar: 'نطاق التحقق البشري (Hostname) غير مطابق أو غير مصرح به لهذا الموقع.',
    fr: 'Le nom d’hôte de la vérification humaine ne correspond pas au domaine autorisé.',
    en: 'Human verification hostname does not match an authorized domain for this site.',
  },
  verification_failed: {
    ar: 'فشل التحقق البشري من Cloudflare Turnstile. يرجى إعادة المحاولة.',
    fr: 'Échec de la vérification humaine Cloudflare Turnstile. Veuillez réessayer.',
    en: 'Cloudflare Turnstile human verification failed. Please try again.',
  },
  network_error: {
    ar: 'تعذّر إتمام التحقق البشري بسبب خطأ في الاتصال بخدمة Cloudflare.',
    fr: 'Erreur de connexion lors de la validation Cloudflare Turnstile.',
    en: 'Connection error while validating Cloudflare Turnstile token.',
  },
};

function msg(key: keyof typeof MESSAGES, lang: TurnstileLang): string {
  return MESSAGES[key][lang] || MESSAGES[key].ar;
}

function addHostnameCandidate(set: Set<string>, raw: string | undefined | null): void {
  if (!raw) return;
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    try {
      const url = /^https?:\/\//i.test(trimmed)
        ? new URL(trimmed)
        : new URL(`https://${trimmed}`);
      if (url.hostname) {
        set.add(url.hostname.toLowerCase());
      }
    } catch {
      const hostOnly = trimmed.split('/')[0].split(':')[0].trim().toLowerCase();
      if (hostOnly) set.add(hostOnly);
    }
  }
}

export function getAllowedTurnstileHostnames(req?: Request): Set<string> {
  const allowed = new Set<string>();

  addHostnameCandidate(allowed, process.env.APP_URL);
  addHostnameCandidate(allowed, process.env.VERCEL_PROJECT_PRODUCTION_URL);
  addHostnameCandidate(allowed, process.env.VERCEL_URL);
  addHostnameCandidate(allowed, process.env.URL);
  addHostnameCandidate(allowed, process.env.DEPLOY_PRIME_URL);
  addHostnameCandidate(allowed, process.env.ALLOWED_ORIGINS);
  addHostnameCandidate(allowed, process.env.TURNSTILE_ALLOWED_HOSTNAMES);

  if (req) {
    const forwardedHost = req.headers['x-forwarded-host']?.toString();
    const directHost = req.headers.host?.toString();
    addHostnameCandidate(allowed, forwardedHost);
    addHostnameCandidate(allowed, directHost);

    const origin = req.headers.origin?.toString();
    if (origin) addHostnameCandidate(allowed, origin);

    const referer = req.headers.referer?.toString();
    if (referer) addHostnameCandidate(allowed, referer);
  }

  return allowed;
}

function extractClientIp(req?: Request, explicitIp?: string): string | undefined {
  const cfIp = req?.headers['cf-connecting-ip']?.toString().split(',')[0]?.trim();
  const realIp = req?.headers['x-real-ip']?.toString().split(',')[0]?.trim();
  const forwardedFor = req?.headers['x-forwarded-for']
    ?.toString()
    .split(',')[0]
    ?.trim();
  const candidate = (cfIp || realIp || forwardedFor || explicitIp || '')
    .replace(/^::ffff:/, '')
    .trim();
  if (
    !candidate ||
    candidate === '127.0.0.1' ||
    candidate === '::1' ||
    candidate === 'localhost'
  ) {
    return undefined;
  }
  return candidate;
}

export async function verifyCloudflareTurnstileToken(
  token: string,
  remoteIp?: string,
  options?: {
    allowedHostnames?: Set<string>;
    expectedAction?: string;
    lang?: TurnstileLang;
  }
): Promise<{ ok: boolean; status?: number; error?: string }> {
  const lang = options?.lang || 'ar';

  if (hasTurnstileTestKeyConfigured()) {
    return {
      ok: false,
      status: 503,
      error: msg('test_key_forbidden', lang),
    };
  }

  const secret = getTurnstileSecretKey();
  if (!secret || !getTurnstileSiteKey()) {
    return {
      ok: false,
      status: 503,
      error: msg('missing_secret', lang),
    };
  }

  const cleanToken = token?.trim();
  if (!cleanToken || isCloudflareTestKey(cleanToken)) {
    return {
      ok: false,
      status: 403,
      error: msg('missing_token', lang),
    };
  }

  const now = Date.now();
  for (const [t, ts] of usedTurnstileTokens.entries()) {
    if (now - ts > 10 * 60 * 1000) {
      usedTurnstileTokens.delete(t);
    }
  }

  if (usedTurnstileTokens.has(cleanToken)) {
    return {
      ok: false,
      status: 403,
      error: msg('replay_token', lang),
    };
  }

  try {
    const formData = new URLSearchParams();
    formData.append('secret', secret);
    formData.append('response', cleanToken);
    if (remoteIp) {
      formData.append('remoteip', remoteIp);
    }

    const response = await fetch(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      {
        method: 'POST',
        body: formData,
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!response.ok) {
      return {
        ok: false,
        status: 503,
        error: msg('upstream_unreachable', lang),
      };
    }

    const data = (await response.json()) as {
      success?: boolean;
      'error-codes'?: string[];
      hostname?: string;
      action?: string;
    };

    if (!data.success) {
      const codes = Array.isArray(data['error-codes'])
        ? data['error-codes']
        : [];
      if (codes.includes('timeout-or-duplicate')) {
        return {
          ok: false,
          status: 403,
          error: msg('expired_or_duplicate', lang),
        };
      }
      if (codes.includes('invalid-input-secret')) {
        return {
          ok: false,
          status: 503,
          error: msg('invalid_secret', lang),
        };
      }
      if (codes.includes('invalid-input-response')) {
        return {
          ok: false,
          status: 403,
          error: msg('invalid_token', lang),
        };
      }
      return {
        ok: false,
        status: 403,
        error: msg('verification_failed', lang),
      };
    }

    if (options?.expectedAction) {
      if (!data.action || data.action !== options.expectedAction) {
        return {
          ok: false,
          status: 403,
          error: msg('action_mismatch', lang),
        };
      }
    }

    if (data.hostname) {
      const verifiedHost = data.hostname.toLowerCase();
      if (verifiedHost === 'example.com' || verifiedHost === 'dummy-key') {
        return {
          ok: false,
          status: 503,
          error: msg('test_key_forbidden', lang),
        };
      }
      if (
        options?.allowedHostnames &&
        options.allowedHostnames.size > 0 &&
        verifiedHost !== 'localhost' &&
        verifiedHost !== '127.0.0.1' &&
        !options.allowedHostnames.has(verifiedHost)
      ) {
        return {
          ok: false,
          status: 403,
          error: msg('hostname_mismatch', lang),
        };
      }
    }

    usedTurnstileTokens.set(cleanToken, now);
    return { ok: true };
  } catch {
    return {
      ok: false,
      status: 503,
      error: msg('network_error', lang),
    };
  }
}

export async function verifyHumanCaptcha(params: {
  req?: Request;
  turnstileToken?: string;
  challengeProof?: string;
  remoteIp?: string;
  expectedAction?: string;
  lang?: string;
}): Promise<{ ok: boolean; status?: number; error?: string }> {
  const lang = resolveTurnstileLang(params.req, params.lang);

  // Fail closed when verification is active but server/client Turnstile keys are missing or test keys
  if (hasTurnstileTestKeyConfigured()) {
    return {
      ok: false,
      status: 503,
      error: msg('test_key_forbidden', lang),
    };
  }
  if (!getTurnstileSecretKey() || !getTurnstileSiteKey()) {
    return {
      ok: false,
      status: 503,
      error: msg('missing_secret', lang),
    };
  }

  const token = (params.turnstileToken || params.challengeProof || '').trim();
  if (!token) {
    return {
      ok: false,
      status: 403,
      error: msg('missing_token', lang),
    };
  }

  const allowedHostnames = getAllowedTurnstileHostnames(params.req);
  const clientIp = extractClientIp(params.req, params.remoteIp);

  return verifyCloudflareTurnstileToken(token, clientIp, {
    allowedHostnames,
    expectedAction: params.expectedAction,
    lang,
  });
}
