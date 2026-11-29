import { useCallback, useEffect, useRef, useState } from 'react';
import { Bookmark, Check, Minus, Plus, Star, X } from 'lucide-react';
import type { MediaItem, UserEntry } from '../types/media';
import { CINEMA_IMAGES } from '../data/catalog';
import { getMediaImages, getResizedImdbImageUrl } from '../utils/imageTable';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { PosterThumb } from './PosterThumb';
import {
  MAX_EPISODES_WATCHED,
  MAX_NOTES_LENGTH,
  MAX_REWATCH_COUNT,
  formatItemRuntime,
  formatRank,
  formatVotes,
  formatYearSpan,
  todayDateString,
} from '../utils/trackerLogic';

export type DetailDrawerTab = 'overview' | 'log';

interface DetailDrawerProps {
  item: MediaItem;
  entry: UserEntry;
  initialTab?: DetailDrawerTab;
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
  initialTab = 'overview',
  onClose,
  onToggleWatched,
  onToggleWatchlist,
  onSetRating,
  onUpdateDetails,
}: DetailDrawerProps) {
  const [activeTab, setActiveTab] = useState<DetailDrawerTab>(initialTab);
  const [notesDraft, setNotesDraft] = useState(entry.notes);
  const [episodeInput, setEpisodeInput] = useState(String(entry.episodesWatched));
  const [savedNotice, setSavedNotice] = useState(false);
  const { backdropUrl: rawBackdropUrl } = getMediaImages(item.imdbId);
  const resizedBackdropUrl = getResizedImdbImageUrl(rawBackdropUrl, 1280);
  const [backdropStage, setBackdropStage] = useState<'resized' | 'raw' | 'fallback'>('resized');
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const touchStartYRef = useRef<number | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [item.id, initialTab]);

  useEffect(() => {
    setNotesDraft(entry.notes);
  }, [item.id, entry.notes]);

  useEffect(() => {
    setEpisodeInput(String(entry.episodesWatched));
  }, [item.id, entry.episodesWatched]);

  useEffect(() => {
    setBackdropStage('resized');
  }, [item.imdbId, rawBackdropUrl]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  const normalizedDraft = notesDraft.trim().slice(0, MAX_NOTES_LENGTH);
  const normalizedStoredNotes = entry.notes.trim().slice(0, MAX_NOTES_LENGTH);
  const hasUnsavedNotes = normalizedDraft !== normalizedStoredNotes;

  const commitNotesIfDirty = useCallback(
    (showNotice = false) => {
      const nextNotes = notesDraft.trim().slice(0, MAX_NOTES_LENGTH);
      if (nextNotes !== entry.notes.trim().slice(0, MAX_NOTES_LENGTH)) {
        onUpdateDetails(item, { notes: nextNotes });
      }
      if (showNotice) {
        setSavedNotice(true);
        if (savedTimerRef.current !== null) {
          window.clearTimeout(savedTimerRef.current);
        }
        savedTimerRef.current = window.setTimeout(() => setSavedNotice(false), 1800);
      }
    },
    [entry.notes, item, notesDraft, onUpdateDetails],
  );

  const commitEpisodeInput = useCallback(
    (raw: string) => {
      if (item.type !== 'tv') return;
      const trimmed = raw.trim();
      if (!trimmed) {
        setEpisodeInput(String(entry.episodesWatched));
        return;
      }
      const parsed = Number(trimmed);
      if (!Number.isFinite(parsed)) {
        setEpisodeInput(String(entry.episodesWatched));
        return;
      }
      const clamped = Math.max(0, Math.min(MAX_EPISODES_WATCHED, Math.floor(parsed)));
      setEpisodeInput(String(clamped));
      if (clamped !== entry.episodesWatched) {
        onUpdateDetails(item, { episodesWatched: clamped });
      }
    },
    [entry.episodesWatched, item, onUpdateDetails],
  );

  const handleClose = useCallback(() => {
    commitNotesIfDirty(false);
    commitEpisodeInput(episodeInput);
    onClose();
  }, [commitEpisodeInput, commitNotesIfDirty, episodeInput, onClose]);

  useDialogA11y(dialogRef, handleClose);

  const fallbackStill =
    item.genres.includes('Sci-Fi') || item.genres.includes('Adventure')
      ? CINEMA_IMAGES.scifiStill
      : CINEMA_IMAGES.dramaStill;
  const usingExternalBackdrop = Boolean(rawBackdropUrl) && backdropStage !== 'fallback';
  const stillSrc = usingExternalBackdrop
    ? backdropStage === 'resized'
      ? resizedBackdropUrl
      : rawBackdropUrl
    : fallbackStill;

  const handleSaveNotes = () => {
    commitNotesIfDirty(true);
  };

  const hasDistinctOriginalTitle =
    Boolean(item.originalTitle) && item.originalTitle !== item.title;

  const awardsText =
    item.awardsWins !== null || item.awardsNominations !== null
      ? [
          item.awardsWins !== null
            ? `${item.awardsWins} ${item.awardsWins === 1 ? 'win' : 'wins'}`
            : null,
          item.awardsNominations !== null
            ? `${item.awardsNominations} ${item.awardsNominations === 1 ? 'nomination' : 'nominations'}`
            : null,
        ]
          .filter(Boolean)
          .join(' · ')
      : null;

  const logBadge =
    entry.personalRating !== null
      ? `${entry.personalRating}/10`
      : entry.notes.trim() || entry.episodesWatched > 0 || entry.watchedDate
        ? 'Logged'
        : null;

  const handleSheetTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (window.innerWidth >= 640) return;
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleSheetTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null) return;
    const currentY = e.touches[0]?.clientY ?? touchStartYRef.current;
    const delta = Math.max(0, currentY - touchStartYRef.current);
    setDragOffsetY(Math.min(delta, 240));
  };

  const handleSheetTouchEnd = () => {
    if (touchStartYRef.current === null) return;
    touchStartYRef.current = null;
    if (dragOffsetY >= 84) {
      handleClose();
    } else {
      setDragOffsetY(0);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-black/75 backdrop-blur-[2px]"
      onClick={handleClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-drawer-title"
        onClick={(e) => e.stopPropagation()}
        style={
          dragOffsetY > 0
            ? { transform: `translateY(${dragOffsetY}px)` }
            : undefined
        }
        className={`relative w-full sm:max-w-xl h-[94dvh] sm:h-full bg-[#111318] border-t sm:border-t-0 sm:border-l border-[#22252F] rounded-t-2xl sm:rounded-none overflow-hidden flex flex-col focus:outline-none ${
          dragOffsetY === 0 ? 'transition-transform duration-200 ease-out' : ''
        }`}
      >
        {/* Backdrop banner header (swipe down to dismiss on mobile) */}
        <div
          onTouchStart={handleSheetTouchStart}
          onTouchMove={handleSheetTouchMove}
          onTouchEnd={handleSheetTouchEnd}
          onTouchCancel={handleSheetTouchEnd}
          className="relative h-44 sm:h-48 shrink-0 overflow-hidden bg-[#0D0E11] touch-none sm:touch-auto"
        >
          <img
            src={stillSrc}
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
            className={`w-full h-full object-cover opacity-65 ${
              usingExternalBackdrop ? 'object-center' : 'object-[center_35%]'
            }`}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#111318] via-[#111318]/70 to-[#111318]/25"
          />

          {/* Subtle mobile sheet drag handle */}
          <div
            aria-hidden="true"
            className="sm:hidden absolute top-2.5 left-1/2 -translate-x-1/2 w-10 h-1 rounded-full bg-white/30"
          />

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close details panel"
            className="absolute top-3.5 right-3.5 sm:top-4 sm:right-4 w-10 h-10 sm:w-9 sm:h-9 inline-flex items-center justify-center rounded-md bg-[#0D0E11]/85 border border-[#2B2F3C] text-[#D6D6D2] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>

          <div className="absolute bottom-4 left-5 sm:left-6 right-14">
            <p className="font-mono text-xs text-[#F5C518] tabular-nums">
              {formatRank(item.rank)} · {item.type === 'movie' ? 'Top 250 Movies' : 'Top 250 TV Shows'} · {item.imdbId}
            </p>
            <h2
              id="detail-drawer-title"
              className="mt-1 font-serif text-2xl sm:text-3xl font-medium text-[#F3F2EE] leading-tight line-clamp-2 [text-wrap:balance]"
            >
              {item.title}
            </h2>
            {hasDistinctOriginalTitle && (
              <p className="mt-0.5 text-xs text-[#A1A4B0] truncate">
                Original title: {item.originalTitle}
              </p>
            )}
          </div>
        </div>

        {/* Sticky tracking actions + Overview / My Log tabs */}
        <div className="px-5 sm:px-6 pt-4 border-b border-[#1E212B] bg-[#111318] shrink-0">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onToggleWatched(item)}
              aria-pressed={entry.watched}
              className={`flex-1 min-h-[44px] sm:min-h-[40px] inline-flex items-center justify-center gap-2 px-3 sm:px-4 py-2 text-sm font-medium rounded-md border transition-all duration-150 active:scale-[0.98] whitespace-nowrap cursor-pointer ${
                entry.watched
                  ? 'bg-[#172E20] text-[#86EFAC] border-[#274F37] hover:bg-[#1E3B29]'
                  : 'bg-[#F3F2EE] text-[#0D0E11] border-transparent hover:bg-white'
              }`}
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>{entry.watched ? 'Watched' : 'Mark Watched'}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleWatchlist(item)}
              aria-pressed={entry.watchlist}
              className={`flex-1 min-h-[44px] sm:min-h-[40px] inline-flex items-center justify-center gap-2 px-3 sm:px-4 py-2 text-sm font-medium rounded-md border transition-all duration-150 active:scale-[0.98] whitespace-nowrap cursor-pointer ${
                entry.watchlist
                  ? 'bg-[#2A2311] text-[#FDE047] border-[#614D15] hover:bg-[#352C15]'
                  : 'bg-transparent text-[#E5E5E0] border-[#2B2F3C] hover:border-[#494F62]'
              }`}
            >
              <Bookmark
                className={`w-4 h-4 ${entry.watchlist ? 'fill-[#FDE047]' : ''}`}
                aria-hidden="true"
              />
              <span>{entry.watchlist ? 'In Watchlist' : 'Watchlist'}</span>
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Title detail sections"
            className="mt-3 flex items-center gap-6"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'overview'}
              onClick={() => setActiveTab('overview')}
              className={`relative min-h-[44px] py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                activeTab === 'overview'
                  ? 'text-[#F3F2EE]'
                  : 'text-[#858894] hover:text-[#D6D6D2]'
              }`}
            >
              Overview
              {activeTab === 'overview' && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-[#EAB308]"
                />
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'log'}
              onClick={() => setActiveTab('log')}
              className={`relative min-h-[44px] py-2.5 text-sm font-medium transition-colors inline-flex items-center gap-2 cursor-pointer ${
                activeTab === 'log'
                  ? 'text-[#F3F2EE]'
                  : 'text-[#858894] hover:text-[#D6D6D2]'
              }`}
            >
              <span>My Log</span>
              {logBadge && (
                <span className="font-mono text-xs text-[#F5C518] tabular-nums">
                  {logBadge}
                </span>
              )}
              {activeTab === 'log' && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-[#EAB308]"
                />
              )}
            </button>
          </div>
        </div>

        {/* Scrollable tab panel content */}
        <div className="p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] flex-1 overflow-y-auto overscroll-y-contain">
          {activeTab === 'overview' ? (
            <div className="space-y-7" role="tabpanel" aria-label="Overview">
              {/* Poster + Core Metadata */}
              <div className="flex items-start gap-4 sm:gap-5">
                <PosterThumb item={item} size="lg" />
                <div className="min-w-0 flex-1 space-y-2.5">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="inline-flex items-center gap-1 font-mono text-base font-semibold text-[#F5C518] tabular-nums">
                      <Star className="w-4 h-4 fill-[#F5C518]" aria-hidden="true" />
                      {item.imdbRating.toFixed(1)}
                    </span>
                    <span className="font-mono text-xs text-[#858894] tabular-nums">
                      {formatVotes(item.votes)} votes
                    </span>
                    {item.metascore !== null && (
                      <span className="font-mono text-xs text-[#86EFAC] tabular-nums">
                        Metascore {item.metascore}
                      </span>
                    )}
                  </div>

                  <p className="font-mono text-xs text-[#B7B9C2] tabular-nums">
                    {[
                      formatYearSpan(item),
                      item.showType ?? null,
                      item.runtimeMins !== null ? formatItemRuntime(item) : null,
                      item.certificate,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>

                  <p className="text-xs text-[#8E919E]">
                    {item.genres.join(' / ')}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-medium text-[#8E919E]">Synopsis</h3>
                <p className="mt-2 text-sm text-[#D6D6D2] leading-relaxed">
                  {item.synopsis}
                </p>
              </div>

              {/* Credits Group */}
              {(item.directors.length > 0 || item.writers.length > 0 || item.stars.length > 0) && (
                <div className="pt-6 border-t border-[#1E212B]">
                  <h3 className="text-xs font-medium text-[#8E919E]">Credits</h3>
                  <dl className="mt-3.5 space-y-3.5 text-sm">
                    {item.directors.length > 0 && (
                      <div>
                        <dt className="text-xs text-[#7C808E]">
                          {item.type === 'movie'
                            ? item.directors.length === 1
                              ? 'Director'
                              : 'Directors'
                            : 'Episode Directors'}
                        </dt>
                        <dd className="mt-0.5 text-[#E5E5E0]">{item.directors.join(', ')}</dd>
                      </div>
                    )}

                    {item.writers.length > 0 && (
                      <div>
                        <dt className="text-xs text-[#7C808E]">Writers</dt>
                        <dd className="mt-0.5 text-[#E5E5E0]">{item.writers.join(', ')}</dd>
                      </div>
                    )}

                    {item.stars.length > 0 && (
                      <div>
                        <dt className="text-xs text-[#7C808E]">Stars</dt>
                        <dd className="mt-0.5 text-[#E5E5E0]">{item.stars.join(', ')}</dd>
                      </div>
                    )}
                  </dl>
                </div>
              )}

              {/* Release & Recognition Group */}
              {(item.releaseDate || awardsText || item.countries.length > 0 || item.languages.length > 0) && (
                <div className="pt-6 border-t border-[#1E212B]">
                  <h3 className="text-xs font-medium text-[#8E919E]">
                    Release &amp; Recognition
                  </h3>
                  <dl className="mt-3.5 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
                    {item.releaseDate && (
                      <div>
                        <dt className="text-xs text-[#7C808E]">Release Date</dt>
                        <dd className="mt-0.5 font-mono text-xs text-[#D6D6D2] tabular-nums">
                          {item.releaseDate}
                        </dd>
                      </div>
                    )}

                    {awardsText && (
                      <div>
                        <dt className="text-xs text-[#7C808E]">Prestigious Awards</dt>
                        <dd className="mt-0.5 font-mono text-xs text-[#F5C518] tabular-nums">
                          {awardsText}
                        </dd>
                      </div>
                    )}

                    {item.countries.length > 0 && (
                      <div>
                        <dt className="text-xs text-[#7C808E]">Countries</dt>
                        <dd className="mt-0.5 text-xs text-[#D6D6D2]">{item.countries.join(', ')}</dd>
                      </div>
                    )}

                    {item.languages.length > 0 && (
                      <div>
                        <dt className="text-xs text-[#7C808E]">Languages</dt>
                        <dd className="mt-0.5 text-xs text-[#D6D6D2]">{item.languages.join(', ')}</dd>
                      </div>
                    )}
                  </dl>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-7" role="tabpanel" aria-label="My Log">
              {/* Personal Rating 1–10 */}
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-medium text-[#8E919E]">My Rating</h3>
                  {entry.personalRating !== null && (
                    <button
                      type="button"
                      onClick={() => onSetRating(item.id, null)}
                      className="text-xs text-[#8E919E] hover:text-[#F3F2EE] cursor-pointer"
                    >
                      Clear rating
                    </button>
                  )}
                </div>

                <div
                  role="group"
                  aria-label={`Personal rating out of 10 for ${item.title}`}
                  className="mt-3 grid grid-cols-5 sm:grid-cols-10 gap-2 sm:gap-1.5"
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
                        className={`h-11 sm:h-9 font-mono text-xs font-semibold rounded-md border transition-all duration-150 active:scale-95 tabular-nums cursor-pointer ${
                          selected
                            ? 'bg-[#EAB308] text-[#0D0E11] border-[#EAB308]'
                            : 'bg-[#161920] text-[#B7B9C2] border-[#252935] hover:border-[#494F62] hover:text-white'
                        }`}
                      >
                        {score}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* TV Episode Counter */}
              {item.type === 'tv' && (
                <div className="pt-6 border-t border-[#1E212B]">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="episodes-watched-input"
                      className="text-xs font-medium text-[#8E919E]"
                    >
                      Episodes Logged
                    </label>
                    <span className="font-mono text-xs text-[#F5C518] tabular-nums">
                      {entry.episodesWatched} {entry.episodesWatched === 1 ? 'episode' : 'episodes'}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateDetails(item, {
                          episodesWatched: Math.max(0, entry.episodesWatched - 1),
                        })
                      }
                      disabled={entry.episodesWatched <= 0}
                      aria-label="Decrease watched episodes by 1"
                      className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 text-xs font-medium bg-[#161920] text-[#D6D6D2] border border-[#282C38] rounded-md hover:border-[#474D61] disabled:opacity-40 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>1 Ep</span>
                    </button>

                    <input
                      id="episodes-watched-input"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={MAX_EPISODES_WATCHED}
                      aria-label="Episodes watched count"
                      value={episodeInput}
                      onChange={(e) => setEpisodeInput(e.target.value)}
                      onBlur={() => commitEpisodeInput(episodeInput)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          commitEpisodeInput(episodeInput);
                        }
                      }}
                      className="w-24 min-h-[44px] sm:min-h-0 px-3 py-2 sm:py-1.5 font-mono text-base sm:text-xs text-center bg-[#161920] text-[#F3F2EE] border border-[#282C38] rounded-md focus:border-[#EAB308] focus:outline-none tabular-nums"
                    />

                    <button
                      type="button"
                      onClick={() =>
                        onUpdateDetails(item, {
                          episodesWatched: Math.min(
                            MAX_EPISODES_WATCHED,
                            entry.episodesWatched + 1,
                          ),
                        })
                      }
                      disabled={entry.episodesWatched >= MAX_EPISODES_WATCHED}
                      aria-label="Increase watched episodes by 1"
                      className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 text-xs font-medium bg-[#222631] text-[#F3F2EE] border border-[#343A4B] rounded-md hover:bg-[#2B303F] disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Log Episode</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Date Watched & Rewatch Count */}
              <div className="pt-6 border-t border-[#1E212B] grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label
                    htmlFor="watched-date-input"
                    className="block text-xs font-medium text-[#8E919E]"
                  >
                    Date watched
                  </label>
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      id="watched-date-input"
                      type="date"
                      value={entry.watchedDate ?? ''}
                      onChange={(e) =>
                        onUpdateDetails(item, {
                          watchedDate: e.target.value || null,
                        })
                      }
                      className="flex-1 min-h-[44px] sm:min-h-0 px-3 py-2 text-base sm:text-xs font-mono bg-[#161920] text-[#F3F2EE] border border-[#252935] rounded-md"
                    />
                    {!entry.watchedDate && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateDetails(item, { watchedDate: todayDateString() })
                        }
                        className="min-h-[44px] sm:min-h-0 px-2.5 py-2 text-xs text-[#F5C518] hover:underline whitespace-nowrap cursor-pointer"
                      >
                        Today
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-[#8E919E]">
                    Total viewings
                  </span>
                  <div className="mt-2 inline-flex items-center gap-3">
                    <button
                      type="button"
                      aria-label="Decrease viewings count"
                      disabled={entry.rewatchCount <= 0}
                      onClick={() =>
                        onUpdateDetails(item, {
                          rewatchCount: Math.max(0, entry.rewatchCount - 1),
                        })
                      }
                      className="w-11 h-11 sm:w-9 sm:h-9 inline-flex items-center justify-center bg-[#161920] border border-[#252935] rounded-md text-[#D6D6D2] hover:border-[#474D61] disabled:opacity-40 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <span className="font-mono text-sm font-medium text-[#F3F2EE] tabular-nums w-8 text-center">
                      {entry.rewatchCount}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase viewings count"
                      disabled={entry.rewatchCount >= MAX_REWATCH_COUNT}
                      onClick={() =>
                        onUpdateDetails(item, {
                          rewatchCount: Math.min(MAX_REWATCH_COUNT, entry.rewatchCount + 1),
                        })
                      }
                      className="w-11 h-11 sm:w-9 sm:h-9 inline-flex items-center justify-center bg-[#161920] border border-[#252935] rounded-md text-[#D6D6D2] hover:border-[#474D61] disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Personal Screening Notes */}
              <div className="pt-6 border-t border-[#1E212B]">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="screening-notes"
                    className="text-xs font-medium text-[#8E919E]"
                  >
                    Screening Notes
                  </label>
                  <div className="flex items-center gap-2.5 text-xs">
                    {savedNotice ? (
                      <span className="text-[#86EFAC]">Notes saved</span>
                    ) : hasUnsavedNotes ? (
                      <span className="text-[#F5C518]">Unsaved changes</span>
                    ) : null}
                    <span className="font-mono text-[#7C808E] tabular-nums">
                      {notesDraft.length}/{MAX_NOTES_LENGTH}
                    </span>
                  </div>
                </div>
                <textarea
                  id="screening-notes"
                  rows={5}
                  maxLength={MAX_NOTES_LENGTH}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  onBlur={() => commitNotesIfDirty(false)}
                  placeholder="Write your thoughts, favorite scene, or screening format..."
                  className="mt-2.5 w-full px-3.5 py-2.5 text-base sm:text-sm bg-[#161920] text-[#F3F2EE] placeholder:text-[#6C6F7D] border border-[#252935] rounded-md focus:border-[#EAB308] focus:outline-none resize-y"
                />
                <div className="mt-3 flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveNotes}
                    className="min-h-[44px] sm:min-h-0 px-5 sm:px-4 py-2 text-sm sm:text-xs font-semibold bg-[#EAB308] text-[#0D0E11] hover:bg-[#F5C518] active:scale-[0.98] rounded-md transition-all duration-150 cursor-pointer"
                  >
                    Save Notes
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
