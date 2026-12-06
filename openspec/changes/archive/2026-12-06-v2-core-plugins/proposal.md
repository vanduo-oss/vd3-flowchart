# Proposal: v2 core split, plugin API, clean-room icons, document migrators, 2.0.0 mechanics

## Why

1.6.1 works (189 unit + 12 e2e + type tests green) but the audit found structural
ceilings: (1) `src/core.js` is a single 7,396-line class — merge/review risk;
(2) zero extensibility — 7 hardcoded node shapes, 4 fixed ports, 3 layouts, no
hooks; (3) the toolbar inlines Phosphor icon paths while `@vanduo-oss/vd3` v2.0.0
went zero-3rd-party-licenses — two org policies; (4) the document format
hard-rejects any future version (`load()` throws on `1.4.0`), so adding optional
fields in v2 needs a migrator registry first.

## What changes

1. **Split `core.js` into `src/core/` modules** — pure refactor, zero behavior
   change: `model.js` (document normalize/serialize/load), `history.js`,
   `selection.js`, `viewport.js`, `edges.js` (paths/markers/routing),
   `nodes.js` (shapes/ports/handles), `render.js` (scene layers),
   `interactions.js` (pointer/keyboard/drag/marquee), `panels.js`
   (toolbar/inspector/palette/outline/minimap/shortcuts), `export.js`,
   `icons.js`. `core.js` becomes a thin `VdFlowchart` class composing them.
   **Invariant:** class name, every public method, every event, every
   `vd-flowchart-*` DOM class, and the 1.3.0 serialization stay identical —
   vd3-docs pokes internal classes (`.vd-flowchart-shell`,
   `.vd-flowchart-palette`), so DOM stability is contractual. The existing
   189 unit + 12 e2e tests are the refactor proof.
2. **Plugin API:** `registerNodeType({ type, shape, ports, defaultSize,
   resizable, textEditable })`, `registerEdgeRoute(name, pathFn)`,
   `registerLayout(mode, fn)`, `registerTool(name, def)`, middleware
   `editor.on('beforeChange' | 'afterRender' | 'beforeExport', fn)`, and a
   `plugins: []` option on core + a Vue prop. Built-ins register through the
   same API.
3. **Clean-room icons:** replace inlined Phosphor paths in toolbar/palette with
   first-party 24×24 geometric SVGs (`currentColor`) in `icons.js`, matching
   vd3 core's `BUILTIN_ICONS` policy. Org-wide zero-3rd-party-license
   consistency; visual change limited to toolbar/palette glyphs.
4. **Document migrators:** exported `registerMigration(from, to, fn)` +
   `migrateDocument(json) → { document, warnings }`; `load(data, { migrate: true })`
   auto-runs registered migrators within the same major version. Unknown
   majors still rejected before mutation. `FLOWCHART_DOCUMENT_VERSION` stays
   `'1.3.0'` until the features change adds optional fields (then → `'1.4.0'`
   with a registered 1.3.0→1.4.0 migrator and fixtures).
5. **Version bump mechanics** for 2.0.0: `package.json`, `VD_FLOWCHART_VERSION`,
   pins in tests/e2e/specs move together.

## Semver impact

**Major 1.6.1 → 2.0.0, additive only.** All exports, methods, props, emits,
DOM classes, CSS classes, and document behavior unchanged. The only visible
delta: toolbar icon glyphs (clean-room set). `load()` keeps accepting 1.1+ docs;
default `toJSON()` output stays byte-stable at 1.3.0.

## Non-goals

- No new runtime deps; `vue >=3.3.0` stays the only peer; optional peers (yjs,
  elkjs) only via dynamic import in subpath plugins, never bundled.
- No behavior change in any 1.6.1 interaction.
- vd3-docs site untouched (separate docs phase); in-repo docs updated.
- BPMN/containers/waypoints/ports-v2 are the features change; perf is the
  performance change.
