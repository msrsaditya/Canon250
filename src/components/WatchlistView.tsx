import { useMemo, useState } from 'react';
import { Check, Star, Trash2 } from 'lucide-react';
import type { MediaItem, TrackerState } from '../types/media';
import { PosterThumb } from './PosterThumb';
import {
  formatItemRuntime,
  formatPersonalRating,
  formatRank,
  formatYearSpan,
  getEntry,
} from '../utils/trackerLogic';

interface WatchlistViewProps {
  allItems: MediaItem[];
  trackerState: TrackerState;
  onToggleWatched: (item: MediaItem) => void;
  onToggleWatchlist: (item: MediaItem) => void;
  onOpenDetail: (item: MediaItem, tab?: 'overview' | 'log') => void;
  onBrowseCatalog: () => void;
}

export function WatchlistView({
  allItems,
  trackerState,
  onToggleWatched,
  onToggleWatchlist,
  onOpenDetail,
  onBrowseCatalog,
}: WatchlistViewProps) {
  const [typeFilter, setTypeFilter] = useState<'all' | 'movie' | 'tv'>('all');
  const [sortBy, setSortBy] = useState<'rank' | 'rating' | 'runtime'>('rank');

  const watchlistItems = useMemo(() => {
    const queued = allItems.filter((item) => {
      if (!trackerState.entries[item.id]?.watchlist) return false;
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      return true;
    });

    return [...queued].sort((a, b) => {
      if (sortBy === 'rating') return b.imdbRating - a.imdbRating || a.rank - b.rank;
      if (sortBy === 'runtime') {
        const aMins = a.runtimeMins ?? Number.POSITIVE_INFINITY;
        const bMins = b.runtimeMins ?? Number.POSITIVE_INFINITY;
        return aMins - bMins || a.rank - b.rank;
      }
      return a.rank - b.rank;
    });
  }, [allItems, trackerState, typeFilter, sortBy]);

  const totalMovieCount = allItems.filter(
    (i) => i.type === 'movie' && trackerState.entries[i.id]?.watchlist,
  ).length;
  const totalTvCount = allItems.filter(
    (i) => i.type === 'tv' && trackerState.entries[i.id]?.watchlist,
  ).length;

  return (
    <div className="space-y-6 sm:space-y-8">
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 sm:pb-6 border-b border-[#1E212B]">
        <div className="flex items-baseline gap-3">
          <h1 className="font-serif text-[28px] leading-[1.15] sm:text-4xl font-medium tracking-tight text-[#F3F2EE]">
            Watchlist
          </h1>
          <span className="font-mono text-xs text-[#858894] tabular-nums">
            {totalMovieCount}M · {totalTvCount}TV
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full sm:w-auto">
          <div
            role="group"
            aria-label="Filter watchlist by type"
            className="grid grid-cols-3 sm:inline-flex items-center p-1 sm:p-0.5 bg-[#12141A] border border-[#22252F] rounded-md w-full sm:w-auto"
          >
            {(['all', 'movie', 'tv'] as const).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={typeFilter === t}
                onClick={() => setTypeFilter(t)}
                className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-[4px] transition-colors whitespace-nowrap text-center cursor-pointer ${
                  typeFilter === t
                    ? 'bg-[#222631] text-[#F3F2EE]'
                    : 'text-[#8E919E] hover:text-[#F3F2EE]'
                }`}
              >
                {t === 'all' ? 'All' : t === 'movie' ? 'Movies' : 'TV'}
              </button>
            ))}
          </div>

          <label htmlFor="watchlist-sort" className="sr-only">
            Sort watchlist
          </label>
          <select
            id="watchlist-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'rank' | 'rating' | 'runtime')}
            className="w-full sm:w-auto min-h-[42px] sm:min-h-0 px-3 py-2 text-sm sm:text-xs font-medium bg-[#12141A] text-[#E5E5E0] border border-[#22252F] rounded-md cursor-pointer"
          >
            <option value="rank">IMDb Rank</option>
            <option value="rating">IMDb Rating</option>
            <option value="runtime">Shortest</option>
          </select>
        </div>
      </section>

      {watchlistItems.length === 0 ? (
        <div className="py-16 sm:py-20 px-6 text-center">
          <p className="font-serif text-xl text-[#F3F2EE]">Watchlist is empty</p>
          <button
            type="button"
            onClick={onBrowseCatalog}
            className="mt-5 min-h-[42px] px-5 py-2 text-sm font-semibold bg-[#EAB308] text-[#0D0E11] hover:bg-[#F5C518] active:scale-[0.98] rounded-md transition-all duration-150 cursor-pointer"
          >
            Browse Top 250
          </button>
        </div>
      ) : (
        <div className="divide-y divide-[#181B23]">
          {watchlistItems.map((item) => {
            const entry = getEntry(trackerState, item.id);
            const runtimeText = item.runtimeMins !== null ? formatItemRuntime(item) : null;

            return (
              <div
                key={item.id}
                className="py-3.5 sm:py-4 flex items-center justify-between gap-3 hover:bg-[#13161D] sm:px-2 sm:-mx-2 rounded-md transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onOpenDetail(item, 'overview')}
                  className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <PosterThumb item={item} size="sm" />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2 min-w-0">
                      <span className="font-medium text-[15px] text-[#F3F2EE] hover:text-[#F5C518] truncate">
                        {item.title}
                      </span>
                      <span className="font-mono text-xs text-[#F5C518] inline-flex items-center gap-1 tabular-nums shrink-0">
                        <Star className="w-3 h-3 fill-[#F5C518]" aria-hidden="true" />
                        {item.imdbRating.toFixed(1)}
                      </span>
                      {entry.personalRating !== null && (
                        <span className="font-mono text-xs text-[#D6D6D2] tabular-nums shrink-0">
                          · {formatPersonalRating(entry.personalRating)}
                        </span>
                      )}
                    </div>

                    <p className="mt-1 text-xs text-[#858894] truncate">
                      <span className="font-mono tabular-nums">
                        {item.type === 'movie' ? 'Movie' : 'TV'} {formatRank(item.rank)}
                      </span>
                      <span aria-hidden="true" className="text-[#454957]"> · </span>
                      <span className="font-mono tabular-nums">{formatYearSpan(item)}</span>
                      {runtimeText && (
                        <>
                          <span aria-hidden="true" className="text-[#454957]"> · </span>
                          <span className="font-mono tabular-nums">{runtimeText}</span>
                        </>
                      )}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleWatched(item)}
                    aria-label={
                      entry.watched
                        ? `Mark ${item.title} as unwatched`
                        : `Mark ${item.title} as watched`
                    }
                    title={entry.watched ? 'Watched' : 'Mark Watched'}
                    className={`w-11 h-11 sm:w-auto sm:h-auto sm:px-3 sm:py-1.5 inline-flex items-center justify-center gap-1.5 text-xs font-medium rounded-md border transition-all duration-150 active:scale-95 whitespace-nowrap cursor-pointer ${
                      entry.watched
                        ? 'bg-[#172E20] text-[#86EFAC] border-[#274F37]'
                        : 'bg-[#F3F2EE] text-[#0D0E11] border-transparent hover:bg-white'
                    }`}
                  >
                    <Check className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">
                      {entry.watched ? 'Watched' : 'Mark Watched'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleWatchlist(item)}
                    aria-label={`Remove ${item.title} from watchlist`}
                    title="Remove from watchlist"
                    className="w-11 h-11 sm:w-9 sm:h-8 inline-flex items-center justify-center bg-transparent text-[#8E919E] hover:text-[#FCA5A5] border border-[#252935] rounded-md transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
