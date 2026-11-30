import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Shuffle,
  Star,
  X,
} from 'lucide-react';
import type {
  MediaItem,
  PickNextCriteria,
  PickNextSortOption,
  StatusFilter,
  TrackerState,
} from '../types/media';
import { CINEMA_IMAGES } from '../data/catalog';
import { getMediaImages, getResizedImdbImageUrl } from '../utils/imageTable';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { PosterThumb } from './PosterThumb';
import {
  formatItemRuntime,
  formatPersonalRating,
  formatRank,
  formatTitleRatingDelta,
  formatYearSpan,
  getEntry,
  pickNextCandidates,
  selectRandomCandidate,
} from '../utils/trackerLogic';

interface PickNextModalProps {
  allItems: MediaItem[];
  genres: string[];
  decades: number[];
  trackerState: TrackerState;
  onClose: () => void;
  onToggleWatched: (item: MediaItem) => void;
  onToggleWatchlist: (item: MediaItem) => void;
  onOpenDetail: (item: MediaItem, tab?: 'overview' | 'log') => void;
}

const STATUS_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'unwatched', label: 'Unwatched' },
  { value: 'watched', label: 'Watched' },
  { value: 'watchlist', label: 'Watchlist' },
  { value: 'all', label: 'All' },
];

const SORT_OPTIONS: Array<{ value: PickNextSortOption; label: string }> = [
  { value: 'random', label: 'Random' },
  { value: 'rank-asc', label: 'IMDb Rank' },
  { value: 'rating-desc', label: 'IMDb Rating' },
  { value: 'my-rating-desc', label: 'My Rating' },
  { value: 'year-desc', label: 'Newest' },
  { value: 'year-asc', label: 'Oldest' },
  { value: 'runtime-asc', label: 'Shortest' },
];

export function PickNextModal({
  allItems,
  genres,
  decades,
  trackerState,
  onClose,
  onToggleWatched,
  onToggleWatchlist,
  onOpenDetail,
}: PickNextModalProps) {
  const [criteria, setCriteria] = useState<PickNextCriteria>({
    type: 'either',
    status: 'unwatched',
    sort: 'random',
    genre: 'all',
    decade: 'all',
    maxRuntimeMins: null,
  });
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useDialogA11y(dialogRef, onClose);

  const candidates = useMemo(
    () => pickNextCandidates(allItems, trackerState, criteria),
    [allItems, trackerState, criteria],
  );

  const [selectedId, setSelectedId] = useState<string | null>(
    () => selectRandomCandidate(candidates)?.id ?? null,
  );
  const [orderedIndex, setOrderedIndex] = useState<number>(0);

  const isRandomMode = criteria.sort === 'random';

  const selectedItem = useMemo<MediaItem | null>(() => {
    if (candidates.length === 0) return null;
    if (!isRandomMode) {
      const clampedIdx = Math.min(orderedIndex, candidates.length - 1);
      return candidates[clampedIdx] ?? candidates[0];
    }
    const existing = selectedId ? candidates.find((c) => c.id === selectedId) : null;
    return existing ?? candidates[0];
  }, [candidates, isRandomMode, orderedIndex, selectedId]);

  const updateCriteria = (patch: Partial<PickNextCriteria>) => {
    const nextCriteria: PickNextCriteria = {
      ...criteria,
      ...patch,
      maxRuntimeMins:
        (patch.type ?? criteria.type) === 'tv'
          ? null
          : patch.maxRuntimeMins !== undefined
            ? patch.maxRuntimeMins
            : criteria.maxRuntimeMins,
    };
    setCriteria(nextCriteria);
    const nextCandidates = pickNextCandidates(allItems, trackerState, nextCriteria);
    if (nextCriteria.sort === 'random') {
      setSelectedId((prevId) => {
        if (prevId && nextCandidates.some((c) => c.id === prevId)) {
          return prevId;
        }
        return selectRandomCandidate(nextCandidates)?.id ?? null;
      });
    } else {
      setOrderedIndex(0);
      setSelectedId(nextCandidates[0]?.id ?? null);
    }
  };

  const handleShuffle = () => {
    const next = selectRandomCandidate(candidates, selectedItem?.id);
    setSelectedId(next?.id ?? null);
  };

  const handleStep = (delta: number) => {
    if (candidates.length <= 1) return;
    setOrderedIndex((prev) => {
      const clamped = Math.min(prev, candidates.length - 1);
      return (clamped + delta + candidates.length) % candidates.length;
    });
  };

  const entry = selectedItem ? getEntry(trackerState, selectedItem.id) : null;
  const selectedImages = selectedItem ? getMediaImages(selectedItem.imdbId) : null;
  const rawBackdropUrl = selectedImages?.backdropUrl ?? '';
  const resizedBackdropUrl = getResizedImdbImageUrl(rawBackdropUrl, 1280);
  const [backdropStage, setBackdropStage] = useState<'resized' | 'raw' | 'fallback'>('resized');

  useEffect(() => {
    setBackdropStage('resized');
  }, [selectedItem?.imdbId, rawBackdropUrl]);

  const fallbackBackdrop =
    selectedItem?.type === 'tv'
      ? CINEMA_IMAGES.showsSpotlight
      : CINEMA_IMAGES.moviesSpotlight;
  const usingExternalBackdrop = Boolean(rawBackdropUrl) && backdropStage !== 'fallback';
  const backdropSrc = usingExternalBackdrop
    ? backdropStage === 'resized'
      ? resizedBackdropUrl
      : rawBackdropUrl
    : fallbackBackdrop;

  const safeOrderedIndex =
    candidates.length > 0 ? Math.min(orderedIndex, candidates.length - 1) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/75 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pick-next-heading"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[92dvh] flex flex-col bg-[#111318] border-t sm:border border-[#22252F] rounded-t-2xl sm:rounded-xl overflow-hidden focus:outline-none"
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#1E212B] flex items-center justify-between shrink-0">
          <div className="flex items-baseline gap-3">
            <h2
              id="pick-next-heading"
              className="font-serif text-xl font-medium text-[#F3F2EE]"
            >
              Pick Next
            </h2>
            <span className="font-mono text-xs text-[#858894] tabular-nums">
              {candidates.length === 0
                ? '0'
                : isRandomMode
                  ? `${candidates.length}`
                  : `${safeOrderedIndex + 1} / ${candidates.length}`}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Pick Next modal"
            className="w-10 h-10 sm:w-9 sm:h-9 inline-flex items-center justify-center rounded-md text-[#8E919E] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-y-contain pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {/* Filter & Sort Controls */}
          <div className="px-5 sm:px-6 py-4 border-b border-[#1E212B] space-y-3">
            {/* Status segmented bar */}
            <div
              role="group"
              aria-label="Status filter"
              className="grid grid-cols-4 p-0.5 bg-[#0D0E11] border border-[#22252F] rounded-md"
            >
              {STATUS_OPTIONS.map((opt) => {
                const active = criteria.status === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateCriteria({ status: opt.value })}
                    className={`min-h-[36px] sm:min-h-[32px] px-2 py-1 text-xs font-medium rounded-[4px] transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#222631] text-[#F3F2EE]'
                        : 'text-[#858894] hover:text-[#F3F2EE]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* Format, Sort, Genre, Decade, Runtime */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div>
                <label htmlFor="pick-type" className="sr-only">
                  Format
                </label>
                <select
                  id="pick-type"
                  value={criteria.type}
                  onChange={(e) =>
                    updateCriteria({
                      type: e.target.value as PickNextCriteria['type'],
                    })
                  }
                  className="w-full min-h-[40px] sm:min-h-0 px-2.5 py-2 text-sm sm:text-xs bg-[#0D0E11] text-[#F3F2EE] border border-[#252935] rounded-md cursor-pointer"
                >
                  <option value="either">Movies &amp; TV</option>
                  <option value="movie">Movies</option>
                  <option value="tv">TV Shows</option>
                </select>
              </div>

              <div>
                <label htmlFor="pick-sort" className="sr-only">
                  Sort order
                </label>
                <select
                  id="pick-sort"
                  value={criteria.sort}
                  onChange={(e) =>
                    updateCriteria({
                      sort: e.target.value as PickNextSortOption,
                    })
                  }
                  className="w-full min-h-[40px] sm:min-h-0 px-2.5 py-2 text-sm sm:text-xs bg-[#0D0E11] text-[#F5C518] border border-[#252935] rounded-md cursor-pointer"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value} className="text-[#F3F2EE]">
                      {opt.value === 'random' ? 'Order: Random' : `Sort: ${opt.label}`}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pick-genre" className="sr-only">
                  Genre
                </label>
                <select
                  id="pick-genre"
                  value={criteria.genre}
                  onChange={(e) => updateCriteria({ genre: e.target.value })}
                  className="w-full min-h-[40px] sm:min-h-0 px-2.5 py-2 text-sm sm:text-xs bg-[#0D0E11] text-[#F3F2EE] border border-[#252935] rounded-md cursor-pointer"
                >
                  <option value="all">Any genre</option>
                  {genres.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="pick-decade" className="sr-only">
                  Decade
                </label>
                <select
                  id="pick-decade"
                  value={criteria.decade}
                  onChange={(e) => updateCriteria({ decade: e.target.value })}
                  className="w-full min-h-[40px] sm:min-h-0 px-2.5 py-2 text-sm sm:text-xs bg-[#0D0E11] text-[#F3F2EE] border border-[#252935] rounded-md cursor-pointer"
                >
                  <option value="all">Any decade</option>
                  {decades.map((d) => (
                    <option key={d} value={String(d)}>
                      {d}s
                    </option>
                  ))}
                </select>
              </div>

              {criteria.type !== 'tv' && (
                <div className="col-span-2 sm:col-span-2">
                  <label htmlFor="pick-runtime" className="sr-only">
                    Max runtime
                  </label>
                  <select
                    id="pick-runtime"
                    value={criteria.maxRuntimeMins === null ? 'any' : String(criteria.maxRuntimeMins)}
                    onChange={(e) =>
                      updateCriteria({
                        maxRuntimeMins: e.target.value === 'any' ? null : Number(e.target.value),
                      })
                    }
                    className="w-full min-h-[40px] sm:min-h-0 px-2.5 py-2 text-sm sm:text-xs bg-[#0D0E11] text-[#F3F2EE] border border-[#252935] rounded-md cursor-pointer"
                  >
                    <option value="any">Any runtime</option>
                    <option value="105">Under 1h 45m</option>
                    <option value="120">Under 2h</option>
                    <option value="150">Under 2h 30m</option>
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Result card */}
          <div className="p-5 sm:p-6">
            {!selectedItem || !entry ? (
              <div className="py-10 text-center">
                <p className="font-serif text-lg text-[#F3F2EE]">No matches</p>
                <button
                  type="button"
                  onClick={() =>
                    updateCriteria({
                      type: 'either',
                      status: 'unwatched',
                      genre: 'all',
                      decade: 'all',
                      maxRuntimeMins: null,
                    })
                  }
                  className="mt-4 px-4 py-2 text-xs font-medium text-[#F5C518] border border-[#3B3318] rounded-md hover:border-[#EAB308] cursor-pointer"
                >
                  Reset filters
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="relative rounded-lg overflow-hidden border border-[#1E212B] bg-[#0D0E11]">
                  <img
                    src={backdropSrc}
                    alt=""
                    aria-hidden="true"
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
                    className="w-full h-48 sm:h-52 object-cover opacity-50"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#0D0E11] via-[#0D0E11]/75 to-[#0D0E11]/20"
                  />

                  <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 flex items-end gap-3.5 sm:gap-4">
                    <div className="shrink-0">
                      <PosterThumb item={selectedItem} size="sm" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-xs text-[#F5C518] tabular-nums">
                        {selectedItem.type === 'movie' ? 'Movie' : 'TV'} ·{' '}
                        {formatRank(selectedItem.rank)}
                      </p>
                      <div className="mt-1 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                        <h3 className="font-serif text-xl sm:text-2xl font-medium text-[#F3F2EE] leading-snug">
                          {selectedItem.title}
                        </h3>
                        <span className="inline-flex items-center gap-1 font-mono text-xs sm:text-sm font-semibold text-[#F5C518] tabular-nums">
                          <Star className="w-3.5 h-3.5 fill-[#F5C518]" aria-hidden="true" />
                          {selectedItem.imdbRating.toFixed(1)}
                        </span>
                        {entry.personalRating !== null && (
                          <span className="font-mono text-xs text-[#D6D6D2] tabular-nums">
                            You {formatPersonalRating(entry.personalRating)}{' '}
                            <span
                              className={
                                Math.round(entry.personalRating * 10) >
                                Math.round(selectedItem.imdbRating * 10)
                                  ? 'text-[#86EFAC]'
                                  : Math.round(entry.personalRating * 10) <
                                      Math.round(selectedItem.imdbRating * 10)
                                    ? 'text-[#FCA5A5]'
                                    : 'text-[#8E919E]'
                              }
                            >
                              {formatTitleRatingDelta(
                                entry.personalRating,
                                selectedItem.imdbRating,
                              )}
                            </span>
                          </span>
                        )}
                      </div>
                      <p className="mt-1 font-mono text-xs text-[#A1A4B0] tabular-nums truncate">
                        {[
                          formatYearSpan(selectedItem),
                          selectedItem.genres.slice(0, 2).join(' / '),
                          selectedItem.runtimeMins !== null
                            ? formatItemRuntime(selectedItem)
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                  </div>
                </div>

                <p className="text-sm text-[#C8C9CF] leading-relaxed">
                  {selectedItem.synopsis}
                </p>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  {isRandomMode ? (
                    <button
                      type="button"
                      onClick={handleShuffle}
                      disabled={candidates.length <= 1}
                      className="w-full sm:w-auto min-h-[44px] sm:min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold bg-[#EAB308] text-[#0D0E11] hover:bg-[#F5C518] active:scale-[0.98] rounded-md transition-all duration-150 disabled:opacity-40 cursor-pointer"
                    >
                      <Shuffle className="w-4 h-4" aria-hidden="true" />
                      <span>Shuffle</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={() => handleStep(-1)}
                        disabled={candidates.length <= 1}
                        aria-label="Previous title"
                        className="min-h-[44px] sm:min-h-[40px] px-3 py-2 inline-flex items-center justify-center bg-[#161922] text-[#F3F2EE] border border-[#282D3B] hover:border-[#494F62] rounded-md disabled:opacity-40 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStep(1)}
                        disabled={candidates.length <= 1}
                        className="flex-1 sm:flex-none min-h-[44px] sm:min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold bg-[#EAB308] text-[#0D0E11] hover:bg-[#F5C518] active:scale-[0.98] rounded-md transition-all duration-150 disabled:opacity-40 cursor-pointer"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleWatchlist(selectedItem)}
                      aria-pressed={entry.watchlist}
                      aria-label={entry.watchlist ? 'Remove from watchlist' : 'Add to watchlist'}
                      className={`min-h-[42px] sm:min-h-[40px] px-3 py-2 inline-flex items-center justify-center gap-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                        entry.watchlist
                          ? 'bg-[#2A2311] text-[#FDE047] border-[#614D15]'
                          : 'bg-transparent text-[#F3F2EE] border-[#252935] hover:border-[#494F62]'
                      }`}
                    >
                      <Bookmark
                        className={`w-3.5 h-3.5 ${entry.watchlist ? 'fill-[#FDE047]' : ''}`}
                        aria-hidden="true"
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleWatched(selectedItem)}
                      aria-pressed={entry.watched}
                      className={`flex-1 sm:flex-none min-h-[42px] sm:min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                        entry.watched
                          ? 'bg-[#172E20] text-[#86EFAC] border-[#274F37] hover:bg-[#1E3B29]'
                          : 'bg-transparent text-[#F3F2EE] border-[#252935] hover:border-[#494F62]'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{entry.watched ? 'Watched' : 'Watch'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenDetail(selectedItem, 'overview');
                      }}
                      className="min-h-[42px] sm:min-h-[40px] px-3 py-2 text-xs font-medium text-[#B7B9C2] hover:text-white cursor-pointer"
                    >
                      Details
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
