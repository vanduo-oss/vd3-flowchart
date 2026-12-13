> ⚠️ **Maintenance ending 2027-01-31.** vanduo-oss cannot continue maintaining this project due to lack of time resources. Critical/security fixes only until the final release (2027-01-15 freeze); the repository will be archived on **2027-01-31**. There is no replacement or migration path. See the [pinned announcement issue](https://github.com/vanduo-oss/vd3-flowchart/issues/20) for details and takeover options.

<p align="center">
  <img src="https://raw.githubusercontent.com/vanduo-oss/vd3/main/assets/vd3-ui-lockup-dark.svg" alt="VD3 UI" width="360">
</p>

# @vanduo-oss/vd3-flowchart

<a href="https://snyk.io/?utm_source=open-source&utm_medium=pg-ptr&utm_campaign=ref-2501-osp&utm_content=pg-cta"><img src="https://raw.githubusercontent.com/vanduo-oss/vd3-flowchart/main/assets/scanned-by-snyk.png" alt="Scanned by Snyk" width="206" height="141"></a>

[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

Vue 3 node-and-edge flowchart editor with undo, layout, and a framework-agnostic core. Sole peer: `vue >=3.3.0` (`yjs >=13.6.0` optional).

**Status: 2.0.0.** `VD_FLOWCHART_VERSION` is `2.0.0`; `FLOWCHART_DOCUMENT_VERSION` is `1.4.0` (`toJSON()` output; `load()` accepts `1.1`–`1.4.0`). Long guides live at [vd3.vanduo.dev](https://vd3.vanduo.dev/). Agents use [SKILL.md](./SKILL.md). Release notes are in [CHANGELOG.md](./CHANGELOG.md).

## Install

```sh
pnpm add @vanduo-oss/vd3-flowchart
```

## Usage

Named exports only. `VdFlowchart` is the Vue wrapper; `VdFlowchartCore`, `computeLayout`, and the `FLOWCHART_*` tables work without Vue. `vue` stays externalized.

```ts
import {
  VdFlowchart,
  VD_FLOWCHART_VERSION,
  FLOWCHART_DOCUMENT_VERSION,
} from '@vanduo-oss/vd3-flowchart';
import '@vanduo-oss/vd3-flowchart/css';
```

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { VdFlowchart } from '@vanduo-oss/vd3-flowchart';
import '@vanduo-oss/vd3-flowchart/css';

const doc = ref({ version: '1.4.0', nodes: [], edges: [] });
</script>

<template>
  <VdFlowchart v-model="doc" theme="auto" grid-lines="major" />
</template>
```

Chrome reads Vanduo `--vd-*` custom properties with built-in fallbacks (`@vanduo-oss/vd3` is not required; import `@vanduo-oss/vd3/css` once if your app already uses it).

## v2 features, plugins, and performance

- **v2 editor & interop** — typed `node.ports` with multiplicity and `canConnect`, draggable `edge.points` waypoints, obstacle-avoiding orthogonal/`step`/`bus` routes, `autoJunction`, and `node.parentId` containers/swimlanes (`layout('lane')`).
- **Import, export & collab** — `importMermaid` / `toMermaid` / `importDot`, `exportPng()`, `print()`, clipboard MIME `application/vnd.vd3-flowchart+json`, `attachProvider` + `./yjs`, `snapToGrid`, `gridLines`, `find()`, `zoomToSelection()`, `markHistory()`, `theme`, and `labels`.
- **Plugins & middleware** — extensible via `registerNodeType`, `registerEdgeRoute`, `registerLayout`, `registerTool`, per-instance `plugins`, and `beforeChange` / `afterRender` / `beforeExport` hooks.
- **Document migrators** — `registerMigration`, `migrateDocument`, and `load(data, { migrate: true })` upgrade saved documents cleanly (`1.3.0` → `1.4.0` built-in).
- **Performance** — render-only viewport culling (`CULL_PADDING = 64`), `requestAnimationFrame`-batched updates (`scheduleRender`), and optional worker layout (`layoutInWorker` / `layoutAsync` via `dist/layout-worker.js`). Tested up to 10k nodes (initial 282 ms, pan 16.7 ms/frame) under strict gzip budgets (`scripts/check-size.mjs`).

Full API signatures, examples, and specs live in [SKILL.md](./SKILL.md), [recipes/](./recipes), and [openspec/](./openspec).

## Security

This repo is monitored with [Snyk](https://snyk.io/?utm_source=open-source&utm_medium=pg-ptr&utm_campaign=ref-2501-osp&utm_content=pg-cta).

- Zero bundled third-party code beyond the `vue` peer; toolbar and palette icons are clean-room first-party 24×24 SVGs in `src/core/icons.js`.
- Hardened `.npmrc`: `ignore-scripts`, `minimum-release-age`, `save-exact`, `strict-peer-dependencies`, `trust-policy=no-downgrade`, `block-exotic-subdeps`, and an explicit `registry`.
- [MIT](./LICENSE) — 100% first-party code and assets.

## Exports

| Export | Contents |
| --- | --- |
| `@vanduo-oss/vd3-flowchart` | `VdFlowchart`, `VdFlowchartCore`, layout, `FLOWCHART_*`, version constants, plugin/middleware/migrator APIs, Mermaid/DOT/PNG/print interop |
| `@vanduo-oss/vd3-flowchart/bpmn` | BPMN stencil plugin (`installBpmn`, `bpmnPlugin`, `BPMN_NODE_TYPES`) and XML subset (`fromBpmnXml`, `toBpmnXml`) |
| `@vanduo-oss/vd3-flowchart/yjs` | Optional Yjs binding (`attachYjs`, `loadYjs`) loaded via dynamic `import('yjs')` |
| `@vanduo-oss/vd3-flowchart/css` | Stylesheet (`dist/vd3-flowchart.css`) |

## Development

Node 26 LTS (`nvm use` from `.nvmrc`) and pnpm `>=10` (`engines.node` `>=20.19.0` is the consumer floor). Run `pnpm build` before `pnpm test:types` or `pnpm test:e2e`, and `pnpm release:check` as the pre-publish gate. See [CONTRIBUTING.md](./CONTRIBUTING.md).

## Documentation

- [vd3.vanduo.dev](https://vd3.vanduo.dev/)
- [SKILL.md](./SKILL.md) — API & agent reference
- [recipes/](./recipes) — runnable Vue examples (`editor`, `ports-waypoints`, `mermaid-import`, `bpmn`, `collab-provider`, `plugin-node`)
- [openspec/](./openspec) — specs & architecture notes
- [CHANGELOG.md](./CHANGELOG.md)
- [CONTRIBUTING.md](./CONTRIBUTING.md)

## License

[MIT](./LICENSE) © Vanduo
