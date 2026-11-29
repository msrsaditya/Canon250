import { TOP_250_MOVIES } from './movies250';
import { TOP_250_SHOWS } from './shows250';
import type { MediaItem, TrackerState } from '../types/media';

export const CINEMA_IMAGES = {
  moviesSpotlight: '/src/assets/images/cinema_spotlight_noir_1795874949510.jpg',
  showsSpotlight: '/src/assets/images/cinema_spotlight_tv_1795874949587.jpg',
  dramaStill: '/src/assets/images/cinema_still_drama_1795874951227.jpg',
  scifiStill: '/src/assets/images/cinema_still_scifi_1795874952094.jpg',
} as const;

export const ALL_MEDIA: MediaItem[] = [...TOP_250_MOVIES, ...TOP_250_SHOWS];

export const MEDIA_BY_ID: Record<string, MediaItem> = Object.fromEntries(
  ALL_MEDIA.map((item) => [item.id, item]),
);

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
