import assert from 'node:assert/strict';
import { test } from 'node:test';

const {
  decryptSecret,
  encryptSecret,
  extractApiKeyLast4,
  getProviderEncryptionStatus,
  isEncryptedSecret,
  reencryptIfLegacy,
} = await import('./crypto.ts');

test('1. Missing PROVIDER_ENCRYPTION_SECRET is NOT reported as configured even if ENCRYPTION_SECRET is set', () => {
  const prevProv = process.env.PROVIDER_ENCRYPTION_SECRET;
  const prevLegacy = process.env.ENCRYPTION_SECRET;
  const prevSession = process.env.SESSION_SECRET;
  try {
    delete process.env.PROVIDER_ENCRYPTION_SECRET;
    process.env.ENCRYPTION_SECRET = 'ignored-legacy-var-name-that-must-not-match';
    delete process.env.SESSION_SECRET;

    const status = getProviderEncryptionStatus();
    assert.equal(status.encryptionConfigured, false);
    assert.equal(status.encryptionSource, 'ephemeral');
    assert.equal(status.usingEphemeralKey, true);

    process.env.PROVIDER_ENCRYPTION_SECRET = 'dedicated-provider-enc-secret-32-chars!!';
    const configuredStatus = getProviderEncryptionStatus();
    assert.equal(configuredStatus.encryptionConfigured, true);
    assert.equal(configuredStatus.encryptionSource, 'provider_env');
    assert.equal(configuredStatus.usingEphemeralKey, false);
  } finally {
    if (prevProv === undefined) delete process.env.PROVIDER_ENCRYPTION_SECRET;
    else process.env.PROVIDER_ENCRYPTION_SECRET = prevProv;
    if (prevLegacy === undefined) delete process.env.ENCRYPTION_SECRET;
    else process.env.ENCRYPTION_SECRET = prevLegacy;
    if (prevSession === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = prevSession;
  }
});

test('2. AES-256-GCM encrypt/decrypt round-trip uses random IVs and produces enc:v1: format', () => {
  process.env.PROVIDER_ENCRYPTION_SECRET = 'crypto-unit-test-secret-key-2026-abcdef';
  const secret = 'sk_test_super_sensitive_api_key_4455';
  const enc1 = encryptSecret(secret);
  const enc2 = encryptSecret(secret);

  assert.equal(isEncryptedSecret(enc1), true);
  assert.equal(isEncryptedSecret(secret), false);
  assert.notEqual(enc1, enc2, 'Each encryption must use a fresh random 12-byte IV');
  assert.equal(enc1.includes(secret), false);
  assert.equal(decryptSecret(enc1), secret);
  assert.equal(decryptSecret(enc2), secret);
  assert.equal(encryptSecret(enc1), enc1, 'Already encrypted values must not be double-encrypted');
  assert.equal(extractApiKeyLast4(secret), '4455');
});

test('3. Tampered or malformed enc:v1: payloads are strictly rejected with null', () => {
  process.env.PROVIDER_ENCRYPTION_SECRET = 'crypto-unit-test-secret-key-2026-abcdef';
  const enc = encryptSecret('sk_tamper_check_9988');
  const parts = enc.split(':');
  assert.equal(parts.length, 5); // enc : v1 : iv : tag : data

  // Flip a byte in ciphertext
  const flippedData =
    parts[4].slice(0, -2) + (parts[4].endsWith('00') ? 'ff' : '00');
  assert.equal(decryptSecret([parts[0], parts[1], parts[2], parts[3], flippedData].join(':')), null);

  // Flip a byte in auth tag
  const flippedTag =
    parts[3].slice(0, -2) + (parts[3].endsWith('00') ? 'ff' : '00');
  assert.equal(decryptSecret([parts[0], parts[1], parts[2], flippedTag, parts[4]].join(':')), null);

  // Malformed prefixes / hex / lengths
  assert.equal(decryptSecret('enc:v1:only:two'), null);
  assert.equal(decryptSecret('enc:v1:nothex!:tag:data'), null);
  assert.equal(decryptSecret('enc:v1:00:00:00'), null);
  assert.equal(decryptSecret(''), null);
  assert.equal(decryptSecret(null), null);
});

test('4. Legacy plaintext transition migrates cleanly to AES-256-GCM without logging secret value', () => {
  process.env.PROVIDER_ENCRYPTION_SECRET = 'crypto-unit-test-secret-key-2026-abcdef';
  const legacyKey = 'legacy_unencrypted_secret_do_not_log_7777';
  const warned: string[] = [];
  const origWarn = console.warn;
  console.warn = (...args: unknown[]) => {
    warned.push(args.map(String).join(' '));
  };
  try {
    assert.equal(decryptSecret(legacyKey), legacyKey);
    assert.equal(warned.some((line) => line.includes(legacyKey)), false, 'Must NEVER log secret value');

    const migrated = reencryptIfLegacy(legacyKey);
    assert.equal(migrated.migrated, true);
    assert.ok(migrated.value && isEncryptedSecret(migrated.value));
    assert.equal(decryptSecret(migrated.value), legacyKey);

    const alreadyEnc = reencryptIfLegacy(migrated.value);
    assert.equal(alreadyEnc.migrated, false);
    assert.equal(alreadyEnc.value, migrated.value);
  } finally {
    console.warn = origWarn;
  }
});
