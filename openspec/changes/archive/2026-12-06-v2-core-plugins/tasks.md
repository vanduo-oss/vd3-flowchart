# Tasks: v2 core split, plugins, icons, migrators

- [x] Split core.js into src/core/* modules per design; zero test edits; all 189 unit + 12 e2e + type tests green; add module-split introspection spec (public API surface unchanged)
- [x] build.js still single-entry bundling the new module graph; assertIsolation passes; dist exports identical
- [x] Plugin API: registerNodeType/registerEdgeRoute/registerLayout/registerTool + beforeChange/afterRender/beforeExport middleware + `plugins` option (core) + Vue prop; unit tests (custom node type renders, middleware cancel, layout plugin used by toolbar select)
- [x] Built-ins migrate onto the registry; unknown-type fallback policy tested
- [x] icons.js clean-room set; replace all inlined Phosphor paths; README/SECURITY-AUDIT updated to zero-3rd-party; e2e screenshots reviewed
- [x] Migrator registry + migrateDocument + load({migrate}) ; tests: 1.1→1.3 chain still works, unknown major rejected, migrate:true path, warnings surfaced
- [x] Release task (done in 2.0.0): 1.6.1 → 2.0.0 across package.json / VD_FLOWCHART_VERSION / tests / e2e / spec pins; CHANGELOG 2.0.0 with backwards-compat section (DOM classes stable, default doc payload byte-stable with version field 1.4.0, load accepts 1.1–1.4.0)
- [x] In-repo docs: README (plugins, icons policy), SKILL.md (plugin authoring task + recipe), recipes/plugin-node.vue example
- [x] Gates: full `pnpm run release:check` green
