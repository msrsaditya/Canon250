import { useEffect, useState } from 'react';
import { Bookmark, Check, ChevronDown, ChevronUp, Star } from 'lucide-react';
import type { MediaItem, UserEntry } from '../types/media';
import { CINEMA_IMAGES } from '../data/catalog';
import { getMediaImages, getResizedImdbImageUrl } from '../utils/imageTable';
import { formatItemRuntime, formatRank, formatYearSpan } from '../utils/trackerLogic';
import { PosterThumb } from './PosterThumb';

interface SpotlightBannerProps {
  item: MediaItem;
  entry: UserEntry;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onToggleWatched: (item: MediaItem) => void;
  onToggleWatchlist: (item: MediaItem) => void;
  onOpenDetail: (item: MediaItem) => void;
}

export function SpotlightBanner({
  item,
  entry,
  collapsed,
  onToggleCollapsed,
  onToggleWatched,
  onToggleWatchlist,
  onOpenDetail,
}: SpotlightBannerProps) {
  const { backdropUrl: rawBackdropUrl } = getMediaImages(item.imdbId);
  const resizedBackdropUrl = getResizedImdbImageUrl(rawBackdropUrl, 1280);
  const [backdropStage, setBackdropStage] = useState<'resized' | 'raw' | 'fallback'>('resized');

  useEffect(() => {
    setBackdropStage('resized');
  }, [item.imdbId, rawBackdropUrl]);

  const fallbackSrc =
    item.type === 'movie' ? CINEMA_IMAGES.moviesSpotlight : CINEMA_IMAGES.showsSpotlight;
  const usingExternalBackdrop = Boolean(rawBackdropUrl) && backdropStage !== 'fallback';
  const imageSrc = usingExternalBackdrop
    ? backdropStage === 'resized'
      ? resizedBackdropUrl
      : rawBackdropUrl
    : fallbackSrc;
  const imageAlt = usingExternalBackdrop
    ? `Still frame from ${item.title}`
    : item.type === 'movie'
      ? 'Atmospheric 35mm cinema still'
      : 'Private film archive screening room';

  const conciseMeta = [
    formatYearSpan(item),
    item.runtimeMins !== null ? formatItemRuntime(item) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  if (collapsed) {
    return (
      <section
        aria-label="Next unwatched highlight"
        className="flex items-center justify-between gap-3 py-2.5 px-4 rounded-lg bg-[#12141A] border border-[#1E212B]"
      >
        <div className="flex items-center gap-2.5 min-w-0 text-sm">
          <span className="font-mono text-xs text-[#F5C518] tabular-nums shrink-0">
            Up next · {formatRank(item.rank)}
          </span>
          <button
            type="button"
            onClick={() => onOpenDetail(item)}
            className="font-serif text-base text-[#F3F2EE] hover:text-[#F5C518] truncate cursor-pointer"
          >
            {item.title}
          </button>
          <span className="hidden sm:inline font-mono text-xs text-[#8E919E] tabular-nums shrink-0">
            ★ {item.imdbRating.toFixed(1)}
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-expanded={false}
          className="inline-flex items-center gap-1 min-h-[36px] text-xs font-medium text-[#8E919E] hover:text-[#F3F2EE] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Show</span>
          <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </section>
    );
  }

  return (
    <section
      aria-label="Next unwatched highlight"
      className="relative rounded-xl sm:rounded-lg overflow-hidden border border-[#1E212B] bg-[#12141A]"
    >
      <div className="absolute inset-0">
        <img
          src={imageSrc}
          alt={imageAlt}
          referrerPolicy="no-referrer"
          loading="eager"
          decoding="async"
          onError={() =>
            setBackdropStage((prev) =>
              prev === 'resized' && resizedBackdropUrl !== rawBackdropUrl
                ? 'raw'
                : 'fallback',
            )
          }
          className="w-full h-full object-cover object-center opacity-40"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0D0E11] via-[#0D0E11]/90 to-[#0D0E11]/50"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0D0E11]/95 via-[#0D0E11]/25 to-[#0D0E11]/35"
        />
      </div>

      <div className="relative p-3.5 sm:px-8 sm:py-7">
        <div className="flex items-center justify-between gap-4">
          <p className="font-mono text-xs text-[#F5C518] tracking-wide tabular-nums">
            {entry.watched ? 'Canon Highlight' : 'Up next'} · {formatRank(item.rank)}
          </p>

          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-expanded={true}
            className="inline-flex items-center gap-1 min-h-[32px] sm:min-h-[36px] px-2 -mr-2 text-xs font-medium text-[#8E919E] hover:text-[#F3F2EE] transition-colors whitespace-nowrap cursor-pointer"
          >
            <span>Hide</span>
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-2.5 sm:mt-4 flex flex-col lg:flex-row lg:items-end justify-between gap-3.5 sm:gap-6">
          <div className="flex items-start gap-3.5 sm:gap-5 max-w-2xl min-w-0">
            <button
              type="button"
              onClick={() => onOpenDetail(item)}
              aria-label={`Open details for ${item.title}`}
              className="shrink-0 cursor-pointer"
            >
              <PosterThumb item={item} size="spotlight" />
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-2.5 sm:gap-x-3 gap-y-0.5">
                <button
                  type="button"
                  onClick={() => onOpenDetail(item)}
                  className="text-left cursor-pointer group"
                >
                  <h2
                    className="font-serif text-lg sm:text-3xl font-medium text-[#F3F2EE] group-hover:text-[#F5C518] transition-colors tracking-tight leading-snug"
                    style={{ textWrap: 'balance' }}
                  >
                    {item.title}
                  </h2>
                </button>
                <span className="inline-flex items-center gap-1 font-mono text-xs sm:text-sm font-semibold text-[#F5C518] tabular-nums">
                  <Star className="w-3.5 h-3.5 fill-[#F5C518] text-[#F5C518]" aria-hidden="true" />
                  {item.imdbRating.toFixed(1)}
                </span>
              </div>

              {conciseMeta && (
                <p className="mt-0.5 sm:mt-1 font-mono text-xs text-[#9A9CA6] tabular-nums">
                  {conciseMeta}
                </p>
              )}

              <p className="mt-1.5 sm:mt-3 text-xs sm:text-sm text-[#C8C9CF] leading-relaxed line-clamp-2 max-w-[60ch]">
                {item.synopsis}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 w-full lg:w-auto shrink-0">
            <button
              type="button"
              onClick={() => onToggleWatched(item)}
              className={`flex-1 lg:flex-none inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[40px] px-4 py-2 text-sm font-medium rounded-md transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer ${
                entry.watched
                  ? 'bg-[#183022] text-[#86EFAC] border border-[#29533A] hover:bg-[#1F3D2B]'
                  : 'bg-[#F3F2EE] text-[#0D0E11] hover:bg-white'
              }`}
            >
              <Check className="w-4 h-4" aria-hidden="true" />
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
              title={entry.watchlist ? 'In Watchlist' : 'Add to Watchlist'}
              className={`inline-flex items-center justify-center min-w-[44px] min-h-[44px] sm:min-w-[40px] sm:min-h-[40px] rounded-md border transition-all duration-150 active:scale-95 shrink-0 cursor-pointer ${
                entry.watchlist
                  ? 'bg-[#2C2512] text-[#FDE047] border-[#6B5416] hover:bg-[#382F16]'
                  : 'bg-[#14161B]/85 text-[#B7B9C2] border-[#2A2E3A] hover:border-[#494F62] hover:text-white'
              }`}
            >
              <Bookmark
                className={`w-4 h-4 ${entry.watchlist ? 'fill-[#FDE047]' : ''}`}
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() => onOpenDetail(item)}
              className="inline-flex items-center justify-center min-h-[44px] sm:min-h-[40px] px-3.5 py-2 text-sm font-medium text-[#D6D6D2] hover:text-white border border-[#2A2E3A] lg:border-transparent bg-[#14161B]/70 lg:bg-transparent rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Details
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
