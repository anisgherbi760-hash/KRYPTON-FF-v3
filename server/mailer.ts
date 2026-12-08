import crypto from 'crypto';

export async function sendEmailWithResend(params: {
  to: string;
  subject: string;
  html: string;
  text?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const mailFrom = process.env.MAIL_FROM?.trim() || 'KRYPTON FF <noreply@krypton-ff.dz>';

  if (!apiKey) {
    console.warn('[Mailer] RESEND_API_KEY not configured. Skipping outbound email to:', params.to);
    return { ok: false, error: 'Resend API key not configured.' };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from: mailFrom,
        to: [params.to],
        subject: params.subject,
        html: params.html,
        text: params.text,
      }),
    });

    if (!res.ok) {
      const errJson = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      const errMsg = String(errJson.message || `Resend HTTP error ${res.status}`);
      console.error('[Mailer] Resend API error:', errMsg);
      return { ok: false, error: errMsg };
    }

    return { ok: true };
  } catch (err) {
    const errText = err instanceof Error ? err.message : 'Network failure sending email.';
    console.error('[Mailer] Network error sending email:', errText);
    return { ok: false, error: errText };
  }
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token.trim()).digest('hex');
}

export function secureTokenCompare(candidateToken: string, storedHash: string): boolean {
  try {
    const candidateHash = hashToken(candidateToken);
    const a = Buffer.from(candidateHash, 'utf8');
    const b = Buffer.from(storedHash, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
