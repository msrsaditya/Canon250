import type {
  BucketStat,
  FilterOptions,
  InsightsSummary,
  ListSummary,
  MediaItem,
  PickNextCriteria,
  TrackerState,
  UserEntry,
} from '../types/media';
import {
  MAX_EPISODES_WATCHED,
  MAX_NOTES_LENGTH,
  MAX_REWATCH_COUNT,
  isValidCalendarDate,
  isValidMediaId,
  sanitizeTrackerEntryFields,
} from './firestorePayloads';
import { resolveCanonicalMediaId } from '../data/catalog';

export { MAX_EPISODES_WATCHED, MAX_NOTES_LENGTH, MAX_REWATCH_COUNT };

export const STORAGE_KEY = 'canon250.tracker.v2';

export function createEmptyEntry(nowIso = new Date().toISOString()): UserEntry {
  return {
    watched: false,
    watchlist: false,
    personalRating: null,
    watchedDate: null,
    rewatchCount: 0,
    episodesWatched: 0,
    notes: '',
    updatedAt: nowIso,
  };
}

export function getEntry(state: TrackerState, id: string): UserEntry {
  return state.entries[id] ?? createEmptyEntry('');
}

export function hasEntryActivity(entry: UserEntry): boolean {
  return (
    entry.watched ||
    entry.watchlist ||
    entry.personalRating !== null ||
    entry.watchedDate !== null ||
    entry.rewatchCount > 0 ||
    entry.episodesWatched > 0 ||
    entry.notes.trim().length > 0
  );
}

export function todayDateString(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function toggleWatched(
  state: TrackerState,
  item: MediaItem,
  now = new Date(),
): TrackerState {
  const prev = state.entries[item.id] ?? createEmptyEntry(now.toISOString());
  const nextWatched = !prev.watched;
  const clearingSingleWatch = !nextWatched && prev.rewatchCount <= 1;

  const nextEntry: UserEntry = {
    ...prev,
    watched: nextWatched,
    // Marking watched automatically removes it from the "to watch" queue
    watchlist: nextWatched ? false : prev.watchlist,
    watchedDate: nextWatched
      ? prev.watchedDate ?? todayDateString(now)
      : clearingSingleWatch
        ? null
        : prev.watchedDate,
    rewatchCount: nextWatched
      ? Math.max(1, prev.rewatchCount)
      : clearingSingleWatch
        ? 0
        : prev.rewatchCount,
    episodesWatched: prev.episodesWatched,
    updatedAt: now.toISOString(),
  };

  return {
    ...state,
    entries: {
      ...state.entries,
      [item.id]: nextEntry,
    },
  };
}

/**
 * Logs a completed rewatch for an already-watched title queued in the watchlist:
 * increments rewatchCount (capped at MAX_REWATCH_COUNT), updates watchedDate,
 * keeps watched=true, and removes it from the watchlist queue.
 */
export function logRewatch(
  state: TrackerState,
  item: MediaItem,
  now = new Date(),
): TrackerState {
  const prev = state.entries[item.id] ?? createEmptyEntry(now.toISOString());
  const nextEntry: UserEntry = {
    ...prev,
    watched: true,
    watchlist: false,
    watchedDate: todayDateString(now),
    rewatchCount: Math.min(MAX_REWATCH_COUNT, Math.max(1, prev.rewatchCount) + 1),
    updatedAt: now.toISOString(),
  };

  return {
    ...state,
    entries: {
      ...state.entries,
      [item.id]: nextEntry,
    },
  };
}

export function toggleWatchlist(
  state: TrackerState,
  item: MediaItem,
  now = new Date(),
): TrackerState {
  const prev = state.entries[item.id] ?? createEmptyEntry(now.toISOString());
  const nextWatchlist = !prev.watchlist;
  const nextEntry: UserEntry = {
    ...prev,
    watchlist: nextWatchlist,
    updatedAt: now.toISOString(),
  };

  return {
    ...state,
    entries: {
      ...state.entries,
      [item.id]: nextEntry,
    },
  };
}

export function setPersonalRating(
  state: TrackerState,
  id: string,
  rating: number | null,
  now = new Date(),
): TrackerState {
  const clamped =
    rating === null ? null : Math.max(1, Math.min(10, Math.round(rating)));
  const prev = state.entries[id] ?? createEmptyEntry(now.toISOString());
  const autoMarkWatched = clamped !== null && !prev.watched;
  const nextEntry: UserEntry = {
    ...prev,
    personalRating: clamped,
    watched: autoMarkWatched ? true : prev.watched,
    watchlist: autoMarkWatched ? false : prev.watchlist,
    watchedDate: autoMarkWatched
      ? prev.watchedDate ?? todayDateString(now)
      : prev.watchedDate,
    rewatchCount: autoMarkWatched
      ? Math.max(1, prev.rewatchCount)
      : prev.rewatchCount,
    updatedAt: now.toISOString(),
  };

  return {
    ...state,
    entries: {
      ...state.entries,
      [id]: nextEntry,
    },
  };
}

export function updateEntryDetails(
  state: TrackerState,
  item: MediaItem,
  patch: Partial<
    Pick<
      UserEntry,
      'notes' | 'watchedDate' | 'rewatchCount' | 'episodesWatched' | 'personalRating' | 'watched' | 'watchlist'
    >
  >,
  now = new Date(),
): TrackerState {
  const prev = state.entries[item.id] ?? createEmptyEntry(now.toISOString());
  const nextEpisodes =
    patch.episodesWatched !== undefined
      ? Math.max(0, Math.min(MAX_EPISODES_WATCHED, Math.floor(patch.episodesWatched)))
      : prev.episodesWatched;

  const hasValidPatchDate =
    typeof patch.watchedDate === 'string' && isValidCalendarDate(patch.watchedDate);
  const resolvedPatchDate =
    patch.watchedDate === undefined
      ? prev.watchedDate
      : patch.watchedDate === null || patch.watchedDate === ''
        ? null
        : hasValidPatchDate
          ? patch.watchedDate
          : prev.watchedDate;

  const settingWatchDate =
    patch.watched === undefined && hasValidPatchDate && !prev.watched;

  const clampedPatchRewatch =
    patch.rewatchCount !== undefined
      ? Math.max(0, Math.min(MAX_REWATCH_COUNT, Math.floor(patch.rewatchCount)))
      : undefined;

  const increasingRewatchFromZero =
    patch.watched === undefined &&
    clampedPatchRewatch !== undefined &&
    clampedPatchRewatch > 0 &&
    !prev.watched;

  const clearingRewatchToZero =
    patch.watched === undefined &&
    clampedPatchRewatch !== undefined &&
    clampedPatchRewatch === 0 &&
    prev.watched;

  const nextWatched =
    patch.watched !== undefined
      ? patch.watched
      : clearingRewatchToZero
        ? false
        : settingWatchDate || increasingRewatchFromZero
          ? true
          : prev.watched;

  const nextWatchlist =
    patch.watchlist !== undefined
      ? patch.watchlist
      : settingWatchDate || increasingRewatchFromZero
        ? false
        : prev.watchlist;

  const nextWatchedDate =
    patch.watchedDate !== undefined
      ? resolvedPatchDate
      : clearingRewatchToZero
        ? null
        : increasingRewatchFromZero
          ? prev.watchedDate ?? todayDateString(now)
          : prev.watchedDate;

  const nextRewatch =
    clampedPatchRewatch !== undefined
      ? clampedPatchRewatch
      : settingWatchDate
        ? Math.max(1, prev.rewatchCount)
        : prev.rewatchCount;

  const nextNotes =
    patch.notes !== undefined
      ? patch.notes.slice(0, MAX_NOTES_LENGTH)
      : prev.notes;

  const nextEntry: UserEntry = {
    ...prev,
    ...patch,
    watched: nextWatched,
    watchlist: nextWatchlist,
    watchedDate: nextWatchedDate,
    rewatchCount: nextRewatch,
    episodesWatched: nextEpisodes,
    notes: nextNotes,
    updatedAt: now.toISOString(),
  };

  return {
    ...state,
    entries: {
      ...state.entries,
      [item.id]: nextEntry,
    },
  };
}

function parseIsoMillis(iso: string | undefined): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

function entriesEqual(a: UserEntry, b: UserEntry): boolean {
  return (
    a.watched === b.watched &&
    a.watchlist === b.watchlist &&
    a.personalRating === b.personalRating &&
    a.watchedDate === b.watchedDate &&
    a.rewatchCount === b.rewatchCount &&
    a.episodesWatched === b.episodesWatched &&
    a.notes === b.notes
  );
}

/**
 * Merges locally tracked entries into cloud entries with field-level preservation:
 * never wipes non-empty cloud notes, ratings, or dates when local only toggled a flag,
 * takes the max of numeric progress counters, and resolves conflicting non-empty fields
 * using the newer updatedAt timestamp.
 */
export function mergeTrackerStates(
  localState: TrackerState,
  cloudState: TrackerState,
): {
  mergedEntries: Record<string, UserEntry>;
  entriesToUpload: Record<string, UserEntry>;
  mergedCount: number;
} {
  const mergedEntries: Record<string, UserEntry> = { ...cloudState.entries };
  const entriesToUpload: Record<string, UserEntry> = {};

  for (const [rawId, localEntry] of Object.entries(localState.entries)) {
    const mediaId = resolveCanonicalMediaId(rawId);
    if (!mediaId || !isValidMediaId(mediaId) || !hasEntryActivity(localEntry)) continue;

    const cloudEntry = cloudState.entries[mediaId];
    if (!cloudEntry || !hasEntryActivity(cloudEntry)) {
      mergedEntries[mediaId] = localEntry;
      entriesToUpload[mediaId] = localEntry;
      continue;
    }

    const localTs = parseIsoMillis(localEntry.updatedAt);
    const cloudTs = parseIsoMillis(cloudEntry.updatedAt);
    const localIsNewer = localTs > cloudTs;

    const watched = localEntry.watched || cloudEntry.watched;
    const watchlist =
      localEntry.watched && !cloudEntry.watched
        ? localEntry.watchlist
        : !localEntry.watched && cloudEntry.watched
          ? cloudEntry.watchlist
          : localEntry.watchlist || cloudEntry.watchlist;

    const personalRating =
      localEntry.personalRating !== null && cloudEntry.personalRating !== null
        ? localIsNewer
          ? localEntry.personalRating
          : cloudEntry.personalRating
        : (localEntry.personalRating ?? cloudEntry.personalRating);

    const watchedDate =
      localEntry.watchedDate !== null && cloudEntry.watchedDate !== null
        ? localIsNewer
          ? localEntry.watchedDate
          : cloudEntry.watchedDate
        : (localEntry.watchedDate ?? cloudEntry.watchedDate);

    const rewatchCount = Math.max(localEntry.rewatchCount, cloudEntry.rewatchCount);
    const episodesWatched = Math.max(
      localEntry.episodesWatched,
      cloudEntry.episodesWatched,
    );

    const localNotesTrimmed = localEntry.notes.trim();
    const cloudNotesTrimmed = cloudEntry.notes.trim();
    const notes =
      localNotesTrimmed && cloudNotesTrimmed
        ? localIsNewer
          ? localEntry.notes
          : cloudEntry.notes
        : localNotesTrimmed
          ? localEntry.notes
          : cloudEntry.notes;

    const merged: UserEntry = {
      watched,
      watchlist,
      personalRating,
      watchedDate,
      rewatchCount,
      episodesWatched,
      notes,
      updatedAt: localIsNewer ? localEntry.updatedAt : cloudEntry.updatedAt,
    };

    if (!entriesEqual(merged, cloudEntry)) {
      mergedEntries[mediaId] = merged;
      entriesToUpload[mediaId] = merged;
    }
  }

  return {
    mergedEntries,
    entriesToUpload,
    mergedCount: Object.keys(entriesToUpload).length,
  };
}

export function filterAndSortItems(
  items: MediaItem[],
  state: TrackerState,
  options: FilterOptions,
): MediaItem[] {
  const normalizedQuery = options.query.trim().toLowerCase();

  const filtered = items.filter((item) => {
    const entry = state.entries[item.id];
    const isWatched = Boolean(entry?.watched);
    const isWatchlist = Boolean(entry?.watchlist);

    if (options.status === 'watched' && !isWatched) return false;
    if (options.status === 'unwatched' && isWatched) return false;
    if (options.status === 'watchlist' && !isWatchlist) return false;

    if (options.genre && options.genre !== 'all' && !item.genres.includes(options.genre)) {
      return false;
    }

    if (options.decade && options.decade !== 'all' && String(item.decade) !== options.decade) {
      return false;
    }

    if (normalizedQuery) {
      const rankStr = `#${item.rank}`;
      const matchTitle = item.title.toLowerCase().includes(normalizedQuery);
      const matchOriginalTitle = item.originalTitle.toLowerCase().includes(normalizedQuery);
      const matchCreator = item.creator.toLowerCase().includes(normalizedQuery);
      const matchWriters = item.writers.some((w) => w.toLowerCase().includes(normalizedQuery));
      const matchStars = item.stars.some((s) => s.toLowerCase().includes(normalizedQuery));
      // Require 4+ chars before substring-matching years so short numeric queries like "1" match rank #1 instead of every 19xx title
      const matchYears =
        normalizedQuery.length >= 4 && item.years.toLowerCase().includes(normalizedQuery);
      const matchGenre = item.genres.some((g) => g.toLowerCase().includes(normalizedQuery));
      const matchCountry = item.countries.some((c) => c.toLowerCase().includes(normalizedQuery));
      const matchLanguage = item.languages.some((l) => l.toLowerCase().includes(normalizedQuery));
      const matchImdbId = item.imdbId.toLowerCase() === normalizedQuery;
      const matchRank = rankStr === normalizedQuery || String(item.rank) === normalizedQuery;
      if (
        !matchTitle &&
        !matchOriginalTitle &&
        !matchCreator &&
        !matchWriters &&
        !matchStars &&
        !matchYears &&
        !matchGenre &&
        !matchCountry &&
        !matchLanguage &&
        !matchImdbId &&
        !matchRank
      ) {
        return false;
      }
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    switch (options.sort) {
      case 'rank-asc':
        return a.rank - b.rank;
      case 'rating-desc':
        return b.imdbRating - a.imdbRating || a.rank - b.rank;
      case 'year-desc':
        return b.year - a.year || a.rank - b.rank;
      case 'year-asc':
        return a.year - b.year || a.rank - b.rank;
      case 'title-asc':
        return a.title.localeCompare(b.title);
      case 'runtime-asc': {
        const aMins = a.runtimeMins ?? Number.POSITIVE_INFINITY;
        const bMins = b.runtimeMins ?? Number.POSITIVE_INFINITY;
        return aMins - bMins || a.rank - b.rank;
      }
      case 'my-rating-desc': {
        const aRating = state.entries[a.id]?.personalRating ?? -1;
        const bRating = state.entries[b.id]?.personalRating ?? -1;
        return bRating - aRating || a.rank - b.rank;
      }
      default:
        return a.rank - b.rank;
    }
  });
}

export function computeListSummary(items: MediaItem[], state: TrackerState): ListSummary {
  const total = items.length;
  let watched = 0;
  let watchlist = 0;
  let totalMinutesWatched = 0;
  let episodesLogged = 0;
  let ratedCount = 0;
  let personalSum = 0;
  let imdbSumOfRated = 0;

  for (const item of items) {
    const entry = state.entries[item.id];
    const unitMins = item.runtimeMins ?? 0;

    if (entry?.watched) {
      watched += 1;
      if (item.type === 'movie') {
        totalMinutesWatched += unitMins;
      }
    }

    if (item.type === 'tv' && entry && entry.episodesWatched > 0) {
      episodesLogged += entry.episodesWatched;
      totalMinutesWatched += entry.episodesWatched * unitMins;
    }

    if (entry?.watchlist) {
      watchlist += 1;
    }

    if (entry?.personalRating !== null && entry?.personalRating !== undefined) {
      ratedCount += 1;
      personalSum += entry.personalRating;
      imdbSumOfRated += item.imdbRating;
    }
  }

  const personalAvgRating = ratedCount > 0 ? Number((personalSum / ratedCount).toFixed(2)) : null;
  const imdbAvgOfRated = ratedCount > 0 ? Number((imdbSumOfRated / ratedCount).toFixed(2)) : null;
  const ratingDelta =
    personalAvgRating !== null && imdbAvgOfRated !== null
      ? Number((personalAvgRating - imdbAvgOfRated).toFixed(2))
      : null;

  return {
    total,
    watched,
    watchlist,
    unwatched: Math.max(0, total - watched),
    percentage: total > 0 ? Number(((watched / total) * 100).toFixed(1)) : 0,
    totalMinutesWatched,
    episodesLogged,
    ratedCount,
    personalAvgRating,
    imdbAvgOfRated,
    ratingDelta,
  };
}

export function computeInsights(
  movies: MediaItem[],
  shows: MediaItem[],
  state: TrackerState,
): InsightsSummary {
  const combinedItems = [...movies, ...shows];
  const moviesSummary = computeListSummary(movies, state);
  const showsSummary = computeListSummary(shows, state);
  const combinedSummary = computeListSummary(combinedItems, state);

  const decadeMap = new Map<number, { watched: number; total: number }>();
  const genreMap = new Map<string, { watched: number; total: number }>();
  const ratingCounts = new Map<number, number>();
  for (let s = 1; s <= 10; s++) ratingCounts.set(s, 0);

  const favorites: Array<{ item: MediaItem; entry: UserEntry }> = [];

  for (const item of combinedItems) {
    const entry = state.entries[item.id];
    const isWatched = Boolean(entry?.watched);

    const dBucket = decadeMap.get(item.decade) ?? { watched: 0, total: 0 };
    dBucket.total += 1;
    if (isWatched) dBucket.watched += 1;
    decadeMap.set(item.decade, dBucket);

    for (const genre of item.genres) {
      const gBucket = genreMap.get(genre) ?? { watched: 0, total: 0 };
      gBucket.total += 1;
      if (isWatched) gBucket.watched += 1;
      genreMap.set(genre, gBucket);
    }

    if (entry?.personalRating) {
      ratingCounts.set(entry.personalRating, (ratingCounts.get(entry.personalRating) ?? 0) + 1);
      favorites.push({ item, entry });
    }
  }

  const decades: BucketStat[] = Array.from(decadeMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([decade, counts]) => ({
      label: `${decade}s`,
      watched: counts.watched,
      total: counts.total,
      percentage: counts.total > 0 ? Number(((counts.watched / counts.total) * 100).toFixed(1)) : 0,
    }));

  const genres: BucketStat[] = Array.from(genreMap.entries())
    .sort((a, b) => b[1].watched - a[1].watched || b[1].total - a[1].total)
    .slice(0, 12)
    .map(([genre, counts]) => ({
      label: genre,
      watched: counts.watched,
      total: counts.total,
      percentage: counts.total > 0 ? Number(((counts.watched / counts.total) * 100).toFixed(1)) : 0,
    }));

  const ratingDistribution = Array.from(ratingCounts.entries())
    .sort((a, b) => b[0] - a[0])
    .map(([score, count]) => ({ score, count }));

  const topFavorites = favorites
    .sort(
      (a, b) =>
        (b.entry.personalRating ?? 0) - (a.entry.personalRating ?? 0) ||
        a.item.rank - b.item.rank,
    )
    .slice(0, 8);

  return {
    movies: moviesSummary,
    shows: showsSummary,
    combined: combinedSummary,
    decades,
    genres,
    ratingDistribution,
    topFavorites,
  };
}

export function getNextUnwatchedSpotlight(
  items: MediaItem[],
  state: TrackerState,
): MediaItem | null {
  for (const item of items) {
    if (!state.entries[item.id]?.watched) {
      return item;
    }
  }
  return items[0] ?? null;
}

export function pickNextCandidates(
  allItems: MediaItem[],
  state: TrackerState,
  criteria: PickNextCriteria,
): MediaItem[] {
  return allItems.filter((item) => {
    if (state.entries[item.id]?.watched) return false;
    if (criteria.type !== 'either' && item.type !== criteria.type) return false;
    if (criteria.genre !== 'all' && !item.genres.includes(criteria.genre)) return false;
    if (criteria.decade !== 'all' && String(item.decade) !== criteria.decade) return false;
    if (
      criteria.maxRuntimeMins !== null &&
      (item.runtimeMins === null || item.runtimeMins > criteria.maxRuntimeMins)
    ) {
      return false;
    }
    return true;
  });
}

export function selectRandomCandidate(
  candidates: MediaItem[],
  excludeId?: string | null,
  rng: () => number = Math.random,
): MediaItem | null {
  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];
  const pool = excludeId ? candidates.filter((c) => c.id !== excludeId) : candidates;
  const effectivePool = pool.length > 0 ? pool : candidates;
  const idx = Math.floor(rng() * effectivePool.length);
  return effectivePool[idx] ?? effectivePool[0];
}

export function serializeTrackerState(state: TrackerState): string {
  return JSON.stringify(state, null, 2);
}

export function parseImportedTrackerState(rawJson: string): {
  state: TrackerState | null;
  error: string | null;
} {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { state: null, error: 'Backup file must be a JSON object.' };
    }

    const obj = parsed as Record<string, unknown>;
    if (!obj.entries || typeof obj.entries !== 'object' || Array.isArray(obj.entries)) {
      return { state: null, error: 'Backup file is missing a valid "entries" map.' };
    }

    const entriesObj = obj.entries as Record<string, unknown>;
    const sanitizedEntries: Record<string, UserEntry> = {};

    for (const [rawId, rawEntry] of Object.entries(entriesObj)) {
      const canonicalId = resolveCanonicalMediaId(rawId);
      if (!canonicalId || !isValidMediaId(canonicalId)) continue;
      if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) continue;
      const e = rawEntry as Record<string, unknown>;
      const sanitized = sanitizeTrackerEntryFields({
        watched: Boolean(e.watched),
        watchlist: Boolean(e.watchlist),
        personalRating: typeof e.personalRating === 'number' ? e.personalRating : null,
        watchedDate: typeof e.watchedDate === 'string' ? e.watchedDate : null,
        rewatchCount: typeof e.rewatchCount === 'number' ? e.rewatchCount : 0,
        episodesWatched: typeof e.episodesWatched === 'number' ? e.episodesWatched : 0,
        notes: typeof e.notes === 'string' ? e.notes : '',
      });

      const candidate: UserEntry = {
        ...sanitized,
        updatedAt: typeof e.updatedAt === 'string' ? e.updatedAt : new Date().toISOString(),
      };

      const existing = sanitizedEntries[canonicalId];
      if (!existing || parseIsoMillis(candidate.updatedAt) >= parseIsoMillis(existing.updatedAt)) {
        sanitizedEntries[canonicalId] = candidate;
      }
    }

    return {
      state: {
        version: 1,
        entries: sanitizedEntries,
      },
      error: null,
    };
  } catch {
    return { state: null, error: 'Could not parse JSON. Check that the file is valid JSON.' };
  }
}

export function formatRank(rank: number): string {
  return `#${rank}`;
}

export function formatRuntime(mins: number | null): string {
  if (mins === null) return '—';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatItemRuntime(item: MediaItem): string {
  if (item.runtimeMins === null) return '—';
  if (item.type === 'movie') return formatRuntime(item.runtimeMins);
  return `${item.runtimeMins}m/ep`;
}

export function formatVotes(votes: number): string {
  return votes.toLocaleString('en-US');
}

export function formatTotalHours(totalMins: number): string {
  if (totalMins < 60) return `${totalMins}m`;
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours >= 100) return `${hours.toLocaleString()}h`;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

export function formatYearSpan(item: MediaItem): string {
  return item.years;
}
