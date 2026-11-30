import { useMemo, useRef, useState } from 'react';
import { Cloud, Download, Star, Trash2, Upload } from 'lucide-react';
import type {
  CloudMutationResult,
  InsightsSummary,
  MediaItem,
  TrackerState,
} from '../types/media';
import {
  formatCompletionPercent,
  formatEpisodesTimeSummary,
  formatListImdbAvg,
  formatListPersonalAvg,
  formatListRatingDelta,
  formatRank,
  formatTotalHours,
  formatYearSpan,
  hasEntryActivity,
  parseImportedTrackerState,
  serializeTrackerState,
} from '../utils/trackerLogic';
import { PosterThumb } from './PosterThumb';

interface InsightsViewProps {
  insights: InsightsSummary;
  trackerState: TrackerState;
  isAuthenticated: boolean;
  cloudReady: boolean;
  userEmail: string | null;
  onOpenAccount: () => void;
  onOpenDetail: (item: MediaItem, tab?: 'overview' | 'log') => void;
  onImportState: (next: TrackerState) => Promise<CloudMutationResult>;
  onMergeImportState: (next: TrackerState) => Promise<CloudMutationResult>;
  onClearAll: () => Promise<CloudMutationResult>;
}

interface PendingImport {
  fileName: string;
  state: TrackerState;
  activeCount: number;
  watchedCount: number;
  watchlistCount: number;
}

type InsightsSectionTab = 'coverage' | 'ratings';
type GenreSortMode = 'watched' | 'percentage';

export function InsightsView({
  insights,
  trackerState,
  isAuthenticated,
  cloudReady,
  userEmail,
  onOpenAccount,
  onOpenDetail,
  onImportState,
  onMergeImportState,
  onClearAll,
}: InsightsViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [sectionTab, setSectionTab] = useState<InsightsSectionTab>('coverage');
  const [genreSort, setGenreSort] = useState<GenreSortMode>('watched');
  const [showAllGenres, setShowAllGenres] = useState(false);
  const [importMessage, setImportMessage] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [busyAction, setBusyAction] = useState<'import' | 'clear' | null>(null);
  const cloudMutationBlocked = isAuthenticated && !cloudReady;

  const handleExport = () => {
    const json = serializeTrackerState(trackerState);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `canon-250-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setImportMessage({ kind: 'success', text: 'Exported JSON backup.' });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const { state, error } = parseImportedTrackerState(text);
      if (error || !state) {
        setPendingImport(null);
        setImportMessage({ kind: 'error', text: error ?? 'Invalid backup file.' });
      } else {
        const entries = Object.values(state.entries);
        const activeCount = entries.filter((en) => hasEntryActivity(en)).length;
        const watchedCount = entries.filter((en) => en.watched).length;
        const watchlistCount = entries.filter((en) => en.watchlist).length;
        setImportMessage(null);
        setPendingImport({
          fileName: file.name,
          state,
          activeCount,
          watchedCount,
          watchlistCount,
        });
      }
    } catch {
      setPendingImport(null);
      setImportMessage({ kind: 'error', text: 'Could not read selected file.' });
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmImport = async (mode: 'merge' | 'replace') => {
    if (!pendingImport) return;
    setBusyAction('import');
    try {
      const result =
        mode === 'merge'
          ? await onMergeImportState(pendingImport.state)
          : await onImportState(pendingImport.state);

      if (result.ok) {
        if (mode === 'merge') {
          const updated = result.activeCount ?? 0;
          setImportMessage({
            kind: 'success',
            text:
              updated === 0
                ? 'Backup merged — all entries were already up to date.'
                : `Merged ${updated} tracked ${updated === 1 ? 'title' : 'titles'} from "${pendingImport.fileName}".`,
          });
        } else {
          setImportMessage({
            kind: 'success',
            text: `Replaced progress with "${pendingImport.fileName}" (${pendingImport.activeCount} tracked · ${pendingImport.watchedCount} watched).`,
          });
        }
        setPendingImport(null);
      } else {
        setImportMessage({
          kind: 'error',
          text: result.partial
            ? result.message ??
              'Import only partially synced to cloud before an error occurred. Retry to finish.'
            : 'Could not sync imported backup to cloud. Your previous cloud library was preserved.',
        });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const sortedGenres = useMemo(() => {
    const list = [...insights.genres];
    if (genreSort === 'percentage') {
      list.sort(
        (a, b) =>
          b.percentage - a.percentage ||
          b.watched - a.watched ||
          b.total - a.total ||
          a.label.localeCompare(b.label),
      );
    } else {
      list.sort(
        (a, b) =>
          b.watched - a.watched ||
          b.percentage - a.percentage ||
          b.total - a.total ||
          a.label.localeCompare(b.label),
      );
    }
    return list;
  }, [insights.genres, genreSort]);

  const visibleGenres = showAllGenres ? sortedGenres : sortedGenres.slice(0, 12);

  const moviesPercentText = formatCompletionPercent(
    insights.movies.watched,
    insights.movies.total,
    1,
  );
  const showsPercentText = formatCompletionPercent(
    insights.shows.watched,
    insights.shows.total,
    1,
  );
  const combinedPercentText = formatCompletionPercent(
    insights.combined.watched,
    insights.combined.total,
    1,
  );
  const combinedPersonalAvg = formatListPersonalAvg(insights.combined, 2);
  const combinedImdbAvg = formatListImdbAvg(insights.combined, 2);
  const combinedRatingDelta = formatListRatingDelta(insights.combined, 2);

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* Unboxed editorial header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 sm:pb-6 border-b border-[#1E212B]">
        <div>
          <h1 className="font-serif text-[28px] leading-[1.15] sm:text-4xl font-medium tracking-tight text-[#F3F2EE]">
            Collection Insights
          </h1>
          <p className="mt-2 text-xs sm:text-sm text-[#8E919E]">
            Completion progress, decade &amp; genre footprint, and personal scoring trends across all 500 titles.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExport}
            className="flex-1 sm:flex-none min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-transparent text-[#D6D6D2] border border-[#252935] hover:border-[#494F62] hover:text-white rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export JSON</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="sr-only"
            aria-label="Import tracker backup JSON file"
          />
          <button
            type="button"
            disabled={busyAction !== null || cloudMutationBlocked}
            onClick={() => fileInputRef.current?.click()}
            className="flex-1 sm:flex-none min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-transparent text-[#D6D6D2] border border-[#252935] hover:border-[#494F62] hover:text-white disabled:opacity-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{busyAction === 'import' ? 'Importing…' : 'Import JSON'}</span>
          </button>
        </div>
      </section>

      {pendingImport && (
        <div
          role="region"
          aria-label="Confirm JSON backup import"
          className="px-4 py-4 rounded-lg bg-[#14171F] border border-[#2C3140] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1 min-w-0">
            <p className="text-sm font-medium text-[#F3F2EE] truncate">
              Ready to import “{pendingImport.fileName}”
            </p>
            <p className="text-xs text-[#9A9CA6] font-mono tabular-nums">
              {pendingImport.activeCount} tracked {pendingImport.activeCount === 1 ? 'title' : 'titles'} ·{' '}
              {pendingImport.watchedCount} watched · {pendingImport.watchlistCount} in watchlist
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={busyAction !== null || cloudMutationBlocked}
              onClick={() => handleConfirmImport('merge')}
              className="min-h-[40px] sm:min-h-0 px-3.5 py-2 text-xs font-semibold bg-[#EAB308] text-[#0D0E11] hover:bg-[#F5C518] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
            >
              {busyAction === 'import' ? 'Importing…' : 'Merge with Current'}
            </button>
            <button
              type="button"
              disabled={busyAction !== null || cloudMutationBlocked}
              onClick={() => handleConfirmImport('replace')}
              className="min-h-[40px] sm:min-h-0 px-3.5 py-2 text-xs font-medium bg-transparent text-[#FCA5A5] border border-[#5B252A] hover:bg-[#2B1719] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
            >
              Replace All Progress
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => setPendingImport(null)}
              className="min-h-[40px] sm:min-h-0 px-3 py-2 text-xs font-medium text-[#8E919E] hover:text-white disabled:opacity-50 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {importMessage && (
        <div
          role="status"
          className={`px-4 py-3 text-sm rounded-md border ${
            importMessage.kind === 'error'
              ? 'bg-[#2B1719] text-[#FCA5A5] border-[#5B252A]'
              : 'bg-[#16291E] text-[#86EFAC] border-[#264A34]'
          }`}
        >
          {importMessage.text}
        </div>
      )}

      {/* Clean hairline-divided summary strip */}
      <section
        aria-label="Overall progress metrics"
        className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#1E212B]"
      >
        <div className="pb-6 md:pb-0 md:pr-8 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-[#8E919E]">
              Top 250 Movies
            </p>
            <div className="mt-2 flex items-baseline justify-between">
              <p className="font-mono text-2xl font-semibold text-[#F3F2EE] tabular-nums">
                {insights.movies.watched} / {insights.movies.total}
              </p>
              <span className="font-mono text-sm text-[#F5C518] tabular-nums">
                {moviesPercentText}
              </span>
            </div>
            <div className="mt-3 h-1 bg-[#1C1F28] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#EAB308]"
                style={{ width: `${Math.min(100, insights.movies.percentage)}%` }}
              />
            </div>
          </div>
          <div className="mt-3 space-y-1">
            <p className="text-xs text-[#858894] font-mono tabular-nums">
              {formatTotalHours(insights.movies.totalMinutesWatched)} watched ·{' '}
              {insights.movies.watchlist} in watchlist
            </p>
            {insights.movies.rewatchesLogged > 0 && (
              <p className="text-[11px] text-[#737784] font-mono tabular-nums">
                Includes {insights.movies.totalViewings} total viewings (
                {insights.movies.rewatchesLogged}{' '}
                {insights.movies.rewatchesLogged === 1 ? 'rewatch' : 'rewatches'})
              </p>
            )}
          </div>
        </div>

        <div className="py-6 md:py-0 md:px-8 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-[#8E919E]">
              Top 250 TV Shows
            </p>
            <div className="mt-2 flex items-baseline justify-between">
              <p className="font-mono text-2xl font-semibold text-[#F3F2EE] tabular-nums">
                {insights.shows.watched} / {insights.shows.total}
              </p>
              <span className="font-mono text-sm text-[#F5C518] tabular-nums">
                {showsPercentText}
              </span>
            </div>
            <div className="mt-3 h-1 bg-[#1C1F28] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#EAB308]"
                style={{ width: `${Math.min(100, insights.shows.percentage)}%` }}
              />
            </div>
          </div>
          <div className="mt-3 space-y-1">
            <p className="text-xs text-[#858894] font-mono tabular-nums">
              {insights.shows.episodesLogged > 0
                ? formatEpisodesTimeSummary(insights.shows)
                : '0 ep logged'}{' '}
              · {insights.shows.watchlist} in watchlist
            </p>
            {insights.shows.episodesWithoutRuntime > 0 && insights.shows.totalMinutesWatched > 0 && (
              <p className="text-[11px] text-[#737784] font-mono tabular-nums">
                {insights.shows.episodesWithoutRuntime} logged ep without listed runtime
              </p>
            )}
            {insights.shows.watched > 0 && insights.shows.episodesLogged === 0 && (
              <p className="text-[11px] text-[#737784]">
                Log episodes in a show’s My Log tab to track watch time.
              </p>
            )}
          </div>
        </div>

        <div className="pt-6 md:pt-0 md:pl-8 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-[#8E919E]">
              Personal Rating vs. IMDb
            </p>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <p className="font-mono text-2xl font-semibold text-[#F3F2EE] tabular-nums">
                {combinedPersonalAvg ?? '—'}
              </p>
              <span className="font-mono text-xs text-[#8E919E] tabular-nums text-right">
                {combinedRatingDelta !== null && combinedImdbAvg !== null
                  ? `IMDb ${combinedImdbAvg} · ${combinedRatingDelta}`
                  : 'No ratings yet'}
              </span>
            </div>
          </div>
          <div className="mt-3 space-y-1">
            <p className="text-xs text-[#858894] font-mono tabular-nums">
              {insights.combined.ratedCount}{' '}
              {insights.combined.ratedCount === 1 ? 'title' : 'titles'} rated ·{' '}
              {insights.combined.watched} / {insights.combined.total} ({combinedPercentText})
            </p>
            <p className="text-[11px] text-[#737784] font-mono tabular-nums">
              Combined watch time: {formatTotalHours(insights.combined.totalMinutesWatched)}
              {insights.combined.episodesWithoutRuntime > 0 &&
              insights.combined.totalMinutesWatched > 0
                ? '+'
                : ''}
            </p>
          </div>
        </div>
      </section>

      {/* Organized 2-tab analytics section */}
      <section aria-label="Detailed breakdown">
        <div
          role="tablist"
          aria-label="Insights categories"
          className="flex items-center gap-6 border-b border-[#1E212B]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={sectionTab === 'coverage'}
            onClick={() => setSectionTab('coverage')}
            className={`relative min-h-[44px] py-2.5 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
              sectionTab === 'coverage'
                ? 'text-[#F3F2EE]'
                : 'text-[#858894] hover:text-[#D6D6D2]'
            }`}
          >
            Decades &amp; Genres
            {sectionTab === 'coverage' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-[2px] bg-[#EAB308]"
              />
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={sectionTab === 'ratings'}
            onClick={() => setSectionTab('ratings')}
            className={`relative min-h-[44px] py-2.5 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
              sectionTab === 'ratings'
                ? 'text-[#F3F2EE]'
                : 'text-[#858894] hover:text-[#D6D6D2]'
            }`}
          >
            Ratings &amp; Favorites
            {sectionTab === 'ratings' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-[2px] bg-[#EAB308]"
              />
            )}
          </button>
        </div>

        {sectionTab === 'coverage' ? (
          <div
            role="tabpanel"
            aria-label="Decades and genres"
            className="pt-7 sm:pt-8 grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-12"
          >
            <div>
              <h2 className="font-serif text-xl font-medium text-[#F3F2EE]">
                Completion by Decade
              </h2>
              <p className="mt-1 text-xs text-[#858894]">
                Combined movies and TV shows grouped by release decade
              </p>

              <div className="mt-6 space-y-3.5">
                {insights.decades.map((bucket) => (
                  <div
                    key={bucket.label}
                    className="grid grid-cols-[48px_1fr_104px] items-center gap-3 sm:gap-4"
                  >
                    <span className="font-mono text-xs text-[#B7B9C2] tabular-nums">
                      {bucket.label}
                    </span>
                    <div className="h-1.5 bg-[#1C1F28] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#EAB308]"
                        style={{ width: `${Math.min(100, bucket.percentage)}%` }}
                      />
                    </div>
                    <span className="font-mono text-xs text-[#858894] text-right tabular-nums whitespace-nowrap">
                      {bucket.watched}/{bucket.total}{' '}
                      <span className="text-[#6F7382]">
                        ({formatCompletionPercent(bucket.watched, bucket.total, 1)})
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-serif text-xl font-medium text-[#F3F2EE]">
                    Completion by Genre
                  </h2>
                  <p className="mt-1 text-xs text-[#858894]">
                    All {insights.genres.length} genres across the Top 500 (titles can span multiple genres)
                  </p>
                </div>

                <div
                  role="group"
                  aria-label="Sort genres by"
                  className="inline-flex items-center p-0.5 bg-[#12141A] border border-[#22252F] rounded-md shrink-0"
                >
                  <button
                    type="button"
                    aria-pressed={genreSort === 'watched'}
                    onClick={() => setGenreSort('watched')}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-[4px] transition-colors cursor-pointer ${
                      genreSort === 'watched'
                        ? 'bg-[#222631] text-[#F3F2EE]'
                        : 'text-[#8E919E] hover:text-[#F3F2EE]'
                    }`}
                  >
                    Most watched
                  </button>
                  <button
                    type="button"
                    aria-pressed={genreSort === 'percentage'}
                    onClick={() => setGenreSort('percentage')}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-[4px] transition-colors cursor-pointer ${
                      genreSort === 'percentage'
                        ? 'bg-[#222631] text-[#F3F2EE]'
                        : 'text-[#8E919E] hover:text-[#F3F2EE]'
                    }`}
                  >
                    Highest %
                  </button>
                </div>
              </div>

              <div className="mt-6 space-y-3.5">
                {visibleGenres.map((bucket) => (
                  <div
                    key={bucket.label}
                    className="grid grid-cols-[84px_1fr_104px] sm:grid-cols-[96px_1fr_112px] items-center gap-3 sm:gap-4"
                  >
                    <span className="text-xs text-[#D6D6D2] truncate">{bucket.label}</span>
                    <div className="h-1.5 bg-[#1C1F28] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#86EFAC]"
                        style={{ width: `${Math.min(100, bucket.percentage)}%` }}
                      />
                    </div>
                    <span className="font-mono text-xs text-[#858894] text-right tabular-nums whitespace-nowrap">
                      {bucket.watched}/{bucket.total}{' '}
                      <span className="text-[#6F7382]">
                        ({formatCompletionPercent(bucket.watched, bucket.total, 1)})
                      </span>
                    </span>
                  </div>
                ))}
              </div>

              {sortedGenres.length > 12 && (
                <div className="mt-5">
                  <button
                    type="button"
                    onClick={() => setShowAllGenres((prev) => !prev)}
                    className="text-xs font-medium text-[#F5C518] hover:underline cursor-pointer"
                  >
                    {showAllGenres
                      ? 'Show top 12 genres'
                      : `Show all ${sortedGenres.length} genres`}
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div
            role="tabpanel"
            aria-label="Ratings and favorites"
            className="pt-7 sm:pt-8 grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-12"
          >
            <div>
              <h2 className="font-serif text-xl font-medium text-[#F3F2EE]">
                Personal Score Distribution
              </h2>
              <p className="mt-1 text-xs text-[#858894]">
                Share of your{' '}
                {insights.combined.ratedCount === 0
                  ? 'ratings'
                  : `${insights.combined.ratedCount} rated ${insights.combined.ratedCount === 1 ? 'title' : 'titles'}`}{' '}
                across the 1–10 scale
              </p>

              <div className="mt-6 space-y-3">
                {insights.ratingDistribution.map((row) => (
                  <div
                    key={row.score}
                    className="grid grid-cols-[44px_1fr_92px] items-center gap-4"
                  >
                    <span className="font-mono text-xs text-[#B7B9C2] tabular-nums">
                      {row.score}/10
                    </span>
                    <div className="h-1.5 bg-[#1C1F28] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#EAB308]"
                        style={{ width: `${Math.min(100, row.percentage)}%` }}
                      />
                    </div>
                    <span className="font-mono text-xs text-[#858894] text-right tabular-nums whitespace-nowrap">
                      {row.count}
                      {insights.combined.ratedCount > 0 && (
                        <span className="text-[#6F7382]">
                          {' '}
                          ({formatCompletionPercent(row.count, insights.combined.ratedCount, 1)})
                        </span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h2 className="font-serif text-xl font-medium text-[#F3F2EE]">
                Highest-Rated Favorites
              </h2>
              <p className="mt-1 text-xs text-[#858894]">
                Your top personally scored movies and TV shows
              </p>

              {insights.topFavorites.length === 0 ? (
                <p className="mt-6 text-sm text-[#858894]">
                  Rate any movie or TV show from its details panel to see your top-rated titles here.
                </p>
              ) : (
                <ul className="mt-5 divide-y divide-[#181B23]">
                  {insights.topFavorites.map(({ item, entry }) => (
                    <li
                      key={item.id}
                      className="py-3 flex items-center justify-between gap-4"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenDetail(item, 'overview')}
                        className="flex items-center gap-3.5 min-w-0 text-left cursor-pointer"
                      >
                        <PosterThumb item={item} size="sm" />
                        <div className="min-w-0">
                          <span className="text-sm font-medium text-[#F3F2EE] hover:text-[#F5C518] truncate block max-w-full">
                            {item.title}
                          </span>
                          <p className="mt-0.5 text-xs text-[#858894] font-mono tabular-nums">
                            {item.type === 'movie' ? 'Movie' : 'TV'} {formatRank(item.rank)} ·{' '}
                            {formatYearSpan(item)}
                          </p>
                        </div>
                      </button>
                      <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#F5C518] tabular-nums shrink-0">
                        <Star className="w-3 h-3 fill-[#F5C518]" aria-hidden="true" />
                        {entry.personalRating}/10
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Collection Management Footer */}
      <section className="pt-6 border-t border-[#1E212B] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-medium text-[#F3F2EE]">Tracker Data Management</h2>
          <p className="text-xs text-[#858894] mt-1">
            {isAuthenticated
              ? `Synced to your cloud account${userEmail ? ` (${userEmail})` : ''}. Export JSON anytime for a portable backup.`
              : 'Sign in to sync your progress across devices, or export JSON anytime for a portable backup.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenAccount}
            className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-transparent text-[#F5C518] border border-[#3B3318] hover:border-[#EAB308] rounded-md transition-colors cursor-pointer"
          >
            <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isAuthenticated ? 'Cloud Account' : 'Sign In to Sync'}</span>
          </button>

          {!confirmClear ? (
            <button
              type="button"
              disabled={busyAction !== null || cloudMutationBlocked}
              onClick={() => setConfirmClear(true)}
              className="min-h-[42px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-transparent text-[#FCA5A5] border border-[#442529] hover:bg-[#241517] disabled:opacity-50 rounded-md transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear All Progress</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-2">
              <button
                type="button"
                disabled={busyAction !== null || cloudMutationBlocked}
                onClick={async () => {
                  setBusyAction('clear');
                  try {
                    const result = await onClearAll();
                    setConfirmClear(false);
                    if (result.ok) {
                      setImportMessage({
                        kind: 'success',
                        text: 'Cleared all tracked entries. Starting from 0 / 500.',
                      });
                    } else {
                      setImportMessage({
                        kind: 'error',
                        text: result.partial
                          ? result.message ??
                            'Cloud clear only partially completed. Click Clear All again to finish.'
                          : 'Could not clear cloud progress. Your existing entries were restored.',
                      });
                    }
                  } finally {
                    setBusyAction(null);
                  }
                }}
                className="min-h-[42px] sm:min-h-0 px-3.5 py-2 text-xs font-semibold bg-[#DC2626] text-white hover:bg-[#EF4444] disabled:opacity-60 rounded-md cursor-pointer"
              >
                {busyAction === 'clear' ? 'Clearing…' : 'Confirm Clear All'}
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => setConfirmClear(false)}
                className="min-h-[42px] sm:min-h-0 px-3 py-2 text-xs font-medium text-[#8E919E] hover:text-white disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
