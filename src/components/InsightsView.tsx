import { useRef, useState } from 'react';
import { Cloud, Download, Star, Trash2, Upload } from 'lucide-react';
import type { InsightsSummary, MediaItem, TrackerState } from '../types/media';
import {
  formatRank,
  formatTotalHours,
  parseImportedTrackerState,
  serializeTrackerState,
} from '../utils/trackerLogic';

interface InsightsViewProps {
  insights: InsightsSummary;
  trackerState: TrackerState;
  isAuthenticated: boolean;
  userEmail: string | null;
  onOpenAccount: () => void;
  onOpenDetail: (item: MediaItem) => void;
  onImportState: (next: TrackerState) => void;
  onClearAll: () => void;
}

export function InsightsView({
  insights,
  trackerState,
  isAuthenticated,
  userEmail,
  onOpenAccount,
  onOpenDetail,
  onImportState,
  onClearAll,
}: InsightsViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importMessage, setImportMessage] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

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
        setImportMessage({ kind: 'error', text: error ?? 'Invalid backup file.' });
      } else {
        onImportState(state);
        const count = Object.values(state.entries).filter((en) => en.watched).length;
        setImportMessage({
          kind: 'success',
          text: `Imported tracker backup (${count} watched titles restored).`,
        });
      }
    } catch {
      setImportMessage({ kind: 'error', text: 'Could not read selected file.' });
    } finally {
      e.target.value = '';
    }
  };

  const maxRatingCount = Math.max(
    1,
    ...insights.ratingDistribution.map((r) => r.count),
  );

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#23262F]">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-medium text-[#F3F2EE]">
            Collection Insights
          </h1>
          <p className="mt-1 text-sm text-[#9A9CA6]">
            Completion ledger, decade coverage, genre footprint, and personal scoring trends across all 500 titles.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#14161B] text-[#F3F2EE] border border-[#2B2F3C] hover:border-[#494F62] rounded-md transition-colors whitespace-nowrap cursor-pointer"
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
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#14161B] text-[#F3F2EE] border border-[#2B2F3C] hover:border-[#494F62] rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Import JSON</span>
          </button>
        </div>
      </section>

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

      {/* Primary KPI Strip */}
      <section
        aria-label="Overall progress metrics"
        className="grid grid-cols-1 md:grid-cols-3 gap-5"
      >
        <div className="bg-[#14161B] border border-[#23262F] rounded-lg p-5">
          <p className="text-xs text-[#9A9CA6]">Top 250 Movies</p>
          <div className="mt-2 flex items-baseline justify-between">
            <p className="font-mono text-2xl font-semibold text-[#F3F2EE] tabular-nums">
              {insights.movies.watched} / 250
            </p>
            <span className="font-mono text-sm text-[#F5C518] tabular-nums">
              {insights.movies.percentage.toFixed(1)}%
            </span>
          </div>
          <div className="mt-3 h-1.5 bg-[#23262F] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#EAB308]"
              style={{ width: `${insights.movies.percentage}%` }}
            />
          </div>
          <p className="mt-3 text-xs text-[#8E919E] font-mono tabular-nums">
            {formatTotalHours(insights.movies.totalMinutesWatched)} watched · {insights.movies.watchlist} queued
          </p>
        </div>

        <div className="bg-[#14161B] border border-[#23262F] rounded-lg p-5">
          <p className="text-xs text-[#9A9CA6]">Top 250 TV Shows</p>
          <div className="mt-2 flex items-baseline justify-between">
            <p className="font-mono text-2xl font-semibold text-[#F3F2EE] tabular-nums">
              {insights.shows.watched} / 250
            </p>
            <span className="font-mono text-sm text-[#F5C518] tabular-nums">
              {insights.shows.percentage.toFixed(1)}%
            </span>
          </div>
          <div className="mt-3 h-1.5 bg-[#23262F] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#EAB308]"
              style={{ width: `${insights.shows.percentage}%` }}
            />
          </div>
          <p className="mt-3 text-xs text-[#8E919E] font-mono tabular-nums">
            {formatTotalHours(insights.shows.totalMinutesWatched)} logged · {insights.shows.watchlist} queued
          </p>
        </div>

        <div className="bg-[#14161B] border border-[#23262F] rounded-lg p-5">
          <p className="text-xs text-[#9A9CA6]">Personal Rating vs. IMDb</p>
          <div className="mt-2 flex items-baseline justify-between">
            <p className="font-mono text-2xl font-semibold text-[#F3F2EE] tabular-nums">
              {insights.combined.personalAvgRating !== null
                ? `${insights.combined.personalAvgRating.toFixed(2)}`
                : '—'}
            </p>
            <span className="font-mono text-sm text-[#9A9CA6] tabular-nums">
              {insights.combined.ratingDelta !== null
                ? `${insights.combined.ratingDelta >= 0 ? '+' : ''}${insights.combined.ratingDelta.toFixed(2)} vs IMDb`
                : 'No ratings yet'}
            </span>
          </div>
          <p className="mt-4 text-xs text-[#8E919E] font-mono tabular-nums">
            {insights.combined.ratedCount} titles rated · {insights.combined.watched} / 500 total completed
          </p>
        </div>
      </section>

      {/* Decade & Genre Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-[#14161B] border border-[#23262F] rounded-lg p-6">
          <h2 className="font-serif text-lg font-medium text-[#F3F2EE]">
            Completion by Decade
          </h2>
          <p className="mt-0.5 text-xs text-[#8E919E]">
            Combined movies and TV shows grouped by release decade
          </p>

          <div className="mt-5 space-y-3">
            {insights.decades.map((bucket) => (
              <div key={bucket.label} className="grid grid-cols-[54px_1fr_76px] items-center gap-3">
                <span className="font-mono text-xs text-[#B7B9C2] tabular-nums">
                  {bucket.label}
                </span>
                <div className="h-2 bg-[#22252F] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#EAB308]"
                    style={{ width: `${bucket.percentage}%` }}
                  />
                </div>
                <span className="font-mono text-xs text-[#9A9CA6] text-right tabular-nums">
                  {bucket.watched}/{bucket.total}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-[#14161B] border border-[#23262F] rounded-lg p-6">
          <h2 className="font-serif text-lg font-medium text-[#F3F2EE]">
            Top Genres Watched
          </h2>
          <p className="mt-0.5 text-xs text-[#8E919E]">
            Your most completed genres across the Top 500 canon
          </p>

          <div className="mt-5 space-y-3">
            {insights.genres.map((bucket) => (
              <div key={bucket.label} className="grid grid-cols-[96px_1fr_76px] items-center gap-3">
                <span className="text-xs text-[#D6D6D2] truncate">{bucket.label}</span>
                <div className="h-2 bg-[#22252F] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#86EFAC]"
                    style={{ width: `${bucket.percentage}%` }}
                  />
                </div>
                <span className="font-mono text-xs text-[#9A9CA6] text-right tabular-nums">
                  {bucket.watched}/{bucket.total}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Rating Distribution & Top Favorites */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-[#14161B] border border-[#23262F] rounded-lg p-6">
          <h2 className="font-serif text-lg font-medium text-[#F3F2EE]">
            Personal Score Distribution
          </h2>
          <p className="mt-0.5 text-xs text-[#8E919E]">
            How you’ve scored titles on the 1–10 scale
          </p>

          <div className="mt-5 space-y-2.5">
            {insights.ratingDistribution.map((row) => (
              <div key={row.score} className="grid grid-cols-[44px_1fr_36px] items-center gap-3">
                <span className="font-mono text-xs text-[#B7B9C2] tabular-nums">
                  {row.score}/10
                </span>
                <div className="h-2 bg-[#22252F] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#EAB308]"
                    style={{ width: `${(row.count / maxRatingCount) * 100}%` }}
                  />
                </div>
                <span className="font-mono text-xs text-[#9A9CA6] text-right tabular-nums">
                  {row.count}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-[#14161B] border border-[#23262F] rounded-lg p-6">
          <h2 className="font-serif text-lg font-medium text-[#F3F2EE]">
            Highest-Rated Favorites
          </h2>
          <p className="mt-0.5 text-xs text-[#8E919E]">
            Your top personally scored films and series
          </p>

          {insights.topFavorites.length === 0 ? (
            <p className="mt-6 text-sm text-[#8E919E]">
              Rate any movie or TV show from its details panel to populate your personal canon here.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-[#1E212A]">
              {insights.topFavorites.map(({ item, entry }) => (
                <li
                  key={item.id}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenDetail(item)}
                      className="text-sm font-medium text-[#F3F2EE] hover:text-[#F5C518] truncate block max-w-full text-left cursor-pointer"
                    >
                      {item.title}
                    </button>
                    <p className="text-xs text-[#8E919E] font-mono tabular-nums">
                      {item.type === 'movie' ? 'Movie' : 'TV'} {formatRank(item.rank)} · {item.year}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#F5C518] tabular-nums shrink-0">
                    <Star className="w-3 h-3 fill-[#F5C518]" aria-hidden="true" />
                    {entry.personalRating}/10
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Collection Management Footer */}
      <section className="pt-6 border-t border-[#23262F] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-medium text-[#F3F2EE]">Tracker Data Management</h2>
          <p className="text-xs text-[#8E919E] mt-0.5">
            {isAuthenticated
              ? `Synced to your cloud account${userEmail ? ` (${userEmail})` : ''}. Export JSON anytime for a portable backup.`
              : 'Sign in with Google to sync your progress across devices, or export JSON anytime for a portable backup.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenAccount}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#14161B] text-[#F5C518] border border-[#3B3318] hover:border-[#EAB308] rounded-md cursor-pointer"
          >
            <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isAuthenticated ? 'Cloud Account' : 'Sign In to Sync'}</span>
          </button>

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#14161B] text-[#FCA5A5] border border-[#442529] hover:bg-[#241517] rounded-md cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear All Progress</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                  setImportMessage({
                    kind: 'success',
                    text: 'Cleared all tracked entries. Starting from 0 / 500.',
                  });
                }}
                className="px-3 py-2 text-xs font-semibold bg-[#DC2626] text-white hover:bg-[#EF4444] rounded-md cursor-pointer"
              >
                Confirm Clear All
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-3 py-2 text-xs font-medium text-[#9A9CA6] hover:text-white cursor-pointer"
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
