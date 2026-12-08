import crypto from 'crypto';
import type { HumanChallenge } from '../src/types/krypton.ts';
import { getSessionSecret } from './auth.js';
import { getSupabaseAdmin, isSupabaseConfigured } from './supabase.js';

const usedNoncesMemory = new Map<string, number>();

function pruneMemoryNonces(now: number): void {
  if (usedNoncesMemory.size > 5000) {
    usedNoncesMemory.clear();
    return;
  }
  for (const [nonce, exp] of usedNoncesMemory.entries()) {
    if (exp <= now) {
      usedNoncesMemory.delete(nonce);
    }
  }
}

export function isTurnstileConfigured(): boolean {
  return Boolean(
    process.env.TURNSTILE_SECRET_KEY?.trim() &&
      (process.env.VITE_TURNSTILE_SITE_KEY?.trim() ||
        process.env.TURNSTILE_SITE_KEY?.trim())
  );
}

export function getTurnstileSiteKey(): string | null {
  if (!isTurnstileConfigured()) return null;
  return (
    process.env.VITE_TURNSTILE_SITE_KEY?.trim() ||
    process.env.TURNSTILE_SITE_KEY?.trim() ||
    null
  );
}

function hashChallengeAnswer(nonce: string, answer: number, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${nonce}:${answer}`)
    .digest('hex');
}

export function createServerHumanChallenge(): HumanChallenge {
  const secret = getSessionSecret();
  const a = 3 + crypto.randomInt(1, 14);
  const b = 2 + crypto.randomInt(1, 12);
  const expected = a + b;
  const nonce = crypto.randomBytes(12).toString('hex');
  const exp = Date.now() + 1000 * 60 * 5; // 5 minutes
  const answerHash = hashChallengeAnswer(nonce, expected, secret);

  const payload = Buffer.from(
    JSON.stringify({ nonce, answerHash, exp })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');

  return {
    challengeId: nonce,
    prompt: `التحقق الأمني: ${a} + ${b} = ?`,
    token: `${payload}.${sig}`,
  };
}

async function consumeChallengeNonce(
  nonce: string,
  expMs: number
): Promise<{ ok: boolean; error?: string }> {
  const now = Date.now();
  pruneMemoryNonces(now);

  if (isSupabaseConfigured()) {
    const admin = getSupabaseAdmin();
    if (admin) {
      try {
        const expiresAtIso = new Date(
          Math.max(expMs, now + 10 * 60_000)
        ).toISOString();
        const { error } = await admin
          .from('used_challenges')
          .insert({ nonce, expires_at: expiresAtIso });

        if (!error) {
          void admin
            .from('used_challenges')
            .delete()
            .lt('expires_at', new Date(now).toISOString())
            .then(() => {});
          return { ok: true };
        }

        if (error.code === '23505') {
          return {
            ok: false,
            error: 'تم استخدام رمز التحقق البشري مسبقاً. يرجى تحديث السؤال.',
          };
        }
        // If table doesn't exist yet (e.g. schema not applied), fall through to memory guard
      } catch {
        // fall through to memory guard
      }
    }
  }

  if (usedNoncesMemory.has(nonce)) {
    return {
      ok: false,
      error: 'تم استخدام رمز التحقق البشري مسبقاً. يرجى تحديث السؤال.',
    };
  }
  usedNoncesMemory.set(nonce, expMs);
  return { ok: true };
}

export async function verifyHumanCaptcha(params: {
  turnstileToken?: string;
  challengeToken?: string;
  challengeAnswer?: string;
  remoteIp?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const secretKey = process.env.TURNSTILE_SECRET_KEY?.trim();

  // 1. Verify Cloudflare Turnstile ONLY if both keys are configured AND client submitted a turnstileToken
  if (isTurnstileConfigured() && secretKey && params.turnstileToken && params.turnstileToken.trim().length >= 10) {
    try {
      const formBody = new URLSearchParams({
        secret: secretKey,
        response: params.turnstileToken.trim(),
      });
      if (params.remoteIp) {
        formBody.set('remoteip', params.remoteIp);
      }

      const resp = await fetch(
        'https://challenges.cloudflare.com/turnstile/v0/siteverify',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: formBody.toString(),
          signal: AbortSignal.timeout(5000),
        }
      );

      if (!resp.ok) {
        return {
          ok: false,
          error: 'خدمة التحقق البشري Cloudflare Turnstile أرجعت حالة غير متوقعة.',
        };
      }

      const data = (await resp.json()) as {
        success?: boolean;
        'error-codes'?: string[];
      };

      if (!data.success) {
        return {
          ok: false,
          error: 'فشل التحقق البشري (Turnstile). يرجى المحاولة مرة أخرى.',
        };
      }

      return { ok: true };
    } catch {
      return {
        ok: false,
        error: 'تعذّر الاتصال بخدمة التحقق البشري Cloudflare Turnstile.',
      };
    }
  }

  // 2. Stateless HMAC-signed math challenge (primary when Turnstile disabled or client fallback when Turnstile blocked/failed)
  if (!params.challengeToken || !params.challengeAnswer) {
    return {
      ok: false,
      error: 'يرجى إكمال التحقق البشري أولاً.',
    };
  }

  const parts = params.challengeToken.split('.');
  if (parts.length !== 2) {
    return { ok: false, error: 'رمز التحقق البشري غير صالح.' };
  }
  const [payload, sig] = parts;

  let secret: string;
  try {
    secret = getSessionSecret();
  } catch {
    return {
      ok: false,
      error: 'إعدادات الأمان (SESSION_SECRET) غير مكتملة على الخادم.',
    };
  }

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expBuf)
  ) {
    return { ok: false, error: 'توقيع التحقق البشري غير صالح.' };
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as { nonce: string; answerHash: string; exp: number };

    if (!parsed.exp || parsed.exp < Date.now()) {
      return {
        ok: false,
        error: 'انتهت صلاحية سؤال التحقق البشري. اضغط تحديث للحصول على سؤال جديد.',
      };
    }

    const answerNum = Number(params.challengeAnswer.trim());
    if (!Number.isFinite(answerNum)) {
      return {
        ok: false,
        error: 'إجابة التحقق البشري غير صحيحة. يرجى المحاولة مرة أخرى.',
      };
    }

    const candidateHash = hashChallengeAnswer(parsed.nonce, answerNum, secret);
    const aBuf = Buffer.from(candidateHash, 'hex');
    const bBuf = Buffer.from(String(parsed.answerHash || ''), 'hex');
    if (
      aBuf.length === 0 ||
      aBuf.length !== bBuf.length ||
      !crypto.timingSafeEqual(aBuf, bBuf)
    ) {
      return {
        ok: false,
        error: 'إجابة التحقق البشري غير صحيحة. يرجى المحاولة مرة أخرى.',
      };
    }

    const nonceCheck = await consumeChallengeNonce(parsed.nonce, parsed.exp);
    if (!nonceCheck.ok) {
      return nonceCheck;
    }

    return { ok: true };
  } catch {
    return { ok: false, error: 'بيانات التحقق البشري غير صالحة.' };
  }
}
