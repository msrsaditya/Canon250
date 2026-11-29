import { useEffect, useMemo, useState } from 'react';
import { Bookmark, Check, Shuffle, Star, X } from 'lucide-react';
import type { MediaItem, PickNextCriteria, TrackerState } from '../types/media';
import { CINEMA_IMAGES } from '../data/catalog';
import {
  formatRank,
  formatRuntime,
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
  onOpenDetail: (item: MediaItem) => void;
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
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleRollAnother = () => {
    setSelectedItem(selectRandomCandidate(candidates, selectedItem?.id));
  };

  const entry = selectedItem ? getEntry(trackerState, selectedItem.id) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pick-next-heading"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-[#111318] border border-[#262A34] rounded-lg overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-[#22252F] flex items-center justify-between">
          <div>
            <h2
              id="pick-next-heading"
              className="font-serif text-xl font-medium text-[#F3F2EE]"
            >
              Tonight’s Screening
            </h2>
            <p className="text-xs text-[#9A9CA6] font-mono tabular-nums">
              {candidates.length} unwatched {candidates.length === 1 ? 'title' : 'titles'} match your criteria
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Pick Next modal"
            className="p-2 rounded-md text-[#9A9CA6] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Criteria selectors */}
        <div className="px-6 py-4 bg-[#14161B] border-b border-[#22252F] grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="pick-type" className="block text-xs text-[#8E919E] mb-1">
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
              className="w-full px-3 py-2 text-xs bg-[#0D0E11] text-[#F3F2EE] border border-[#282C38] rounded-md cursor-pointer"
            >
              <option value="either">Movies or TV Shows</option>
              <option value="movie">Movies only</option>
              <option value="tv">TV Shows only</option>
            </select>
          </div>

          <div>
            <label htmlFor="pick-genre" className="block text-xs text-[#8E919E] mb-1">
              Genre
            </label>
            <select
              id="pick-genre"
              value={criteria.genre}
              onChange={(e) =>
                setCriteria((prev) => ({ ...prev, genre: e.target.value }))
              }
              className="w-full px-3 py-2 text-xs bg-[#0D0E11] text-[#F3F2EE] border border-[#282C38] rounded-md cursor-pointer"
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
            <label htmlFor="pick-decade" className="block text-xs text-[#8E919E] mb-1">
              Decade
            </label>
            <select
              id="pick-decade"
              value={criteria.decade}
              onChange={(e) =>
                setCriteria((prev) => ({ ...prev, decade: e.target.value }))
              }
              className="w-full px-3 py-2 text-xs bg-[#0D0E11] text-[#F3F2EE] border border-[#282C38] rounded-md cursor-pointer"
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
        <div className="p-6">
          {!selectedItem || !entry ? (
            <div className="py-10 text-center">
              <p className="font-serif text-lg text-[#F3F2EE]">
                No unwatched titles match those filters
              </p>
              <p className="mt-1 text-sm text-[#9A9CA6]">
                Try broadening the format, genre, or decade above.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="relative rounded-lg overflow-hidden border border-[#262A34] bg-[#0D0E11]">
                <img
                  src={
                    selectedItem.type === 'movie'
                      ? CINEMA_IMAGES.moviesSpotlight
                      : CINEMA_IMAGES.showsSpotlight
                  }
                  alt="Cinema backdrop"
                  referrerPolicy="no-referrer"
                  className="w-full h-44 object-cover opacity-50"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#0D0E11] via-[#0D0E11]/75 to-transparent"
                />

                <div className="absolute inset-x-0 bottom-0 p-5">
                  <p className="font-mono text-xs text-[#F5C518] tabular-nums">
                    {selectedItem.type === 'movie' ? 'Top 250 Movie' : 'Top 250 TV Show'} ·{' '}
                    {formatRank(selectedItem.rank)}
                  </p>
                  <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h3 className="font-serif text-2xl font-medium text-[#F3F2EE]">
                      {selectedItem.title}
                    </h3>
                    <span className="inline-flex items-center gap-1 font-mono text-sm font-semibold text-[#F5C518] tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-[#F5C518]" aria-hidden="true" />
                      {selectedItem.imdbRating.toFixed(1)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#B7B9C2]">
                    {formatYearSpan(selectedItem)} · {selectedItem.creator} ·{' '}
                    {selectedItem.genres.join(' / ')} ·{' '}
                    {selectedItem.type === 'movie'
                      ? formatRuntime(selectedItem.runtimeMins)
                      : `${selectedItem.episodes} episodes`}
                  </p>
                </div>
              </div>

              <p className="text-sm text-[#D6D6D2] leading-relaxed">
                {selectedItem.synopsis}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleRollAnother}
                  disabled={candidates.length <= 1}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-[#EAB308] text-[#0D0E11] hover:bg-[#F5C518] rounded-md transition-colors disabled:opacity-40 cursor-pointer"
                >
                  <Shuffle className="w-4 h-4" aria-hidden="true" />
                  <span>Roll Another</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleWatchlist(selectedItem)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                      entry.watchlist
                        ? 'bg-[#2C2512] text-[#FDE047] border-[#6B5416]'
                        : 'bg-[#181B22] text-[#F3F2EE] border-[#2C303D] hover:border-[#494F62]'
                    }`}
                  >
                    <Bookmark
                      className={`w-3.5 h-3.5 ${entry.watchlist ? 'fill-[#FDE047]' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{entry.watchlist ? 'In Watchlist' : 'Add to Watchlist'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleWatched(selectedItem)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#181B22] text-[#F3F2EE] border border-[#2C303D] hover:border-[#494F62] rounded-md transition-colors cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Mark Watched</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenDetail(selectedItem);
                    }}
                    className="px-3.5 py-2 text-xs font-medium text-[#B7B9C2] hover:text-white cursor-pointer"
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
  );
}
