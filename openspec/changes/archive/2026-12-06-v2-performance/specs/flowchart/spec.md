# Delta for flowchart (v2 performance)

## ADDED Requirements

### Requirement: viewport culling is render-only

Rendering SHALL create DOM only for nodes/edges intersecting the viewport
(plus padding). The model, `toJSON()`, the graph outline, minimap, keyboard
navigation, and `exportSvg()` (default scope `'all'`) SHALL always cover the
full graph.

#### Scenario: off-screen node has no DOM but stays in the document

- **GIVEN** a 10k-node document zoomed to a small region
- **WHEN** the scene renders
- **THEN** only viewport-intersecting nodes have DOM nodes, `toJSON()` still
  returns all 10k, and panning there renders the node

### Requirement: batched rendering

Mutations SHALL schedule at most one scene render per animation frame;
`getHiddenNodeIds()` SHALL be cached per mutation epoch. Where rAF is
unavailable (jsdom/SSR), rendering SHALL stay synchronous (1.6.1 behavior).

#### Scenario: ten rapid nudges cause one render

- **GIVEN** a node and `requestAnimationFrame` available
- **WHEN** `nudgeNode` is called ten times in one tick
- **THEN** the scene re-renders once

### Requirement: optional worker layout

With `layoutInWorker: true` and Workers available, `computeLayout` SHALL run in
`dist/layout-worker.js` and resolve via `layoutAsync()`. Without Workers, layout
SHALL fall back to synchronous execution (default, unchanged).

#### Scenario: worker layout returns the same positions as sync

- **GIVEN** a seeded document and `layoutInWorker: true`
- **WHEN** `await layoutAsync('tree')` and sync `computeLayout(doc, 'tree')` run
- **THEN** both return identical coordinates

### Requirement: performance budgets are gated in e2e

`tests/e2e/perf.spec.ts` SHALL measure initial render, label-edit, pan frame
time, and undo at 1k/5k/10k nodes (5-trial median) and fail when medians exceed
budgets; `scripts/check-size.mjs` SHALL enforce gzip budgets in
`release:check`.

#### Scenario: 10k nodes meet the edit budget

- **GIVEN** a 10k-node document in Chromium against built dist
- **WHEN** the perf spec runs
- **THEN** the median label-edit latency is under the budget (120 ms) and the
  measured numbers are recorded in SKILL.md
