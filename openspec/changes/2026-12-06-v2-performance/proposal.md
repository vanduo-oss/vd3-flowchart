# Proposal: v2 performance — viewport culling, batched renders, cached hidden-set, worker layout, perf gates

## Why

The editor re-renders the whole scene per mutation and recomputes the hidden set
several times per render; its own SKILL.md numbers show ~57 ms per label edit at
500 nodes and the cap is 10k nodes — unusable there. 2026 bar (xyflow) solves
scale with viewport virtualization + immutable updates. Target: **10k nodes
comfortable, 50k with worker layout**, pan/zoom/edit latency budgets enforced in
e2e.

## What changes

1. **Viewport culling.** Render only nodes/edges intersecting the viewport
   bounds (+ padding for handles/labels). Re-cull on viewport change (cheap
   bbox test against a spatial index — uniform grid over node rects). Culling
   is render-only: the model, hit-testing for keyboard nav, minimap, export,
   and `toJSON()` still cover the full graph. Edge rendered if either endpoint
   visible OR it crosses the viewport (cheap segment-rect test on its bbox).
2. **rAF-batched renders.** Mutations set a dirty flag; a single rAF flushes
   one render (coalescing bursts like the theme observer already does).
   `getHiddenNodeIds()` result cached per mutation epoch instead of recomputed
   per call site.
3. **Incremental paths beyond drag.** Connect/reconnect/collapse update only
   affected edge paths + badges instead of full scene where feasible (drag
   already incremental).
4. **Worker layout.** `layoutInWorker: true` option: `layout.js` is pure — run
   `computeLayout` in a Blob worker, post back positions; falls back to sync
   when Workers unavailable (SSR/jsdom). Async `layout()` returns a promise
   in worker mode (additive; sync default unchanged).
5. **Perf gates.** `tests/e2e/perf.spec.ts`: seed 1k/5k/10k nodes; measure
   pan/zoom frame time, label-edit latency, undo latency (performance.now(),
   5-trial median) against budgets (e.g. 10k nodes: edit < 120 ms, pan frame
   < 33 ms); SKILL.md methodology section updated with measured numbers.
   `scripts/check-size.mjs` gzip budget for dist entries wired into
   `release:check`.

## Semver impact

Additive within 2.0.0. Default rendering output identical for graphs that fit
the viewport (culling only drops off-screen DOM — off-screen DOM has no visual
or a11y presence; outline panel still lists all nodes). All 189 unit + 12 e2e
tests stay green; culling covered by new tests (off-screen node has no DOM,
`toJSON`/outline complete, re-entering viewport re-renders it).

## Non-goals

- No WebGL/canvas node rendering; no LOD texture atlases. MAX_NODES stays 10k
  as a hard safety cap (documented; culling makes 10k comfortable; 50k target
  is via worker layout + culling, still under the cap increase decision —
  raising the cap is a separate explicit decision, default: keep 10k).
- No collaborative-transport perf work. No jsdom perf assertions (browser-only
  e2e).
