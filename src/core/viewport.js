// Camera: pan/zoom/fit/center, deep-zoom bounds, grid sync, coordinate maps.

import {
  DEFAULT_MAX_SCALE,
  DEFAULT_MIN_SCALE,
  DEFAULT_WORLD_EXTENT,
  WIDE_WORLD_EXTENT,
  clamp,
  formatNumber,
  formatScale,
  getBounds,
  normalizeViewport,
  toFiniteNumber,
} from './model.js';

// Attaches the viewport methods to the editor prototype (mixin).
export function applyViewportMethods(proto) {
  proto.centerViewOn = function centerViewOn(worldX, worldY) {
    const viewport = this.documentData.viewport;
    const width = this.canvasEl.clientWidth || 800;
    const height = this.canvasEl.clientHeight || 560;
    viewport.x = formatNumber(width / 2 - worldX * viewport.scale);
    viewport.y = formatNumber(height / 2 - worldY * viewport.scale);
    this.render({ inspector: false, json: false });
    return this;
  };

  proto.zoomTo = function zoomTo(scale) {
    const viewport = this.documentData.viewport;
    const width = this.canvasEl.clientWidth || 800;
    const height = this.canvasEl.clientHeight || 560;
    this.scaleAround(
      clamp(formatScale(scale), this.minScale, this.maxScale) / viewport.scale,
      width / 2,
      height / 2,
      'viewport:zoom',
    );
    return this;
  };

  proto.clientToLocal = function clientToLocal(clientX, clientY) {
    const rect = this.canvasEl.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  };

  proto.localToWorld = function localToWorld(localX, localY) {
    const viewport = this.documentData.viewport;
    return {
      x: (localX - viewport.x) / viewport.scale,
      y: (localY - viewport.y) / viewport.scale,
    };
  };

  proto.clientToWorld = function clientToWorld(clientX, clientY) {
    const local = this.clientToLocal(clientX, clientY);
    return this.localToWorld(local.x, local.y);
  };

  proto.getViewportCenter = function getViewportCenter() {
    const width = this.canvasEl.clientWidth || 800;
    const height = this.canvasEl.clientHeight || 560;
    return this.localToWorld(width / 2, height / 2);
  };

  proto.scaleAround = function scaleAround(factor, localX, localY, reason) {
    const viewport = this.documentData.viewport;
    const anchor = this.localToWorld(localX, localY);
    const nextScale = clamp(formatScale(viewport.scale * factor), this.minScale, this.maxScale);
    if (nextScale === viewport.scale) return;

    viewport.scale = nextScale;
    viewport.x = formatNumber(localX - anchor.x * nextScale);
    viewport.y = formatNumber(localY - anchor.y * nextScale);

    this.render({ inspector: false, json: true });
    this.emitViewportChange(reason);
  };

  proto.nodeSizeBounds = function nodeSizeBounds() {
    return { min: this.minNodeSize, max: this.maxNodeSize };
  };

  proto.scaleBounds = function scaleBounds() {
    return { min: this.minScale, max: this.maxScale };
  };

  proto.normalizationLimits = function normalizationLimits() {
    return { scaleBounds: this.scaleBounds(), sizeBounds: this.nodeSizeBounds() };
  };

  proto.hasWideCamera = function hasWideCamera() {
    return this.minScale < DEFAULT_MIN_SCALE || this.maxScale > DEFAULT_MAX_SCALE;
  };

  proto.syncGrid = function syncGrid() {
    const wide = this.hasWideCamera();
    const extent = wide ? WIDE_WORLD_EXTENT : DEFAULT_WORLD_EXTENT;
    this.gridRect?.setAttribute('x', String(-extent / 2));
    this.gridRect?.setAttribute('y', String(-extent / 2));
    this.gridRect?.setAttribute('width', String(extent));
    this.gridRect?.setAttribute('height', String(extent));
    const pattern = this.svg?.querySelector('pattern');
    const path = pattern?.querySelector('path');
    if (!pattern || !path) return;
    let tile = this.gridSize;
    if (wide) {
      const scale = Math.max(this.minScale, this.documentData?.viewport?.scale || 1);
      while (tile * scale < 12 && tile < extent / 8) tile *= 4;
      while (tile * scale > 48 && tile > 1.5) tile /= 4;
      tile = formatNumber(tile);
      path.setAttribute('vector-effect', 'non-scaling-stroke');
    } else {
      path.removeAttribute('vector-effect');
    }
    path.setAttribute('stroke-width', '1');
    pattern.setAttribute('width', String(tile));
    pattern.setAttribute('height', String(tile));
    path.setAttribute('d', `M ${tile} 0 L 0 0 0 ${tile}`);
  };

  proto.setViewport = function setViewport(viewport) {
    this.documentData.viewport = normalizeViewport(viewport, this.scaleBounds());
    this.render({ inspector: false, json: true });
    this.emitViewportChange('viewport:set');
    return this;
  };

  proto.zoomIn = function zoomIn() {
    const width = this.canvasEl.clientWidth || 800;
    const height = this.canvasEl.clientHeight || 560;
    this.scaleAround(1.12, width / 2, height / 2, 'viewport:zoom');
    return this;
  };

  proto.zoomOut = function zoomOut() {
    const width = this.canvasEl.clientWidth || 800;
    const height = this.canvasEl.clientHeight || 560;
    this.scaleAround(1 / 1.12, width / 2, height / 2, 'viewport:zoom');
    return this;
  };

  proto.resetView = function resetView() {
    this.documentData.viewport = normalizeViewport({ x: 0, y: 0, scale: 1 }, this.scaleBounds());
    this.render({ inspector: false, json: true });
    this.emitViewportChange('viewport:reset');
    return this;
  };

  proto.fitView = function fitView() {
    const nodes = this.getVisibleNodes();
    if (!nodes.length) {
      return this.resetView();
    }

    const bounds = getBounds(nodes);
    const width = this.canvasEl.clientWidth || 800;
    const height = this.canvasEl.clientHeight || 560;
    const padding = 80;
    const contentWidth = Math.max(1, bounds.right - bounds.left);
    const contentHeight = Math.max(1, bounds.bottom - bounds.top);
    const scale = formatScale(
      clamp(
        Math.min((width - padding * 2) / contentWidth, (height - padding * 2) / contentHeight),
        this.minScale,
        this.maxScale,
      ),
    );

    this.documentData.viewport = {
      x: formatNumber(width / 2 - ((bounds.left + bounds.right) / 2) * scale),
      y: formatNumber(height / 2 - ((bounds.top + bounds.bottom) / 2) * scale),
      scale,
    };

    this.render({ inspector: false, json: true });
    this.emitViewportChange('viewport:fit');
    return this;
  };

  proto.fitNode = function fitNode(nodeId, padding = 48) {
    const node = this.findNode(nodeId);
    if (!node || this.isNodeHidden(node.id)) return this;
    const pad = Math.max(0, toFiniteNumber(padding, 48));
    const width = this.canvasEl.clientWidth || 800;
    const height = this.canvasEl.clientHeight || 560;
    const availableWidth = Math.max(1, width - pad * 2);
    const availableHeight = Math.max(1, height - pad * 2);
    const scale = formatScale(
      clamp(
        Math.min(
          availableWidth / Math.max(1, node.width),
          availableHeight / Math.max(1, node.height),
        ),
        this.minScale,
        this.maxScale,
      ),
    );
    const centerX = node.x + node.width / 2;
    const centerY = node.y + node.height / 2;
    this.documentData.viewport = {
      x: formatNumber(width / 2 - centerX * scale),
      y: formatNumber(height / 2 - centerY * scale),
      scale,
    };
    this.render({ inspector: false, json: true });
    this.emitViewportChange('viewport:fit-node');
    return this;
  };
}
