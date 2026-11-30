import type { UserEntry } from '../types/media';

export const MAX_UID_LENGTH = 128;
export const MAX_DISPLAY_NAME_LENGTH = 100;
export const MAX_PHOTO_URL_LENGTH = 500;
export const MIN_USERNAME_LENGTH = 3;
export const MAX_USERNAME_LENGTH = 24;
export const MAX_EMAIL_LENGTH = 254;
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_NOTES_LENGTH = 2000;
export const MAX_REWATCH_COUNT = 99;
export const MAX_EPISODES_WATCHED = 2000;

export const UID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const USERNAME_REGEX = /^[a-z0-9][a-z0-9._]{1,22}[a-z0-9]$/;
export const MEDIA_ID_REGEX = /^tt[0-9]{7,10}$/;
export const LEGACY_MEDIA_ID_REGEX = /^(movie|tv)-[0-9]{3}$/;
export const WATCHED_DATE_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
export const BASIC_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface SanitizedUserProfileFields {
  displayName: string;
  photoURL: string;
  username: string;
}

export interface SanitizedTrackerEntryFields {
  watched: boolean;
  watchlist: boolean;
  personalRating: number | null;
  watchedDate: string | null;
  rewatchCount: number;
  episodesWatched: number;
  notes: string;
}

export function isValidUid(uid: unknown): uid is string {
  return (
    typeof uid === 'string' &&
    uid.length >= 1 &&
    uid.length <= MAX_UID_LENGTH &&
    UID_REGEX.test(uid)
  );
}

export function isValidMediaId(mediaId: unknown): mediaId is string {
  return (
    typeof mediaId === 'string' &&
    mediaId.length >= 9 &&
    mediaId.length <= 12 &&
    MEDIA_ID_REGEX.test(mediaId)
  );
}

export function isLegacyMediaId(mediaId: unknown): mediaId is string {
  return (
    typeof mediaId === 'string' &&
    mediaId.length >= 6 &&
    mediaId.length <= 16 &&
    LEGACY_MEDIA_ID_REGEX.test(mediaId)
  );
}

export function isValidCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || value.length !== 10 || !WATCHED_DATE_REGEX.test(value)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = value.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  if (year < 1888 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

export function normalizeUsername(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim().replace(/^@+/, '').toLowerCase();
  return trimmed;
}

export function isValidUsername(username: unknown): username is string {
  return (
    typeof username === 'string' &&
    username.length >= MIN_USERNAME_LENGTH &&
    username.length <= MAX_USERNAME_LENGTH &&
    USERNAME_REGEX.test(username) &&
    !username.includes('..')
  );
}

export function isEmailIdentifier(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return trimmed.length >= 3 && trimmed.length <= MAX_EMAIL_LENGTH && trimmed.includes('@');
}

export function isValidEmailAddress(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim().toLowerCase();
  return (
    trimmed.length >= 3 &&
    trimmed.length <= MAX_EMAIL_LENGTH &&
    BASIC_EMAIL_REGEX.test(trimmed)
  );
}

export function validatePasswordInput(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (password.length > 128) {
    return 'Password must be 128 characters or fewer.';
  }
  return null;
}

export function sanitizeUserProfileFields(input: {
  displayName?: string | null;
  photoURL?: string | null;
  email?: string | null;
  username?: string | null;
}): SanitizedUserProfileFields {
  const normalizedUsername = normalizeUsername(input.username);
  const username = isValidUsername(normalizedUsername) ? normalizedUsername : '';

  const fallbackName =
    username ||
    (typeof input.email === 'string' && input.email.includes('@')
      ? input.email.split('@')[0]
      : 'User');

  const rawName =
    typeof input.displayName === 'string' && input.displayName.trim().length > 0
      ? input.displayName.trim()
      : fallbackName;

  const displayName = rawName.slice(0, MAX_DISPLAY_NAME_LENGTH);

  let photoURL = '';
  if (
    typeof input.photoURL === 'string' &&
    (input.photoURL.startsWith('https://') || input.photoURL.startsWith('http://'))
  ) {
    photoURL = input.photoURL.trim().slice(0, MAX_PHOTO_URL_LENGTH);
  }

  return { displayName, photoURL, username };
}

export function normalizePersonalRating(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  const tenths = Math.round(value * 10);
  if (tenths < 10 || tenths > 100) {
    return null;
  }
  return tenths / 10;
}

export function sanitizeTrackerEntryFields(
  entry: Partial<UserEntry>,
): SanitizedTrackerEntryFields {
  const watched = Boolean(entry.watched);
  const watchlist = Boolean(entry.watchlist);
  const personalRating = normalizePersonalRating(entry.personalRating);

  const watchedDate = isValidCalendarDate(entry.watchedDate) ? entry.watchedDate : null;

  const rawRewatch =
    typeof entry.rewatchCount === 'number' && Number.isFinite(entry.rewatchCount)
      ? Math.floor(entry.rewatchCount)
      : 0;
  const rewatchCount = Math.max(0, Math.min(MAX_REWATCH_COUNT, rawRewatch));

  const rawEpisodes =
    typeof entry.episodesWatched === 'number' &&
    Number.isFinite(entry.episodesWatched)
      ? Math.floor(entry.episodesWatched)
      : 0;
  const episodesWatched = Math.max(
    0,
    Math.min(MAX_EPISODES_WATCHED, rawEpisodes),
  );

  const notes =
    typeof entry.notes === 'string'
      ? entry.notes.slice(0, MAX_NOTES_LENGTH)
      : '';

  return {
    watched,
    watchlist,
    personalRating,
    watchedDate,
    rewatchCount,
    episodesWatched,
    notes,
  };
}
