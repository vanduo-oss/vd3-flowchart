// Editor UX additions installed as instance methods (the core prototype surface
// stays pinned): snapToGrid (wired in interactions), gridLines (syncGrid),
// zoomToSelection, find(text) + highlight, markHistory(label), theme, labels.

import { clamp, formatNumber, formatScale, getBounds } from '../core/model.js';

// Frame the current selection (nodes, or the endpoints of a selected edge).
export function zoomToSelection(editor) {
  let ids = editor.getSelectedNodeIds();
  if (!ids.length && editor.selection?.kind === 'edge') {
    const edge = editor.findEdge(editor.selection.id);
    if (edge) ids = [edge.from.nodeId, edge.to.nodeId];
  }
  const nodes = ids.map((id) => editor.findNode(id)).filter(Boolean);
  if (!nodes.length) return editor;
  const bounds = getBounds(nodes);
  const width = editor.canvasEl.clientWidth || 800;
  const height = editor.canvasEl.clientHeight || 560;
  const padding = 80;
  const contentWidth = Math.max(1, bounds.right - bounds.left);
  const contentHeight = Math.max(1, bounds.bottom - bounds.top);
  const scale = formatScale(
    clamp(
      Math.min((width - padding * 2) / contentWidth, (height - padding * 2) / contentHeight),
      editor.minScale,
      editor.maxScale,
    ),
  );
  editor.documentData.viewport = {
    x: formatNumber(width / 2 - ((bounds.left + bounds.right) / 2) * scale),
    y: formatNumber(height / 2 - ((bounds.top + bounds.bottom) / 2) * scale),
    scale,
  };
  editor.render({ inspector: false, json: true });
  editor.emitViewportChange('viewport:zoom-to-selection');
  return editor;
}

// find(text): case-insensitive substring match on node text; selects the
// matches, centres the first one, and marks them with .vd-flowchart-find-highlight.
// Returns the matching node ids.
export function find(editor, text) {
  const needle = String(text ?? '')
    .trim()
    .toLowerCase();
  editor.findHighlights = [];
  if (!needle) {
    editor.render({ scene: true, inspector: false, json: false });
    return [];
  }
  const matches = editor.documentData.nodes
    .filter((node) =>
      String(node.text || '')
        .toLowerCase()
        .includes(needle),
    )
    .map((node) => node.id);
  editor.findHighlights = matches;
  if (matches.length) {
    editor.selectNodes(matches, { primary: matches[0] });
    const first = editor.findNode(matches[0]);
    if (first) editor.centerViewOn(first.x + first.width / 2, first.y + first.height / 2);
    editor.render({ scene: true, inspector: false, json: false });
    // Renders may be rAF-batched in the browser; highlights read the scene DOM.
    editor.flushRender?.();
    matches.forEach((id) => {
      const element = editor.nodeElements?.get(id);
      element?.classList.add('vd-flowchart-find-highlight');
      element
        ?.querySelector('.vd-flowchart-node-text')
        ?.classList.add('vd-flowchart-find-highlight');
    });
  } else {
    editor.render({ scene: true, inspector: false, json: false });
  }
  return matches;
}

// markHistory(label): force a named checkpoint onto the undo stack, bypassing
// coalescing, so undo stops exactly at this label.
export function markHistory(editor, label) {
  if (!editor.historyEnabled) return editor;
  const reason = String(label || 'mark').slice(0, 80);
  const snapshot = editor.toJSON();
  if (editor.historyIndex < editor.history.length - 1) {
    editor.history.length = editor.historyIndex + 1;
  }
  editor.history.push({ reason, targetKey: '', snapshot });
  if (editor.history.length > editor.historyLimit) {
    editor.history.shift();
  }
  editor.historyIndex = editor.history.length - 1;
  editor.emitHistoryState(reason);
  return editor;
}

// theme prop: set/remove data-theme on the shell ('auto' clears it so the CSS
// cascade / prefers-color-scheme applies).
export function applyTheme(editor) {
  if (!editor.root) return editor;
  if (editor.theme && editor.theme !== 'auto') {
    editor.root.setAttribute('data-theme', editor.theme);
  } else {
    editor.root.removeAttribute('data-theme');
  }
  return editor;
}

// Re-apply chrome labels (toolbar titles/aria, panel titles) after a labels
// update; the panels re-render on the next render().
export function syncChromeLabels(editor) {
  const t = editor.t;
  if (!t || !editor.toolbar) return editor;
  editor.toolbar.setAttribute('aria-label', t('toolbarLabel', 'Flowchart tools'));
  // Keys match FLOWCHART_DEFAULT_LABELS / the toolbar item actions.
  const actionLabels = {
    'zoom-out': ['zoom-out', 'Zoom out'],
    'zoom-in': ['zoom-in', 'Zoom in'],
    'reset-view': ['reset-view', 'Reset view'],
    'fit-view': ['fit-view', 'Fit view'],
    undo: ['undo', 'Undo'],
    redo: ['redo', 'Redo'],
    'color-popover': ['colorSelection', 'Color selection'],
    clear: ['clearCanvas', 'Clear canvas'],
    shortcuts: ['keyboardShortcuts', 'Keyboard shortcuts'],
    minimap: ['toggleMinimap', 'Toggle minimap'],
  };
  editor.toolbar.querySelectorAll('[data-flowchart-action]').forEach((button) => {
    const action = button.getAttribute('data-flowchart-action');
    const entry = actionLabels[action];
    if (!entry) return;
    button.setAttribute('title', t(entry[0], entry[1]));
    button.setAttribute('aria-label', t(entry[0], entry[1]));
  });
  if (editor.colorPopover) {
    editor.colorPopover.setAttribute('aria-label', t('colorPresets', 'Color presets'));
  }
  if (editor.arrangeSelect) {
    editor.arrangeSelect.setAttribute('aria-label', t('layoutMode', 'Layout mode'));
    editor.arrangeSelect.setAttribute('title', t('layoutMode', 'Auto-arrange layout'));
  }
  editor.syncCanvasLabel?.();
  return editor;
}

export function installUx(editor) {
  editor.zoomToSelection = () => zoomToSelection(editor);
  editor.find = (text) => find(editor, text);
  editor.markHistory = (label) => markHistory(editor, label);
  editor.applyTheme = () => applyTheme(editor);
  editor.syncChromeLabels = () => syncChromeLabels(editor);
  editor.findHighlights = [];
}
