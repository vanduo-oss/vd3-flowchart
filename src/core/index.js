// Editor composition root: the VdFlowchart class with its constructor, plus the
// mixin appliers that attach every method from the core modules. Dependency
// direction (no cycles): model <- history/selection/viewport <- nodes <- edges
// <- render <- interactions <- panels <- index; icons is a leaf used by panels.

import { computeLayout, LAYOUT_MODES } from '../layout.js';
import {
  DEFAULT_GRID_SIZE,
  DEFAULT_MAX_NODE_SIZE,
  DEFAULT_MAX_SCALE,
  DEFAULT_MIN_NODE_SIZE,
  DEFAULT_MIN_SCALE,
  FLOWCHART_COLOR_PRESETS,
  FLOWCHART_DISTRIBUTE_AXES,
  FLOWCHART_DOCUMENT_VERSION,
  FLOWCHART_EDGE_MARKERS,
  FLOWCHART_EDGE_ROUTES,
  FLOWCHART_EDGE_STROKE_STYLES,
  FLOWCHART_KEYBOARD_SHORTCUTS,
  FLOWCHART_NODE_ALIGNMENTS,
  FLOWCHART_NODE_TYPES,
  FLOWCHART_PORTS,
  MAX_EDGES,
  MAX_NODES,
  VD_FLOWCHART_VERSION,
  clamp,
  installPlugins,
  migrateDocument,
  nextId,
  normalizeBoundPair,
  normalizeDocument,
  normalizeKeyboardShortcuts,
  registerEdgeRoute,
  registerLayout,
  registerMigration,
  registerNodeType,
  registerTool,
  resolveElement,
  toFiniteNumber,
  applyModelMethods,
} from './model.js';
import { applyHistoryMethods } from './history.js';
import { applySelectionMethods } from './selection.js';
import { applyViewportMethods } from './viewport.js';
import { applyNodesMethods } from './nodes.js';
import { applyEdgesMethods } from './edges.js';
import { applyRenderMethods } from './render.js';
import { applyInteractionsMethods } from './interactions.js';
import { applyPanelsMethods } from './panels.js';
import { applyExportMethods } from './export.js';

export class VdFlowchart {
  constructor(options = {}) {
    this.element = resolveElement(options.element || options.target);
    this.readonly = Boolean(options.readonly);
    this.gridSize = clamp(toFiniteNumber(options.gridSize, DEFAULT_GRID_SIZE), 12, 64);
    const scaleBounds = normalizeBoundPair(
      options.minScale,
      options.maxScale,
      DEFAULT_MIN_SCALE,
      DEFAULT_MAX_SCALE,
    );
    const sizeBounds = normalizeBoundPair(
      options.minNodeSize,
      options.maxNodeSize,
      DEFAULT_MIN_NODE_SIZE,
      DEFAULT_MAX_NODE_SIZE,
    );
    this.minScale = scaleBounds.min;
    this.maxScale = scaleBounds.max;
    this.minNodeSize = sizeBounds.min;
    this.maxNodeSize = sizeBounds.max;
    this.documentData = normalizeDocument(options.data || {}, { scaleBounds, sizeBounds });
    this.listeners = {};
    this.selection = null;
    this.selectedNodeIds = new Set();
    this.interaction = null;
    this.activeTool = null;
    this.layoutMode = 'tree';
    this.paletteSerial = 0;
    this.destroyed = false;
    this.lastNodePointer = null;
    this.reconnectEdgeId = null;
    this.edgeCycleAnchor = null;
    this.clipboard = null;
    this.gridPatternId = nextId('flowchart-grid');
    this.markerIds = new Map();
    this.textEditor = null;

    this.historyEnabled = options.history !== false;
    this.historyLimit = Math.max(1, Math.floor(toFiniteNumber(options.historyLimit, 100)));
    this.history = [];
    this.historyIndex = -1;
    this.isApplyingHistory = false;
    this.historyBatchDepth = 0;
    this.historyBatchDirty = false;
    this.coalesceInsertedText = false;
    this.keyboardShortcuts = normalizeKeyboardShortcuts(options.keyboardShortcuts);
    this.snapGuides = options.snapGuides !== false;
    this.minimapEnabled = options.minimap !== false;
    this.autoLayout = Boolean(options.autoLayout);
    this.minimapFrame = 0;
    this.minimapDrag = null;
    this.shortcutsHelpOpen = false;
    this.colorPopoverOpen = false;
    this.autoFit = Boolean(options.autoFit);
    this.readyEmitted = false;
    this.resizeObserver = null;
    this.installedPlugins = new Set();
    this.loadWarnings = [];

    this.handleToolbarClick = this.handleToolbarClick.bind(this);
    this.handleArrangeChange = this.handleArrangeChange.bind(this);
    this.handlePaletteClick = this.handlePaletteClick.bind(this);
    this.handlePointerDown = this.handlePointerDown.bind(this);
    this.handlePointerMove = this.handlePointerMove.bind(this);
    this.handlePointerUp = this.handlePointerUp.bind(this);
    this.handleClick = this.handleClick.bind(this);
    this.handleDoubleClick = this.handleDoubleClick.bind(this);
    this.handleWheel = this.handleWheel.bind(this);
    this.handleCanvasBlur = this.handleCanvasBlur.bind(this);
    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleSelectionFieldInput = this.handleSelectionFieldInput.bind(this);
    this.handleSelectionFieldChange = this.handleSelectionFieldChange.bind(this);
    this.handleSelectionActionClick = this.handleSelectionActionClick.bind(this);
    this.handleJsonActionClick = this.handleJsonActionClick.bind(this);
    this.handleResize = this.handleResize.bind(this);
    this.handleOutsidePointerDown = this.handleOutsidePointerDown.bind(this);

    installPlugins(this, options.plugins);

    this.buildShell();
    this.bindEvents();
    this.render();
    this.seedHistory();
    this.updateHistoryButtons();
    this.scheduleReady();
  }
}

applyModelMethods(VdFlowchart.prototype);
applyHistoryMethods(VdFlowchart.prototype);
applySelectionMethods(VdFlowchart.prototype);
applyViewportMethods(VdFlowchart.prototype);
applyNodesMethods(VdFlowchart.prototype);
applyEdgesMethods(VdFlowchart.prototype);
applyRenderMethods(VdFlowchart.prototype);
applyInteractionsMethods(VdFlowchart.prototype);
applyPanelsMethods(VdFlowchart.prototype);
applyExportMethods(VdFlowchart.prototype);

// Built-in layouts register through the same public API as plugin layouts.
registerLayout('tree', (doc, options) => computeLayout(doc, 'tree', options), {
  label: 'Tree',
});
registerLayout('radial', (doc, options) => computeLayout(doc, 'radial', options), {
  label: 'Radial',
});
registerLayout('grid', (doc, options) => computeLayout(doc, 'grid', options), { label: 'Grid' });

// Re-exports: the public surface of the framework-agnostic core.
export {
  computeLayout,
  LAYOUT_MODES,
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
  migrateDocument,
  registerEdgeRoute,
  registerLayout,
  registerMigration,
  registerNodeType,
  registerTool,
};
export { applyModelMethods } from './model.js';
