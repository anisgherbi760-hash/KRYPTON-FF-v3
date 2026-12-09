import type { Request } from 'express';

const usedTurnstileTokens = new Map<string, number>();

export function isTurnstileConfigured(): boolean {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  const siteKey = process.env.VITE_TURNSTILE_SITE_KEY?.trim() || process.env.TURNSTILE_SITE_KEY?.trim();
  return Boolean(
    secret &&
    secret !== 'TURNSTILE_SECRET_KEY' &&
    siteKey &&
    siteKey !== 'VITE_TURNSTILE_SITE_KEY' &&
    siteKey !== 'TURNSTILE_SITE_KEY'
  );
}

export function getTurnstileSiteKey(): string | null {
  const siteKey = process.env.VITE_TURNSTILE_SITE_KEY?.trim() || process.env.TURNSTILE_SITE_KEY?.trim();
  if (!siteKey || siteKey === 'VITE_TURNSTILE_SITE_KEY' || siteKey === 'TURNSTILE_SITE_KEY') {
    return null;
  }
  return siteKey;
}

export async function verifyCloudflareTurnstileToken(
  token: string,
  remoteIp?: string
): Promise<{ ok: boolean; error?: string }> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret || secret === 'TURNSTILE_SECRET_KEY') {
    return { ok: true };
  }

  const cleanToken = token.trim();
  if (!cleanToken) {
    return { ok: false, error: 'رمز التحقق البشري من Cloudflare Turnstile مطلوب.' };
  }

  const now = Date.now();
  for (const [t, ts] of usedTurnstileTokens.entries()) {
    if (now - ts > 10 * 60 * 1000) {
      usedTurnstileTokens.delete(t);
    }
  }

  if (usedTurnstileTokens.has(cleanToken)) {
    return { ok: false, error: 'تم استهلاك رمز التحقق البشري (Turnstile) مسبقاً.' };
  }

  try {
    const formData = new URLSearchParams();
    formData.append('secret', secret);
    formData.append('response', cleanToken);
    if (remoteIp) {
      formData.append('remoteip', remoteIp);
    }

    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: formData,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return { ok: false, error: 'تعذر الاتصال بخدمة التحقق من Cloudflare Turnstile.' };
    }

    const data = (await response.json()) as { success?: boolean; 'error-codes'?: string[] };
    if (!data.success) {
      return { ok: false, error: 'فشل التحقق البشري من Cloudflare Turnstile. يرجى إعادة المحاولة.' };
    }

    usedTurnstileTokens.set(cleanToken, now);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `خطأ في الاتصال بـ Turnstile: ${err.message}` : 'خطأ غير معروف أثناء التحقق من Turnstile.',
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
