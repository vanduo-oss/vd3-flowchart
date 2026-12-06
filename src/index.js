// Entry for @vanduo-oss/vd3-flowchart.
//
// The Vue 3 wrapper is the primary export; the framework-agnostic editor core
// is re-exported alongside as VdFlowchartCore. Named exports only — no default.

export { VdFlowchart } from './vue.js';
export {
  VdFlowchart as VdFlowchartCore,
  computeLayout,
  LAYOUT_MODES,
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
  registerNodeType,
  registerEdgeRoute,
  registerLayout,
  registerTool,
  registerMigration,
  migrateDocument,
} from './core.js';
