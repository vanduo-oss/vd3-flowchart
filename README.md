# @vanduo-oss/vd3-flowchart

<a href="https://snyk.io/?utm_source=open-source&utm_medium=pg-ptr&utm_campaign=ref-2501-osp&utm_content=pg-cta"><img src="https://raw.githubusercontent.com/vanduo-oss/vd3-flowchart/main/assets/scanned-by-snyk.png" alt="Scanned by Snyk" width="206" height="141"></a>

[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

A Vue 3 node and edge editor with undo, layout, and a framework-agnostic core. Peer: `vue >=3.3.0`.

**Status: 1.6.1.** `VD_FLOWCHART_VERSION` is the package release. `FLOWCHART_DOCUMENT_VERSION` is `1.3.0`, the value `toJSON()` writes. Bump those independently only with a compatibility plan. Guides: [vd3.vanduo.dev](https://vd3.vanduo.dev/). Agents: [SKILL.md](./SKILL.md).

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

| Export | Contents |
| --- | --- |
| `@vanduo-oss/vd3-flowchart` | `VdFlowchart`, `VdFlowchartCore`, layout, `FLOWCHART_*` (coloring, layer order, align/distribute, locking, `exportSvg`), `VD_FLOWCHART_VERSION`, `FLOWCHART_DOCUMENT_VERSION`, plugin API (`registerNodeType` / `registerEdgeRoute` / `registerLayout` / `registerTool`, `plugins` option/prop, `beforeChange` / `afterRender` / `beforeExport` middleware), migrators (`registerMigration`, `migrateDocument`, `load(data, { migrate: true })`) |
| `@vanduo-oss/vd3-flowchart/css` | Stylesheet (`dist/vd3-flowchart.css`) |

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
    attrs: { points: `${node.width / 2},0 ${node.width},${node.height / 2} ${node.width / 2},${node.height} 0,${node.height / 2}` },
  }),
  ports: ['top', 'bottom'], // connectable handles
});
registerEdgeRoute('step', (from, to) => [from.point, { x: to.point.x, y: from.point.y }, to.point]);
registerLayout('force', (doc) => new Map(doc.nodes.map((n) => [n.id, { x: 0, y: 0 }])));
registerTool('stamp', { label: 'Stamp', onActivate: (editor) => editor.deselect() });

// Install per editor (or pass the `plugins` prop to <VdFlowchart>):
const plugin = { name: 'hex', install: (editor, api) => api.registerNodeType({ /* ... */ }) };
const editor = new VdFlowchartCore({ element: '#app', plugins: [plugin] });

// Middleware: return false from beforeChange to cancel a mutation.
editor.on('beforeChange', ({ reason }) => reason !== 'node:remove' || undefined);
editor.on('afterRender', () => { /* scene re-rendered */ });
editor.on('beforeExport', (svgRoot) => svgRoot.setAttribute('data-brand', 'acme'));
```

Custom node types are stored on the node (`type` is a free-form string) and
load normally. Unknown types with no matching plugin fall back to
`rounded-rect` and are reported in `editor.loadWarnings` on `load()`.
See [recipes/plugin-node.vue](recipes/plugin-node.vue) for a complete example.

Document migrators upgrade saved JSON within the same major version:

```js
registerMigration('1.3.0', '1.4.0', (doc) => ({ ...doc, version: '1.4.0' }));
const { document, warnings } = migrateDocument(json); // never mutates the input
editor.load(data, { migrate: true }); // runs the chain; unknown majors still throw first
```

Default `load()` behavior is unchanged (`migrate: false` rejects unsupported
versions before touching current work), and `toJSON()` still writes document
version `1.3.0` byte-stably.

## Development

Node 26 LTS (`nvm use` from `.nvmrc`) and pnpm >= 10. `engines.node` `>=20.19.0` is the consumer floor. `pnpm release:check` is the pre-publish gate. `pnpm test:types` and `pnpm test:e2e` need `pnpm build` first. See [CONTRIBUTING.md](./CONTRIBUTING.md).

## Documentation

- [vd3.vanduo.dev](https://vd3.vanduo.dev/)
- [SKILL.md](./SKILL.md)
- [CHANGELOG.md](./CHANGELOG.md)
- [CONTRIBUTING.md](./CONTRIBUTING.md)

## License

[MIT](./LICENSE) © Vanduo
