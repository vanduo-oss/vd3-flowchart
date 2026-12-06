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
  nodes.forEach((node) => {
    if (!isContainerNode(nodes, node) || node.locked) return;
    const children = getChildrenByParent(nodes, node.id);
    if (!children.length) return;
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
