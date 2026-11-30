import { useEffect } from 'react';

interface UseSmoothScrollOptions {
  disabled?: boolean;
  /** Scales wheel travel to add subtle, composed friction (lower = heavier). */
  friction?: number;
  /** Exponential interpolation rate per millisecond (lower = silkier decay). */
  easing?: number;
}

function canElementScroll(el: HTMLElement, deltaY: number): boolean {
  const style = window.getComputedStyle(el);
  const overflowY = style.overflowY;
  if (overflowY !== 'auto' && overflowY !== 'scroll' && overflowY !== 'overlay') {
    return false;
  }
  const maxScroll = el.scrollHeight - el.clientHeight;
  if (maxScroll <= 1) return false;
  if (deltaY < 0) return el.scrollTop > 0;
  if (deltaY > 0) return el.scrollTop < maxScroll - 1;
  return false;
}

function hasScrollableAncestor(target: EventTarget | null, deltaY: number): boolean {
  let node = target instanceof HTMLElement ? target : null;
  while (node && node !== document.body && node !== document.documentElement) {
    if (canElementScroll(node, deltaY)) {
      return true;
    }
    node = node.parentElement;
  }
  return false;
}

/**
 * Adds gentle, cinema-weight wheel scroll friction on desktop pointers while leaving
 * mobile touch inertia, keyboard navigation, reduced-motion preferences, and nested
 * scrollable overlays (drawers/modals) completely native.
 */
export function useSmoothScroll({
  disabled = false,
  friction = 0.62,
  easing = 0.0115,
}: UseSmoothScrollOptions = {}) {
  useEffect(() => {
    if (disabled || typeof window === 'undefined') return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
    if (prefersReducedMotion || isCoarsePointer) return;

    let rafId: number | null = null;
    let currentY = window.scrollY;
    let targetY = window.scrollY;
    let lastTime = 0;
    let isAnimating = false;

    const getMaxScroll = () =>
      Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

    const stopAnimation = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      isAnimating = false;
      currentY = window.scrollY;
      targetY = window.scrollY;
    };

    const tick = (now: number) => {
      const dt = Math.min(48, Math.max(8, now - lastTime));
      lastTime = now;

      const diff = targetY - currentY;
      if (Math.abs(diff) < 0.45) {
        window.scrollTo(0, targetY);
        stopAnimation();
        return;
      }

      const step = diff * (1 - Math.exp(-easing * dt));
      currentY += step;
      window.scrollTo(0, currentY);
      rafId = window.requestAnimationFrame(tick);
    };

    const handleWheel = (e: WheelEvent) => {
      // Allow browser zoom (Ctrl/Meta + wheel) and predominantly horizontal gestures
      if (e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      if (Math.abs(e.deltaY) < Math.abs(e.deltaX) || e.deltaY === 0) return;

      // Never hijack inner scrollable containers like modals, drawers, or textareas
      if (hasScrollableAncestor(e.target, e.deltaY)) return;

      e.preventDefault();

      // Normalize deltaMode (0 = px, 1 = lines, 2 = pages)
      let rawDelta = e.deltaY;
      if (e.deltaMode === 1) {
        rawDelta *= 28;
      } else if (e.deltaMode === 2) {
        rawDelta *= window.innerHeight * 0.85;
      }

      // Apply composed friction and softly cap runaway flick impulses
      const dampedDelta = Math.max(-220, Math.min(220, rawDelta * friction));

      if (!isAnimating) {
        currentY = window.scrollY;
        targetY = window.scrollY;
      }

      targetY = Math.max(0, Math.min(getMaxScroll(), targetY + dampedDelta));

      if (!isAnimating) {
        isAnimating = true;
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const handleNativeInterrupt = () => {
      if (isAnimating) {
        stopAnimation();
      }
    };

    window.addEventListener('wheel', handleWheel, { passive: false });
    window.addEventListener('keydown', handleNativeInterrupt, { passive: true });
    window.addEventListener('mousedown', handleNativeInterrupt, { passive: true });
    window.addEventListener('touchstart', handleNativeInterrupt, { passive: true });

    return () => {
      stopAnimation();
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('keydown', handleNativeInterrupt);
      window.removeEventListener('mousedown', handleNativeInterrupt);
      window.removeEventListener('touchstart', handleNativeInterrupt);
    };
  }, [disabled, easing, friction]);
}
