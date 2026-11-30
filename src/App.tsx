/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  CloudMutationResult,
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
  logRewatch,
  mergeTrackerStates,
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
  type CloudIdRegistry,
  clearAllCloudEntries,
  clearCloudIdRegistry,
  createCloudIdRegistry,
  ensureUserProfile,
  hasTrackedActivity,
  isPartialCloudSyncError,
  replaceCloudEntries,
  saveEntryToFirestore,
  subscribeUserEntries,
  syncCloudIdRegistryInPlace,
  syncEntriesBatchToFirestore,
} from './services/firestoreSync';
import { Header, type AccountStatus } from './components/Header';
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
const UI_PREFS_KEY = 'canon250.prefs.v1';

interface UiPreferences {
  viewMode: ViewMode;
  spotlightCollapsed: boolean;
}

function loadUiPreferences(): UiPreferences {
  try {
    const raw = window.localStorage.getItem(UI_PREFS_KEY);
    if (!raw) return { viewMode: 'table', spotlightCollapsed: false };
    const parsed = JSON.parse(raw) as Partial<UiPreferences>;
    return {
      viewMode: parsed.viewMode === 'grid' ? 'grid' : 'table',
      spotlightCollapsed: Boolean(parsed.spotlightCollapsed),
    };
  } catch {
    return { viewMode: 'table', spotlightCollapsed: false };
  }
}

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
  const { user, authReady, isEmailVerified, refreshVerificationStatus } = useAuth();
  const [activeTab, setActiveTab] = useState<ActiveTab>('movies');
  const [localState, setLocalState] = useState<TrackerState>(() =>
    loadInitialTrackerState(),
  );
  const [cloudState, setCloudState] = useState<TrackerState>({
    version: 1,
    entries: {},
  });
  const [cloudSyncing, setCloudSyncing] = useState<boolean>(false);
  const [cloudReady, setCloudReady] = useState<boolean>(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [profileUsername, setProfileUsername] = useState<string>('');
  const [checkingVerification, setCheckingVerification] = useState<boolean>(false);
  const [syncAttempt, setSyncAttempt] = useState<number>(0);
  const [importingLocal, setImportingLocal] = useState<boolean>(false);
  const cloudRegistryRef = useRef<CloudIdRegistry>(createCloudIdRegistry());
  const cloudStateRef = useRef<TrackerState>(cloudState);
  cloudStateRef.current = cloudState;
  const catalogToolbarRef = useRef<HTMLDivElement | null>(null);

  const [initialPrefs] = useState<UiPreferences>(() => loadUiPreferences());
  const [filters, setFilters] = useState<FilterOptions>(DEFAULT_FILTERS);
  const [viewMode, setViewMode] = useState<ViewMode>(initialPrefs.viewMode);
  const [spotlightCollapsed, setSpotlightCollapsed] = useState<boolean>(
    initialPrefs.spotlightCollapsed,
  );
  const [page, setPage] = useState<number>(1);
  const [showAll, setShowAll] = useState<boolean>(false);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [detailInitialTab, setDetailInitialTab] = useState<DetailDrawerTab>('overview');
  const [pickNextOpen, setPickNextOpen] = useState<boolean>(false);
  const [accountModalOpen, setAccountModalOpen] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const isCloudSyncEnabled = Boolean(authReady && user && isEmailVerified);
  const isUnverifiedAccount = Boolean(authReady && user && !isEmailVerified);
  const accountStatus: AccountStatus = isCloudSyncEnabled
    ? 'verified'
    : isUnverifiedAccount
      ? 'unverified'
      : 'signed-out';
  const trackerState = isCloudSyncEnabled ? cloudState : localState;
  const trackerStateRef = useRef<TrackerState>(trackerState);
  trackerStateRef.current = trackerState;
  const hasOverlayOpen = Boolean(selectedItemId || pickNextOpen || accountModalOpen);

  const { chromeVisible, showBackToTop, revealChrome } = useScrollChrome({
    forceVisible: hasOverlayOpen,
    resetKey: activeTab,
  });

  const scrollToTopSmooth = useCallback(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    revealChrome();
  }, [revealChrome]);

  const openDetail = useCallback(
    (item: MediaItem, tab: DetailDrawerTab = 'overview') => {
      setDetailInitialTab(tab);
      setSelectedItemId(item.id);
    },
    [],
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, serializeTrackerState(localState));
    } catch {
      // Ignore storage quota exceptions gracefully
    }
  }, [localState]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        UI_PREFS_KEY,
        JSON.stringify({ viewMode, spotlightCollapsed }),
      );
    } catch {
      // Ignore storage quota exceptions gracefully
    }
  }, [viewMode, spotlightCollapsed]);

  useEffect(() => {
    if (!authReady) return;
    if (!user || !isEmailVerified) {
      clearCloudIdRegistry(cloudRegistryRef.current);
      setCloudState({ version: 1, entries: {} });
      setCloudSyncing(false);
      setCloudReady(false);
      setCloudError(null);
      setProfileUsername('');
      return;
    }

    let cancelled = false;
    let unsubscribe: (() => void) | null = null;

    setCloudSyncing(true);
    setCloudReady(false);
    setCloudError(null);

    void (async () => {
      try {
        const { username } = await ensureUserProfile(user);
        if (cancelled) return;
        setProfileUsername(username);

        unsubscribe = subscribeUserEntries(
          user.uid,
          (nextState, canonicalIds, legacyIds) => {
            if (cancelled) return;
            syncCloudIdRegistryInPlace(cloudRegistryRef.current, canonicalIds, legacyIds);
            setCloudState(nextState);
            setCloudSyncing(false);
            setCloudReady(true);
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
  }, [authReady, isEmailVerified, user, syncAttempt]);

  const handleRetryCloudSync = useCallback(() => {
    setSyncAttempt((prev) => prev + 1);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  const handleQuickRefreshVerification = useCallback(async () => {
    setCheckingVerification(true);
    try {
      const verified = await refreshVerificationStatus();
      if (verified) {
        showToast('Email verified — activating cloud sync.');
      } else {
        showToast('Not verified yet — click the link in your inbox, then refresh.');
      }
    } finally {
      setCheckingVerification(false);
    }
  }, [refreshVerificationStatus, showToast]);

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
    () =>
      activeTab === 'insights'
        ? computeInsights(TOP_250_MOVIES, TOP_250_SHOWS, trackerState)
        : null,
    [activeTab, trackerState],
  );

  const selectedItem = useMemo(
    () => (selectedItemId ? ALL_MEDIA.find((m) => m.id === selectedItemId) ?? null : null),
    [selectedItemId],
  );

  const persistSingleEntry = useCallback(
    (mediaId: string, nextEntry: UserEntry, previousEntry: UserEntry | undefined) => {
      if (!user) return;
      void saveEntryToFirestore(
        user.uid,
        mediaId,
        nextEntry,
        cloudRegistryRef.current,
      )
        .then(() => {
          setCloudError(null);
        })
        .catch((err) => {
          // Roll back only the failed mediaId so concurrent changes to other titles remain intact.
          setCloudState((current) => {
            const nextEntries = { ...current.entries };
            if (previousEntry) {
              nextEntries[mediaId] = previousEntry;
            } else {
              delete nextEntries[mediaId];
            }
            const rolledBack = { ...current, entries: nextEntries };
            cloudStateRef.current = rolledBack;
            return rolledBack;
          });
          setCloudError(getFriendlyErrorMessage(err));
          showToast('Could not save change to cloud.');
        });
    },
    [showToast, user],
  );

  const notifyCloudUnavailable = useCallback(() => {
    showToast(
      cloudError
        ? 'Cloud sync failed — click Retry in the banner above to reconnect.'
        : 'Syncing your cloud library… please wait a moment.',
    );
  }, [cloudError, showToast]);

  const applyEntryMutation = useCallback(
    (mediaId: string, mutate: (prev: TrackerState) => TrackerState): boolean => {
      if (isCloudSyncEnabled && user) {
        if (!cloudReady) {
          notifyCloudUnavailable();
          return false;
        }
        const previousEntry = cloudStateRef.current.entries[mediaId];
        const next = mutate(cloudStateRef.current);
        cloudStateRef.current = next;
        setCloudState(next);
        const updatedEntry = next.entries[mediaId] ?? null;
        if (updatedEntry) {
          persistSingleEntry(mediaId, updatedEntry, previousEntry);
        }
        return true;
      } else {
        setLocalState((prev) => mutate(prev));
        return true;
      }
    },
    [cloudReady, isCloudSyncEnabled, notifyCloudUnavailable, persistSingleEntry, user],
  );

  const handleSelectTab = useCallback((tab: ActiveTab) => {
    setActiveTab(tab);
    setFilters(DEFAULT_FILTERS);
    setPage(1);
    setShowAll(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleChangeFilters = useCallback((patch: Partial<FilterOptions>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(1);
  }, []);

  const handleResetFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
    setPage(1);
  }, []);

  const handleToggleWatched = useCallback(
    (item: MediaItem) => {
      const wasWatched = Boolean(trackerStateRef.current.entries[item.id]?.watched);
      if (applyEntryMutation(item.id, (prev) => toggleWatched(prev, item))) {
        showToast(
          wasWatched
            ? `Removed "${item.title}" from watched`
            : `Marked "${item.title}" as watched`,
        );
      }
    },
    [applyEntryMutation, showToast],
  );

  const handleLogRewatch = useCallback(
    (item: MediaItem) => {
      if (applyEntryMutation(item.id, (prev) => logRewatch(prev, item))) {
        showToast(`Logged rewatch for "${item.title}"`);
      }
    },
    [applyEntryMutation, showToast],
  );

  const handleToggleWatchlist = useCallback(
    (item: MediaItem) => {
      const wasQueued = Boolean(trackerStateRef.current.entries[item.id]?.watchlist);
      if (applyEntryMutation(item.id, (prev) => toggleWatchlist(prev, item))) {
        showToast(
          wasQueued
            ? `Removed "${item.title}" from watchlist`
            : `Added "${item.title}" to watchlist`,
        );
      }
    },
    [applyEntryMutation, showToast],
  );

  const handleSetRating = useCallback(
    (id: string, rating: number | null) => {
      applyEntryMutation(id, (prev) => setPersonalRating(prev, id, rating));
    },
    [applyEntryMutation],
  );

  const handleUpdateDetails = useCallback(
    (
      item: MediaItem,
      patch: Partial<
        Pick<UserEntry, 'notes' | 'watchedDate' | 'rewatchCount' | 'episodesWatched'>
      >,
    ) => {
      applyEntryMutation(item.id, (prev) => updateEntryDetails(prev, item, patch));
    },
    [applyEntryMutation],
  );

  const handleImportState = useCallback(
    async (next: TrackerState): Promise<CloudMutationResult> => {
      const activeCount = Object.values(next.entries).filter((entry) =>
        hasTrackedActivity(entry),
      ).length;

      if (isCloudSyncEnabled && user) {
        if (!cloudReady) {
          notifyCloudUnavailable();
          return { ok: false, partial: false };
        }
        const previousCloudState = cloudStateRef.current;
        cloudStateRef.current = next;
        setCloudState(next);
        try {
          const count = await replaceCloudEntries(
            user.uid,
            next.entries,
            cloudRegistryRef.current,
          );
          setCloudError(null);
          showToast(
            `Replaced cloud library with ${count} tracked ${count === 1 ? 'title' : 'titles'}`,
          );
          return { ok: true, activeCount: count };
        } catch (err) {
          if (isPartialCloudSyncError(err)) {
            const msg = `Only ${err.committedBatches} of ${err.totalBatches} cloud batches synced before an error occurred. Retry the import to finish.`;
            setCloudError(msg);
            showToast('Import partially synced — please retry to finish.');
            return { ok: false, partial: true, message: msg };
          }
          cloudStateRef.current = previousCloudState;
          setCloudState(previousCloudState);
          setCloudError(getFriendlyErrorMessage(err));
          showToast('Failed to sync imported backup.');
          return { ok: false, partial: false };
        }
      } else {
        setLocalState(next);
        showToast(
          `Replaced local library (${activeCount} tracked ${activeCount === 1 ? 'title' : 'titles'})`,
        );
        return { ok: true, activeCount };
      }
    },
    [cloudReady, isCloudSyncEnabled, notifyCloudUnavailable, showToast, user],
  );

  const handleMergeImportState = useCallback(
    async (imported: TrackerState): Promise<CloudMutationResult> => {
      if (isCloudSyncEnabled && user) {
        if (!cloudReady) {
          notifyCloudUnavailable();
          return { ok: false, partial: false };
        }
        const previousCloudState = cloudStateRef.current;
        const { mergedEntries, entriesToUpload, mergedCount } = mergeTrackerStates(
          imported,
          previousCloudState,
        );

        if (mergedCount === 0) {
          showToast('Your cloud library already includes everything in this backup.');
          return { ok: true, activeCount: 0 };
        }

        const nextCloudState: TrackerState = { version: 1, entries: mergedEntries };
        cloudStateRef.current = nextCloudState;
        setCloudState(nextCloudState);
        try {
          await syncEntriesBatchToFirestore(
            user.uid,
            entriesToUpload,
            cloudRegistryRef.current,
          );
          setCloudError(null);
          showToast(
            `Merged ${mergedCount} ${mergedCount === 1 ? 'title' : 'titles'} into your cloud library`,
          );
          return { ok: true, activeCount: mergedCount };
        } catch (err) {
          if (isPartialCloudSyncError(err)) {
            const msg = `Only ${err.committedBatches} of ${err.totalBatches} cloud merge batches succeeded. Retry the merge to finish.`;
            setCloudError(msg);
            showToast('Merge partially synced — please retry to finish.');
            return { ok: false, partial: true, message: msg };
          }
          cloudStateRef.current = previousCloudState;
          setCloudState(previousCloudState);
          setCloudError(getFriendlyErrorMessage(err));
          showToast('Failed to merge imported backup.');
          return { ok: false, partial: false };
        }
      } else {
        const { mergedEntries, mergedCount } = mergeTrackerStates(imported, localState);
        if (mergedCount > 0) {
          setLocalState({ version: 1, entries: mergedEntries });
        }
        showToast(
          mergedCount === 0
            ? 'Your library already includes everything in this backup.'
            : `Merged ${mergedCount} ${mergedCount === 1 ? 'title' : 'titles'} into your library`,
        );
        return { ok: true, activeCount: mergedCount };
      }
    },
    [cloudReady, isCloudSyncEnabled, localState, notifyCloudUnavailable, showToast, user],
  );

  const handleClearAll = useCallback(async (): Promise<CloudMutationResult> => {
    if (isCloudSyncEnabled && user) {
      if (!cloudReady) {
        notifyCloudUnavailable();
        return { ok: false, partial: false };
      }
      const previousCloudState = cloudStateRef.current;
      const empty = createEmptyTrackerState();
      cloudStateRef.current = empty;
      setCloudState(empty);
      try {
        await clearAllCloudEntries(user.uid, cloudRegistryRef.current);
        setCloudError(null);
        showToast('Cleared all cloud progress');
        return { ok: true };
      } catch (err) {
        if (isPartialCloudSyncError(err)) {
          const msg = `Only ${err.committedBatches} of ${err.totalBatches} cloud clear batches succeeded. Click Clear All again to remove remaining entries.`;
          setCloudError(msg);
          showToast('Cloud clear partially completed — retry to finish.');
          return { ok: false, partial: true, message: msg };
        }
        cloudStateRef.current = previousCloudState;
        setCloudState(previousCloudState);
        setCloudError(getFriendlyErrorMessage(err));
        showToast('Could not clear cloud progress.');
        return { ok: false, partial: false };
      }
    } else {
      setLocalState(createEmptyTrackerState());
      showToast('Cleared local progress');
      return { ok: true };
    }
  }, [cloudReady, isCloudSyncEnabled, notifyCloudUnavailable, showToast, user]);

  const handleSyncLocalToCloud = useCallback(async () => {
    if (!isCloudSyncEnabled || !user || !cloudReady) return;
    setImportingLocal(true);
    try {
      const { mergedEntries, entriesToUpload, mergedCount } = mergeTrackerStates(
        localState,
        cloudStateRef.current,
      );

      if (mergedCount === 0) {
        setLocalState(createEmptyTrackerState());
        setCloudError(null);
        showToast('Cloud library is already up to date.');
        return;
      }

      await syncEntriesBatchToFirestore(
        user.uid,
        entriesToUpload,
        cloudRegistryRef.current,
      );
      const nextCloudState: TrackerState = { version: 1, entries: mergedEntries };
      cloudStateRef.current = nextCloudState;
      setCloudState(nextCloudState);
      setLocalState(createEmptyTrackerState());
      setCloudError(null);
      showToast(
        `Merged ${mergedCount} local ${mergedCount === 1 ? 'title' : 'titles'} into your cloud account`,
      );
    } catch (err) {
      if (isPartialCloudSyncError(err)) {
        setCloudError(
          `Only ${err.committedBatches} of ${err.totalBatches} merge batches succeeded. Click Merge again to finish uploading remaining local titles.`,
        );
        showToast('Merge partially completed — retry to finish.');
      } else {
        setCloudError(getFriendlyErrorMessage(err));
        showToast('Could not merge local progress.');
      }
    } finally {
      setImportingLocal(false);
    }
  }, [cloudReady, isCloudSyncEnabled, localState, showToast, user]);

  return (
    <div className="min-h-[100dvh] bg-[#0D0E11] text-[#F3F2EE] flex flex-col pb-[calc(4rem+env(safe-area-inset-bottom,0px))] md:pb-0">
      <Header
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenPickNext={() => setPickNextOpen(true)}
        onOpenAccount={() => setAccountModalOpen(true)}
        accountStatus={accountStatus}
        chromeVisible={chromeVisible}
        onRevealChrome={revealChrome}
        onScrollToTop={scrollToTopSmooth}
      />

      {isUnverifiedAccount && (
        <div
          role="status"
          aria-live="polite"
          className="bg-[#191610] border-b border-[#3A2E14] px-4 py-2 text-xs text-[#E8DFC8] flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5"
        >
          <span>
            Verify <strong className="font-medium text-[#F3F2EE]">{user?.email}</strong> to
            activate cloud sync.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={checkingVerification}
              onClick={handleQuickRefreshVerification}
              className="px-2.5 py-1 text-xs font-semibold text-[#0D0E11] bg-[#EAB308] hover:bg-[#F5C518] disabled:opacity-60 rounded transition-colors cursor-pointer"
            >
              {checkingVerification ? 'Checking…' : "I've verified"}
            </button>
            <button
              type="button"
              onClick={() => setAccountModalOpen(true)}
              className="px-2.5 py-1 text-xs font-medium text-[#E8DFC8] hover:text-white bg-[#241E12] border border-[#4A3B1B] rounded transition-colors cursor-pointer"
            >
              Verify options
            </button>
          </div>
        </div>
      )}

      {isCloudSyncEnabled && !cloudReady && !cloudError && (
        <div
          role="status"
          aria-live="polite"
          className="bg-[#151821] border-b border-[#232735] px-4 py-2 text-center text-xs text-[#B7B9C2]"
        >
          Syncing your cloud library…
        </div>
      )}

      {cloudError && (
        <div
          role="alert"
          className="bg-[#2B1719] border-b border-[#5B252A] px-4 py-2.5 text-xs text-[#FCA5A5] flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5"
        >
          <span>{cloudError}</span>
          {isCloudSyncEnabled && (
            <button
              type="button"
              onClick={handleRetryCloudSync}
              className="px-2.5 py-1 text-xs font-semibold text-[#F3F2EE] bg-[#441E22] hover:bg-[#5B252A] border border-[#7A3239] rounded transition-colors cursor-pointer"
            >
              Retry sync
            </button>
          )}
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

            <div ref={catalogToolbarRef} className="space-y-4 sm:space-y-5 pt-1 scroll-mt-16">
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
                          catalogToolbarRef.current?.scrollIntoView({
                            behavior: 'smooth',
                            block: 'start',
                          });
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
            onLogRewatch={handleLogRewatch}
            onToggleWatchlist={handleToggleWatchlist}
            onOpenDetail={openDetail}
            onBrowseCatalog={() => handleSelectTab('movies')}
          />
        )}

        {activeTab === 'insights' && insights && (
          <InsightsView
            insights={insights}
            trackerState={trackerState}
            isAuthenticated={isCloudSyncEnabled}
            cloudReady={cloudReady}
            userEmail={user?.email ?? null}
            onOpenAccount={() => setAccountModalOpen(true)}
            onOpenDetail={openDetail}
            onImportState={handleImportState}
            onMergeImportState={handleMergeImportState}
            onClearAll={handleClearAll}
          />
        )}
      </main>

      <footer className="mt-12 sm:mt-16 border-t border-[#1A1D26] py-6 sm:py-7">
        <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#6F7382]">
          <p className="font-serif text-sm text-[#9A9CA6]">Canon 250</p>
          <p className="font-mono tabular-nums">
            {isCloudSyncEnabled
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
          cloudReady={cloudReady}
          cloudError={cloudError}
          syncedEntryCount={syncedEntryCount}
          localActivityCount={localActivityCount}
          importingLocal={importingLocal}
          profileUsername={profileUsername}
          onUsernameClaimed={setProfileUsername}
          onSyncLocalToCloud={handleSyncLocalToCloud}
          onRetrySync={handleRetryCloudSync}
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

      {/* Accessible toast feedback dynamically aligned with mobile bottom bar and Back-to-Top button */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed inset-x-4 sm:inset-x-auto sm:right-6 md:bottom-6 z-50 px-4 py-2.5 text-xs font-medium text-center sm:text-left bg-[#181B22] text-[#F3F2EE] border border-[#343948] rounded-md shadow-lg transition-[bottom] duration-200 ease-out ${
            chromeVisible && showBackToTop
              ? 'bottom-[calc(8rem+env(safe-area-inset-bottom,0px))]'
              : chromeVisible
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
