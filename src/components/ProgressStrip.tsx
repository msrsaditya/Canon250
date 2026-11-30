import { Bookmark, Check, Clock, Star } from 'lucide-react';
import type { ListSummary, MediaType } from '../types/media';
import {
  formatCompletionPercent,
  formatListPersonalAvg,
  formatListRatingDelta,
  formatTotalHours,
} from '../utils/trackerLogic';

interface ProgressStripProps {
  mediaType: MediaType;
  summary: ListSummary;
}

export function ProgressStrip({ mediaType, summary }: ProgressStripProps) {
  const title = mediaType === 'movie' ? 'IMDb Top 250 Movies' : 'IMDb Top 250 TV Shows';
  const completionPercentText = formatCompletionPercent(summary.watched, summary.total, 1);
  const personalAvgText = formatListPersonalAvg(summary, 2);
  const ratingDeltaText = formatListRatingDelta(summary, 2);

  const ringRadius = 17;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const clampedPct = Math.min(100, Math.max(0, summary.percentage));
  const strokeDashoffset = ringCircumference * (1 - clampedPct / 100);

  const deltaIsPos = summary.ratingDelta !== null && summary.ratingDelta > 0;
  const deltaIsNeg = summary.ratingDelta !== null && summary.ratingDelta < 0;

  return (
    <section
      aria-label={`${title} progress summary`}
      className="pb-5 sm:pb-6 border-b border-[#1E212B]"
    >
      {/* Top row: Editorial Title + Compact SVG Progress Ring */}
      <div className="flex items-center justify-between gap-4">
        <h1
          className="font-serif text-[26px] leading-[1.12] sm:text-4xl font-medium tracking-tight text-[#F3F2EE]"
          style={{ textWrap: 'balance' }}
        >
          {title}
        </h1>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right font-mono tabular-nums">
            <p className="text-sm sm:text-base font-medium text-[#F3F2EE] leading-none">
              <span className="text-[#F5C518]">{summary.watched}</span>
              <span className="text-[#6F7382]">/{summary.total}</span>
            </p>
            <p className="mt-1 text-[11px] text-[#8E919E] leading-none">
              {completionPercentText}
            </p>
          </div>

          <svg
            width="42"
            height="42"
            viewBox="0 0 42 42"
            aria-hidden="true"
            className="shrink-0 -rotate-90"
          >
            <circle
              cx="21"
              cy="21"
              r={ringRadius}
              fill="none"
              stroke="#1C1F28"
              strokeWidth="3"
            />
            <circle
              cx="21"
              cy="21"
              r={ringRadius}
              fill="none"
              stroke="#EAB308"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-[stroke-dashoffset] duration-300 ease-out"
            />
          </svg>
        </div>
      </div>

      {/* Hairline visual progress rail */}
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
          style={{ width: `${clampedPct}%` }}
        />
      </div>

      {/* Ultra-clean visual icon-first metric strip (zero verbose text) */}
      <div className="mt-3.5 flex flex-wrap items-center gap-x-5 sm:gap-x-7 gap-y-2 font-mono text-xs tabular-nums">
        {mediaType === 'movie' ? (
          <div className="inline-flex items-center gap-1.5 text-[#D6D6D2]" title="Watch time logged">
            <Clock className="w-3.5 h-3.5 text-[#8E919E]" aria-hidden="true" />
            <span>{formatTotalHours(summary.totalMinutesWatched)}</span>
            {summary.remainingMinutes > 0 && (
              <span className="text-[#6F7382]">
                / {formatTotalHours(summary.totalCatalogMinutes)}
              </span>
            )}
          </div>
        ) : (
          <div className="inline-flex items-center gap-1.5 text-[#D6D6D2]" title="Unwatched remaining">
            <Check className="w-3.5 h-3.5 text-[#86EFAC]" aria-hidden="true" />
            <span>{summary.unwatched} left</span>
          </div>
        )}

        <div className="inline-flex items-center gap-1.5 text-[#D6D6D2]" title="Personal average vs IMDb">
          <Star className="w-3.5 h-3.5 text-[#F5C518] fill-[#F5C518]" aria-hidden="true" />
          <span>{personalAvgText ?? '—'}</span>
          {ratingDeltaText !== null && (
            <span
              className={
                deltaIsPos
                  ? 'text-[#86EFAC]'
                  : deltaIsNeg
                    ? 'text-[#FCA5A5]'
                    : 'text-[#8E919E]'
              }
            >
              {ratingDeltaText}
            </span>
          )}
        </div>

        <div className="inline-flex items-center gap-1.5 text-[#D6D6D2]" title="Queued in watchlist">
          <Bookmark className="w-3.5 h-3.5 text-[#F5C518]" aria-hidden="true" />
          <span>{summary.watchlist}</span>
        </div>
      </div>
    </section>
  );
}
