# Design: v2 features

## Document format: v2 fields additive under 1.3.0 (1.4.0 bump deferred)

New optional fields, written only when non-default (1.3.0 byte-stability
pinned by existing serialization tests):

```jsonc
node: { ..., parentId?: string, ports?: [{ id, side, label?, maxConnections? }] }
edge: { ..., points?: [{ x, y }] }
```

Decision recorded in this change: `FLOWCHART_DOCUMENT_VERSION` stays `'1.3.0'`
here; the fields load and serialize under 1.3.0 (fixture
`tests/fixtures/flowchart-doc-1.3-extended.json`, version 1.3.0). The
`'1.4.0'` bump, a `flowchart-doc-1.4.json` fixture, the
`registerMigration('1.3.0', '1.4.0', doc => doc)` no-op, and the spec pins
that reject 1.4.0 on load are deferred to the release task together with the
package 2.0.0 bump, tests, e2e, and spec updates. The 1.1 and 1.3 fixtures
keep loading unchanged.

## Ports v2

Node-type `ports(node)` returns port descriptors; default implementation
returns the current 4 sides (so 1.6.1 docs render identically). Handle
rendering, connection targeting, and hit-testing switch from "4 fixed sides" to
"the active type's port list"; `maxConnections` enforced in
`addEdge`/`updateEdge` (reject with `connect` event error payload — additive
event field). `node.ports` in a doc overrides the type default per instance.

## Waypoints

`edge.points` rendered as small squares on the path when the edge is selected
or in edit mode; drag updates the point (snapped like nodes); double-click on
a segment inserts a point; Alt-drag a point deletes it. Routes:
curve → Catmull-Rom-ish smoothing through points; straight → polyline;
orthogonal → A*-lite channel routing through waypoint corridor avoiding all
node rects. Serialization: rounded 2dp like other geometry.

## Containers / swimlanes

`parentId` renders the parent as a lane: background rect behind children,
header label, auto-size = children bbox + padding (recomputed on child move/
resize/layout), collapsible (existing collapse hides descendants), lockable.
Drag of a child keeps it inside parent bounds (clamp); dragging parent moves
children (existing group-drag path). Layout: tree/radial treat containers as
single super-nodes; `lane` layout mode stacks containers vertically.
Z-order: containers always behind non-containers (render order layer).

## Interop

- `importMermaid(text)`: tokenizer for `graph LR|TD|BT|RL`, node defs
  `id[label]`, `id([label])`, `id[(label)]`, edges `-->`, `-- label -->`,
  `---`, subgraph blocks (flat: subgraph title → container node when
  parentId exists, else plain group box). Returns `FlowchartDocument`;
  unknown syntax → throws with line number (caught by JSON-panel-style error
  reporting). `toMermaid()` emits the same subset from `toJSON()`.
- `importDot(text)`: `digraph { a -> b [label="x"] }` subset → document.
- Clipboard: on copy, if `navigator.clipboard?.write` available, also write
  `{ 'application/vnd.vd3-flowchart+json': blob, 'text/plain': fallback }`;
  paste reads it first, validates via `load` dry-run, else internal clipboard.
- `exportPng`: `exportSvg()` → blob URL → `Image` → canvas at `scale` →
  `toDataURL`; async, resolves promise. `print()`: open window, write SVG +
  print CSS, call `print()`.
- `./bpmn` subpath: `installBpmn(editor)` registering event (circle),
  task (rounded rect w/ type corner glyph), gateway (diamond), pool/lane
  (container via parentId), sequence/message flows; `toBpmnXml()`/
  `fromBpmnXml()` subset (tasks, exclusive gateways, start/end events, pools).
  Build: extra esbuild entry, external only vue; isolation assert extended.

## Collaboration seam

```js
editor.attachProvider({
  applyRemote(doc) { editor.load(doc, { silent: true, fromProvider: true }) },
  broadcast(change) { /* transport-agnostic */ },
  onPresence(list) { /* render remote cursors in overlayLayer */ },
})
```

`change` events already carry `{ reason, document }` — provider broadcasts
that; remote applies via load. Presence renders as absolutely-positioned
cursors in the existing overlay layer, aria-hidden. `./yjs` subpath plugin:
`attachYjs(editor, ydoc)` maps `ydoc.getMap('flowchart')` ↔ `toJSON()` via
dynamic `import('yjs')`; optional peer in `peerDependenciesMeta`.

## UX additions

Straightforward options on the existing panels: `snapToGrid` (drag rounds to
gridSize), grid major/minor lines (`gridLines: 'none'|'minor'|'major'`) in
`syncGrid`, zoom-to-selection (`zoomToSelection()`), `find(text)` → selects +
centers matches with `.vd-flowchart-find-highlight`, `markHistory(label)`
checkpoint, `canConnect` hook consulted in `findConnectionTarget`,
`theme` prop setting `data-theme` on the shell, `labels` object overriding
English UI strings.
