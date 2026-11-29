import { useEffect, useMemo, useState } from 'react';
import { Bookmark, Check, Shuffle, Star, X } from 'lucide-react';
import type { MediaItem, PickNextCriteria, TrackerState } from '../types/media';
import { CINEMA_IMAGES } from '../data/catalog';
import { getMediaImages } from '../utils/imageTable';
import { PosterThumb } from './PosterThumb';
import {
  formatItemRuntime,
  formatRank,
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
    genre: 'all',
    decade: 'all',
    maxRuntimeMins: null,
  });

  const candidates = useMemo(
    () => pickNextCandidates(allItems, trackerState, criteria),
    [allItems, trackerState, criteria],
  );

  const [selectedItem, setSelectedItem] = useState<MediaItem | null>(() =>
    selectRandomCandidate(candidates),
  );

  useEffect(() => {
    if (!selectedItem || !candidates.some((c) => c.id === selectedItem.id)) {
      setSelectedItem(selectRandomCandidate(candidates));
    }
  }, [candidates, selectedItem]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const handleRollAnother = () => {
    setSelectedItem(selectRandomCandidate(candidates, selectedItem?.id));
  };

  const entry = selectedItem ? getEntry(trackerState, selectedItem.id) : null;
  const selectedImages = selectedItem ? getMediaImages(selectedItem.imdbId) : null;
  const [backdropFailed, setBackdropFailed] = useState(false);

  useEffect(() => {
    setBackdropFailed(false);
  }, [selectedItem?.imdbId]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/75 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pick-next-heading"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[92dvh] flex flex-col bg-[#111318] border-t sm:border border-[#22252F] rounded-t-2xl sm:rounded-lg overflow-hidden"
      >
        <div className="px-5 sm:px-6 py-4 border-b border-[#1E212B] flex items-center justify-between shrink-0">
          <div>
            <h2
              id="pick-next-heading"
              className="font-serif text-xl font-medium text-[#F3F2EE]"
            >
              Tonight’s Screening
            </h2>
            <p className="mt-0.5 text-xs text-[#858894] font-mono tabular-nums">
              {candidates.length} unwatched {candidates.length === 1 ? 'title' : 'titles'} available
            </p>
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
          {/* Criteria selectors */}
          <div className="px-5 sm:px-6 py-4 border-b border-[#1E212B] grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="pick-type" className="block text-xs text-[#7C808E] mb-1">
                Format
              </label>
              <select
                id="pick-type"
                value={criteria.type}
                onChange={(e) =>
                  setCriteria((prev) => ({
                    ...prev,
                    type: e.target.value as PickNextCriteria['type'],
                  }))
                }
                className="w-full min-h-[42px] sm:min-h-0 px-3 py-2 text-sm sm:text-xs bg-[#0D0E11] text-[#F3F2EE] border border-[#252935] rounded-md cursor-pointer"
              >
                <option value="either">Movies or TV Shows</option>
                <option value="movie">Movies only</option>
                <option value="tv">TV Shows only</option>
              </select>
            </div>

            <div>
              <label htmlFor="pick-genre" className="block text-xs text-[#7C808E] mb-1">
                Genre
              </label>
              <select
                id="pick-genre"
                value={criteria.genre}
                onChange={(e) =>
                  setCriteria((prev) => ({ ...prev, genre: e.target.value }))
                }
                className="w-full min-h-[42px] sm:min-h-0 px-3 py-2 text-sm sm:text-xs bg-[#0D0E11] text-[#F3F2EE] border border-[#252935] rounded-md cursor-pointer"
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
              <label htmlFor="pick-decade" className="block text-xs text-[#7C808E] mb-1">
                Decade
              </label>
              <select
                id="pick-decade"
                value={criteria.decade}
                onChange={(e) =>
                  setCriteria((prev) => ({ ...prev, decade: e.target.value }))
                }
                className="w-full min-h-[42px] sm:min-h-0 px-3 py-2 text-sm sm:text-xs bg-[#0D0E11] text-[#F3F2EE] border border-[#252935] rounded-md cursor-pointer"
              >
                <option value="all">Any decade</option>
                {decades.map((d) => (
                  <option key={d} value={String(d)}>
                    {d}s
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Result card */}
          <div className="p-5 sm:p-6">
            {!selectedItem || !entry ? (
              <div className="py-10 text-center">
                <p className="font-serif text-lg text-[#F3F2EE]">
                  No unwatched titles match those filters
                </p>
                <p className="mt-1 text-sm text-[#8E919E]">
                  Try broadening the format, genre, or decade above.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="relative rounded-lg overflow-hidden border border-[#1E212B] bg-[#0D0E11]">
                  <img
                    src={
                      selectedImages?.backdropUrl && !backdropFailed
                        ? selectedImages.backdropUrl
                        : selectedItem.type === 'movie'
                          ? CINEMA_IMAGES.moviesSpotlight
                          : CINEMA_IMAGES.showsSpotlight
                    }
                    alt={`Backdrop for ${selectedItem.title}`}
                    referrerPolicy="no-referrer"
                    loading="eager"
                    decoding="async"
                    onError={() => setBackdropFailed(true)}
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
                        {selectedItem.type === 'movie' ? 'Top 250 Movie' : 'Top 250 TV Show'} ·{' '}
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
                  <button
                    type="button"
                    onClick={handleRollAnother}
                    disabled={candidates.length <= 1}
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold bg-[#EAB308] text-[#0D0E11] hover:bg-[#F5C518] active:scale-[0.98] rounded-md transition-all duration-150 disabled:opacity-40 cursor-pointer"
                  >
                    <Shuffle className="w-4 h-4" aria-hidden="true" />
                    <span>Roll Another</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleWatchlist(selectedItem)}
                      className={`flex-1 sm:flex-none min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                        entry.watchlist
                          ? 'bg-[#2A2311] text-[#FDE047] border-[#614D15]'
                          : 'bg-transparent text-[#F3F2EE] border-[#252935] hover:border-[#494F62]'
                      }`}
                    >
                      <Bookmark
                        className={`w-3.5 h-3.5 ${entry.watchlist ? 'fill-[#FDE047]' : ''}`}
                        aria-hidden="true"
                      />
                      <span>{entry.watchlist ? 'Queued' : 'Watchlist'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleWatched(selectedItem)}
                      className="flex-1 sm:flex-none min-h-[42px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-transparent text-[#F3F2EE] border border-[#252935] hover:border-[#494F62] rounded-md transition-colors cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Watched</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenDetail(selectedItem, 'overview');
                      }}
                      className="min-h-[42px] sm:min-h-0 px-3 py-2 text-xs font-medium text-[#B7B9C2] hover:text-white cursor-pointer"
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
