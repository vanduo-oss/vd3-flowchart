# Design: v2 core split, plugins, icons, migrators

## Module split (pure refactor)

`src/core.js` (7,396 lines) → `src/core/`:

| module | contents |
|---|---|
| `model.js` | document normalize/serialize/load, version gate, MAX caps, sanitize, migrator registry |
| `history.js` | snapshot stack, coalescing, batchHistory, undo/redo |
| `selection.js` | primary selection, multi-select, marquee math |
| `viewport.js` | pan/zoom/fit/center, deep-zoom bounds, grid sync |
| `edges.js` | edge path builders (curve/straight/orthogonal), markers, retraction |
| `nodes.js` | node shapes, text wrap/measure, ports/handles geometry, lock/collapse badges |
| `render.js` | scene layers, renderScene/renderNode/renderEdge, incremental drag render |
| `interactions.js` | pointer handlers, keyboard map, text editor, connect/reconnect |
| `panels.js` | shell, toolbar, palette, inspector, JSON panel, outline, minimap, shortcuts overlay |
| `export.js` | exportSvg (+ later exportPng/print in features change) |
| `icons.js` | clean-room 24×24 `currentColor` icon set |
| `index.js` | `VdFlowchart` class composing the above (same public surface) |

Mechanics: modules export factory functions taking a shared `ctx` (the editor
instance) or pure functions; `core.js` keeps `export class VdFlowchart` with
every existing method delegating. No circular imports (dependency direction:
model ← history/selection/viewport ← edges/nodes ← render ← interactions ←
panels ← index). Proof: full existing suite green with **zero test edits**,
plus a `tests/flowchart/module-split.spec.ts` asserting the public method list
and event names are unchanged (introspection test).

## Plugin API

```js
// node types
registerNodeType({ type, shape(node, ctx) -> svg fragment descriptor,
  ports(node) -> [{id, side, x, y}], defaultSize, resizable, textEditable })
// edge routes
registerEdgeRoute('step', (from, to, ctx) => points[])
// layouts
registerLayout('force', (doc, options) => Map<id,{x,y}>)
// middleware
editor.on('beforeChange', ({ reason, patch }) => boolean | void) // false cancels
editor.on('afterRender', () => void)
editor.on('beforeExport', (svgRoot) => void)
// registration
new VdFlowchart({ plugins: [myPlugin], ... }) / <VdFlowchart :plugins="[...]"> }
```

Built-ins (7 node types, 3 routes, 3 layouts) register through the same API at
module load, so custom types override/extend uniformly. Doc format: custom
node types need `type` stored on the node (already free-form string —
`FLOWCHART_NODE_TYPES` becomes advisory, not a hard check; `load()` accepts
unknown types when a matching plugin is registered, else falls back to
`rounded-rect` with a warning — additive, current behavior for known types
unchanged).

## Clean-room icons

`icons.js`: `ICONS = { zoomIn: '<path .../>', ... }` — 24×24 geometric paths
authored first-party (line/arrow/rect/circle compositions), `currentColor`.
Replace every inlined Phosphor path in `panels.js`. Delete any Phosphor
attribution comment. `SECURITY-AUDIT.md`/README updated to state zero
3rd-party code (matching vd3 v2 policy). Visual diff reviewed via e2e
screenshots.

## Migrators

```js
const migrations = new Map(); // key `${from}->${to}`
export function registerMigration(from, to, fn) // fn(doc) -> doc

export function migrateDocument(json) {
  // walk version chain from json.version to FLOWCHART_DOCUMENT_VERSION within
  // the same major; returns { document, warnings } or throws on unknown major
}
```

`load(data, { migrate: true })` runs `migrateDocument` first; default
`migrate: false` keeps 1.6.1 reject behavior (tests pin both). Fixtures:
`tests/fixtures/flowchart-doc-1.4.json` added when 1.4.0 lands; 1.1/1.3
fixtures keep passing.
