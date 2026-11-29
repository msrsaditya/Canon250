import { TOP_250_MOVIES } from './movies250';
import { TOP_250_SHOWS } from './shows250';
import type { MediaItem, TrackerState } from '../types/media';

export const CINEMA_IMAGES = {
  moviesSpotlight: new URL(
    '../assets/images/cinema_spotlight_noir_1795874949510.jpg',
    import.meta.url,
  ).href,
  showsSpotlight: new URL(
    '../assets/images/cinema_spotlight_tv_1795874949587.jpg',
    import.meta.url,
  ).href,
  dramaStill: new URL(
    '../assets/images/cinema_still_drama_1795874951227.jpg',
    import.meta.url,
  ).href,
  scifiStill: new URL(
    '../assets/images/cinema_still_scifi_1795874952094.jpg',
    import.meta.url,
  ).href,
} as const;

export const ALL_MEDIA: MediaItem[] = [...TOP_250_MOVIES, ...TOP_250_SHOWS];

export const MEDIA_BY_ID: Record<string, MediaItem> = Object.fromEntries(
  ALL_MEDIA.map((item) => [item.id, item]),
);

export const LEGACY_ID_TO_IMDB_ID: Record<string, string> = Object.fromEntries([
  ...TOP_250_MOVIES.map((item) => [
    `movie-${String(item.rank).padStart(3, '0')}`,
    item.imdbId,
  ]),
  ...TOP_250_SHOWS.map((item) => [
    `tv-${String(item.rank).padStart(3, '0')}`,
    item.imdbId,
  ]),
]);

const CANONICAL_IMDB_ID_REGEX = /^tt[0-9]{7,10}$/;

/**
 * Resolves either a canonical IMDb ID (`tt0111161`) or a legacy rank-coupled key
 * (`movie-001` / `tv-001`) to its canonical immutable IMDb ID.
 */
export function resolveCanonicalMediaId(rawId: string): string | null {
  if (CANONICAL_IMDB_ID_REGEX.test(rawId)) {
    return rawId;
  }
  return LEGACY_ID_TO_IMDB_ID[rawId] ?? null;
}

export function getAllGenres(items: MediaItem[]): string[] {
  const set = new Set<string>();
  for (const item of items) {
    for (const genre of item.genres) {
      set.add(genre);
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function getAllDecades(items: MediaItem[]): number[] {
  const set = new Set<number>();
  for (const item of items) {
    set.add(item.decade);
  }
  return Array.from(set).sort((a, b) => b - a);
}

export function createEmptyTrackerState(): TrackerState {
  return {
    version: 1,
    entries: {},
  };
}
