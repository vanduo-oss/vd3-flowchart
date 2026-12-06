// Framework-agnostic flowchart editor core — thin entry that re-exports the
// module graph under ./core/ (see src/core/index.js for the composition root).
// The public surface is unchanged by the split: same class, same constants.

export { computeLayout, LAYOUT_MODES } from './layout.js';
export {
  VdFlowchart,
  MAX_EDGES,
  MAX_NODES,
  VD_FLOWCHART_VERSION,
  FLOWCHART_DOCUMENT_VERSION,
  FLOWCHART_NODE_TYPES,
  FLOWCHART_PORTS,
  FLOWCHART_EDGE_MARKERS,
  FLOWCHART_EDGE_ROUTES,
  FLOWCHART_EDGE_STROKE_STYLES,
  FLOWCHART_COLOR_PRESETS,
  FLOWCHART_NODE_ALIGNMENTS,
  FLOWCHART_DISTRIBUTE_AXES,
  FLOWCHART_KEYBOARD_SHORTCUTS,
  FLOWCHART_GRID_LINES,
  FLOWCHART_THEMES,
  FLOWCHART_CLIPBOARD_MIME,
  FLOWCHART_DEFAULT_LABELS,
  parseMermaid,
  toMermaid,
  parseDot,
  migrateDocument,
  registerEdgeRoute,
  registerLayout,
  registerMigration,
  registerNodeType,
  registerTool,
} from './core/index.js';
