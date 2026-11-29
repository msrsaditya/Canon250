import { useEffect, useState } from 'react';
import { Bookmark, Check, Minus, Plus, Star, X } from 'lucide-react';
import type { MediaItem, UserEntry } from '../types/media';
import { CINEMA_IMAGES } from '../data/catalog';
import {
  formatRank,
  formatRuntime,
  formatYearSpan,
  todayDateString,
} from '../utils/trackerLogic';

interface DetailDrawerProps {
  item: MediaItem;
  entry: UserEntry;
  onClose: () => void;
  onToggleWatched: (item: MediaItem) => void;
  onToggleWatchlist: (item: MediaItem) => void;
  onSetRating: (id: string, rating: number | null) => void;
  onUpdateDetails: (
    item: MediaItem,
    patch: Partial<
      Pick<
        UserEntry,
        'notes' | 'watchedDate' | 'rewatchCount' | 'episodesWatched'
      >
    >,
  ) => void;
}

export function DetailDrawer({
  item,
  entry,
  onClose,
  onToggleWatched,
  onToggleWatchlist,
  onSetRating,
  onUpdateDetails,
}: DetailDrawerProps) {
  const [notesDraft, setNotesDraft] = useState(entry.notes);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setNotesDraft(entry.notes);
  }, [item.id, entry.notes]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const stillSrc =
    item.genres.includes('Sci-Fi') || item.genres.includes('Adventure')
      ? CINEMA_IMAGES.scifiStill
      : CINEMA_IMAGES.dramaStill;

  const handleSaveNotes = () => {
    onUpdateDetails(item, { notes: notesDraft.trim() });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-drawer-title"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-xl h-full bg-[#111318] border-l border-[#252833] overflow-hidden flex flex-col"
      >
        {/* Atmospheric cinema banner header (always visible while body scrolls) */}
        <div className="relative h-36 sm:h-40 shrink-0 overflow-hidden border-b border-[#23262F]">
          <img
            src={stillSrc}
            alt="Atmospheric 35mm cinema still"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center opacity-65"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#111318] via-[#111318]/65 to-[#111318]/20"
          />

          <button
            type="button"
            onClick={onClose}
            aria-label="Close details panel"
            className="absolute top-3.5 right-4 p-2 rounded-md bg-[#0D0E11]/85 border border-[#2D313F] text-[#D6D6D2] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>

          <div className="absolute bottom-3.5 left-6 right-14">
            <p className="font-mono text-xs text-[#F5C518] tabular-nums">
              {formatRank(item.rank)} · {item.type === 'movie' ? 'IMDb Top 250 Movies' : 'IMDb Top 250 TV Shows'}
            </p>
            <h2
              id="detail-drawer-title"
              className="mt-1 font-serif text-2xl sm:text-3xl font-medium text-[#F3F2EE] leading-tight truncate"
            >
              {item.title}
            </h2>
          </div>
        </div>

        {/* Independently scrollable body */}
        <div className="p-6 space-y-6 flex-1 overflow-y-auto">
          {/* Metadata definition line & synopsis */}
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-[#A1A4B0]">
              <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#F5C518] tabular-nums">
                <Star className="w-3.5 h-3.5 fill-[#F5C518]" aria-hidden="true" />
                {item.imdbRating.toFixed(1)} IMDb
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{formatYearSpan(item)}</span>
              <span aria-hidden="true">·</span>
              <span>
                {item.type === 'movie'
                  ? formatRuntime(item.runtimeMins)
                  : `${item.episodes} episodes (${item.runtimeMins}m avg)`}
              </span>
              <span aria-hidden="true">·</span>
              <span>{item.genres.join(' / ')}</span>
            </div>

            <p className="mt-1 text-xs text-[#858894]">
              {item.type === 'movie' ? 'Directed by' : 'Created by / Network:'} {item.creator}
            </p>

            <p className="mt-4 text-sm text-[#D6D6D2] leading-relaxed">
              {item.synopsis}
            </p>
          </div>

          {/* Primary tracking actions */}
          <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[#22252F]">
            <button
              type="button"
              onClick={() => onToggleWatched(item)}
              aria-pressed={entry.watched}
              className={`flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-md border transition-colors cursor-pointer ${
                entry.watched
                  ? 'bg-[#183022] text-[#86EFAC] border-[#29533A] hover:bg-[#1F3D2B]'
                  : 'bg-[#F3F2EE] text-[#0D0E11] border-transparent hover:bg-white'
              }`}
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>{entry.watched ? 'Watched' : 'Mark as Watched'}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleWatchlist(item)}
              aria-pressed={entry.watchlist}
              className={`flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-md border transition-colors cursor-pointer ${
                entry.watchlist
                  ? 'bg-[#2C2512] text-[#FDE047] border-[#6B5416] hover:bg-[#382F16]'
                  : 'bg-[#181B22] text-[#E5E5E0] border-[#2D313F] hover:border-[#494F62]'
              }`}
            >
              <Bookmark
                className={`w-4 h-4 ${entry.watchlist ? 'fill-[#FDE047]' : ''}`}
                aria-hidden="true"
              />
              <span>{entry.watchlist ? 'In Watchlist' : 'Add to Watchlist'}</span>
            </button>
          </div>

          {/* TV Episode Progress Tracker */}
          {item.type === 'tv' && item.episodes && (
            <div className="pt-5 border-t border-[#22252F]">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium text-[#F3F2EE]">Episode Progress</h3>
                <span className="font-mono text-xs text-[#F5C518] tabular-nums">
                  {entry.episodesWatched} / {item.episodes} episodes
                </span>
              </div>

              <div className="mt-2.5 h-1.5 w-full bg-[#22252F] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#EAB308] transition-[width] duration-200"
                  style={{
                    width: `${Math.min(100, (entry.episodesWatched / item.episodes) * 100)}%`,
                  }}
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateDetails(item, {
                      episodesWatched: Math.max(0, entry.episodesWatched - 1),
                    })
                  }
                  disabled={entry.episodesWatched <= 0}
                  aria-label="Decrease watched episodes by 1"
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#181B22] text-[#D6D6D2] border border-[#2C303D] rounded-md hover:border-[#474D61] disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>1 Ep</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onUpdateDetails(item, {
                      episodesWatched: Math.min(item.episodes!, entry.episodesWatched + 1),
                    })
                  }
                  disabled={entry.episodesWatched >= item.episodes}
                  aria-label="Increase watched episodes by 1"
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#222631] text-[#F3F2EE] border border-[#353B4C] rounded-md hover:bg-[#2B303F] disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Next Episode</span>
                </button>

                {entry.episodesWatched < item.episodes && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateDetails(item, { episodesWatched: item.episodes! })
                    }
                    className="ml-auto px-3 py-1.5 text-xs font-medium text-[#F5C518] hover:underline cursor-pointer"
                  >
                    Mark Series Complete
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Personal Rating 1–10 */}
          <div className="pt-5 border-t border-[#22252F]">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-[#F3F2EE]">My Rating</h3>
              {entry.personalRating !== null && (
                <button
                  type="button"
                  onClick={() => onSetRating(item.id, null)}
                  className="text-xs text-[#9A9CA6] hover:text-[#F3F2EE] cursor-pointer"
                >
                  Clear rating
                </button>
              )}
            </div>

            <div
              role="group"
              aria-label={`Personal rating out of 10 for ${item.title}`}
              className="mt-3 grid grid-cols-5 sm:grid-cols-10 gap-1.5"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((score) => {
                const selected = entry.personalRating === score;
                return (
                  <button
                    key={score}
                    type="button"
                    aria-pressed={selected}
                    aria-label={`Rate ${score} out of 10`}
                    onClick={() => onSetRating(item.id, score)}
                    className={`h-9 font-mono text-xs font-semibold rounded-md border transition-colors tabular-nums cursor-pointer ${
                      selected
                        ? 'bg-[#EAB308] text-[#0D0E11] border-[#EAB308]'
                        : 'bg-[#181B22] text-[#B7B9C2] border-[#282C38] hover:border-[#494F62] hover:text-white'
                    }`}
                  >
                    {score}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Date Watched & Rewatch Count */}
          <div className="pt-5 border-t border-[#22252F] grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="watched-date-input"
                className="block text-xs font-medium text-[#9A9CA6]"
              >
                Date watched
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  id="watched-date-input"
                  type="date"
                  value={entry.watchedDate ?? ''}
                  onChange={(e) =>
                    onUpdateDetails(item, {
                      watchedDate: e.target.value || null,
                    })
                  }
                  className="flex-1 px-3 py-2 text-xs font-mono bg-[#181B22] text-[#F3F2EE] border border-[#282C38] rounded-md"
                />
                {!entry.watchedDate && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateDetails(item, { watchedDate: todayDateString() })
                    }
                    className="px-2.5 py-2 text-xs text-[#F5C518] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    Today
                  </button>
                )}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#9A9CA6]">
                Total viewings
              </span>
              <div className="mt-1.5 inline-flex items-center gap-3">
                <button
                  type="button"
                  aria-label="Decrease viewings count"
                  disabled={entry.rewatchCount <= 0}
                  onClick={() =>
                    onUpdateDetails(item, {
                      rewatchCount: Math.max(0, entry.rewatchCount - 1),
                    })
                  }
                  className="p-2 bg-[#181B22] border border-[#282C38] rounded-md text-[#D6D6D2] hover:border-[#474D61] disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <span className="font-mono text-sm font-medium text-[#F3F2EE] tabular-nums w-8 text-center">
                  {entry.rewatchCount}
                </span>
                <button
                  type="button"
                  aria-label="Increase viewings count"
                  onClick={() =>
                    onUpdateDetails(item, {
                      rewatchCount: entry.rewatchCount + 1,
                    })
                  }
                  className="p-2 bg-[#181B22] border border-[#282C38] rounded-md text-[#D6D6D2] hover:border-[#474D61] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          {/* Personal Screening Notes */}
          <div className="pt-5 border-t border-[#22252F]">
            <div className="flex items-center justify-between">
              <label
                htmlFor="screening-notes"
                className="text-sm font-medium text-[#F3F2EE]"
              >
                Screening Notes
              </label>
              {savedNotice && (
                <span className="text-xs text-[#86EFAC]">Notes saved</span>
              )}
            </div>
            <textarea
              id="screening-notes"
              rows={4}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              placeholder="Write your thoughts, favorite scene, or screening format..."
              className="mt-2 w-full px-3.5 py-2.5 text-sm bg-[#181B22] text-[#F3F2EE] placeholder:text-[#6C6F7D] border border-[#282C38] rounded-md focus:border-[#EAB308] focus:outline-none resize-y"
            />
            <div className="mt-2.5 flex justify-end">
              <button
                type="button"
                onClick={handleSaveNotes}
                className="px-4 py-2 text-xs font-semibold bg-[#EAB308] text-[#0D0E11] hover:bg-[#F5C518] rounded-md transition-colors cursor-pointer"
              >
                Save Notes
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
