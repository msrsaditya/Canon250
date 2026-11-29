import { Bookmark, Check, Star } from 'lucide-react';
import type { MediaItem, TrackerState } from '../types/media';
import { PosterThumb } from './PosterThumb';
import {
  formatRank,
  formatRuntime,
  formatYearSpan,
  getEntry,
} from '../utils/trackerLogic';

interface CatalogTableProps {
  items: MediaItem[];
  trackerState: TrackerState;
  onToggleWatched: (item: MediaItem) => void;
  onToggleWatchlist: (item: MediaItem) => void;
  onOpenDetail: (item: MediaItem) => void;
  onResetFilters?: () => void;
}

export function CatalogTable({
  items,
  trackerState,
  onToggleWatched,
  onToggleWatchlist,
  onOpenDetail,
  onResetFilters,
}: CatalogTableProps) {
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
    <div className="bg-[#14161B] border border-[#23262F] rounded-lg overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#23262F] text-xs font-medium text-[#8B8E9B]">
              <th scope="col" className="py-3 pl-4 pr-3 w-16 font-mono">
                Rank
              </th>
              <th scope="col" className="py-3 px-3">
                Title
              </th>
              <th scope="col" className="hidden lg:table-cell py-3 px-3 w-28 font-mono text-right">
                Runtime
              </th>
              <th scope="col" className="py-3 px-3 w-20 font-mono text-right">
                IMDb
              </th>
              <th scope="col" className="hidden sm:table-cell py-3 px-3 w-24 font-mono text-right">
                My Score
              </th>
              <th scope="col" className="py-3 pl-3 pr-4 w-44 text-right">
                Track
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1E212A]">
            {items.map((item) => {
              const entry = getEntry(trackerState, item.id);
              const isInProgressTv =
                item.type === 'tv' &&
                !entry.watched &&
                entry.episodesWatched > 0 &&
                Boolean(item.episodes);

              return (
                <tr
                  key={item.id}
                  className={`group transition-colors hover:bg-[#191C23] ${
                    entry.watched ? 'bg-[#12151B]' : ''
                  }`}
                >
                  <td className="py-3 pl-4 pr-3 font-mono text-xs text-[#9A9CA6] tabular-nums align-middle">
                    {formatRank(item.rank)}
                  </td>

                  <td className="py-3 px-3 align-middle">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <PosterThumb item={item} size="sm" />
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onOpenDetail(item)}
                          className="text-left font-medium text-sm sm:text-[15px] text-[#F3F2EE] group-hover:text-[#F5C518] transition-colors truncate block max-w-full cursor-pointer"
                        >
                          {item.title}
                        </button>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-[#8E919E]">
                          <span className="font-mono tabular-nums">{formatYearSpan(item)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate max-w-[180px] sm:max-w-[260px]">
                            {item.creator}
                          </span>
                          <span aria-hidden="true" className="hidden md:inline">
                            ·
                          </span>
                          <span className="hidden md:inline">{item.genres.join(' / ')}</span>
                          {isInProgressTv && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-[#F5C518] tabular-nums">
                                Ep {entry.episodesWatched}/{item.episodes}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="hidden lg:table-cell py-3 px-3 font-mono text-xs text-[#9A9CA6] text-right tabular-nums whitespace-nowrap align-middle">
                    {item.type === 'movie'
                      ? formatRuntime(item.runtimeMins)
                      : `${item.episodes} ep`}
                  </td>

                  <td className="py-3 px-3 font-mono text-xs sm:text-sm font-medium text-[#F5C518] text-right tabular-nums whitespace-nowrap align-middle">
                    <span className="inline-flex items-center justify-end gap-1">
                      <Star
                        className="w-3 h-3 fill-[#F5C518] text-[#F5C518]"
                        aria-hidden="true"
                      />
                      {item.imdbRating.toFixed(1)}
                    </span>
                  </td>

                  <td className="hidden sm:table-cell py-3 px-3 text-right align-middle">
                    <button
                      type="button"
                      onClick={() => onOpenDetail(item)}
                      aria-label={
                        entry.personalRating !== null
                          ? `Edit your ${entry.personalRating} out of 10 rating for ${item.title}`
                          : `Rate ${item.title}`
                      }
                      className={`font-mono text-xs tabular-nums px-2 py-1 rounded transition-colors cursor-pointer ${
                        entry.personalRating !== null
                          ? 'text-[#F3F2EE] bg-[#222631] hover:bg-[#2B303E]'
                          : 'text-[#6D707D] hover:text-[#D6D6D2]'
                      }`}
                    >
                      {entry.personalRating !== null ? `${entry.personalRating}/10` : 'Rate'}
                    </button>
                  </td>

                  <td className="py-3 pl-3 pr-4 text-right align-middle">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => onToggleWatched(item)}
                        aria-pressed={entry.watched}
                        aria-label={
                          entry.watched
                            ? `Mark ${item.title} as unwatched`
                            : `Mark ${item.title} as watched`
                        }
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          entry.watched
                            ? 'bg-[#183022] text-[#86EFAC] border-[#29533A] hover:bg-[#1F3D2B]'
                            : 'bg-[#1A1D24] text-[#C8C9CF] border-[#2A2E3A] hover:border-[#444A5B] hover:text-white'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{entry.watched ? 'Watched' : 'Watch'}</span>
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
                        className={`inline-flex items-center justify-center p-1.5 rounded-md border transition-colors shrink-0 cursor-pointer ${
                          entry.watchlist
                            ? 'bg-[#2C2512] text-[#FDE047] border-[#6B5416] hover:bg-[#382F16]'
                            : 'bg-[#1A1D24] text-[#8E919E] border-[#2A2E3A] hover:border-[#444A5B] hover:text-[#F3F2EE]'
                        }`}
                      >
                        <Bookmark
                          className={`w-3.5 h-3.5 ${entry.watchlist ? 'fill-[#FDE047]' : ''}`}
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
