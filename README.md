# @vanduo-oss/vd3-flowchart

<a href="https://snyk.io/?utm_source=open-source&utm_medium=pg-ptr&utm_campaign=ref-2501-osp&utm_content=pg-cta"><img src="https://raw.githubusercontent.com/vanduo-oss/vd3-flowchart/main/assets/scanned-by-snyk.png" alt="Scanned by Snyk" width="206" height="141"></a>

[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

A Vue 3 node and edge editor with undo, layout, and a framework-agnostic core. Peer: `vue >=3.3.0`.

**Status: 2.0.0.** `VD_FLOWCHART_VERSION` is the package release. `FLOWCHART_DOCUMENT_VERSION` is `1.4.0`, the value `toJSON()` writes. Bump those independently only with a compatibility plan. Guides: [vd3.vanduo.dev](https://vd3.vanduo.dev/). Agents: [SKILL.md](./SKILL.md).

## Install

```sh
pnpm add @vanduo-oss/vd3-flowchart
```

## Import

```js
import {
  VdFlowchart,
  VD_FLOWCHART_VERSION,
  FLOWCHART_DOCUMENT_VERSION,
} from '@vanduo-oss/vd3-flowchart';
import '@vanduo-oss/vd3-flowchart/css';
```

Named exports only. `VdFlowchart` is the Vue wrapper. The editor class is `VdFlowchartCore`. `computeLayout`, `LAYOUT_MODES`, and the `FLOWCHART_*` tables ship alongside and do not import Vue. `vue` stays external. The build fails if anything other than `vue` is externalized.

Chrome uses Vanduo `--vd-*` tokens, with fallbacks. `@vanduo-oss/vd3` is not a dependency. Import `@vanduo-oss/vd3/css` or `@vanduo-oss/vd3/css/core` once when the app already uses vd3. `/css/core` is not tokens-only; token JSON is `@vanduo-oss/vd3/tokens.json`.

## Security

This repo is monitored with [Snyk](https://snyk.io/?utm_source=open-source&utm_medium=pg-ptr&utm_campaign=ref-2501-osp&utm_content=pg-cta).

- Nothing is bundled beyond the `vue` peer. The package ships **zero third-party code**: toolbar and palette icons are the first-party 24×24 `currentColor` set in `src/core/icons.js` (clean-room, no Phosphor/other icon path data).
- Hardened `.npmrc`: `ignore-scripts`, `minimum-release-age`, `save-exact`, `strict-peer-dependencies`, `trust-policy=no-downgrade`, `block-exotic-subdeps`, and an explicit `registry`.
- [MIT](./LICENSE).

## Exports

| Export                           | Contents                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@vanduo-oss/vd3-flowchart`      | `VdFlowchart`, `VdFlowchartCore`, layout, `FLOWCHART_*` (coloring, layer order, align/distribute, locking, `exportSvg`), `VD_FLOWCHART_VERSION`, `FLOWCHART_DOCUMENT_VERSION`, plugin API (`registerNodeType` / `registerEdgeRoute` / `registerLayout` / `registerTool`, `plugins` option/prop, `beforeChange` / `afterRender` / `beforeExport` middleware), migrators (`registerMigration`, `migrateDocument`, `load(data, { migrate: true })`), interop (`importMermaid` / `toMermaid` / `importDot`, `exportPng`, `print`) |
| `@vanduo-oss/vd3-flowchart/bpmn` | BPMN stencil plugin (`installBpmn`, `bpmnPlugin`, `BPMN_NODE_TYPES`) and BPMN 2.0 XML subset (`fromBpmnXml`, `toBpmnXml`) — no dependencies                                                                                                                                                                                                                                                                                                                                                                                   |
| `@vanduo-oss/vd3-flowchart/yjs`  | Optional Yjs binding (`attachYjs`, `loadYjs`); `yjs` is an optional peer loaded via dynamic `import('yjs')` only                                                                                                                                                                                                                                                                                                                                                                                                              |
| `@vanduo-oss/vd3-flowchart/css`  | Stylesheet (`dist/vd3-flowchart.css`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

## v2 features

Additive on top of 1.6.1; `toJSON()` writes document format `1.4.0` — default node/edge
payloads are unchanged and only the `version` field moved from `1.3.0` — and writes the
new optional fields (`node.parentId`, `node.ports`, `edge.points`) only when set.
`load()` accepts document versions 1.1 through 1.4.0:

- **Ports v2** — node-type port lists with `label` / `maxConnections` and per-node
  `node.ports` overrides; multiplicity is enforced in `addEdge` / `updateEdge`
  (rejected connections emit `connect` with `{ error: 'port-full', edge: null }`),
  and a `canConnect(from, to)` option can veto any pair. Default four side ports
  are unchanged.
- **Edge waypoints** — `edge.points` renders draggable handles on a selected edge
  and every route (`curve`, `straight`, `orthogonal`, `step`, `bus`) passes
  through them. Double-click a segment of a waypoint edge to insert a point;
  Alt-drag a handle to delete it.
- **Routing** — orthogonal routes avoid all node rects (padded), plus built-in
  `'step'` and `'bus'` routes in `FLOWCHART_EDGE_ROUTES`; optional `autoJunction`
  inserts a junction node where a new edge crosses an existing one.
- **Containers / swimlanes** — `node.parentId` renders the parent as a lane behind
  its children (header label, auto-grow, collapse, lock with drag clamping), and
  `layout('lane')` stacks lanes vertically.
- **Interop** — `importMermaid` / `toMermaid` (graph LR/TD/BT/RL subset, subgraphs
  → containers), `importDot` subset, system clipboard under the
  `application/vnd.vd3-flowchart+json` MIME with the internal clipboard as
  fallback, `exportPng()` via canvas, and `print()`.
- **Collaboration** — `attachProvider({ applyRemote, broadcast, onPresence })`
  applies remote documents silently (no history entry) and renders presence
  cursors in the overlay layer; `./yjs` binds a Y.Doc via dynamic import.
- **UX** — `snapToGrid`, `gridLines` (`none`/`minor`/`major`), `zoomToSelection()`,
  `find(text)` with highlights, `markHistory(label)`, `theme` (`light`/`dark`/`auto`
  via `data-theme`), and `labels` for i18n. All are core options and Vue props.

See [recipes/ports-waypoints.vue](recipes/ports-waypoints.vue),
[recipes/mermaid-import.vue](recipes/mermaid-import.vue),
[recipes/bpmn.vue](recipes/bpmn.vue), and
[recipes/collab-provider.vue](recipes/collab-provider.vue).

## Plugins, middleware, and migrators

The editor core is extensible through registries; the built-in node types,
edge routes, layouts, and the arrow tool register through the same API:

```js
import {
  VdFlowchartCore,
  registerNodeType,
  registerEdgeRoute,
  registerLayout,
  registerTool,
  registerMigration,
  migrateDocument,
} from '@vanduo-oss/vd3-flowchart';

registerNodeType({
  type: 'hex',
  defaultSize: { width: 160, height: 100, text: 'Hex' },
  shape: (node) => ({
    tag: 'polygon',
    attrs: {
      points: `${node.width / 2},0 ${node.width},${node.height / 2} ${node.width / 2},${node.height} 0,${node.height / 2}`,
    },
  }),
  ports: ['top', 'bottom'], // connectable handles
});
registerEdgeRoute('step', (from, to) => [from.point, { x: to.point.x, y: from.point.y }, to.point]);
registerLayout('force', (doc) => new Map(doc.nodes.map((n) => [n.id, { x: 0, y: 0 }])));
registerTool('stamp', { label: 'Stamp', onActivate: (editor) => editor.deselect() });

// Install per editor (or pass the `plugins` prop to <VdFlowchart>):
const plugin = { name: 'hex', install: (editor, api) => api.registerNodeType({/* ... */}) };
const editor = new VdFlowchartCore({ element: '#app', plugins: [plugin] });

// Middleware: return false from beforeChange to cancel a mutation.
editor.on('beforeChange', ({ reason }) => reason !== 'node:remove' || undefined);
editor.on('afterRender', () => {
  /* scene re-rendered */
});
editor.on('beforeExport', (svgRoot) => svgRoot.setAttribute('data-brand', 'acme'));
```

Custom node types are stored on the node (`type` is a free-form string) and
load normally. Unknown types with no matching plugin fall back to
`rounded-rect` and are reported in `editor.loadWarnings` on `load()`.
See [recipes/plugin-node.vue](recipes/plugin-node.vue) for a complete example.

Document migrators upgrade saved JSON within the same major version. The
`1.3.0` → `1.4.0` step ships built-in (identity plus the version field — the
1.4.0 fields are optional and additive); register your own steps for other
transitions:

```js
registerMigration('1.4.0', '1.5.0', (doc) => ({ ...doc, version: '1.5.0' }));
const { document, warnings } = migrateDocument(json); // never mutates the input
editor.load(data, { migrate: true }); // runs the chain; unknown majors still throw first
```

Default `load()` behavior is unchanged (`migrate: false` rejects unsupported
versions before touching current work; `load()` accepts 1.1–1.4.0), and
`toJSON()` writes document version `1.4.0` — default payloads byte-stable
against 1.3.0 except the `version` field.

## Performance

Large graphs stay interactive through render-only viewport culling and batched
renders; every read API (`toJSON()`, graph outline, minimap, keyboard, export)
always sees the full graph:

- **Viewport culling (render-only)** — nodes outside the padded viewport
  (`CULL_PADDING = 64` screen px) are skipped by the SVG renderer via a uniform
  grid spatial index; an edge renders when either endpoint is visible or its
  bounding box (incl. waypoints) intersects the viewport. The index rebuilds
  only on structural changes; culling re-runs per viewport change.
  `exportSvg({ scope: 'viewport' })` crops the exported viewBox to the current
  viewport; the default `scope: 'all'` always exports the full graph.
- **rAF-batched renders** — mutations schedule one merged render per animation
  frame (`scheduleRender`), with a synchronous fallback where no real frame loop
  exists (jsdom/SSR). Hidden-node and outgoing-edge lookups are cached per
  mutation epoch, and drag / waypoint / resize / connect frames update only the
  affected elements in place.
- **Off-main-thread layout** — pass `layoutInWorker: true` (or a worker URL) and
  `layoutAsync(mode)` runs `tree` / `radial` / `grid` / `lane` layout in
  `dist/layout-worker.js` (a single documented IIFE build entry) with automatic
  fallback to the synchronous `layout()` / `computeLayout`.

Measured on Apple M4 + Chromium (5-trial medians, `tests/e2e/perf.spec.ts`
budgets in parentheses), 1k / 5k / 10k nodes: initial render+layout 30 / 144 /
282 ms (900 / 1600 / 2500), label-edit commit 18 / 18 / 28 ms (60 / 90 / 120),
pan frame 16.7 ms at every size (33), undo 4 / 16 / 48 ms (80 / 120 / 150).
Gzip budgets are enforced by `scripts/check-size.mjs` in `pnpm release:check`
(main entry ≤ 88 KiB, css ≤ 60 KiB, worker ≤ 12 KiB).

## Development

Node 26 LTS (`nvm use` from `.nvmrc`) and pnpm >= 10. `engines.node` `>=20.19.0` is the consumer floor. `pnpm release:check` is the pre-publish gate. `pnpm test:types` and `pnpm test:e2e` need `pnpm build` first. See [CONTRIBUTING.md](./CONTRIBUTING.md).

## Documentation

- [vd3.vanduo.dev](https://vd3.vanduo.dev/)
- [SKILL.md](./SKILL.md)
- [CHANGELOG.md](./CHANGELOG.md)
- [CONTRIBUTING.md](./CONTRIBUTING.md)

## License

[MIT](./LICENSE) © Vanduo
