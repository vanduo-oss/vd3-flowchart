# Design: v2 performance

## Culling

- Spatial index: uniform grid (cell = 512 world units) mapping cell → node ids,
  rebuilt on structural mutations (add/remove/move), O(1) amortized updates on
  drag (update index entry on pointermove end, not per frame; during drag the
  dragged node is always rendered).
- `visibleNodeIds(viewport)` = nodes whose rect intersects viewport rect
  expanded by `CULL_PADDING` (64 world units × 1/scale). Edges: bbox intersect
  test vs viewport, plus endpoints visible.
- `renderScene` iterates visible sets only. Minimap still full-graph (it is
  the overview). Graph outline panel lists all nodes (a11y source of truth).
- Re-cull triggers: viewport change (pan/zoom end + during via rAF throttle),
  structural mutation, resize. Culling never mutates the document.
- Invariants pinned by tests: `toJSON()` identical culled vs not; selection of
  off-screen node still works via outline/keyboard; `exportSvg` includes all
  visible-to-export = full graph (export ignores culling — it serializes the
  model, then optionally crops to viewport: `exportSvg({ scope: 'viewport' })`
  additive option, default 'all' = current behavior).

## Batched renders

`scheduleRender()`: sets `renderQueued`, rAF callback runs `renderScene` once.
All mutators call it instead of rendering synchronously; `flushRender()`
sync-forces (used by tests and by `exportSvg`/`toJSON` paths that need current
DOM). Existing tests that assert post-mutation DOM synchronously get
`flushRender()` in setup or the mutators keep a sync path under jsdom
(`typeof requestAnimationFrame === 'undefined'` → sync). Keep it simple:
if rAF missing → sync render (jsdom path unchanged, no test edits).

## Cached hidden set

`mutationEpoch` counter bumped by every model mutation; `getHiddenNodeIds()`
caches by epoch. Removes the repeated O(n+e) per render.

## Worker layout

```js
if (options.layoutInWorker && typeof Worker !== 'undefined') {
  worker = new Worker(URL.createObjectURL(new Blob([layoutWorkerSource])))
  // layoutWorkerSource: self.onmessage = e => { importScripts? no — embed computeLayout source via build-time string }
}
```

Build-time: `scripts/build.js` emits `dist/layout-worker.js` (IIFE bundle of
`layout.js` + mindmap.js with a tiny onmessage shim) — the only IIFE in the
package, justified (workers need a file), documented in config context.
`layout()` posts `{ doc, mode, options }`, worker replies positions; promise
API `layoutAsync()`. Sync `layout()` unchanged default.

## Budgets

`tests/e2e/perf.spec.ts` (Chromium, built dist, python http.server fixture
like existing e2e): seed docs of 1k/5k/10k nodes (generated), measure:
- initial render+layout time
- label edit commit latency
- pan drag frame time (average over 20 frames via rAF timestamps)
- undo latency
Budgets (5-trial median, this-class hardware M4): 10k → initial < 2500 ms,
edit < 120 ms, pan frame < 33 ms, undo < 150 ms. Assert median within budget;
record numbers into SKILL.md. `scripts/check-size.mjs`: dist/index.js gzip
≤ 80 KB budget (2.0.0), css ≤ 60 KB.
