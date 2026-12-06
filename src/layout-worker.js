// Build entry for dist/layout-worker.js — the package's ONE documented IIFE
// exception to the "no IIFE builds" rule (a Worker needs a real file; the main
// entries stay ESM+CJS with `vue` as the only external). This bundles the pure
// computeLayout() from ./layout.js with a tiny onmessage shim. No imports
// beyond src/, no externals, no Vue.
//
// Protocol: in  { id, documentData, mode, options }
//         out { id, positions: [[nodeId, { x, y }], ...] } | { id, error }

import { computeLayout } from './layout.js';

const scope = globalThis;

scope.onmessage = (event) => {
  const data = event.data || {};
  const { id, documentData, mode, options } = data;
  try {
    const positions = computeLayout(documentData, mode, options);
    const entries = [];
    positions.forEach((value, key) => {
      entries.push([key, value]);
    });
    scope.postMessage({ id, positions: entries });
  } catch (error) {
    scope.postMessage({ id, error: String((error && error.message) || error) });
  }
};
