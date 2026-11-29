import type { ListSummary, MediaType } from '../types/media';
import { formatTotalHours } from '../utils/trackerLogic';

interface ProgressStripProps {
  mediaType: MediaType;
  summary: ListSummary;
}

export function ProgressStrip({ mediaType, summary }: ProgressStripProps) {
  const title = mediaType === 'movie' ? 'IMDb Top 250 Movies' : 'IMDb Top 250 TV Shows';
  const queuedUnit =
    mediaType === 'movie'
      ? summary.watchlist === 1
        ? 'film'
        : 'films'
      : 'series';

  return (
    <section
      aria-label={`${title} progress summary`}
      className="bg-[#14161B] border border-[#23262F] rounded-lg px-4 py-4 sm:px-6 sm:py-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 lg:gap-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h1 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-[#F3F2EE]">
              {title}
            </h1>
            <p className="font-mono text-sm text-[#F5C518] tabular-nums">
              {summary.watched} / {summary.total} watched · {summary.percentage.toFixed(1)}%
            </p>
          </div>

          <div
            role="progressbar"
            aria-label={`${title} completion`}
            aria-valuenow={summary.watched}
            aria-valuemin={0}
            aria-valuemax={summary.total}
            className="mt-3 h-1.5 w-full bg-[#23262F] rounded-full overflow-hidden"
          >
            <div
              className="h-full bg-[#EAB308] transition-[width] duration-300 ease-out"
              style={{ width: `${Math.min(100, summary.percentage)}%` }}
            />
          </div>
        </div>

        <dl className="grid grid-cols-3 gap-4 sm:gap-8 lg:pl-8 lg:border-l lg:border-[#23262F] shrink-0">
          <div>
            <dt className="text-xs text-[#9A9CA6]">Time logged</dt>
            <dd className="mt-1 font-mono text-base sm:text-lg font-medium text-[#F3F2EE] tabular-nums">
              {formatTotalHours(summary.totalMinutesWatched)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#9A9CA6]">My average</dt>
            <dd className="mt-1 font-mono text-base sm:text-lg font-medium text-[#F3F2EE] tabular-nums">
              {summary.personalAvgRating !== null ? `${summary.personalAvgRating.toFixed(1)}/10` : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#9A9CA6]">Queued</dt>
            <dd className="mt-1 font-mono text-base sm:text-lg font-medium text-[#F3F2EE] tabular-nums">
              {summary.watchlist} {queuedUnit}
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
