import { useMemo, useState } from 'react';
import { Check, Star, Trash2 } from 'lucide-react';
import type { MediaItem, TrackerState } from '../types/media';
import { PosterThumb } from './PosterThumb';
import {
  formatRank,
  formatRuntime,
  formatYearSpan,
  getEntry,
} from '../utils/trackerLogic';

interface WatchlistViewProps {
  allItems: MediaItem[];
  trackerState: TrackerState;
  onToggleWatched: (item: MediaItem) => void;
  onToggleWatchlist: (item: MediaItem) => void;
  onOpenDetail: (item: MediaItem) => void;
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
      if (sortBy === 'runtime') return a.runtimeMins - b.runtimeMins || a.rank - b.rank;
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
    <div className="space-y-6">
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#23262F]">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-medium text-[#F3F2EE]">
            Watchlist Queue
          </h1>
          <p className="mt-1 text-sm text-[#9A9CA6] font-mono tabular-nums">
            {totalMovieCount} {totalMovieCount === 1 ? 'movie' : 'movies'} · {totalTvCount}{' '}
            {totalTvCount === 1 ? 'TV series' : 'TV series'} queued
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Filter watchlist by type"
            className="inline-flex items-center p-1 bg-[#14161B] border border-[#262A34] rounded-md"
          >
            {(['all', 'movie', 'tv'] as const).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={typeFilter === t}
                onClick={() => setTypeFilter(t)}
                className={`px-3 py-1.5 text-xs font-medium rounded-[4px] transition-colors whitespace-nowrap cursor-pointer ${
                  typeFilter === t
                    ? 'bg-[#262A34] text-[#F3F2EE]'
                    : 'text-[#9A9CA6] hover:text-[#F3F2EE]'
                }`}
              >
                {t === 'all' ? 'All' : t === 'movie' ? 'Movies' : 'TV Shows'}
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
            className="px-3 py-2 text-xs font-medium bg-[#14161B] text-[#E5E5E0] border border-[#262A34] rounded-md cursor-pointer"
          >
            <option value="rank">Sort: IMDb Rank</option>
            <option value="rating">Sort: IMDb Rating</option>
            <option value="runtime">Sort: Shortest Runtime</option>
          </select>
        </div>
      </section>

      {watchlistItems.length === 0 ? (
        <div className="py-16 px-6 text-center bg-[#14161B] border border-[#23262F] rounded-lg">
          <p className="font-serif text-xl text-[#F3F2EE]">Your watchlist is clear</p>
          <p className="mt-2 text-sm text-[#9A9CA6] max-w-md mx-auto">
            Bookmark movies or TV shows from the IMDb Top 250 lists—or use Pick Next—to queue your upcoming screenings.
          </p>
          <button
            type="button"
            onClick={onBrowseCatalog}
            className="mt-5 px-4 py-2 text-sm font-semibold bg-[#EAB308] text-[#0D0E11] hover:bg-[#F5C518] rounded-md transition-colors cursor-pointer"
          >
            Browse Top 250
          </button>
        </div>
      ) : (
        <div className="bg-[#14161B] border border-[#23262F] rounded-lg divide-y divide-[#1E212A]">
          {watchlistItems.map((item) => {
            const entry = getEntry(trackerState, item.id);
            return (
              <div
                key={item.id}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#191C23] transition-colors"
              >
                <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                  <PosterThumb item={item} size="sm" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <button
                        type="button"
                        onClick={() => onOpenDetail(item)}
                        className="font-medium text-sm sm:text-base text-[#F3F2EE] hover:text-[#F5C518] text-left cursor-pointer"
                      >
                        {item.title}
                      </button>
                      <span className="font-mono text-xs text-[#F5C518] inline-flex items-center gap-1 tabular-nums">
                        <Star className="w-3 h-3 fill-[#F5C518]" aria-hidden="true" />
                        {item.imdbRating.toFixed(1)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#8E919E]">
                      <span className="font-mono tabular-nums">
                        {item.type === 'movie' ? 'Movie' : 'TV'} {formatRank(item.rank)}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono tabular-nums">{formatYearSpan(item)}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{item.genres.join(' / ')}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono tabular-nums">
                        {item.type === 'movie'
                          ? formatRuntime(item.runtimeMins)
                          : `${entry.episodesWatched}/${item.episodes} ep`}
                      </span>
                    </p>
                    {entry.notes && (
                      <p className="mt-1.5 text-xs text-[#B7B9C2] italic line-clamp-1">
                        “{entry.notes}”
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleWatched(item)}
                    aria-label={`Mark ${item.title} as watched`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#F3F2EE] text-[#0D0E11] hover:bg-white rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Mark Watched</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleWatchlist(item)}
                    aria-label={`Remove ${item.title} from watchlist`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1A1D24] text-[#9A9CA6] hover:text-[#FCA5A5] border border-[#2A2E3A] rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Remove</span>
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
