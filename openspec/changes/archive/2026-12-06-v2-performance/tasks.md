# Tasks: v2 performance

- [x] Spatial index + viewport culling in render; CULL_PADDING; edge bbox test; re-cull triggers; tests (off-screen DOM absent, toJSON/outline/export complete, re-entry renders)
- [x] rAF-batched scheduleRender + epoch-cached getHiddenNodeIds; jsdom sync fallback; zero existing test edits
- [x] Incremental connect/reconnect/collapse edge updates where feasible; tests
- [x] dist/layout-worker.js build entry (IIFE, documented) + layoutInWorker option + layoutAsync; fallback sync; tests
- [x] exportSvg({ scope: 'viewport' }) additive option; default 'all' unchanged; tests
- [x] tests/e2e/perf.spec.ts budgets green (1k/5k/10k nodes: render, edit, pan, undo; 5-trial median)
- [x] scripts/check-size.mjs gzip budgets in release:check
- [x] SKILL.md measured-numbers section refreshed; README perf section
- [x] Gates: full `pnpm run release:check` green including perf spec
