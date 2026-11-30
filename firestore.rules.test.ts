import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  MAX_DISPLAY_NAME_LENGTH,
  MAX_EPISODES_WATCHED,
  MAX_NOTES_LENGTH,
  MAX_PHOTO_URL_LENGTH,
  MAX_REWATCH_COUNT,
  MIN_PASSWORD_LENGTH,
  isEmailIdentifier,
  isLegacyMediaId,
  isValidCalendarDate,
  isValidEmailAddress,
  isValidMediaId,
  isValidUid,
  isValidUsername,
  normalizePersonalRating,
  normalizeUsername,
  sanitizeTrackerEntryFields,
  sanitizeUserProfileFields,
  validatePasswordInput,
} from './src/utils/firestorePayloads.ts';

const ROOT = process.cwd();
const rulesText = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
const blueprint = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'firebase-blueprint.json'), 'utf8'),
);

test('firestore.rules enforces default-deny catch-all and blocks user listing', () => {
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  assert.match(rulesText, /match \/users\/\{userId\}[\s\S]*allow list: if false;/);
});

test('firestore.rules enforces email_verified on user data and cost-safe list on entries', () => {
  assert.match(rulesText, /function isVerifiedUser\(\)\s*\{\s*return isSignedIn\(\) && request\.auth\.token\.email_verified == true;\s*\}/);
  assert.match(
    rulesText,
    /allow list: if isVerifiedUser\(\)\s*&& isOwner\(userId\)\s*&& resource\.data\.ownerId == request\.auth\.uid;/,
  );
  // Ensure allow list block does NOT invoke parentUserExists / get / exists
  const listMatch = rulesText.match(/match \/entries\/\{mediaId\}[\s\S]*?allow list:([^;]+);/);
  assert.ok(listMatch, 'entries allow list rule must exist');
  assert.doesNotMatch(listMatch[1], /parentUserExists|exists\(|get\(/);
});

test('firestore.rules secures /usernames/{username} reservations against enumeration, hijacking, and spoofing', () => {
  const usernameBlockMatch = rulesText.match(/match \/usernames\/\{username\}\s*\{[\s\S]*?\n\s{4}\}/);
  assert.ok(usernameBlockMatch, '/usernames/{username} rule block must exist');
  const block = usernameBlockMatch[0];

  assert.match(block, /allow get: if isValidUsername\(username\);/);
  assert.match(block, /allow list: if false;/);
  assert.match(block, /allow update: if false;/);
  assert.match(
    block,
    /allow create: if isSignedIn\(\)\s*&& isValidUsername\(username\)\s*&& isValidUsernameReservation\(incoming\(\), username\)\s*&& incoming\(\)\.createdAt == request\.time;/,
  );
  assert.match(block, /allow delete: if isSignedIn\(\)\s*&& isValidUsername\(username\)\s*&& existing\(\)\.uid == request\.auth\.uid;/);

  // Verify username validator blocks consecutive periods and enforces strict bounds
  assert.match(rulesText, /!username\.matches\('\.\*\\\\\.\\\\\.\.\*'\)/);
  assert.match(rulesText, /data\.uid == request\.auth\.uid/);
  assert.match(rulesText, /data\.email == request\.auth\.token\.email\.lower\(\)/);

  // Verify blueprint synchronization for UsernameReservation
  const reservationRequired: string[] = blueprint.entities.UsernameReservation.required;
  for (const field of reservationRequired) {
    assert.ok(
      rulesText.includes(`'${field}'`),
      `UsernameReservation required field "${field}" must be validated in firestore.rules`,
    );
  }
});

test('firestore.rules and firebase-blueprint.json stay synchronized on UserProfile & TrackerEntry schemas', () => {
  const userRequired: string[] = blueprint.entities.UserProfile.required;
  const entryRequired: string[] = blueprint.entities.TrackerEntry.required;

  for (const field of userRequired) {
    assert.ok(
      rulesText.includes(`'${field}'`),
      `UserProfile required field "${field}" must be validated in firestore.rules`,
    );
  }
  for (const field of entryRequired) {
    assert.ok(
      rulesText.includes(`'${field}'`),
      `TrackerEntry required field "${field}" must be validated in firestore.rules`,
    );
  }
  assert.ok(
    rulesText.includes("'username'"),
    'UserProfile optional username field must be validated in firestore.rules',
  );
  assert.match(rulesText, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesText, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
  assert.match(rulesText, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly/);
  assert.match(rulesText, /data\.photoURL == '' \|\| data\.photoURL\.matches\('\^https\?:\/\/\.\*'\)/);
  assert.match(rulesText, /mediaId\.matches\('\^tt\[0-9\]\{7,10\}\$'\)/);
  assert.match(
    rulesText,
    /data\.personalRating is number && data\.personalRating >= 1 && data\.personalRating <= 10/,
  );

  // entries allow delete intentionally omits parentUserExists and permits legacy rank-keyed cleanup ONLY on delete
  const deleteMatch = rulesText.match(/match \/entries\/\{mediaId\}[\s\S]*?allow delete:([^;]+);/);
  assert.ok(deleteMatch, 'entries allow delete rule must exist');
  assert.doesNotMatch(deleteMatch[1], /parentUserExists/);
  assert.match(deleteMatch[1], /isLegacyMediaId\(mediaId\)/);

  const createMatch = rulesText.match(/match \/entries\/\{mediaId\}[\s\S]*?allow create:([^;]+);/);
  const updateMatch = rulesText.match(/match \/entries\/\{mediaId\}[\s\S]*?allow update:([^;]+);/);
  assert.ok(createMatch && updateMatch);
  assert.doesNotMatch(createMatch[1], /isLegacyMediaId/);
  assert.doesNotMatch(updateMatch[1], /isLegacyMediaId/);
});

test('ID validators reject Dirty Dozen traversal, injection, and non-IMDb catalog IDs', () => {
  assert.equal(isValidUid('user_abc-123'), true);
  assert.equal(isValidUid(''), false);
  assert.equal(isValidUid('../admin'), false);
  assert.equal(isValidUid('user/nested'), false);
  assert.equal(isValidUid('a'.repeat(129)), false);

  assert.equal(isValidMediaId('tt0111161'), true);
  assert.equal(isValidMediaId('tt1234567890'), true);
  assert.equal(isValidMediaId('movie-001'), false);
  assert.equal(isValidMediaId('tv-250'), false);
  assert.equal(isValidMediaId('tt123456'), false);
  assert.equal(isValidMediaId('tt12345678901'), false);
  assert.equal(isValidMediaId('../tt0111161'), false);

  assert.equal(isLegacyMediaId('movie-001'), true);
  assert.equal(isLegacyMediaId('tv-250'), true);
  assert.equal(isLegacyMediaId('tt0111161'), false);
  assert.equal(isLegacyMediaId('movie-1'), false);
  assert.equal(isLegacyMediaId('../movie-001'), false);
});

test('username, email, and password validators enforce strict auth input hygiene', () => {
  assert.equal(normalizeUsername('  @John_Doe  '), 'john_doe');
  assert.equal(normalizeUsername('Jane.2001'), 'jane.2001');

  assert.equal(isValidUsername('john_doe'), true);
  assert.equal(isValidUsername('a.b'), true);
  assert.equal(isValidUsername('a'.repeat(24)), true);
  assert.equal(isValidUsername('ab'), false);
  assert.equal(isValidUsername('a'.repeat(25)), false);
  assert.equal(isValidUsername('.john'), false);
  assert.equal(isValidUsername('john.'), false);
  assert.equal(isValidUsername('_john'), false);
  assert.equal(isValidUsername('john_'), false);
  assert.equal(isValidUsername('john..doe'), false);
  assert.equal(isValidUsername('john/doe'), false);
  assert.equal(isValidUsername('../admin'), false);
  assert.equal(isValidUsername('JohnDoe'), false); // must be normalized lowercase first

  assert.equal(isEmailIdentifier('name@example.com'), true);
  assert.equal(isEmailIdentifier('john_doe'), false);

  assert.equal(isValidEmailAddress('name@example.com'), true);
  assert.equal(isValidEmailAddress('not-an-email'), false);
  assert.equal(isValidEmailAddress('user@localhost'), false);
  assert.equal(isValidEmailAddress(`${'a'.repeat(250)}@b.com`), false);

  assert.equal(validatePasswordInput('short'), `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  assert.equal(validatePasswordInput('validpass123'), null);
  assert.ok(validatePasswordInput('x'.repeat(129)) !== null);
});

test('isValidCalendarDate rejects impossible calendar dates and 5-digit years', () => {
  assert.equal(isValidCalendarDate('2026-11-29'), true);
  assert.equal(isValidCalendarDate('2024-02-29'), true);
  assert.equal(isValidCalendarDate('2025-02-29'), false);
  assert.equal(isValidCalendarDate('2026-02-30'), false);
  assert.equal(isValidCalendarDate('2026-13-01'), false);
  assert.equal(isValidCalendarDate('12026-01-01'), false);
  assert.equal(isValidCalendarDate(''), false);

  const invalidDatePayload = sanitizeTrackerEntryFields({
    watchedDate: '2026-02-30',
  });
  assert.equal(invalidDatePayload.watchedDate, null);
});

test('sanitizeUserProfileFields enforces bounds, strips non-http(s) photo URLs, and normalizes username', () => {
  const sanitized = sanitizeUserProfileFields({
    displayName: 'A'.repeat(250),
    photoURL: 'javascript:alert(1)',
    email: 'name@example.com',
    username: '  @John_Doe ',
  });
  assert.equal(sanitized.displayName.length, MAX_DISPLAY_NAME_LENGTH);
  assert.equal(sanitized.photoURL, '');
  assert.equal(sanitized.username, 'john_doe');

  const fallback = sanitizeUserProfileFields({
    displayName: '   ',
    photoURL: `https://example.com/${'x'.repeat(600)}`,
    email: 'john@example.com',
    username: 'bad..handle',
  });
  assert.equal(fallback.displayName, 'john');
  assert.equal(fallback.photoURL.length, MAX_PHOTO_URL_LENGTH);
  assert.equal(fallback.username, '');

  const genericFallback = sanitizeUserProfileFields({});
  assert.equal(genericFallback.displayName, 'User');
});

test('sanitizeTrackerEntryFields blocks Dirty Dozen value poisoning payloads', () => {
  const poisoned = sanitizeTrackerEntryFields({
    watched: true,
    watchlist: false,
    personalRating: 11, // out of range -> null
    watchedDate: '2026/11/28', // bad format -> null
    rewatchCount: 999, // clamped to 99
    episodesWatched: -5, // clamped to 0
    notes: 'N'.repeat(5000), // truncated to 2000
  });

  assert.equal(poisoned.personalRating, null);
  assert.equal(poisoned.watchedDate, null);
  assert.equal(poisoned.rewatchCount, MAX_REWATCH_COUNT);
  assert.equal(poisoned.episodesWatched, 0);
  assert.equal(poisoned.notes.length, MAX_NOTES_LENGTH);

  const decimalEntry = sanitizeTrackerEntryFields({
    personalRating: 9.6,
    watchedDate: '2026-11-28',
    rewatchCount: 2.9,
    episodesWatched: 99999,
    notes: 'Great film',
  });
  assert.equal(decimalEntry.personalRating, 9.6);
  assert.equal(decimalEntry.watchedDate, '2026-11-28');
  assert.equal(decimalEntry.rewatchCount, 2);
  assert.equal(decimalEntry.episodesWatched, MAX_EPISODES_WATCHED);
  assert.equal(decimalEntry.notes, 'Great film');

  assert.equal(normalizePersonalRating(8.2), 8.2);
  assert.equal(normalizePersonalRating(8.26), 8.3);
  assert.equal(normalizePersonalRating(1.0), 1);
  assert.equal(normalizePersonalRating(10.0), 10);
  assert.equal(normalizePersonalRating(0.9), null);
  assert.equal(normalizePersonalRating(10.1), null);
  assert.equal(normalizePersonalRating(Number.NaN), null);
});
