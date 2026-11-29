import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeNextScrollChromeState,
  createInitialScrollChromeState,
} from './scrollChrome';

const DOC_HEIGHT = 3200;
const VIEWPORT_HEIGHT = 844;

test('scrollChrome stays visible near top and hides after sustained downward scroll', () => {
  let state = createInitialScrollChromeState(0);
  assert.equal(state.chromeVisible, true);
  assert.equal(state.showBackToTop, false);

  // Near top (<= 64px) remains visible
  state = computeNextScrollChromeState(state, {
    scrollY: 50,
    viewportHeight: VIEWPORT_HEIGHT,
    documentHeight: DOC_HEIGHT,
  });
  assert.equal(state.chromeVisible, true);

  // Small downward increments accumulate across frames until hide threshold (24px)
  state = computeNextScrollChromeState(state, {
    scrollY: 70,
    viewportHeight: VIEWPORT_HEIGHT,
    documentHeight: DOC_HEIGHT,
  });
  assert.equal(state.chromeVisible, true);

  state = computeNextScrollChromeState(state, {
    scrollY: 85,
    viewportHeight: VIEWPORT_HEIGHT,
    documentHeight: DOC_HEIGHT,
  });
  assert.equal(state.chromeVisible, false);
  assert.equal(state.showBackToTop, false);
});

test('scrollChrome ignores small upward jitter and reveals on intentional upward scroll', () => {
  let state = createInitialScrollChromeState(0);
  state = computeNextScrollChromeState(state, {
    scrollY: 600,
    viewportHeight: VIEWPORT_HEIGHT,
    documentHeight: DOC_HEIGHT,
  });
  assert.equal(state.chromeVisible, false);

  // Tiny 6px upward wobble must not flicker chrome back on
  state = computeNextScrollChromeState(state, {
    scrollY: 594,
    viewportHeight: VIEWPORT_HEIGHT,
    documentHeight: DOC_HEIGHT,
  });
  assert.equal(state.chromeVisible, false);

  // Intentional upward scroll (>= 16px total) reveals chrome + Back to Top
  state = computeNextScrollChromeState(state, {
    scrollY: 580,
    viewportHeight: VIEWPORT_HEIGHT,
    documentHeight: DOC_HEIGHT,
  });
  assert.equal(state.chromeVisible, true);
  assert.equal(state.showBackToTop, true);
});

test('scrollChrome automatically reveals navigation when reaching bottom of page', () => {
  let state = createInitialScrollChromeState(0);
  state = computeNextScrollChromeState(state, {
    scrollY: 900,
    viewportHeight: VIEWPORT_HEIGHT,
    documentHeight: DOC_HEIGHT,
  });
  assert.equal(state.chromeVisible, false);

  // Reach bottom of document (scrollY + viewportHeight >= docHeight - 64)
  state = computeNextScrollChromeState(state, {
    scrollY: DOC_HEIGHT - VIEWPORT_HEIGHT,
    viewportHeight: VIEWPORT_HEIGHT,
    documentHeight: DOC_HEIGHT,
  });
  assert.equal(state.chromeVisible, true);
  assert.equal(state.showBackToTop, true);
});

test('scrollChrome hides Back to Top once scrolled back near top', () => {
  let state = createInitialScrollChromeState(600);
  assert.equal(state.showBackToTop, true);

  state = computeNextScrollChromeState(state, {
    scrollY: 30,
    viewportHeight: VIEWPORT_HEIGHT,
    documentHeight: DOC_HEIGHT,
  });
  assert.equal(state.chromeVisible, true);
  assert.equal(state.showBackToTop, false);
});
