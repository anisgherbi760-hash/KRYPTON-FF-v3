import crypto from 'crypto';
import { getSessionSecret, isSessionSecretConfigured } from './auth.ts';

const ENC_PREFIX = 'enc:v1:';
let warnedLegacyPlaintext = false;
let warnedMissingDedicatedKey = false;

function getDedicatedEncryptionSecret(): string | null {
  const raw = process.env.PROVIDER_ENCRYPTION_SECRET?.trim() || '';
  return raw.length > 0 ? raw : null;
}

export function isDedicatedEncryptionSecretConfigured(): boolean {
  return Boolean(getDedicatedEncryptionSecret());
}

function deriveEncryptionKey(): Buffer {
  const dedicated = getDedicatedEncryptionSecret();
  if (!dedicated && !warnedMissingDedicatedKey) {
    warnedMissingDedicatedKey = true;
    const isProd = Boolean(
      process.env.NODE_ENV === 'production' || process.env.VERCEL || process.env.NETLIFY
    );
    const logger = isProd ? console.error : console.warn;
    logger(
      '[crypto] PROVIDER_ENCRYPTION_SECRET is not configured. Using fallback process key — set a dedicated PROVIDER_ENCRYPTION_SECRET in production.'
    );
  }
  const raw = dedicated || getSessionSecret();
  return crypto.createHash('sha256').update(`krypton-ff:${raw}`).digest();
}

export function isEncryptedSecret(stored: string | null | undefined): boolean {
  if (typeof stored !== 'string') return false;
  return stored.trim().startsWith(ENC_PREFIX);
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

  // Safe transition fallback for legacy unencrypted records (never logs the secret value)
  if (!trimmed.startsWith(ENC_PREFIX)) {
    if (!warnedLegacyPlaintext) {
      warnedLegacyPlaintext = true;
      console.warn(
        '[crypto] Detected legacy unencrypted provider secret in storage. Re-save the provider in Admin to migrate it to AES-256-GCM (enc:v1:).'
      );
    }
    return trimmed;
  }

  const body = trimmed.slice(ENC_PREFIX.length);
  const parts = body.split(':');
  if (parts.length !== 3) return null;
  const [ivHex, tagHex, dataHex] = parts;
  if (!ivHex || !tagHex || !dataHex) return null;
  if (!/^[0-9a-f]+$/i.test(ivHex) || !/^[0-9a-f]+$/i.test(tagHex) || !/^[0-9a-f]+$/i.test(dataHex)) {
    return null;
  }

  try {
    const key = deriveEncryptionKey();
    const iv = Buffer.from(ivHex, 'hex');
    const tag = Buffer.from(tagHex, 'hex');
    const data = Buffer.from(dataHex, 'hex');
    if (iv.length !== 12 || tag.length !== 16 || data.length === 0) return null;

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
    const result = decrypted.toString('utf8').trim();
    return result || null;
  } catch {
    return null;
  }
}

export function reencryptIfLegacy(stored: string | null | undefined): {
  value: string | null;
  migrated: boolean;
} {
  if (typeof stored !== 'string') return { value: null, migrated: false };
  const trimmed = stored.trim();
  if (!trimmed) return { value: null, migrated: false };
  if (trimmed.startsWith(ENC_PREFIX)) return { value: trimmed, migrated: false };
  return { value: encryptSecret(trimmed), migrated: true };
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
  const hasDedicated = isDedicatedEncryptionSecretConfigured();
  const sessionConfigured = isSessionSecretConfigured();
  // Missing PROVIDER_ENCRYPTION_SECRET is NOT reported as healthy dedicated configuration.
  return {
    encryptionConfigured: hasDedicated,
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
