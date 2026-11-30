import { useCallback, useEffect, useRef, useState } from 'react';
import { Bookmark, Check, RotateCcw, Star, X } from 'lucide-react';
import type { MediaItem, UserEntry } from '../types/media';
import { CINEMA_IMAGES } from '../data/catalog';
import { getMediaImages, getResizedImdbImageUrl } from '../utils/imageTable';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { PosterThumb } from './PosterThumb';
import {
  MAX_NOTES_LENGTH,
  formatItemRuntime,
  formatPersonalRating,
  formatRank,
  formatTitleRatingDelta,
  formatVotes,
  formatYearSpan,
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
    patch: Partial<Pick<UserEntry, 'notes'>>,
  ) => void;
}

function scoreToPercent(score: number): number {
  const clamped = Math.max(1, Math.min(10, score));
  return ((clamped - 1) / 9) * 100;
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
  const [sliderDraft, setSliderDraft] = useState<number>(
    entry.personalRating ?? item.imdbRating,
  );
  const [ratingInput, setRatingInput] = useState<string>(
    entry.personalRating !== null ? formatPersonalRating(entry.personalRating) : '',
  );
  const [isDraggingSlider, setIsDraggingSlider] = useState(false);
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
    if (!isDraggingSlider) {
      setSliderDraft(entry.personalRating ?? item.imdbRating);
      setRatingInput(
        entry.personalRating !== null ? formatPersonalRating(entry.personalRating) : '',
      );
    }
  }, [item.id, item.imdbRating, entry.personalRating, isDraggingSlider]);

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

  const commitRatingValue = useCallback(
    (value: number) => {
      const clamped = Math.max(1, Math.min(10, Math.round(value * 10) / 10));
      setSliderDraft(clamped);
      setRatingInput(formatPersonalRating(clamped));
      if (entry.personalRating !== clamped) {
        onSetRating(item.id, clamped);
      }
    },
    [entry.personalRating, item.id, onSetRating],
  );

  const commitRatingInput = useCallback(
    (raw: string) => {
      const trimmed = raw.trim();
      if (!trimmed) {
        if (entry.personalRating !== null) {
          onSetRating(item.id, null);
        }
        setRatingInput('');
        setSliderDraft(item.imdbRating);
        return;
      }
      const parsed = Number(trimmed);
      if (!Number.isFinite(parsed)) {
        setRatingInput(
          entry.personalRating !== null ? formatPersonalRating(entry.personalRating) : '',
        );
        return;
      }
      commitRatingValue(parsed);
    },
    [commitRatingValue, entry.personalRating, item.id, item.imdbRating, onSetRating],
  );

  const handleClose = useCallback(() => {
    commitNotesIfDirty(false);
    onClose();
  }, [commitNotesIfDirty, onClose]);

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

  const activeScore = isDraggingSlider ? sliderDraft : entry.personalRating;
  const displaySliderScore = activeScore ?? sliderDraft;
  const sliderFillPct = scoreToPercent(displaySliderScore);

  const diffTenths =
    activeScore !== null
      ? Math.round(activeScore * 10) - Math.round(item.imdbRating * 10)
      : null;
  const deltaText =
    activeScore !== null ? formatTitleRatingDelta(activeScore, item.imdbRating) : null;

  const imdbPosPct = scoreToPercent(item.imdbRating);
  const userPosPct = activeScore !== null ? scoreToPercent(activeScore) : null;

  const logBadge =
    entry.personalRating !== null
      ? formatPersonalRating(entry.personalRating)
      : entry.notes.trim()
        ? 'Note'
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
        {/* Backdrop banner header */}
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
              {formatRank(item.rank)} · {item.type === 'movie' ? 'Top 250 Movies' : 'Top 250 TV Shows'}
            </p>
            <h2
              id="detail-drawer-title"
              className="mt-1 font-serif text-2xl sm:text-3xl font-medium text-[#F3F2EE] leading-tight line-clamp-2 [text-wrap:balance]"
            >
              {item.title}
            </h2>
            {hasDistinctOriginalTitle && (
              <p className="mt-0.5 text-xs text-[#A1A4B0] truncate">
                {item.originalTitle}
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
                      {formatVotes(item.votes)}
                    </span>
                    {item.metascore !== null && (
                      <span className="font-mono text-xs text-[#86EFAC] tabular-nums">
                        MC {item.metascore}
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

                  {entry.personalRating !== null && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('log')}
                      className="inline-flex items-center gap-2 pt-1 font-mono text-xs tabular-nums cursor-pointer group"
                    >
                      <span className="text-[#F3F2EE] font-semibold group-hover:text-[#F5C518] transition-colors">
                        You {formatPersonalRating(entry.personalRating)}
                      </span>
                      <span
                        className={
                          Math.round(entry.personalRating * 10) > Math.round(item.imdbRating * 10)
                            ? 'text-[#86EFAC]'
                            : Math.round(entry.personalRating * 10) < Math.round(item.imdbRating * 10)
                              ? 'text-[#FCA5A5]'
                              : 'text-[#8E919E]'
                        }
                      >
                        {formatTitleRatingDelta(entry.personalRating, item.imdbRating)}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-medium text-[#8E919E]">Synopsis</h3>
                <p className="mt-2 text-sm text-[#D6D6D2] leading-relaxed">
                  {item.synopsis}
                </p>
              </div>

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
              {/* Precision Decimal Rating (1.0–10.0, 0.1 steps) + IMDb Visual Divergence */}
              <div className="rounded-xl bg-[#151821] border border-[#222634] p-5 space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <label
                      htmlFor="personal-rating-slider"
                      className="text-xs font-medium text-[#8E919E]"
                    >
                      My Rating
                    </label>
                    <div className="mt-1.5 flex items-baseline gap-2">
                      <span className="font-serif text-4xl font-medium tracking-tight text-[#F3F2EE] tabular-nums">
                        {activeScore !== null ? formatPersonalRating(activeScore) : '—'}
                      </span>
                      <span className="font-mono text-xs text-[#6F7382] tabular-nums">
                        / 10
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <label htmlFor="personal-rating-number" className="sr-only">
                      Exact decimal rating (1.0 to 10.0)
                    </label>
                    <input
                      id="personal-rating-number"
                      type="number"
                      inputMode="decimal"
                      min={1}
                      max={10}
                      step={0.1}
                      placeholder={item.imdbRating.toFixed(1)}
                      value={ratingInput}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setRatingInput(raw);
                        const num = Number(raw);
                        if (raw.trim() !== '' && Number.isFinite(num) && num >= 1 && num <= 10) {
                          setSliderDraft(Math.round(num * 10) / 10);
                        }
                      }}
                      onBlur={() => commitRatingInput(ratingInput)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          commitRatingInput(ratingInput);
                        }
                      }}
                      className="w-20 min-h-[40px] px-2.5 py-1.5 font-mono text-base sm:text-sm text-center bg-[#0D0E11] text-[#F3F2EE] placeholder:text-[#4F5464] border border-[#2B3040] rounded-md focus:border-[#EAB308] focus:outline-none tabular-nums"
                    />
                    {entry.personalRating !== null && (
                      <button
                        type="button"
                        onClick={() => {
                          setRatingInput('');
                          setSliderDraft(item.imdbRating);
                          onSetRating(item.id, null);
                        }}
                        aria-label="Clear rating"
                        title="Clear rating"
                        className="w-10 h-10 inline-flex items-center justify-center rounded-md bg-[#0D0E11] border border-[#262A36] text-[#8E919E] hover:text-[#FCA5A5] hover:border-[#4A262B] transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Precision 0.1 slider */}
                <div>
                  <input
                    id="personal-rating-slider"
                    type="range"
                    min={1}
                    max={10}
                    step={0.1}
                    aria-label={`Personal rating slider for ${item.title}`}
                    aria-valuetext={
                      activeScore !== null
                        ? `${formatPersonalRating(activeScore)} out of 10`
                        : 'Not rated'
                    }
                    value={displaySliderScore}
                    style={{ '--slider-fill': `${sliderFillPct}%` } as React.CSSProperties}
                    onPointerDown={() => setIsDraggingSlider(true)}
                    onChange={(e) => {
                      const val = Math.round(Number(e.target.value) * 10) / 10;
                      setSliderDraft(val);
                      setRatingInput(formatPersonalRating(val));
                      if (!isDraggingSlider) {
                        commitRatingValue(val);
                      }
                    }}
                    onPointerUp={(e) => {
                      const val = Math.round(Number((e.target as HTMLInputElement).value) * 10) / 10;
                      setIsDraggingSlider(false);
                      commitRatingValue(val);
                    }}
                    onKeyUp={(e) => {
                      const val = Math.round(Number((e.target as HTMLInputElement).value) * 10) / 10;
                      commitRatingValue(val);
                    }}
                    className="rating-slider"
                  />
                  <div className="mt-1 flex items-center justify-between font-mono text-[11px] text-[#6F7382] tabular-nums select-none">
                    <span>1.0</span>
                    <span>5.5</span>
                    <span>10.0</span>
                  </div>
                </div>

                {/* Visual IMDb vs. You Divergence Scale */}
                <div className="pt-4 border-t border-[#222634] space-y-2.5">
                  <div className="flex items-center justify-between font-mono text-xs tabular-nums">
                    <span className="inline-flex items-center gap-1.5 text-[#F5C518]">
                      <Star className="w-3 h-3 fill-[#F5C518]" aria-hidden="true" />
                      IMDb {item.imdbRating.toFixed(1)}
                    </span>

                    {deltaText !== null && diffTenths !== null ? (
                      <span
                        className={`font-semibold ${
                          diffTenths > 0
                            ? 'text-[#86EFAC]'
                            : diffTenths < 0
                              ? 'text-[#FCA5A5]'
                              : 'text-[#B7B9C2]'
                        }`}
                      >
                        {diffTenths === 0 ? '0.0 · Match' : `${deltaText} vs IMDb`}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => commitRatingValue(item.imdbRating)}
                        className="text-[#8E919E] hover:text-[#F5C518] transition-colors cursor-pointer"
                      >
                        Set {item.imdbRating.toFixed(1)}
                      </button>
                    )}
                  </div>

                  {/* Dual-marker horizontal visual bar */}
                  <div
                    aria-hidden="true"
                    className="relative h-5 flex items-center"
                  >
                    <div className="w-full h-1.5 rounded-full bg-[#0D0E11] border border-[#232734]" />

                    {/* Divergence connecting bridge */}
                    {userPosPct !== null && diffTenths !== null && diffTenths !== 0 && (
                      <div
                        className={`absolute h-1.5 rounded-full ${
                          diffTenths > 0 ? 'bg-[#4ADE80]/80' : 'bg-[#F87171]/80'
                        }`}
                        style={{
                          left: `${Math.min(imdbPosPct, userPosPct)}%`,
                          width: `${Math.max(1.5, Math.abs(userPosPct - imdbPosPct))}%`,
                        }}
                      />
                    )}

                    {/* IMDb anchor tick */}
                    <div
                      className="absolute w-2.5 h-2.5 -translate-x-1/2 rotate-45 bg-[#F5C518] border border-[#0D0E11] shadow-sm"
                      style={{ left: `${imdbPosPct}%` }}
                    />

                    {/* Personal score marker */}
                    {userPosPct !== null && diffTenths !== null && (
                      <div
                        className={`absolute w-3.5 h-3.5 -translate-x-1/2 rounded-full border-2 border-[#0D0E11] shadow ${
                          diffTenths > 0
                            ? 'bg-[#86EFAC]'
                            : diffTenths < 0
                              ? 'bg-[#FCA5A5]'
                              : 'bg-[#F3F2EE]'
                        }`}
                        style={{ left: `${userPosPct}%` }}
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Personal Notes */}
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="personal-notes"
                    className="text-xs font-medium text-[#8E919E]"
                  >
                    Notes
                  </label>
                  <div className="flex items-center gap-2.5 text-xs">
                    {savedNotice ? (
                      <span className="text-[#86EFAC]">Saved</span>
                    ) : hasUnsavedNotes ? (
                      <span className="text-[#F5C518]">Unsaved</span>
                    ) : null}
                    <span className="font-mono text-[#6F7382] tabular-nums">
                      {notesDraft.length}/{MAX_NOTES_LENGTH}
                    </span>
                  </div>
                </div>
                <textarea
                  id="personal-notes"
                  rows={5}
                  maxLength={MAX_NOTES_LENGTH}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  onBlur={() => commitNotesIfDirty(false)}
                  placeholder="Write a note..."
                  className="mt-2.5 w-full px-3.5 py-2.5 text-base sm:text-sm bg-[#161920] text-[#F3F2EE] placeholder:text-[#5E6270] border border-[#252935] rounded-lg focus:border-[#EAB308] focus:outline-none resize-y"
                />
                <div className="mt-3 flex justify-end">
                  <button
                    type="button"
                    onClick={() => commitNotesIfDirty(true)}
                    className="min-h-[44px] sm:min-h-0 px-5 sm:px-4 py-2 text-sm sm:text-xs font-semibold bg-[#EAB308] text-[#0D0E11] hover:bg-[#F5C518] active:scale-[0.98] rounded-md transition-all duration-150 cursor-pointer"
                  >
                    Save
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
