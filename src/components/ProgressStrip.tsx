import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { ListSummary, MediaType } from '../types/media';
import {
  formatCompletionPercent,
  formatEpisodesTimeSummary,
  formatListImdbAvg,
  formatListPersonalAvg,
  formatListRatingDelta,
  formatTotalHours,
} from '../utils/trackerLogic';

interface ProgressStripProps {
  mediaType: MediaType;
  summary: ListSummary;
}

export function ProgressStrip({ mediaType, summary }: ProgressStripProps) {
  const [statsExpanded, setStatsExpanded] = useState(false);

  const title = mediaType === 'movie' ? 'IMDb Top 250 Movies' : 'IMDb Top 250 TV Shows';
  const queuedUnit =
    mediaType === 'movie'
      ? summary.watchlist === 1
        ? 'movie'
        : 'movies'
      : summary.watchlist === 1
        ? 'show'
        : 'shows';

  const completionPercentText = formatCompletionPercent(summary.watched, summary.total, 1);
  const personalAvgText = formatListPersonalAvg(summary, 2);
  const imdbAvgText = formatListImdbAvg(summary, 2);
  const ratingDeltaText = formatListRatingDelta(summary, 2);

  return (
    <section
      aria-label={`${title} progress summary`}
      className="pb-5 sm:pb-6 border-b border-[#1E212B]"
    >
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2.5 sm:gap-4">
        <h1
          className="font-serif text-[28px] leading-[1.15] sm:text-4xl font-medium tracking-tight text-[#F3F2EE]"
          style={{ textWrap: 'balance' }}
        >
          {title}
        </h1>

        <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
          <p className="font-mono text-xs sm:text-sm text-[#D6D6D2] tabular-nums">
            <span className="text-[#F5C518] font-medium">{summary.watched}</span>
            <span className="text-[#6F7382]"> / {summary.total}</span>
            <span className="text-[#8E919E]"> watched · {completionPercentText}</span>
          </p>

          <button
            type="button"
            onClick={() => setStatsExpanded((prev) => !prev)}
            aria-expanded={statsExpanded}
            aria-controls="progress-stats-panel"
            className="inline-flex items-center gap-1 min-h-[36px] px-2 -mr-2 text-xs font-medium text-[#8E919E] hover:text-[#F3F2EE] transition-colors whitespace-nowrap cursor-pointer"
          >
            <span>Stats</span>
            {statsExpanded ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <div
        role="progressbar"
        aria-label={`${title} completion`}
        aria-valuenow={summary.watched}
        aria-valuemin={0}
        aria-valuemax={summary.total}
        className="mt-3.5 sm:mt-4 h-1 w-full bg-[#1C1F28] rounded-full overflow-hidden"
      >
        <div
          className="h-full bg-[#EAB308] transition-[width] duration-300 ease-out"
          style={{ width: `${Math.min(100, summary.percentage)}%` }}
        />
      </div>

      {statsExpanded && (
        <dl
          id="progress-stats-panel"
          className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 max-w-2xl"
        >
          <div>
            <dt className="text-xs text-[#858894]">
              {mediaType === 'tv' ? 'Episodes logged' : 'Time logged'}
            </dt>
            <dd className="mt-1 font-mono text-sm sm:text-base font-medium text-[#F3F2EE] tabular-nums">
              {mediaType === 'tv'
                ? formatEpisodesTimeSummary(summary)
                : formatTotalHours(summary.totalMinutesWatched)}
            </dd>
            {mediaType === 'movie' && summary.rewatchesLogged > 0 && (
              <dd className="mt-0.5 font-mono text-[11px] text-[#7C808E] tabular-nums">
                {summary.totalViewings} viewings ({summary.rewatchesLogged}{' '}
                {summary.rewatchesLogged === 1 ? 'rewatch' : 'rewatches'})
              </dd>
            )}
            {mediaType === 'tv' && summary.episodesWithoutRuntime > 0 && summary.totalMinutesWatched > 0 && (
              <dd className="mt-0.5 font-mono text-[11px] text-[#7C808E] tabular-nums">
                {summary.episodesWithoutRuntime} ep without listed runtime
              </dd>
            )}
          </div>
          <div>
            <dt className="text-xs text-[#858894]">My average</dt>
            <dd className="mt-1 font-mono text-sm sm:text-base font-medium text-[#F3F2EE] tabular-nums">
              {personalAvgText !== null ? `${personalAvgText}/10` : '—'}
            </dd>
            {imdbAvgText !== null && ratingDeltaText !== null && (
              <dd className="mt-0.5 font-mono text-[11px] text-[#7C808E] tabular-nums">
                IMDb {imdbAvgText} · {ratingDeltaText} ({summary.ratedCount}{' '}
                {summary.ratedCount === 1 ? 'rated' : 'rated'})
              </dd>
            )}
          </div>
          <div>
            <dt className="text-xs text-[#858894]">Watchlist</dt>
            <dd className="mt-1 font-mono text-sm sm:text-base font-medium text-[#F3F2EE] tabular-nums">
              {summary.watchlist} {queuedUnit}
            </dd>
            <dd className="mt-0.5 font-mono text-[11px] text-[#7C808E] tabular-nums">
              {summary.unwatched} remaining
            </dd>
          </div>
        </dl>
      )}
    </section>
  );
}
