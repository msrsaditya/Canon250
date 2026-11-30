import { useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Clock,
  Cloud,
  Download,
  Film,
  Star,
  Trash2,
  Tv,
  Upload,
} from 'lucide-react';
import type {
  CloudMutationResult,
  DivergenceItem,
  InsightsSummary,
  MediaItem,
  MediaType,
  TrackerState,
} from '../types/media';
import {
  formatCompletionPercent,
  formatListImdbAvg,
  formatListMeanAbsDiff,
  formatListPersonalAvg,
  formatListRatingDelta,
  formatPersonalRating,
  formatRank,
  formatTitleRatingDelta,
  formatTotalHours,
  formatYearSpan,
  hasEntryActivity,
  parseImportedTrackerState,
  serializeTrackerState,
} from '../utils/trackerLogic';
import { PosterThumb } from './PosterThumb';

interface InsightsViewProps {
  insights: InsightsSummary;
  initialFormat: MediaType;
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

type GenreSortMode = 'watched' | 'percentage';

function scoreToPercent(score: number): number {
  const clamped = Math.max(1, Math.min(10, score));
  return ((clamped - 1) / 9) * 100;
}

function DivergenceList({
  title,
  items,
  direction,
  onOpenDetail,
}: {
  title: string;
  items: DivergenceItem[];
  direction: 'over' | 'under';
  onOpenDetail: (item: MediaItem, tab?: 'overview' | 'log') => void;
}) {
  const isOver = direction === 'over';
  const maxAbsTenths = Math.max(10, ...items.map((d) => Math.abs(d.diffTenths)));

  return (
    <div className="space-y-3.5">
      <div className="flex items-center gap-2">
        {isOver ? (
          <ArrowUpRight className="w-4 h-4 text-[#86EFAC]" aria-hidden="true" />
        ) : (
          <ArrowDownRight className="w-4 h-4 text-[#FCA5A5]" aria-hidden="true" />
        )}
        <h3 className="text-xs font-medium text-[#B7B9C2]">{title}</h3>
      </div>

      {items.length === 0 ? (
        <p className="py-6 text-xs text-[#6F7382] font-mono">—</p>
      ) : (
        <ul className="space-y-2.5">
          {items.map((entry) => {
            const barWidth = Math.max(
              8,
              Math.min(100, (Math.abs(entry.diffTenths) / maxAbsTenths) * 100),
            );
            const deltaText = formatTitleRatingDelta(entry.personalRating, entry.imdbRating);

            return (
              <li key={entry.item.id}>
                <button
                  type="button"
                  onClick={() => onOpenDetail(entry.item, 'log')}
                  className="w-full group p-2.5 -mx-2.5 rounded-lg hover:bg-[#151821] transition-colors flex items-center gap-3 text-left cursor-pointer"
                >
                  <PosterThumb item={entry.item} size="sm" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-medium text-[#F3F2EE] group-hover:text-[#F5C518] truncate transition-colors">
                        {entry.item.title}
                      </span>
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums shrink-0 ${
                          isOver ? 'text-[#86EFAC]' : 'text-[#FCA5A5]'
                        }`}
                      >
                        {deltaText}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <div className="flex-1 h-1.5 bg-[#1B1E28] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            isOver ? 'bg-[#4ADE80]' : 'bg-[#F87171]'
                          }`}
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                      <span className="font-mono text-[11px] text-[#8E919E] tabular-nums shrink-0">
                        {formatPersonalRating(entry.personalRating)} vs {entry.imdbRating.toFixed(1)}
                      </span>
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function InsightsView({
  insights,
  initialFormat,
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
  const [activeFormat, setActiveFormat] = useState<MediaType>(initialFormat);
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

  const data = activeFormat === 'movie' ? insights.movies : insights.shows;
  const { summary } = data;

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
    setImportMessage({ kind: 'success', text: 'Backup exported.' });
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
                ? 'Already up to date.'
                : `Merged ${updated} ${updated === 1 ? 'title' : 'titles'}.`,
          });
        } else {
          setImportMessage({
            kind: 'success',
            text: `Restored ${pendingImport.activeCount} tracked titles.`,
          });
        }
        setPendingImport(null);
      } else {
        setImportMessage({
          kind: 'error',
          text: result.partial
            ? result.message ?? 'Partially synced — retry to finish.'
            : 'Could not sync backup.',
        });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const sortedGenres = useMemo(() => {
    const list = [...data.genres];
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
  }, [data.genres, genreSort]);

  const visibleGenres = showAllGenres ? sortedGenres : sortedGenres.slice(0, 10);

  const completionPctText = formatCompletionPercent(summary.watched, summary.total, 1);
  const personalAvgText = formatListPersonalAvg(summary, 2);
  const imdbAvgText = formatListImdbAvg(summary, 2);
  const ratingDeltaText = formatListRatingDelta(summary, 2);
  const meanAbsDiffText = formatListMeanAbsDiff(summary, 2);
  const agreementPctText =
    summary.ratedCount > 0
      ? formatCompletionPercent(summary.agreedCount, summary.ratedCount, 0)
      : '—';

  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - Math.min(100, summary.percentage) / 100);

  const maxDistCount = Math.max(1, ...data.ratingDistribution.map((r) => r.count));
  const movieTimePct =
    summary.totalCatalogMinutes > 0
      ? Math.min(100, (summary.totalMinutesWatched / summary.totalCatalogMinutes) * 100)
      : 0;

  const avgUserPos =
    summary.personalAvgRating !== null ? scoreToPercent(summary.personalAvgRating) : null;
  const avgImdbPos =
    summary.imdbAvgOfRated !== null ? scoreToPercent(summary.imdbAvgOfRated) : null;
  const biasPositive = summary.ratingDelta !== null && summary.ratingDelta > 0;
  const biasNegative = summary.ratingDelta !== null && summary.ratingDelta < 0;

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* Header + Dedicated Movies / TV Shows Switcher */}
      <section className="space-y-5 border-b border-[#1E212B]">
        <div className="flex items-center justify-between gap-4">
          <h1 className="font-serif text-[28px] leading-[1.15] sm:text-4xl font-medium tracking-tight text-[#F3F2EE]">
            Insights
          </h1>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExport}
              aria-label="Export JSON backup"
              title="Export JSON"
              className="min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-transparent text-[#B7B9C2] border border-[#252935] hover:border-[#494F62] hover:text-white rounded-md transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Export</span>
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
              aria-label="Import JSON backup"
              title="Import JSON"
              className="min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-transparent text-[#B7B9C2] border border-[#252935] hover:border-[#494F62] hover:text-white disabled:opacity-50 rounded-md transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">
                {busyAction === 'import' ? 'Importing…' : 'Import'}
              </span>
            </button>
          </div>
        </div>

        {/* Dedicated Format Switcher Tabs (Isolated Movies 250 vs TV Shows 250) */}
        <div
          role="tablist"
          aria-label="Insights format"
          className="flex items-center gap-6 sm:gap-8"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeFormat === 'movie'}
            onClick={() => {
              setActiveFormat('movie');
              setShowAllGenres(false);
            }}
            className={`relative min-h-[44px] py-2.5 inline-flex items-center gap-2 text-sm font-medium transition-colors cursor-pointer ${
              activeFormat === 'movie'
                ? 'text-[#F3F2EE]'
                : 'text-[#858894] hover:text-[#D6D6D2]'
            }`}
          >
            <Film className="w-4 h-4" aria-hidden="true" />
            <span>Movies</span>
            <span className="font-mono text-xs text-[#F5C518] tabular-nums">
              {insights.movies.summary.watched}/250
            </span>
            {activeFormat === 'movie' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-[2px] bg-[#EAB308]"
              />
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeFormat === 'tv'}
            onClick={() => {
              setActiveFormat('tv');
              setShowAllGenres(false);
            }}
            className={`relative min-h-[44px] py-2.5 inline-flex items-center gap-2 text-sm font-medium transition-colors cursor-pointer ${
              activeFormat === 'tv'
                ? 'text-[#F3F2EE]'
                : 'text-[#858894] hover:text-[#D6D6D2]'
            }`}
          >
            <Tv className="w-4 h-4" aria-hidden="true" />
            <span>TV Shows</span>
            <span className="font-mono text-xs text-[#F5C518] tabular-nums">
              {insights.shows.summary.watched}/250
            </span>
            {activeFormat === 'tv' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-[2px] bg-[#EAB308]"
              />
            )}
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
              {pendingImport.fileName}
            </p>
            <p className="text-xs text-[#9A9CA6] font-mono tabular-nums">
              {pendingImport.activeCount} tracked · {pendingImport.watchedCount} watched ·{' '}
              {pendingImport.watchlistCount} watchlist
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={busyAction !== null || cloudMutationBlocked}
              onClick={() => handleConfirmImport('merge')}
              className="min-h-[40px] sm:min-h-0 px-3.5 py-2 text-xs font-semibold bg-[#EAB308] text-[#0D0E11] hover:bg-[#F5C518] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
            >
              Merge
            </button>
            <button
              type="button"
              disabled={busyAction !== null || cloudMutationBlocked}
              onClick={() => handleConfirmImport('replace')}
              className="min-h-[40px] sm:min-h-0 px-3.5 py-2 text-xs font-medium bg-transparent text-[#FCA5A5] border border-[#5B252A] hover:bg-[#2B1719] disabled:opacity-60 rounded-md transition-colors cursor-pointer"
            >
              Replace All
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

      {/* Hero Visual Cards: Completion + Taste Divergence */}
      <section
        role="tabpanel"
        aria-label={activeFormat === 'movie' ? 'Movies insights' : 'TV Shows insights'}
        className="space-y-8 sm:space-y-10"
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
          {/* Card 1: Completion Donut + Movie Runtime (Movies only) */}
          <div className="rounded-xl bg-[#13161D] border border-[#1F232F] p-5 sm:p-6 flex flex-col justify-between gap-6">
            <div className="flex items-center gap-5 sm:gap-6">
              <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
                <svg
                  width="112"
                  height="112"
                  viewBox="0 0 112 112"
                  aria-hidden="true"
                  className="-rotate-90"
                >
                  <circle
                    cx="56"
                    cy="56"
                    r={ringRadius}
                    fill="none"
                    stroke="#1E222E"
                    strokeWidth="7"
                  />
                  <circle
                    cx="56"
                    cy="56"
                    r={ringRadius}
                    fill="none"
                    stroke="#EAB308"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className="transition-[stroke-dashoffset] duration-500 ease-out"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center font-mono tabular-nums">
                  <span className="text-xl font-semibold text-[#F3F2EE]">
                    {completionPctText}
                  </span>
                  <span className="text-[11px] text-[#858894]">
                    {summary.watched}/{summary.total}
                  </span>
                </div>
              </div>

              <div className="min-w-0 flex-1 space-y-3">
                <div className="grid grid-cols-2 gap-3 font-mono tabular-nums">
                  <div>
                    <p className="text-[11px] text-[#7C808E]">Remaining</p>
                    <p className="mt-0.5 text-lg font-semibold text-[#F3F2EE]">
                      {summary.unwatched}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#7C808E]">Watchlist</p>
                    <p className="mt-0.5 text-lg font-semibold text-[#F5C518]">
                      {summary.watchlist}
                    </p>
                  </div>
                </div>

                {/* Watch time shown STRICTLY for Movies */}
                {activeFormat === 'movie' && (
                  <div className="pt-2.5 border-t border-[#1E222E] space-y-1.5">
                    <div className="flex items-center justify-between font-mono text-xs tabular-nums">
                      <span className="inline-flex items-center gap-1.5 text-[#D6D6D2]">
                        <Clock className="w-3.5 h-3.5 text-[#F5C518]" aria-hidden="true" />
                        {formatTotalHours(summary.totalMinutesWatched)}
                      </span>
                      <span className="text-[#7C808E]">
                        {formatTotalHours(summary.remainingMinutes)} left
                      </span>
                    </div>
                    <div className="h-1.5 bg-[#1D212C] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#EAB308] rounded-full transition-[width] duration-500 ease-out"
                        style={{ width: `${movieTimePct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Actionable Next Unwatched Strip */}
            {data.highestUnwatched && (
              <button
                type="button"
                onClick={() => onOpenDetail(data.highestUnwatched!, 'overview')}
                className="group pt-4 border-t border-[#1E222E] flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div className="min-w-0 flex items-center gap-2.5">
                  <span className="font-mono text-xs text-[#F5C518] tabular-nums shrink-0">
                    Next {formatRank(data.highestUnwatched.rank)}
                  </span>
                  <span className="text-sm font-medium text-[#F3F2EE] group-hover:text-[#F5C518] truncate transition-colors">
                    {data.highestUnwatched.title}
                  </span>
                </div>
                <ArrowRight
                  className="w-4 h-4 text-[#7C808E] group-hover:text-[#F5C518] group-hover:translate-x-0.5 transition-all shrink-0"
                  aria-hidden="true"
                />
              </button>
            )}
          </div>

          {/* Card 2: Rating Divergence vs IMDb */}
          <div className="rounded-xl bg-[#13161D] border border-[#1F232F] p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[#8E919E]">My Avg</p>
                <p className="mt-1 font-serif text-3xl sm:text-4xl font-medium text-[#F3F2EE] tabular-nums">
                  {personalAvgText ?? '—'}
                </p>
              </div>

              <div className="text-right">
                <p className="text-xs font-medium text-[#8E919E]">IMDb Avg</p>
                <p className="mt-1 font-mono text-2xl sm:text-3xl font-semibold text-[#F5C518] tabular-nums">
                  {imdbAvgText ?? '—'}
                </p>
              </div>
            </div>

            {/* Visual 1-10 Dual-Marker Divergence Bar */}
            <div className="space-y-1.5">
              <div aria-hidden="true" className="relative h-5 flex items-center">
                <div className="w-full h-1.5 rounded-full bg-[#1C1F2B]" />
                {avgUserPos !== null && avgImdbPos !== null && (
                  <>
                    <div
                      className={`absolute h-1.5 rounded-full ${
                        biasPositive
                          ? 'bg-[#4ADE80]/80'
                          : biasNegative
                            ? 'bg-[#F87171]/80'
                            : 'bg-[#8E919E]'
                      }`}
                      style={{
                        left: `${Math.min(avgImdbPos, avgUserPos)}%`,
                        width: `${Math.max(1.5, Math.abs(avgUserPos - avgImdbPos))}%`,
                      }}
                    />
                    <div
                      className="absolute w-2.5 h-2.5 -translate-x-1/2 rotate-45 bg-[#F5C518] border border-[#0D0E11]"
                      style={{ left: `${avgImdbPos}%` }}
                    />
                    <div
                      className={`absolute w-3.5 h-3.5 -translate-x-1/2 rounded-full border-2 border-[#0D0E11] ${
                        biasPositive
                          ? 'bg-[#86EFAC]'
                          : biasNegative
                            ? 'bg-[#FCA5A5]'
                            : 'bg-[#F3F2EE]'
                      }`}
                      style={{ left: `${avgUserPos}%` }}
                    />
                  </>
                )}
              </div>
              <div className="flex items-center justify-between font-mono text-[10px] text-[#6F7382] tabular-nums">
                <span>1.0</span>
                <span>{summary.ratedCount} rated</span>
                <span>10.0</span>
              </div>
            </div>

            {/* 3 Actionable Divergence Metrics */}
            <div className="pt-4 border-t border-[#1E222E] grid grid-cols-3 gap-3 font-mono tabular-nums">
              <div>
                <p className="text-[11px] text-[#7C808E]">Bias</p>
                <p
                  className={`mt-0.5 text-sm sm:text-base font-semibold ${
                    biasPositive
                      ? 'text-[#86EFAC]'
                      : biasNegative
                        ? 'text-[#FCA5A5]'
                        : 'text-[#D6D6D2]'
                  }`}
                >
                  {ratingDeltaText ?? '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#7C808E]">Avg Distance</p>
                <p className="mt-0.5 text-sm sm:text-base font-semibold text-[#F3F2EE]">
                  {meanAbsDiffText !== null ? `±${meanAbsDiffText}` : '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#7C808E]">Within ±0.5</p>
                <p className="mt-0.5 text-sm sm:text-base font-semibold text-[#F3F2EE]">
                  {agreementPctText}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Biggest Divergences from IMDb */}
        {(data.highestOverImdb.length > 0 || data.lowestUnderImdb.length > 0) && (
          <section className="pt-2 space-y-5">
            <h2 className="font-serif text-xl sm:text-2xl font-medium text-[#F3F2EE]">
              Biggest Divergences
            </h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
              <DivergenceList
                title="Higher than IMDb"
                items={data.highestOverImdb}
                direction="over"
                onOpenDetail={onOpenDetail}
              />
              <DivergenceList
                title="Lower than IMDb"
                items={data.lowestUnderImdb}
                direction="under"
                onOpenDetail={onOpenDetail}
              />
            </div>
          </section>
        )}

        {/* Visual Score Distribution Histogram + Top Rated */}
        <section className="pt-6 border-t border-[#1E212B] grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-12">
          <div>
            <div className="flex items-baseline justify-between">
              <h2 className="font-serif text-xl sm:text-2xl font-medium text-[#F3F2EE]">
                Score Distribution
              </h2>
              <span className="font-mono text-xs text-[#7C808E] tabular-nums">
                {summary.ratedCount} rated
              </span>
            </div>

            <div className="mt-6 h-44 px-1 flex items-end justify-between gap-1.5 sm:gap-2.5">
              {data.ratingDistribution.map((row) => {
                const heightPct =
                  row.count > 0 ? Math.max(8, (row.count / maxDistCount) * 100) : 0;
                return (
                  <div
                    key={row.score}
                    title={`${row.rangeLabel}: ${row.count}`}
                    className="flex-1 h-full flex flex-col items-center justify-end gap-1.5"
                  >
                    <span className="font-mono text-[10px] text-[#8E919E] tabular-nums h-3.5">
                      {row.count > 0 ? row.count : ''}
                    </span>
                    <div className="w-full flex-1 flex items-end bg-[#141720] rounded-t-sm overflow-hidden">
                      <div
                        className="w-full bg-gradient-to-t from-[#CA8A04] to-[#F5C518] rounded-t-sm transition-[height] duration-300 ease-out"
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="font-mono text-[11px] text-[#858894] tabular-nums">
                      {row.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <h2 className="font-serif text-xl sm:text-2xl font-medium text-[#F3F2EE]">
              Top Rated
            </h2>

            {data.topFavorites.length === 0 ? (
              <p className="mt-6 text-xs font-mono text-[#6F7382]">
                Rate any {activeFormat === 'movie' ? 'movie' : 'show'} to build your chart.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-[#181B23]">
                {data.topFavorites.map(({ item, personalRating, diffTenths }) => {
                  const delta = formatTitleRatingDelta(personalRating, item.imdbRating);
                  return (
                    <li
                      key={item.id}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenDetail(item, 'overview')}
                        className="flex items-center gap-3 min-w-0 text-left group cursor-pointer"
                      >
                        <PosterThumb item={item} size="sm" />
                        <div className="min-w-0">
                          <span className="text-sm font-medium text-[#F3F2EE] group-hover:text-[#F5C518] truncate block transition-colors">
                            {item.title}
                          </span>
                          <span className="font-mono text-xs text-[#7C808E] tabular-nums">
                            {formatRank(item.rank)} · {formatYearSpan(item)}
                          </span>
                        </div>
                      </button>

                      <div className="flex items-center gap-2 font-mono text-xs tabular-nums shrink-0">
                        <span className="inline-flex items-center gap-1 font-semibold text-[#F5C518]">
                          <Star className="w-3 h-3 fill-[#F5C518]" aria-hidden="true" />
                          {formatPersonalRating(personalRating)}
                        </span>
                        <span
                          className={
                            diffTenths > 0
                              ? 'text-[#86EFAC]'
                              : diffTenths < 0
                                ? 'text-[#FCA5A5]'
                                : 'text-[#6F7382]'
                          }
                        >
                          {delta}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Decades & Genres Completion Bars */}
        <section className="pt-6 border-t border-[#1E212B] grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-12">
          <div>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-serif text-xl sm:text-2xl font-medium text-[#F3F2EE]">
                Decades
              </h2>
              {data.topGapDecade && (
                <span className="font-mono text-[11px] text-[#7C808E] tabular-nums">
                  Gap: {data.topGapDecade.label}
                </span>
              )}
            </div>

            <div className="mt-5 space-y-3">
              {data.decades.map((bucket) => (
                <div
                  key={bucket.label}
                  className="grid grid-cols-[44px_1fr_92px] items-center gap-3"
                >
                  <span className="font-mono text-xs text-[#B7B9C2] tabular-nums">
                    {bucket.label}
                  </span>
                  <div className="h-1.5 bg-[#1C1F28] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#EAB308] rounded-full transition-[width] duration-300"
                      style={{ width: `${Math.min(100, bucket.percentage)}%` }}
                    />
                  </div>
                  <span className="font-mono text-xs text-[#858894] text-right tabular-nums whitespace-nowrap">
                    {bucket.watched}/{bucket.total}{' '}
                    <span className="text-[#646875]">
                      {formatCompletionPercent(bucket.watched, bucket.total, 0)}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-serif text-xl sm:text-2xl font-medium text-[#F3F2EE]">
                Genres
              </h2>

              <div
                role="group"
                aria-label="Sort genres"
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
                  Count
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
                  %
                </button>
              </div>
            </div>

            <div className="mt-5 space-y-3">
              {visibleGenres.map((bucket) => (
                <div
                  key={bucket.label}
                  className="grid grid-cols-[84px_1fr_92px] sm:grid-cols-[96px_1fr_96px] items-center gap-3"
                >
                  <span className="text-xs text-[#D6D6D2] truncate">{bucket.label}</span>
                  <div className="h-1.5 bg-[#1C1F28] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#86EFAC] rounded-full transition-[width] duration-300"
                      style={{ width: `${Math.min(100, bucket.percentage)}%` }}
                    />
                  </div>
                  <span className="font-mono text-xs text-[#858894] text-right tabular-nums whitespace-nowrap">
                    {bucket.watched}/{bucket.total}{' '}
                    <span className="text-[#646875]">
                      {formatCompletionPercent(bucket.watched, bucket.total, 0)}
                    </span>
                  </span>
                </div>
              ))}
            </div>

            {sortedGenres.length > 10 && (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => setShowAllGenres((prev) => !prev)}
                  className="text-xs font-medium text-[#F5C518] hover:underline cursor-pointer"
                >
                  {showAllGenres ? 'Show fewer' : `All ${sortedGenres.length} genres`}
                </button>
              </div>
            )}
          </div>
        </section>
      </section>

      {/* Minimal Data Footer */}
      <section className="pt-6 border-t border-[#1E212B] flex flex-wrap items-center justify-between gap-3">
        <span className="font-mono text-xs text-[#7C808E] truncate">
          {isAuthenticated && userEmail ? userEmail : 'Local storage'}
        </span>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenAccount}
            className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-transparent text-[#F5C518] border border-[#3B3318] hover:border-[#EAB308] rounded-md transition-colors cursor-pointer"
          >
            <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isAuthenticated ? 'Account' : 'Sync'}</span>
          </button>

          {!confirmClear ? (
            <button
              type="button"
              disabled={busyAction !== null || cloudMutationBlocked}
              onClick={() => setConfirmClear(true)}
              className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-transparent text-[#FCA5A5] border border-[#442529] hover:bg-[#241517] disabled:opacity-50 rounded-md transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset</span>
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
                        text: 'Cleared all progress.',
                      });
                    } else {
                      setImportMessage({
                        kind: 'error',
                        text: result.partial
                          ? result.message ?? 'Partially cleared — retry to finish.'
                          : 'Could not clear progress.',
                      });
                    }
                  } finally {
                    setBusyAction(null);
                  }
                }}
                className="min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold bg-[#DC2626] text-white hover:bg-[#EF4444] disabled:opacity-60 rounded-md cursor-pointer"
              >
                {busyAction === 'clear' ? 'Clearing…' : 'Confirm Reset'}
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => setConfirmClear(false)}
                className="min-h-[40px] sm:min-h-0 px-2.5 py-1.5 text-xs font-medium text-[#8E919E] hover:text-white disabled:opacity-50 cursor-pointer"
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
