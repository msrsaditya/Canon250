import { memo } from 'react';
import { Bookmark, Check, Star } from 'lucide-react';
import type { MediaItem, TrackerState, UserEntry } from '../types/media';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { PosterThumb } from './PosterThumb';
import {
  createEmptyEntry,
  formatItemRuntime,
  formatPersonalRating,
  formatRank,
  formatTitleRatingDelta,
  formatYearSpan,
} from '../utils/trackerLogic';

const EMPTY_ENTRY: UserEntry = createEmptyEntry('');

interface CatalogTableProps {
  items: MediaItem[];
  trackerState: TrackerState;
  onToggleWatched: (item: MediaItem) => void;
  onToggleWatchlist: (item: MediaItem) => void;
  onOpenDetail: (item: MediaItem, tab?: 'overview' | 'log') => void;
  onResetFilters?: () => void;
}

interface CatalogRowProps {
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

const MobileCatalogRow = memo(function MobileCatalogRow({
  item,
  entry,
  onToggleWatched,
  onToggleWatchlist,
  onOpenDetail,
}: CatalogRowProps) {
  const primaryGenres = item.genres.slice(0, 2).join(' / ');
  const runtimeText =
    item.runtimeMins !== null ? formatItemRuntime(item) : null;

  return (
    <li
      className={`py-3.5 flex items-center gap-3 ${
        entry.watched ? 'bg-[#101319]/50 -mx-4 px-4 sm:-mx-6 sm:px-6' : ''
      }`}
    >
      <button
        type="button"
        onClick={() => onOpenDetail(item, 'overview')}
        className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
      >
        <PosterThumb item={item} size="sm" />

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
            <span className="text-[#7C808E]">{formatRank(item.rank)}</span>
            <span className="inline-flex items-center gap-1 font-medium text-[#F5C518]">
              <Star className="w-3 h-3 fill-[#F5C518]" aria-hidden="true" />
              {item.imdbRating.toFixed(1)}
            </span>
            {entry.personalRating !== null && (
              <span className="inline-flex items-center gap-1 text-[#F3F2EE]">
                <span aria-hidden="true" className="text-[#454957]">·</span>
                <span>{formatPersonalRating(entry.personalRating)}</span>
                <span className={`text-[11px] ${getDeltaTone(entry.personalRating, item.imdbRating)}`}>
                  {formatTitleRatingDelta(entry.personalRating, item.imdbRating)}
                </span>
              </span>
            )}
          </div>

          <p className="mt-0.5 font-medium text-[15px] leading-snug text-[#F3F2EE] line-clamp-2">
            {item.title}
          </p>

          <p className="mt-1 text-xs text-[#858894] truncate">
            <span className="font-mono tabular-nums">{formatYearSpan(item)}</span>
            {runtimeText && (
              <>
                <span aria-hidden="true" className="text-[#454957]"> · </span>
                <span className="font-mono tabular-nums">{runtimeText}</span>
              </>
            )}
            {primaryGenres && (
              <>
                <span aria-hidden="true" className="text-[#454957]"> · </span>
                <span>{primaryGenres}</span>
              </>
            )}
          </p>
        </div>
      </button>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => onToggleWatched(item)}
          aria-pressed={entry.watched}
          aria-label={
            entry.watched
              ? `Mark ${item.title} as unwatched`
              : `Mark ${item.title} as watched`
          }
          className={`w-11 h-11 inline-flex items-center justify-center rounded-md border transition-all duration-150 active:scale-95 cursor-pointer ${
            entry.watched
              ? 'bg-[#172E20] text-[#86EFAC] border-[#274F37]'
              : 'bg-[#12141A] text-[#9A9CA6] border-[#232631] hover:text-white'
          }`}
        >
          <Check className="w-4 h-4" aria-hidden="true" />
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
          className={`w-11 h-11 inline-flex items-center justify-center rounded-md border transition-all duration-150 active:scale-95 cursor-pointer ${
            entry.watchlist
              ? 'bg-[#2A2311] text-[#FDE047] border-[#614D15]'
              : 'bg-[#12141A] text-[#7C808E] border-[#232631] hover:text-[#F3F2EE]'
          }`}
        >
          <Bookmark
            className={`w-4 h-4 ${entry.watchlist ? 'fill-[#FDE047]' : ''}`}
            aria-hidden="true"
          />
        </button>
      </div>
    </li>
  );
});

const DesktopCatalogRow = memo(function DesktopCatalogRow({
  item,
  entry,
  onToggleWatched,
  onToggleWatchlist,
  onOpenDetail,
}: CatalogRowProps) {
  const primaryGenres = item.genres.slice(0, 2).join(' / ');
  const runtimeText =
    item.runtimeMins !== null ? formatItemRuntime(item) : null;

  return (
    <tr
      className={`group transition-colors hover:bg-[#13161D] ${
        entry.watched ? 'bg-[#101319]/60' : ''
      }`}
    >
      <td className="py-4 pr-2 lg:pr-4 font-mono text-xs text-[#7C808E] tabular-nums align-middle whitespace-nowrap">
        {formatRank(item.rank)}
      </td>

      <td className="py-4 px-2 lg:px-3 align-middle">
        <div className="flex items-center gap-3 lg:gap-4 min-w-0">
          <button
            type="button"
            onClick={() => onOpenDetail(item, 'overview')}
            aria-label={`View details for ${item.title}`}
            className="shrink-0 cursor-pointer"
          >
            <PosterThumb item={item} size="sm" />
          </button>

          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => onOpenDetail(item, 'overview')}
              className="text-left font-medium text-[15px] text-[#F3F2EE] group-hover:text-[#F5C518] transition-colors truncate block max-w-full cursor-pointer"
            >
              {item.title}
            </button>

            <div className="mt-1 flex items-center gap-x-1.5 lg:gap-x-2 text-xs text-[#858894] min-w-0 overflow-hidden">
              <span className="font-mono tabular-nums shrink-0">{formatYearSpan(item)}</span>
              {primaryGenres && (
                <>
                  <span aria-hidden="true" className="text-[#454957] shrink-0">·</span>
                  <span className="truncate">{primaryGenres}</span>
                </>
              )}
              {runtimeText && (
                <>
                  <span aria-hidden="true" className="text-[#454957] shrink-0">·</span>
                  <span className="font-mono tabular-nums shrink-0">{runtimeText}</span>
                </>
              )}
            </div>
          </div>
        </div>
      </td>

      <td className="py-4 px-2 lg:px-4 font-mono text-sm font-medium text-[#F5C518] text-right tabular-nums whitespace-nowrap align-middle">
        <span className="inline-flex items-center justify-end gap-1 lg:gap-1.5">
          <Star
            className="w-3.5 h-3.5 fill-[#F5C518] text-[#F5C518]"
            aria-hidden="true"
          />
          {item.imdbRating.toFixed(1)}
        </span>
      </td>

      <td className="py-4 pl-2 lg:pl-4 text-right align-middle">
        <div className="inline-flex items-center justify-end gap-1.5 lg:gap-2">
          <button
            type="button"
            onClick={() => onOpenDetail(item, 'log')}
            aria-label={
              entry.personalRating !== null
                ? `Edit your ${formatPersonalRating(entry.personalRating)} rating for ${item.title}`
                : `Rate ${item.title}`
            }
            className={`font-mono text-xs tabular-nums px-2 py-1.5 rounded transition-colors whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
              entry.personalRating !== null
                ? 'text-[#F3F2EE] bg-[#1A1E29] hover:bg-[#242937]'
                : 'text-[#6D707D] opacity-60 group-hover:opacity-100 hover:text-[#F3F2EE]'
            }`}
          >
            {entry.personalRating !== null ? (
              <>
                <span>{formatPersonalRating(entry.personalRating)}</span>
                <span className={`text-[11px] ${getDeltaTone(entry.personalRating, item.imdbRating)}`}>
                  {formatTitleRatingDelta(entry.personalRating, item.imdbRating)}
                </span>
              </>
            ) : (
              'Rate'
            )}
          </button>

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
            className={`inline-flex items-center justify-center w-8 h-8 rounded-md border transition-all duration-150 active:scale-95 shrink-0 cursor-pointer ${
              entry.watched
                ? 'bg-[#172E20] text-[#86EFAC] border-[#274F37] hover:bg-[#1E3B29]'
                : 'bg-transparent text-[#858894] border-[#252935] hover:border-[#444A5B] hover:text-white'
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
            className={`inline-flex items-center justify-center w-8 h-8 rounded-md border transition-all duration-150 active:scale-95 shrink-0 cursor-pointer ${
              entry.watchlist
                ? 'bg-[#2A2311] text-[#FDE047] border-[#614D15] hover:bg-[#352C15]'
                : 'bg-transparent text-[#7C808E] border-[#252935] hover:border-[#444A5B] hover:text-[#F3F2EE]'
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
});

export const CatalogTable = memo(function CatalogTable({
  items,
  trackerState,
  onToggleWatched,
  onToggleWatchlist,
  onOpenDetail,
  onResetFilters,
}: CatalogTableProps) {
  const isDesktop = useMediaQuery('(min-width: 768px)');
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
    <div className="border-t border-[#1E212B]">
      {!isDesktop ? (
        <ul className="divide-y divide-[#181B23]" aria-label="Catalog list">
          {items.map((item) => (
            <MobileCatalogRow
              key={item.id}
              item={item}
              entry={trackerState.entries[item.id] ?? EMPTY_ENTRY}
              onToggleWatched={onToggleWatched}
              onToggleWatchlist={onToggleWatchlist}
              onOpenDetail={onOpenDetail}
            />
          ))}
        </ul>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full table-fixed text-left border-collapse">
            <thead>
              <tr className="border-b border-[#1E212B] text-xs font-medium text-[#7C808E]">
                <th scope="col" className="py-3 pr-2 lg:pr-4 w-12 lg:w-14 font-mono font-normal">
                  #
                </th>
                <th scope="col" className="py-3 px-2 lg:px-3 font-normal">
                  Title
                </th>
                <th scope="col" className="py-3 px-2 lg:px-4 w-[76px] lg:w-24 font-mono font-normal text-right">
                  IMDb
                </th>
                <th scope="col" className="py-3 pl-2 lg:pl-4 w-[176px] lg:w-[196px] font-normal text-right">
                  Log
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#181B23]">
              {items.map((item) => (
                <DesktopCatalogRow
                  key={item.id}
                  item={item}
                  entry={trackerState.entries[item.id] ?? EMPTY_ENTRY}
                  onToggleWatched={onToggleWatched}
                  onToggleWatchlist={onToggleWatchlist}
                  onOpenDetail={onOpenDetail}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
});
