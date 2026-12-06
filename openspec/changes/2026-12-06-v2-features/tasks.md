# Tasks: v2 features

- [x] Ports v2: node-type port lists, per-instance `node.ports`, multiplicity enforcement, labeled port rendering; default 4-port path byte-identical; tests + extended 1.3.0 fixture (`flowchart-doc-1.3-extended.json`)
- [x] Waypoints: `edge.points` render/drag/insert/delete, all routes through points, serialization round-trip; tests
- [x] Obstacle-aware orthogonal routing (pad all node rects) + `step`/`bus` routes + optional auto-junction; tests incl. no edge-through-node cases
- [x] Containers/swimlanes: parentId rendering, auto-grow, drag clamping, container collapse/lock, lane layout; additive field under doc 1.3.0 (1.4.0 bump deferred); fixture + tests
- [x] importMermaid/toMermaid + importDot (subset parsers, line-numbered errors) + tests with fixture texts
- [x] System clipboard MIME with fallback + tests; exportPng + print + tests (e2e raster for png)
- [x] `./bpmn` subpath: stencil plugin + BPMN XML subset in/out; build entry + isolation; tests
- [x] Collaboration: attachProvider seam + presence layer + tests; `./yjs` optional subpath plugin (dynamic import, peerDependenciesMeta) + type tests
- [x] UX: snapToGrid, grid lines toggle, zoomToSelection, find/highlight, markHistory, canConnect, theme prop, labels i18n — each with tests
- [ ] Doc version (RELEASE TASK, deferred): FLOWCHART_DOCUMENT_VERSION 1.4.0 + versioned 1.4.0 fixture + spec pins that reject 1.4.0 today; load accepts 1.1–1.4.0; byte-stable default serialization pinned. Decision recorded in this change: version stays 1.3.0 here and the new optional fields (parentId/ports/points) already load/serialize under 1.3.0.
- [x] In-repo docs: README/SKILL/CHANGELOG + recipes (mermaid import, bpmn, collab provider, custom ports/waypoints)
- [x] Gates: full `pnpm run release:check` green; size budget for new subpaths
