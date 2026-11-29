/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { TOP_250_MOVIES } from './data/movies250';
import { TOP_250_SHOWS } from './data/shows250';
import {
  ALL_MEDIA,
  createEmptyTrackerState,
  getAllDecades,
  getAllGenres,
} from './data/catalog';
import type {
  ActiveTab,
  FilterOptions,
  MediaItem,
  TrackerState,
  UserEntry,
  ViewMode,
} from './types/media';
import {
  STORAGE_KEY,
  computeInsights,
  computeListSummary,
  filterAndSortItems,
  getEntry,
  getNextUnwatchedSpotlight,
  parseImportedTrackerState,
  serializeTrackerState,
  setPersonalRating,
  toggleWatched,
  toggleWatchlist,
  updateEntryDetails,
} from './utils/trackerLogic';
import { useAuth } from './context/AuthContext';
import { getFriendlyErrorMessage } from './utils/firestoreErrors';
import {
  clearAllCloudEntries,
  ensureUserProfile,
  hasTrackedActivity,
  saveEntryToFirestore,
  subscribeUserEntries,
  syncEntriesBatchToFirestore,
} from './services/firestoreSync';
import { Header } from './components/Header';
import { ProgressStrip } from './components/ProgressStrip';
import { SpotlightBanner } from './components/SpotlightBanner';
import { FilterToolbar } from './components/FilterToolbar';
import { CatalogTable } from './components/CatalogTable';
import { CatalogGrid } from './components/CatalogGrid';
import { DetailDrawer, type DetailDrawerTab } from './components/DetailDrawer';
import { WatchlistView } from './components/WatchlistView';
import { InsightsView } from './components/InsightsView';
import { PickNextModal } from './components/PickNextModal';
import { AccountModal } from './components/AccountModal';
import { useScrollChrome } from './hooks/useScrollChrome';

const DEFAULT_FILTERS: FilterOptions = {
  query: '',
  status: 'all',
  genre: 'all',
  decade: 'all',
  sort: 'rank-asc',
};

const PAGE_SIZE = 50;

function loadInitialTrackerState(): TrackerState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyTrackerState();
    const { state } = parseImportedTrackerState(raw);
    return state ?? createEmptyTrackerState();
  } catch {
    return createEmptyTrackerState();
  }
}

export default function App() {
  const { user, authReady } = useAuth();
  const [activeTab, setActiveTab] = useState<ActiveTab>('movies');
  const [localState, setLocalState] = useState<TrackerState>(() =>
    loadInitialTrackerState(),
  );
  const [cloudState, setCloudState] = useState<TrackerState>({
    version: 1,
    entries: {},
  });
  const [cloudSyncing, setCloudSyncing] = useState<boolean>(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [importingLocal, setImportingLocal] = useState<boolean>(false);
  const cloudEntryIdsRef = useRef<Set<string>>(new Set());
  const cloudStateRef = useRef<TrackerState>(cloudState);
  cloudStateRef.current = cloudState;

  const [filters, setFilters] = useState<FilterOptions>(DEFAULT_FILTERS);
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [spotlightCollapsed, setSpotlightCollapsed] = useState<boolean>(false);
  const [page, setPage] = useState<number>(1);
  const [showAll, setShowAll] = useState<boolean>(false);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [detailInitialTab, setDetailInitialTab] = useState<DetailDrawerTab>('overview');
  const [pickNextOpen, setPickNextOpen] = useState<boolean>(false);
  const [accountModalOpen, setAccountModalOpen] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const isAuthenticated = Boolean(authReady && user);
  const trackerState = isAuthenticated ? cloudState : localState;
  const hasOverlayOpen = Boolean(selectedItemId || pickNextOpen || accountModalOpen);

  const { chromeVisible, showBackToTop, revealChrome } = useScrollChrome({
    forceVisible: hasOverlayOpen,
    resetKey: activeTab,
  });

  const scrollToTopSmooth = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    revealChrome();
  };

  const openDetail = (item: MediaItem, tab: DetailDrawerTab = 'overview') => {
    setDetailInitialTab(tab);
    setSelectedItemId(item.id);
  };

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, serializeTrackerState(localState));
    } catch {
      // Ignore storage quota exceptions gracefully
    }
  }, [localState]);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      cloudEntryIdsRef.current = new Set();
      setCloudState({ version: 1, entries: {} });
      setCloudSyncing(false);
      setCloudError(null);
      return;
    }

    let cancelled = false;
    let unsubscribe: (() => void) | null = null;

    setCloudSyncing(true);
    setCloudError(null);

    void (async () => {
      try {
        await ensureUserProfile(user);
        if (cancelled) return;

        unsubscribe = subscribeUserEntries(
          user.uid,
          (nextState, cloudIds) => {
            if (cancelled) return;
            cloudEntryIdsRef.current = cloudIds;
            setCloudState(nextState);
            setCloudSyncing(false);
            setCloudError(null);
          },
          (err) => {
            if (cancelled) return;
            setCloudSyncing(false);
            setCloudError(getFriendlyErrorMessage(err));
          },
        );
      } catch (err) {
        if (cancelled) return;
        setCloudSyncing(false);
        setCloudError(getFriendlyErrorMessage(err));
      }
    })();

    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
  }, [authReady, user]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2400);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const localActivityCount = useMemo(
    () =>
      Object.values(localState.entries).filter((entry) =>
        hasTrackedActivity(entry),
      ).length,
    [localState],
  );

  const syncedEntryCount = useMemo(
    () =>
      Object.values(cloudState.entries).filter((entry) =>
        hasTrackedActivity(entry),
      ).length,
    [cloudState],
  );

  const currentCatalog = activeTab === 'shows' ? TOP_250_SHOWS : TOP_250_MOVIES;
  const allGenres = useMemo(() => getAllGenres(ALL_MEDIA), []);
  const allDecades = useMemo(() => getAllDecades(ALL_MEDIA), []);
  const currentGenres = useMemo(() => getAllGenres(currentCatalog), [currentCatalog]);
  const currentDecades = useMemo(() => getAllDecades(currentCatalog), [currentCatalog]);

  const filteredItems = useMemo(
    () => filterAndSortItems(currentCatalog, trackerState, filters),
    [currentCatalog, trackerState, filters],
  );

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const visibleItems = useMemo(() => {
    if (showAll) return filteredItems;
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredItems.slice(start, start + PAGE_SIZE);
  }, [filteredItems, safePage, showAll]);

  const currentSummary = useMemo(
    () => computeListSummary(currentCatalog, trackerState),
    [currentCatalog, trackerState],
  );

  const spotlightItem = useMemo(
    () => getNextUnwatchedSpotlight(currentCatalog, trackerState),
    [currentCatalog, trackerState],
  );

  const insights = useMemo(
    () => computeInsights(TOP_250_MOVIES, TOP_250_SHOWS, trackerState),
    [trackerState],
  );

  const selectedItem = useMemo(
    () => (selectedItemId ? ALL_MEDIA.find((m) => m.id === selectedItemId) ?? null : null),
    [selectedItemId],
  );

  const persistSingleEntry = (mediaId: string, nextEntry: UserEntry) => {
    if (!user) return;
    const existsInCloud = cloudEntryIdsRef.current.has(mediaId);
    void saveEntryToFirestore(user.uid, mediaId, nextEntry, existsInCloud)
      .then(() => {
        cloudEntryIdsRef.current.add(mediaId);
        setCloudError(null);
      })
      .catch((err) => {
        setCloudError(getFriendlyErrorMessage(err));
        showToast('Could not save change to cloud.');
      });
  };

  const applyEntryMutation = (
    mediaId: string,
    mutate: (prev: TrackerState) => TrackerState,
  ) => {
    if (isAuthenticated && user) {
      const next = mutate(cloudStateRef.current);
      cloudStateRef.current = next;
      setCloudState(next);
      const updatedEntry = next.entries[mediaId] ?? null;
      if (updatedEntry) {
        persistSingleEntry(mediaId, updatedEntry);
      }
    } else {
      setLocalState((prev) => mutate(prev));
    }
  };

  const handleSelectTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    setFilters(DEFAULT_FILTERS);
    setPage(1);
    setShowAll(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleChangeFilters = (patch: Partial<FilterOptions>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(1);
  };

  const handleResetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setPage(1);
  };

  const handleToggleWatched = (item: MediaItem) => {
    const wasWatched = Boolean(trackerState.entries[item.id]?.watched);
    applyEntryMutation(item.id, (prev) => toggleWatched(prev, item));
    showToast(
      wasWatched
        ? `Removed "${item.title}" from watched`
        : `Marked "${item.title}" as watched`,
    );
  };

  const handleToggleWatchlist = (item: MediaItem) => {
    const wasQueued = Boolean(trackerState.entries[item.id]?.watchlist);
    applyEntryMutation(item.id, (prev) => toggleWatchlist(prev, item));
    showToast(
      wasQueued
        ? `Removed "${item.title}" from watchlist`
        : `Added "${item.title}" to watchlist`,
    );
  };

  const handleSetRating = (id: string, rating: number | null) => {
    applyEntryMutation(id, (prev) => setPersonalRating(prev, id, rating));
  };

  const handleUpdateDetails = (
    item: MediaItem,
    patch: Partial<
      Pick<UserEntry, 'notes' | 'watchedDate' | 'rewatchCount' | 'episodesWatched'>
    >,
  ) => {
    applyEntryMutation(item.id, (prev) => updateEntryDetails(prev, item, patch));
  };

  const handleImportState = (next: TrackerState) => {
    if (isAuthenticated && user) {
      setCloudState(next);
      void syncEntriesBatchToFirestore(
        user.uid,
        next.entries,
        cloudEntryIdsRef.current,
      )
        .then(() => {
          setCloudError(null);
          showToast('Synced imported backup to cloud');
        })
        .catch((err) => {
          setCloudError(getFriendlyErrorMessage(err));
          showToast('Failed to sync imported backup.');
        });
    } else {
      setLocalState(next);
    }
  };

  const handleClearAll = () => {
    if (isAuthenticated && user) {
      setCloudState(createEmptyTrackerState());
      void clearAllCloudEntries(user.uid, cloudEntryIdsRef.current)
        .then(() => {
          cloudEntryIdsRef.current = new Set();
          setCloudError(null);
        })
        .catch((err) => {
          setCloudError(getFriendlyErrorMessage(err));
        });
    } else {
      setLocalState(createEmptyTrackerState());
    }
  };

  const handleSyncLocalToCloud = async () => {
    if (!user) return;
    setImportingLocal(true);
    try {
      const mergedEntries: Record<string, UserEntry> = {
        ...localState.entries,
        ...cloudState.entries,
      };
      const count = await syncEntriesBatchToFirestore(
        user.uid,
        mergedEntries,
        cloudEntryIdsRef.current,
      );
      setCloudError(null);
      showToast(`Merged ${count} tracked titles into your cloud account`);
    } catch (err) {
      setCloudError(getFriendlyErrorMessage(err));
    } finally {
      setImportingLocal(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#0D0E11] text-[#F3F2EE] flex flex-col pb-[calc(4rem+env(safe-area-inset-bottom,0px))] md:pb-0">
      <Header
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenPickNext={() => setPickNextOpen(true)}
        onOpenAccount={() => setAccountModalOpen(true)}
        isAuthenticated={isAuthenticated}
        chromeVisible={chromeVisible}
        onRevealChrome={revealChrome}
        onScrollToTop={scrollToTopSmooth}
      />

      {cloudError && (
        <div
          role="alert"
          className="bg-[#2B1719] border-b border-[#5B252A] px-4 py-2.5 text-center text-xs text-[#FCA5A5]"
        >
          {cloudError}
        </div>
      )}

      <main className="flex-1 w-full max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-6 sm:py-10 lg:py-12">
        {(activeTab === 'movies' || activeTab === 'shows') && (
          <div className="space-y-4 sm:space-y-8">
            <ProgressStrip
              mediaType={activeTab === 'shows' ? 'tv' : 'movie'}
              summary={currentSummary}
            />

            {spotlightItem && (
              <SpotlightBanner
                item={spotlightItem}
                entry={getEntry(trackerState, spotlightItem.id)}
                collapsed={spotlightCollapsed}
                onToggleCollapsed={() => setSpotlightCollapsed((prev) => !prev)}
                onToggleWatched={handleToggleWatched}
                onToggleWatchlist={handleToggleWatchlist}
                onOpenDetail={(item) => openDetail(item, 'overview')}
              />
            )}

            <div className="space-y-4 sm:space-y-5 pt-1">
              <FilterToolbar
                filters={filters}
                genres={currentGenres}
                decades={currentDecades}
                viewMode={viewMode}
                resultCount={filteredItems.length}
                totalCount={currentCatalog.length}
                onChangeFilters={handleChangeFilters}
                onResetFilters={handleResetFilters}
                onChangeViewMode={setViewMode}
              />

              {viewMode === 'table' ? (
                <CatalogTable
                  items={visibleItems}
                  trackerState={trackerState}
                  onToggleWatched={handleToggleWatched}
                  onToggleWatchlist={handleToggleWatchlist}
                  onOpenDetail={openDetail}
                  onResetFilters={handleResetFilters}
                />
              ) : (
                <CatalogGrid
                  items={visibleItems}
                  trackerState={trackerState}
                  onToggleWatched={handleToggleWatched}
                  onToggleWatchlist={handleToggleWatchlist}
                  onOpenDetail={openDetail}
                  onResetFilters={handleResetFilters}
                />
              )}
            </div>

            {/* Rank-band pagination bar */}
            {filteredItems.length > PAGE_SIZE && (
              <nav
                aria-label="Catalog pagination"
                className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#1E212B]"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  {Array.from({ length: totalPages }, (_, idx) => {
                    const p = idx + 1;
                    const rangeStart = idx * PAGE_SIZE + 1;
                    const rangeEnd = Math.min(filteredItems.length, p * PAGE_SIZE);
                    const isCurrent = !showAll && safePage === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        aria-current={isCurrent ? 'page' : undefined}
                        onClick={() => {
                          setShowAll(false);
                          setPage(p);
                          window.scrollTo({ top: 200, behavior: 'smooth' });
                        }}
                        className={`min-h-[40px] sm:min-h-0 px-3 py-1.5 font-mono text-xs rounded-md border transition-colors tabular-nums cursor-pointer ${
                          isCurrent
                            ? 'bg-[#EAB308] text-[#0D0E11] border-[#EAB308] font-semibold'
                            : 'bg-transparent text-[#9A9CA6] border-[#22252F] hover:border-[#444A5B] hover:text-white'
                        }`}
                      >
                        {rangeStart}–{rangeEnd}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setShowAll((prev) => !prev)}
                  className="min-h-[40px] sm:min-h-0 px-3.5 py-1.5 text-xs font-medium text-[#9A9CA6] hover:text-[#F5C518] border border-[#22252F] rounded-md transition-colors cursor-pointer"
                >
                  {showAll ? 'Show 50 per page' : `Show all ${filteredItems.length}`}
                </button>
              </nav>
            )}
          </div>
        )}

        {activeTab === 'watchlist' && (
          <WatchlistView
            allItems={ALL_MEDIA}
            trackerState={trackerState}
            onToggleWatched={handleToggleWatched}
            onToggleWatchlist={handleToggleWatchlist}
            onOpenDetail={openDetail}
            onBrowseCatalog={() => handleSelectTab('movies')}
          />
        )}

        {activeTab === 'insights' && (
          <InsightsView
            insights={insights}
            trackerState={trackerState}
            isAuthenticated={isAuthenticated}
            userEmail={user?.email ?? null}
            onOpenAccount={() => setAccountModalOpen(true)}
            onOpenDetail={openDetail}
            onImportState={handleImportState}
            onClearAll={handleClearAll}
          />
        )}
      </main>

      <footer className="mt-12 sm:mt-16 border-t border-[#1A1D26] py-6 sm:py-7">
        <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#6F7382]">
          <p className="font-serif text-sm text-[#9A9CA6]">Canon 250</p>
          <p className="font-mono tabular-nums">
            {isAuthenticated
              ? '250 Top Movies · 250 Top TV Shows · Cloud sync active'
              : '250 Top Movies · 250 Top TV Shows'}
          </p>
        </div>
      </footer>

      {selectedItem && (
        <DetailDrawer
          item={selectedItem}
          entry={getEntry(trackerState, selectedItem.id)}
          initialTab={detailInitialTab}
          onClose={() => setSelectedItemId(null)}
          onToggleWatched={handleToggleWatched}
          onToggleWatchlist={handleToggleWatchlist}
          onSetRating={handleSetRating}
          onUpdateDetails={handleUpdateDetails}
        />
      )}

      {pickNextOpen && (
        <PickNextModal
          allItems={ALL_MEDIA}
          genres={allGenres}
          decades={allDecades}
          trackerState={trackerState}
          onClose={() => setPickNextOpen(false)}
          onToggleWatched={handleToggleWatched}
          onToggleWatchlist={handleToggleWatchlist}
          onOpenDetail={openDetail}
        />
      )}

      {accountModalOpen && (
        <AccountModal
          onClose={() => setAccountModalOpen(false)}
          cloudSyncing={cloudSyncing}
          cloudError={cloudError}
          syncedEntryCount={syncedEntryCount}
          localActivityCount={localActivityCount}
          importingLocal={importingLocal}
          onSyncLocalToCloud={handleSyncLocalToCloud}
        />
      )}

      {/* Mobile thumb-reachable Back to Top affordance: appears only on upward scroll deep in lists */}
      <button
        type="button"
        onClick={scrollToTopSmooth}
        aria-label="Back to top"
        tabIndex={showBackToTop ? 0 : -1}
        aria-hidden={!showBackToTop}
        className={`md:hidden fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] z-30 w-11 h-11 inline-flex items-center justify-center rounded-full bg-[#161922]/95 backdrop-blur-md border border-[#2C3140] text-[#F3F2EE] shadow-lg active:scale-95 transition-[transform,opacity] duration-200 ease-out cursor-pointer ${
          showBackToTop
            ? 'translate-y-0 opacity-100'
            : 'translate-y-3 opacity-0 pointer-events-none'
        }`}
      >
        <ArrowUp className="w-4 h-4" aria-hidden="true" />
      </button>

      {/* Accessible toast feedback dynamically aligned with mobile bottom bar visibility */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed inset-x-4 sm:inset-x-auto sm:right-6 md:bottom-6 z-50 px-4 py-2.5 text-xs font-medium text-center sm:text-left bg-[#181B22] text-[#F3F2EE] border border-[#343948] rounded-md shadow-lg transition-[bottom] duration-200 ease-out ${
            chromeVisible
              ? 'bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))]'
              : 'bottom-[calc(1rem+env(safe-area-inset-bottom,0px))]'
          }`}
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
