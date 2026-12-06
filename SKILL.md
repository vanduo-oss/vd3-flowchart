---
name: vanduo-vd3-flowchart
description: Integrate @vanduo-oss/vd3-flowchart into Vue 3 apps with controlled documents, editing, layouts, undo, and JSON persistence.
---

# Vanduo flowchart

Install `@vanduo-oss/vd3-flowchart` alongside Vue. Import `VdFlowchart` and
`@vanduo-oss/vd3-flowchart/css`; no global registration is needed. Styles have
token fallbacks. In a VD3 app, share the base stylesheet already imported at
app entry; choose `/css` or `/css/core`, not both.

Start from [the complete editor recipe](recipes/editor.vue). It includes two
nodes, an edge, a controlled `data` prop, change events, read-only state, and undo.
Give the editor a definite height. Set `auto-fit` for its first measurable layout.

To add a custom node shape, edge route, layout, or palette tool, register it
through the plugin API and pass it via the `plugins` prop (or the core
`plugins` option) — see [the plugin recipe](recipes/plugin-node.vue):

```js
import { registerNodeType } from '@vanduo-oss/vd3-flowchart';
registerNodeType({
  type: 'hex',
  defaultSize: { width: 160, height: 100, text: 'Hex' },
  shape: (node) => ({ tag: 'polygon', attrs: { points: '...' } }),
  ports: ['top', 'bottom'],
});
// <VdFlowchart :data="doc" :plugins="[{ install: (editor, api) => api.registerNodeType(...) }]" />
```

Built-ins register through the same functions (`registerNodeType`,
`registerEdgeRoute`, `registerLayout`, `registerTool`). Middleware hooks are
`editor.on('beforeChange', fn)` (return `false` to cancel a mutation),
`afterRender`, and `beforeExport`. Unknown node types in loaded documents fall
back to `rounded-rect` with a warning in `editor.loadWarnings`.

## State and persistence

Local edits emit `change` with `{ reason, document }`. Feeding `document` back
into `data` is safe. External replacements are silent and undoable; identical
echoes preserve selection/history. Ordinary option changes keep the live editor.
Disabling history clears it; reenabling starts from the current document.

Save `event.document` or `getInstance().toJSON()`. Core `load()` emits by default;
catch validation errors so a failed import can be reported to the user. Unknown
future versions and malformed JSON are rejected before changing current work.
`load(data, { migrate: true })` first walks the migrator registry
(`registerMigration(from, to, fn)`; `migrateDocument(json)` returns
`{ document, warnings }` without mutating the input) within the same major
version; unknown majors are still rejected before any mutation. Default
`migrate: false` keeps the strict behavior.
`FLOWCHART_DOCUMENT_VERSION` describes saved JSON; `VD_FLOWCHART_VERSION`
describes the package release. Do not replace document versions with app versions.

## Keyboard

`keyboardShortcuts` defaults to `'mindmap'`. With the canvas focused:

| Keys                                        | Action                                              |
| ------------------------------------------- | --------------------------------------------------- |
| Arrow keys                                  | Select the nearest node in that direction           |
| Shift+Arrow                                 | Select a connection on that side (repeat to cycle)  |
| Enter, F2, or typing on a connection        | Edit its label                                      |
| Cmd/Ctrl+A                                  | Select all nodes                                    |
| Cmd/Ctrl+/                                  | Collapse or expand the branch                       |
| Tab                                         | Add a child node and edit it                        |
| Enter / Shift+Enter                         | Add a sibling below / above and edit it             |
| F2, Space, or typing                        | Edit the label                                      |
| Enter / Tab while editing                   | Save / save and add a child (Shift+Enter: new line) |
| Alt+Arrow (Shift for 1 px)                  | Nudge the node by one grid step                     |
| Cmd/Ctrl+D                                  | Duplicate the node                                  |
| Cmd/Ctrl + `]` / `[` (Shift for front/back) | Bring forward/front, send backward/back             |
| Cmd/Ctrl+L                                  | Lock or unlock the selected node(s)                 |
| Cmd/Ctrl + `=` / `-` / `0`, Shift+1         | Zoom in, out, 100%, fit                             |
| Esc                                         | Cancel editing, then the tool, then deselect        |
| Shift+Tab, or Esc then Tab                  | Leave the canvas                                    |
| `?`                                         | Show all shortcuts                                  |

`'basic'` keeps Tab for focus movement. Enter or F2 edits, and Ctrl/Cmd+Enter saves. A node plus its edge, and naming a just-inserted node, undo in one step. Shift+click, Shift+drag, and Cmd/Ctrl+A select several nodes (`select` lists them in `nodeIds`). Hover or select a node to show connection handles. Drag a handle to connect, or click it to add a node in that direction. Resize from the corner squares or a side. Drags snap to other nodes' edges and centres; hold Alt to bypass. Double-click a connection to edit its label. A collapsed branch shows a "+N" badge.

## Canvas options

`snapGuides` (default true) snaps drags to alignment guides; `snapToGrid`
(default false) additionally rounds drags to the grid; `gridLines` selects the
background grid (`'minor'` default, `'major'`, or `'none'`); `minimap`
(default true) shows the overview; `autoLayout` (default false) re-runs the
current tree or radial layout after insertions; `theme` sets `data-theme` on
the shell (`'light'`, `'dark'`, `'auto'`); `labels` overrides chrome strings
for i18n (defaults in `FLOWCHART_DEFAULT_LABELS`). Saved JSON uses document
format 1.4.0, which writes optional `collapsed: true`, `color`, `fill`,
`stroke`, `textColor`, `locked: true`, and the v2 fields `parentId`, `ports`,
and `edge.points` on nodes / edges only when non-default.

## Ports, waypoints, containers, and routes

A node type's `ports` list may use entries `{ id, side, label?, maxConnections? }`
instead of bare sides; a node's own `ports` overrides the type list per
instance. `maxConnections` is enforced by `addEdge` / `updateEdge` — a rejected
connection emits `connect` with `{ error: 'port-full', edge: null }` — and the
`canConnect(from, to)` option can veto any pair (`{ error: 'forbidden' }`).
Labeled ports render their label next to the handle; the default four side
ports are unchanged.

`edge.points` are draggable waypoints shown on a selected edge; every route
(`curve`, `straight`, `orthogonal`, plus the new `step` and `bus`) passes
through them. Double-click a segment of an edge that already has points to
insert one; Alt-drag a handle to delete it. Orthogonal routes avoid every node
rect (padded); `autoJunction: true` inserts a `junction` node where a new edge
crosses an existing one.

`node.parentId` turns the parent into a swimlane rendered behind its children:
auto-sized to the children bbox plus padding, with a header label, collapse
badge, and lock (locked lanes keep their rect and clamp child drags). Dragging a
lane moves its children; `layout('lane')` stacks lanes vertically. See
[the ports/waypoints recipe](recipes/ports-waypoints.vue).

## Interop

`importMermaid(text)` parses the `graph LR|TD|BT|RL` subset (`id[label]`,
`id(label)`, `id[(label)]`, `id{label}`, `-->`, `-->|label|`, `---`,
`-- label -->`, `subgraph … end` → container via `parentId`) and returns a
document; `toMermaid()` emits the same subset; `importDot(text)` parses the
`digraph { a -> b [label="x"] }` subset. Parse errors throw with a line number
before any mutation. Copy/paste also use the system clipboard under the
`application/vnd.vd3-flowchart+json` MIME when available (internal clipboard
otherwise). `exportPng({ scale, background })` resolves a PNG data URL via
canvas; `print()` opens a print window with `@media print` styles. See
[the mermaid recipe](recipes/mermaid-import.vue).

The `./bpmn` subpath registers a BPMN stencil (`bpmnPlugin` / `installBpmn`)
and converts the BPMN 2.0 XML subset (`fromBpmnXml` / `toBpmnXml`); pools become
containers. See [the BPMN recipe](recipes/bpmn.vue).

## Collaboration

`attachProvider({ applyRemote, broadcast, onPresence })` broadcasts every local
`change` and applies remote documents through `load(doc, { silent: true,
fromProvider: true })` — no history entry. `setPresence([{ id, name, x, y }])`
renders remote cursors in the overlay layer. The optional `./yjs` subpath
(`attachYjs`) binds a Y.Doc; `yjs` stays an optional peer loaded only via
dynamic import. See [the collaboration recipe](recipes/collab-provider.vue).

## View helpers

`zoomToSelection()` frames the selection (or a selected edge's endpoints);
`find(text)` selects case-insensitive text matches and marks them with
`.vd-flowchart-find-highlight`; `markHistory(label)` pushes a named undo
checkpoint.

## Coloring, arrange, locking, and export

Nodes and edges adapt to light/dark themes by default and accept named presets
(`FLOWCHART_COLOR_PRESETS`: `'primary'`, `'secondary'`, `'success'`,
`'warning'`, `'danger'`, `'info'`, `'violet'`, `'teal'`, `'orange'`, `'pink'`,
`'neutral'`) or custom CSS colors via `setNodeColor()`, `setEdgeColor()`,
`setSelectionColor()`, and `clearSelectionColor()`. Reorder z-order with
`bringToFront()`, `bringForward()`, `sendBackward()`, and `sendToBack()`
(or Cmd/Ctrl + `]` / `[`). Align and distribute multi-selected nodes with
`alignNodes()` and `distributeNodes()`, lock nodes with `setNodeLocked()` /
`toggleNodeLocked()` (Cmd/Ctrl+L), and export standalone SVG markup with
`exportSvg()`.

## Deep zoom

`minScale` and `maxScale` default to `0.35` and `3`. `minNodeSize` and
`maxNodeSize` default to `56` and `420`. Pass both ends of a pair to opt into
a wider camera or smaller and larger nodes. An invalid pair falls back to those
defaults. Junctions stay 28×28. `getInstance().fitNode(id, padding)` frames one
visible node; padding is screen pixels. Scale is stored to four decimal places.
A node smaller than its default size scales its text, markers, and connectors
with it. The default grid is 12,000 units; a wider camera uses 240,000. The
same four names are Vue props. Saved JSON stays document format 1.4.0; scale
and size remain plain numbers.

## Observed interaction cost

These are observations, not supported-size guarantees. v2 numbers measured on a
Mac mini (Apple M4, macOS 27) with Chromium at 1280×720, five trials, median of
`performance.now()` in-page (`tests/e2e/perf.spec.ts`, budgets in parentheses):
at 1k / 5k / 10k nodes the initial render+layout took 30 / 144 / 282 ms
(900 / 1600 / 2500), a label-edit commit 18 / 18 / 28 ms (60 / 90 / 120), a pan
frame 16.7 ms at every size (33), and undo 4 / 16 / 48 ms (80 / 120 / 150).
Older 1.6.1 numbers (M4, Chromium 1440×1000, ten samples): label edit at
25 / 100 / 250 / 500 nodes was about 2.9 / 11.2 / 29.9 / 57 ms; undo+redo
3.6 / 14 / 34.5 / 69.8 ms; tree/grid layout 2.9 / 11.1 / 28.4 / 58.9 ms; raw
JSON in `vd3-docs/reviews/2026-09-16/performance-results.json`.

What keeps large graphs fast (all additive, render-only where it touches the
DOM — `toJSON()`, outline, minimap, keyboard and `exportSvg()` always cover the
full graph, and default `toJSON()` output is byte-stable):

- Viewport culling in the SVG renderer over a uniform-grid spatial index
  (`CULL_PADDING = 64` screen px, rebuilt only on structural change); an edge
  renders when an endpoint is visible or its bbox (incl. waypoints) intersects
  the padded viewport. `exportSvg({ scope: 'viewport' })` crops the export;
  default `scope: 'all'` is unchanged.
- `scheduleRender()` batches mutations into one render per animation frame
  (synchronous fallback without a real frame loop, e.g. jsdom), with
  per-mutation-epoch caches for hidden nodes / outgoing edges / container ids,
  and in-place incremental updates for drag, waypoint, resize and connect
  frames. The JSON side panel is re-serialized once per epoch and written after
  `afterRender` so the commit path does not pay for it.
- `layoutInWorker: true` (or a URL) + `layoutAsync(mode)` run tree/radial/grid/
  lane layout in `dist/layout-worker.js` (the single documented IIFE build
  entry) with sync fallback; worker and sync positions are identical.
- Gates: `tests/e2e/perf.spec.ts` budgets above and `scripts/check-size.mjs`
  gzip budgets (main entry ≤ 88 KiB, css ≤ 60 KiB, worker ≤ 12 KiB) in
  `pnpm release:check`.

## Verification

Add a node, toggle read-only, and confirm the edit remains. Undo/redo, save/reload,
and echo a change back through `data`. With only the keyboard, build a small map
with Tab, typing, and Enter, move with arrows, and use Graph outline to read
relationships and connect nodes. Check the consumer's screen reader.

Use [Vue declarations](dist/vue.d.ts) for component props/events/exposed methods
and [core declarations](dist/core.d.ts) for document types and editor methods.
Core `VdFlowchartCore` requires a browser element and explicit `destroy()`;
the Vue wrapper mounts and cleans it up automatically.
