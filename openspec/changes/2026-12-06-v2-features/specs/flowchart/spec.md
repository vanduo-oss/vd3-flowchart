# Delta for flowchart (v2 features)

## ADDED Requirements

### Requirement: document format stays 1.3.0; v2 fields are additive under it

Decision recorded in this change: `FLOWCHART_DOCUMENT_VERSION` REMAINS
`'1.3.0'` — the 1.3.0 → 1.4.0 bump, the versioned 1.4.0 fixture, and the spec
pins that reject `"version": "1.4.0"` on load all belong to the deferred
release task. The new optional fields (`node.parentId`, `node.ports`,
`edge.points`) SHALL be accepted by `load()` and written by `toJSON()` only
when non-default, so default documents serialize byte-identically to 1.3.0.
`load()` SHALL accept 1.1 through 1.3.0.

#### Scenario: default document round-trips unchanged

- **GIVEN** a 1.6.1-era default document
- **WHEN** it is loaded and `toJSON()` is called under this change
- **THEN** the output equals the 1.3.0 serialization byte-for-byte

#### Scenario: extended fields round-trip under 1.3.0

- **GIVEN** a 1.3.0 document that sets `node.parentId`, `node.ports`, or `edge.points`
  (fixture `tests/fixtures/flowchart-doc-1.3-extended.json`)
- **WHEN** it is loaded and `toJSON()` is called
- **THEN** `version` stays `'1.3.0'` and the fields survive the round-trip;
  a document without them serializes without the fields

### Requirement: ports v2 with multiplicity

Node types SHALL declare port lists; documents MAY override per node via
`node.ports`. `addEdge`/`updateEdge` SHALL enforce `maxConnections` per port.
Without custom ports, the four side ports SHALL behave exactly as in 1.6.1.

#### Scenario: full port rejects a second edge

- **GIVEN** a node type whose port has `maxConnections: 1` and one existing edge
- **WHEN** a second edge targets the same port
- **THEN** the edge is rejected and the `connect` event carries an error

### Requirement: draggable edge waypoints

`edge.points` SHALL render as draggable handles when the edge is selected;
dragging updates the point, double-click inserts, alt-drag deletes. All route
styles SHALL pass through waypoints. Points serialize rounded to 2 decimals.

#### Scenario: waypoint drag reroutes the edge

- **GIVEN** a selected edge with two points
- **WHEN** one point is dragged 100 units right
- **THEN** the path bends through the new position and `toJSON()` persists it

### Requirement: obstacle-aware routing and new route styles

Orthogonal routing SHALL avoid all node rects, not only the endpoints.
`FLOWCHART_EDGE_ROUTES` SHALL additionally include `'step'` and `'bus'`.

#### Scenario: orthogonal edge never crosses a third node

- **GIVEN** nodes A → C with node B between them
- **WHEN** the edge renders with route `orthogonal`
- **THEN** no segment of the edge intersects B's rect

### Requirement: containers and swimlanes

`node.parentId` SHALL render the parent as a lane behind its children,
auto-sized to the children bbox plus padding, with header label, collapse, and
lock support. Child drags SHALL be clamped inside the parent.

#### Scenario: moving a child grows the parent

- **GIVEN** a container with one child
- **WHEN** the child is dragged beyond the parent's current edge
- **THEN** the parent rect grows to contain the child plus padding

### Requirement: mermaid and DOT import, mermaid export

`importMermaid(text)` SHALL parse the `graph LR/TD/BT/RL` subset (nodes,
labeled edges, subgraphs as containers) and `importDot(text)` a DOT subset;
`toMermaid()` SHALL emit that subset. Parse errors SHALL throw with a line
number before any document mutation.

#### Scenario: mermaid import builds a document

- **GIVEN** `graph LR; A[Start] --> B{Decision}; B -->|yes| C[End]`
- **WHEN** `importMermaid` runs
- **THEN** the document has 3 nodes and 2 edges with labels `yes` and empty

### Requirement: system clipboard integration

Copy/paste SHALL use `navigator.clipboard` with MIME
`application/vnd.vd3-flowchart+json` when available, falling back to the
internal in-memory clipboard (1.6.1 behavior) otherwise and in readonly mode.

#### Scenario: paste accepts the custom MIME

- **GIVEN** a copied selection on the system clipboard
- **WHEN** `pasteClipboard()` runs in a fresh page
- **THEN** the nodes paste with remapped ids

### Requirement: PNG export and print

`exportPng({ scale, background })` SHALL resolve a PNG data URL from
`exportSvg()` via canvas; `print()` SHALL open a print window with the SVG and
`@media print` styles.

#### Scenario: exported PNG is not blank

- **GIVEN** a rendered diagram in a browser
- **WHEN** `await exportPng()` resolves
- **THEN** the decoded image contains the node fills

### Requirement: BPMN stencil subpath

The `./bpmn` subpath export SHALL register BPMN task/gateway/event/pool shapes
via `registerNodeType` and provide BPMN XML import/export for the common subset,
with no new runtime dependencies.

#### Scenario: BPMN task renders as a rounded rect with a corner glyph

- **GIVEN** `import { installBpmn } from '@vanduo-oss/vd3-flowchart/bpmn'` applied
- **WHEN** a doc with a `bpmn:task` node loads
- **THEN** the node renders the BPMN task shape and is connectable

### Requirement: collaboration provider seam

`attachProvider({ applyRemote, broadcast, onPresence })` SHALL wire remote
documents through `load()` and render presence cursors in the overlay layer.
The optional `./yjs` subpath SHALL bind a Y.Doc via dynamic import only.

#### Scenario: remote change applies silently

- **GIVEN** an attached provider
- **WHEN** `provider.applyRemote(doc)` is invoked with a valid document
- **THEN** the editor shows the remote document without adding a history entry
