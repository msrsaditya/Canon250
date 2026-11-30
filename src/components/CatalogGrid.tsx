import { memo } from 'react';
import { Bookmark, Check, Star } from 'lucide-react';
import type { MediaItem, TrackerState, UserEntry } from '../types/media';
import { PosterThumb } from './PosterThumb';
import {
  createEmptyEntry,
  formatItemRuntime,
  formatPersonalRating,
  formatTitleRatingDelta,
  formatYearSpan,
} from '../utils/trackerLogic';

const EMPTY_ENTRY: UserEntry = createEmptyEntry('');

interface CatalogGridProps {
  items: MediaItem[];
  trackerState: TrackerState;
  onToggleWatched: (item: MediaItem) => void;
  onToggleWatchlist: (item: MediaItem) => void;
  onOpenDetail: (item: MediaItem, tab?: 'overview' | 'log') => void;
  onResetFilters?: () => void;
}

interface CatalogGridCardProps {
  item: MediaItem;
  entry: UserEntry;
  onToggleWatched: (item: MediaItem) => void;
  onToggleWatchlist: (item: MediaItem) => void;
  onOpenDetail: (item: MediaItem, tab?: 'overview' | 'log') => void;
}

function getDeltaTone(personalRating: number, imdbRating: number): string {
  const diff = Math.round(personalRating * 10) - Math.round(imdbRating * 10);
  if (diff > 0) return 'text-[#86EFAC]';
  if (diff < 0) return 'text-[#FCA5A5]';
  return 'text-[#8E919E]';
}

const CatalogGridCard = memo(function CatalogGridCard({
  item,
  entry,
  onToggleWatched,
  onToggleWatchlist,
  onOpenDetail,
}: CatalogGridCardProps) {
  const runtimeText = item.runtimeMins !== null ? formatItemRuntime(item) : null;

  return (
    <article className="group flex flex-col">
      <button
        type="button"
        onClick={() => onOpenDetail(item, 'overview')}
        aria-label={`Inspect details for ${item.title}`}
        className="text-left block w-full cursor-pointer rounded-md focus-visible:outline-2"
      >
        <PosterThumb item={item} size="md" watched={entry.watched} />
      </button>

      <div className="mt-2.5 sm:mt-3 flex flex-col gap-1.5 sm:gap-1">
        <div className="flex items-baseline justify-between gap-2">
          <button
            type="button"
            onClick={() => onOpenDetail(item, 'overview')}
            className="text-left font-medium text-sm text-[#F3F2EE] group-hover:text-[#F5C518] transition-colors line-clamp-1 cursor-pointer"
          >
            {item.title}
          </button>
          <span className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[#F5C518] tabular-nums shrink-0">
            <Star className="w-3 h-3 fill-[#F5C518]" aria-hidden="true" />
            {item.imdbRating.toFixed(1)}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-1.5">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <p className="font-mono text-xs text-[#858894] tabular-nums truncate">
              {formatYearSpan(item)}
              {runtimeText ? ` · ${runtimeText}` : ''}
            </p>

            {entry.personalRating !== null && (
              <button
                type="button"
                onClick={() => onOpenDetail(item, 'log')}
                aria-label={`Edit your ${formatPersonalRating(entry.personalRating)} rating for ${item.title}`}
                className="sm:hidden inline-flex items-center gap-1 font-mono text-[11px] text-[#F3F2EE] px-1.5 py-0.5 rounded bg-[#1B1F29] tabular-nums shrink-0 cursor-pointer"
              >
                <span>{formatPersonalRating(entry.personalRating)}</span>
                <span className={getDeltaTone(entry.personalRating, item.imdbRating)}>
                  {formatTitleRatingDelta(entry.personalRating, item.imdbRating)}
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-1 sm:shrink-0">
            {entry.personalRating !== null && (
              <button
                type="button"
                onClick={() => onOpenDetail(item, 'log')}
                aria-label={`Edit your ${formatPersonalRating(entry.personalRating)} rating for ${item.title}`}
                className="hidden sm:inline-flex items-center gap-1 font-mono text-[11px] text-[#F3F2EE] px-1.5 py-1 rounded bg-[#1B1F29] hover:bg-[#252A37] tabular-nums cursor-pointer"
              >
                <span>{formatPersonalRating(entry.personalRating)}</span>
                <span className={getDeltaTone(entry.personalRating, item.imdbRating)}>
                  {formatTitleRatingDelta(entry.personalRating, item.imdbRating)}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onToggleWatched(item)}
              aria-pressed={entry.watched}
              aria-label={
                entry.watched
                  ? `Mark ${item.title} as unwatched`
                  : `Mark ${item.title} as watched`
              }
              title={entry.watched ? 'Watched' : 'Mark Watched'}
              className={`flex-1 sm:flex-none h-9 sm:w-7 sm:h-7 inline-flex items-center justify-center rounded-md sm:rounded border sm:border-transparent transition-all duration-150 active:scale-95 cursor-pointer ${
                entry.watched
                  ? 'text-[#86EFAC] bg-[#172E20] border-[#274F37]'
                  : 'text-[#B7B9C2] sm:text-[#7C808E] bg-[#12141A] sm:bg-transparent border-[#232631] hover:text-[#F3F2EE] hover:bg-[#191C24]'
              }`}
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onToggleWatchlist(item)}
              aria-pressed={entry.watchlist}
              aria-label={
                entry.watchlist
                  ? `Remove ${item.title} from watchlist`
                  : `Add ${item.title} to watchlist`
              }
              title={entry.watchlist ? 'In Watchlist' : 'Add to Watchlist'}
              className={`w-9 h-9 sm:w-7 sm:h-7 inline-flex items-center justify-center rounded-md sm:rounded border sm:border-transparent transition-all duration-150 active:scale-95 shrink-0 cursor-pointer ${
                entry.watchlist
                  ? 'text-[#FDE047] bg-[#2A2311] border-[#614D15]'
                  : 'text-[#858894] sm:text-[#7C808E] bg-[#12141A] sm:bg-transparent border-[#232631] hover:text-[#F3F2EE] hover:bg-[#191C24]'
              }`}
            >
              <Bookmark
                className={`w-3.5 h-3.5 ${entry.watchlist ? 'fill-[#FDE047]' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
});

export const CatalogGrid = memo(function CatalogGrid({
  items,
  trackerState,
  onToggleWatched,
  onToggleWatchlist,
  onOpenDetail,
  onResetFilters,
}: CatalogGridProps) {
  if (items.length === 0) {
    return (
      <div className="py-16 sm:py-20 px-6 text-center border-t border-[#1E212B]">
        <p className="font-serif text-xl text-[#F3F2EE]">No matches</p>
        {onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 min-h-[40px] px-4 py-2 text-xs font-medium bg-[#F3F2EE] text-[#0D0E11] hover:bg-white rounded-md transition-colors cursor-pointer"
          >
            Reset filters
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="pt-5 sm:pt-6 border-t border-[#1E212B] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-7 sm:gap-x-6 sm:gap-y-9">
      {items.map((item) => (
        <CatalogGridCard
          key={item.id}
          item={item}
          entry={trackerState.entries[item.id] ?? EMPTY_ENTRY}
          onToggleWatched={onToggleWatched}
          onToggleWatchlist={onToggleWatchlist}
          onOpenDetail={onOpenDetail}
        />
      ))}
    </div>
  );
});
