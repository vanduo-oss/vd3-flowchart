// Primary + multi selection state and the marquee-selection math entry points.

import { deepClone, sanitizeId } from './model.js';

// Attaches the selection methods to the editor prototype (mixin).
export function applySelectionMethods(proto) {
  proto.getSelectionSnapshot = function getSelectionSnapshot() {
    if (!this.selection) return null;
    if (this.selection.kind === 'node') {
      const node = this.findNode(this.selection.id);
      return node ? { kind: 'node', id: node.id, node: deepClone(node) } : null;
    }
    const edge = this.findEdge(this.selection.id);
    return edge ? { kind: 'edge', id: edge.id, edge: deepClone(edge) } : null;
  };

  proto.select = function select(selection) {
    const next =
      selection && selection.id && selection.kind
        ? { kind: selection.kind, id: selection.id }
        : null;
    this.applySelection(next, next?.kind === 'node' ? [next.id] : []);
  };

  // Single funnel for selection changes: `selection` is the primary item and
  // `selectedNodeIds` every selected node (the primary one included).
  proto.applySelection = function applySelection(primary, nodeIds) {
    const previousKey = this.getSelectionKey();
    this.selection = primary;
    this.selectedNodeIds = new Set(nodeIds);
    if (primary?.kind === 'node') this.selectedNodeIds.add(primary.id);
    if (previousKey !== this.getSelectionKey()) {
      this.edgeCycleAnchor = null;
      this.render({ scene: true, inspector: true, json: false });
      this.emit('select', {
        selection: this.getSelectionSnapshot(),
        nodeIds: this.getSelectedNodeIds(),
      });
      return;
    }

    this.render({ scene: true, inspector: false, json: false });
  };

  proto.getSelectionKey = function getSelectionKey() {
    const primary = this.selection ? `${this.selection.kind}:${this.selection.id}` : '';
    return `${primary}|${[...(this.selectedNodeIds || [])].sort().join(',')}`;
  };

  // Keep the set valid after mutations that bypass applySelection (undo,
  // load, removal): drop missing nodes and keep the primary node in the set.
  proto.syncSelectedNodeIds = function syncSelectedNodeIds() {
    if (this.selection?.kind !== 'node') {
      this.selectedNodeIds = new Set();
      return;
    }
    const existing = new Set(this.documentData.nodes.map((node) => node.id));
    const hidden = this.getHiddenNodeIds();
    this.selectedNodeIds = new Set(
      [...(this.selectedNodeIds || [])].filter((id) => existing.has(id) && !hidden.has(id)),
    );
    this.selectedNodeIds.add(this.selection.id);
  };

  proto.getSelectedNodeIds = function getSelectedNodeIds() {
    return [...(this.selectedNodeIds || [])];
  };

  proto.isNodeSelected = function isNodeSelected(nodeId) {
    return Boolean(this.selectedNodeIds?.has(nodeId));
  };

  proto.hasMultiSelection = function hasMultiSelection() {
    return (this.selectedNodeIds?.size || 0) > 1;
  };

  /** Select several nodes; `primary` (default: the last id) drives single-node UI. */
  proto.selectNodes = function selectNodes(nodeIds, options = {}) {
    const existing = new Set(this.documentData.nodes.map((node) => node.id));
    const ids = [...new Set((nodeIds || []).map(sanitizeId))].filter((id) => existing.has(id));
    const primaryId = ids.includes(options.primary) ? options.primary : ids[ids.length - 1];
    this.applySelection(primaryId ? { kind: 'node', id: primaryId } : null, ids);
    return this;
  };

  proto.toggleNodeSelection = function toggleNodeSelection(nodeId) {
    const ids = this.selection?.kind === 'node' ? this.getSelectedNodeIds() : [];
    if (ids.includes(nodeId)) {
      const rest = ids.filter((id) => id !== nodeId);
      return this.selectNodes(rest, { primary: rest[rest.length - 1] });
    }
    return this.selectNodes([...ids, nodeId], { primary: nodeId });
  };

  proto.selectNode = function selectNode(nodeId) {
    this.select({ kind: 'node', id: sanitizeId(nodeId) });
    return this;
  };

  proto.selectEdge = function selectEdge(edgeId) {
    this.select({ kind: 'edge', id: sanitizeId(edgeId) });
    return this;
  };

  proto.deselect = function deselect() {
    this.select(null);
    return this;
  };

  proto.resolvePreservedSelection = function resolvePreservedSelection(
    previousSelection,
    preserve,
  ) {
    if (!preserve || !previousSelection) return null;
    const exists =
      previousSelection.kind === 'node'
        ? Boolean(this.findNode(previousSelection.id))
        : Boolean(this.findEdge(previousSelection.id));
    return exists ? { kind: previousSelection.kind, id: previousSelection.id } : null;
  };
}
