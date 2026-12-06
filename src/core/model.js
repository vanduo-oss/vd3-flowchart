// Document model, version gate, sanitizers, shared registries (node types,
// edge routes, layouts, tools, migrators) and the DOM/geometry helpers every
// other core module builds on. Lowest layer: nothing in core/ imports it
// except upward (history/selection/viewport/edges/nodes/render/.../index).

export const SVG_NS = 'http://www.w3.org/2000/svg';

export const DEFAULT_GRID_SIZE = 24;

export const DEFAULT_MIN_SCALE = 0.35;

export const DEFAULT_MAX_SCALE = 3;

export const DEFAULT_MIN_NODE_SIZE = 56;

export const DEFAULT_MAX_NODE_SIZE = 420;

export const DEFAULT_WORLD_EXTENT = 12000;

export const WIDE_WORLD_EXTENT = 240000;

export const MAX_NODES = 10000;

export const MAX_EDGES = 10000;

export const DEFAULT_EDGE_STROKE_WIDTH = 2.25;

export const MIN_EDGE_STROKE_WIDTH = 1.25;

export const MAX_EDGE_STROKE_WIDTH = 6;

export const EDGE_STROKE_PRESETS = [
  { id: 'thin', label: 'Thin', width: 1.75 },
  { id: 'medium', label: 'Medium', width: DEFAULT_EDGE_STROKE_WIDTH },
  { id: 'bold', label: 'Bold', width: 3.5 },
];

export const VD_FLOWCHART_VERSION = '2.0.0';

export const FLOWCHART_DOCUMENT_VERSION = '1.4.0';

export const FLOWCHART_NODE_TYPES = [
  'rounded-rect',
  'rect',
  'diamond',
  'circle',
  'textbox',
  'label',
  'junction',
];

export const FLOWCHART_PORTS = ['top', 'right', 'bottom', 'left'];

export const FLOWCHART_EDGE_MARKERS = ['none', 'arrow', 'dot'];

export const FLOWCHART_EDGE_ROUTES = ['curve', 'straight', 'orthogonal', 'step', 'bus'];

export const FLOWCHART_GRID_LINES = ['none', 'minor', 'major'];

export const FLOWCHART_THEMES = ['light', 'dark', 'auto'];

/** System-clipboard MIME type carrying a flowchart JSON document. */
export const FLOWCHART_CLIPBOARD_MIME = 'application/vnd.vd3-flowchart+json';

/** Padding (world units) a container keeps around its children: header on top. */
export const CONTAINER_PADDING = { left: 16, top: 40, right: 16, bottom: 16 };

export const FLOWCHART_EDGE_STROKE_STYLES = ['solid', 'dashed', 'dotted', 'animated'];

export const FLOWCHART_COLOR_PRESETS = [
  'default',
  'primary',
  'secondary',
  'success',
  'warning',
  'danger',
  'info',
  'violet',
  'teal',
  'orange',
  'pink',
  'neutral',
];

export const FLOWCHART_NODE_ALIGNMENTS = ['left', 'center', 'right', 'top', 'middle', 'bottom'];

export const FLOWCHART_DISTRIBUTE_AXES = ['horizontal', 'vertical'];

export const FLOWCHART_KEYBOARD_SHORTCUTS = ['mindmap', 'basic'];

export const FLOWCHART_COLOR_PRESET_LABELS = {
  default: 'Default',
  primary: 'Primary',
  secondary: 'Secondary',
  success: 'Success',
  warning: 'Warning',
  danger: 'Danger',
  info: 'Info',
  violet: 'Violet',
  teal: 'Teal',
  orange: 'Orange',
  pink: 'Pink',
  neutral: 'Neutral',
};

export const FLOWCHART_COLOR_PRESET_SET = new Set(FLOWCHART_COLOR_PRESETS);

export const FLOWCHART_COLOR_PRESET_FALLBACKS = {
  primary: { fill: '#dbeafe', stroke: '#2563eb', text: '#1e3a8a', edge: '#2563eb' },
  secondary: { fill: '#e0e7ff', stroke: '#4f46e5', text: '#312e81', edge: '#4f46e5' },
  success: { fill: '#dcfce7', stroke: '#16a34a', text: '#14532d', edge: '#16a34a' },
  warning: { fill: '#fef3c7', stroke: '#d97706', text: '#78350f', edge: '#d97706' },
  danger: { fill: '#fee2e2', stroke: '#dc2626', text: '#7f1d1d', edge: '#dc2626' },
  info: { fill: '#e0f2fe', stroke: '#0284c7', text: '#0c4a6e', edge: '#0284c7' },
  violet: { fill: '#f3e8ff', stroke: '#9333ea', text: '#581c87', edge: '#9333ea' },
  teal: { fill: '#ccfbf1', stroke: '#0d9488', text: '#134e4a', edge: '#0d9488' },
  orange: { fill: '#ffedd5', stroke: '#ea580c', text: '#7c2d12', edge: '#ea580c' },
  pink: { fill: '#fce7f3', stroke: '#db2777', text: '#831843', edge: '#db2777' },
  neutral: { fill: '#f1f5f9', stroke: '#64748b', text: '#1e293b', edge: '#64748b' },
};

export const FLOWCHART_EDGE_STROKE_STYLE_LABELS = {
  solid: 'Solid',
  dashed: 'Dashed',
  dotted: 'Dotted',
  animated: 'Animated flow',
};

export function normalizeKeyboardShortcuts(value) {
  return value === 'basic' ? 'basic' : 'mindmap';
}

export function normalizeColorPreset(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim().toLowerCase();
  return FLOWCHART_COLOR_PRESETS.includes(trimmed) && trimmed !== 'default' ? trimmed : '';
}

export function sanitizeCssColor(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed || trimmed === 'default') return '';
  if (trimmed.length > 64 || /\\/.test(trimmed)) return '';
  if (/[;{}<>"'`]/.test(trimmed) || /url\s*\(|expression\s*\(|javascript\s*:/i.test(trimmed)) {
    return '';
  }
  if (!/^[#a-z0-9(),.%\s/+-]+$/i.test(trimmed)) return '';
  return trimmed;
}

export function normalizeEdgeColor(value) {
  const preset = normalizeColorPreset(value);
  if (preset) return preset;
  return sanitizeCssColor(value);
}

export function normalizeEdgeStrokeStyle(value) {
  return FLOWCHART_EDGE_STROKE_STYLES.includes(value) && value !== 'solid' ? value : 'solid';
}

export function resolveEdgeColorValue(color) {
  if (!color || color === 'default') return 'var(--vd-flowchart-accent)';
  if (FLOWCHART_COLOR_PRESETS.includes(color)) {
    return `var(--vd-flowchart-palette-${color}-edge)`;
  }
  return color;
}

export const DEFAULT_EDGE_ROUTE = 'curve';

export let flowchartId = 0;

export function nextId(prefix) {
  flowchartId += 1;
  return `${prefix}-${flowchartId}`;
}

export function hasWindow() {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

// Frame scheduler for rAF-batched rendering. Returns a rAF wrapper only in a
// real browser frame loop: jsdom implements rAF (pretendToBeVisual) but has no
// frame loop, so tests keep the 1.6.1 synchronous render there; SSR has no
// rAF at all. Anything else (null) means renders run synchronously.
export function resolveFrameScheduler() {
  if (typeof requestAnimationFrame !== 'function') return null;
  const ua = typeof navigator !== 'undefined' ? String(navigator.userAgent || '') : '';
  if (/jsdom/i.test(ua)) return null;
  return (callback) => requestAnimationFrame(callback);
}

// Bump the mutation epoch: invalidates the cached hidden set and the spatial
// index. Called from the mutation funnels (emitBeforeChange / emitChange /
// load) so every model mutation invalidates both caches exactly once per step.
export function bumpMutationEpoch(editor) {
  editor.mutationEpoch = (editor.mutationEpoch || 0) + 1;
}

// Cached canvas size for hot paths (render, minimap, culling). Reading
// clientWidth forces a synchronous reflow — expensive with a large JSON
// textarea — so the render path uses the cached size kept fresh by the
// ResizeObserver / window-resize handler; it re-measures only while the cache
// is still zero (first render, or a test that stubs clientWidth later).
export function canvasSizeOf(editor) {
  if (!editor.canvasSize || (!editor.canvasSize.width && !editor.canvasSize.height)) {
    editor.measureCanvas?.();
  }
  return editor.canvasSize || { width: 0, height: 0 };
}

export function isElement(value) {
  return hasWindow() && value instanceof Element;
}

export function isPlainObject(value) {
  return Boolean(value) && Object.prototype.toString.call(value) === '[object Object]';
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function toFiniteNumber(value, fallback) {
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
}

export function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function formatNumber(value) {
  return Number(value.toFixed(2));
}

export function formatScale(value) {
  return Number(toFiniteNumber(value, 1).toFixed(4));
}

export function normalizeBoundPair(min, max, fallbackMin, fallbackMax) {
  const low = Number(min);
  const high = Number(max);
  if (!Number.isFinite(low) || !Number.isFinite(high) || low <= 0 || high <= 0 || low >= high) {
    return { min: fallbackMin, max: fallbackMax };
  }
  return { min: low, max: high };
}

export function sanitizeId(value) {
  if (value == null) return '';
  return String(value).trim();
}

export function resolveElement(target) {
  if (!hasWindow()) {
    throw new Error('Vanduo Flowchart requires a browser DOM target.');
  }
  if (typeof target === 'string') {
    const el = document.querySelector(target);
    if (!el) throw new Error(`Flowchart target not found: ${target}`);
    return el;
  }
  if (isElement(target)) return target;
  throw new Error('Flowchart target must be an Element or selector string.');
}

export function createElement(tagName, options = {}) {
  const element = document.createElement(tagName);
  if (options.className) element.className = options.className;
  if (options.text != null) element.textContent = String(options.text);
  if (options.type) element.type = options.type;
  if (options.value != null) element.value = String(options.value);
  if (options.placeholder != null) element.placeholder = String(options.placeholder);
  if (options.title != null) element.title = String(options.title);
  if (options.rows != null) element.rows = Number(options.rows);
  if (options.disabled) element.disabled = true;
  if (options.tabIndex != null) element.tabIndex = Number(options.tabIndex);
  return element;
}

export function svgEl(name, attrs = {}) {
  const element = document.createElementNS(SVG_NS, name);
  Object.entries(attrs).forEach(([key, value]) => {
    if (value != null) {
      element.setAttribute(key, String(value));
    }
  });
  return element;
}

export function clearChildren(element) {
  while (element.firstChild) {
    element.removeChild(element.firstChild);
  }
}

export function ensureUniqueId(preferred, prefix, usedIds) {
  let candidate = sanitizeId(preferred) || nextId(prefix);
  while (usedIds.has(candidate)) {
    candidate = nextId(prefix);
  }
  usedIds.add(candidate);
  return candidate;
}

export function normalizeNodeType(type) {
  // FLOWCHART_NODE_TYPES is advisory: plugin-registered types pass through,
  // anything else falls back to rounded-rect (load() warns — see normalizeNode).
  return FLOWCHART_NODE_TYPES.includes(type) || nodeTypeRegistry.has(type) ? type : 'rounded-rect';
}

// --- Ports v2 ---------------------------------------------------------------
// A port entry is { id, side, label?, maxConnections?, x?, y? }: `id` is what
// edges reference (default ports use the side as id), `side` anchors it,
// `label` renders next to the handle, `maxConnections` caps incident edges,
// and x/y are optional local-coordinate overrides for the anchor.
export function normalizePortEntry(entry) {
  if (typeof entry === 'string') {
    return FLOWCHART_PORTS.includes(entry) ? { id: entry, side: entry } : null;
  }
  if (!isPlainObject(entry)) return null;
  const side = FLOWCHART_PORTS.includes(entry.side)
    ? entry.side
    : FLOWCHART_PORTS.includes(entry.id)
      ? entry.id
      : null;
  if (!side) return null;
  const port = { id: sanitizeId(entry.id) || side, side };
  if (typeof entry.label === 'string' && entry.label.trim()) {
    port.label = entry.label.trim().slice(0, 48);
  }
  const maxConnections = Number(entry.maxConnections);
  if (Number.isFinite(maxConnections) && maxConnections > 0) {
    port.maxConnections = Math.floor(maxConnections);
  }
  if (Number.isFinite(Number(entry.x))) port.x = formatNumber(Number(entry.x));
  if (Number.isFinite(Number(entry.y))) port.y = formatNumber(Number(entry.y));
  return port;
}

export function normalizePortList(raw) {
  if (!Array.isArray(raw)) return null;
  const ports = raw.map(normalizePortEntry).filter(Boolean);
  return ports.length ? ports : null;
}

// Connection ports of a node: a per-instance `node.ports` override wins, then
// the plugin-registered list of its type, otherwise the four built-in sides.
export function getNodePorts(node) {
  const override = normalizePortList(node?.ports);
  if (override) return override;
  const spec = getNodeSpec(node?.type);
  const ports = spec?.ports;
  const entries =
    typeof ports === 'function' ? ports(node) : Array.isArray(ports) ? ports : FLOWCHART_PORTS;
  const normalized = (entries || []).map(normalizePortEntry).filter(Boolean);
  return normalized.length ? normalized : FLOWCHART_PORTS.map((side) => ({ id: side, side }));
}

// The effective port entry for `portId` on `node` (id match, then side match).
export function getPortEntry(node, portId) {
  if (!node || portId == null) return null;
  const ports = getNodePorts(node);
  return (
    ports.find((entry) => entry.id === portId) ||
    ports.find((entry) => entry.side === portId) ||
    null
  );
}

// Ids an edge endpoint may reference on `node`: the side ports plus every
// declared port id.
export function getNodePortIds(node) {
  return new Set(getNodePorts(node).map((entry) => entry.id));
}

export function buildPortIdsByNode(nodes) {
  return new Map((nodes || []).map((node) => [node.id, getNodePortIds(node)]));
}

// Last-resort spec so lookups never return undefined when no type has been
// registered yet — e.g. a bundle that includes only this module (the /bpmn
// subpath entry before its side-effect registration loads, or a bare
// core/model.js import). Matches the registerNodeType defaults.
const FALLBACK_NODE_SPEC = {
  type: 'rounded-rect',
  label: 'rounded-rect',
  width: 180,
  height: 96,
  text: '',
  resizable: true,
  textEditable: true,
};

export function getNodeSpec(type) {
  return (
    nodeTypeRegistry.get(normalizeNodeType(type)) ||
    nodeTypeRegistry.get('rounded-rect') ||
    FALLBACK_NODE_SPEC
  );
}

// --- Plugin registries -------------------------------------------------------
// Node types, edge routes, layouts, and tools all live in module-level maps so
// plugins (installed via the `plugins` option / Vue prop) and the built-ins
// share one registration path. Migrators chain document versions forward.

const nodeTypeRegistry = new Map();
const edgeRouteRegistry = new Map();
const layoutRegistry = new Map();
const toolRegistry = new Map();
const migrationRegistry = new Map();

/**
 * Register a custom node type. `def`: { type, shape(node, ctx) -> SVG element
 * or { tag, attrs } descriptor, ports (sides or fn(node) -> [{ id, side, x, y }]),
 * defaultSize { width, height, text? }, resizable, textEditable, label? }.
 * Re-registering a type replaces it (built-ins included).
 */
export function registerNodeType(def) {
  if (!isPlainObject(def) || typeof def.type !== 'string' || !def.type.trim()) {
    throw new TypeError('registerNodeType expects { type, ... } with a non-empty type string.');
  }
  const type = def.type.trim();
  const defaultSize = isPlainObject(def.defaultSize) ? def.defaultSize : {};
  const spec = {
    type,
    label: typeof def.label === 'string' && def.label ? def.label : type,
    width: toFiniteNumber(defaultSize.width, 180),
    height: toFiniteNumber(defaultSize.height, 96),
    text: defaultSize.text == null ? '' : String(defaultSize.text),
    resizable: def.resizable !== false,
    textEditable: def.textEditable !== false,
    shape: def.shape,
    ports: def.ports,
  };
  for (const key of ['minWidth', 'minHeight', 'maxWidth', 'maxHeight']) {
    const value = Number(def[key]);
    if (Number.isFinite(value) && value > 0) spec[key] = value;
  }
  nodeTypeRegistry.set(type, spec);
  return spec;
}

export function getRegisteredNodeType(type) {
  return nodeTypeRegistry.get(type) || null;
}

export function listNodeTypes() {
  return [...nodeTypeRegistry.keys()];
}

/**
 * Register an edge route: `fn(from, to, ctx) -> points[]` (world points; the
 * path is rendered as a rounded polyline with the label at its midpoint) or a
 * `{ d, labelX, labelY }` object. `from`/`to` are `{ point, port, node }`.
 */
export function registerEdgeRoute(name, fn, meta = {}) {
  if (typeof name !== 'string' || !name.trim()) {
    throw new TypeError('registerEdgeRoute expects a non-empty route name.');
  }
  if (typeof fn !== 'function') {
    throw new TypeError(`registerEdgeRoute('${name}', fn) needs a function.`);
  }
  const key = name.trim();
  edgeRouteRegistry.set(key, {
    name: key,
    fn,
    label: typeof meta.label === 'string' && meta.label ? meta.label : key,
    builtin: Boolean(meta.builtin),
  });
  return edgeRouteRegistry.get(key);
}

export function getEdgeRouteDef(name) {
  return edgeRouteRegistry.get(name) || null;
}

export function listEdgeRoutes() {
  return [...edgeRouteRegistry.values()].map((route) => ({ name: route.name, label: route.label }));
}

/** Register a layout: `fn(documentData, options) -> Map<id, {x, y}>` (or a plain object). */
export function registerLayout(mode, fn, meta = {}) {
  if (typeof mode !== 'string' || !mode.trim()) {
    throw new TypeError('registerLayout expects a non-empty mode name.');
  }
  if (typeof fn !== 'function') {
    throw new TypeError(`registerLayout('${mode}', fn) needs a function.`);
  }
  const key = mode.trim();
  layoutRegistry.set(key, {
    mode: key,
    fn,
    label: typeof meta.label === 'string' && meta.label ? meta.label : key,
  });
  return layoutRegistry.get(key);
}

export function getLayoutDef(mode) {
  return layoutRegistry.get(mode) || null;
}

export function listLayouts() {
  return [...layoutRegistry.values()].map((layout) => ({ mode: layout.mode, label: layout.label }));
}

/**
 * Register a palette tool: `def` { label, icon?, onActivate?(editor),
 * onDeactivate?(editor) }. The built-in 'arrow' tool registers the same way.
 */
export function registerTool(name, def = {}) {
  if (typeof name !== 'string' || !name.trim()) {
    throw new TypeError('registerTool expects a non-empty tool name.');
  }
  const key = name.trim();
  const tool = {
    name: key,
    label: typeof def.label === 'string' && def.label ? def.label : key,
    icon: def.icon,
    onActivate: typeof def.onActivate === 'function' ? def.onActivate : null,
    onDeactivate: typeof def.onDeactivate === 'function' ? def.onDeactivate : null,
  };
  toolRegistry.set(key, tool);
  return tool;
}

export function getToolDef(name) {
  return toolRegistry.get(name) || null;
}

export function listTools() {
  return [...toolRegistry.values()];
}

function normalizeVersionKey(value) {
  const parsed = parseDocumentVersion(value);
  if (!parsed) throw new TypeError(`Invalid document version: ${String(value)}`);
  return `${parsed.major}.${parsed.minor}.${parsed.patch}`;
}

/**
 * Register a document migrator: `fn(doc) -> doc` applied when migrating from
 * version `from` to version `to` (both 'x.y.z'-style). Chains are walked by
 * migrateDocument().
 */
export function registerMigration(from, to, fn) {
  const fromKey = normalizeVersionKey(from);
  const toKey = normalizeVersionKey(to);
  if (typeof fn !== 'function') {
    throw new TypeError('registerMigration(from, to, fn) needs a function.');
  }
  migrationRegistry.set(`${fromKey}->${toKey}`, { from: fromKey, to: toKey, fn });
}

/**
 * Walk the registered migration chain from `json.version` to
 * FLOWCHART_DOCUMENT_VERSION within the same major version. Returns
 * { document, warnings }; the input is never mutated. Unknown majors (and
 * unsupported future versions) throw before anything is migrated.
 */
export function migrateDocument(json) {
  const warnings = [];
  let source = json;
  if (typeof source === 'string') {
    try {
      source = JSON.parse(source);
    } catch {
      throw new TypeError('Invalid flowchart JSON. The current document was not changed.');
    }
  }
  if (!isPlainObject(source)) {
    throw new TypeError('A flowchart document must be an object.');
  }
  const targetParsed = parseDocumentVersion(FLOWCHART_DOCUMENT_VERSION);
  if (source.version === undefined) {
    return { document: source, warnings };
  }
  const startParsed = parseDocumentVersion(source.version);
  if (!startParsed || !targetParsed || startParsed.major !== targetParsed.major) {
    throw new RangeError(
      `Unsupported flowchart document version: ${String(source.version)}. Supported through ${FLOWCHART_DOCUMENT_VERSION}.`,
    );
  }
  const target = normalizeVersionKey(FLOWCHART_DOCUMENT_VERSION);
  let document = deepClone(source);
  let current = normalizeVersionKey(source.version);
  const seen = new Set([current]);
  while (current !== target) {
    let step = null;
    for (const migration of migrationRegistry.values()) {
      if (migration.from === current) {
        step = migration;
        break;
      }
    }
    if (!step) {
      // No registered step from here: fine while the version is one load()
      // already accepts (older same-major versions upgrade in normalizeDocument).
      if (isSupportedDocumentVersion(current)) break;
      throw new RangeError(
        `Unsupported flowchart document version: ${String(source.version)}. Supported through ${FLOWCHART_DOCUMENT_VERSION}.`,
      );
    }
    const migrated = step.fn(document);
    if (migrated !== undefined) {
      if (!isPlainObject(migrated)) {
        throw new TypeError(`Migration ${step.from}->${step.to} must return a document object.`);
      }
      document = migrated;
    }
    warnings.push(`Migrated flowchart document from ${step.from} to ${step.to}.`);
    current = step.to;
    if (seen.has(current)) {
      throw new RangeError(`Migration chain loops at version ${current}.`);
    }
    seen.add(current);
  }
  return { document, warnings };
}

// Built-in migrator for the 2.0.0 release: the document format moves
// 1.3.0 -> 1.4.0. The 1.4.0 fields (node.parentId, node.ports, edge.points)
// are optional and additive — normalizeDocument() upgrades them anyway — so
// the step is identity plus the version field.
registerMigration('1.3.0', '1.4.0', (doc) => ({ ...doc, version: '1.4.0' }));

const PLUGIN_API = {
  registerNodeType,
  registerEdgeRoute,
  registerLayout,
  registerTool,
  registerMigration,
  migrateDocument,
};

/**
 * Install `plugins` on an editor. A plugin is `{ name?, install(editor, api) }`
 * or a bare `function (editor, api)`; `api` carries the register* functions.
 * Each plugin object installs at most once per editor.
 */
export function installPlugins(editor, plugins) {
  if (!Array.isArray(plugins) || !editor) return;
  for (const plugin of plugins) {
    if (!plugin || editor.installedPlugins?.has(plugin)) continue;
    editor.installedPlugins?.add(plugin);
    if (typeof plugin === 'function') plugin(editor, PLUGIN_API);
    else if (typeof plugin.install === 'function') plugin.install(editor, PLUGIN_API);
  }
}

/**
 * Middleware funnel for document mutations: `beforeChange` listeners run with
 * { reason, patch, document }; any listener returning false cancels the change
 * (the mutation is skipped and no `change` event fires).
 */
export function emitBeforeChange(editor, reason, patch = {}) {
  bumpMutationEpoch(editor);
  const listeners = editor.listeners?.beforeChange;
  if (!listeners || !listeners.size) return true;
  const payload = { reason, patch, document: editor.toJSON() };
  for (const listener of [...listeners]) {
    if (listener(payload) === false) return false;
  }
  return true;
}

export function nodeVisualScale(node) {
  if (!node || node.type === 'junction') return 1;
  const spec = getNodeSpec(node.type);
  const width = spec.width > 0 ? toFiniteNumber(node.width, spec.width) / spec.width : 1;
  const height = spec.height > 0 ? toFiniteNumber(node.height, spec.height) / spec.height : 1;
  return clamp(Math.min(1, width, height), 0.01, 1);
}

export function edgeVisualScale(fromNode, toNode) {
  if (fromNode && toNode) return Math.min(nodeVisualScale(fromNode), nodeVisualScale(toNode));
  if (fromNode) return nodeVisualScale(fromNode);
  if (toNode) return nodeVisualScale(toNode);
  return 1;
}

export function getNodeSizeBounds(type, sizeBounds) {
  const spec = getNodeSpec(type);
  const min = sizeBounds?.min ?? DEFAULT_MIN_NODE_SIZE;
  const max = sizeBounds?.max ?? DEFAULT_MAX_NODE_SIZE;
  return {
    minWidth: spec.minWidth ?? min,
    minHeight: spec.minHeight ?? min,
    maxWidth: spec.maxWidth ?? max,
    maxHeight: spec.maxHeight ?? max,
  };
}

export function clampNodeWidth(type, width, fallback, sizeBounds) {
  const bounds = getNodeSizeBounds(type, sizeBounds);
  return clamp(toFiniteNumber(width, fallback), bounds.minWidth, bounds.maxWidth);
}

export function clampNodeHeight(type, height, fallback, sizeBounds) {
  const bounds = getNodeSizeBounds(type, sizeBounds);
  return clamp(toFiniteNumber(height, fallback), bounds.minHeight, bounds.maxHeight);
}

export function isNodeResizable(nodeOrType) {
  if (isPlainObject(nodeOrType) && nodeOrType.locked) return false;
  const spec =
    typeof nodeOrType === 'string' ? getNodeSpec(nodeOrType) : getNodeSpec(nodeOrType?.type);
  return spec.resizable !== false;
}

export function isNodeTextEditable(nodeOrType) {
  if (isPlainObject(nodeOrType) && nodeOrType.locked) return false;
  const spec =
    typeof nodeOrType === 'string' ? getNodeSpec(nodeOrType) : getNodeSpec(nodeOrType?.type);
  return spec.textEditable !== false;
}

export function normalizeEdgeStrokeWidth(value) {
  const next = Number(value);
  if (!Number.isFinite(next)) return DEFAULT_EDGE_STROKE_WIDTH;
  return formatNumber(clamp(next, MIN_EDGE_STROKE_WIDTH, MAX_EDGE_STROKE_WIDTH));
}

export function getStrokePresetId(strokeWidth) {
  const match = EDGE_STROKE_PRESETS.find((preset) => Math.abs(preset.width - strokeWidth) < 0.01);
  return match?.id || 'medium';
}

export function getStrokePresetWidth(presetId) {
  const preset = EDGE_STROKE_PRESETS.find((item) => item.id === presetId);
  return preset?.width ?? DEFAULT_EDGE_STROKE_WIDTH;
}

export function normalizeViewport(viewport, scaleBounds) {
  const min = scaleBounds?.min ?? DEFAULT_MIN_SCALE;
  const max = scaleBounds?.max ?? DEFAULT_MAX_SCALE;
  return {
    x: formatNumber(toFiniteNumber(viewport?.x, 0)),
    y: formatNumber(toFiniteNumber(viewport?.y, 0)),
    scale: clamp(formatScale(toFiniteNumber(viewport?.scale, 1)), min, max),
  };
}

export function normalizeNode(rawNode, index, usedIds, sizeBounds, warnings) {
  const rawType = typeof rawNode?.type === 'string' ? rawNode.type.trim() : '';
  const type = normalizeNodeType(rawNode?.type);
  const spec = getNodeSpec(type);

  const node = {
    id: ensureUniqueId(rawNode?.id, 'node', usedIds),
    type,
    x: formatNumber(toFiniteNumber(rawNode?.x, index * 28)),
    y: formatNumber(toFiniteNumber(rawNode?.y, index * 18)),
    width: formatNumber(clampNodeWidth(type, rawNode?.width, spec.width, sizeBounds)),
    height: formatNumber(clampNodeHeight(type, rawNode?.height, spec.height, sizeBounds)),
    text: rawNode?.text == null ? spec.text : String(rawNode.text),
    data: isPlainObject(rawNode?.data) ? deepClone(rawNode.data) : {},
  };
  // Written only when true / non-default so unstyled nodes serialize identically to format 1.2.0 / 1.3.0 / 1.4.0.
  if (rawNode?.collapsed === true) node.collapsed = true;
  const color = normalizeColorPreset(rawNode?.color ?? rawNode?.data?.color);
  if (color) node.color = color;
  const fill = sanitizeCssColor(rawNode?.fill ?? rawNode?.data?.fill);
  if (fill) node.fill = fill;
  const stroke = sanitizeCssColor(rawNode?.stroke ?? rawNode?.data?.stroke);
  if (stroke) node.stroke = stroke;
  const textColor = sanitizeCssColor(rawNode?.textColor ?? rawNode?.data?.textColor);
  if (textColor) node.textColor = textColor;
  if (rawNode?.locked === true || rawNode?.data?.locked === true) node.locked = true;
  // Format extension (written only when non-default; document format 1.4.0):
  // containers/swimlanes reference their parent; ports v2 overrides the
  // type's port list per instance.
  const parentId = sanitizeId(rawNode?.parentId ?? rawNode?.data?.parentId);
  if (parentId && parentId !== node.id) node.parentId = parentId;
  const ports = normalizePortList(rawNode?.ports ?? rawNode?.data?.ports);
  if (ports) node.ports = ports;
  // Unknown types fall back to rounded-rect; warn only when no plugin claimed
  // the type (load() surfaces these via editor.loadWarnings).
  if (rawType && rawType !== type && !nodeTypeRegistry.has(rawType)) {
    warnings?.push(
      `Unknown node type "${rawType}" on node "${node.id}"; rendered as rounded-rect.`,
    );
  }
  return node;
}

// Drop parentId links that dangle or would create a parent cycle (the input is
// never mutated; nodes are already normalized clones here).
export function pruneInvalidParentLinks(nodes, warnings) {
  const ids = new Set(nodes.map((node) => node.id));
  const parentOf = new Map(nodes.map((node) => [node.id, node.parentId || null]));
  nodes.forEach((node) => {
    const parentId = node.parentId;
    if (!parentId) return;
    if (!ids.has(parentId)) {
      warnings?.push(
        `Node "${node.id}" references unknown parent "${parentId}"; parentId dropped.`,
      );
      delete node.parentId;
      return;
    }
    // Cycle walk with a visited set.
    const seen = new Set([node.id]);
    let cursor = parentId;
    while (cursor) {
      if (seen.has(cursor)) {
        warnings?.push(`Node "${node.id}" parentId cycle at "${cursor}"; parentId dropped.`);
        delete node.parentId;
        return;
      }
      seen.add(cursor);
      cursor = parentOf.get(cursor) || null;
    }
  });
}

export function computeHiddenNodeIds(nodes, edges) {
  const collapsed = new Set(nodes.filter((node) => node.collapsed).map((node) => node.id));
  if (!collapsed.size) return new Set();
  const outgoing = new Map(nodes.map((node) => [node.id, []]));
  edges.forEach((edge) => {
    if (edge.from.nodeId === edge.to.nodeId) return;
    outgoing.get(edge.from.nodeId)?.push(edge.to.nodeId);
  });
  // Containers generalize collapse: a collapsed lane hides its parentId children too.
  nodes.forEach((node) => {
    if (node.parentId && node.parentId !== node.id) {
      outgoing.get(node.parentId)?.push(node.id);
    }
  });

  const candidates = new Set();
  collapsed.forEach((rootId) => {
    const queue = [...(outgoing.get(rootId) || [])];
    for (let index = 0; index < queue.length; index += 1) {
      const id = queue[index];
      if (id === rootId || candidates.has(id)) continue;
      candidates.add(id);
      queue.push(...(outgoing.get(id) || []));
    }
  });

  const queue = nodes
    .filter((node) => !candidates.has(node.id) && !collapsed.has(node.id))
    .map((node) => node.id);
  for (let index = 0; index < queue.length; index += 1) {
    const id = queue[index];
    (outgoing.get(id) || []).forEach((childId) => {
      if (!candidates.has(childId)) return;
      candidates.delete(childId);
      if (!collapsed.has(childId)) queue.push(childId);
    });
  }
  return candidates;
}

export function normalizeEndpoint(rawEndpoint, fallbackPort, portIdsByNode = null) {
  const resolve = (nodeIdValue, port) => {
    if (FLOWCHART_PORTS.includes(port)) return port;
    // Ports v2: named port ids declared by the node's type or node.ports.
    if (nodeIdValue && portIdsByNode?.get(nodeIdValue)?.has(port)) return port;
    return fallbackPort;
  };
  if (typeof rawEndpoint === 'string') {
    return {
      nodeId: sanitizeId(rawEndpoint),
      port: fallbackPort,
    };
  }
  const nodeId = sanitizeId(rawEndpoint?.nodeId);
  return {
    nodeId,
    port: resolve(nodeId, rawEndpoint?.port),
  };
}

export function normalizeEdgeMarker(value) {
  return FLOWCHART_EDGE_MARKERS.includes(value) ? value : null;
}

export function normalizeEdgeRoute(value) {
  // FLOWCHART_EDGE_ROUTES is advisory; plugin-registered routes pass through.
  return FLOWCHART_EDGE_ROUTES.includes(value) || edgeRouteRegistry.has(value)
    ? value
    : DEFAULT_EDGE_ROUTE;
}

export function syncEdgeKind(edge) {
  edge.kind = edge.startMarker === 'none' && edge.endMarker === 'none' ? 'line' : 'arrow';
}

export function normalizeEndpointPort(port, fallbackPort, portIdsByNode, nodeId) {
  if (FLOWCHART_PORTS.includes(port)) return port;
  if (nodeId && portIdsByNode?.get(nodeId)?.has(port)) return port;
  return fallbackPort;
}

export function normalizePointsList(rawPoints) {
  if (!Array.isArray(rawPoints)) return null;
  const points = [];
  rawPoints.forEach((point) => {
    const x = Number(point?.x);
    const y = Number(point?.y);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      points.push({ x: formatNumber(x), y: formatNumber(y) });
    }
  });
  return points.length ? points : null;
}

export function normalizeEdge(rawEdge, index, nodeIds, usedIds, portIdsByNode = null) {
  const from = normalizeEndpoint(rawEdge?.from, 'right', portIdsByNode);
  const to = normalizeEndpoint(rawEdge?.to, 'left', portIdsByNode);
  if (!from.nodeId || !to.nodeId) return null;
  if (!nodeIds.has(from.nodeId) || !nodeIds.has(to.nodeId)) return null;
  if (
    !(FLOWCHART_PORTS.includes(from.port) || portIdsByNode?.get(from.nodeId)?.has(from.port)) ||
    !(FLOWCHART_PORTS.includes(to.port) || portIdsByNode?.get(to.nodeId)?.has(to.port))
  ) {
    return null;
  }

  const legacyKind = rawEdge?.kind === 'line' ? 'line' : 'arrow';
  const startMarker = normalizeEdgeMarker(rawEdge?.startMarker) ?? 'none';
  const endMarker =
    normalizeEdgeMarker(rawEdge?.endMarker) ?? (legacyKind === 'line' ? 'none' : 'arrow');

  const edge = {
    id: ensureUniqueId(rawEdge?.id, 'edge', usedIds),
    from,
    to,
    kind: legacyKind,
    startMarker,
    endMarker,
    strokeWidth: normalizeEdgeStrokeWidth(rawEdge?.strokeWidth),
    route: normalizeEdgeRoute(rawEdge?.route),
    label: rawEdge?.label == null ? '' : String(rawEdge.label),
    data: isPlainObject(rawEdge?.data) ? deepClone(rawEdge.data) : {},
  };
  const color = normalizeEdgeColor(rawEdge?.color ?? rawEdge?.data?.color);
  if (color) edge.color = color;
  const strokeStyle = normalizeEdgeStrokeStyle(rawEdge?.strokeStyle ?? rawEdge?.data?.strokeStyle);
  if (strokeStyle !== 'solid') edge.strokeStyle = strokeStyle;
  // Waypoints (written only when non-empty; rounded 2dp like other geometry).
  const points = normalizePointsList(rawEdge?.points ?? rawEdge?.data?.points);
  if (points) edge.points = points;
  syncEdgeKind(edge);
  return edge;
}

export function parseDocumentVersion(value) {
  const raw =
    typeof value === 'number' && Number.isFinite(value)
      ? String(value)
      : typeof value === 'string'
        ? value.trim()
        : '';
  const match = /^(\d+)(?:\.(\d+))?(?:\.(\d+))?$/.exec(raw);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2] ?? 0),
    patch: Number(match[3] ?? 0),
  };
}

export function isSupportedDocumentVersion(value) {
  const parsed = parseDocumentVersion(value);
  const max = parseDocumentVersion(FLOWCHART_DOCUMENT_VERSION);
  if (!parsed || !max || parsed.major !== max.major) return false;
  if (parsed.minor > max.minor) return false;
  if (parsed.minor === max.minor && parsed.patch > max.patch) return false;
  return true;
}

export function normalizeDocument(input, limits = {}) {
  let source = input;
  if (typeof source === 'string') {
    try {
      source = JSON.parse(source);
    } catch {
      throw new TypeError('Invalid flowchart JSON. The current document was not changed.');
    }
  }

  if (!isPlainObject(source)) {
    throw new TypeError('A flowchart document must be an object.');
  }
  if (source.version !== undefined && !isSupportedDocumentVersion(source.version)) {
    throw new RangeError(
      `Unsupported flowchart document version: ${String(source.version)}. Supported through ${FLOWCHART_DOCUMENT_VERSION}.`,
    );
  }
  for (const key of ['nodes', 'edges']) {
    if (source[key] !== undefined && !Array.isArray(source[key])) {
      throw new TypeError(`Flowchart ${key} must be an array.`);
    }
  }

  const usedNodeIds = new Set();
  // Bounded deserialization: truncate an untrusted document to MAX_NODES /
  // MAX_EDGES so a hostile doc loads bounded instead of freezing the tab.
  const nodes = (Array.isArray(source.nodes) ? source.nodes : [])
    .slice(0, MAX_NODES)
    .map((node, index) =>
      normalizeNode(node, index, usedNodeIds, limits.sizeBounds, limits.warnings),
    );
  pruneInvalidParentLinks(nodes, limits.warnings);
  const nodeIds = new Set(nodes.map((node) => node.id));
  // Ports v2: endpoint ports may reference a node's declared port ids.
  const portIdsByNode = buildPortIdsByNode(nodes);
  const usedEdgeIds = new Set();
  const edges = (Array.isArray(source.edges) ? source.edges : [])
    .slice(0, MAX_EDGES)
    .map((edge, index) => normalizeEdge(edge, index, nodeIds, usedEdgeIds, portIdsByNode))
    .filter(Boolean);

  return {
    version: FLOWCHART_DOCUMENT_VERSION,
    viewport: normalizeViewport(source.viewport, limits.scaleBounds),
    nodes,
    edges,
  };
}

// --- Containers / swimlanes (node.parentId) ---------------------------------
// Pure helpers over the node array; the editor-level auto-grow/drag-clamp
// lives in src/features/containers.js.
export function getChildrenByParent(nodes, parentId) {
  return (nodes || []).filter((node) => node.parentId === parentId);
}

export function getParentNodeById(nodes, nodeId) {
  const node = (nodes || []).find((item) => item.id === nodeId);
  if (!node?.parentId) return null;
  return (nodes || []).find((item) => item.id === node.parentId) || null;
}

// Ancestors of a node via parentId (for routing: an edge between members of a
// lane must not treat their container as an obstacle).
export function getAncestorIds(nodes, nodeId) {
  const ancestors = new Set();
  let cursor = getParentNodeById(nodes, nodeId);
  while (cursor && !ancestors.has(cursor.id)) {
    ancestors.add(cursor.id);
    cursor = getParentNodeById(nodes, cursor.id);
  }
  return ancestors;
}

export function isContainerNode(nodes, node) {
  if (!node) return false;
  return (
    getChildrenByParent(nodes, node.id).length > 0 ||
    node.data?.container === true ||
    node.data?.lane === true
  );
}

export function getBounds(nodes) {
  if (!nodes.length) {
    return { left: 0, top: 0, right: 0, bottom: 0 };
  }

  return nodes.reduce(
    (accumulator, node) => ({
      left: Math.min(accumulator.left, node.x),
      top: Math.min(accumulator.top, node.y),
      right: Math.max(accumulator.right, node.x + node.width),
      bottom: Math.max(accumulator.bottom, node.y + node.height),
    }),
    {
      left: Number.POSITIVE_INFINITY,
      top: Number.POSITIVE_INFINITY,
      right: Number.NEGATIVE_INFINITY,
      bottom: Number.NEGATIVE_INFINITY,
    },
  );
}

// Attaches the model methods to the editor prototype (mixin).
export function applyModelMethods(proto) {
  proto.findNode = function findNode(nodeId) {
    return this.documentData.nodes.find((node) => node.id === nodeId) || null;
  };

  proto.findEdge = function findEdge(edgeId) {
    return this.documentData.edges.find((edge) => edge.id === edgeId) || null;
  };

  proto.emit = function emit(eventName, payload) {
    const listeners = this.listeners[eventName];
    if (!listeners || !listeners.size) return;
    listeners.forEach((listener) => listener(payload));
  };

  proto.emitChange = function emitChange(reason, extra = {}) {
    bumpMutationEpoch(this);
    // Serialize the document once per mutation: the pretty string feeds the
    // history snapshot and the JSON textarea cache, the object feeds the event.
    const document = this.toJSON();
    const text = JSON.stringify(document, null, 2);
    const viewport = this.documentData.viewport;
    this.jsonCacheText = text;
    this.jsonCacheKey = `${this.mutationEpoch}|${viewport.x}|${viewport.y}|${viewport.scale}`;
    if (this.historyEnabled && !this.isApplyingHistory) {
      if (this.historyBatchDepth > 0) this.historyBatchDirty = true;
      else this.recordHistory(reason, text);
    }
    // In a real browser the JSON textarea update rides the queued render
    // instead of forcing a synchronous reflow of a multi-MB value per mutation;
    // without a frame scheduler (jsdom/SSR) it stays synchronous.
    if (this.renderScheduler) this.scheduleRender({ scene: false, inspector: false, json: true });
    else this.syncJsonTextarea();
    this.emit('change', {
      reason,
      document,
      ...extra,
    });
  };

  proto.emitViewportChange = function emitViewportChange(reason) {
    const payload = {
      reason,
      viewport: deepClone(this.documentData.viewport),
      document: this.toJSON(),
    };
    this.syncJsonTextarea();
    this.emit('viewport', payload);
    this.emit('change', payload);
  };

  proto.on = function on(eventName, callback) {
    if (!this.listeners[eventName]) {
      this.listeners[eventName] = new Set();
    }
    this.listeners[eventName].add(callback);
    return this;
  };

  proto.off = function off(eventName, callback) {
    this.listeners[eventName]?.delete(callback);
    return this;
  };

  proto.clear = function clear() {
    if (!emitBeforeChange(this, 'clear')) return this;
    this.stopTextEdit({ commit: false });
    this.activeTool = null;
    this.reconnectEdgeId = null;
    this.clipboard = null;
    this.documentData = normalizeDocument(
      {
        nodes: [],
        edges: [],
        viewport: { x: 0, y: 0, scale: 1 },
      },
      this.normalizationLimits(),
    );
    this.selection = null;
    this.render();
    this.emitChange('clear');
    return this;
  };

  proto.updateOptions = function updateOptions(options = {}) {
    if (this.destroyed) return this;
    if ('readonly' in options) {
      if (options.readonly && !this.readonly) {
        this.stopTextEdit({ commit: true });
        if (this.interaction) {
          const active = this.interaction;
          if (active.kind === 'drag-node' && active.origins) {
            active.origins.forEach((origin, id) => {
              const node = this.findNode(id);
              if (node) {
                node.x = origin.x;
                node.y = origin.y;
              }
            });
          } else if (active.kind === 'resize-node' && active.original) {
            const node = this.findNode(active.nodeId);
            if (node) {
              node.x = active.original.x;
              node.y = active.original.y;
              node.width = active.original.width;
              node.height = active.original.height;
            }
          }
          if (
            active.pointerId != null &&
            typeof this.canvasEl?.releasePointerCapture === 'function'
          ) {
            try {
              this.canvasEl.releasePointerCapture(active.pointerId);
            } catch {
              // Ignore if capture was not held.
            }
          }
          this.renderGuides([]);
          this.interaction = null;
          this.render({ inspector: false, json: false });
        }
        this.activeTool = null;
        this.reconnectEdgeId = null;
      }
      this.readonly = Boolean(options.readonly);
      if (this.readonly && this.colorPopoverOpen) {
        this.toggleColorPopover(false);
      }
      this.root.classList.toggle('vd-flowchart-readonly', this.readonly);
      this.arrangeSelect.disabled = this.readonly;
      if (this.colorButton) this.colorButton.disabled = this.readonly;
      this.clearButton.disabled = this.readonly;
      this.loadJsonButton.disabled = this.readonly;
    }
    if ('gridSize' in options) {
      this.gridSize = clamp(toFiniteNumber(options.gridSize, DEFAULT_GRID_SIZE), 12, 64);
      const pattern = this.svg.querySelector('pattern');
      pattern.setAttribute('width', this.gridSize);
      pattern.setAttribute('height', this.gridSize);
      pattern
        .querySelector('path')
        .setAttribute('d', `M ${this.gridSize} 0 L 0 0 0 ${this.gridSize}`);
    }
    // autoFit is a readiness preference, not a request to reset the camera.
    if ('autoFit' in options) this.autoFit = Boolean(options.autoFit);
    if ('keyboardShortcuts' in options) {
      this.keyboardShortcuts = normalizeKeyboardShortcuts(options.keyboardShortcuts);
    }
    if ('snapGuides' in options) this.snapGuides = options.snapGuides !== false;
    if ('snapToGrid' in options) this.snapToGrid = Boolean(options.snapToGrid);
    if ('gridLines' in options) {
      this.gridLines = FLOWCHART_GRID_LINES.includes(options.gridLines)
        ? options.gridLines
        : 'minor';
    }
    if ('theme' in options) {
      this.theme = FLOWCHART_THEMES.includes(options.theme) ? options.theme : null;
      this.applyTheme?.();
    }
    if ('labels' in options) {
      if (isPlainObject(options.labels)) {
        Object.assign(this.labels, options.labels);
      }
      this.syncChromeLabels?.();
    }
    if ('canConnect' in options) {
      this.canConnect = typeof options.canConnect === 'function' ? options.canConnect : null;
    }
    if ('autoJunction' in options) this.autoJunction = Boolean(options.autoJunction);
    if ('minimap' in options) this.setMinimapEnabled(options.minimap !== false);
    if ('autoLayout' in options) this.autoLayout = Boolean(options.autoLayout);
    if (
      'minScale' in options ||
      'maxScale' in options ||
      'minNodeSize' in options ||
      'maxNodeSize' in options
    ) {
      const nextScale = normalizeBoundPair(
        'minScale' in options ? options.minScale : this.minScale,
        'maxScale' in options ? options.maxScale : this.maxScale,
        DEFAULT_MIN_SCALE,
        DEFAULT_MAX_SCALE,
      );
      const nextSize = normalizeBoundPair(
        'minNodeSize' in options ? options.minNodeSize : this.minNodeSize,
        'maxNodeSize' in options ? options.maxNodeSize : this.maxNodeSize,
        DEFAULT_MIN_NODE_SIZE,
        DEFAULT_MAX_NODE_SIZE,
      );
      this.minScale = nextScale.min;
      this.maxScale = nextScale.max;
      this.minNodeSize = nextSize.min;
      this.maxNodeSize = nextSize.max;
      const clamped = clamp(
        formatScale(this.documentData.viewport.scale),
        this.minScale,
        this.maxScale,
      );
      if (clamped !== this.documentData.viewport.scale) {
        this.documentData.viewport.scale = clamped;
        this.pendingBoundsEvent = true;
      }
    }
    if ('plugins' in options) installPlugins(this, options.plugins);
    if ('layoutInWorker' in options) {
      this.layoutInWorker = options.layoutInWorker ?? false;
      this.layoutWorkerUrl =
        typeof options.layoutInWorker === 'string' ? options.layoutInWorker : null;
    }
    this.syncCanvasLabel();
    if (this.shortcutsHelpOpen) this.renderShortcutsHelp();
    if ('history' in options && (options.history !== false) !== this.historyEnabled) {
      this.historyEnabled = options.history !== false;
      this.history = [];
      this.historyIndex = -1;
      this.seedHistory();
    }
    if ('historyLimit' in options) {
      this.historyLimit = Math.max(1, Math.floor(toFiniteNumber(options.historyLimit, 100)));
      if (this.history.length > this.historyLimit) {
        const start = Math.max(0, this.historyIndex - this.historyLimit + 1);
        this.history = this.history.slice(start, start + this.historyLimit);
        this.historyIndex -= start;
      }
    }
    this.render();
    if (this.pendingBoundsEvent) {
      this.pendingBoundsEvent = false;
      this.emitViewportChange('viewport:bounds');
    }
    this.updateHistoryButtons();
    return this;
  };

  proto.load = function load(data, options = {}) {
    let input = data;
    const warnings = [];
    if (options.migrate) {
      // Runs the registered migration chain first; unknown majors throw here,
      // before the current document is touched.
      const migrated = migrateDocument(data);
      input = migrated.document;
      warnings.push(...migrated.warnings);
    }
    this.loadWarnings = warnings;
    const documentData = normalizeDocument(input, {
      ...this.normalizationLimits(),
      warnings,
    });
    if (options.silent && JSON.stringify(documentData) === JSON.stringify(this.documentData)) {
      return this;
    }
    this.stopTextEdit({ commit: false });
    this.activeTool = null;
    this.reconnectEdgeId = null;
    const previousSelection = this.selection;
    this.documentData = documentData;
    bumpMutationEpoch(this);
    this.selection = this.resolvePreservedSelection(previousSelection, options.preserveSelection);
    this.render();
    if (options.silent) {
      // Collaboration providers apply remote docs silently AND without a
      // history entry (fromProvider); Vue data sync keeps the 1.6.1 behavior.
      if (this.historyEnabled && !options.fromProvider) this.recordHistory('load');
    } else {
      this.emitChange('load');
    }
    return this;
  };

  proto.toJSON = function toJSON() {
    const doc = {
      version: FLOWCHART_DOCUMENT_VERSION,
      viewport: this.documentData.viewport,
      nodes: this.documentData.nodes,
      edges: this.documentData.edges,
    };
    // structuredClone is much faster than a JSON round-trip on large documents
    // and the normalized document is always clone-safe; fall back if it throws.
    if (typeof structuredClone === 'function') {
      try {
        return structuredClone(doc);
      } catch {
        /* fall through to the JSON round-trip */
      }
    }
    return deepClone(doc);
  };

  proto.destroy = function destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.cancelScheduledRender?.();
    this.terminateLayoutWorker?.();
    this.canvasObserver?.disconnect();
    this.canvasObserver = null;
    if (this.minimapFrame && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.minimapFrame);
    }
    this.minimapFrame = 0;
    if (this.readyFrame) {
      if (this.readyFrameIsTimeout) {
        clearTimeout(this.readyFrame);
      } else if (typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(this.readyFrame);
      }
      this.readyFrame = 0;
    }
    this.activeTool = null;
    this.stopTextEdit({ commit: false });
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.unbindEvents();
    this.sceneNodeMap?.clear();
    this.nodeElements?.clear();
    this.edgeElements?.clear();
    this.incidentEdges?.clear();
    this.element.innerHTML = '';
    this.element.classList.remove('vd-flowchart-host');
  };
}
