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
  isLegacyMediaId,
  isValidCalendarDate,
  isValidMediaId,
  isValidUid,
  sanitizeTrackerEntryFields,
  sanitizeUserProfileFields,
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

test('firestore.rules enforces email_verified on all writes and cost-safe list on entries', () => {
  assert.match(rulesText, /function isVerifiedUser\(\)\s*\{\s*return isSignedIn\(\) && request\.auth\.token\.email_verified == true;\s*\}/);
  assert.match(
    rulesText,
    /allow list: if isSignedIn\(\)\s*&& isOwner\(userId\)\s*&& resource\.data\.ownerId == request\.auth\.uid;/,
  );
  // Ensure allow list block does NOT invoke parentUserExists / get / exists
  const listMatch = rulesText.match(/match \/entries\/\{mediaId\}[\s\S]*?allow list:([^;]+);/);
  assert.ok(listMatch, 'entries allow list rule must exist');
  assert.doesNotMatch(listMatch[1], /parentUserExists|exists\(|get\(/);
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
  assert.match(rulesText, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesText, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
  assert.match(rulesText, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly/);
  assert.match(rulesText, /data\.photoURL == '' \|\| data\.photoURL\.matches\('\^https\?:\/\/\.\*'\)/);
  assert.match(rulesText, /mediaId\.matches\('\^tt\[0-9\]\{7,10\}\$'\)/);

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

test('sanitizeUserProfileFields enforces bounds and strips non-http(s) photo URLs', () => {
  const sanitized = sanitizeUserProfileFields({
    displayName: 'A'.repeat(250),
    photoURL: 'javascript:alert(1)',
    email: 'cinephile@example.com',
  });
  assert.equal(sanitized.displayName.length, MAX_DISPLAY_NAME_LENGTH);
  assert.equal(sanitized.photoURL, '');

  const fallback = sanitizeUserProfileFields({
    displayName: '   ',
    photoURL: `https://example.com/${'x'.repeat(600)}`,
    email: 'kubrick@example.com',
  });
  assert.equal(fallback.displayName, 'kubrick');
  assert.equal(fallback.photoURL.length, MAX_PHOTO_URL_LENGTH);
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

  const overEpisodes = sanitizeTrackerEntryFields({
    personalRating: 9.6,
    watchedDate: '2026-11-28',
    rewatchCount: 2.9,
    episodesWatched: 99999,
    notes: 'Great film',
  });
  assert.equal(overEpisodes.personalRating, 10);
  assert.equal(overEpisodes.watchedDate, '2026-11-28');
  assert.equal(overEpisodes.rewatchCount, 2);
  assert.equal(overEpisodes.episodesWatched, MAX_EPISODES_WATCHED);
  assert.equal(overEpisodes.notes, 'Great film');
});
