import test from 'node:test';
import assert from 'node:assert/strict';
import { TOP_250_MOVIES } from '../data/movies250';
import { TOP_250_SHOWS } from '../data/shows250';
import { ALL_MEDIA, createEmptyTrackerState } from '../data/catalog';
import {
  computeInsights,
  computeListSummary,
  filterAndSortItems,
  formatRank,
  formatRuntime,
  parseImportedTrackerState,
  pickNextCandidates,
  selectRandomCandidate,
  serializeTrackerState,
  setPersonalRating,
  toggleWatched,
  toggleWatchlist,
  updateEntryDetails,
} from './trackerLogic';
import type { TrackerState } from '../types/media';

test('catalog integrity: exact 250 movies and 250 TV shows with sequential ranks and unique IDs', () => {
  assert.equal(TOP_250_MOVIES.length, 250, `Expected 250 movies, got ${TOP_250_MOVIES.length}`);
  assert.equal(TOP_250_SHOWS.length, 250, `Expected 250 TV shows, got ${TOP_250_SHOWS.length}`);

  const seenIds = new Set<string>();
  const seenMovieTitles = new Set<string>();
  const seenShowTitles = new Set<string>();

  TOP_250_MOVIES.forEach((m, i) => {
    assert.equal(m.rank, i + 1);
    assert.equal(m.type, 'movie');
    assert.ok(!seenIds.has(m.id), `Duplicate ID ${m.id}`);
    assert.ok(!seenMovieTitles.has(m.title), `Duplicate movie title ${m.title}`);
    seenIds.add(m.id);
    seenMovieTitles.add(m.title);
    assert.ok(m.year >= 1920 && m.year <= 2026);
    assert.ok(m.imdbRating >= 7.5 && m.imdbRating <= 10);
    assert.ok(m.runtimeMins >= 40);
    assert.ok(m.genres.length >= 1);
  });

  TOP_250_SHOWS.forEach((s, i) => {
    assert.equal(s.rank, i + 1);
    assert.equal(s.type, 'tv');
    assert.ok(!seenIds.has(s.id), `Duplicate ID ${s.id}`);
    assert.ok(!seenShowTitles.has(s.title), `Duplicate TV show title ${s.title}`);
    seenIds.add(s.id);
    seenShowTitles.add(s.title);
    assert.ok(s.year >= 1950 && s.year <= 2026);
    assert.ok(s.imdbRating >= 7.5 && s.imdbRating <= 10);
    assert.ok((s.episodes ?? 0) >= 1);
    assert.ok(s.genres.length >= 1);
  });
});

test('toggleWatched clears watchlist, sets watchedDate, and fills TV episodes', () => {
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
  assert.equal(watched.entries[chernobyl.id].episodesWatched, chernobyl.episodes);
});

test('updating TV episodesWatched to total automatically marks show watched', () => {
  const empty: TrackerState = { version: 1, entries: {} };
  const chernobyl = TOP_250_SHOWS.find((s) => s.title === 'Chernobyl')!;
  const fixedNow = new Date('2026-11-28T12:00:00.000Z');

  const partial = updateEntryDetails(empty, chernobyl, { episodesWatched: 3 }, fixedNow);
  assert.equal(partial.entries[chernobyl.id].episodesWatched, 3);
  assert.equal(partial.entries[chernobyl.id].watched, false);

  const finished = updateEntryDetails(partial, chernobyl, { episodesWatched: 5 }, fixedNow);
  assert.equal(finished.entries[chernobyl.id].episodesWatched, 5);
  assert.equal(finished.entries[chernobyl.id].watched, true);
  assert.equal(finished.entries[chernobyl.id].watchedDate, '2026-11-28');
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

test('filterAndSortItems supports query, status, genre, decade, and sorting', () => {
  let state = createEmptyTrackerState();
  state = toggleWatched(state, TOP_250_MOVIES[0]);
  state = toggleWatched(state, TOP_250_MOVIES[1]);

  const searchRes = filterAndSortItems(TOP_250_MOVIES, state, {
    query: 'Inception',
    status: 'all',
    genre: 'all',
    decade: 'all',
    sort: 'rank-asc',
  });
  assert.equal(searchRes.length, 1);
  assert.equal(searchRes[0].title, 'Inception');

  const watchedOnly = filterAndSortItems(TOP_250_MOVIES, state, {
    query: '',
    status: 'watched',
    genre: 'all',
    decade: 'all',
    sort: 'rank-asc',
  });
  assert.equal(watchedOnly.length, 2);
  assert.equal(watchedOnly[0].rank, 1);

  const sciFi2010s = filterAndSortItems(TOP_250_MOVIES, state, {
    query: '',
    status: 'all',
    genre: 'Sci-Fi',
    decade: '2010',
    sort: 'rating-desc',
  });
  assert.ok(sciFi2010s.length >= 2);
  assert.ok(sciFi2010s.every((m) => m.genres.includes('Sci-Fi') && m.decade === 2010));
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
  assert.ok(candidates.every((c) => c.runtimeMins <= 140));

  const first = selectRandomCandidate(candidates, null, () => 0);
  const second = selectRandomCandidate(candidates, first?.id, () => 0);
  assert.ok(first);
  if (candidates.length > 1) {
    assert.notEqual(first.id, second?.id);
  }
});

test('JSON backup round-trip and malformed input rejection', () => {
  let state = createEmptyTrackerState();
  state = toggleWatched(state, TOP_250_MOVIES[0]);
  state = setPersonalRating(state, TOP_250_MOVIES[0].id, 10);
  const json = serializeTrackerState(state);
  const parsed = parseImportedTrackerState(json);
  assert.equal(parsed.error, null);
  assert.ok(parsed.state);
  assert.equal(parsed.state.entries['movie-001'].personalRating, 10);

  const invalid = parseImportedTrackerState('{not valid json');
  assert.equal(invalid.state, null);
  assert.ok(invalid.error);

  const missingEntries = parseImportedTrackerState(JSON.stringify({ foo: 'bar' }));
  assert.equal(missingEntries.state, null);
  assert.ok(missingEntries.error);
});

test('formatting helpers produce consistent tabular strings', () => {
  assert.equal(formatRank(1), '#001');
  assert.equal(formatRank(42), '#042');
  assert.equal(formatRank(250), '#250');
  assert.equal(formatRuntime(142), '2h 22m');
  assert.equal(formatRuntime(120), '2h');
  assert.equal(formatRuntime(45), '45m');
});
