// Pointer/keyboard handlers, drag/marquee, inline text editor, clipboard.

import { PORT_DIRECTIONS, findNearestNode, findSpatialNeighbor } from '../mindmap.js';
import { buildEdgePath, edgePolylinePoints } from './edges.js';
import {
  DEFAULT_EDGE_ROUTE,
  DEFAULT_EDGE_STROKE_WIDTH,
  buildPortIdsByNode,
  clamp,
  clampNodeHeight,
  clampNodeWidth,
  clearChildren,
  createElement,
  deepClone,
  edgeVisualScale,
  formatNumber,
  getBounds,
  isContainerNode,
  isNodeResizable,
  isNodeTextEditable,
  nodeVisualScale,
  normalizeEdge,
  normalizeNode,
  sanitizeId,
  svgEl,
} from './model.js';
import {
  GUIDE_SNAP_DISTANCE,
  PORT_CLICK_SLOP,
  RESIZE_HANDLES,
  collectGuideLines,
  getDistanceToNodeBounds,
  getNodeFontMetrics,
  getPortPosition,
  guideSegments,
  pickPortForNode,
  snapToGuides,
} from './nodes.js';

export const CONNECTION_SNAP_PADDING = 36;

export const CONNECTION_HYSTERESIS = 16;

export const ARROW_DIRECTIONS = {
  ArrowRight: 'right',
  ArrowLeft: 'left',
  ArrowDown: 'down',
  ArrowUp: 'up',
};

// Attaches the interactions methods to the editor prototype (mixin).
export function applyInteractionsMethods(proto) {
  proto.bindEvents = function bindEvents() {
    this.handleDeleteClick = () => this.deleteSelection();
    this.toolbar.addEventListener('click', this.handleToolbarClick);
    this.arrangeSelect.addEventListener('change', this.handleArrangeChange);
    this.paletteGrid.addEventListener('click', this.handlePaletteClick);
    this.deleteButton.addEventListener('click', this.handleDeleteClick);
    this.selectionFields.addEventListener('input', this.handleSelectionFieldInput);
    this.selectionFields.addEventListener('change', this.handleSelectionFieldChange);
    this.selectionFields.addEventListener('click', this.handleSelectionActionClick);
    this.jsonActions.addEventListener('click', this.handleJsonActionClick);
    this.canvasEl.addEventListener('pointerdown', this.handlePointerDown);
    this.canvasEl.addEventListener('pointermove', this.handlePointerMove);
    this.canvasEl.addEventListener('pointerup', this.handlePointerUp);
    this.canvasEl.addEventListener('pointercancel', this.handlePointerUp);
    this.canvasEl.addEventListener('click', this.handleClick);
    this.canvasEl.addEventListener('dblclick', this.handleDoubleClick);
    this.canvasEl.addEventListener('wheel', this.handleWheel, { passive: false });
    this.canvasEl.addEventListener('blur', this.handleCanvasBlur);
    this.root.addEventListener('keydown', this.handleKeyDown, true);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointerdown', this.handleOutsidePointerDown);
    window.addEventListener('resize', this.handleResize);
    // Persistent canvas-size observer: keeps the cached canvasSize (used by
    // viewport culling) fresh without per-render clientWidth reads.
    if (typeof ResizeObserver === 'function') {
      this.canvasObserver = new ResizeObserver(() => {
        if (!this.destroyed && this.measureCanvas?.()) {
          this.render({ inspector: false, json: false });
        }
      });
      this.canvasObserver.observe(this.canvasEl);
    }
  };

  proto.unbindEvents = function unbindEvents() {
    this.toolbar.removeEventListener('click', this.handleToolbarClick);
    this.arrangeSelect.removeEventListener('change', this.handleArrangeChange);
    this.paletteGrid.removeEventListener('click', this.handlePaletteClick);
    if (this.handleDeleteClick) {
      this.deleteButton.removeEventListener('click', this.handleDeleteClick);
      this.handleDeleteClick = null;
    }
    this.selectionFields.removeEventListener('input', this.handleSelectionFieldInput);
    this.selectionFields.removeEventListener('change', this.handleSelectionFieldChange);
    this.selectionFields.removeEventListener('click', this.handleSelectionActionClick);
    this.jsonActions.removeEventListener('click', this.handleJsonActionClick);
    this.canvasEl.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvasEl.removeEventListener('pointermove', this.handlePointerMove);
    this.canvasEl.removeEventListener('pointerup', this.handlePointerUp);
    this.canvasEl.removeEventListener('pointercancel', this.handlePointerUp);
    this.canvasEl.removeEventListener('click', this.handleClick);
    this.canvasEl.removeEventListener('dblclick', this.handleDoubleClick);
    this.canvasEl.removeEventListener('wheel', this.handleWheel);
    this.canvasEl.removeEventListener('blur', this.handleCanvasBlur);
    this.root.removeEventListener('keydown', this.handleKeyDown, true);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointerdown', this.handleOutsidePointerDown);
    window.removeEventListener('resize', this.handleResize);
    this.canvasObserver?.disconnect();
    this.canvasObserver = null;
  };

  proto.handleOutsidePointerDown = function handleOutsidePointerDown(event) {
    if (!this.colorPopoverOpen || this.destroyed) return;
    if (event.target?.closest?.('.vd-flowchart-color-popover-wrap')) return;
    this.toggleColorPopover(false);
  };

  proto.handleResize = function handleResize() {
    if (this.destroyed) return;
    this.measureCanvas?.();
    this.render({ inspector: false, json: false });
  };

  proto.focusCanvas = function focusCanvas(options = {}) {
    if (!this.canvasEl || this.destroyed) return;
    const quiet = options.quiet === true;
    this.canvasEl.classList.toggle('is-quiet-focus', quiet);
    this.canvasEl.focus({ preventScroll: true });
  };

  proto.handleCanvasBlur = function handleCanvasBlur() {
    this.canvasEl?.classList.remove('is-quiet-focus');
  };

  // Keys the editor consumes stop here, so page-level shortcuts (a docs
  // site's "/" search, a host's Escape handler) do not also fire.
  proto.handleKeyDown = function handleKeyDown(event) {
    const alreadyHandled = event.defaultPrevented;
    this.handleEditorKey(event);
    if (!alreadyHandled && event.defaultPrevented) event.stopPropagation();
  };

  proto.handleEditorKey = function handleEditorKey(event) {
    const target = event.target;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }
    if (event.isComposing) return;

    const key = event.key;
    const modKey = event.metaKey || event.ctrlKey;

    if (key === 'Escape' && this.shortcutsHelpOpen) {
      event.preventDefault();
      this.toggleShortcutsHelp(false);
      return;
    }
    if (key === 'Escape' && this.colorPopoverOpen) {
      event.preventDefault();
      this.toggleColorPopover(false);
      return;
    }

    if (target === this.canvasEl && this.handleCanvasKeyDown(event)) {
      event.preventDefault();
      return;
    }
    if (this.readonly) return;

    if (key === 'Escape') {
      // Step back one level: tool, then edge reconnect mode, then selection.
      if (this.activeTool) this.setActiveTool(null);
      else if (this.reconnectEdgeId) {
        this.reconnectEdgeId = null;
        this.render({ inspector: false, json: false });
      } else if (this.selection) this.select(null);
      else return;
      event.preventDefault();
      return;
    }

    if (modKey && (key === 'd' || key === 'D')) {
      if (this.selection?.kind === 'node') {
        event.preventDefault();
        this.duplicateSelection();
      }
      return;
    }
    if (modKey && (key === 'l' || key === 'L')) {
      if (this.selection?.kind === 'node') {
        event.preventDefault();
        this.toggleNodeLocked();
      }
      return;
    }
    if (modKey && (key === ']' || key === '}' || event.code === 'BracketRight')) {
      if (this.selection) {
        event.preventDefault();
        if (event.shiftKey || key === '}') this.bringToFront();
        else this.bringForward();
      }
      return;
    }
    if (modKey && (key === '[' || key === '{' || event.code === 'BracketLeft')) {
      if (this.selection) {
        event.preventDefault();
        if (event.shiftKey || key === '{') this.sendToBack();
        else this.sendBackward();
      }
      return;
    }
    if (modKey && (event.key === 'z' || event.key === 'Z')) {
      event.preventDefault();
      if (event.shiftKey) {
        this.redo();
      } else {
        this.undo();
      }
      return;
    }
    if (modKey && (event.key === 'y' || event.key === 'Y')) {
      event.preventDefault();
      this.redo();
      return;
    }
    if (modKey && event.key === 'c') {
      if (this.selection) {
        event.preventDefault();
        this.copySelection();
      }
      return;
    }
    if (modKey && event.key === 'v') {
      if (this.clipboard) {
        event.preventDefault();
        this.pasteClipboard();
      }
      return;
    }
    if (modKey && event.key === 'x') {
      if (this.selection) {
        event.preventDefault();
        this.cutSelection();
      }
      return;
    }

    if (!this.selection) return;
    if (event.key === 'Backspace' || event.key === 'Delete') {
      event.preventDefault();
      if (this.selection.kind === 'node' && !this.hasMultiSelection()) {
        const removedId = this.selection.id;
        const parent = this.getParentNode(removedId);
        const sibling = parent
          ? this.getChildNodes(parent.id).find((node) => node.id !== removedId)
          : null;
        if (this.deleteSelection()) {
          const next = (parent && this.findNode(parent.id)) || sibling;
          if (next) this.select({ kind: 'node', id: next.id });
        }
        return;
      }
      this.deleteSelection();
    }
  };

  // Keys that only apply while the canvas itself has focus. Returns true when
  // the key was handled (the caller prevents the default action).
  proto.handleCanvasKeyDown = function handleCanvasKeyDown(event) {
    const key = event.key;
    const modKey = event.metaKey || event.ctrlKey;
    const mindmap = this.keyboardShortcuts === 'mindmap';
    const selectedNode = this.selection?.kind === 'node' ? this.findNode(this.selection.id) : null;
    const selectedEdge = this.selection?.kind === 'edge' ? this.findEdge(this.selection.id) : null;
    const movable = !this.readonly && Boolean(selectedNode);
    // Insertion and label keys act on one node; a group only moves or deletes.
    const editable = movable && !this.hasMultiSelection();

    if (key === '?' && !modKey && !event.altKey) {
      this.toggleShortcutsHelp();
      return true;
    }

    if (modKey && !event.altKey) {
      if (key === '=' || key === '+') return Boolean(this.zoomIn());
      if (key === '-' || key === '_') return Boolean(this.zoomOut());
      if (key === '0') return Boolean(this.zoomTo(1));
      if (key === 'a' || key === 'A') {
        this.selectNodes(this.getVisibleNodes().map((node) => node.id));
        return true;
      }
      if (key === '/' && selectedNode && !this.hasMultiSelection()) {
        this.toggleCollapsed(selectedNode.id);
        return true;
      }
      return false;
    }
    if (event.shiftKey && !event.altKey && (key === '!' || event.code === 'Digit1')) {
      return Boolean(this.fitView());
    }

    const direction = ARROW_DIRECTIONS[key];
    if (direction) {
      if (event.altKey) {
        if (movable) {
          this.nudgeNodes(this.getSelectedNodeIds(), direction, event.shiftKey ? 1 : this.gridSize);
        }
        return true;
      }
      if (event.shiftKey) {
        const anchorId = selectedNode?.id ?? (selectedEdge ? this.edgeCycleAnchor : null);
        return anchorId ? this.selectSideEdge(anchorId, direction) : false;
      }
      this.navigateSelection(direction);
      return true;
    }

    const nodes = this.getVisibleNodes();
    if ((key === 'Home' || key === 'End') && nodes.length) {
      this.selectNode(nodes[key === 'Home' ? 0 : nodes.length - 1].id);
      return true;
    }

    if (selectedEdge && !this.readonly && !event.altKey) {
      if (key === 'F2' || key === 'Enter' || (key === ' ' && mindmap)) {
        return this.startEdgeLabelEdit(selectedEdge.id);
      }
      if (mindmap && key.length === 1 && key !== ' ') {
        return this.startEdgeLabelEdit(selectedEdge.id, { initialText: key });
      }
      return false;
    }

    if (!editable || event.altKey) return false;

    if (key === 'F2' || (key === 'Enter' && !mindmap) || (key === ' ' && mindmap)) {
      this.startTextEdit(selectedNode.id);
      return true;
    }
    if (!mindmap) return false;

    if (key === 'Tab' && !event.shiftKey) {
      this.insertBranchNode(selectedNode.id, { edit: true });
      return true;
    }
    if (key === 'Enter') {
      this.insertSiblingNode(selectedNode.id, { before: event.shiftKey, edit: true });
      return true;
    }
    if (key.length === 1 && key !== ' ' && isNodeTextEditable(selectedNode)) {
      this.startTextEdit(selectedNode.id, { initialText: key });
      return true;
    }
    return false;
  };

  // Move the selection to the nearest node in `direction`; with nothing (or an
  // edge) selected, start from the node closest to the centre of the view.
  proto.navigateSelection = function navigateSelection(direction) {
    const nodes = this.getVisibleNodes();
    if (!nodes.length) return false;
    const current = this.selection?.kind === 'node' ? this.findNode(this.selection.id) : null;
    const edge = this.selection?.kind === 'edge' ? this.findEdge(this.selection.id) : null;
    const next = current
      ? findSpatialNeighbor(nodes, current, direction)
      : edge
        ? this.getEdgeEndInDirection(edge, direction)
        : findNearestNode(nodes, this.getViewportCenter());
    if (!next) return false;
    this.selectNode(next.id);
    this.revealNode(next.id);
    return true;
  };

  proto.nudgeNode = function nudgeNode(nodeId, direction, distance) {
    const [node] = this.nudgeNodes([nodeId], direction, distance);
    return node || null;
  };

  // Move nodes together; repeated nudges of the same selection coalesce into
  // one undo step.
  proto.nudgeNodes = function nudgeNodes(nodeIds, direction, distance) {
    const step = { right: [1, 0], left: [-1, 0], down: [0, 1], up: [0, -1] }[direction];
    if (this.readonly || !step) return [];
    const nodes = nodeIds.map((id) => this.findNode(id)).filter((node) => node && !node.locked);
    if (!nodes.length) return [];
    nodes.forEach((node) => {
      node.x = formatNumber(node.x + step[0] * distance);
      node.y = formatNumber(node.y + step[1] * distance);
    });
    this.render({ inspector: true, json: true });
    this.emitChange(
      'node:nudge',
      nodes.length > 1 ? { nodeIds: nodes.map((node) => node.id) } : { node: deepClone(nodes[0]) },
    );
    return nodes.map((node) => deepClone(node));
  };

  proto.duplicateSelection = function duplicateSelection() {
    if (this.readonly || this.selection?.kind !== 'node') return null;
    if (this.hasMultiSelection()) return this.pasteNodeGroup(this.captureNodeGroup());
    const node = this.findNode(this.selection.id);
    return node ? this.pasteNodeData(node) : null;
  };

  // Selected nodes plus the connections that run between them.
  proto.captureNodeGroup = function captureNodeGroup() {
    const ids = new Set(this.getSelectedNodeIds());
    return {
      nodes: deepClone(this.documentData.nodes.filter((node) => ids.has(node.id))),
      edges: deepClone(
        this.documentData.edges.filter(
          (edge) => ids.has(edge.from.nodeId) && ids.has(edge.to.nodeId),
        ),
      ),
    };
  };

  // Paste a captured group offset by one step, remapping ids so internal
  // connections follow their copies. One change, one undo step.
  proto.pasteNodeGroup = function pasteNodeGroup(group) {
    if (this.readonly || !group?.nodes?.length) return [];
    const usedNodeIds = new Set(this.documentData.nodes.map((node) => node.id));
    const idMap = new Map();
    const nodes = group.nodes.map((data, index) => {
      const node = normalizeNode(
        { ...data, id: undefined, x: data.x + 24, y: data.y + 24 },
        this.documentData.nodes.length + index,
        usedNodeIds,
        this.nodeSizeBounds(),
      );
      idMap.set(data.id, node.id);
      return node;
    });
    this.documentData.nodes.push(...nodes);
    const nodeIds = new Set(this.documentData.nodes.map((node) => node.id));
    const usedEdgeIds = new Set(this.documentData.edges.map((edge) => edge.id));
    const portIdsByNode = buildPortIdsByNode(this.documentData.nodes);
    group.edges.forEach((data, index) => {
      const edge = normalizeEdge(
        {
          ...data,
          id: undefined,
          from: { ...data.from, nodeId: idMap.get(data.from.nodeId) },
          to: { ...data.to, nodeId: idMap.get(data.to.nodeId) },
        },
        this.documentData.edges.length + index,
        nodeIds,
        usedEdgeIds,
        portIdsByNode,
      );
      if (edge) this.documentData.edges.push(edge);
    });
    const ids = nodes.map((node) => node.id);
    this.selectNodes(ids);
    this.emitChange('nodes:add', { nodeIds: ids });
    return nodes.map((node) => deepClone(node));
  };

  proto.pasteNodeData = function pasteNodeData(data) {
    const usedIds = new Set(this.documentData.nodes.map((node) => node.id));
    // A lone copy has no children, so it cannot stay collapsed.
    const node = normalizeNode(
      { ...data, id: undefined, collapsed: undefined, x: data.x + 24, y: data.y + 24 },
      this.documentData.nodes.length,
      usedIds,
      this.nodeSizeBounds(),
    );
    this.documentData.nodes.push(node);
    this.select({ kind: 'node', id: node.id });
    this.emitChange('node:add', { node: deepClone(node) });
    return deepClone(node);
  };

  proto.copySelection = function copySelection() {
    if (!this.selection) return false;
    if (this.hasMultiSelection()) {
      this.clipboard = { kind: 'nodes', data: this.captureNodeGroup() };
      this.writeSystemClipboard?.();
      return true;
    }
    if (this.selection.kind === 'node') {
      const node = this.findNode(this.selection.id);
      if (!node) return false;
      this.clipboard = { kind: 'node', data: deepClone(node) };
      this.writeSystemClipboard?.();
      return true;
    }
    const edge = this.findEdge(this.selection.id);
    if (!edge) return false;
    this.clipboard = { kind: 'edge', data: deepClone(edge) };
    this.writeSystemClipboard?.();
    return true;
  };

  proto.pasteClipboard = function pasteClipboard() {
    if (this.readonly) return false;
    // System clipboard first (custom MIME) when there is no internal payload —
    // e.g. a fresh page pasting what another tab copied. Falls back to the
    // internal in-memory clipboard, which is the 1.6.1 behavior.
    if (!this.clipboard && this.readSystemClipboard) {
      const started = this.readSystemClipboard();
      if (started) return true;
    }
    if (!this.clipboard) return false;

    if (this.clipboard.kind === 'node') {
      this.pasteNodeData(this.clipboard.data);
      return true;
    }
    if (this.clipboard.kind === 'nodes') {
      const pasted = this.pasteNodeGroup(this.clipboard.data);
      // Repeated pastes keep stepping instead of stacking on one spot.
      this.clipboard = { kind: 'nodes', data: this.captureNodeGroup() };
      return pasted.length > 0;
    }

    const usedIds = new Set(this.documentData.edges.map((edge) => edge.id));
    const nodeIds = new Set(this.documentData.nodes.map((node) => node.id));
    const edge = normalizeEdge(
      {
        ...this.clipboard.data,
        id: undefined,
      },
      this.documentData.edges.length,
      nodeIds,
      usedIds,
      buildPortIdsByNode(this.documentData.nodes),
    );
    if (!edge) return false;

    this.documentData.edges.push(edge);
    this.select({ kind: 'edge', id: edge.id });
    this.emitChange('edge:add', { edge: deepClone(edge) });
    return true;
  };

  proto.pasteSelection = function pasteSelection() {
    if (!this.pasteClipboard()) return null;
    if (this.hasMultiSelection()) {
      return this.getSelectedNodeIds()
        .map((id) => this.findNode(id))
        .filter(Boolean)
        .map((node) => deepClone(node));
    }
    const snap = this.getSelectionSnapshot();
    return snap?.node || snap?.edge || null;
  };

  proto.cutSelection = function cutSelection() {
    if (!this.selection || this.readonly) return false;
    if (this.hasMultiSelection()) {
      const unlockedIds = this.getSelectedNodeIds().filter((id) => {
        const node = this.findNode(id);
        return node && !node.locked;
      });
      if (!unlockedIds.length) return false;
      const unlockedSet = new Set(unlockedIds);
      const nodes = unlockedIds.map((id) => deepClone(this.findNode(id)));
      const edges = this.documentData.edges
        .filter((edge) => unlockedSet.has(edge.from.nodeId) && unlockedSet.has(edge.to.nodeId))
        .map((edge) => deepClone(edge));
      this.clipboard = { kind: 'nodes', data: { nodes, edges } };
      return this.deleteSelection();
    }
    if (this.selection.kind === 'node') {
      const node = this.findNode(this.selection.id);
      if (!node || node.locked) return false;
    }
    if (!this.copySelection()) return false;
    return this.deleteSelection();
  };

  proto.handleDoubleClick = function handleDoubleClick(event) {
    if (this.readonly) return;

    const edgeTarget = event.target.closest('[data-edge-id]');
    if (edgeTarget && !event.target.closest('[data-edge-endpoint]')) {
      const edgeId = edgeTarget.getAttribute('data-edge-id');
      const edge = this.findEdge(edgeId);
      // Waypoints: double-click on a segment of an edge that already has
      // waypoints (or Alt+double-click) inserts a new point at the pointer;
      // the plain 1.6.1 double-click on a fresh edge still opens the label editor.
      if (edge && (event.altKey || (Array.isArray(edge.points) && edge.points.length))) {
        const world = this.clientToWorld(event.clientX || 0, event.clientY || 0);
        const points = [...(edge.points || [])];
        const anchor = edgePolylinePoints(
          edge,
          this.findNode(edge.from.nodeId),
          this.findNode(edge.to.nodeId),
          this,
        );
        let insertIndex = points.length;
        let bestDistance = Infinity;
        for (let index = 1; index < anchor.length; index += 1) {
          const a = anchor[index - 1];
          const b = anchor[index];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const lengthSq = dx * dx + dy * dy || 1;
          const t = clamp(((world.x - a.x) * dx + (world.y - a.y) * dy) / lengthSq, 0, 1);
          const distance = Math.hypot(world.x - (a.x + t * dx), world.y - (a.y + t * dy));
          if (distance < bestDistance) {
            bestDistance = distance;
            insertIndex = Math.min(index, points.length);
          }
        }
        points.splice(insertIndex, 0, { x: formatNumber(world.x), y: formatNumber(world.y) });
        this.updateEdge(edgeId, { points }, { reason: 'edge:waypoint' });
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (edgeId && this.startEdgeLabelEdit(edgeId)) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
    }

    const nodeTarget = event.target.closest('[data-node-id]');
    if (
      !nodeTarget ||
      event.target.closest('[data-edge-id]') ||
      event.target.closest('[data-collapse-toggle]')
    ) {
      return;
    }
    const nodeId = nodeTarget.getAttribute('data-node-id');
    if (this.startTextEdit(nodeId)) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  proto.handleClick = function handleClick(event) {
    if (this.readonly || event.detail < 2) return;
    const nodeTarget = event.target.closest('[data-node-id]');
    if (
      !nodeTarget ||
      event.target.closest('[data-port]') ||
      event.target.closest('[data-resize-handle]') ||
      event.target.closest('[data-collapse-toggle]')
    )
      return;
    if (this.startTextEdit(nodeTarget.getAttribute('data-node-id'))) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  proto.handlePointerDown = function handlePointerDown(event) {
    if (this.destroyed || (event.button != null && event.button !== 0)) return;

    if (this.colorPopoverOpen) {
      this.toggleColorPopover(false);
    }

    if (this.textEditor && !event.target.closest('.vd-flowchart-text-editor')) {
      this.stopTextEdit({ commit: true });
    }

    this.canvasEl.focus();
    const collapseTarget = event.target.closest('[data-collapse-toggle]');
    if (collapseTarget) {
      this.lastNodePointer = null;
      this.toggleCollapsed(collapseTarget.getAttribute('data-collapse-toggle'));
      event.preventDefault();
      return;
    }
    const nodeTarget = event.target.closest('[data-node-id]');
    const portTarget = event.target.closest('[data-port]');
    const resizeTarget = event.target.closest('[data-resize-handle]');
    const edgeTarget = event.target.closest('[data-edge-id]');
    const endpointTarget = event.target.closest('[data-edge-endpoint]');
    const waypointTarget = event.target.closest('[data-waypoint]');

    if (endpointTarget && !this.readonly) {
      const edgeId = endpointTarget.getAttribute('data-edge-id');
      const endpoint = endpointTarget.getAttribute('data-edge-endpoint');
      const edge = this.findEdge(edgeId);
      if (!edge || (endpoint !== 'from' && endpoint !== 'to')) return;

      const fromNode = this.findNode(edge.from.nodeId);
      const toNode = this.findNode(edge.to.nodeId);
      if (!fromNode || !toNode) return;
      const endpointNode = endpoint === 'from' ? fromNode : toNode;
      if (endpointNode.locked) return;

      this.reconnectEdgeId = edgeId;
      this.select({ kind: 'edge', id: edgeId });
      this.interaction = {
        kind: 'reconnect',
        pointerId: event.pointerId,
        edgeId,
        endpoint,
        target: null,
        previousSnap: null,
        fromPoint: getPortPosition(fromNode, edge.from.port),
        toPoint: getPortPosition(toNode, edge.to.port),
        fromPort: edge.from.port,
        toPort: edge.to.port,
        route: edge.route,
        strokeWidth: edge.strokeWidth,
      };
      this.capturePointer(event.pointerId);
      this.syncConnectingState();
      this.render({ inspector: false, json: false });
      event.preventDefault();
      return;
    }

    if (nodeTarget && !portTarget && !resizeTarget && !edgeTarget && event.shiftKey) {
      this.reconnectEdgeId = null;
      this.lastNodePointer = null;
      this.toggleNodeSelection(nodeTarget.getAttribute('data-node-id'));
      event.preventDefault();
      return;
    }

    if (nodeTarget && !portTarget && !resizeTarget && !edgeTarget && !this.readonly) {
      if (this.activeTool === 'arrow') {
        this.select({ kind: 'node', id: nodeTarget.getAttribute('data-node-id') });
        event.preventDefault();
        return;
      }
      const nodeId = nodeTarget.getAttribute('data-node-id');
      const now = Date.now();
      const repeatedNodeClick =
        this.lastNodePointer &&
        this.lastNodePointer.nodeId === nodeId &&
        now - this.lastNodePointer.time <= 420;
      this.lastNodePointer = { nodeId, time: now };
      if ((event.detail >= 2 || repeatedNodeClick) && this.startTextEdit(nodeId)) {
        event.preventDefault();
        return;
      }
    } else {
      this.lastNodePointer = null;
    }

    if (portTarget && !this.readonly) {
      const nodeId = portTarget.getAttribute('data-node-id');
      const port = portTarget.getAttribute('data-port');
      const node = this.findNode(nodeId);
      if (!node || node.locked) return;

      const sourcePoint = getPortPosition(node, port);
      this.interaction = {
        kind: 'connect',
        pointerId: event.pointerId,
        startClientX: event.clientX,
        startClientY: event.clientY,
        moved: false,
        source: { nodeId, port },
        target: null,
        previousSnap: null,
        fromPoint: sourcePoint,
        toPoint: sourcePoint,
        fromPort: port,
        toPort: 'left',
        route: DEFAULT_EDGE_ROUTE,
        strokeWidth: DEFAULT_EDGE_STROKE_WIDTH,
      };
      this.select({ kind: 'node', id: nodeId });
      this.capturePointer(event.pointerId);
      this.syncConnectingState();
      this.render({ inspector: false, json: false });
      event.preventDefault();
      return;
    }

    if (resizeTarget && !this.readonly) {
      const nodeId = resizeTarget.getAttribute('data-node-id');
      const handle = resizeTarget.getAttribute('data-resize-handle');
      const node = this.findNode(nodeId);
      if (!node || !isNodeResizable(node) || !RESIZE_HANDLES.includes(handle)) return;

      this.select({ kind: 'node', id: nodeId });
      this.interaction = {
        kind: 'resize-node',
        pointerId: event.pointerId,
        nodeId,
        handle,
        startWorld: this.clientToWorld(event.clientX, event.clientY),
        original: deepClone(node),
        moved: false,
      };
      this.capturePointer(event.pointerId);
      event.preventDefault();
      return;
    }

    if (waypointTarget && !this.readonly) {
      // Waypoint handles: Alt-drag deletes the point; a plain press starts a drag.
      const edgeId = waypointTarget.getAttribute('data-edge-id');
      const index = Number(waypointTarget.getAttribute('data-waypoint'));
      const edge = this.findEdge(edgeId);
      if (!edge || !Array.isArray(edge.points) || !edge.points[index]) return;
      if (event.altKey) {
        const points = edge.points.filter((_, pointIndex) => pointIndex !== index);
        this.updateEdge(edgeId, { points }, { reason: 'edge:waypoint' });
        event.preventDefault();
        return;
      }
      this.reconnectEdgeId = null;
      this.select({ kind: 'edge', id: edgeId });
      this.interaction = {
        kind: 'drag-waypoint',
        pointerId: event.pointerId,
        edgeId,
        index,
        startWorld: this.clientToWorld(event.clientX, event.clientY),
        origin: { ...edge.points[index] },
        moved: false,
      };
      this.capturePointer(event.pointerId);
      event.preventDefault();
      return;
    }

    if (edgeTarget) {
      const edgeId = edgeTarget.getAttribute('data-edge-id');
      if (!this.readonly) {
        this.reconnectEdgeId = edgeId;
      } else if (this.reconnectEdgeId && this.reconnectEdgeId !== edgeId) {
        this.reconnectEdgeId = null;
      }
      this.select({ kind: 'edge', id: edgeId });
      event.preventDefault();
      return;
    }

    if (nodeTarget) {
      this.reconnectEdgeId = null;
      const nodeId = nodeTarget.getAttribute('data-node-id');
      // Pressing a node that is part of a group keeps the group and drags it.
      let groupIds =
        this.hasMultiSelection() && this.isNodeSelected(nodeId)
          ? this.getSelectedNodeIds()
          : [nodeId];
      // Dragging a container moves its parentId descendants with it.
      if (!this.readonly && isContainerNode(this.documentData.nodes, this.findNode(nodeId))) {
        const descendants = new Set(groupIds);
        let grew = true;
        while (grew) {
          grew = false;
          this.documentData.nodes.forEach((node) => {
            if (node.parentId && descendants.has(node.parentId) && !descendants.has(node.id)) {
              descendants.add(node.id);
              grew = true;
            }
          });
        }
        groupIds = [...descendants];
      }
      if (groupIds.length > 1) this.selectNodes(groupIds, { primary: nodeId });
      else this.select({ kind: 'node', id: nodeId });

      if (!this.readonly) {
        const drag = this.createDragInteraction(event, nodeId, groupIds);
        if (drag) {
          this.interaction = drag;
          this.capturePointer(event.pointerId);
        }
      }

      return;
    }

    if (event.shiftKey) {
      const startWorld = this.clientToWorld(event.clientX, event.clientY);
      this.interaction = {
        kind: 'marquee',
        pointerId: event.pointerId,
        startWorld,
        baseIds: this.selection?.kind === 'node' ? this.getSelectedNodeIds() : [],
      };
      this.capturePointer(event.pointerId);
      event.preventDefault();
      return;
    }

    this.select(null);
    this.reconnectEdgeId = null;
    this.interaction = {
      kind: 'pan',
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startViewportX: this.documentData.viewport.x,
      startViewportY: this.documentData.viewport.y,
      moved: false,
    };
    this.capturePointer(event.pointerId);
    event.preventDefault();
  };

  proto.createDragInteraction = function createDragInteraction(event, nodeId, nodeIds) {
    const nodes = nodeIds.map((id) => this.findNode(id)).filter((node) => node && !node.locked);
    if (!nodes.length) return null;
    const moving = new Set(nodes.map((node) => node.id));
    return {
      kind: 'drag-node',
      pointerId: event.pointerId,
      nodeId: moving.has(nodeId) ? nodeId : nodes[0].id,
      nodeIds: nodes.map((node) => node.id),
      startWorld: this.clientToWorld(event.clientX, event.clientY),
      origins: new Map(nodes.map((node) => [node.id, { x: node.x, y: node.y }])),
      bounds: getBounds(nodes),
      guideLines: this.snapGuides
        ? collectGuideLines(this.getVisibleNodes().filter((node) => !moving.has(node.id)))
        : null,
      snapDisabled: false,
      moved: false,
    };
  };

  // Translate every dragged node by the pointer delta, snapping the group's
  // bounds to the nearest alignment guide on each axis. Alt turns snapping
  // off for the rest of the gesture.
  proto.moveDraggedNodes = function moveDraggedNodes(event) {
    const interaction = this.interaction;
    const world = this.clientToWorld(event.clientX, event.clientY);
    let dx = world.x - interaction.startWorld.x;
    let dy = world.y - interaction.startWorld.y;
    if (event.altKey) interaction.snapDisabled = true;

    let guides = [];
    if (interaction.guideLines && !interaction.snapDisabled) {
      const box = interaction.bounds;
      const threshold = GUIDE_SNAP_DISTANCE / this.documentData.viewport.scale;
      const left = box.left + dx;
      const top = box.top + dy;
      const width = box.right - box.left;
      const height = box.bottom - box.top;
      const snapX = snapToGuides(
        interaction.guideLines.x,
        [left, left + width / 2, left + width],
        threshold,
      );
      const snapY = snapToGuides(
        interaction.guideLines.y,
        [top, top + height / 2, top + height],
        threshold,
      );
      if (snapX) dx += snapX.offset;
      if (snapY) dy += snapY.offset;
      const snapped = { left: box.left + dx, top: box.top + dy, width, height };
      if (snapX) guides = guides.concat(guideSegments('x', snapX.lines, snapped));
      if (snapY) guides = guides.concat(guideSegments('y', snapY.lines, snapped));
    }

    // snapToGrid rounds the dragged group's origin to the grid (Alt still wins).
    if (this.snapToGrid && !interaction.snapDisabled) {
      const grid = this.gridSize;
      const bounds = interaction.bounds;
      dx += Math.round((bounds.left + dx) / grid) * grid - (bounds.left + dx);
      dy += Math.round((bounds.top + dy) / grid) * grid - (bounds.top + dy);
    }

    let changed = false;
    interaction.nodeIds.forEach((id) => {
      const node = this.findNode(id);
      const origin = interaction.origins.get(id);
      if (!node || !origin) return;
      let nextX = formatNumber(origin.x + dx);
      let nextY = formatNumber(origin.y + dy);
      // Containers with a locked parent clamp the child inside the parent rect;
      // unlocked parents auto-grow instead (syncContainerBounds on render).
      const parent = node.parentId ? this.findNode(node.parentId) : null;
      if (parent && parent.locked) {
        nextX = formatNumber(clamp(nextX, parent.x, parent.x + parent.width - node.width));
        nextY = formatNumber(clamp(nextY, parent.y, parent.y + parent.height - node.height));
      }
      if (nextX === node.x && nextY === node.y) return;
      node.x = nextX;
      node.y = nextY;
      changed = true;
      this.renderDraggedNode(node);
    });
    if (changed) interaction.moved = true;
    this.renderGuides(guides);
  };

  // Live marquee: select every visible node the box touches, added to the
  // selection the gesture started from.
  proto.updateMarquee = function updateMarquee(event) {
    const interaction = this.interaction;
    const world = this.clientToWorld(event.clientX, event.clientY);
    const box = {
      left: Math.min(interaction.startWorld.x, world.x),
      top: Math.min(interaction.startWorld.y, world.y),
      right: Math.max(interaction.startWorld.x, world.x),
      bottom: Math.max(interaction.startWorld.y, world.y),
    };
    clearChildren(this.guidesLayer);
    this.guidesLayer.appendChild(
      svgEl('rect', {
        class: 'vd-flowchart-marquee',
        x: formatNumber(box.left),
        y: formatNumber(box.top),
        width: formatNumber(box.right - box.left),
        height: formatNumber(box.bottom - box.top),
      }),
    );
    const hits = this.getVisibleNodes()
      .filter(
        (node) =>
          node.x <= box.right &&
          node.x + node.width >= box.left &&
          node.y <= box.bottom &&
          node.y + node.height >= box.top,
      )
      .map((node) => node.id);
    const ids = [...new Set([...interaction.baseIds, ...hits])];
    const key = ids.join(',');
    if (key === interaction.lastKey) return;
    interaction.lastKey = key;
    this.selectNodes(ids, { primary: hits[hits.length - 1] });
  };

  proto.renderGuides = function renderGuides(guides) {
    clearChildren(this.guidesLayer);
    guides.forEach((guide) => {
      this.guidesLayer.appendChild(
        svgEl('line', {
          class: 'vd-flowchart-guide',
          x1: guide.x1,
          y1: guide.y1,
          x2: guide.x2,
          y2: guide.y2,
        }),
      );
    });
  };

  proto.handlePointerMove = function handlePointerMove(event) {
    if (!this.interaction || this.interaction.pointerId !== event.pointerId) return;

    if (this.interaction.kind === 'drag-waypoint') {
      const interaction = this.interaction;
      const edge = this.findEdge(interaction.edgeId);
      if (!edge || !Array.isArray(edge.points) || !edge.points[interaction.index]) return;
      let world = this.clientToWorld(event.clientX, event.clientY);
      if (this.snapToGrid) {
        const grid = this.gridSize;
        world = { x: Math.round(world.x / grid) * grid, y: Math.round(world.y / grid) * grid };
      }
      const point = { x: formatNumber(world.x), y: formatNumber(world.y) };
      if (
        point.x !== edge.points[interaction.index].x ||
        point.y !== edge.points[interaction.index].y
      ) {
        edge.points[interaction.index] = point;
        interaction.moved = true;
        // Incremental: re-render only this edge's path + handles in place.
        this.updateEdgeElement?.(edge);
      }
      return;
    }

    if (this.interaction.kind === 'drag-node') {
      this.moveDraggedNodes(event);
      return;
    }

    if (this.interaction.kind === 'marquee') {
      this.updateMarquee(event);
      return;
    }

    if (this.interaction.kind === 'resize-node') {
      const node = this.findNode(this.interaction.nodeId);
      if (!node) return;
      const world = this.clientToWorld(event.clientX, event.clientY);
      const deltaX = world.x - this.interaction.startWorld.x;
      const deltaY = world.y - this.interaction.startWorld.y;
      const next = this.getResizedNodeBounds(
        this.interaction.original,
        this.interaction.handle,
        deltaX,
        deltaY,
      );

      if (
        next.x !== node.x ||
        next.y !== node.y ||
        next.width !== node.width ||
        next.height !== node.height
      ) {
        node.x = next.x;
        node.y = next.y;
        node.width = next.width;
        node.height = next.height;
        this.interaction.moved = true;
        // Incremental: replace only the resized node and its incident edges.
        this.updateNodeElement?.(node);
      }
      return;
    }

    if (this.interaction.kind === 'pan') {
      const deltaX = event.clientX - this.interaction.startClientX;
      const deltaY = event.clientY - this.interaction.startClientY;
      this.documentData.viewport.x = formatNumber(this.interaction.startViewportX + deltaX);
      this.documentData.viewport.y = formatNumber(this.interaction.startViewportY + deltaY);
      this.interaction.moved = true;
      this.render({ inspector: false, json: false });
      return;
    }

    if (this.interaction.kind === 'connect') {
      if (!this.interaction.moved) {
        const travel = Math.hypot(
          event.clientX - this.interaction.startClientX,
          event.clientY - this.interaction.startClientY,
        );
        if (!(travel > PORT_CLICK_SLOP)) return;
        this.interaction.moved = true;
      }
      const world = this.clientToWorld(event.clientX, event.clientY);
      const snapTarget = this.findConnectionTarget(
        world,
        this.interaction.source.nodeId,
        this.interaction.previousSnap,
        this.interaction.fromPoint,
        this.interaction.source,
      );
      if (snapTarget) {
        this.interaction.target = { nodeId: snapTarget.node.id, port: snapTarget.port };
        this.interaction.toPoint = snapTarget.point;
        this.interaction.toPort = snapTarget.port;
        this.interaction.previousSnap = { nodeId: snapTarget.node.id, port: snapTarget.port };
        // Incremental: only the preview path moves during a connect drag.
        this.updatePreviewEdge?.();
        return;
      }

      this.interaction.target = null;
      this.interaction.toPoint = world;
      this.interaction.toPort = this.interaction.toPort || 'left';
      this.interaction.previousSnap = null;
      this.updatePreviewEdge?.();
      return;
    }

    if (this.interaction.kind === 'reconnect') {
      const edge = this.findEdge(this.interaction.edgeId);
      if (!edge) return;

      const world = this.clientToWorld(event.clientX, event.clientY);
      const snapTarget = this.findConnectionTarget(
        world,
        null,
        this.interaction.previousSnap,
        this.interaction.endpoint === 'from'
          ? this.interaction.toPoint
          : this.interaction.fromPoint,
        this.interaction.endpoint === 'from'
          ? { nodeId: edge.to.nodeId, port: edge.to.port }
          : { nodeId: edge.from.nodeId, port: edge.from.port },
      );

      if (this.interaction.endpoint === 'from') {
        const toNode = this.findNode(edge.to.nodeId);
        if (!toNode) return;
        this.interaction.toPoint = getPortPosition(toNode, edge.to.port);
        this.interaction.toPort = edge.to.port;
        if (snapTarget) {
          this.interaction.target = { nodeId: snapTarget.node.id, port: snapTarget.port };
          this.interaction.fromPoint = snapTarget.point;
          this.interaction.fromPort = snapTarget.port;
          this.interaction.previousSnap = { nodeId: snapTarget.node.id, port: snapTarget.port };
        } else {
          this.interaction.target = null;
          this.interaction.fromPoint = world;
          this.interaction.fromPort = this.interaction.fromPort || edge.from.port;
          this.interaction.previousSnap = null;
        }
      } else {
        const fromNode = this.findNode(edge.from.nodeId);
        if (!fromNode) return;
        this.interaction.fromPoint = getPortPosition(fromNode, edge.from.port);
        this.interaction.fromPort = edge.from.port;
        if (snapTarget) {
          this.interaction.target = { nodeId: snapTarget.node.id, port: snapTarget.port };
          this.interaction.toPoint = snapTarget.point;
          this.interaction.toPort = snapTarget.port;
          this.interaction.previousSnap = { nodeId: snapTarget.node.id, port: snapTarget.port };
        } else {
          this.interaction.target = null;
          this.interaction.toPoint = world;
          this.interaction.toPort = this.interaction.toPort || edge.to.port;
          this.interaction.previousSnap = null;
        }
      }

      // Incremental: only the preview path moves during a reconnect drag.
      this.updatePreviewEdge?.();
    }
  };

  proto.handlePointerUp = function handlePointerUp(event) {
    if (
      !this.interaction ||
      (event.pointerId != null && this.interaction.pointerId !== event.pointerId)
    ) {
      return;
    }

    const interaction = this.interaction;
    this.interaction = null;
    this.releasePointerCapture(interaction.pointerId);
    this.syncConnectingState();

    if (interaction.kind === 'drag-waypoint') {
      if (interaction.moved) {
        const edge = this.findEdge(interaction.edgeId);
        this.render({ inspector: true, json: true });
        this.emitChange('edge:waypoint', { edge: deepClone(edge) });
      } else {
        this.render({ inspector: false, json: false });
      }
      return;
    }

    if (interaction.kind === 'resize-node') {
      if (interaction.moved) {
        const node = this.findNode(interaction.nodeId);
        this.render({ inspector: true, json: true });
        this.emitChange('node:resize', { node: deepClone(node) });
      } else {
        this.render({ inspector: false, json: false });
      }
      return;
    }

    if (interaction.kind === 'marquee') {
      clearChildren(this.guidesLayer);
      return;
    }

    if (interaction.kind === 'drag-node') {
      clearChildren(this.guidesLayer);
      if (interaction.moved) {
        this.render({ inspector: true, json: true });
        if (interaction.nodeIds.length > 1) {
          this.emitChange('nodes:move', { nodeIds: [...interaction.nodeIds] });
        } else {
          this.emitChange('node:move', { node: deepClone(this.findNode(interaction.nodeId)) });
        }
      } else {
        this.render({ inspector: false, json: false });
      }
      return;
    }

    if (interaction.kind === 'pan') {
      if (interaction.moved) {
        this.render({ inspector: false, json: true });
        this.emitViewportChange('viewport:pan');
      } else {
        this.render({ inspector: false, json: false });
      }
      return;
    }

    if (interaction.kind === 'connect') {
      if (!interaction.moved && this.activeTool !== 'arrow') {
        this.render({ inspector: false, json: false });
        this.insertBranchNode(interaction.source.nodeId, {
          direction: PORT_DIRECTIONS[interaction.source.port],
          edit: true,
        });
        return;
      }
      const world = this.clientToWorld(event.clientX || 0, event.clientY || 0);
      const snapTarget = interaction.target
        ? { node: this.findNode(interaction.target.nodeId), port: interaction.target.port }
        : this.findConnectionTarget(
            world,
            interaction.source.nodeId,
            interaction.previousSnap,
            interaction.fromPoint,
            interaction.source,
          );
      if (snapTarget && snapTarget.node) {
        const edge = this.addEdge({
          from: interaction.source,
          to: {
            nodeId: snapTarget.node.id,
            port: snapTarget.port,
          },
          strokeWidth: interaction.strokeWidth,
          endMarker: 'arrow',
        });
        if (edge) {
          if (this.activeTool === 'arrow') this.setActiveTool(null);
          this.syncConnectingState();
          return;
        }
      }

      if (this.activeTool === 'arrow') this.setActiveTool(null);
      this.syncConnectingState();
      this.render({ inspector: false, json: false });
      return;
    }

    if (interaction.kind === 'reconnect') {
      const edge = this.findEdge(interaction.edgeId);
      if (edge && interaction.target) {
        const patch =
          interaction.endpoint === 'from'
            ? { from: { nodeId: interaction.target.nodeId, port: interaction.target.port } }
            : { to: { nodeId: interaction.target.nodeId, port: interaction.target.port } };
        const nextFrom = patch.from || edge.from;
        const nextTo = patch.to || edge.to;
        if (!(nextFrom.nodeId === nextTo.nodeId && nextFrom.port === nextTo.port)) {
          this.updateEdge(interaction.edgeId, patch, { inspector: true, reason: 'edge:reconnect' });
        } else {
          this.render({ inspector: false, json: false });
        }
      } else {
        this.render({ inspector: false, json: false });
      }
      this.reconnectEdgeId = interaction.edgeId;
      this.syncConnectingState();
      return;
    }
  };

  proto.handleWheel = function handleWheel(event) {
    event.preventDefault();
    const local = this.clientToLocal(event.clientX, event.clientY);
    const factor = event.deltaY > 0 ? 1 / 1.12 : 1.12;
    this.scaleAround(factor, local.x, local.y, 'viewport:zoom');
  };

  proto.capturePointer = function capturePointer(pointerId) {
    if (typeof this.canvasEl.setPointerCapture !== 'function') return;
    try {
      this.canvasEl.setPointerCapture(pointerId);
    } catch {
      /* ignore */
    }
  };

  proto.releasePointerCapture = function releasePointerCapture(pointerId) {
    if (typeof this.canvasEl.releasePointerCapture !== 'function') return;
    try {
      this.canvasEl.releasePointerCapture(pointerId);
    } catch {
      /* ignore */
    }
  };

  proto.syncConnectingState = function syncConnectingState() {
    const connecting =
      this.interaction?.kind === 'connect' || this.interaction?.kind === 'reconnect';
    this.canvasEl.classList.toggle('is-connecting', connecting);
  };

  proto.shouldShowNodePorts = function shouldShowNodePorts(node) {
    if (this.readonly) return false;
    if (this.interaction?.kind === 'connect' || this.interaction?.kind === 'reconnect') return true;
    if (this.activeTool === 'arrow') return true;
    return (
      this.selection?.kind === 'node' && this.selection.id === node.id && !this.hasMultiSelection()
    );
  };

  proto.findConnectionTarget = function findConnectionTarget(
    worldPoint,
    excludeNodeId,
    previousSnap = null,
    referencePoint = null,
    sourceEndpoint = null,
  ) {
    const snapPadding = CONNECTION_SNAP_PADDING / this.documentData.viewport.scale;
    const hysteresisMargin = CONNECTION_HYSTERESIS / this.documentData.viewport.scale;

    // The optional canConnect(from, to) hook vetoes a candidate target port.
    const allowed = (node, port) => {
      if (typeof this.canConnect !== 'function' || !sourceEndpoint) return true;
      try {
        return this.canConnect(sourceEndpoint, { nodeId: node.id, port }) !== false;
      } catch {
        return false;
      }
    };

    const best = this.getVisibleNodes().reduce((candidate, node) => {
      if (node.id === excludeNodeId || node.locked) return candidate;
      const distanceToBounds = getDistanceToNodeBounds(node, worldPoint);
      if (distanceToBounds > snapPadding) return candidate;
      const nearest = pickPortForNode(node, worldPoint, referencePoint);
      if (!nearest) return candidate;
      if (!allowed(node, nearest.port)) return candidate;
      const score = distanceToBounds * 1000 + nearest.distance;
      if (!candidate || score < candidate.score) {
        return {
          node,
          port: nearest.port,
          point: nearest.point,
          score,
        };
      }
      return candidate;
    }, null);

    if (!previousSnap || !best) return best;

    const previousNode = this.findNode(previousSnap.nodeId);
    if (!previousNode || previousNode.id === excludeNodeId || previousNode.locked) return best;

    const distanceToBounds = getDistanceToNodeBounds(previousNode, worldPoint);
    if (distanceToBounds > snapPadding) return best;

    if (best.node.id === previousSnap.nodeId && best.port === previousSnap.port) {
      return best;
    }

    const previousPoint = getPortPosition(previousNode, previousSnap.port);
    const previousScore =
      distanceToBounds * 1000 +
      Math.hypot(worldPoint.x - previousPoint.x, worldPoint.y - previousPoint.y);
    if (best.score + hysteresisMargin >= previousScore) {
      return {
        node: previousNode,
        port: previousSnap.port,
        point: previousPoint,
        score: previousScore,
      };
    }

    return best;
  };

  proto.getResizedNodeBounds = function getResizedNodeBounds(original, handle, deltaX, deltaY) {
    const nextType = original.type;
    if (!isNodeResizable(nextType)) {
      return {
        x: formatNumber(original.x),
        y: formatNumber(original.y),
        width: formatNumber(original.width),
        height: formatNumber(original.height),
      };
    }

    let x = original.x;
    let y = original.y;
    let width = original.width;
    let height = original.height;

    if (handle.includes('e')) {
      width = clampNodeWidth(
        nextType,
        original.width + deltaX,
        original.width,
        this.nodeSizeBounds(),
      );
    }
    if (handle.includes('s')) {
      height = clampNodeHeight(
        nextType,
        original.height + deltaY,
        original.height,
        this.nodeSizeBounds(),
      );
    }
    if (handle.includes('w')) {
      width = clampNodeWidth(
        nextType,
        original.width - deltaX,
        original.width,
        this.nodeSizeBounds(),
      );
      x = original.x + original.width - width;
    }
    if (handle.includes('n')) {
      height = clampNodeHeight(
        nextType,
        original.height - deltaY,
        original.height,
        this.nodeSizeBounds(),
      );
      y = original.y + original.height - height;
    }

    return {
      x: formatNumber(x),
      y: formatNumber(y),
      width: formatNumber(width),
      height: formatNumber(height),
    };
  };

  // Options: `initialText` replaces the label with typed text (type-to-edit);
  // `inserted` marks a node created by a keyboard/handle insertion so naming it
  // shares the insertion's undo step.
  proto.startTextEdit = function startTextEdit(nodeId, options = {}) {
    if (this.readonly) return false;
    const node = this.findNode(nodeId);
    if (!node || !isNodeTextEditable(node)) return false;

    if (this.textEditor?.nodeId === node.id) {
      this.positionTextEditor();
      this.textEditor.textarea.focus();
      this.textEditor.textarea.select();
      return true;
    }

    this.stopTextEdit({ commit: true });
    this.select({ kind: 'node', id: node.id });

    const replacing = typeof options.initialText === 'string';
    const textarea = createElement('textarea', {
      className: `vd-flowchart-text-editor vd-flowchart-text-editor--${node.type}`,
      value: replacing ? options.initialText : node.text,
      rows: 1,
    });
    textarea.setAttribute('data-node-id', node.id);
    textarea.setAttribute('aria-label', 'Edit node text');
    textarea.spellcheck = false;

    textarea.addEventListener('input', () => this.positionTextEditor());
    textarea.addEventListener('pointerdown', (event) => event.stopPropagation());
    textarea.addEventListener('dblclick', (event) => event.stopPropagation());
    textarea.addEventListener('keydown', (event) => this.handleTextEditorKeyDown(event, node));
    textarea.addEventListener('blur', () => {
      if (this.textEditor?.textarea === textarea) {
        this.stopTextEdit({ commit: true });
      }
    });

    this.textEditor = {
      nodeId: node.id,
      previousText: node.text,
      inserted: Boolean(options.inserted),
      textarea,
    };
    this.canvasEl.appendChild(textarea);
    this.render({ inspector: true, json: false });

    const focusEditor = () => {
      if (this.textEditor?.textarea !== textarea) return;
      textarea.focus();
      if (replacing) {
        textarea.setSelectionRange(textarea.value.length, textarea.value.length);
      } else {
        textarea.select();
      }
    };
    // Typed characters must land in the editor, so focus it synchronously;
    // the frame callback only restores focus if the browser moved it, so it
    // never re-selects text the user has already started typing.
    focusEditor();
    window.requestAnimationFrame(() => {
      if (document.activeElement !== textarea) focusEditor();
    });

    return true;
  };

  // Inline label editor for a connection, placed on the label anchor
  // (curve midpoint). Labels render on one line, so Enter always saves.
  proto.startEdgeLabelEdit = function startEdgeLabelEdit(edgeId, options = {}) {
    if (this.readonly) return false;
    const edge = this.findEdge(sanitizeId(edgeId));
    if (!edge) return false;
    this.stopTextEdit({ commit: true });
    this.select({ kind: 'edge', id: edge.id });

    const replacing = typeof options.initialText === 'string';
    const textarea = createElement('textarea', {
      className: 'vd-flowchart-text-editor vd-flowchart-text-editor--edge',
      value: replacing ? options.initialText : edge.label,
      rows: 1,
    });
    textarea.setAttribute('data-edge-id', edge.id);
    textarea.setAttribute('aria-label', 'Edit connection label');
    textarea.spellcheck = false;
    textarea.addEventListener('input', () => this.positionTextEditor());
    textarea.addEventListener('pointerdown', (event) => event.stopPropagation());
    textarea.addEventListener('dblclick', (event) => event.stopPropagation());
    textarea.addEventListener('keydown', (event) => {
      if (event.isComposing) return;
      if (event.key === 'Escape' || event.key === 'Enter') {
        event.preventDefault();
        this.stopTextEdit({ commit: event.key === 'Enter' });
        this.focusCanvas({ quiet: true });
      }
    });
    textarea.addEventListener('blur', () => {
      if (this.textEditor?.textarea === textarea) this.stopTextEdit({ commit: true });
    });

    this.textEditor = { nodeId: null, edgeId: edge.id, previousText: edge.label, textarea };
    this.canvasEl.appendChild(textarea);
    this.render({ inspector: true, json: false });

    const focusEditor = () => {
      if (this.textEditor?.textarea !== textarea) return;
      textarea.focus();
      if (replacing) textarea.setSelectionRange(textarea.value.length, textarea.value.length);
      else textarea.select();
    };
    focusEditor();
    window.requestAnimationFrame(() => {
      if (document.activeElement !== textarea) focusEditor();
    });
    return true;
  };

  proto.handleTextEditorKeyDown = function handleTextEditorKeyDown(event, node) {
    if (event.isComposing) return;
    const mindmap = this.keyboardShortcuts === 'mindmap';
    if (event.key === 'Escape') {
      event.preventDefault();
      this.stopTextEdit({ commit: false });
      this.focusCanvas({ quiet: true });
      return;
    }
    if (event.key === 'Enter') {
      const modKey = event.ctrlKey || event.metaKey;
      const commits = modKey || (mindmap && node.type !== 'textbox' && !event.shiftKey);
      if (!commits) return;
      event.preventDefault();
      this.stopTextEdit({ commit: true });
      this.focusCanvas({ quiet: true });
      return;
    }
    if (event.key === 'Tab' && mindmap && !event.shiftKey && !event.altKey && !event.ctrlKey) {
      event.preventDefault();
      this.stopTextEdit({ commit: true });
      // Skip canvas focus — the new branch editor takes focus next.
      this.insertBranchNode(node.id, { edit: true });
    }
  };

  proto.stopTextEdit = function stopTextEdit(options = {}) {
    if (!this.textEditor) return false;
    const commit = options.commit !== false;
    const editor = this.textEditor;
    const nextText = editor.textarea.value;
    this.textEditor = null;
    editor.textarea.remove();

    if (editor.edgeId) {
      const label = nextText.replace(/\s*\n\s*/g, ' ').trim();
      if (commit && !this.readonly && label !== editor.previousText) {
        this.updateEdge(editor.edgeId, { label }, { inspector: true, reason: 'edge:update' });
      } else {
        this.render({ scene: true, inspector: false, json: false });
      }
      return true;
    }

    if (commit && !this.readonly && nextText !== editor.previousText) {
      this.coalesceInsertedText = editor.inserted;
      try {
        this.updateNode(
          editor.nodeId,
          { text: nextText },
          { inspector: true, reason: 'node:update' },
        );
      } finally {
        this.coalesceInsertedText = false;
      }
    } else {
      this.render({ scene: true, inspector: false, json: false });
    }

    return true;
  };

  proto.positionTextEditor = function positionTextEditor() {
    if (!this.textEditor) return;
    if (this.textEditor.edgeId) {
      this.positionEdgeLabelEditor();
      return;
    }
    const node = this.findNode(this.textEditor.nodeId);
    if (!node) {
      this.stopTextEdit({ commit: false });
      return;
    }

    const viewport = this.documentData.viewport;
    const scale = viewport.scale;
    const visual = nodeVisualScale(node);
    const textarea = this.textEditor.textarea;
    const width = node.width * scale;
    const height = node.height * scale;
    const metrics = getNodeFontMetrics(node);
    const lineHeight = metrics.lineHeight * visual * scale;
    const lineCount = Math.max(1, textarea.value.split(/\r?\n/).length);
    const horizontalPadding = (node.type === 'textbox' ? 16 : 12) * visual * scale;
    const verticalPadding =
      node.type === 'textbox'
        ? 12 * visual * scale
        : Math.max(4 * visual, (height - lineCount * lineHeight) / 2);

    textarea.style.left = `${formatNumber(viewport.x + node.x * scale)}px`;
    textarea.style.top = `${formatNumber(viewport.y + node.y * scale)}px`;
    textarea.style.width = `${formatNumber(width)}px`;
    textarea.style.height = `${formatNumber(height)}px`;
    textarea.style.fontSize = `${formatNumber(metrics.fontSize * visual * scale)}px`;
    textarea.style.lineHeight = `${formatNumber(lineHeight)}px`;
    textarea.style.padding = `${formatNumber(verticalPadding)}px ${formatNumber(horizontalPadding)}px`;
  };

  proto.positionEdgeLabelEditor = function positionEdgeLabelEditor() {
    const edge = this.findEdge(this.textEditor.edgeId);
    const fromNode = edge && this.findNode(edge.from.nodeId);
    const toNode = edge && this.findNode(edge.to.nodeId);
    if (!edge || !fromNode || !toNode) {
      this.stopTextEdit({ commit: false });
      return;
    }
    const visual = edgeVisualScale(fromNode, toNode);
    const { labelX, labelY } = buildEdgePath(edge, fromNode, toNode, this);
    const viewport = this.documentData.viewport;
    const textarea = this.textEditor.textarea;
    const fontSize = Math.max(11 * visual, 13 * visual * viewport.scale);
    const width = clamp(textarea.value.length * fontSize * 0.62 + 28 * visual, 96 * visual, 280);
    const height = fontSize * 1.4 + 12 * visual;
    const labelOffset = 8 * visual;
    textarea.style.left = `${formatNumber(viewport.x + labelX * viewport.scale - width / 2)}px`;
    textarea.style.top = `${formatNumber(viewport.y + (labelY - labelOffset) * viewport.scale - height / 2)}px`;
    textarea.style.width = `${formatNumber(width)}px`;
    textarea.style.height = `${formatNumber(height)}px`;
    textarea.style.fontSize = `${formatNumber(fontSize)}px`;
    textarea.style.lineHeight = `${formatNumber(fontSize * 1.4)}px`;
    textarea.style.padding = '6px 10px';
  };
}
