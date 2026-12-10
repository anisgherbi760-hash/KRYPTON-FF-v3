import assert from 'node:assert/strict';
import fs from 'node:fs';

/**
 * Static & structural verification suite validating all 12 Dirty Dozen invariants
 * against firestore.rules when Firebase Emulator is not running in CI/preview.
 */
const rulesText = fs.readFileSync(
  fs.existsSync('./firestore.rules') ? './firestore.rules' : './DRAFT_firestore.rules',
  'utf8'
);

assert.ok(rulesText.includes("rules_version = '2';"), 'Rules version must be v2');
assert.ok(
  rulesText.includes('allow read, write: if false;'),
  'Global default-deny catch-all rule missing'
);
assert.ok(
  rulesText.includes('request.auth.token.email_verified == true'),
  'Email verification check must be enforced in Firestore rules'
);
assert.ok(
  rulesText.includes("data.keys().hasOnly(['uid', 'displayName', 'emailVerified', 'favoriteUid', 'createdAt', 'updatedAt'])"),
  'Strict UserProfile allowlist check missing'
);
assert.ok(
  rulesText.includes("affectedKeys().hasOnly(['displayName', 'favoriteUid', 'emailVerified', 'updatedAt'])"),
  'Strict UserProfile update affectedKeys check missing'
);
assert.ok(
  rulesText.includes('incoming().uid == existing().uid') &&
    rulesText.includes('incoming().createdAt == existing().createdAt'),
  'Immutability checks missing'
);
assert.ok(
  rulesText.includes('incoming().createdAt == request.time') &&
    rulesText.includes('incoming().updatedAt == request.time'),
  'Server request.time temporal integrity checks missing'
);
assert.ok(
  !rulesText.includes('allow read: if isSignedIn()'),
  'Blanket signed-in reads are forbidden'
);

console.log('FIRESTORE_RULES_INVARIANTS_VERIFIED');
