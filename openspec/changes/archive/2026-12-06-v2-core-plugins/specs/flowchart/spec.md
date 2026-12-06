# Delta for flowchart (v2 core split, plugins, icons, migrators)

## ADDED Requirements

### Requirement: public surface is invariant under the module split

Splitting `src/core.js` into modules SHALL NOT change the `VdFlowchart` class
name, any public method name, any event name, any `vd-flowchart-*` DOM class,
or the document serialization. An introspection test SHALL pin the method and
event lists.

#### Scenario: all 1.6.1 tests pass unedited

- **GIVEN** the module split applied
- **WHEN** the full vitest and e2e suites run without test edits
- **THEN** all tests pass and DOM class names are unchanged

### Requirement: plugin registration API

The core SHALL provide `registerNodeType`, `registerEdgeRoute`,
`registerLayout`, `registerTool`, middleware via
`editor.on('beforeChange' | 'afterRender' | 'beforeExport', fn)`, and a
`plugins` array option on both the core constructor and the `VdFlowchart`
component. Built-ins SHALL register through the same API.

#### Scenario: a custom node type renders

- **GIVEN** `registerNodeType({ type: 'hex', shape, ports, defaultSize })`
- **WHEN** a document with a `hex` node loads
- **THEN** the node renders with the custom shape and connectable ports

#### Scenario: beforeChange can cancel a mutation

- **GIVEN** a `beforeChange` listener returning `false` for reason `node:remove`
- **WHEN** `removeNode()` is called
- **THEN** the node is not removed and no `change` event fires

### Requirement: clean-room toolbar icons

All toolbar/palette icons SHALL be first-party 24×24 `currentColor` SVGs from
`src/core/icons.js`; no third-party icon path data SHALL remain in the package.

#### Scenario: dist contains no Phosphor path data

- **GIVEN** the built dist
- **WHEN** it is scanned for known Phosphor path signatures
- **THEN** none are found

### Requirement: document migrator registry

The core SHALL export `registerMigration(from, to, fn)` and
`migrateDocument(json)` returning `{ document, warnings }`.
`load(data, { migrate: true })` SHALL run the registered migration chain within
the same major version; unknown majors SHALL still be rejected before any
mutation. Default `migrate: false` SHALL keep the 1.6.1 reject behavior.

#### Scenario: 1.3.0 document loads with migrate on

- **GIVEN** a 1.3.0 document and `FLOWCHART_DOCUMENT_VERSION` of a later 1.x
- **WHEN** `load(doc, { migrate: true })` runs
- **THEN** the document loads and a future `2.x` document is still rejected
