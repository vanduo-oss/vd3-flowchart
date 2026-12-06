// Shell + panels: toolbar, palette, inspector, JSON panel, outline, minimap,
// shortcuts overlay. Toolbar icons come from ./icons.js (clean-room set).

import { createIcon } from './icons.js';
import {
  DEFAULT_WORLD_EXTENT,
  EDGE_STROKE_PRESETS,
  canvasSizeOf,
  FLOWCHART_COLOR_PRESETS,
  FLOWCHART_COLOR_PRESET_LABELS,
  FLOWCHART_COLOR_PRESET_SET,
  FLOWCHART_EDGE_MARKERS,
  FLOWCHART_EDGE_STROKE_STYLES,
  FLOWCHART_EDGE_STROKE_STYLE_LABELS,
  clearChildren,
  createElement,
  formatNumber,
  getBounds,
  getNodeSpec,
  getStrokePresetId,
  getStrokePresetWidth,
  getToolDef,
  hasWindow,
  isNodeResizable,
  isNodeTextEditable,
  listEdgeRoutes,
  listLayouts,
  listNodeTypes,
  listTools,
  nextId,
  normalizeEdgeStrokeStyle,
  registerTool,
  svgEl,
  toFiniteNumber,
} from './model.js';

export const TOOLBAR_ACTIONS = [
  { action: 'zoom-out', label: 'Zoom out', icon: 'zoom-out' },
  { action: 'zoom-in', label: 'Zoom in', icon: 'zoom-in' },
  { action: 'reset-view', label: 'Reset view', icon: 'reset-view' },
  { action: 'fit-view', label: 'Fit view', icon: 'fit-view' },
  { action: 'undo', label: 'Undo', icon: 'undo' },
  { action: 'redo', label: 'Redo', icon: 'redo' },
];

// Default UI strings for the `labels` option (i18n). Values are strings or
// functions of the interpolation args; the defaults below reproduce the 1.6.1
// English chrome byte-for-byte.
export const FLOWCHART_DEFAULT_LABELS = {
  toolbarLabel: 'Flowchart tools',
  'zoom-out': 'Zoom out',
  'zoom-in': 'Zoom in',
  'reset-view': 'Reset view',
  'fit-view': 'Fit view',
  undo: 'Undo',
  redo: 'Redo',
  layoutMode: 'Layout mode',
  colorSelection: 'Color selection',
  colorPresets: 'Color presets',
  clearCanvas: 'Clear canvas',
  toggleMinimap: 'Toggle minimap',
  keyboardShortcuts: 'Keyboard shortcuts',
  keyboardShortcutsTitle: 'Keyboard shortcuts (?)',
  shapes: 'Shapes',
  shapesAndTools: 'Shapes and tools',
  inspector: 'Inspector',
  json: 'JSON',
  jsonTextareaLabel: 'Flowchart JSON',
  graphOutline: 'Graph outline',
  selectedNode: 'Selected node',
  connectionTarget: 'Connection target',
  connectNodes: 'Connect nodes',
  editSelectedLabel: 'Edit selected label',
  nodesAndConnections: 'Nodes and connections',
  delete: 'Delete',
  refresh: 'Refresh',
  load: 'Load',
  nothingSelected: 'Nothing selected',
  selectHint: 'Select a node or edge to edit it.',
  nodesSelected: (count) => `${count} nodes selected`,
  multiHint: 'Drag, nudge with Alt+Arrow, copy, duplicate, or delete them together.',
  fieldType: 'Type',
  fieldText: 'Text',
  fieldWidth: 'Width',
  fieldHeight: 'Height',
  fieldColorPreset: 'Color preset',
  fieldFill: 'Fill',
  fieldBorder: 'Border',
  fieldTextColor: 'Text color',
  fieldLayerOrder: 'Layer order',
  fieldAlign: 'Align',
  fieldDistribute: 'Distribute',
  fieldRoute: 'Route',
  fieldWeight: 'Weight',
  fieldStyle: 'Style',
  fieldStart: 'Start',
  fieldEnd: 'End',
  fieldLabel: 'Label',
  fieldCustomColor: 'Custom color',
  fillPlaceholder: 'Fill (e.g. #dbeafe)',
  strokePlaceholder: 'Stroke (e.g. #2563eb)',
  textColorPlaceholder: 'Text (e.g. #1e3a8a)',
  customColorPlaceholder: 'Custom color (e.g. #2563eb)',
  junctionNote: 'Junctions stay fixed-size and do not carry inline text.',
  lock: 'Lock',
  unlock: 'Unlock',
  resetColor: 'Reset color',
  shortcutsTitle: 'Keyboard shortcuts',
  shortcutsClose: 'Close keyboard shortcuts',
  canvasLabelPrefix: 'Diagram canvas.',
  canvasLabelMindmap:
    'Arrow keys select nodes; Tab adds a child, Enter adds a sibling, F2 edits a label.',
  canvasLabelBasic: 'Arrow keys select nodes; Enter or F2 edits a label.',
  canvasLabelSuffix: 'Press ? for all shortcuts. Graph outline provides connections.',
};

// Layout modes offered by the toolbar select: the registry (built-ins plus
// plugin layouts), so a registered layout shows up without core changes.
export function getLayoutOptions() {
  const layouts = listLayouts();
  return layouts.length
    ? layouts.map((layout) => ({ value: layout.mode, label: layout.label }))
    : [{ value: 'tree', label: 'Tree' }];
}

export function createToolbarIcon(name) {
  // First-party 24x24 currentColor glyph from ./icons.js (no 3rd-party paths).
  return createIcon(name, { class: 'vd-flowchart-icon' });
}

export function createToolbarButton({ action, label, icon, disabled = false }) {
  const button = createElement('button', {
    className: 'vd-flowchart-btn vd-flowchart-icon-btn',
    title: label,
    disabled,
  });
  button.setAttribute('type', 'button');
  button.setAttribute('data-flowchart-action', action);
  button.setAttribute('aria-label', label);
  button.appendChild(createToolbarIcon(icon));
  return button;
}

export const MINIMAP_WIDTH = 180;

export const MINIMAP_HEIGHT = 120;

export const MINIMAP_MIN_CANVAS_WIDTH = 480;

// Full-graph minimap redraws are throttled to at most one per interval while
// renders stream in (pan/zoom); the minimap still always covers every node.
export const MINIMAP_REDRAW_INTERVAL = 150;

export function getShortcutRows(mode, readonly) {
  const navigation = [
    ['Arrow keys', 'Select the nearest node in that direction'],
    ['Shift + Arrow', 'Select a connection on that side (repeat to cycle)'],
    ['Shift + click, Shift + drag', 'Add nodes to the selection, or select with a box'],
    ['Cmd/Ctrl + A', 'Select all nodes'],
  ];
  const view = [
    ['Cmd/Ctrl + = or -', 'Zoom in or out'],
    ['Cmd/Ctrl + 0', 'Zoom to 100%'],
    ['Shift + 1', 'Fit the diagram to the view'],
  ];
  const help = [['?', 'Show or hide this list']];
  if (readonly) {
    return [...navigation, ...view, ...help, ['Tab', 'Leave the canvas']];
  }
  const mindmap =
    mode === 'mindmap'
      ? [
          ['Tab', 'Add a child node'],
          ['Enter', 'Add a sibling below (Shift + Enter: above)'],
          ['F2, Space, or type', 'Edit the label'],
          ['Enter while editing', 'Save the label (Shift + Enter: new line)'],
          ['Tab while editing', 'Save and add a child'],
        ]
      : [
          ['Enter or F2', 'Edit the label'],
          ['Cmd/Ctrl + Enter', 'Save the label'],
        ];
  return [
    ...navigation,
    ...mindmap,
    [
      mode === 'mindmap' ? 'Enter, F2, or type on a connection' : 'Enter or F2 on a connection',
      'Edit the connection label',
    ],
    ['Cmd/Ctrl + /', 'Collapse or expand the branch'],
    ['Cmd/Ctrl + ] or [', 'Bring forward or send backward (Shift: front/back)'],
    ['Cmd/Ctrl + L', 'Lock or unlock the selected node'],
    ['Alt + Arrow', 'Nudge the node (add Shift for 1 px)'],
    ['Delete or Backspace', 'Delete the selection'],
    ['Cmd/Ctrl + D', 'Duplicate the node'],
    ['Cmd/Ctrl + Z, Shift + Cmd/Ctrl + Z', 'Undo, redo'],
    ['Cmd/Ctrl + C, X, V', 'Copy, cut, paste'],
    ...view,
    ['Esc', 'Cancel editing, then the tool, then deselect'],
    [
      mode === 'mindmap' ? 'Shift + Tab, or Esc then Tab' : 'Tab or Shift + Tab',
      'Leave the canvas',
    ],
    ...help,
  ];
}

export const FLOWCHART_PALETTE_ITEMS = [
  { kind: 'tool', tool: 'arrow', label: 'Arrow' },
  { kind: 'node', type: 'rounded-rect', label: 'Rounded' },
  { kind: 'node', type: 'rect', label: 'Rect' },
  { kind: 'node', type: 'diamond', label: 'Diamond' },
  { kind: 'node', type: 'circle', label: 'Circle' },
  { kind: 'node', type: 'junction', label: 'Junction' },
  { kind: 'node', type: 'textbox', label: 'Textbox' },
  { kind: 'node', type: 'label', label: 'Label' },
];

// The built-in 'arrow' tool registers through the same API as plugin tools.
registerTool('arrow', { label: 'Arrow' });

// Palette entries: the built-in list first (stable DOM), then any plugin-
// registered tools and node types that are not built-ins.
export function getPaletteItems() {
  const items = [...FLOWCHART_PALETTE_ITEMS];
  const knownTools = new Set(items.filter((item) => item.kind === 'tool').map((item) => item.tool));
  const knownTypes = new Set(items.filter((item) => item.kind === 'node').map((item) => item.type));
  for (const tool of listTools()) {
    if (knownTools.has(tool.name)) continue;
    items.push({ kind: 'tool', tool: tool.name, label: tool.label });
  }
  for (const type of listNodeTypes()) {
    if (knownTypes.has(type)) continue;
    items.push({ kind: 'node', type, label: getNodeSpec(type)?.label || type });
  }
  return items;
}

export function createField(labelText, control) {
  const wrapper = createElement('div', { className: 'vd-flowchart-field' });
  const label = createElement('label', { text: labelText });
  control.id ||= nextId('flowchart-field');
  label.htmlFor = control.id;
  wrapper.appendChild(label);
  wrapper.appendChild(control);
  return wrapper;
}

export function createPalettePreview(type) {
  const preview = svgEl('svg', {
    class: `vd-flowchart-palette-preview vd-flowchart-palette-preview--${type}`,
    viewBox: '0 0 72 44',
    'aria-hidden': 'true',
    focusable: 'false',
  });
  const baseClass = `vd-flowchart-palette-shape vd-flowchart-palette-shape--${type}`;

  if (type === 'arrow') {
    preview.appendChild(
      svgEl('path', {
        class: 'vd-flowchart-palette-arrow',
        d: 'M 12 30 C 28 10 44 10 60 22',
      }),
    );
    preview.appendChild(
      svgEl('path', {
        class: 'vd-flowchart-palette-arrowhead',
        d: 'M 53 16 L 64 22 L 52 27 z',
      }),
    );
    return preview;
  }

  if (type === 'rounded-rect') {
    preview.appendChild(
      svgEl('rect', {
        class: baseClass,
        x: 10,
        y: 10,
        width: 52,
        height: 24,
        rx: 8,
        ry: 8,
      }),
    );
    return preview;
  }

  if (type === 'rect') {
    preview.appendChild(
      svgEl('rect', {
        class: baseClass,
        x: 10,
        y: 10,
        width: 52,
        height: 24,
        rx: 1,
        ry: 1,
      }),
    );
    return preview;
  }

  if (type === 'diamond') {
    preview.appendChild(
      svgEl('polygon', {
        class: baseClass,
        points: '36,6 64,22 36,38 8,22',
      }),
    );
    return preview;
  }

  if (type === 'circle') {
    preview.appendChild(
      svgEl('ellipse', {
        class: baseClass,
        cx: 36,
        cy: 22,
        rx: 18,
        ry: 18,
      }),
    );
    return preview;
  }

  if (type === 'junction') {
    preview.appendChild(
      svgEl('path', {
        class: 'vd-flowchart-palette-junction-lines',
        d: 'M 12 22 H 27 M 45 22 H 60 M 36 8 V 14 M 36 30 V 36',
      }),
    );
    preview.appendChild(
      svgEl('circle', {
        class: baseClass,
        cx: 36,
        cy: 22,
        r: 8,
      }),
    );
    return preview;
  }

  if (type === 'textbox') {
    preview.appendChild(
      svgEl('rect', {
        class: baseClass,
        x: 10,
        y: 8,
        width: 52,
        height: 28,
        rx: 6,
        ry: 6,
      }),
    );
    preview.appendChild(
      svgEl('path', {
        class: 'vd-flowchart-palette-lines',
        d: 'M 20 18 H 52 M 20 25 H 46',
      }),
    );
    return preview;
  }

  const label = svgEl('text', {
    class: 'vd-flowchart-palette-label-mark',
    x: 36,
    y: 24,
    'text-anchor': 'middle',
    'dominant-baseline': 'middle',
  });
  label.textContent = 'Aa';
  preview.appendChild(label);
  return preview;
}

// Attaches the panels methods to the editor prototype (mixin).
export function applyPanelsMethods(proto) {
  // --- Readiness -----------------------------------------------------------
  // The editor builds synchronously, but fitView() needs real canvas
  // dimensions, which only exist after the host is laid out. Emit `ready` once
  // the canvas reports a non-zero size (the old code fell back to an 800x560
  // guess); consumers can then fitView() without nextTick/setTimeout. The emit
  // is always deferred at least a microtask so a listener attached right after
  // construction — e.g. `new VdFlowchart(...).on('ready', ...)` or the Vue
  // wrapper — is registered before it fires.
  proto.scheduleReady = function scheduleReady() {
    if (this.readyEmitted || this.destroyed || !hasWindow()) return;

    const tryEmit = () => {
      if (this.readyEmitted || this.destroyed) return true;
      const ready = this.canvasEl.clientWidth > 0 && this.canvasEl.clientHeight > 0;
      if (!ready) return false;
      this.measureCanvas?.();
      this.readyEmitted = true;
      if (this.autoFit) this.fitView();
      else this.scheduleMinimap();
      this.emit('ready', this);
      return true;
    };

    const startObserving = () => {
      if (this.readyEmitted || this.destroyed || tryEmit()) return;

      if (typeof ResizeObserver === 'function') {
        this.resizeObserver = new ResizeObserver(() => {
          if (tryEmit()) {
            this.resizeObserver?.disconnect();
            this.resizeObserver = null;
          }
        });
        this.resizeObserver.observe(this.canvasEl);
      }

      // Fallback for environments without ResizeObserver (or a host that is
      // measurable on the next frame). If the host never gets a size, ready
      // simply never fires — which is correct.
      if (typeof requestAnimationFrame === 'function') {
        this.readyFrameIsTimeout = false;
        this.readyFrame = requestAnimationFrame(() => {
          this.readyFrame = 0;
          tryEmit();
        });
      } else {
        this.readyFrameIsTimeout = true;
        this.readyFrame = setTimeout(() => {
          this.readyFrame = 0;
          tryEmit();
        }, 16);
      }
    };

    if (typeof queueMicrotask === 'function') {
      queueMicrotask(startObserving);
    } else {
      Promise.resolve().then(startObserving);
    }
  };

  proto.buildShell = function buildShell() {
    this.element.innerHTML = '';
    this.element.classList.add('vd-flowchart-host');

    this.root = createElement('div', {
      className: `vd-flowchart-shell${this.readonly ? ' vd-flowchart-readonly' : ''}`,
    });

    this.toolbar = createElement('div', { className: 'vd-flowchart-toolbar' });
    this.toolbar.setAttribute('role', 'toolbar');
    this.toolbar.setAttribute('aria-label', this.t('toolbarLabel', 'Flowchart tools'));
    const toolbarLeft = createElement('div', { className: 'vd-flowchart-toolbar-group' });
    const toolbarRight = createElement('div', { className: 'vd-flowchart-toolbar-group' });

    TOOLBAR_ACTIONS.forEach((item) => {
      const button = createToolbarButton({ ...item, label: this.t(item.action, item.label) });
      if (item.action === 'undo') this.undoButton = button;
      if (item.action === 'redo') this.redoButton = button;
      if (item.action === 'zoom-out') this.zoomOutButton = button;
      if (item.action === 'zoom-in') this.zoomInButton = button;
      if (item.action === 'reset-view') this.resetViewButton = button;
      if (item.action === 'fit-view') this.fitViewButton = button;
      toolbarLeft.appendChild(button);
    });
    this.undoButton.disabled = true;
    this.redoButton.disabled = true;

    this.arrangeSelect = createElement('select', {
      className: 'vd-flowchart-btn vd-flowchart-arrange',
      disabled: this.readonly,
      title: this.t('layoutMode', 'Auto-arrange layout'),
    });
    this.arrangeSelect.setAttribute('aria-label', this.t('layoutMode', 'Layout mode'));
    this.arrangeSelect.setAttribute('data-flowchart-arrange', '');
    getLayoutOptions().forEach((item) => {
      const option = createElement('option', { value: item.value, text: item.label });
      option.value = item.value;
      this.arrangeSelect.appendChild(option);
    });
    this.arrangeSelect.value = this.layoutMode;

    this.colorPopoverWrap = createElement('div', { className: 'vd-flowchart-color-popover-wrap' });
    this.colorButton = createToolbarButton({
      action: 'color-popover',
      label: this.t('colorSelection', 'Color selection'),
      icon: 'palette',
      disabled: this.readonly,
    });
    this.colorButton.setAttribute('aria-expanded', 'false');
    this.colorPopover = createElement('div', { className: 'vd-flowchart-color-popover' });
    this.colorPopover.hidden = true;
    this.colorPopover.setAttribute('role', 'dialog');
    this.colorPopover.setAttribute('aria-label', this.t('colorPresets', 'Color presets'));
    const popoverSwatches = createElement('div', { className: 'vd-flowchart-swatch-grid' });
    FLOWCHART_COLOR_PRESETS.forEach((preset) => {
      const swatch = createElement('button', {
        className: `vd-flowchart-swatch vd-flowchart-swatch--${preset}`,
        title: FLOWCHART_COLOR_PRESET_LABELS[preset] || preset,
      });
      swatch.setAttribute('type', 'button');
      swatch.setAttribute('data-flowchart-color', preset);
      swatch.setAttribute('aria-label', `Color ${FLOWCHART_COLOR_PRESET_LABELS[preset] || preset}`);
      popoverSwatches.appendChild(swatch);
    });
    this.colorPopover.appendChild(popoverSwatches);
    this.colorPopoverWrap.appendChild(this.colorButton);
    this.colorPopoverWrap.appendChild(this.colorPopover);

    this.clearButton = createToolbarButton({
      action: 'clear',
      label: this.t('clearCanvas', 'Clear canvas'),
      icon: 'clear',
      disabled: this.readonly,
    });

    this.zoomLabel = createElement('span', {
      className: 'vd-flowchart-toolbar-label',
      text: '100%',
    });

    this.shortcutsButton = createElement('button', {
      className: 'vd-flowchart-btn vd-flowchart-icon-btn vd-flowchart-shortcuts-btn',
      title: this.t('keyboardShortcutsTitle', 'Keyboard shortcuts (?)'),
      text: '?',
    });
    this.shortcutsButton.setAttribute('type', 'button');
    this.shortcutsButton.setAttribute('data-flowchart-action', 'shortcuts');
    this.shortcutsButton.setAttribute(
      'aria-label',
      this.t('keyboardShortcuts', 'Keyboard shortcuts'),
    );
    this.shortcutsButton.setAttribute('aria-expanded', 'false');

    this.minimapButton = createToolbarButton({
      action: 'minimap',
      label: this.t('toggleMinimap', 'Toggle minimap'),
      icon: 'minimap',
    });
    this.minimapButton.setAttribute('aria-pressed', this.minimapEnabled ? 'true' : 'false');

    toolbarLeft.appendChild(this.arrangeSelect);
    toolbarLeft.appendChild(this.colorPopoverWrap);
    toolbarLeft.appendChild(this.clearButton);
    toolbarRight.appendChild(this.minimapButton);
    toolbarRight.appendChild(this.shortcutsButton);
    toolbarRight.appendChild(this.zoomLabel);
    this.toolbar.appendChild(toolbarLeft);
    this.toolbar.appendChild(toolbarRight);

    this.body = createElement('div', { className: 'vd-flowchart-body' });

    this.palettePanel = createElement('aside', {
      className: 'vd-flowchart-panel vd-flowchart-panel--palette',
    });
    this.palettePanel.appendChild(
      createElement('h4', {
        className: 'vd-flowchart-panel-title',
        text: this.t('shapes', 'Shapes'),
      }),
    );
    this.paletteGrid = createElement('div', {
      className: 'vd-flowchart-palette',
      role: 'toolbar',
    });
    this.paletteGrid.setAttribute('aria-label', this.t('shapesAndTools', 'Shapes and tools'));
    getPaletteItems().forEach((item) => {
      const button = createElement('button', {
        className: 'vd-flowchart-palette-btn',
        title: item.label,
      });
      button.setAttribute('type', 'button');
      if (item.kind === 'tool') {
        button.setAttribute('data-tool', item.tool);
        button.setAttribute('aria-label', item.label);
        button.setAttribute('aria-pressed', 'false');
      } else {
        button.setAttribute('data-node-type', item.type);
        button.setAttribute('aria-label', `Add ${item.label}`);
      }
      button.appendChild(createPalettePreview(item.tool || item.type));
      button.appendChild(
        createElement('span', {
          className: 'vd-flowchart-palette-label',
          text: item.label,
        }),
      );
      this.paletteGrid.appendChild(button);
    });
    this.palettePanel.appendChild(this.paletteGrid);

    this.canvasEl = createElement('div', { className: 'vd-flowchart-canvas', tabIndex: 0 });
    this.svg = svgEl('svg', {
      class: 'vd-flowchart-svg',
      role: 'img',
      'aria-label': 'Vanduo Flowchart editor',
    });
    // `theme` prop: 'light' | 'dark' set data-theme on the shell; 'auto'/unset
    // keeps the 1.6.1 cascade (ancestor data-theme, else prefers-color-scheme).
    if (this.theme && this.theme !== 'auto') {
      this.root.setAttribute('data-theme', this.theme);
    }

    const defs = svgEl('defs');
    this.markerDefs = svgEl('g');
    defs.appendChild(this.markerDefs);

    const pattern = svgEl('pattern', {
      id: this.gridPatternId,
      width: this.gridSize,
      height: this.gridSize,
      patternUnits: 'userSpaceOnUse',
    });
    pattern.appendChild(
      svgEl('path', {
        d: `M ${this.gridSize} 0 L 0 0 0 ${this.gridSize}`,
        fill: 'none',
        stroke: 'var(--vd-flowchart-border)',
        'stroke-opacity': 0.55,
        'stroke-width': 1,
      }),
    );

    defs.appendChild(pattern);
    this.svg.appendChild(defs);

    this.world = svgEl('g', { class: 'vd-flowchart-world' });
    this.gridRect = svgEl('rect', {
      class: 'vd-flowchart-grid',
      x: -DEFAULT_WORLD_EXTENT / 2,
      y: -DEFAULT_WORLD_EXTENT / 2,
      width: DEFAULT_WORLD_EXTENT,
      height: DEFAULT_WORLD_EXTENT,
      fill: `url(#${this.gridPatternId})`,
    });
    this.edgesLayer = svgEl('g', { class: 'vd-flowchart-edges' });
    this.previewLayer = svgEl('g', { class: 'vd-flowchart-preview' });
    this.nodesLayer = svgEl('g', { class: 'vd-flowchart-nodes' });
    this.overlayLayer = svgEl('g', { class: 'vd-flowchart-overlay' });
    this.guidesLayer = svgEl('g', { class: 'vd-flowchart-guides' });

    this.world.appendChild(this.gridRect);
    this.world.appendChild(this.edgesLayer);
    this.world.appendChild(this.previewLayer);
    this.world.appendChild(this.nodesLayer);
    this.world.appendChild(this.overlayLayer);
    this.world.appendChild(this.guidesLayer);
    this.svg.appendChild(this.world);
    this.canvasEl.appendChild(this.svg);

    this.shortcutsHelp = createElement('div', { className: 'vd-flowchart-shortcuts' });
    this.shortcutsHelp.id = nextId('flowchart-shortcuts');
    this.shortcutsHelp.setAttribute('role', 'dialog');
    this.shortcutsHelp.setAttribute(
      'aria-label',
      this.t('keyboardShortcuts', 'Keyboard shortcuts'),
    );
    this.shortcutsHelp.hidden = true;
    this.shortcutsHelp.addEventListener('pointerdown', (event) => event.stopPropagation());
    this.shortcutsHelp.addEventListener('wheel', (event) => event.stopPropagation());
    this.shortcutsButton.setAttribute('aria-controls', this.shortcutsHelp.id);
    this.canvasEl.appendChild(this.shortcutsHelp);

    // Pointer-only overview: keyboard users already have arrows and zoom keys.
    this.minimapEl = createElement('div', { className: 'vd-flowchart-minimap' });
    this.minimapEl.setAttribute('aria-hidden', 'true');
    this.minimapEl.hidden = true;
    this.minimapSvg = svgEl('svg', {
      class: 'vd-flowchart-minimap-svg',
      width: MINIMAP_WIDTH,
      height: MINIMAP_HEIGHT,
      viewBox: `0 0 ${MINIMAP_WIDTH} ${MINIMAP_HEIGHT}`,
    });
    this.minimapEl.appendChild(this.minimapSvg);
    this.minimapEl.addEventListener('pointerdown', (event) => this.handleMinimapPointer(event));
    this.minimapEl.addEventListener('pointermove', (event) => this.handleMinimapPointer(event));
    this.minimapEl.addEventListener('pointerup', (event) => this.endMinimapDrag(event));
    this.minimapEl.addEventListener('pointercancel', (event) => this.endMinimapDrag(event));
    this.minimapEl.addEventListener('wheel', (event) => event.stopPropagation());
    this.canvasEl.appendChild(this.minimapEl);

    this.inspectorPanel = createElement('aside', {
      className: 'vd-flowchart-panel vd-flowchart-panel--inspector',
    });
    this.inspectorPanel.appendChild(
      createElement('h4', {
        className: 'vd-flowchart-panel-title',
        text: this.t('inspector', 'Inspector'),
      }),
    );
    this.selectionMeta = createElement('div', { className: 'vd-flowchart-selection-meta' });
    this.selectionFields = createElement('div', { className: 'vd-flowchart-fields' });
    this.deleteButton = createElement('button', {
      className: 'vd-flowchart-btn vd-flowchart-delete',
      text: this.t('delete', 'Delete'),
      disabled: true,
    });
    this.deleteButton.setAttribute('type', 'button');
    this.inspectorPanel.appendChild(this.selectionMeta);
    this.inspectorPanel.appendChild(this.selectionFields);
    this.inspectorPanel.appendChild(this.deleteButton);

    this.inspectorPanel.appendChild(
      createElement('h4', {
        className: 'vd-flowchart-panel-title',
        text: this.t('json', 'JSON'),
      }),
    );
    this.jsonPanel = createElement('div', { className: 'vd-flowchart-json' });
    this.jsonTextarea = createElement('textarea', { rows: 18 });
    this.jsonActions = createElement('div', { className: 'vd-flowchart-json-actions' });
    this.refreshJsonButton = createElement('button', {
      className: 'vd-flowchart-json-btn',
      text: this.t('refresh', 'Refresh'),
    });
    this.refreshJsonButton.setAttribute('type', 'button');
    this.refreshJsonButton.setAttribute('data-json-action', 'refresh');
    this.loadJsonButton = createElement('button', {
      className: 'vd-flowchart-json-btn',
      text: this.t('load', 'Load'),
      disabled: this.readonly,
    });
    this.loadJsonButton.setAttribute('type', 'button');
    this.loadJsonButton.setAttribute('data-json-action', 'load');
    this.jsonActions.appendChild(this.refreshJsonButton);
    this.jsonActions.appendChild(this.loadJsonButton);
    this.jsonPanel.appendChild(this.jsonTextarea);
    this.jsonPanel.appendChild(this.jsonActions);
    this.jsonStatus = createElement('p', { className: 'vd-flowchart-json-status' });
    this.jsonStatus.setAttribute('role', 'status');
    this.jsonPanel.appendChild(this.jsonStatus);
    this.inspectorPanel.appendChild(this.jsonPanel);

    this.body.appendChild(this.palettePanel);
    this.body.appendChild(this.canvasEl);
    this.body.appendChild(this.inspectorPanel);

    this.root.appendChild(this.toolbar);
    this.root.appendChild(this.body);
    this.buildGraphOutline();
    this.element.appendChild(this.root);
  };

  proto.buildGraphOutline = function buildGraphOutline() {
    this.graphOutline = createElement('details', { className: 'vd-flowchart-outline' });
    this.graphOutline.appendChild(
      createElement('summary', { text: this.t('graphOutline', 'Graph outline') }),
    );
    this.graphOutline.addEventListener('toggle', () => {
      if (this.graphOutline.open) this.renderGraphOutline();
    });
    this.graphStatus = createElement('p', { className: 'vd-flowchart-sr-only' });
    this.graphStatus.setAttribute('role', 'status');
    this.canvasEl.appendChild(this.graphStatus);
    this.graphControls = createElement('div', { className: 'vd-flowchart-outline-controls' });
    this.graphNodeSelect = createElement('select');
    this.graphNodeSelect.setAttribute('aria-label', this.t('selectedNode', 'Selected node'));
    this.graphNodeSelect.addEventListener('change', () =>
      this.selectNode(this.graphNodeSelect.value),
    );
    this.graphTargetSelect = createElement('select');
    this.graphTargetSelect.setAttribute(
      'aria-label',
      this.t('connectionTarget', 'Connection target'),
    );
    this.graphTargetSelect.addEventListener('change', () => this.renderGraphOutline());
    this.graphConnectButton = createElement('button', {
      text: this.t('connectNodes', 'Connect nodes'),
      type: 'button',
      className: 'vd-flowchart-btn',
    });
    this.graphConnectButton.addEventListener('click', () => {
      if (this.readonly || this.graphNodeSelect.value === this.graphTargetSelect.value) {
        return;
      }
      this.addEdge({
        from: this.graphNodeSelect.value,
        to: this.graphTargetSelect.value,
        autoPort: true,
      });
    });
    this.graphEditButton = createElement('button', {
      text: this.t('editSelectedLabel', 'Edit selected label'),
      type: 'button',
      className: 'vd-flowchart-btn',
    });
    this.graphEditButton.addEventListener('click', () =>
      this.startTextEdit(this.graphNodeSelect.value),
    );
    this.graphControls.append(
      createField(this.t('selectedNode', 'Selected node'), this.graphNodeSelect),
      createField(this.t('connectionTarget', 'Connection target'), this.graphTargetSelect),
      this.graphConnectButton,
      this.graphEditButton,
    );
    this.graphOutline.appendChild(this.graphControls);
    this.graphList = createElement('ul');
    this.graphList.setAttribute(
      'aria-label',
      this.t('nodesAndConnections', 'Nodes and connections'),
    );
    this.graphOutline.appendChild(this.graphList);
    this.root.appendChild(this.graphOutline);
    this.canvasEl.setAttribute('role', 'group');
    this.syncCanvasLabel();
    this.jsonTextarea.setAttribute('aria-label', this.t('jsonTextareaLabel', 'Flowchart JSON'));
  };

  proto.syncCanvasLabel = function syncCanvasLabel() {
    const keys =
      this.readonly || this.keyboardShortcuts === 'basic'
        ? this.t('canvasLabelBasic', 'Arrow keys select nodes; Enter or F2 edits a label.')
        : this.t(
            'canvasLabelMindmap',
            'Arrow keys select nodes; Tab adds a child, Enter adds a sibling, F2 edits a label.',
          );
    this.canvasEl.setAttribute(
      'aria-label',
      `${this.t('canvasLabelPrefix', 'Diagram canvas.')} ${keys} ${this.t('canvasLabelSuffix', 'Press ? for all shortcuts. Graph outline provides connections.')}`,
    );
  };

  proto.renderGraphOutline = function renderGraphOutline() {
    if (!this.graphOutline) return;
    const nodes = this.documentData.nodes;
    const edges = this.documentData.edges;
    const labels = new Map(nodes.map((node) => [node.id, node.text || node.id]));
    const selected = this.selection?.kind === 'node' ? this.selection.id : null;
    this.graphStatus.textContent = selected
      ? `Selected: ${labels.get(selected)}. ${nodes.length} nodes, ${edges.length} connections.`
      : `${nodes.length} nodes, ${edges.length} connections.`;
    if (!this.graphOutline.open) return;
    const hidden = this.getHiddenNodeIds();
    // The signature string is cached per mutation epoch — rebuilding the outline
    // list only happens when the graph actually changed.
    let signature;
    if (
      this.graphSignatureEpoch === this.mutationEpoch &&
      typeof this.graphSignature === 'string'
    ) {
      signature = this.graphSignature;
    } else {
      signature = JSON.stringify([
        nodes.map((node) => [node.id, node.text, Boolean(node.collapsed), hidden.has(node.id)]),
        edges.map((edge) => [edge.id, edge.from.nodeId, edge.to.nodeId, edge.label]),
      ]);
      this.graphSignatureEpoch = this.mutationEpoch;
    }
    if (signature !== this.graphSignature) {
      this.graphSignature = signature;
      for (const select of [this.graphNodeSelect, this.graphTargetSelect]) {
        const previous = select.value;
        select.replaceChildren();
        for (const node of nodes)
          select.appendChild(
            createElement('option', { value: node.id, text: labels.get(node.id) }),
          );
        if (labels.has(previous)) select.value = previous;
      }
      this.graphList.replaceChildren();
      const outgoing = new Map(nodes.map((node) => [node.id, []]));
      const incoming = new Map(nodes.map((node) => [node.id, []]));
      for (const edge of edges) {
        outgoing
          .get(edge.from.nodeId)
          ?.push(`${labels.get(edge.to.nodeId)}${edge.label ? ` (${edge.label})` : ''}`);
        incoming.get(edge.to.nodeId)?.push(labels.get(edge.from.nodeId));
      }
      for (const node of nodes) {
        const to = outgoing.get(node.id);
        const from = incoming.get(node.id);
        const relationships = [
          to.length ? `Connects to ${to.join(', ')}.` : 'No outgoing connections.',
          from.length ? `Connected from ${from.join(', ')}.` : '',
          node.collapsed ? 'Branch collapsed.' : '',
          hidden.has(node.id) ? 'Hidden in a collapsed branch.' : '',
        ].filter(Boolean);
        this.graphList.appendChild(
          createElement('li', { text: `${labels.get(node.id)}. ${relationships.join(' ')}` }),
        );
      }
    }
    if (selected) this.graphNodeSelect.value = selected;
    this.graphNodeSelect.disabled = nodes.length === 0;
    this.graphTargetSelect.disabled = this.readonly || nodes.length < 2;
    this.graphConnectButton.disabled =
      this.readonly ||
      nodes.length < 2 ||
      this.graphNodeSelect.value === this.graphTargetSelect.value;
    this.graphEditButton.disabled = this.readonly || nodes.length === 0;
  };

  proto.updatePaletteState = function updatePaletteState() {
    const arrowArmed = this.activeTool === 'arrow';
    this.paletteGrid.querySelectorAll('.vd-flowchart-palette-btn').forEach((button) => {
      const tool = button.getAttribute('data-tool');
      const active = Boolean(tool) && tool === this.activeTool;
      button.classList.toggle('is-active', active);
      if (tool) button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    this.canvasEl.classList.toggle('is-arrow-tool', arrowArmed);
  };

  proto.syncArrangeSelect = function syncArrangeSelect() {
    if (!this.arrangeSelect) return;
    // 'lane' is a valid programmatic layout mode but stays out of the select.
    const mode =
      getLayoutOptions().some((item) => item.value === this.layoutMode) ||
      this.layoutMode === 'lane'
        ? this.layoutMode
        : 'tree';
    this.layoutMode = mode;
    if (getLayoutOptions().some((item) => item.value === mode)) {
      this.arrangeSelect.value = mode;
    }
  };

  proto.setActiveTool = function setActiveTool(tool) {
    const previousTool = this.activeTool ? getToolDef(this.activeTool) : null;
    this.activeTool = tool || null;
    if (previousTool && previousTool.name !== this.activeTool) previousTool.onDeactivate?.(this);
    const nextTool = this.activeTool ? getToolDef(this.activeTool) : null;
    if (nextTool) nextTool.onActivate?.(this);
    this.updatePaletteState();
    this.render({ scene: true, inspector: false, json: false });
  };

  proto.toggleColorPopover = function toggleColorPopover(force) {
    if (!this.colorPopover || !this.colorButton) return this;
    const open = typeof force === 'boolean' ? force : !this.colorPopoverOpen;
    this.colorPopoverOpen = open && !this.readonly;
    this.colorPopover.hidden = !this.colorPopoverOpen;
    this.colorButton.setAttribute('aria-expanded', this.colorPopoverOpen ? 'true' : 'false');
    return this;
  };

  proto.handleToolbarClick = function handleToolbarClick(event) {
    const colorSwatch = event.target.closest('[data-flowchart-color]');
    if (colorSwatch) {
      if (!this.readonly) {
        const preset = colorSwatch.getAttribute('data-flowchart-color');
        this.setSelectionColor(preset);
      }
      this.toggleColorPopover(false);
      return;
    }

    const actionButton = event.target.closest('[data-flowchart-action]');
    if (!actionButton) return;

    const action = actionButton.getAttribute('data-flowchart-action');
    if (action === 'zoom-in') this.zoomIn();
    if (action === 'zoom-out') this.zoomOut();
    if (action === 'reset-view') this.resetView();
    if (action === 'fit-view') this.fitView();
    if (action === 'undo') this.undo();
    if (action === 'redo') this.redo();
    if (action === 'color-popover') this.toggleColorPopover();
    if (action === 'clear' && !this.readonly) this.clear();
    if (action === 'shortcuts') this.toggleShortcutsHelp();
    if (action === 'minimap') this.setMinimapEnabled(!this.minimapEnabled);
  };

  proto.setMinimapEnabled = function setMinimapEnabled(enabled) {
    this.minimapEnabled = Boolean(enabled);
    this.minimapButton.setAttribute('aria-pressed', this.minimapEnabled ? 'true' : 'false');
    this.drawMinimap();
    return this;
  };

  // During continuous pan/zoom the full-graph minimap is redrawn at most once
  // per interval (it still covers every node); frames in between just re-book,
  // so the per-frame cost stays on the culled scene render.
  proto.scheduleMinimap = function scheduleMinimap() {
    if (this.minimapFrame || !hasWindow()) return;
    const raf =
      typeof requestAnimationFrame === 'function'
        ? requestAnimationFrame
        : (callback) => setTimeout(callback, 16);
    this.minimapFrame = raf(() => {
      this.minimapFrame = 0;
      const now =
        typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
      if (this.lastMinimapDraw && now - this.lastMinimapDraw < MINIMAP_REDRAW_INTERVAL) {
        this.scheduleMinimap();
        return;
      }
      this.drawMinimap();
    });
  };

  // World-to-minimap mapping covering every visible node and the viewport.
  proto.getMinimapTransform = function getMinimapTransform() {
    const viewport = this.documentData.viewport;
    const { width, height } = canvasSizeOf(this);
    const view = {
      left: -viewport.x / viewport.scale,
      top: -viewport.y / viewport.scale,
      right: (width - viewport.x) / viewport.scale,
      bottom: (height - viewport.y) / viewport.scale,
    };
    const content = getBounds(this.getVisibleNodes());
    const left = Math.min(content.left, view.left);
    const top = Math.min(content.top, view.top);
    const spanX = Math.max(1, Math.max(content.right, view.right) - left);
    const spanY = Math.max(1, Math.max(content.bottom, view.bottom) - top);
    const padding = 8;
    const scale = Math.min(
      (MINIMAP_WIDTH - padding * 2) / spanX,
      (MINIMAP_HEIGHT - padding * 2) / spanY,
    );
    return {
      scale,
      offsetX: (MINIMAP_WIDTH - spanX * scale) / 2 - left * scale,
      offsetY: (MINIMAP_HEIGHT - spanY * scale) / 2 - top * scale,
      view,
    };
  };

  proto.drawMinimap = function drawMinimap() {
    if (this.destroyed || !this.minimapEl) return;
    const nodes = this.getVisibleNodes();
    const visible =
      this.minimapEnabled &&
      nodes.length > 0 &&
      canvasSizeOf(this).width >= MINIMAP_MIN_CANVAS_WIDTH;
    this.minimapEl.hidden = !visible;
    if (!visible) return;
    this.lastMinimapDraw =
      typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();

    const transform = this.minimapDrag?.transform || this.getMinimapTransform();
    const view = this.getMinimapTransform().view;
    const map = (x, y) => ({
      x: formatNumber(x * transform.scale + transform.offsetX),
      y: formatNumber(y * transform.scale + transform.offsetY),
    });
    clearChildren(this.minimapSvg);
    nodes.forEach((node) => {
      const point = map(node.x, node.y);
      const selected = this.isNodeSelected(node.id);
      const rectEl = svgEl('rect', {
        class: `vd-flowchart-minimap-node${selected ? ' is-selected' : ''}`,
        x: point.x,
        y: point.y,
        width: formatNumber(Math.max(1.5, node.width * transform.scale)),
        height: formatNumber(Math.max(1.5, node.height * transform.scale)),
        rx: 1.5,
      });
      if (node.color) rectEl.setAttribute('data-color', node.color);
      if (node.fill) rectEl.style.fill = node.fill;
      if (node.stroke) rectEl.style.stroke = node.stroke;
      this.minimapSvg.appendChild(rectEl);
    });
    const corner = map(view.left, view.top);
    this.minimapSvg.appendChild(
      svgEl('rect', {
        class: 'vd-flowchart-minimap-viewport',
        x: corner.x,
        y: corner.y,
        width: formatNumber((view.right - view.left) * transform.scale),
        height: formatNumber((view.bottom - view.top) * transform.scale),
      }),
    );
  };

  // Centre the main view on the world point under the minimap pointer. The
  // mapping is frozen for the whole drag so the map does not shift under it.
  proto.handleMinimapPointer = function handleMinimapPointer(event) {
    event.stopPropagation();
    if (event.type === 'pointerdown') {
      if (event.button != null && event.button !== 0) return;
      event.preventDefault();
      this.minimapDrag = { pointerId: event.pointerId, transform: this.getMinimapTransform() };
      try {
        this.minimapEl.setPointerCapture?.(event.pointerId);
      } catch {
        /* ignore */
      }
    }
    if (!this.minimapDrag || this.minimapDrag.pointerId !== event.pointerId) return;
    const rect = this.minimapEl.getBoundingClientRect();
    const { transform } = this.minimapDrag;
    this.centerViewOn(
      (event.clientX - rect.left - transform.offsetX) / transform.scale,
      (event.clientY - rect.top - transform.offsetY) / transform.scale,
    );
  };

  proto.endMinimapDrag = function endMinimapDrag(event) {
    event.stopPropagation();
    if (!this.minimapDrag || this.minimapDrag.pointerId !== event.pointerId) return;
    this.minimapDrag = null;
    this.syncJsonTextarea();
    this.emitViewportChange('viewport:pan');
    this.drawMinimap();
  };

  proto.toggleShortcutsHelp = function toggleShortcutsHelp(force) {
    const open = typeof force === 'boolean' ? force : !this.shortcutsHelpOpen;
    this.shortcutsHelpOpen = open;
    this.shortcutsButton.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) this.renderShortcutsHelp();
    this.shortcutsHelp.hidden = !open;
    if (!open && this.shortcutsHelp.contains(document.activeElement)) this.canvasEl.focus();
    return this;
  };

  proto.renderShortcutsHelp = function renderShortcutsHelp() {
    clearChildren(this.shortcutsHelp);
    const header = createElement('div', { className: 'vd-flowchart-shortcuts-header' });
    header.appendChild(
      createElement('h4', {
        className: 'vd-flowchart-panel-title',
        text: this.t('shortcutsTitle', 'Keyboard shortcuts'),
      }),
    );
    const close = createElement('button', {
      className: 'vd-flowchart-btn vd-flowchart-icon-btn',
      text: '×',
    });
    close.setAttribute('type', 'button');
    close.setAttribute('aria-label', this.t('shortcutsClose', 'Close keyboard shortcuts'));
    close.addEventListener('click', () => this.toggleShortcutsHelp(false));
    header.appendChild(close);
    this.shortcutsHelp.appendChild(header);

    const list = createElement('dl', { className: 'vd-flowchart-shortcuts-list' });
    getShortcutRows(this.keyboardShortcuts, this.readonly).forEach(([keys, action]) => {
      list.appendChild(createElement('dt', { text: keys }));
      list.appendChild(createElement('dd', { text: action }));
    });
    this.shortcutsHelp.appendChild(list);
  };

  proto.handleArrangeChange = function handleArrangeChange(event) {
    if (this.readonly) return;
    const mode = event.target.value;
    if (!getLayoutOptions().some((item) => item.value === mode)) {
      this.syncArrangeSelect();
      return;
    }
    this.layoutMode = mode;
    this.layout(mode);
  };

  proto.handlePaletteClick = function handlePaletteClick(event) {
    if (this.readonly) return;
    const toolButton = event.target.closest('[data-tool]');
    if (toolButton) {
      const tool = toolButton.getAttribute('data-tool');
      this.setActiveTool(this.activeTool === tool ? null : tool);
      return;
    }
    const button = event.target.closest('[data-node-type]');
    if (!button) return;
    this.setActiveTool(null);
    this.addNode({ type: button.getAttribute('data-node-type') });
  };

  proto.handleJsonActionClick = function handleJsonActionClick(event) {
    const button = event.target.closest('[data-json-action]');
    if (!button) return;

    const action = button.getAttribute('data-json-action');
    if (action === 'refresh') {
      this.syncJsonTextarea(true);
      return;
    }

    if (action === 'load' && !this.readonly) {
      try {
        this.load(this.jsonTextarea.value);
        this.jsonStatus.textContent = '';
      } catch (error) {
        this.jsonStatus.textContent = error.message;
      }
    }
  };

  proto.handleSelectionActionClick = function handleSelectionActionClick(event) {
    if (this.readonly) return;
    const swatch = event.target.closest('[data-color-preset]');
    if (swatch) {
      this.setSelectionColor(swatch.getAttribute('data-color-preset'));
      return;
    }
    const resetBtn = event.target.closest('[data-color-reset]');
    if (resetBtn) {
      this.clearSelectionColor();
      return;
    }
    const arrangeBtn = event.target.closest('[data-arrange-action]');
    if (arrangeBtn) {
      const action = arrangeBtn.getAttribute('data-arrange-action');
      if (action === 'bring-to-front') this.bringToFront();
      else if (action === 'bring-forward') this.bringForward();
      else if (action === 'send-backward') this.sendBackward();
      else if (action === 'send-to-back') this.sendToBack();
      return;
    }
    const alignBtn = event.target.closest('[data-align-action]');
    if (alignBtn) {
      this.alignNodes(alignBtn.getAttribute('data-align-action'));
      return;
    }
    const distributeBtn = event.target.closest('[data-distribute-action]');
    if (distributeBtn) {
      this.distributeNodes(distributeBtn.getAttribute('data-distribute-action'));
      return;
    }
    const lockBtn = event.target.closest('[data-lock-toggle]');
    if (lockBtn) {
      this.toggleNodeLocked();
    }
  };

  proto.handleSelectionFieldInput = function handleSelectionFieldInput(event) {
    const field = event.target.getAttribute('data-field');
    if (!field) return;

    if (field === 'node-text') {
      this.updateNode(
        this.selection?.id,
        { text: event.target.value },
        { inspector: false, reason: 'node:update' },
      );
      return;
    }

    if (field === 'edge-label') {
      this.updateEdge(
        this.selection?.id,
        { label: event.target.value },
        { inspector: false, reason: 'edge:update' },
      );
      return;
    }

    if (field === 'node-width' || field === 'node-height') {
      const patch =
        field === 'node-width'
          ? { width: toFiniteNumber(event.target.value, undefined) }
          : { height: toFiniteNumber(event.target.value, undefined) };
      this.updateNode(this.selection?.id, patch, { inspector: false, reason: 'node:update' });
      return;
    }

    if (field === 'node-fill') {
      this.updateNode(
        this.selection?.id,
        { fill: event.target.value },
        { inspector: false, reason: 'node:update' },
      );
      return;
    }

    if (field === 'node-stroke') {
      this.updateNode(
        this.selection?.id,
        { stroke: event.target.value },
        { inspector: false, reason: 'node:update' },
      );
      return;
    }

    if (field === 'node-text-color') {
      this.updateNode(
        this.selection?.id,
        { textColor: event.target.value },
        { inspector: false, reason: 'node:update' },
      );
      return;
    }

    if (field === 'edge-color') {
      this.updateEdge(
        this.selection?.id,
        { color: event.target.value },
        { inspector: false, reason: 'edge:update' },
      );
    }
  };

  proto.handleSelectionFieldChange = function handleSelectionFieldChange(event) {
    const field = event.target.getAttribute('data-field');
    if (!field) return;

    if (field === 'node-type') {
      this.updateNode(
        this.selection?.id,
        { type: event.target.value },
        { inspector: true, reason: 'node:update' },
      );
      return;
    }

    if (field === 'edge-start-marker') {
      this.updateEdge(
        this.selection?.id,
        { startMarker: event.target.value },
        { inspector: true, reason: 'edge:update' },
      );
      return;
    }

    if (field === 'edge-end-marker') {
      this.updateEdge(
        this.selection?.id,
        { endMarker: event.target.value },
        { inspector: true, reason: 'edge:update' },
      );
      return;
    }

    if (field === 'edge-route') {
      this.updateEdge(
        this.selection?.id,
        { route: event.target.value },
        { inspector: true, reason: 'edge:update' },
      );
      return;
    }

    if (field === 'edge-stroke-preset') {
      this.updateEdge(
        this.selection?.id,
        { strokeWidth: getStrokePresetWidth(event.target.value) },
        { inspector: true, reason: 'edge:update' },
      );
      return;
    }

    if (field === 'edge-stroke-style') {
      this.updateEdge(
        this.selection?.id,
        { strokeStyle: event.target.value },
        { inspector: true, reason: 'edge:update' },
      );
    }
  };

  proto.updateToolbarLabel = function updateToolbarLabel() {
    this.zoomLabel.textContent = `${Math.round(this.documentData.viewport.scale * 100)}%`;
  };

  proto.buildInspectorColorSwatches = function buildInspectorColorSwatches(
    activePreset = 'default',
    disabled = this.readonly,
  ) {
    const normalizedActive = activePreset || 'default';
    const grid = createElement('div', { className: 'vd-flowchart-swatch-grid' });
    FLOWCHART_COLOR_PRESETS.forEach((preset) => {
      const active = preset === normalizedActive;
      const button = createElement('button', {
        className: `vd-flowchart-swatch vd-flowchart-swatch--${preset}${active ? ' is-active' : ''}`,
        title: FLOWCHART_COLOR_PRESET_LABELS[preset] || preset,
        disabled,
      });
      button.setAttribute('type', 'button');
      button.setAttribute('data-color-preset', preset);
      button.setAttribute('aria-label', `Color ${FLOWCHART_COLOR_PRESET_LABELS[preset] || preset}`);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
      grid.appendChild(button);
    });
    return grid;
  };

  proto.buildInspectorArrangeRow = function buildInspectorArrangeRow(disabled = this.readonly) {
    const grid = createElement('div', { className: 'vd-flowchart-action-grid' });
    const actions = [
      {
        action: 'bring-to-front',
        label: 'Front',
        title: 'Bring to front (Cmd/Ctrl+Shift+])',
      },
      {
        action: 'bring-forward',
        label: 'Forward',
        title: 'Bring forward (Cmd/Ctrl+])',
      },
      {
        action: 'send-backward',
        label: 'Backward',
        title: 'Send backward (Cmd/Ctrl+[)',
      },
      {
        action: 'send-to-back',
        label: 'Back',
        title: 'Send to back (Cmd/Ctrl+Shift+[)',
      },
    ];
    actions.forEach((item) => {
      const btn = createElement('button', {
        className: 'vd-flowchart-btn vd-flowchart-action-btn',
        text: item.label,
        title: item.title,
        disabled,
      });
      btn.setAttribute('type', 'button');
      btn.setAttribute('data-arrange-action', item.action);
      grid.appendChild(btn);
    });
    return grid;
  };

  proto.buildInspectorAlignRow = function buildInspectorAlignRow(
    nodeCount,
    disabled = this.readonly,
  ) {
    const wrap = createElement('div', { className: 'vd-flowchart-inspector-stack' });
    const alignGrid = createElement('div', { className: 'vd-flowchart-action-grid' });
    const alignments = [
      { action: 'left', label: 'Left', title: 'Align left edges' },
      { action: 'center', label: 'Center', title: 'Align horizontal centers' },
      { action: 'right', label: 'Right', title: 'Align right edges' },
      { action: 'top', label: 'Top', title: 'Align top edges' },
      { action: 'middle', label: 'Middle', title: 'Align vertical centers' },
      { action: 'bottom', label: 'Bottom', title: 'Align bottom edges' },
    ];
    alignments.forEach((item) => {
      const btn = createElement('button', {
        className: 'vd-flowchart-btn vd-flowchart-action-btn',
        text: item.label,
        title: item.title,
        disabled: disabled || nodeCount < 2,
      });
      btn.setAttribute('type', 'button');
      btn.setAttribute('data-align-action', item.action);
      alignGrid.appendChild(btn);
    });
    wrap.appendChild(createField(this.t('fieldAlign', 'Align'), alignGrid));

    const distributeGrid = createElement('div', { className: 'vd-flowchart-action-grid' });
    [
      { action: 'horizontal', label: 'Distribute H', title: 'Distribute horizontally' },
      { action: 'vertical', label: 'Distribute V', title: 'Distribute vertically' },
    ].forEach((item) => {
      const btn = createElement('button', {
        className: 'vd-flowchart-btn vd-flowchart-action-btn',
        text: item.label,
        title: item.title,
        disabled: disabled || nodeCount < 3,
      });
      btn.setAttribute('type', 'button');
      btn.setAttribute('data-distribute-action', item.action);
      distributeGrid.appendChild(btn);
    });
    wrap.appendChild(createField(this.t('fieldDistribute', 'Distribute'), distributeGrid));
    return wrap;
  };

  proto.buildInspectorUtilityRow = function buildInspectorUtilityRow({
    showLock = true,
    locked = false,
    disabled = this.readonly,
  } = {}) {
    const grid = createElement('div', { className: 'vd-flowchart-action-grid' });
    if (showLock) {
      const lockBtn = createElement('button', {
        className: `vd-flowchart-btn vd-flowchart-action-btn${locked ? ' is-active' : ''}`,
        text: locked ? this.t('unlock', 'Unlock') : this.t('lock', 'Lock'),
        title: 'Toggle node lock (Cmd/Ctrl+L)',
        disabled,
      });
      lockBtn.setAttribute('type', 'button');
      lockBtn.setAttribute('data-lock-toggle', '');
      lockBtn.setAttribute('aria-pressed', locked ? 'true' : 'false');
      grid.appendChild(lockBtn);
    }
    const resetBtn = createElement('button', {
      className: 'vd-flowchart-btn vd-flowchart-action-btn',
      text: this.t('resetColor', 'Reset color'),
      title: 'Reset to theme default color',
      disabled,
    });
    resetBtn.setAttribute('type', 'button');
    resetBtn.setAttribute('data-color-reset', '');
    grid.appendChild(resetBtn);
    return grid;
  };

  proto.renderSelectionPanel = function renderSelectionPanel() {
    clearChildren(this.selectionFields);
    this.deleteButton.disabled = this.readonly || !this.selection;

    if (!this.selection) {
      this.selectionMeta.textContent = this.t('nothingSelected', 'Nothing selected');
      this.selectionFields.appendChild(
        createElement('p', {
          className: 'vd-flowchart-selection-empty',
          text: this.t('selectHint', 'Select a node or edge to edit it.'),
        }),
      );
      return;
    }

    if (this.hasMultiSelection()) {
      const selectedIds = this.getSelectedNodeIds();
      const selectedNodes = selectedIds.map((id) => this.findNode(id)).filter(Boolean);
      const allLocked = selectedNodes.length > 0 && selectedNodes.every((n) => n.locked);
      this.deleteButton.disabled = this.readonly || allLocked;
      const sharedColor =
        selectedNodes.length > 0 &&
        selectedNodes.every((n) => (n.color || 'default') === (selectedNodes[0].color || 'default'))
          ? selectedNodes[0].color || 'default'
          : '';

      this.selectionMeta.textContent = this.t(
        'nodesSelected',
        this.selectedNodeIds.size,
        `${this.selectedNodeIds.size} nodes selected`,
      );
      this.selectionFields.appendChild(
        createElement('p', {
          className: 'vd-flowchart-selection-empty',
          text: this.t(
            'multiHint',
            'Drag, nudge with Alt+Arrow, copy, duplicate, or delete them together.',
          ),
        }),
      );
      this.selectionFields.appendChild(
        createField(
          this.t('fieldColorPreset', 'Color preset'),
          this.buildInspectorColorSwatches(sharedColor, this.readonly),
        ),
      );
      this.selectionFields.appendChild(
        this.buildInspectorAlignRow(selectedNodes.length, this.readonly),
      );
      this.selectionFields.appendChild(
        createField(
          this.t('fieldLayerOrder', 'Layer order'),
          this.buildInspectorArrangeRow(this.readonly),
        ),
      );
      this.selectionFields.appendChild(
        this.buildInspectorUtilityRow({
          showLock: true,
          locked: allLocked,
          disabled: this.readonly,
        }),
      );
      return;
    }

    if (this.selection.kind === 'node') {
      const node = this.findNode(this.selection.id);
      if (!node) {
        this.selection = null;
        this.renderSelectionPanel();
        return;
      }

      const isLocked = Boolean(node.locked);
      this.deleteButton.disabled = this.readonly || isLocked;
      this.selectionMeta.textContent = `Node ${node.id} · ${node.type} · ${Math.round(node.x)}, ${Math.round(node.y)}${isLocked ? ' · locked' : ''}`;
      const typeSelect = createElement('select', { disabled: this.readonly || isLocked });
      typeSelect.setAttribute('data-field', 'node-type');
      listNodeTypes().forEach((type) => {
        const option = createElement('option', {
          value: type,
          text: getNodeSpec(type)?.label || type.replace('-', ' '),
        });
        option.value = type;
        option.selected = type === node.type;
        typeSelect.appendChild(option);
      });

      const textArea = createElement('textarea', {
        value: node.text,
        rows: 5,
        disabled: this.readonly || isLocked,
      });
      textArea.setAttribute('data-field', 'node-text');

      const widthInput = createElement('input', {
        value: node.width,
        type: 'number',
        disabled: this.readonly || isLocked,
      });
      widthInput.setAttribute('data-field', 'node-width');
      widthInput.setAttribute('min', String(this.minNodeSize));
      widthInput.setAttribute('max', String(this.maxNodeSize));

      const heightInput = createElement('input', {
        value: node.height,
        type: 'number',
        disabled: this.readonly || isLocked,
      });
      heightInput.setAttribute('data-field', 'node-height');
      heightInput.setAttribute('min', String(this.minNodeSize));
      heightInput.setAttribute('max', String(this.maxNodeSize));

      this.selectionFields.appendChild(createField(this.t('fieldType', 'Type'), typeSelect));
      if (isNodeTextEditable(node)) {
        this.selectionFields.appendChild(createField(this.t('fieldText', 'Text'), textArea));
      }

      if (isNodeResizable(node)) {
        const sizeGrid = createElement('div', { className: 'vd-flowchart-field-grid' });
        sizeGrid.appendChild(createField(this.t('fieldWidth', 'Width'), widthInput));
        sizeGrid.appendChild(createField(this.t('fieldHeight', 'Height'), heightInput));
        this.selectionFields.appendChild(sizeGrid);
      } else {
        this.selectionFields.appendChild(
          createElement('p', {
            className: 'vd-flowchart-selection-empty',
            text: this.t('junctionNote', 'Junctions stay fixed-size and do not carry inline text.'),
          }),
        );
      }

      this.selectionFields.appendChild(
        createField(
          this.t('fieldColorPreset', 'Color preset'),
          this.buildInspectorColorSwatches(node.color || 'default', this.readonly || isLocked),
        ),
      );

      const customColorsGrid = createElement('div', { className: 'vd-flowchart-field-grid' });
      const fillInput = createElement('input', {
        value: node.fill || '',
        type: 'text',
        disabled: this.readonly || isLocked,
      });
      fillInput.setAttribute('data-field', 'node-fill');
      fillInput.setAttribute('placeholder', this.t('fillPlaceholder', 'Fill (e.g. #dbeafe)'));

      const strokeInput = createElement('input', {
        value: node.stroke || '',
        type: 'text',
        disabled: this.readonly || isLocked,
      });
      strokeInput.setAttribute('data-field', 'node-stroke');
      strokeInput.setAttribute('placeholder', this.t('strokePlaceholder', 'Stroke (e.g. #2563eb)'));

      const textColorInput = createElement('input', {
        value: node.textColor || '',
        type: 'text',
        disabled: this.readonly || isLocked,
      });
      textColorInput.setAttribute('data-field', 'node-text-color');
      textColorInput.setAttribute(
        'placeholder',
        this.t('textColorPlaceholder', 'Text (e.g. #1e3a8a)'),
      );

      customColorsGrid.appendChild(createField(this.t('fieldFill', 'Fill'), fillInput));
      customColorsGrid.appendChild(createField(this.t('fieldBorder', 'Border'), strokeInput));
      this.selectionFields.appendChild(customColorsGrid);
      this.selectionFields.appendChild(
        createField(this.t('fieldTextColor', 'Text color'), textColorInput),
      );

      this.selectionFields.appendChild(
        createField(
          this.t('fieldLayerOrder', 'Layer order'),
          this.buildInspectorArrangeRow(this.readonly),
        ),
      );
      this.selectionFields.appendChild(
        this.buildInspectorUtilityRow({
          showLock: true,
          locked: isLocked,
          disabled: this.readonly,
        }),
      );
      return;
    }

    const edge = this.findEdge(this.selection.id);
    if (!edge) {
      this.selection = null;
      this.renderSelectionPanel();
      return;
    }

    const edgeStyleName = normalizeEdgeStrokeStyle(edge.strokeStyle);
    this.selectionMeta.textContent = `Edge ${edge.id} · ${edge.route} · ${formatNumber(edge.strokeWidth)}px · ${edge.startMarker} → ${edge.endMarker}`;

    const routeSelect = createElement('select', { disabled: this.readonly });
    routeSelect.setAttribute('data-field', 'edge-route');
    listEdgeRoutes().forEach((route) => {
      const option = createElement('option', {
        value: route.name,
        text: route.label,
      });
      option.value = route.name;
      option.selected = route.name === edge.route;
      routeSelect.appendChild(option);
    });

    const startSelect = createElement('select', { disabled: this.readonly });
    startSelect.setAttribute('data-field', 'edge-start-marker');
    FLOWCHART_EDGE_MARKERS.forEach((marker) => {
      const option = createElement('option', { value: marker, text: marker });
      option.value = marker;
      option.selected = marker === edge.startMarker;
      startSelect.appendChild(option);
    });

    const endSelect = createElement('select', { disabled: this.readonly });
    endSelect.setAttribute('data-field', 'edge-end-marker');
    FLOWCHART_EDGE_MARKERS.forEach((marker) => {
      const option = createElement('option', { value: marker, text: marker });
      option.value = marker;
      option.selected = marker === edge.endMarker;
      endSelect.appendChild(option);
    });

    const widthSelect = createElement('select', { disabled: this.readonly });
    widthSelect.setAttribute('data-field', 'edge-stroke-preset');
    EDGE_STROKE_PRESETS.forEach((preset) => {
      const option = createElement('option', { value: preset.id, text: preset.label });
      option.value = preset.id;
      option.selected = preset.id === getStrokePresetId(edge.strokeWidth);
      widthSelect.appendChild(option);
    });

    const strokeStyleSelect = createElement('select', { disabled: this.readonly });
    strokeStyleSelect.setAttribute('data-field', 'edge-stroke-style');
    FLOWCHART_EDGE_STROKE_STYLES.forEach((style) => {
      const option = createElement('option', {
        value: style,
        text: FLOWCHART_EDGE_STROKE_STYLE_LABELS[style] || style,
      });
      option.value = style;
      option.selected = style === edgeStyleName;
      strokeStyleSelect.appendChild(option);
    });

    const labelInput = createElement('textarea', {
      value: edge.label,
      rows: 4,
      disabled: this.readonly,
    });
    labelInput.setAttribute('data-field', 'edge-label');

    const markerGrid = createElement('div', { className: 'vd-flowchart-field-grid' });
    markerGrid.appendChild(createField(this.t('fieldRoute', 'Route'), routeSelect));
    markerGrid.appendChild(createField(this.t('fieldWeight', 'Weight'), widthSelect));
    markerGrid.appendChild(createField(this.t('fieldStyle', 'Style'), strokeStyleSelect));
    markerGrid.appendChild(createField(this.t('fieldStart', 'Start'), startSelect));
    markerGrid.appendChild(createField(this.t('fieldEnd', 'End'), endSelect));
    this.selectionFields.appendChild(markerGrid);
    this.selectionFields.appendChild(createField(this.t('fieldLabel', 'Label'), labelInput));

    const activeEdgePreset =
      edge.color && FLOWCHART_COLOR_PRESET_SET.has(edge.color) ? edge.color : 'default';
    this.selectionFields.appendChild(
      createField(
        this.t('fieldColorPreset', 'Color preset'),
        this.buildInspectorColorSwatches(activeEdgePreset, this.readonly),
      ),
    );

    const edgeColorInput = createElement('input', {
      value: edge.color && !FLOWCHART_COLOR_PRESET_SET.has(edge.color) ? edge.color : '',
      type: 'text',
      disabled: this.readonly,
    });
    edgeColorInput.setAttribute('data-field', 'edge-color');
    edgeColorInput.setAttribute(
      'placeholder',
      this.t('customColorPlaceholder', 'Custom color (e.g. #2563eb)'),
    );
    this.selectionFields.appendChild(
      createField(this.t('fieldCustomColor', 'Custom color'), edgeColorInput),
    );

    this.selectionFields.appendChild(
      createField(
        this.t('fieldLayerOrder', 'Layer order'),
        this.buildInspectorArrangeRow(this.readonly),
      ),
    );
    this.selectionFields.appendChild(
      this.buildInspectorUtilityRow({ showLock: false, disabled: this.readonly }),
    );
  };

  // Cached per mutation epoch + viewport (both parts of toJSON()): a render
  // right after emitChange reuses the string instead of re-serializing 10k
  // nodes twice per mutation.
  proto.syncJsonTextarea = function syncJsonTextarea(force = false) {
    if (!this.jsonTextarea) return;
    if (!force && document.activeElement === this.jsonTextarea) {
      return;
    }
    const viewport = this.documentData.viewport;
    const key = `${this.mutationEpoch}|${viewport.x}|${viewport.y}|${viewport.scale}`;
    if (!force && this.jsonCacheKey === key && this.jsonCacheText != null) {
      if (this.jsonTextarea.value !== this.jsonCacheText) {
        this.jsonTextarea.value = this.jsonCacheText;
      }
      return;
    }
    const text = JSON.stringify(this.toJSON(), null, 2);
    this.jsonCacheText = text;
    this.jsonCacheKey = key;
    this.jsonTextarea.value = text;
  };
}
