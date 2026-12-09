import crypto from 'crypto';
import { getSessionSecret } from './auth.ts';

const ENC_PREFIX = 'enc:v1:';

function deriveEncryptionKey(): Buffer {
  const raw =
    process.env.PROVIDER_ENCRYPTION_SECRET?.trim() || getSessionSecret();
  return crypto.createHash('sha256').update(`krypton-ff:${raw}`).digest();
}

export function encryptSecret(plaintext: string): string {
  const clean = plaintext.trim();
  if (!clean) return '';
  if (clean.startsWith(ENC_PREFIX)) return clean;

  const key = deriveEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(clean, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${ENC_PREFIX}${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(stored: string | null | undefined): string | null {
  if (typeof stored !== 'string') return null;
  const trimmed = stored.trim();
  if (!trimmed) return null;

  // Backward-compatible fallback for legacy plaintext values prior to enc:v1 migration
  if (!trimmed.startsWith(ENC_PREFIX)) {
    return trimmed;
  }

  const body = trimmed.slice(ENC_PREFIX.length);
  const parts = body.split(':');
  if (parts.length !== 3) return null;
  const [ivHex, tagHex, dataHex] = parts;
  if (!ivHex || !tagHex || !dataHex) return null;

  try {
    const key = deriveEncryptionKey();
    const iv = Buffer.from(ivHex, 'hex');
    const tag = Buffer.from(tagHex, 'hex');
    const data = Buffer.from(dataHex, 'hex');
    if (iv.length !== 12 || tag.length !== 16) return null;

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
    const result = decrypted.toString('utf8').trim();
    return result || null;
  } catch {
    return null;
  }
}

export function extractApiKeyLast4(key: string | null | undefined): string | null {
  if (!key || typeof key !== 'string') return null;
  const clean = key.trim();
  if (!clean) return null;
  if (clean.length <= 4) return '••••';
  return clean.slice(-4);
}
