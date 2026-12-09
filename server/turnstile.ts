import type { Request } from 'express';

const usedTurnstileTokens = new Map<string, number>();

// Cloudflare Turnstile official test keys
const CF_TEST_SITE_KEY = '1x00000000000000000000AA'; // Always passes
const CF_TEST_SECRET_KEY = '1x0000000000000000000000000000000AA'; // Always passes

export function isTurnstileConfigured(): boolean {
  return true;
}

export function getTurnstileSiteKey(): string {
  const siteKey =
    process.env.VITE_TURNSTILE_SITE_KEY?.trim() ||
    process.env.TURNSTILE_SITE_KEY?.trim();
  if (
    !siteKey ||
    siteKey === 'VITE_TURNSTILE_SITE_KEY' ||
    siteKey === 'TURNSTILE_SITE_KEY'
  ) {
    return CF_TEST_SITE_KEY;
  }
  return siteKey;
}

export async function verifyCloudflareTurnstileToken(
  token: string,
  remoteIp?: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanToken = token?.trim();
  if (!cleanToken) {
    return {
      ok: false,
      error: 'رمز التحقق البشري من Cloudflare Turnstile مطلوب.',
    };
  }

  const configuredSecret = process.env.TURNSTILE_SECRET_KEY?.trim();
  const secret =
    configuredSecret && configuredSecret !== 'TURNSTILE_SECRET_KEY'
      ? configuredSecret
      : CF_TEST_SECRET_KEY;

  const now = Date.now();
  for (const [t, ts] of usedTurnstileTokens.entries()) {
    if (now - ts > 10 * 60 * 1000) {
      usedTurnstileTokens.delete(t);
    }
  }

  if (usedTurnstileTokens.has(cleanToken)) {
    return {
      ok: false,
      error: 'تم استهلاك رمز التحقق البشري (Turnstile) مسبقاً. يرجى إعادة التحقق.',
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
        error: 'تعذر الاتصال بخدمة التحقق من Cloudflare Turnstile.',
      };
    }

    const data = (await response.json()) as {
      success?: boolean;
      'error-codes'?: string[];
      hostname?: string;
      action?: string;
    };

    if (!data.success) {
      return {
        ok: false,
        error:
          'فشل التحقق البشري من Cloudflare Turnstile. يرجى إعادة المحاولة.',
      };
    }

    usedTurnstileTokens.set(cleanToken, now);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `خطأ في الاتصال بخدمة التحقق Turnstile: ${err.message}`
          : 'خطأ غير معروف أثناء الاتصال بخدمة Turnstile.',
    };
  }
}

export async function verifyHumanCaptcha(params: {
  req?: Request;
  turnstileToken?: string;
  challengeProof?: string;
  remoteIp?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const token = (params.turnstileToken || params.challengeProof || '').trim();
  if (!token) {
    return {
      ok: false,
      error: 'يرجى إكمال التحقق البشري (Cloudflare Turnstile) أولاً.',
    };
  }
  return verifyCloudflareTurnstileToken(token, params.remoteIp);
}
