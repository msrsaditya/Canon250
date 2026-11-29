import { useCallback, useEffect, useRef, useState } from 'react';
import {
  computeNextScrollChromeState,
  createInitialScrollChromeState,
  type ScrollChromeState,
} from '../utils/scrollChrome';
import { useMediaQuery } from './useMediaQuery';

interface UseScrollChromeOptions {
  /** Force chrome visible whenever modals, drawers, or menus are open. */
  forceVisible?: boolean;
  /** Reset chrome visibility whenever route/tab changes. */
  resetKey?: string;
}

export function useScrollChrome({
  forceVisible = false,
  resetKey,
}: UseScrollChromeOptions = {}) {
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const isMobile = !isDesktop;
  const [chromeVisible, setChromeVisible] = useState(true);
  const [showBackToTop, setShowBackToTop] = useState(false);

  const stateRef = useRef<ScrollChromeState>(
    createInitialScrollChromeState(typeof window !== 'undefined' ? window.scrollY : 0),
  );
  const rafRef = useRef<number | null>(null);
  const forceVisibleRef = useRef(forceVisible);
  forceVisibleRef.current = forceVisible;

  const revealChrome = useCallback(() => {
    const currentY = typeof window !== 'undefined' ? window.scrollY : 0;
    const next = createInitialScrollChromeState(currentY);
    stateRef.current = next;
    setChromeVisible(true);
    setShowBackToTop(isMobile && next.showBackToTop);
  }, [isMobile]);

  useEffect(() => {
    revealChrome();
  }, [resetKey, revealChrome]);

  useEffect(() => {
    const currentY = typeof window !== 'undefined' ? window.scrollY : 0;
    if (forceVisible || !isMobile) {
      stateRef.current = createInitialScrollChromeState(currentY);
      setChromeVisible(true);
      if (!isMobile) {
        setShowBackToTop(false);
      }
    } else {
      // Re-anchor scroll hysteresis at the current position when an overlay closes
      // so the next downward scroll hides mobile chrome smoothly instead of getting stuck.
      stateRef.current = {
        ...stateRef.current,
        chromeVisible: true,
        lastScrollY: currentY,
        anchorScrollY: currentY,
      };
      setChromeVisible(true);
    }
  }, [forceVisible, isMobile]);

  useEffect(() => {
    if (!isMobile) return;

    const syncFromScroll = () => {
      rafRef.current = null;
      if (forceVisibleRef.current) return;

      const docEl = document.documentElement;
      const next = computeNextScrollChromeState(stateRef.current, {
        scrollY: window.scrollY,
        viewportHeight: window.innerHeight,
        documentHeight: docEl.scrollHeight,
      });

      const prev = stateRef.current;
      stateRef.current = next;

      if (next.chromeVisible !== prev.chromeVisible) {
        setChromeVisible(next.chromeVisible);
      }
      if (next.showBackToTop !== prev.showBackToTop) {
        setShowBackToTop(next.showBackToTop);
      }
    };

    const handleScroll = () => {
      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(syncFromScroll);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [isMobile]);

  return {
    chromeVisible: !isMobile || forceVisible || chromeVisible,
    showBackToTop: isMobile && !forceVisible && showBackToTop,
    revealChrome,
  };
}
