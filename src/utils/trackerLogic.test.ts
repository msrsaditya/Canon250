import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { TOP_250_MOVIES } from '../data/movies250';
import { TOP_250_SHOWS } from '../data/shows250';
import { ALL_MEDIA, createEmptyTrackerState } from '../data/catalog';
import {
  computeInsights,
  computeListSummary,
  filterAndSortItems,
  formatItemRuntime,
  formatRank,
  formatRuntime,
  formatYearSpan,
  parseImportedTrackerState,
  pickNextCandidates,
  selectRandomCandidate,
  serializeTrackerState,
  setPersonalRating,
  toggleWatched,
  toggleWatchlist,
  updateEntryDetails,
} from './trackerLogic';
import { getImageUrlMap, getMediaImages, parseImagesCsv } from './imageTable';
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
    assert.equal(item.id, `movie-${String(i + 1).padStart(3, '0')}`);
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
    assert.equal(item.id, `tv-${String(i + 1).padStart(3, '0')}`);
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
  assert.ok(candidates.every((c) => c.runtimeMins !== null && c.runtimeMins <= 140));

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
