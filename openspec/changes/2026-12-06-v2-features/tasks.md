# Tasks: v2 features

- [ ] Ports v2: node-type port lists, per-instance `node.ports`, multiplicity enforcement, labeled port rendering; default 4-port path byte-identical; tests + 1.4.0 fixture
- [ ] Waypoints: `edge.points` render/drag/insert/delete, all three routes through points, serialization round-trip; tests
- [ ] Obstacle-aware orthogonal routing (pad all node rects) + `step`/`bus` routes + optional auto-junction; tests incl. no edge-through-node cases
- [ ] Containers/swimlanes: parentId rendering, auto-grow, drag clamping, container collapse/lock, lane layout; doc 1.4.0 field; migrator + fixture; tests
- [ ] importMermaid/toMermaid + importDot (subset parsers, line-numbered errors) + tests with fixture texts
- [ ] System clipboard MIME with fallback + tests; exportPng + print + tests (e2e raster for png)
- [ ] `./bpmn` subpath: stencil plugin + BPMN XML subset in/out; build entry + isolation; tests
- [ ] Collaboration: attachProvider seam + presence layer + tests; `./yjs` optional subpath plugin (dynamic import, peerDependenciesMeta) + type tests
- [ ] UX: snapToGrid, grid lines toggle, zoomToSelection, find/highlight, markHistory, canConnect, theme prop, labels i18n — each with tests
- [ ] Doc version: FLOWCHART_DOCUMENT_VERSION 1.4.0 in release task; load accepts 1.1–1.4.0; byte-stable default serialization pinned
- [ ] In-repo docs: README/SKILL/CHANGELOG + recipes (mermaid import, bpmn, collab provider, custom ports/waypoints)
- [ ] Gates: full `pnpm run release:check` green; size budget for new subpaths
