import { Bookmark, Check, Star } from 'lucide-react';
import type { MediaItem, TrackerState } from '../types/media';
import { PosterThumb } from './PosterThumb';
import { formatRuntime, formatYearSpan, getEntry } from '../utils/trackerLogic';

interface CatalogGridProps {
  items: MediaItem[];
  trackerState: TrackerState;
  onToggleWatched: (item: MediaItem) => void;
  onToggleWatchlist: (item: MediaItem) => void;
  onOpenDetail: (item: MediaItem) => void;
  onResetFilters?: () => void;
}

export function CatalogGrid({
  items,
  trackerState,
  onToggleWatched,
  onToggleWatchlist,
  onOpenDetail,
  onResetFilters,
}: CatalogGridProps) {
  if (items.length === 0) {
    return (
      <div className="py-16 px-6 text-center bg-[#14161B] border border-[#23262F] rounded-lg">
        <p className="font-serif text-xl text-[#F3F2EE]">No matching titles in this view</p>
        <p className="mt-2 text-sm text-[#9A9CA6]">
          Try clearing your search query or adjusting the status, genre, or decade filters.
        </p>
        {onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-5 px-4 py-2 text-sm font-medium bg-[#F3F2EE] text-[#0D0E11] hover:bg-white rounded-md transition-colors cursor-pointer"
          >
            Reset all filters
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
      {items.map((item) => {
        const entry = getEntry(trackerState, item.id);
        return (
          <article
            key={item.id}
            className="bg-[#14161B] border border-[#23262F] hover:border-[#343948] rounded-lg p-3.5 flex flex-col transition-colors"
          >
            <button
              type="button"
              onClick={() => onOpenDetail(item)}
              aria-label={`Inspect details for ${item.title}`}
              className="text-left block w-full cursor-pointer focus-visible:outline-2"
            >
              <PosterThumb item={item} size="md" />
            </button>

            <div className="mt-3.5 flex-1 flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onOpenDetail(item)}
                  className="text-left font-medium text-sm text-[#F3F2EE] hover:text-[#F5C518] transition-colors line-clamp-1 cursor-pointer"
                >
                  {item.title}
                </button>
                <span className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[#F5C518] tabular-nums shrink-0">
                  <Star className="w-3 h-3 fill-[#F5C518]" aria-hidden="true" />
                  {item.imdbRating.toFixed(1)}
                </span>
              </div>

              <p className="mt-1 text-xs text-[#8E919E] truncate">
                <span className="font-mono tabular-nums">{formatYearSpan(item)}</span>
                <span aria-hidden="true"> · </span>
                <span>{item.genres.slice(0, 2).join(' / ')}</span>
                <span aria-hidden="true"> · </span>
                <span className="font-mono tabular-nums">
                  {item.type === 'movie'
                    ? formatRuntime(item.runtimeMins)
                    : `${item.episodes} ep`}
                </span>
              </p>

              <div className="mt-3 pt-3 border-t border-[#1E212A] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onToggleWatched(item)}
                  aria-pressed={entry.watched}
                  aria-label={
                    entry.watched
                      ? `Mark ${item.title} as unwatched`
                      : `Mark ${item.title} as watched`
                  }
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                    entry.watched
                      ? 'bg-[#183022] text-[#86EFAC] border-[#29533A] hover:bg-[#1F3D2B]'
                      : 'bg-[#1A1D24] text-[#D6D6D2] border-[#2A2E3A] hover:border-[#444A5B] hover:text-white'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{entry.watched ? 'Watched' : 'Mark Watched'}</span>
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
                  className={`p-1.5 rounded-md border transition-colors shrink-0 cursor-pointer ${
                    entry.watchlist
                      ? 'bg-[#2C2512] text-[#FDE047] border-[#6B5416]'
                      : 'bg-[#1A1D24] text-[#8E919E] border-[#2A2E3A] hover:text-[#F3F2EE]'
                  }`}
                >
                  <Bookmark
                    className={`w-4 h-4 ${entry.watchlist ? 'fill-[#FDE047]' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
