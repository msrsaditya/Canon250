export interface ScrollChromeSnapshot {
  scrollY: number;
  viewportHeight: number;
  documentHeight: number;
}

export interface ScrollChromeState {
  chromeVisible: boolean;
  showBackToTop: boolean;
  anchorScrollY: number;
  lastScrollY: number;
  direction: 'up' | 'down' | 'idle';
}

export const SCROLL_CHROME_CONFIG = {
  topAlwaysVisibleThreshold: 64,
  bottomRevealOffset: 64,
  hideDownDelta: 24,
  revealUpDelta: 16,
  backToTopThreshold: 420,
} as const;

export function createInitialScrollChromeState(scrollY = 0): ScrollChromeState {
  const safeY = Math.max(0, scrollY);
  return {
    chromeVisible: true,
    showBackToTop: safeY >= SCROLL_CHROME_CONFIG.backToTopThreshold,
    anchorScrollY: safeY,
    lastScrollY: safeY,
    direction: 'idle',
  };
}

/**
 * Pure hysteresis-guarded state transition for mobile scroll-aware chrome.
 * Tracks cumulative travel in the current scroll direction so smooth small
 * frame increments reliably hide/reveal chrome without flickering on jitter.
 */
export function computeNextScrollChromeState(
  prev: ScrollChromeState,
  snapshot: ScrollChromeSnapshot,
): ScrollChromeState {
  const scrollY = Math.max(0, snapshot.scrollY);
  const { viewportHeight, documentHeight } = snapshot;

  // Always show chrome near the very top of the page.
  if (scrollY <= SCROLL_CHROME_CONFIG.topAlwaysVisibleThreshold) {
    return {
      chromeVisible: true,
      showBackToTop: false,
      anchorScrollY: scrollY,
      lastScrollY: scrollY,
      direction: 'idle',
    };
  }

  // Always reveal chrome when reaching the bottom of a scrollable document
  // so users are never stranded at the footer or pagination controls.
  const isScrollable = documentHeight > viewportHeight + 120;
  const nearBottom =
    isScrollable &&
    scrollY + viewportHeight >= documentHeight - SCROLL_CHROME_CONFIG.bottomRevealOffset;

  if (nearBottom) {
    return {
      chromeVisible: true,
      showBackToTop: scrollY >= SCROLL_CHROME_CONFIG.backToTopThreshold,
      anchorScrollY: scrollY,
      lastScrollY: scrollY,
      direction: 'up',
    };
  }

  const stepDelta = scrollY - prev.lastScrollY;
  if (stepDelta === 0) {
    return prev;
  }

  const nextDirection: 'up' | 'down' = stepDelta > 0 ? 'down' : 'up';
  const anchorScrollY =
    prev.direction !== 'idle' && prev.direction !== nextDirection
      ? prev.lastScrollY
      : prev.anchorScrollY;

  const cumulativeTravel = scrollY - anchorScrollY;
  let chromeVisible = prev.chromeVisible;
  let nextAnchor = anchorScrollY;

  if (
    nextDirection === 'down' &&
    cumulativeTravel >= SCROLL_CHROME_CONFIG.hideDownDelta
  ) {
    chromeVisible = false;
    nextAnchor = scrollY;
  } else if (
    nextDirection === 'up' &&
    cumulativeTravel <= -SCROLL_CHROME_CONFIG.revealUpDelta
  ) {
    chromeVisible = true;
    nextAnchor = scrollY;
  }

  return {
    chromeVisible,
    showBackToTop:
      chromeVisible && scrollY >= SCROLL_CHROME_CONFIG.backToTopThreshold,
    anchorScrollY: nextAnchor,
    lastScrollY: scrollY,
    direction: nextDirection,
  };
}
