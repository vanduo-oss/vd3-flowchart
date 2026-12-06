# Proposal: v2 features — ports v2, waypoints, routing, containers/swimlanes, interop, collaboration hooks

## Why

vs the 2026 bar (`@xyflow/vue` 2.0, X6 v3, bpmn-js) the 1.6.1 editor lacks: a
real port model, draggable edge waypoints, obstacle-aware routing, containers/
swimlanes, BPMN, import/export formats beyond own-JSON+SVG, system clipboard, PNG/
print, and any collaboration seam. All are achievable additively on the v2
foundation.

## What changes (all optional; v2 doc fields additive under 1.3.0 now, 1.4.0 bump deferred to the release task)

1. **Ports v2.** Node types declare port lists
   `ports: [{ id, side, label?, maxConnections? }]`; document gains optional
   `node.ports` (migrator defaults to the current 4 side ports — byte-stable
   when absent). `addEdge`/`updateEdge` enforce multiplicity; connection UI
   renders labeled ports when a type defines them. Current 4-port behavior is
   the default and unchanged.
2. **Edge waypoints.** Optional `edge.points: [{x,y}[]]` — rendered as
   draggable handles in edit mode, serialized only when non-empty; route
   styles pass through them (curve = smooth through points, straight =
   polyline, orthogonal = routed through points with obstacle avoidance).
3. **Routing.** Orthogonal router pads *all* node rects (not just endpoints) —
   obstacle-aware. New built-in routes: `step`, `bus`. Junction node promoted:
   optional auto-insert when edges cross (`autoJunction: true`).
4. **Containers / swimlanes.** Optional `node.parentId`: parent renders as a
   background lane rect (label header, auto-grow to children + padding, own
   color/lock/collapse); children drag constrained to parent; layout modes get
   a `lane` axis option. Collapse on a container hides descendants (existing
   collapse semantics generalized).
5. **Interop.** `importMermaid(text)` (flowchart `graph LR/TD` subset: nodes,
   labeled edges, `-->`/`---`, quotes, subgraph titles — pure parser, no dep),
   `importDot(text)` (DOT subset), `toMermaid()` export. System clipboard:
   copy/paste via `navigator.clipboard` with MIME
   `application/vnd.vd3-flowchart+json` (feature-detected, falls back to the
   internal clipboard — current behavior stays default in readonly/SSR).
   `exportPng({ scale, background })` (exportSvg → Image → canvas) and
   `print()` (new window + `@media print` CSS). BPMN 2.0 stencil plugin
   shipped as subpath export `./bpmn` (task/gateway/event shapes via
   `registerNodeType`; BPMN XML import/export subset) — no new deps.
6. **Collaboration seam.** `attachProvider({ applyRemote(doc), broadcast(change), onPresence? })`
   + presence layer (remote cursors/selections, opt-in render). Optional Yjs
   binding as subpath `./yjs` using dynamic `import('yjs')` (optional peer,
   never bundled). Document model is already JSON-snapshot friendly.
7. **Editor UX additions.** snap-to-grid toggle (`snapToGrid` alongside
   `snapGuides`), major/minor grid lines + visibility toggle, zoom-to-selection,
   find (`find(text)` + highlight), undo checkpoints (`markHistory(label)`),
   connection validation hook (`canConnect(from, to)`), `theme: 'light'|'dark'|'auto'`
   prop complementing CSS vars, `labels` option for UI string i18n.

## Semver impact

Additive within 2.0.0. New optional fields (`parentId`, `ports`, `edge.points`)
are written only when non-default, so default documents stay byte-identical to
1.3.0. Decision recorded in this change: the doc format stays **1.3.0** for now
(fields load/serialize under 1.3.0; `load()` accepts 1.1/1.2/1.3 via the
migrator chain); the **1.4.0** bump with its fixture and spec pins is deferred
to the release task. All 1.6.1 APIs/methods/events/DOM classes unchanged.

## Non-goals

- Full BPMN 2.0 XML fidelity (subset: common tasks/gateways/events/pools);
  full Visio/draw.io import. No CRDT bundled (provider interface only; Yjs via
  optional subpath). No real-time multiplayer transport. No WebGL canvas mode.
- vd3-docs site untouched; in-repo docs updated.
