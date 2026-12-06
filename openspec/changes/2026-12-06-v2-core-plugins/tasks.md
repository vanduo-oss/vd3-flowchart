# Tasks: v2 core split, plugins, icons, migrators

- [ ] Split core.js into src/core/* modules per design; zero test edits; all 189 unit + 12 e2e + type tests green; add module-split introspection spec (public API surface unchanged)
- [ ] build.js still single-entry bundling the new module graph; assertIsolation passes; dist exports identical
- [ ] Plugin API: registerNodeType/registerEdgeRoute/registerLayout/registerTool + beforeChange/afterRender/beforeExport middleware + `plugins` option (core) + Vue prop; unit tests (custom node type renders, middleware cancel, layout plugin used by toolbar select)
- [ ] Built-ins migrate onto the registry; unknown-type fallback policy tested
- [ ] icons.js clean-room set; replace all inlined Phosphor paths; README/SECURITY-AUDIT updated to zero-3rd-party; e2e screenshots reviewed
- [ ] Migrator registry + migrateDocument + load({migrate}) ; tests: 1.1→1.3 chain still works, unknown major rejected, migrate:true path, warnings surfaced
- [ ] Release task: 1.6.1 → 2.0.0 across package.json / VD_FLOWCHART_VERSION / tests / e2e / spec pins; CHANGELOG 2.0.0 with backwards-compat section (DOM classes stable, doc 1.3.0 byte-stable, load accepts 1.1+)
- [ ] In-repo docs: README (plugins, icons policy), SKILL.md (plugin authoring task + recipe), recipes/plugin-node.vue example
- [ ] Gates: full `pnpm run release:check` green
