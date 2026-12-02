import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rules = fs.readFileSync('firestore.rules', 'utf-8');

test('Dirty Dozen #1: Global default deny catch-all is first rule', () => {
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

test('Dirty Dozen #2 & #5: PII is isolated under /users/{userId}/private and owner-restricted', () => {
  assert.match(rules, /match \/private\/\{docId\}/);
  assert.match(rules, /allow get: if isSignedIn\(\) && isValidId\(userId\) && isValidId\(docId\) && request\.auth\.uid == userId;/);
});

test('Dirty Dozen #3: Verified email required for all writes and platform admin', () => {
  assert.match(rules, /function isVerifiedUser\(\)\s*\{\s*return isSignedIn\(\) && request\.auth\.token\.email_verified == true;/);
  assert.match(rules, /function isPlatformAdmin\(\)\s*\{\s*return isVerifiedUser\(\)/);
});

test('Dirty Dozen #4: Path variable ID poisoning guard is enforced', () => {
  assert.match(rules, /function isValidId\(id\)\s*\{\s*return id is string && id\.size\(\) >= 1 && id\.size\(\) <= 128/);
});

test('Dirty Dozen #6 & #7: No blanket allow list without resource.data owner/member check', () => {
  assert.doesNotMatch(rules, /allow list:\s*if isSignedIn\(\);/);
  assert.match(rules, /allow list: if isSignedIn\(\) && \(\s*request\.auth\.uid in existing\(\)\.memberUids/);
});

test('Dirty Dozen #8 & #9: Strict key allowlists, immutable fields, and bounded arrays (<= 20)', () => {
  assert.match(rules, /isValidUidList\(data\.memberUids, 20\)/);
  assert.match(rules, /incoming\(\)\.adminId == existing\(\)\.adminId/);
  assert.match(rules, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);
});

test('Dirty Dozen #10, #11, #12: Minigame attempts 1..3, strict validation helper on updates, server request.time', () => {
  assert.match(rules, /data\.attemptsUsed is int && data\.attemptsUsed >= 1 && data\.attemptsUsed <= 3/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
});
