import type { UserEntry } from '../types/media';

export const MAX_UID_LENGTH = 128;
export const MAX_DISPLAY_NAME_LENGTH = 100;
export const MAX_PHOTO_URL_LENGTH = 500;
export const MAX_NOTES_LENGTH = 2000;
export const MAX_REWATCH_COUNT = 99;
export const MAX_EPISODES_WATCHED = 2000;

export const UID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const MEDIA_ID_REGEX = /^(movie|tv)-[0-9]{3}$/;
export const WATCHED_DATE_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

export interface SanitizedUserProfileFields {
  displayName: string;
  photoURL: string;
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
    mediaId.length >= 6 &&
    mediaId.length <= 16 &&
    MEDIA_ID_REGEX.test(mediaId)
  );
}

export function sanitizeUserProfileFields(input: {
  displayName?: string | null;
  photoURL?: string | null;
  email?: string | null;
}): SanitizedUserProfileFields {
  const fallbackName =
    typeof input.email === 'string' && input.email.includes('@')
      ? input.email.split('@')[0]
      : 'Cinema Member';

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

  return { displayName, photoURL };
}

export function sanitizeTrackerEntryFields(
  entry: Partial<UserEntry>,
): SanitizedTrackerEntryFields {
  const watched = Boolean(entry.watched);
  const watchlist = Boolean(entry.watchlist);

  let personalRating: number | null = null;
  if (
    typeof entry.personalRating === 'number' &&
    Number.isFinite(entry.personalRating)
  ) {
    const rounded = Math.round(entry.personalRating);
    if (rounded >= 1 && rounded <= 10) {
      personalRating = rounded;
    }
  }

  let watchedDate: string | null = null;
  if (
    typeof entry.watchedDate === 'string' &&
    entry.watchedDate.length === 10 &&
    WATCHED_DATE_REGEX.test(entry.watchedDate)
  ) {
    watchedDate = entry.watchedDate;
  }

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
