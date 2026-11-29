import { Bookmark, Check, Star } from 'lucide-react';
import type { MediaItem, UserEntry } from '../types/media';
import { CINEMA_IMAGES } from '../data/catalog';
import { formatRank, formatRuntime, formatYearSpan } from '../utils/trackerLogic';

interface SpotlightBannerProps {
  item: MediaItem;
  entry: UserEntry;
  onToggleWatched: (item: MediaItem) => void;
  onToggleWatchlist: (item: MediaItem) => void;
  onOpenDetail: (item: MediaItem) => void;
}

export function SpotlightBanner({
  item,
  entry,
  onToggleWatched,
  onToggleWatchlist,
  onOpenDetail,
}: SpotlightBannerProps) {
  const imageSrc =
    item.type === 'movie' ? CINEMA_IMAGES.moviesSpotlight : CINEMA_IMAGES.showsSpotlight;
  const imageAlt =
    item.type === 'movie'
      ? 'Atmospheric 35mm cinema still of a rain-slicked nocturnal street under tungsten lamplight'
      : 'Editorial 35mm photograph of a private film archive screening room with projector light beam';

  const metaLine =
    item.type === 'movie'
      ? `${formatYearSpan(item)} · ${item.creator} · ${item.genres.join(' / ')} · ${formatRuntime(item.runtimeMins)}`
      : `${formatYearSpan(item)} · ${item.creator} · ${item.episodes} episodes · ${item.genres.join(' / ')}`;

  return (
    <section
      aria-label="Next unwatched highlight"
      className="relative rounded-lg overflow-hidden border border-[#23262F] bg-[#14161B]"
    >
      <div className="absolute inset-0">
        <img
          src={imageSrc}
          alt={imageAlt}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center opacity-70"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0D0E11] via-[#0D0E11]/82 to-[#0D0E11]/20"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0D0E11]/85 via-transparent to-transparent"
        />
      </div>

      <div className="relative px-4 py-5 sm:px-7 sm:py-6 flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#F5C518] tracking-wide">
            {entry.watched ? 'Canon Highlight' : 'Highest-ranked unwatched'} · {formatRank(item.rank)}
          </p>

          <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h2
              className="font-serif text-2xl sm:text-3xl font-medium text-[#F3F2EE] tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              {item.title}
            </h2>
            <span className="inline-flex items-center gap-1 font-mono text-sm font-semibold text-[#F5C518] tabular-nums">
              <Star className="w-3.5 h-3.5 fill-[#F5C518] text-[#F5C518]" aria-hidden="true" />
              {item.imdbRating.toFixed(1)}
            </span>
          </div>

          <p className="mt-1.5 text-xs sm:text-sm text-[#B7B9C2]">
            {metaLine}
          </p>

          <p className="mt-3 text-sm text-[#D6D6D2] leading-relaxed line-clamp-2 max-w-[65ch]">
            {item.synopsis}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onToggleWatched(item)}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              entry.watched
                ? 'bg-[#1F3A2A] text-[#86EFAC] border border-[#2D5A3F] hover:bg-[#264733]'
                : 'bg-[#F3F2EE] text-[#0D0E11] hover:bg-white'
            }`}
          >
            <Check className="w-4 h-4" aria-hidden="true" />
            <span>{entry.watched ? 'Watched' : 'Mark Watched'}</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleWatchlist(item)}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              entry.watchlist
                ? 'bg-[#2C2512] text-[#FDE047] border-[#6B5416] hover:bg-[#382F16]'
                : 'bg-[#14161B]/90 text-[#E5E5E0] border-[#313643] hover:border-[#4B5163]'
            }`}
          >
            <Bookmark
              className={`w-4 h-4 ${entry.watchlist ? 'fill-[#FDE047]' : ''}`}
              aria-hidden="true"
            />
            <span>{entry.watchlist ? 'In Watchlist' : 'Watchlist'}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenDetail(item)}
            className="inline-flex items-center px-4 py-2 text-sm font-medium text-[#D6D6D2] hover:text-white border border-[#313643] bg-[#14161B]/80 hover:border-[#4B5163] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Details &amp; Notes
          </button>
        </div>
      </div>
    </section>
  );
}
