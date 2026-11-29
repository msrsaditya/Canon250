import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { TOP_250_MOVIES } from '../data/movies250';
import { TOP_250_SHOWS } from '../data/shows250';
import { ALL_MEDIA, createEmptyTrackerState } from '../data/catalog';
import {
  MAX_NOTES_LENGTH,
  MAX_REWATCH_COUNT,
  computeInsights,
  computeListSummary,
  filterAndSortItems,
  formatItemRuntime,
  formatRank,
  formatRuntime,
  formatYearSpan,
  hasEntryActivity,
  logRewatch,
  mergeTrackerStates,
  parseImportedTrackerState,
  pickNextCandidates,
  selectRandomCandidate,
  serializeTrackerState,
  setPersonalRating,
  toggleWatched,
  toggleWatchlist,
  updateEntryDetails,
} from './trackerLogic';
import {
  getImageUrlMap,
  getMediaImages,
  getResizedImdbImageUrl,
  parseImagesCsv,
} from './imageTable';
import type { TrackerState } from '../types/media';

function parseCSV(text: string): Array<Record<string, string>> {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      // ignore CR
    } else if (ch === '\n') {
      row.push(field);
      field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    if (row.length > 1 || row[0] !== '') rows.push(row);
  }

  const headers = rows[0].map((h, idx) => (idx === 0 ? h.replace(/^\uFEFF/, '') : h));
  return rows.slice(1).map((r) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = r[idx] ?? '';
    });
    return obj;
  });
}

function splitSemi(val: string): string[] {
  const trimmed = val.trim();
  if (!trimmed) return [];
  return trimmed.split('; ').map((s) => s.trim()).filter(Boolean);
}

function optionalInt(val: string): number | null {
  const trimmed = val.trim();
  return trimmed ? Number(trimmed) : null;
}

function optionalStr(val: string): string | null {
  const trimmed = val.trim();
  return trimmed ? trimmed : null;
}

test('100% exact field-by-field parity with authoritative IMDb Top 250 Movies CSV', () => {
  const csvPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/imdb_top250_movies_ed94f90b.csv',
  );
  const rows = parseCSV(fs.readFileSync(csvPath, 'utf8'));
  assert.equal(rows.length, 250);
  assert.equal(TOP_250_MOVIES.length, 250);

  const seenImdbIds = new Set<string>();
  rows.forEach((r, i) => {
    const item = TOP_250_MOVIES[i];
    assert.equal(item.id, r.imdb_id);
    assert.equal(item.type, 'movie');
    assert.equal(item.rank, Number(r.rank));
    assert.equal(item.title, r.title);
    assert.equal(item.originalTitle, r.original_title);
    assert.equal(item.year, Number(r.year));
    assert.equal(item.years, r.year);
    assert.equal(item.imdbRating, Number(r.rating));
    assert.equal(item.votes, Number(r.votes));
    assert.equal(item.imdbId, r.imdb_id);
    assert.ok(!seenImdbIds.has(item.imdbId), `Duplicate movie IMDb ID ${item.imdbId}`);
    seenImdbIds.add(item.imdbId);
    assert.deepEqual(item.directors, splitSemi(r.directors));
    assert.deepEqual(item.writers, splitSemi(r.writers));
    assert.deepEqual(item.stars, splitSemi(r.stars));
    assert.deepEqual(item.genres, splitSemi(r.genres));
    assert.equal(item.runtimeMins, optionalInt(r.runtime_minutes));
    assert.equal(item.certificate, optionalStr(r.certificate));
    assert.deepEqual(item.countries, splitSemi(r.countries));
    assert.deepEqual(item.languages, splitSemi(r.languages));
    assert.equal(item.releaseDate, optionalStr(r.release_date));
    assert.equal(item.metascore, optionalInt(r.metascore));
    assert.equal(item.awardsWins, optionalInt(r.prestigious_awards_wins));
    assert.equal(item.awardsNominations, optionalInt(r.prestigious_awards_nominations));
    assert.equal(item.synopsis, r.plot);
  });
});

test('100% exact field-by-field parity with authoritative IMDb Top 250 TV Shows CSV', () => {
  const csvPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/imdb_top250_tv_7d304381.csv',
  );
  const rows = parseCSV(fs.readFileSync(csvPath, 'utf8'));
  assert.equal(rows.length, 250);
  assert.equal(TOP_250_SHOWS.length, 250);

  const seenImdbIds = new Set<string>();
  rows.forEach((r, i) => {
    const item = TOP_250_SHOWS[i];
    assert.equal(item.id, r.imdb_id);
    assert.equal(item.type, 'tv');
    assert.equal(item.rank, Number(r.rank));
    assert.equal(item.title, r.title);
    assert.equal(item.originalTitle, r.original_title);
    assert.equal(item.years, r.years);
    assert.equal(item.year, Number(r.years.slice(0, 4)));
    assert.equal(item.showType, r.type);
    assert.equal(item.imdbRating, Number(r.rating));
    assert.equal(item.votes, Number(r.votes));
    assert.equal(item.imdbId, r.imdb_id);
    assert.ok(!seenImdbIds.has(item.imdbId), `Duplicate TV IMDb ID ${item.imdbId}`);
    seenImdbIds.add(item.imdbId);
    assert.deepEqual(item.directors, splitSemi(r.episode_directors));
    assert.deepEqual(item.writers, splitSemi(r.writers));
    assert.deepEqual(item.stars, splitSemi(r.stars));
    assert.deepEqual(item.genres, splitSemi(r.genres));
    assert.equal(item.runtimeMins, optionalInt(r.runtime_minutes_per_episode));
    assert.equal(item.certificate, optionalStr(r.certificate));
    assert.deepEqual(item.countries, splitSemi(r.countries));
    assert.deepEqual(item.languages, splitSemi(r.languages));
    assert.equal(item.releaseDate, optionalStr(r.release_date));
    assert.equal(item.metascore, null);
    assert.equal(item.awardsWins, optionalInt(r.prestigious_awards_wins));
    assert.equal(item.awardsNominations, optionalInt(r.prestigious_awards_nominations));
    assert.equal(item.synopsis, r.plot);
  });
});

test('toggleWatched clears watchlist and sets watchedDate without fabricating episode counts', () => {
  const empty: TrackerState = { version: 1, entries: {} };
  const chernobyl = TOP_250_SHOWS.find((s) => s.title === 'Chernobyl')!;
  const fixedNow = new Date('2026-11-28T12:00:00.000Z');

  const queued = toggleWatchlist(empty, chernobyl, fixedNow);
  assert.equal(queued.entries[chernobyl.id].watchlist, true);
  assert.equal(queued.entries[chernobyl.id].watched, false);

  const watched = toggleWatched(queued, chernobyl, fixedNow);
  assert.equal(watched.entries[chernobyl.id].watched, true);
  assert.equal(watched.entries[chernobyl.id].watchlist, false);
  assert.equal(watched.entries[chernobyl.id].watchedDate, '2026-11-28');
  assert.equal(watched.entries[chernobyl.id].episodesWatched, 0);
});

test('updating TV episodesWatched logs episode count cleanly and clamps within bounds', () => {
  const empty: TrackerState = { version: 1, entries: {} };
  const breakingBad = TOP_250_SHOWS[0];
  const fixedNow = new Date('2026-11-28T12:00:00.000Z');

  const partial = updateEntryDetails(empty, breakingBad, { episodesWatched: 12 }, fixedNow);
  assert.equal(partial.entries[breakingBad.id].episodesWatched, 12);
  assert.equal(partial.entries[breakingBad.id].watched, false);

  const clampedHigh = updateEntryDetails(partial, breakingBad, { episodesWatched: 9999 }, fixedNow);
  assert.equal(clampedHigh.entries[breakingBad.id].episodesWatched, 2000);
});

test('default tracker state starts completely empty with zero progress', () => {
  const empty = createEmptyTrackerState();
  assert.equal(Object.keys(empty.entries).length, 0);
  const summary = computeListSummary(ALL_MEDIA, empty);
  assert.equal(summary.watched, 0);
  assert.equal(summary.watchlist, 0);
  assert.equal(summary.unwatched, 500);
  assert.equal(summary.percentage, 0);
});

test('filterAndSortItems supports query across CSV metadata, status, genre, decade, and nullable runtime sort', () => {
  let state = createEmptyTrackerState();
  state = toggleWatched(state, TOP_250_MOVIES[0]);
  state = toggleWatched(state, TOP_250_MOVIES[1]);

  const searchByTitle = filterAndSortItems(TOP_250_MOVIES, state, {
    query: 'Inception',
    status: 'all',
    genre: 'all',
    decade: 'all',
    sort: 'rank-asc',
  });
  assert.equal(searchByTitle.length, 1);
  assert.equal(searchByTitle[0].title, 'Inception');

  const searchByImdbId = filterAndSortItems(TOP_250_SHOWS, state, {
    query: 'tt0903747',
    status: 'all',
    genre: 'all',
    decade: 'all',
    sort: 'rank-asc',
  });
  assert.equal(searchByImdbId.length, 1);
  assert.equal(searchByImdbId[0].title, 'Breaking Bad');

  const watchedOnly = filterAndSortItems(TOP_250_MOVIES, state, {
    query: '',
    status: 'watched',
    genre: 'all',
    decade: 'all',
    sort: 'rank-asc',
  });
  assert.equal(watchedOnly.length, 2);
  assert.equal(watchedOnly[0].rank, 1);

  const tvShortest = filterAndSortItems(TOP_250_SHOWS, state, {
    query: '',
    status: 'all',
    genre: 'all',
    decade: 'all',
    sort: 'runtime-asc',
  });
  // Unlisted TV runtimes (null) must sort last
  assert.equal(tvShortest[tvShortest.length - 1].runtimeMins, null);
  assert.ok(tvShortest[0].runtimeMins !== null);

  // Short numeric query "1" must match rank #1 / titles with "1", NOT every 19xx film
  const searchShortNum = filterAndSortItems(TOP_250_MOVIES, state, {
    query: '1',
    status: 'all',
    genre: 'all',
    decade: 'all',
    sort: 'rank-asc',
  });
  assert.ok(searchShortNum.length < 25, `Expected short numeric query "1" to stay focused, got ${searchShortNum.length}`);
  assert.equal(searchShortNum[0].rank, 1);

  // 4-digit year query "1994" still matches 1994 titles
  const searchYear = filterAndSortItems(TOP_250_MOVIES, state, {
    query: '1994',
    status: 'all',
    genre: 'all',
    decade: 'all',
    sort: 'rank-asc',
  });
  assert.ok(searchYear.some((m) => m.title === 'The Shawshank Redemption'));
});

test('computeListSummary and computeInsights calculate accurate percentages and taste delta', () => {
  let state: TrackerState = { version: 1, entries: {} };
  const shawshank = TOP_250_MOVIES[0]; // 9.3
  const godfather = TOP_250_MOVIES[1]; // 9.2

  state = toggleWatched(state, shawshank);
  state = setPersonalRating(state, shawshank.id, 10);
  state = toggleWatchlist(state, godfather);

  const summary = computeListSummary(TOP_250_MOVIES, state);
  assert.equal(summary.watched, 1);
  assert.equal(summary.watchlist, 1);
  assert.equal(summary.unwatched, 249);
  assert.equal(summary.percentage, 0.4);
  assert.equal(summary.totalMinutesWatched, shawshank.runtimeMins);
  assert.equal(summary.personalAvgRating, 10);
  assert.equal(summary.imdbAvgOfRated, 9.3);
  assert.equal(summary.ratingDelta, 0.7);

  const insights = computeInsights(TOP_250_MOVIES, TOP_250_SHOWS, state);
  assert.equal(insights.combined.total, 500);
  assert.equal(insights.combined.watched, 1);
  assert.equal(insights.topFavorites.length, 1);
  assert.equal(insights.topFavorites[0].item.id, shawshank.id);

  // TV watch time is computed strictly from logged episodes (no fabricated 1-episode fallback)
  const breakingBad = TOP_250_SHOWS[0];
  let tvState = toggleWatched(createEmptyTrackerState(), breakingBad);
  const tvZeroEps = computeListSummary(TOP_250_SHOWS, tvState);
  assert.equal(tvZeroEps.watched, 1);
  assert.equal(tvZeroEps.episodesLogged, 0);
  assert.equal(tvZeroEps.totalMinutesWatched, 0);

  tvState = updateEntryDetails(tvState, breakingBad, { episodesWatched: 10 });
  const tvTenEps = computeListSummary(TOP_250_SHOWS, tvState);
  assert.equal(tvTenEps.episodesLogged, 10);
  assert.equal(tvTenEps.totalMinutesWatched, 10 * (breakingBad.runtimeMins ?? 0));
});

test('pickNextCandidates excludes watched titles and respects criteria', () => {
  const state = toggleWatched(createEmptyTrackerState(), TOP_250_MOVIES[0]);
  const candidates = pickNextCandidates(ALL_MEDIA, state, {
    type: 'movie',
    genre: 'Sci-Fi',
    decade: 'all',
    maxRuntimeMins: 140,
  });

  assert.ok(candidates.length > 0);
  assert.ok(candidates.every((c) => c.type === 'movie'));
  assert.ok(candidates.every((c) => !state.entries[c.id]?.watched));
  assert.ok(candidates.every((c) => c.runtimeMins !== null && c.runtimeMins <= 140));

  const first = selectRandomCandidate(candidates, null, () => 0);
  const second = selectRandomCandidate(candidates, first?.id, () => 0);
  assert.ok(first);
  if (candidates.length > 1) {
    assert.notEqual(first.id, second?.id);
  }
});

test('JSON backup round-trip, legacy key migration, and malformed input rejection', () => {
  let state = createEmptyTrackerState();
  state = toggleWatched(state, TOP_250_MOVIES[0]);
  state = setPersonalRating(state, TOP_250_MOVIES[0].id, 10);
  const json = serializeTrackerState(state);
  const parsed = parseImportedTrackerState(json);
  assert.equal(parsed.error, null);
  assert.ok(parsed.state);
  assert.equal(parsed.state.entries[TOP_250_MOVIES[0].imdbId].personalRating, 10);

  // Legacy rank-coupled backup keys migrate seamlessly to immutable IMDb IDs
  const legacyBackup = JSON.stringify({
    version: 1,
    entries: {
      'movie-001': {
        watched: true,
        watchlist: false,
        personalRating: 9,
        watchedDate: '2026-10-01',
        rewatchCount: 2,
        episodesWatched: 0,
        notes: 'Timeless classic',
        updatedAt: '2026-10-01T00:00:00.000Z',
      },
      'tv-001': {
        watched: false,
        watchlist: true,
        personalRating: null,
        watchedDate: null,
        rewatchCount: 0,
        episodesWatched: 5,
        notes: '',
        updatedAt: '2026-10-01T00:00:00.000Z',
      },
    },
  });
  const migrated = parseImportedTrackerState(legacyBackup);
  assert.equal(migrated.error, null);
  assert.ok(migrated.state);
  assert.equal(migrated.state.entries['tt0111161']?.personalRating, 9);
  assert.equal(migrated.state.entries['tt0111161']?.notes, 'Timeless classic');
  assert.equal(migrated.state.entries['tt0903747']?.episodesWatched, 5);
  assert.equal(migrated.state.entries['movie-001'], undefined);

  const invalid = parseImportedTrackerState('{not valid json');
  assert.equal(invalid.state, null);
  assert.ok(invalid.error);

  const missingEntries = parseImportedTrackerState(JSON.stringify({ foo: 'bar' }));
  assert.equal(missingEntries.state, null);
  assert.ok(missingEntries.error);
});

test('formatting helpers produce consistent tabular strings and preserve exact CSV years', () => {
  assert.equal(formatRank(1), '#1');
  assert.equal(formatRank(42), '#42');
  assert.equal(formatRank(250), '#250');
  assert.equal(formatRuntime(142), '2h 22m');
  assert.equal(formatRuntime(120), '2h');
  assert.equal(formatRuntime(45), '45m');
  assert.equal(formatRuntime(null), '—');
  assert.equal(formatYearSpan(TOP_250_SHOWS[0]), '2008–2013');
  assert.equal(formatYearSpan(TOP_250_SHOWS[13]), '2018–');
  assert.equal(formatItemRuntime(TOP_250_MOVIES[0]), '2h 22m');
  assert.equal(formatItemRuntime(TOP_250_SHOWS[0]), '48m/ep');
  assert.equal(formatItemRuntime(TOP_250_SHOWS[68]), '—');
});

test('images.csv and cached URL lookup table cover all 500 imdb_ids with exact parity', () => {
  const csvPath = path.resolve(process.cwd(), 'public/images.csv');
  const csvText = fs.readFileSync(csvPath, 'utf8');
  const parsed = parseImagesCsv(csvText);

  assert.equal(Object.keys(parsed).length, 500);
  // Cached map returns the same singleton reference across calls
  const mapA = getImageUrlMap();
  const mapB = getImageUrlMap();
  assert.equal(mapA, mapB);
  assert.equal(mapA.size, 500);

  for (const item of ALL_MEDIA) {
    const fromCsv = parsed[item.imdbId];
    assert.ok(fromCsv, `Missing images.csv row for ${item.imdbId} (${item.title})`);
    assert.match(fromCsv.posterUrl, /^https:\/\//, `Invalid poster_url for ${item.imdbId}`);
    assert.match(fromCsv.backdropUrl, /^https:\/\//, `Invalid backdrop_url for ${item.imdbId}`);

    const fromCache = getMediaImages(item.imdbId);
    assert.deepEqual(fromCache, fromCsv);
  }
});

test('accidental watch then unwatch clears ghost activity while multi-watch preserves history', () => {
  const movie = TOP_250_MOVIES[0];
  const fixedNow = new Date('2026-11-29T12:00:00.000Z');
  let state = createEmptyTrackerState();

  state = toggleWatched(state, movie, fixedNow);
  assert.equal(state.entries[movie.id].watched, true);
  assert.equal(state.entries[movie.id].rewatchCount, 1);
  assert.equal(state.entries[movie.id].watchedDate, '2026-11-29');

  // Immediate unwatch should leave zero ghost activity
  state = toggleWatched(state, movie, fixedNow);
  assert.equal(state.entries[movie.id].watched, false);
  assert.equal(state.entries[movie.id].rewatchCount, 0);
  assert.equal(state.entries[movie.id].watchedDate, null);
  assert.equal(hasEntryActivity(state.entries[movie.id]), false);

  // Multi-watch title preserves historical date & viewings count when unmarked
  state = toggleWatched(state, movie, fixedNow);
  state = updateEntryDetails(state, movie, { rewatchCount: 3 }, fixedNow);
  state = toggleWatched(state, movie, fixedNow);
  assert.equal(state.entries[movie.id].watched, false);
  assert.equal(state.entries[movie.id].rewatchCount, 3);
  assert.equal(state.entries[movie.id].watchedDate, '2026-11-29');
});

test('logRewatch increments viewings, keeps watched true, and clears watchlist queue', () => {
  const movie = TOP_250_MOVIES[2];
  const dayOne = new Date('2026-11-20T12:00:00.000Z');
  const dayTwo = new Date('2026-11-29T12:00:00.000Z');
  let state = createEmptyTrackerState();

  state = toggleWatched(state, movie, dayOne);
  state = toggleWatchlist(state, movie, dayOne);
  assert.equal(state.entries[movie.id].watched, true);
  assert.equal(state.entries[movie.id].watchlist, true);
  assert.equal(state.entries[movie.id].rewatchCount, 1);

  state = logRewatch(state, movie, dayTwo);
  assert.equal(state.entries[movie.id].watched, true);
  assert.equal(state.entries[movie.id].watchlist, false);
  assert.equal(state.entries[movie.id].rewatchCount, 2);
  assert.equal(state.entries[movie.id].watchedDate, '2026-11-29');
});

test('setPersonalRating auto-marks unwatched titles as watched and clears watchlist', () => {
  const movie = TOP_250_MOVIES[3];
  const fixedNow = new Date('2026-11-29T12:00:00.000Z');
  let state = toggleWatchlist(createEmptyTrackerState(), movie, fixedNow);

  state = setPersonalRating(state, movie.id, 9, fixedNow);
  assert.equal(state.entries[movie.id].personalRating, 9);
  assert.equal(state.entries[movie.id].watched, true);
  assert.equal(state.entries[movie.id].watchlist, false);
  assert.equal(state.entries[movie.id].watchedDate, '2026-11-29');
  assert.equal(state.entries[movie.id].rewatchCount, 1);
});

test('updateEntryDetails clamps notes and rewatchCount and auto-watches on watchedDate', () => {
  const movie = TOP_250_MOVIES[4];
  const fixedNow = new Date('2026-11-29T12:00:00.000Z');
  let state = createEmptyTrackerState();

  state = updateEntryDetails(
    state,
    movie,
    {
      notes: 'x'.repeat(MAX_NOTES_LENGTH + 250),
      rewatchCount: 999,
      watchedDate: '2026-10-15',
    },
    fixedNow,
  );

  assert.equal(state.entries[movie.id].notes.length, MAX_NOTES_LENGTH);
  assert.equal(state.entries[movie.id].rewatchCount, MAX_REWATCH_COUNT);
  assert.equal(state.entries[movie.id].watched, true);
  assert.equal(state.entries[movie.id].watchedDate, '2026-10-15');
});

test('updateEntryDetails syncs rewatchCount 0->1 and 1->0 with watched status and rejects impossible dates', () => {
  const movie = TOP_250_MOVIES[5];
  const fixedNow = new Date('2026-11-29T12:00:00.000Z');
  let state = toggleWatchlist(createEmptyTrackerState(), movie, fixedNow);

  // Impossible calendar date must not auto-mark watched or store invalid date
  state = updateEntryDetails(state, movie, { watchedDate: '2026-02-30' }, fixedNow);
  assert.equal(state.entries[movie.id].watched, false);
  assert.equal(state.entries[movie.id].watchedDate, null);

  // Incrementing viewings 0 -> 1 auto-marks watched, removes watchlist, sets watchedDate
  state = updateEntryDetails(state, movie, { rewatchCount: 1 }, fixedNow);
  assert.equal(state.entries[movie.id].watched, true);
  assert.equal(state.entries[movie.id].watchlist, false);
  assert.equal(state.entries[movie.id].rewatchCount, 1);
  assert.equal(state.entries[movie.id].watchedDate, '2026-11-29');

  // Decrementing viewings 1 -> 0 unmarks watched and clears watchedDate
  state = updateEntryDetails(state, movie, { rewatchCount: 0 }, fixedNow);
  assert.equal(state.entries[movie.id].watched, false);
  assert.equal(state.entries[movie.id].rewatchCount, 0);
  assert.equal(state.entries[movie.id].watchedDate, null);
  assert.equal(hasEntryActivity(state.entries[movie.id]), false);
});

test('mergeTrackerStates performs field-level preservation without wiping cloud notes or ratings', () => {
  const movieA = TOP_250_MOVIES[0];
  const movieB = TOP_250_MOVIES[1];
  const movieC = TOP_250_MOVIES[2];
  const movieD = TOP_250_MOVIES[3];
  const older = new Date('2026-11-01T10:00:00.000Z');
  const newer = new Date('2026-11-29T10:00:00.000Z');

  // Local has newer movieA, local-only movieB, older movieC, and newer watchlist-only movieD
  let local = createEmptyTrackerState();
  local = toggleWatched(local, movieA, newer);
  local = setPersonalRating(local, movieA.id, 10, newer);
  local = toggleWatchlist(local, movieB, newer);
  local = toggleWatched(local, movieC, older);
  local = toggleWatchlist(local, movieD, newer);

  // Cloud has older unwatched ghost movieA, newer movieC (rating 8), and older movieD with rich notes + rating
  let cloud = createEmptyTrackerState();
  cloud = toggleWatched(cloud, movieA, older);
  cloud = toggleWatched(cloud, movieA, older); // unwatched ghost (inactive)
  cloud = toggleWatched(cloud, movieC, newer);
  cloud = setPersonalRating(cloud, movieC.id, 8, newer);
  cloud = toggleWatched(cloud, movieD, older);
  cloud = setPersonalRating(cloud, movieD.id, 9, older);
  cloud = updateEntryDetails(cloud, movieD, { notes: 'Saw in 70mm IMAX' }, older);

  const { mergedEntries, entriesToUpload, mergedCount } = mergeTrackerStates(local, cloud);
  assert.equal(mergedCount, 2);
  assert.ok(entriesToUpload[movieA.id]);
  assert.ok(entriesToUpload[movieB.id]);
  assert.equal(entriesToUpload[movieC.id], undefined);
  // Movie D: cloud's watched=true, rating=9, notes='Saw in 70mm IMAX' must NEVER be wiped by local watchlist toggle
  assert.equal(mergedEntries[movieD.id].watched, true);
  assert.equal(mergedEntries[movieD.id].personalRating, 9);
  assert.equal(mergedEntries[movieD.id].notes, 'Saw in 70mm IMAX');
  assert.equal(mergedEntries[movieA.id].personalRating, 10);
  assert.equal(mergedEntries[movieB.id].watchlist, true);
  assert.equal(mergedEntries[movieC.id].personalRating, 8);
});

test('getResizedImdbImageUrl rewrites full-size Amazon/IMDb URLs without mutating other URLs', () => {
  const raw =
    'https://m.media-amazon.com/images/M/MV5BMDAyY2FhYjctNDc5OS00MDNlLThiMGUtY2UxYWVkNGY2ZjljXkEyXkFqcGc@._V1_.jpg';
  assert.equal(
    getResizedImdbImageUrl(raw, 160),
    'https://m.media-amazon.com/images/M/MV5BMDAyY2FhYjctNDc5OS00MDNlLThiMGUtY2UxYWVkNGY2ZjljXkEyXkFqcGc@._V1_UX160_.jpg',
  );
  assert.equal(
    getResizedImdbImageUrl('https://example.com/custom.webp', 160),
    'https://example.com/custom.webp',
  );
  assert.equal(getResizedImdbImageUrl('', 160), '');
});
