// @vitest-environment jsdom

// Module-split introspection: pins the VdFlowchart public surface across the
// src/core.js -> src/core/* refactor. The class name, every public method name,
// and the event vocabulary are contractual (vd3-docs pokes internal DOM
// classes; consumers drive methods) — this spec fails if any of them drift.

import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  VdFlowchart as VdFlowchartCore,
  FLOWCHART_DOCUMENT_VERSION,
  VD_FLOWCHART_VERSION,
  registerNodeType,
  registerEdgeRoute,
  registerLayout,
  registerTool,
  registerMigration,
  migrateDocument,
} from '../../src/core.js';

const here = dirname(fileURLToPath(import.meta.url));
const srcDir = join(here, '..', '..', 'src');

// The 1.6.1 public method list (sorted), captured from the pre-split core.js.
const PINNED_METHODS = [
  'addChildNode',
  'addEdge',
  'addNode',
  'alignNodes',
  'applyEdgeMarkers',
  'applyHistorySnapshot',
  'applyNodePatch',
  'applyScaledNodeShape',
  'applySelection',
  'autoArrange',
  'batchHistory',
  'bindEvents',
  'bringForward',
  'bringToFront',
  'buildGraphOutline',
  'buildInspectorAlignRow',
  'buildInspectorArrangeRow',
  'buildInspectorColorSwatches',
  'buildInspectorUtilityRow',
  'buildShell',
  'canRedo',
  'canUndo',
  'captureNodeGroup',
  'capturePointer',
  'centerViewOn',
  'clear',
  'clearHistory',
  'clearSelectionColor',
  'clientToLocal',
  'clientToWorld',
  'collectDescendants',
  'copySelection',
  'countCollapsedDescendants',
  'createDragInteraction',
  'cutSelection',
  'deleteSelection',
  'deselect',
  'destroy',
  'distributeNodes',
  'drawMinimap',
  'duplicateSelection',
  'emit',
  'emitChange',
  'emitHistoryState',
  'emitViewportChange',
  'endMinimapDrag',
  'exportSvg',
  'findConnectionTarget',
  'findEdge',
  'findNode',
  'fitNode',
  'fitView',
  'focusCanvas',
  'getBranchTemplate',
  'getChildNodes',
  'getEdgeEndInDirection',
  'getEdgeHitStrokeWidth',
  'getEdgeStrokeWidth',
  'getGrowthDirection',
  'getHiddenNodeIds',
  'getMarkerId',
  'getMinimapTransform',
  'getOutgoingMap',
  'getParentEdge',
  'getParentNode',
  'getResizedNodeBounds',
  'getSelectedNodeIds',
  'getSelectionKey',
  'getSelectionSnapshot',
  'getSideEdges',
  'getViewportCenter',
  'getVisibleNodes',
  'handleArrangeChange',
  'handleCanvasBlur',
  'handleCanvasKeyDown',
  'handleClick',
  'handleDoubleClick',
  'handleEditorKey',
  'handleJsonActionClick',
  'handleKeyDown',
  'handleMinimapPointer',
  'handleOutsidePointerDown',
  'handlePaletteClick',
  'handlePointerDown',
  'handlePointerMove',
  'handlePointerUp',
  'handleResize',
  'handleSelectionActionClick',
  'handleSelectionFieldChange',
  'handleSelectionFieldInput',
  'handleTextEditorKeyDown',
  'handleToolbarClick',
  'handleWheel',
  'hasMultiSelection',
  'hasWideCamera',
  'insertBranchNode',
  'insertSiblingNode',
  'isNodeHidden',
  'isNodeSelected',
  'layout',
  'load',
  'localToWorld',
  'moveDraggedNodes',
  'navigateSelection',
  'nodeSizeBounds',
  'normalizationLimits',
  'nudgeNode',
  'nudgeNodes',
  'off',
  'on',
  'pasteClipboard',
  'pasteNodeData',
  'pasteNodeGroup',
  'pasteSelection',
  'placeEdgeBySibling',
  'positionEdgeLabelEditor',
  'positionTextEditor',
  'recordHistory',
  'redo',
  'releasePointerCapture',
  'removeEdge',
  'removeNode',
  'removeNodeIds',
  'render',
  'renderCollapseToggle',
  'renderDraggedNode',
  'renderEdge',
  'renderGraphOutline',
  'renderGuides',
  'renderLockBadge',
  'renderNode',
  'renderNodeShape',
  'renderNodeText',
  'renderPreviewEdge',
  'renderReconnectEndpoints',
  'renderResizeControls',
  'renderScene',
  'renderSelectionPanel',
  'renderShortcutsHelp',
  'reorderArrayLayer',
  'reorderLayer',
  'rerouteEdgePorts',
  'resetView',
  'resolveEdgeEndpoints',
  'resolvePreservedSelection',
  'resolveRelativePosition',
  'revealNode',
  'scaleAround',
  'scaleBounds',
  'scheduleMinimap',
  'scheduleReady',
  'seedHistory',
  'select',
  'selectEdge',
  'selectNode',
  'selectNodes',
  'selectSideEdge',
  'sendBackward',
  'sendToBack',
  'setActiveTool',
  'setCollapsed',
  'setEdgeColor',
  'setMinimapEnabled',
  'setNodeColor',
  'setNodeLocked',
  'setSelectionColor',
  'setViewport',
  'shouldShowNodePorts',
  'startEdgeLabelEdit',
  'startTextEdit',
  'stopTextEdit',
  'syncArrangeSelect',
  'syncCanvasLabel',
  'syncConnectingState',
  'syncGrid',
  'syncJsonTextarea',
  'syncSelectedNodeIds',
  'toJSON',
  'toggleCollapsed',
  'toggleColorPopover',
  'toggleNodeLocked',
  'toggleNodeSelection',
  'toggleShortcutsHelp',
  'unbindEvents',
  'undo',
  'updateEdge',
  'updateHistoryButtons',
  'updateMarquee',
  'updateNode',
  'updateOptions',
  'updatePaletteState',
  'updateToolbarLabel',
  'zoomIn',
  'zoomOut',
  'zoomTo',
];

// Events the 1.6.1 core emits through on()/emit().
const PINNED_EVENTS = ['change', 'select', 'viewport', 'connect', 'ready', 'history'];
// Middleware events added by the plugin API (additive; originals unchanged).
const MIDDLEWARE_EVENTS = ['beforeChange', 'afterRender', 'beforeExport'];

describe('module split — public surface is invariant', () => {
  it('keeps the VdFlowchart class name and export shape', () => {
    expect(VdFlowchartCore.name).toBe('VdFlowchart');
    expect(typeof VdFlowchartCore).toBe('function');
  });

  it('pins the exact public method list (195 methods, unchanged)', () => {
    const actual = Object.getOwnPropertyNames(VdFlowchartCore.prototype)
      .filter((name) => name !== 'constructor')
      .sort();
    expect(actual).toEqual(PINNED_METHODS);
    expect(actual).toHaveLength(195);
  });

  it('pins the event names: originals unchanged, middleware additive', () => {
    const element = document.createElement('div');
    document.body.appendChild(element);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const core = new VdFlowchartCore({ element }) as any;
    for (const event of [...PINNED_EVENTS, ...MIDDLEWARE_EVENTS]) {
      const seen: unknown[] = [];
      expect(core.on(event, (payload: unknown) => seen.push(payload))).toBe(core);
      expect(core.off(event, () => undefined)).toBe(core);
    }
    core.destroy();
    document.body.replaceChildren();
  });

  it('keeps the version pins at 2.0.0 / 1.4.0', () => {
    expect(VD_FLOWCHART_VERSION).toBe('2.0.0');
    expect(FLOWCHART_DOCUMENT_VERSION).toBe('1.4.0');
  });
});

describe('module split — file layout and dependency direction', () => {
  it('src/core.js is a thin re-export, not the 7k-line class', () => {
    const coreSource = readFileSync(join(srcDir, 'core.js'), 'utf8');
    expect(coreSource).not.toContain('class VdFlowchart');
    expect(coreSource.split('\n').length).toBeLessThan(40);
    expect(coreSource).toContain("from './core/index.js'");
  });

  it('ships the twelve src/core/ modules from the design', () => {
    const modules = [
      'model',
      'history',
      'selection',
      'viewport',
      'edges',
      'nodes',
      'render',
      'interactions',
      'panels',
      'export',
      'icons',
      'index',
    ];
    for (const mod of modules) {
      expect(existsSync(join(srcDir, 'core', `${mod}.js`)), `src/core/${mod}.js`).toBe(true);
    }
    expect(readdirSync(join(srcDir, 'core'))).toHaveLength(modules.length);
  });

  it('has no circular imports and respects the dependency direction', () => {
    // model <- history/selection/viewport <- nodes <- edges <- render
    //   <- interactions <- panels <- index; icons is a leaf for panels.
    const rank = {
      model: 0,
      history: 1,
      selection: 1,
      viewport: 1,
      nodes: 2,
      edges: 3,
      render: 4,
      interactions: 5,
      panels: 6,
      export: 2,
      icons: 0,
      index: 7,
    };
    const graph = new Map<string, string[]>();
    for (const file of readdirSync(join(srcDir, 'core'))) {
      const name = file.replace(/\.js$/, '');
      const source = readFileSync(join(srcDir, 'core', file), 'utf8');
      const deps = [...source.matchAll(/from '\.\/([a-z]+)\.js'/g)].map((m) => m[1]);
      graph.set(name, deps);
    }
    // acyclic?
    const state = new Map<string, number>();
    const visit = (node: string, stack: string[]) => {
      if (state.get(node) === 2) return;
      if (state.get(node) === 1)
        throw new Error(`circular import: ${[...stack, node].join(' -> ')}`);
      state.set(node, 1);
      for (const dep of graph.get(node) ?? []) visit(dep, [...stack, node]);
      state.set(node, 2);
    };
    for (const name of graph.keys()) visit(name, []);
    // direction: a module only imports modules of strictly lower rank
    for (const [name, deps] of graph) {
      for (const dep of deps) {
        expect(rank[dep], `${name} -> ${dep}`).toBeLessThan(rank[name]);
      }
    }
  });
});

describe('module split — new registries are exported from the core entry', () => {
  it('exposes the plugin + migrator functions', () => {
    expect(typeof registerNodeType).toBe('function');
    expect(typeof registerEdgeRoute).toBe('function');
    expect(typeof registerLayout).toBe('function');
    expect(typeof registerTool).toBe('function');
    expect(typeof registerMigration).toBe('function');
    expect(typeof migrateDocument).toBe('function');
  });
});
