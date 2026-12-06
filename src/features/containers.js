// Containers / swimlanes (node.parentId): auto-grow, drag clamping, and lane
// helpers. Pure functions over the editor's document; installed onto the editor
// instance by ./index.js (the core prototype surface stays pinned).

import {
  CONTAINER_PADDING,
  clamp,
  formatNumber,
  getBounds,
  getChildrenByParent,
  isContainerNode,
} from '../core/model.js';

export { getChildrenByParent, isContainerNode };

// Recompute every container's rect from its children's bbox + padding.
// Silent (no change event): the next emitChange snapshots the grown rect, so
// undo steps capture it. Childless containers keep their manual size; locked
// containers keep their manual rect (their children are drag-clamped instead).
export function syncContainerBounds(editor) {
  const nodes = editor.documentData.nodes;
  // One pass to index children by parent — getChildrenByParent per node would
  // make every scene render O(n^2) on large documents.
  const childrenByParent = new Map();
  nodes.forEach((node) => {
    if (node.parentId && node.parentId !== node.id) {
      let list = childrenByParent.get(node.parentId);
      if (!list) childrenByParent.set(node.parentId, (list = []));
      list.push(node);
    }
  });
  nodes.forEach((node) => {
    const children = childrenByParent.get(node.id);
    const container =
      (children && children.length > 0) ||
      node.data?.container === true ||
      node.data?.lane === true;
    if (!container || node.locked) return;
    if (!children || !children.length) return;
    const bounds = getBounds(children);
    const nextX = formatNumber(bounds.left - CONTAINER_PADDING.left);
    const nextY = formatNumber(bounds.top - CONTAINER_PADDING.top);
    const nextWidth = formatNumber(
      bounds.right - bounds.left + CONTAINER_PADDING.left + CONTAINER_PADDING.right,
    );
    const nextHeight = formatNumber(
      bounds.bottom - bounds.top + CONTAINER_PADDING.top + CONTAINER_PADDING.bottom,
    );
    if (
      nextX !== node.x ||
      nextY !== node.y ||
      nextWidth !== node.width ||
      nextHeight !== node.height
    ) {
      node.x = nextX;
      node.y = nextY;
      node.width = nextWidth;
      node.height = nextHeight;
    }
  });
}

// Clamp a dragged child inside its parent's rect (used when the parent is
// locked — unlocked parents auto-grow instead). Returns adjusted per-node
// positions for the dragged ids.
export function clampChildToParent(editor, node, x, y) {
  const parent = node.parentId ? editor.findNode(node.parentId) : null;
  if (!parent || !parent.locked) return { x, y };
  return {
    x: formatNumber(clamp(x, parent.x, parent.x + parent.width - node.width)),
    y: formatNumber(clamp(y, parent.y, parent.y + parent.height - node.height)),
  };
}
