import crypto from 'crypto';
import { getSessionSecret, isSessionSecretConfigured } from './auth.ts';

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

export function getProviderEncryptionStatus(): {
  encryptionConfigured: boolean;
  encryptionSource: 'provider_env' | 'session_fallback' | 'ephemeral';
  usingEphemeralKey: boolean;
} {
  const hasDedicated = Boolean(process.env.PROVIDER_ENCRYPTION_SECRET?.trim() || process.env.ENCRYPTION_SECRET?.trim());
  const sessionConfigured = isSessionSecretConfigured();
  const configured = hasDedicated || sessionConfigured;
  return {
    encryptionConfigured: configured,
    encryptionSource: hasDedicated ? 'provider_env' : sessionConfigured ? 'session_fallback' : 'ephemeral',
    usingEphemeralKey: !hasDedicated && !sessionConfigured,
  };
}

const RESERVED_SECRET_HEADER_PATTERN =
  /^(authorization|x-api-key|api-key|apikey|x-auth-token|cookie|set-cookie)$/i;

export function sanitizeProviderHeaders(
  raw: Record<string, unknown> | null | undefined
): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const cleaned: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    const key = String(k || '').trim();
    const val = String(v ?? '').trim();
    if (!key || !val) continue;
    if (/[\r\n\0]/.test(key) || /[\r\n\0]/.test(val)) continue;
    if (RESERVED_SECRET_HEADER_PATTERN.test(key)) continue;
    if (key.length > 80 || val.length > 500) continue;
    cleaned[key] = val;
    if (Object.keys(cleaned).length >= 20) break;
  }
  return cleaned;
}
