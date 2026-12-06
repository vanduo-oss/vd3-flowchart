// Node model: shapes/ports/handles geometry, text wrap, the node-type registry
// (built-ins register here), and node mutations.

import { computeLayout } from '../layout.js';
import {
  DIRECTION_PORTS,
  PORT_DIRECTIONS,
  oppositeDirection,
  placeBranchNode,
} from '../mindmap.js';
import {
  FLOWCHART_COLOR_PRESET_SET,
  canvasSizeOf,
  FLOWCHART_DISTRIBUTE_AXES,
  FLOWCHART_NODE_ALIGNMENTS,
  FLOWCHART_PORTS,
  clampNodeHeight,
  clampNodeWidth,
  computeHiddenNodeIds,
  deepClone,
  emitBeforeChange,
  formatNumber,
  getBounds,
  getChildrenByParent,
  getLayoutDef,
  getNodePorts,
  getNodeSpec,
  getPortEntry,
  isNodeTextEditable,
  isPlainObject,
  normalizeColorPreset,
  normalizeNode,
  normalizeNodeType,
  normalizePortList,
  registerNodeType,
  sanitizeCssColor,
  sanitizeId,
  svgEl,
  toFiniteNumber,
} from './model.js';

export const RESIZE_HANDLES = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];

export const CONNECTION_PORT_RADIUS = 6;

export const PORT_HANDLE_OFFSET = 12;

export const CONNECTION_PORT_HIT_RADIUS = 14;

export const PORT_CLICK_SLOP = 4;

export const RESIZE_HANDLE_SIZE = 9;

export const GUIDE_SNAP_DISTANCE = 6;

export const GUIDE_OVERHANG = 12;

export const COLLAPSE_TOGGLE_OFFSET = 36;

export const CONNECTION_CENTER_LOCK_RADIUS = 18;

export const RESIZE_PORT_GAP = 28;

export const DEFAULT_NODE_SPECS = {
  'rounded-rect': { width: 180, height: 96, text: 'Step' },
  rect: { width: 180, height: 96, text: 'Process' },
  diamond: { width: 184, height: 120, text: 'Decision' },
  circle: { width: 128, height: 128, text: 'Start' },
  textbox: { width: 240, height: 144, text: 'Notes' },
  label: { width: 180, height: 72, text: 'Label' },
  junction: {
    width: 28,
    height: 28,
    text: '',
    minWidth: 28,
    minHeight: 28,
    maxWidth: 28,
    maxHeight: 28,
    resizable: false,
    textEditable: false,
  },
};

// Built-in shape renderers, registered through registerNodeType like plugin
// shapes. Each returns the same SVG element the 1.x inline switch produced, so
// the DOM is byte-identical for built-in types.
function nodeShapeClass(node) {
  return `vd-flowchart-node-shape vd-flowchart-node-shape--${node.type}`;
}

export const BUILTIN_NODE_SHAPES = {
  'rounded-rect': (node) =>
    svgEl('rect', {
      class: nodeShapeClass(node),
      x: 0,
      y: 0,
      width: node.width,
      height: node.height,
      rx: 18,
      ry: 18,
    }),
  rect: (node) =>
    svgEl('rect', {
      class: nodeShapeClass(node),
      x: 0,
      y: 0,
      width: node.width,
      height: node.height,
      rx: 2,
      ry: 2,
    }),
  diamond: (node) =>
    svgEl('polygon', {
      class: nodeShapeClass(node),
      points: `${node.width / 2},0 ${node.width},${node.height / 2} ${node.width / 2},${node.height} 0,${node.height / 2}`,
    }),
  circle: (node) =>
    svgEl('ellipse', {
      class: nodeShapeClass(node),
      cx: node.width / 2,
      cy: node.height / 2,
      rx: node.width / 2,
      ry: node.height / 2,
    }),
  junction: (node) =>
    svgEl('circle', {
      class: nodeShapeClass(node),
      cx: node.width / 2,
      cy: node.height / 2,
      r: Math.min(node.width, node.height) / 2,
    }),
  textbox: (node) =>
    svgEl('rect', {
      class: nodeShapeClass(node),
      x: 0,
      y: 0,
      width: node.width,
      height: node.height,
      rx: 14,
      ry: 14,
    }),
  label: (node) =>
    svgEl('rect', {
      class: nodeShapeClass(node),
      x: 0,
      y: 0,
      width: node.width,
      height: node.height,
      rx: 0,
      ry: 0,
    }),
};

// Built-in node types register through the same public API as plugin types.
for (const [type, spec] of Object.entries(DEFAULT_NODE_SPECS)) {
  registerNodeType({
    type,
    label: type.replace('-', ' '),
    defaultSize: { width: spec.width, height: spec.height, text: spec.text },
    resizable: spec.resizable,
    textEditable: spec.textEditable,
    minWidth: spec.minWidth,
    minHeight: spec.minHeight,
    maxWidth: spec.maxWidth,
    maxHeight: spec.maxHeight,
    shape: BUILTIN_NODE_SHAPES[type],
  });
}

// Port normalization and the effective port list (node.ports override, then
// the type's declared ports, then the four built-in sides) live in model.js —
// re-exported here so existing import sites keep working.
export { getNodePorts, getPortEntry, normalizePortList } from './model.js';

export function splitLongToken(token, maxChars) {
  const result = [];
  let index = 0;
  while (index < token.length) {
    result.push(token.slice(index, index + maxChars));
    index += maxChars;
  }
  return result;
}

export function wrapText(text, maxChars) {
  const safeMaxChars = Math.max(6, maxChars);
  const lines = [];

  String(text || '')
    .split(/\r?\n/)
    .forEach((paragraph) => {
      const trimmed = paragraph.trim();
      if (!trimmed) {
        lines.push('');
        return;
      }

      let current = '';
      trimmed.split(/\s+/).forEach((word) => {
        if (word.length > safeMaxChars) {
          if (current) {
            lines.push(current);
            current = '';
          }
          splitLongToken(word, safeMaxChars).forEach((chunk) => lines.push(chunk));
          return;
        }

        const next = current ? `${current} ${word}` : word;
        if (next.length <= safeMaxChars) {
          current = next;
          return;
        }

        if (current) lines.push(current);
        current = word;
      });

      if (current) lines.push(current);
    });

  if (!lines.length) return [''];
  if (lines.length <= 6) return lines;

  const clipped = lines.slice(0, 6);
  clipped[5] =
    clipped[5].length > safeMaxChars - 3
      ? `${clipped[5].slice(0, safeMaxChars - 3)}...`
      : `${clipped[5]}...`;
  return clipped;
}

export function estimateChars(width) {
  return Math.max(8, Math.floor((width - 24) / 7));
}

export function getPortPosition(node, port) {
  // Ports v2: a named port resolves through the node's port list (local x/y
  // override, else its side anchor). Side ports keep the exact 1.6.1 geometry.
  if (node && !FLOWCHART_PORTS.includes(port)) {
    const entry = getPortEntry(node, port);
    if (entry) {
      if (entry.x != null && entry.y != null) {
        return { x: node.x + entry.x, y: node.y + entry.y };
      }
      port = entry.side;
    }
  }
  switch (port) {
    case 'top':
      return { x: node.x + node.width / 2, y: node.y };
    case 'right':
      return { x: node.x + node.width, y: node.y + node.height / 2 };
    case 'bottom':
      return { x: node.x + node.width / 2, y: node.y + node.height };
    case 'left':
    default:
      return { x: node.x, y: node.y + node.height / 2 };
  }
}

export function getPortHandlePosition(node, port, scale = 1) {
  const point = getPortPosition(node, port);
  const normal = getPortNormal(port);
  const offset = PORT_HANDLE_OFFSET / scale;
  return {
    x: formatNumber(point.x + normal.x * offset),
    y: formatNumber(point.y + normal.y * offset),
  };
}

export function getNearestPort(node, point) {
  return getNodePorts(node).reduce((best, entry) => {
    const portPoint =
      entry.x != null && entry.y != null
        ? { x: node.x + entry.x, y: node.y + entry.y }
        : getPortPosition(node, entry.side);
    const distance = Math.hypot(point.x - portPoint.x, point.y - portPoint.y);
    if (!best || distance < best.distance) {
      // Named ports report their id (default ports: id === side, unchanged).
      return { port: entry.id, point: portPoint, distance };
    }
    return best;
  }, null);
}

export function getPortNormal(port) {
  switch (port) {
    case 'top':
      return { x: 0, y: -1 };
    case 'right':
      return { x: 1, y: 0 };
    case 'bottom':
      return { x: 0, y: 1 };
    case 'left':
    default:
      return { x: -1, y: 0 };
  }
}

export function isPointInsideNode(node, point) {
  return (
    point.x >= node.x &&
    point.x <= node.x + node.width &&
    point.y >= node.y &&
    point.y <= node.y + node.height
  );
}

export function getPortByDirection(node, point) {
  const centerX = node.x + node.width / 2;
  const centerY = node.y + node.height / 2;
  const deltaX = point.x - centerX;
  const deltaY = point.y - centerY;
  const port =
    Math.abs(deltaX) > Math.abs(deltaY)
      ? deltaX > 0
        ? 'right'
        : 'left'
      : deltaY > 0
        ? 'bottom'
        : 'top';
  const portPoint = getPortPosition(node, port);
  return {
    port,
    point: portPoint,
    distance: Math.hypot(point.x - portPoint.x, point.y - portPoint.y),
  };
}

export function pickPortForNode(node, point, referencePoint = null) {
  if (isPointInsideNode(node, point)) {
    const centerX = node.x + node.width / 2;
    const centerY = node.y + node.height / 2;
    const distanceFromCenter = Math.hypot(point.x - centerX, point.y - centerY);
    if (referencePoint && distanceFromCenter <= CONNECTION_CENTER_LOCK_RADIUS) {
      return getPortByDirection(node, referencePoint);
    }
    return getPortByDirection(node, point);
  }
  return getNearestPort(node, point);
}

export function getDistanceToNodeBounds(node, point) {
  const left = node.x;
  const right = node.x + node.width;
  const top = node.y;
  const bottom = node.y + node.height;
  const dx = point.x < left ? left - point.x : point.x > right ? point.x - right : 0;
  const dy = point.y < top ? top - point.y : point.y > bottom ? point.y - bottom : 0;
  return Math.hypot(dx, dy);
}

export function getNodeFontMetrics(node) {
  if (node.type === 'label') {
    return { fontSize: 18, lineHeight: 20 };
  }
  if (node.type === 'textbox') {
    return { fontSize: 13, lineHeight: 18 };
  }
  return { fontSize: 14, lineHeight: 18 };
}

export function getResizeHandlePosition(node, handle) {
  const middleX = node.width / 2;
  const middleY = node.height / 2;
  const x = handle.includes('w') ? 0 : handle.includes('e') ? node.width : middleX;
  const y = handle.includes('n') ? 0 : handle.includes('s') ? node.height : middleY;
  return { x, y };
}

export function getResizeCursor(handle) {
  if (handle === 'n' || handle === 's') return 'ns-resize';
  if (handle === 'e' || handle === 'w') return 'ew-resize';
  if (handle === 'ne' || handle === 'sw') return 'nesw-resize';
  return 'nwse-resize';
}

export function collectGuideLines(nodes) {
  const x = [];
  const y = [];
  nodes.forEach((node) => {
    const right = node.x + node.width;
    const bottom = node.y + node.height;
    [node.x, node.x + node.width / 2, right].forEach((value) =>
      x.push({ value, start: node.y, end: bottom }),
    );
    [node.y, node.y + node.height / 2, bottom].forEach((value) =>
      y.push({ value, start: node.x, end: right }),
    );
  });
  const byValue = (a, b) => a.value - b.value;
  return { x: x.sort(byValue), y: y.sort(byValue) };
}

export function lowerBound(lines, value) {
  let low = 0;
  let high = lines.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (lines[middle].value < value) low = middle + 1;
    else high = middle;
  }
  return low;
}

export function snapToGuides(lines, candidates, threshold) {
  let best = null;
  candidates.forEach((candidate) => {
    const index = lowerBound(lines, candidate);
    [lines[index - 1], lines[index]].forEach((line) => {
      if (!line) return;
      const offset = line.value - candidate;
      if (Math.abs(offset) <= threshold && (!best || Math.abs(offset) < Math.abs(best.offset))) {
        best = { offset };
      }
    });
  });
  if (!best) return null;
  const positions = candidates.map((candidate) => candidate + best.offset);
  best.lines = lines.filter((line) =>
    positions.some((position) => Math.abs(line.value - position) < 0.5),
  );
  return best;
}

export function guideSegments(axis, lines, box) {
  const byValue = new Map();
  lines.forEach((line) => {
    const current = byValue.get(line.value);
    byValue.set(line.value, {
      start: Math.min(current?.start ?? Infinity, line.start),
      end: Math.max(current?.end ?? -Infinity, line.end),
    });
  });
  const boxStart = axis === 'x' ? box.top : box.left;
  const boxEnd = boxStart + (axis === 'x' ? box.height : box.width);
  return [...byValue].map(([value, extent]) => {
    const start = Math.min(extent.start, boxStart) - GUIDE_OVERHANG;
    const end = Math.max(extent.end, boxEnd) + GUIDE_OVERHANG;
    return axis === 'x'
      ? { x1: value, y1: start, x2: value, y2: end }
      : { x1: start, y1: value, x2: end, y2: value };
  });
}

// Attaches the nodes methods to the editor prototype (mixin).
export function applyNodesMethods(proto) {
  // Cached per mutation epoch: every model mutation bumps mutationEpoch (via
  // the emitBeforeChange/emitChange/load funnels in model.js), so the O(n+e)
  // hidden-set computation runs once per mutation, not once per call site.
  proto.getHiddenNodeIds = function getHiddenNodeIds() {
    if (this.hiddenCache && this.hiddenCacheEpoch === this.mutationEpoch) {
      return this.hiddenCache;
    }
    const hidden = computeHiddenNodeIds(this.documentData.nodes, this.documentData.edges);
    this.hiddenCache = hidden;
    this.hiddenCacheEpoch = this.mutationEpoch;
    return hidden;
  };

  proto.getVisibleNodes = function getVisibleNodes() {
    const hidden = this.getHiddenNodeIds();
    return hidden.size
      ? this.documentData.nodes.filter((node) => !hidden.has(node.id))
      : this.documentData.nodes;
  };

  proto.isNodeHidden = function isNodeHidden(nodeId) {
    return this.getHiddenNodeIds().has(nodeId);
  };

  // Cached per mutation epoch (the map depends only on edges); read-only for
  // every caller, so sharing one instance per epoch is safe.
  proto.getOutgoingMap = function getOutgoingMap() {
    if (this.outgoingCache && this.outgoingCacheEpoch === this.mutationEpoch) {
      return this.outgoingCache;
    }
    const outgoing = new Map();
    this.documentData.edges.forEach((edge) => {
      if (!outgoing.has(edge.from.nodeId)) outgoing.set(edge.from.nodeId, []);
      outgoing.get(edge.from.nodeId).push(edge.to.nodeId);
    });
    this.outgoingCache = outgoing;
    this.outgoingCacheEpoch = this.mutationEpoch;
    return outgoing;
  };

  // Hidden nodes under one collapsed node (its "+N" count).
  proto.countCollapsedDescendants = function countCollapsedDescendants(
    nodeId,
    hidden = this.getHiddenNodeIds(),
    outgoing = this.getOutgoingMap(),
  ) {
    const seen = new Set();
    const queue = [nodeId];
    for (let index = 0; index < queue.length; index += 1) {
      // Tree children (via edges) plus container children (via parentId).
      const childIds = [
        ...(outgoing.get(queue[index]) || []),
        ...getChildrenByParent(this.documentData.nodes, queue[index]).map((child) => child.id),
      ];
      childIds.forEach((childId) => {
        if (seen.has(childId) || !hidden.has(childId)) return;
        seen.add(childId);
        queue.push(childId);
      });
    }
    return seen.size;
  };

  proto.setCollapsed = function setCollapsed(nodeId, collapsed) {
    if (this.readonly) return false;
    const node = this.findNode(sanitizeId(nodeId));
    if (!node) return false;
    const next = Boolean(collapsed);
    if (Boolean(node.collapsed) === next) return false;
    // Containers (parentId children) collapse too — generalized 1.6.1 semantics.
    if (
      next &&
      !this.getChildNodes(node.id).length &&
      !getChildrenByParent(this.documentData.nodes, node.id).length
    ) {
      return false;
    }
    if (!emitBeforeChange(this, 'node:collapse', { nodeId: node.id, collapsed: next })) {
      return false;
    }
    if (next) node.collapsed = true;
    else delete node.collapsed;

    // Keep the selection on something visible.
    if (this.selection?.kind === 'node') {
      const hidden = this.getHiddenNodeIds();
      const visibleIds = this.getSelectedNodeIds().filter((id) => !hidden.has(id));
      if (hidden.has(this.selection.id)) {
        this.select({ kind: 'node', id: node.id });
      } else if (visibleIds.length !== this.selectedNodeIds.size) {
        this.selectNodes(visibleIds, { primary: this.selection.id });
      }
    } else if (this.selection?.kind === 'edge') {
      const edge = this.findEdge(this.selection.id);
      const hidden = this.getHiddenNodeIds();
      if (edge && (hidden.has(edge.from.nodeId) || hidden.has(edge.to.nodeId))) {
        this.select({ kind: 'node', id: node.id });
      }
    }

    this.render({ inspector: true, json: true });
    this.emitChange('node:collapse', { node: deepClone(node) });
    return true;
  };

  proto.toggleCollapsed = function toggleCollapsed(nodeId) {
    const node = this.findNode(sanitizeId(nodeId));
    return node ? this.setCollapsed(node.id, !node.collapsed) : false;
  };

  // Resolve a `relativeTo` anchor into a top-left position for a new node of the
  // given spec. Accepts a bare node id or `{ node, direction, distance, angle }`;
  // `direction` (right/down/left/up) is sugar for an angle in screen space
  // (y-down). Returns null when the anchor node can't be found.
  proto.resolveRelativePosition = function resolveRelativePosition(relativeTo, spec) {
    const ref = typeof relativeTo === 'string' ? { node: relativeTo } : relativeTo || {};
    const anchor = this.findNode(sanitizeId(ref.node ?? ref.nodeId ?? ref.id));
    if (!anchor) return null;

    const directionAngles = { right: 0, down: 90, left: 180, up: -90 };
    const angleDeg =
      ref.angle != null ? toFiniteNumber(ref.angle, 0) : (directionAngles[ref.direction] ?? 0);
    const distance = Math.max(0, toFiniteNumber(ref.distance, 220));
    const radians = (angleDeg * Math.PI) / 180;

    const centerX = anchor.x + anchor.width / 2 + Math.cos(radians) * distance;
    const centerY = anchor.y + anchor.height / 2 + Math.sin(radians) * distance;
    return {
      x: formatNumber(centerX - spec.width / 2),
      y: formatNumber(centerY - spec.height / 2),
    };
  };

  proto.addNode = function addNode(partialNode = {}) {
    if (!emitBeforeChange(this, 'node:add', partialNode)) return null;
    const type = normalizeNodeType(partialNode.type);
    const spec = getNodeSpec(type);
    const relative =
      partialNode.relativeTo != null
        ? this.resolveRelativePosition(partialNode.relativeTo, spec)
        : null;
    const center = this.getViewportCenter();
    const offset = (this.paletteSerial % 6) * 26;
    this.paletteSerial += 1;

    const fallbackX = relative ? relative.x : formatNumber(center.x - spec.width / 2 + offset);
    const fallbackY = relative ? relative.y : formatNumber(center.y - spec.height / 2 + offset);

    const rest = { ...partialNode };
    delete rest.relativeTo;
    const usedIds = new Set(this.documentData.nodes.map((node) => node.id));
    const node = normalizeNode(
      {
        ...rest,
        type,
        x: partialNode.x == null ? fallbackX : partialNode.x,
        y: partialNode.y == null ? fallbackY : partialNode.y,
      },
      this.documentData.nodes.length,
      usedIds,
      this.nodeSizeBounds(),
    );

    this.documentData.nodes.push(node);
    this.select({ kind: 'node', id: node.id });
    this.syncJsonTextarea();
    this.emitChange('node:add', { node: deepClone(node) });
    return deepClone(node);
  };

  // Convenience: place a child node relative to a parent and connect them with
  // an auto-ported arrow in one call. Returns { node, edge } (edge may be null
  // if the connection is rejected). The new child is left selected.
  proto.addChildNode = function addChildNode(parentId, options = {}) {
    if (this.readonly) return null;
    const parent = this.findNode(sanitizeId(parentId));
    if (!parent) return null;

    const { direction = 'right', distance, angle, edge: edgeOptions, ...nodeOptions } = options;
    return this.batchHistory('node:add-child', () => {
      const node = this.addNode({
        ...nodeOptions,
        relativeTo: { node: parent.id, direction, distance, angle },
      });

      const edge = this.addEdge({
        from: parent.id,
        to: node.id,
        autoPort: true,
        endMarker: 'arrow',
        ...(isPlainObject(edgeOptions) ? edgeOptions : {}),
      });

      this.select({ kind: 'node', id: node.id });
      return { node, edge };
    });
  };

  // Mind-map structure: a node's parent is the source of its first incoming
  // edge; its children are the targets of its outgoing edges. The side a
  // branch is on is the port its edge leaves the parent from, which is what
  // the user sees (centre geometry is ambiguous for diagonal nodes).
  proto.getParentEdge = function getParentEdge(nodeId) {
    return (
      this.documentData.edges.find(
        (edge) => edge.to.nodeId === nodeId && edge.from.nodeId !== nodeId,
      ) || null
    );
  };

  proto.getParentNode = function getParentNode(nodeId) {
    const edge = this.getParentEdge(nodeId);
    return edge ? this.findNode(edge.from.nodeId) : null;
  };

  proto.getChildNodes = function getChildNodes(nodeId, direction = null) {
    const port = direction ? DIRECTION_PORTS[direction] : null;
    const ids = new Set();
    this.documentData.edges.forEach((edge) => {
      if (edge.from.nodeId !== nodeId || edge.to.nodeId === nodeId) return;
      if (!port || edge.from.port === port) ids.add(edge.to.nodeId);
    });
    return this.documentData.nodes.filter((node) => ids.has(node.id));
  };

  // Direction a branch grows from `node`: the side its parent edge leaves
  // from, or the emptier horizontal side for a root.
  proto.getGrowthDirection = function getGrowthDirection(node) {
    const parentEdge = this.getParentEdge(node.id);
    if (parentEdge) return PORT_DIRECTIONS[parentEdge.from.port] || 'right';
    const right = this.getChildNodes(node.id, 'right').length;
    const left = this.getChildNodes(node.id, 'left').length;
    return left < right ? 'left' : 'right';
  };

  // Shape for a new branch node: copy a sibling when there is one, otherwise
  // the parent's box shape, falling back to a rounded step.
  proto.getBranchTemplate = function getBranchTemplate(parent, sibling) {
    const source =
      sibling ||
      (['rounded-rect', 'rect', 'textbox'].includes(parent.type) ? parent : null) ||
      null;
    if (source) {
      const template = { type: source.type, width: source.width, height: source.height };
      if (source.color) template.color = source.color;
      if (source.fill) template.fill = source.fill;
      if (source.stroke) template.stroke = source.stroke;
      if (source.textColor) template.textColor = source.textColor;
      return template;
    }
    const spec = getNodeSpec('rounded-rect');
    return { type: 'rounded-rect', width: spec.width, height: spec.height };
  };

  proto.insertBranchNode = function insertBranchNode(parentId, options = {}) {
    if (this.readonly) return null;
    const parent = this.findNode(sanitizeId(parentId));
    if (!parent) return null;

    const direction = DIRECTION_PORTS[options.direction]
      ? options.direction
      : this.getGrowthDirection(parent);
    const siblings = this.getChildNodes(parent.id, direction);
    const anchor = options.anchorId ? this.findNode(sanitizeId(options.anchorId)) : null;
    const lastSibling = siblings[siblings.length - 1] || null;
    const template = this.getBranchTemplate(parent, anchor || lastSibling);
    const position = placeBranchNode({
      nodes: this.documentData.nodes,
      parent,
      siblings,
      direction,
      size: template,
      anchor,
      before: Boolean(options.before),
    });

    const styleSource =
      this.documentData.edges.find(
        (edge) => edge.from.nodeId === parent.id && edge.to.nodeId === (anchor || lastSibling)?.id,
      ) || this.documentData.edges.find((edge) => edge.to.nodeId === parent.id);
    const edgeStyle = styleSource
      ? {
          route: styleSource.route,
          strokeWidth: styleSource.strokeWidth,
          startMarker: styleSource.startMarker,
          endMarker: styleSource.endMarker,
          ...(styleSource.color ? { color: styleSource.color } : {}),
          ...(styleSource.strokeStyle ? { strokeStyle: styleSource.strokeStyle } : {}),
        }
      : { endMarker: 'arrow' };

    const result = this.batchHistory('node:insert', () => {
      // A new child must be visible, so its branch opens in the same step.
      if (parent.collapsed) delete parent.collapsed;
      const node = this.addNode({ ...template, x: position.x, y: position.y });
      const edge = this.addEdge({
        from: { nodeId: parent.id, port: DIRECTION_PORTS[direction] },
        to: { nodeId: node.id, port: DIRECTION_PORTS[oppositeDirection(direction)] },
        ...edgeStyle,
      });
      if (edge && anchor) this.placeEdgeBySibling(edge.id, parent.id, anchor.id, options.before);
      if (this.autoLayout && this.layoutMode !== 'grid') this.layout(this.layoutMode);
      this.select({ kind: 'node', id: node.id });
      return { node, edge };
    });

    this.revealNode(result.node.id);
    if (options.edit) this.startTextEdit(result.node.id, { inserted: true });
    return result;
  };

  // Tree and radial layouts order children by connection order, so a sibling's
  // connection goes right after (or before) its anchor's instead of last.
  proto.placeEdgeBySibling = function placeEdgeBySibling(
    edgeId,
    parentId,
    anchorId,
    before = false,
  ) {
    const edges = this.documentData.edges;
    const fromIndex = edges.findIndex((edge) => edge.id === edgeId);
    if (fromIndex === -1) return;
    const [moved] = edges.splice(fromIndex, 1);
    const anchorIndex = edges.findIndex(
      (edge) => edge.from.nodeId === parentId && edge.to.nodeId === anchorId,
    );
    if (anchorIndex === -1) edges.push(moved);
    else edges.splice(before ? anchorIndex : anchorIndex + 1, 0, moved);
  };

  // Insert a sibling after (or before) `nodeId`; a node without a parent gets a
  // child instead, which is what Enter on a mind-map root means.
  proto.insertSiblingNode = function insertSiblingNode(nodeId, options = {}) {
    if (this.readonly) return null;
    const node = this.findNode(sanitizeId(nodeId));
    if (!node) return null;
    const parentEdge = this.getParentEdge(node.id);
    const parent = parentEdge ? this.findNode(parentEdge.from.nodeId) : null;
    if (!parent) return this.insertBranchNode(node.id, { edit: options.edit });
    return this.insertBranchNode(parent.id, {
      direction: PORT_DIRECTIONS[parentEdge.from.port],
      anchorId: node.id,
      before: Boolean(options.before),
      edit: options.edit,
    });
  };

  // Pan just enough to bring a node fully into view (with a small margin).
  proto.revealNode = function revealNode(nodeId) {
    const node = this.findNode(nodeId);
    const { width, height } = canvasSizeOf(this);
    if (!node || !width || !height) return;
    const viewport = this.documentData.viewport;
    const margin = 32;
    const left = viewport.x + node.x * viewport.scale;
    const top = viewport.y + node.y * viewport.scale;
    const right = left + node.width * viewport.scale;
    const bottom = top + node.height * viewport.scale;
    let dx = 0;
    let dy = 0;
    if (right > width - margin) dx = width - margin - right;
    if (left + dx < margin) dx = margin - left;
    if (bottom > height - margin) dy = height - margin - bottom;
    if (top + dy < margin) dy = margin - top;
    if (!dx && !dy) return;
    viewport.x = formatNumber(viewport.x + dx);
    viewport.y = formatNumber(viewport.y + dy);
    this.render({ inspector: false, json: true });
    this.emitViewportChange('viewport:pan');
  };

  // Arrange nodes with a built-in layout. Positions are computed by the pure
  // computeLayout() module, then applied in place (NOT via load(), which would
  // wipe selection/viewport) so the result is one undoable, change-emitting step.
  proto.layout = function layout(mode = 'tree', options = {}) {
    if (this.readonly) return this;
    if (!emitBeforeChange(this, 'layout', { mode })) return this;
    const resolvedMode = resolveLayoutMode(mode);
    return applyComputedLayout(
      this,
      resolvedMode,
      options,
      computePositionsSync(this, resolvedMode, options),
    );
  };

  proto.autoArrange = function autoArrange(options = {}) {
    return this.layout('grid', options);
  };

  proto.applyNodePatch = function applyNodePatch(node, patch = {}) {
    const nextType = normalizeNodeType(patch.type ?? node.type);
    node.type = nextType;
    node.x = patch.x == null ? node.x : formatNumber(toFiniteNumber(patch.x, node.x));
    node.y = patch.y == null ? node.y : formatNumber(toFiniteNumber(patch.y, node.y));
    node.text = isNodeTextEditable(nextType)
      ? patch.text == null
        ? node.text
        : String(patch.text)
      : getNodeSpec(nextType).text;

    node.width = clampNodeWidth(nextType, patch.width, node.width, this.nodeSizeBounds());
    node.height = clampNodeHeight(nextType, patch.height, node.height, this.nodeSizeBounds());

    if ('color' in patch) {
      const nextColor = normalizeColorPreset(patch.color);
      if (nextColor) node.color = nextColor;
      else delete node.color;
    }
    if ('fill' in patch) {
      const nextFill = sanitizeCssColor(patch.fill);
      if (nextFill) node.fill = nextFill;
      else delete node.fill;
    }
    if ('stroke' in patch) {
      const nextStroke = sanitizeCssColor(patch.stroke);
      if (nextStroke) node.stroke = nextStroke;
      else delete node.stroke;
    }
    if ('textColor' in patch) {
      const nextTextColor = sanitizeCssColor(patch.textColor);
      if (nextTextColor) node.textColor = nextTextColor;
      else delete node.textColor;
    }
    if ('locked' in patch) {
      if (patch.locked) node.locked = true;
      else delete node.locked;
    }
    if ('parentId' in patch) {
      const parentId = sanitizeId(patch.parentId);
      const nodeIds = new Set(this.documentData.nodes.map((item) => item.id));
      if (parentId && parentId !== node.id && nodeIds.has(parentId)) {
        node.parentId = parentId;
      } else {
        delete node.parentId;
      }
    }
    if ('ports' in patch) {
      const ports = normalizePortList(patch.ports);
      if (ports) node.ports = ports;
      else delete node.ports;
    }

    if (isPlainObject(patch.data)) {
      node.data = deepClone(patch.data);
    }
  };

  proto.updateNode = function updateNode(nodeId, patch = {}, options = {}) {
    const node = this.findNode(nodeId);
    if (!node) return null;
    if (node.locked) {
      const keys = Object.keys(patch);
      const unlocking = keys.length > 0 && keys.every((key) => key === 'locked') && !patch.locked;
      if (!unlocking) return null;
    }

    if (!emitBeforeChange(this, options.reason || 'node:update', patch)) return null;
    const previousType = node.type;
    const previousSpec = getNodeSpec(previousType);
    this.applyNodePatch(node, patch);
    if (patch.type && previousType !== node.type) {
      const nextSpec = getNodeSpec(node.type);
      if (patch.width == null && node.width === previousSpec.width) {
        node.width = nextSpec.width;
      }
      if (patch.height == null && node.height === previousSpec.height) {
        node.height = nextSpec.height;
      }
      if (node.text === previousSpec.text) {
        node.text = nextSpec.text;
      }
    }

    this.render({
      scene: true,
      inspector: options.inspector !== false,
      json: true,
    });
    this.emitChange(options.reason || 'node:update', { node: deepClone(node) });
    return deepClone(node);
  };

  // Walk outgoing edges (from.nodeId -> to.nodeId) breadth-first to collect a
  // node and every descendant reachable through the directed graph. The visited
  // Set doubles as a cycle guard, so a diamond or loop is safe (each node once).
  proto.collectDescendants = function collectDescendants(rootId) {
    const visited = new Set([rootId]);
    const queue = [rootId];
    while (queue.length) {
      const current = queue.shift();
      this.documentData.edges.forEach((edge) => {
        if (edge.from.nodeId === current && !visited.has(edge.to.nodeId)) {
          visited.add(edge.to.nodeId);
          queue.push(edge.to.nodeId);
        }
      });
    }
    return visited;
  };

  proto.removeNode = function removeNode(nodeId, options = {}) {
    const id = sanitizeId(nodeId);
    if (!this.findNode(id)) return false;

    const ids = options.cascade ? this.collectDescendants(id) : new Set([id]);
    return this.removeNodeIds(ids, options.reason || 'node:remove', id);
  };

  proto.removeNodeIds = function removeNodeIds(ids, reason = 'node:remove', primaryId = null) {
    const idSet = ids instanceof Set ? ids : new Set(ids);
    const removed = this.documentData.nodes
      .filter((node) => idSet.has(node.id))
      .map((node) => node.id);
    if (!removed.length) return false;
    if (!emitBeforeChange(this, reason, { nodeId: primaryId ?? removed[0], nodeIds: removed })) {
      return false;
    }

    if (this.textEditor && idSet.has(this.textEditor.nodeId)) {
      this.stopTextEdit({ commit: false });
    }

    this.documentData.nodes = this.documentData.nodes.filter((node) => !idSet.has(node.id));
    this.documentData.edges = this.documentData.edges.filter(
      (edge) => !idSet.has(edge.from.nodeId) && !idSet.has(edge.to.nodeId),
    );

    if (this.selection?.kind === 'node' && idSet.has(this.selection.id)) {
      this.selection = null;
    }

    this.render();
    this.emitChange(reason, { nodeId: primaryId ?? removed[0], nodeIds: removed });
    return true;
  };

  proto.deleteSelection = function deleteSelection() {
    if (!this.selection || this.readonly) return false;
    if (this.hasMultiSelection()) {
      const unlockedIds = this.getSelectedNodeIds().filter((id) => !this.findNode(id)?.locked);
      if (!unlockedIds.length) return false;
      return this.removeNodeIds(new Set(unlockedIds), 'node:remove');
    }
    if (this.selection.kind === 'node') {
      const node = this.findNode(this.selection.id);
      if (node?.locked) return false;
      return this.removeNode(this.selection.id);
    }
    return this.removeEdge(this.selection.id);
  };

  proto.setNodeColor = function setNodeColor(nodeId, colorOrPatch) {
    if (this.readonly) return null;
    const id = sanitizeId(nodeId);
    if (!this.findNode(id)) return null;
    let patch;
    if (isPlainObject(colorOrPatch)) {
      patch = {};
      if ('color' in colorOrPatch) patch.color = colorOrPatch.color;
      if ('fill' in colorOrPatch) patch.fill = colorOrPatch.fill;
      if ('stroke' in colorOrPatch) patch.stroke = colorOrPatch.stroke;
      if ('textColor' in colorOrPatch) patch.textColor = colorOrPatch.textColor;
    } else if (colorOrPatch == null || colorOrPatch === '' || colorOrPatch === 'default') {
      patch = { color: null, fill: null, stroke: null, textColor: null };
    } else {
      const token = String(colorOrPatch).trim();
      if (FLOWCHART_COLOR_PRESET_SET.has(token)) {
        patch = { color: token, fill: null, stroke: null, textColor: null };
      } else {
        const css = sanitizeCssColor(token);
        if (!css) return null;
        patch = { fill: css };
      }
    }
    return this.updateNode(id, patch, { reason: 'node:color' });
  };

  proto.setSelectionColor = function setSelectionColor(colorOrPatch) {
    if (this.readonly || !this.selection) return this;
    if (this.selection.kind === 'edge') {
      this.setEdgeColor(this.selection.id, colorOrPatch);
      return this;
    }
    const ids = this.getSelectedNodeIds();
    if (!ids.length) return this;
    this.batchHistory('node:color', () => {
      ids.forEach((id) => {
        this.setNodeColor(id, colorOrPatch);
      });
    });
    return this;
  };

  proto.clearSelectionColor = function clearSelectionColor() {
    return this.setSelectionColor(null);
  };

  proto.reorderArrayLayer = function reorderArrayLayer(items, targetIds, direction) {
    const idSet = new Set(targetIds);
    if (!idSet.size || items.length < 2) return null;
    let next;
    if (direction === 'front') {
      next = [
        ...items.filter((item) => !idSet.has(item.id)),
        ...items.filter((item) => idSet.has(item.id)),
      ];
    } else if (direction === 'back') {
      next = [
        ...items.filter((item) => idSet.has(item.id)),
        ...items.filter((item) => !idSet.has(item.id)),
      ];
    } else if (direction === 'forward') {
      next = [...items];
      for (let i = next.length - 2; i >= 0; i -= 1) {
        if (idSet.has(next[i].id) && !idSet.has(next[i + 1].id)) {
          const temp = next[i];
          next[i] = next[i + 1];
          next[i + 1] = temp;
        }
      }
    } else if (direction === 'backward') {
      next = [...items];
      for (let i = 1; i < next.length; i += 1) {
        if (idSet.has(next[i].id) && !idSet.has(next[i - 1].id)) {
          const temp = next[i];
          next[i] = next[i - 1];
          next[i - 1] = temp;
        }
      }
    } else {
      return null;
    }

    const changed = next.some((item, index) => item.id !== items[index].id);
    return changed ? next : null;
  };

  proto.reorderLayer = function reorderLayer(direction, targetId) {
    if (!emitBeforeChange(this, 'node:order', { direction })) return this;
    if (this.readonly) return this;
    let explicitIds = [];
    if (Array.isArray(targetId)) {
      explicitIds = targetId.map(sanitizeId).filter(Boolean);
    } else if (typeof targetId === 'string' && targetId.trim()) {
      explicitIds = [sanitizeId(targetId)];
    }

    if (explicitIds.length) {
      const nodeIdSet = new Set(this.documentData.nodes.map((n) => n.id));
      const matchingNodes = explicitIds.filter((id) => nodeIdSet.has(id));
      if (matchingNodes.length) {
        const reordered = this.reorderArrayLayer(this.documentData.nodes, matchingNodes, direction);
        if (reordered) {
          this.documentData.nodes = reordered;
          this.render();
          this.emitChange('node:order', { direction, nodeIds: matchingNodes });
        }
        return this;
      }

      const edgeIdSet = new Set(this.documentData.edges.map((e) => e.id));
      const matchingEdges = explicitIds.filter((id) => edgeIdSet.has(id));
      if (matchingEdges.length) {
        const reordered = this.reorderArrayLayer(this.documentData.edges, matchingEdges, direction);
        if (reordered) {
          this.documentData.edges = reordered;
          this.render();
          this.emitChange('edge:order', { direction, edgeIds: matchingEdges });
        }
      }
      return this;
    }

    if (!this.selection) return this;
    if (this.selection.kind === 'edge') {
      const reordered = this.reorderArrayLayer(
        this.documentData.edges,
        [this.selection.id],
        direction,
      );
      if (reordered) {
        this.documentData.edges = reordered;
        this.render();
        this.emitChange('edge:order', { direction, edgeIds: [this.selection.id] });
      }
      return this;
    }

    const ids = this.getSelectedNodeIds();
    const reordered = this.reorderArrayLayer(this.documentData.nodes, ids, direction);
    if (reordered) {
      this.documentData.nodes = reordered;
      this.render();
      this.emitChange('node:order', { direction, nodeIds: ids });
    }
    return this;
  };

  proto.bringToFront = function bringToFront(targetId) {
    return this.reorderLayer('front', targetId);
  };

  proto.bringForward = function bringForward(targetId) {
    return this.reorderLayer('forward', targetId);
  };

  proto.sendBackward = function sendBackward(targetId) {
    return this.reorderLayer('backward', targetId);
  };

  proto.sendToBack = function sendToBack(targetId) {
    return this.reorderLayer('back', targetId);
  };

  proto.alignNodes = function alignNodes(alignment = 'left', nodeIds) {
    if (!emitBeforeChange(this, 'node:align', { alignment })) return this;
    if (this.readonly || !FLOWCHART_NODE_ALIGNMENTS.includes(alignment)) return this;
    const ids = Array.isArray(nodeIds)
      ? nodeIds.map(sanitizeId).filter(Boolean)
      : this.getSelectedNodeIds();
    const hidden = this.getHiddenNodeIds();
    const nodes = ids.map((id) => this.findNode(id)).filter((node) => node && !hidden.has(node.id));
    if (nodes.length < 2) return this;

    const bounds = getBounds(nodes);
    const centerX = (bounds.left + bounds.right) / 2;
    const centerY = (bounds.top + bounds.bottom) / 2;
    const movedIds = [];

    nodes.forEach((node) => {
      if (node.locked) return;
      let nextX = node.x;
      let nextY = node.y;
      if (alignment === 'left') nextX = formatNumber(bounds.left);
      else if (alignment === 'center') nextX = formatNumber(centerX - node.width / 2);
      else if (alignment === 'right') nextX = formatNumber(bounds.right - node.width);
      else if (alignment === 'top') nextY = formatNumber(bounds.top);
      else if (alignment === 'middle') nextY = formatNumber(centerY - node.height / 2);
      else if (alignment === 'bottom') nextY = formatNumber(bounds.bottom - node.height);

      if (nextX !== node.x || nextY !== node.y) {
        node.x = nextX;
        node.y = nextY;
        movedIds.push(node.id);
      }
    });

    if (movedIds.length) {
      this.render();
      this.emitChange('node:align', { alignment, nodeIds: movedIds });
    }
    return this;
  };

  proto.distributeNodes = function distributeNodes(axis = 'horizontal', nodeIds) {
    if (!emitBeforeChange(this, 'node:distribute', { axis })) return this;
    if (this.readonly || !FLOWCHART_DISTRIBUTE_AXES.includes(axis)) return this;
    const ids = Array.isArray(nodeIds)
      ? nodeIds.map(sanitizeId).filter(Boolean)
      : this.getSelectedNodeIds();
    const hidden = this.getHiddenNodeIds();
    const nodes = ids.map((id) => this.findNode(id)).filter((node) => node && !hidden.has(node.id));
    if (nodes.length < 3) return this;

    const sorted = [...nodes].sort((a, b) =>
      axis === 'horizontal'
        ? a.x + a.width / 2 - (b.x + b.width / 2)
        : a.y + a.height / 2 - (b.y + b.height / 2),
    );
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const movedIds = [];

    if (axis === 'horizontal') {
      const totalSpan = last.x + last.width - first.x;
      const totalSize = sorted.reduce((sum, node) => sum + node.width, 0);
      const gap = Math.max(0, (totalSpan - totalSize) / (sorted.length - 1));
      let cursor = first.x;
      sorted.forEach((node, index) => {
        if (index > 0 && index < sorted.length - 1) {
          if (node.locked) {
            cursor = node.x + node.width + gap;
            return;
          }
          const nextX = formatNumber(cursor);
          if (nextX !== node.x) {
            node.x = nextX;
            movedIds.push(node.id);
          }
        }
        cursor += node.width + gap;
      });
    } else {
      const totalSpan = last.y + last.height - first.y;
      const totalSize = sorted.reduce((sum, node) => sum + node.height, 0);
      const gap = Math.max(0, (totalSpan - totalSize) / (sorted.length - 1));
      let cursor = first.y;
      sorted.forEach((node, index) => {
        if (index > 0 && index < sorted.length - 1) {
          if (node.locked) {
            cursor = node.y + node.height + gap;
            return;
          }
          const nextY = formatNumber(cursor);
          if (nextY !== node.y) {
            node.y = nextY;
            movedIds.push(node.id);
          }
        }
        cursor += node.height + gap;
      });
    }

    if (movedIds.length) {
      this.render();
      this.emitChange('node:distribute', { axis, nodeIds: movedIds });
    }
    return this;
  };

  proto.setNodeLocked = function setNodeLocked(nodeId, locked = true) {
    if (!emitBeforeChange(this, 'node:lock', { locked: Boolean(locked) })) return false;
    if (this.readonly) return false;
    let targetIds;
    let nextLocked = Boolean(locked);
    if (typeof nodeId === 'boolean') {
      nextLocked = nodeId;
      targetIds = this.getSelectedNodeIds();
    } else if (Array.isArray(nodeId)) {
      targetIds = nodeId.map(sanitizeId).filter(Boolean);
    } else if (nodeId == null) {
      targetIds = this.getSelectedNodeIds();
    } else {
      targetIds = [sanitizeId(nodeId)];
    }

    const changedNodes = [];
    targetIds.forEach((id) => {
      const node = this.findNode(id);
      if (!node || Boolean(node.locked) === nextLocked) return;
      if (nextLocked) node.locked = true;
      else delete node.locked;
      changedNodes.push(deepClone(node));
    });

    if (!changedNodes.length) return false;
    if (nextLocked && this.textEditor && targetIds.includes(this.textEditor.nodeId)) {
      this.stopTextEdit({ commit: true });
    }
    this.render();
    this.emitChange('node:lock', {
      node: changedNodes[0],
      nodes: changedNodes,
      locked: nextLocked,
    });
    return true;
  };

  proto.toggleNodeLocked = function toggleNodeLocked(nodeId) {
    if (this.readonly) return false;
    if (nodeId != null && typeof nodeId !== 'boolean' && !Array.isArray(nodeId)) {
      const node = this.findNode(sanitizeId(nodeId));
      return node ? this.setNodeLocked(node.id, !node.locked) : false;
    }
    const ids = Array.isArray(nodeId)
      ? nodeId.map(sanitizeId).filter(Boolean)
      : this.getSelectedNodeIds();
    const nodes = ids.map((id) => this.findNode(id)).filter(Boolean);
    if (!nodes.length) return false;
    const shouldLock = nodes.some((node) => !node.locked);
    return this.setNodeLocked(ids, shouldLock);
  };
}

// --- Layout application + optional worker layout ------------------------------
// layout() and layoutAsync() share these: resolve the mode, compute positions
// (sync or in dist/layout-worker.js), then apply them as one undoable step.

// 'lane' stacks containers/swimlanes vertically; it is a built-in mode that
// deliberately stays out of LAYOUT_MODES / the toolbar select (pinned lists).
function resolveLayoutMode(mode) {
  const layoutDef = getLayoutDef(mode);
  return mode === 'lane' ? 'lane' : layoutDef ? layoutDef.mode : 'tree';
}

function computePositionsSync(editor, mode, options) {
  if (mode === 'lane') return computeLayout(editor.documentData, 'lane', options);
  const layoutDef = getLayoutDef(mode);
  return layoutDef
    ? layoutDef.fn(editor.documentData, options)
    : computeLayout(editor.documentData, mode, options);
}

function applyComputedLayout(editor, resolvedMode, options, rawPositions) {
  editor.layoutMode = resolvedMode;
  editor.syncArrangeSelect();
  const positions =
    rawPositions instanceof Map ? rawPositions : new Map(Object.entries(rawPositions || {}));
  if (!positions.size) return editor;

  let changed = false;
  editor.documentData.nodes.forEach((node) => {
    const next = positions.get(node.id);
    if (!next) return;
    const x = formatNumber(next.x);
    const y = formatNumber(next.y);
    if (x !== node.x || y !== node.y) {
      node.x = x;
      node.y = y;
      changed = true;
    }
  });

  const rerouted =
    options.reroutePorts === false
      ? false
      : editor.rerouteEdgePorts(resolvedMode === 'tree' ? options.direction || 'right' : null);
  if (!changed && !rerouted) return editor;

  editor.render();
  editor.emitChange('layout', { mode: resolvedMode });
  if (options.fit) editor.fitView();
  return editor;
}

// Only the built-in modes can run inside the worker (it bundles the pure
// computeLayout; plugin-registered layouts stay on the main thread).
const WORKER_MODES = new Set(['tree', 'radial', 'grid', 'lane']);

function defaultLayoutWorkerUrl() {
  try {
    // ESM builds keep import.meta.url (dist/index.js -> ./layout-worker.js);
    // the CJS bundle shims import.meta to {}, so this resolves to null there.
    const metaUrl = import.meta.url;
    if (metaUrl) return new URL('./layout-worker.js', metaUrl).href;
  } catch {
    /* not an ESM context */
  }
  return null;
}

// Installs the `layoutInWorker` option and the async `layoutAsync()` on one
// editor instance. Without Workers (SSR/jsdom) or without a resolvable worker
// URL, layoutAsync computes synchronously and still resolves — the default
// sync layout() is unchanged either way.
export function installLayoutWorker(editor, options = {}) {
  editor.layoutInWorker = options.layoutInWorker ?? false;
  editor.layoutWorkerUrl =
    typeof options.layoutInWorker === 'string' ? options.layoutInWorker : null;
  editor.layoutWorker = null;
  editor.layoutWorkerRequests = new Map();
  editor.layoutWorkerSeq = 0;

  editor.getLayoutWorker = () => {
    if (editor.layoutWorker) return editor.layoutWorker;
    const WorkerCtor = typeof globalThis.Worker === 'function' ? globalThis.Worker : null;
    if (!editor.layoutInWorker || !WorkerCtor) return null;
    const url = editor.layoutWorkerUrl || defaultLayoutWorkerUrl();
    if (!url) return null;
    try {
      const worker = new WorkerCtor(url);
      worker.onmessage = (event) => {
        const data = event.data || {};
        const pending = editor.layoutWorkerRequests.get(data.id);
        if (!pending) return;
        editor.layoutWorkerRequests.delete(data.id);
        const positions = data.error ? null : new Map(data.positions || []);
        applyComputedLayout(
          editor,
          pending.mode,
          pending.options,
          positions || computePositionsSync(editor, pending.mode, pending.options),
        );
        pending.resolve(editor);
      };
      worker.onerror = () => {
        if (editor.layoutWorker === worker) {
          worker.terminate();
          editor.layoutWorker = null;
        }
        for (const [id, pending] of [...editor.layoutWorkerRequests.entries()]) {
          editor.layoutWorkerRequests.delete(id);
          applyComputedLayout(
            editor,
            pending.mode,
            pending.options,
            computePositionsSync(editor, pending.mode, pending.options),
          );
          pending.resolve(editor);
        }
      };
      editor.layoutWorker = worker;
      return worker;
    } catch {
      return null;
    }
  };

  editor.terminateLayoutWorker = () => {
    if (editor.layoutWorker) {
      editor.layoutWorker.terminate();
      editor.layoutWorker = null;
    }
    editor.layoutWorkerRequests.clear();
  };

  // layoutAsync(mode, options): like layout(), but computes positions in
  // dist/layout-worker.js when layoutInWorker is on and Workers exist;
  // resolves with the editor either way (sync fallback included).
  editor.layoutAsync = (mode = 'tree', layoutOptions = {}) => {
    if (editor.readonly) return Promise.resolve(editor);
    if (!emitBeforeChange(editor, 'layout', { mode })) return Promise.resolve(editor);
    const resolvedMode = resolveLayoutMode(mode);
    const worker = WORKER_MODES.has(resolvedMode) ? editor.getLayoutWorker() : null;
    if (!worker) {
      applyComputedLayout(
        editor,
        resolvedMode,
        layoutOptions,
        computePositionsSync(editor, resolvedMode, layoutOptions),
      );
      return Promise.resolve(editor);
    }
    const id = (editor.layoutWorkerSeq += 1);
    return new Promise((resolve) => {
      editor.layoutWorkerRequests.set(id, { resolve, mode: resolvedMode, options: layoutOptions });
      try {
        worker.postMessage({
          id,
          documentData: editor.toJSON(),
          mode: resolvedMode,
          options: layoutOptions,
        });
      } catch {
        editor.layoutWorkerRequests.delete(id);
        applyComputedLayout(
          editor,
          resolvedMode,
          layoutOptions,
          computePositionsSync(editor, resolvedMode, layoutOptions),
        );
        resolve(editor);
      }
    });
  };
}
