// Undo/redo: snapshot stack, coalescing, batchHistory, undo/redo.

import { deepClone, normalizeDocument, normalizeViewport } from './model.js';

export const COALESCING_REASONS = new Set(['node:update', 'edge:update', 'node:nudge']);

// Attaches the history methods to the editor prototype (mixin).
export function applyHistoryMethods(proto) {
  // --- History (undo / redo) ----------------------------------------------
  // Every document mutation funnels through emitChange(), so recording there
  // captures all of them with exactly one entry per committed gesture (live
  // drag/resize only render()). Viewport pan/zoom go through emitViewportChange
  // and are intentionally not recorded — undo is for content, not the camera.
  proto.seedHistory = function seedHistory() {
    if (!this.historyEnabled) return;
    this.history = [
      {
        reason: 'init',
        targetKey: '',
        snapshot: JSON.stringify(this.toJSON(), null, 2),
        trusted: true,
      },
    ];
    this.historyIndex = 0;
  };

  proto.recordHistory = function recordHistory(reason, snapshotText) {
    // `snapshotText` lets emitChange reuse its one serialization per mutation.
    // Entries recorded from the live (already normalized) document are marked
    // trusted, so undo/redo can JSON.parse them instead of re-normalizing.
    const snapshot = snapshotText ?? JSON.stringify(this.toJSON(), null, 2);
    const targetKey = this.selection ? `${this.selection.kind}:${this.selection.id}` : '';
    const top = this.history[this.historyIndex];
    const atTip = Boolean(top) && this.historyIndex === this.history.length - 1;
    // Naming a node right after inserting it is part of the same gesture.
    const namesInsertedNode =
      this.coalesceInsertedText && top?.reason === 'node:insert' && reason === 'node:update';
    const canCoalesce =
      atTip &&
      top.targetKey === targetKey &&
      (namesInsertedNode || (COALESCING_REASONS.has(reason) && top.reason === reason));

    if (canCoalesce) {
      top.snapshot = snapshot;
      return;
    }

    if (this.historyIndex < this.history.length - 1) {
      this.history.length = this.historyIndex + 1;
    }
    this.history.push({ reason, targetKey, snapshot, trusted: true });
    if (this.history.length > this.historyLimit) {
      this.history.shift();
    }
    this.historyIndex = this.history.length - 1;
    this.emitHistoryState(reason);
  };

  // `trusted` (internal, set by undo/redo for entries recordHistory/seedHistory
  // wrote from the live document) skips re-normalization: the snapshot is a
  // JSON string of an already-normalized document, so a plain parse is enough.
  proto.applyHistorySnapshot = function applyHistorySnapshot(snapshot, reason, trusted = false) {
    this.isApplyingHistory = true;
    this.stopTextEdit({ commit: false });
    this.activeTool = null;
    this.reconnectEdgeId = null;
    // Preserve the current camera so undo/redo never makes the view jump.
    const currentViewport = deepClone(this.documentData.viewport);
    const previousSelection = this.selection;
    this.documentData =
      trusted && typeof snapshot === 'string'
        ? JSON.parse(snapshot)
        : normalizeDocument(snapshot, this.normalizationLimits());
    this.documentData.viewport = normalizeViewport(currentViewport, this.scaleBounds());
    this.selection = this.resolvePreservedSelection(previousSelection, true);
    this.render();
    this.emitChange(reason);
    this.isApplyingHistory = false;
    this.emitHistoryState(reason);
  };

  proto.emitHistoryState = function emitHistoryState(reason) {
    this.updateHistoryButtons();
    this.emit('history', { reason, canUndo: this.canUndo(), canRedo: this.canRedo() });
  };

  proto.canUndo = function canUndo() {
    return this.historyEnabled && this.historyIndex > 0;
  };

  proto.canRedo = function canRedo() {
    return this.historyEnabled && this.historyIndex < this.history.length - 1;
  };

  proto.undo = function undo() {
    if (!this.canUndo()) return this;
    this.historyIndex -= 1;
    const entry = this.history[this.historyIndex];
    this.applyHistorySnapshot(entry.snapshot, 'undo', Boolean(entry.trusted));
    return this;
  };

  proto.redo = function redo() {
    if (!this.canRedo()) return this;
    this.historyIndex += 1;
    const entry = this.history[this.historyIndex];
    this.applyHistorySnapshot(entry.snapshot, 'redo', Boolean(entry.trusted));
    return this;
  };

  proto.clearHistory = function clearHistory() {
    this.seedHistory();
    this.emitHistoryState('history:clear');
    return this;
  };

  proto.updateHistoryButtons = function updateHistoryButtons() {
    if (this.undoButton) this.undoButton.disabled = this.readonly || !this.canUndo();
    if (this.redoButton) this.redoButton.disabled = this.readonly || !this.canRedo();
  };

  // Run `fn` with history recording suspended, then record a single entry for
  // everything it changed (change events still fire for each mutation).
  proto.batchHistory = function batchHistory(reason, fn) {
    this.historyBatchDepth += 1;
    let result;
    try {
      result = fn();
    } finally {
      this.historyBatchDepth -= 1;
    }
    if (this.historyBatchDepth === 0 && this.historyBatchDirty) {
      this.historyBatchDirty = false;
      if (this.historyEnabled && !this.isApplyingHistory) this.recordHistory(reason);
    }
    return result;
  };
}
