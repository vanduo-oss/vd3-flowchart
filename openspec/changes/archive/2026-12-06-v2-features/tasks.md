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
- [x] Doc version (RELEASE TASK, done in 2.0.0): FLOWCHART_DOCUMENT_VERSION 1.4.0 + versioned 1.4.0 fixture (tests/fixtures/flowchart-doc-1.4.json) + built-in 1.3.0→1.4.0 migrator; load accepts 1.1–1.4.0; default serialization byte-stable except the version field. (Interim decision while on the 1.6.1 line: version stayed 1.3.0 and the optional fields parentId/ports/points already loaded/serialized under 1.3.0; the bump landed at release.)
- [x] In-repo docs: README/SKILL/CHANGELOG + recipes (mermaid import, bpmn, collab provider, custom ports/waypoints)
- [x] Gates: full `pnpm run release:check` green; size budget for new subpaths
