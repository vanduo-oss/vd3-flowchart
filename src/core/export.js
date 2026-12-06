// SVG export (exportSvg); print/PNG land here in the features change.

import {
  FLOWCHART_COLOR_PRESET_FALLBACKS,
  canvasSizeOf,
  SVG_NS,
  formatNumber,
  getBounds,
  sanitizeCssColor,
  svgEl,
  toFiniteNumber,
} from './model.js';

export const FLOWCHART_COLOR_PRESET_DARK_FALLBACKS = {
  primary: { fill: '#1e3a8a', stroke: '#60a5fa', text: '#dbeafe', edge: '#60a5fa' },
  secondary: { fill: '#312e81', stroke: '#818cf8', text: '#e0e7ff', edge: '#818cf8' },
  success: { fill: '#14532d', stroke: '#4ade80', text: '#dcfce7', edge: '#4ade80' },
  warning: { fill: '#78350f', stroke: '#fbbf24', text: '#fef3c7', edge: '#fbbf24' },
  danger: { fill: '#7f1d1d', stroke: '#f87171', text: '#fee2e2', edge: '#f87171' },
  info: { fill: '#0c4a6e', stroke: '#38bdf8', text: '#e0f2fe', edge: '#38bdf8' },
  violet: { fill: '#581c87', stroke: '#c084fc', text: '#f3e8ff', edge: '#c084fc' },
  teal: { fill: '#134e4a', stroke: '#2dd4bf', text: '#ccfbf1', edge: '#2dd4bf' },
  orange: { fill: '#7c2d12', stroke: '#fb923c', text: '#ffedd5', edge: '#fb923c' },
  pink: { fill: '#831843', stroke: '#f472b6', text: '#fce7f3', edge: '#f472b6' },
  neutral: { fill: '#1e293b', stroke: '#94a3b8', text: '#f1f5f9', edge: '#94a3b8' },
};

// Attaches the export methods to the editor prototype (mixin).
export function applyExportMethods(proto) {
  // scope: 'all' (default, 1.6.1 behavior) serializes the full graph — when
  // viewport culling has culled nodes from the live DOM, the scene is rendered
  // once into detached layers so the export still covers every node/edge.
  // 'viewport' crops the export to the current viewport (the culled scene).
  proto.exportSvg = function exportSvg(options = {}) {
    const scope = options.scope === 'viewport' ? 'viewport' : 'all';
    // Exports clone the scene layers, so make sure any queued render is flushed.
    this.flushRender?.();
    const padding = Math.max(0, toFiniteNumber(options.padding, 32));
    const visibleNodes = this.getVisibleNodes();
    let viewX = 0;
    let viewY = 0;
    let viewWidth = 800;
    let viewHeight = 560;

    if (scope === 'viewport') {
      const viewport = this.documentData.viewport;
      const scale = viewport.scale || 1;
      const { width: canvasW, height: canvasH } = canvasSizeOf(this);
      const width = canvasW || 800;
      const height = canvasH || 560;
      viewX = formatNumber(-viewport.x / scale);
      viewY = formatNumber(-viewport.y / scale);
      viewWidth = formatNumber(width / scale);
      viewHeight = formatNumber(height / scale);
    } else if (visibleNodes.length) {
      const bounds = getBounds(visibleNodes);
      viewX = formatNumber(bounds.left - padding);
      viewY = formatNumber(bounds.top - padding);
      viewWidth = formatNumber(Math.max(1, bounds.right - bounds.left + padding * 2));
      viewHeight = formatNumber(Math.max(1, bounds.bottom - bounds.top + padding * 2));
    }

    const exportRoot = svgEl('svg', {
      xmlns: SVG_NS,
      viewBox: `${viewX} ${viewY} ${viewWidth} ${viewHeight}`,
      width: viewWidth,
      height: viewHeight,
      class: 'vd-flowchart-export',
    });

    const isDarkTheme = (() => {
      const explicitTheme =
        this.element?.closest?.('[data-theme]')?.getAttribute('data-theme') ||
        document.documentElement?.getAttribute('data-theme');
      if (explicitTheme === 'dark') return true;
      if (explicitTheme === 'light') return false;
      return Boolean(window.matchMedia?.('(prefers-color-scheme: dark)')?.matches);
    })();
    const presetFallbacks = isDarkTheme
      ? FLOWCHART_COLOR_PRESET_DARK_FALLBACKS
      : FLOWCHART_COLOR_PRESET_FALLBACKS;
    const computedStyle =
      typeof window.getComputedStyle === 'function'
        ? window.getComputedStyle(this.root || this.element)
        : null;
    const readCssVar = (name, fallback) => {
      const val = computedStyle?.getPropertyValue(name)?.trim();
      return val && !val.includes('var(') ? val : fallback;
    };
    const defaultSurface = readCssVar(
      '--vd-flowchart-surface',
      readCssVar('--vd-bg-primary', isDarkTheme ? '#0f172a' : '#ffffff'),
    );
    const defaultNodeFill = readCssVar(
      '--vd-flowchart-node-fill',
      isDarkTheme ? '#1e293b' : '#ffffff',
    );
    const defaultNodeStroke = readCssVar(
      '--vd-flowchart-node-stroke',
      isDarkTheme ? '#94a3b8' : '#475569',
    );
    const defaultNodeText = readCssVar(
      '--vd-flowchart-node-text',
      isDarkTheme ? '#f1f5f9' : '#0f172a',
    );
    const defaultEdgeStroke = readCssVar(
      '--vd-flowchart-edge-stroke',
      isDarkTheme ? '#94a3b8' : '#475569',
    );
    const resolvePresetColor = (presetName, slot) => {
      const fallback = presetFallbacks[presetName]?.[slot];
      if (!fallback) return null;
      return readCssVar(`--vd-flowchart-palette-${presetName}-${slot}`, fallback);
    };
    const hasAnimatedEdge = this.documentData.edges.some((edge) => edge.strokeStyle === 'animated');

    const styleEl = svgEl('style');
    const styleRules = [
      '.vd-flowchart-export { font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }',
      `.vd-flowchart-node-shape { fill: ${defaultNodeFill}; stroke: ${defaultNodeStroke}; stroke-width: 2px; }`,
      '.vd-flowchart-node--textbox .vd-flowchart-node-shape { stroke-dasharray: 6 4; }',
      `.vd-flowchart-node--junction .vd-flowchart-node-shape { fill: #2563eb; stroke: ${defaultNodeFill}; }`,
      `.vd-flowchart-node-text { fill: ${defaultNodeText}; font-size: 14px; font-weight: 600; dominant-baseline: middle; text-anchor: middle; }`,
      `.vd-flowchart-edge-path { fill: none; stroke: ${defaultEdgeStroke}; stroke-linecap: round; stroke-linejoin: round; }`,
      `.vd-flowchart-edge-label { fill: ${defaultNodeText}; font-size: 12px; font-weight: 600; paint-order: stroke; stroke: ${defaultSurface}; stroke-width: 5px; }`,
    ];
    if (hasAnimatedEdge) {
      styleRules.push(
        '@keyframes vd-flowchart-edge-flow { to { stroke-dashoffset: -26; } }',
        '.vd-flowchart-edge.is-stroke-animated .vd-flowchart-edge-path { animation: vd-flowchart-edge-flow 900ms linear infinite; }',
        '@media (prefers-reduced-motion: reduce) { .vd-flowchart-edge.is-stroke-animated .vd-flowchart-edge-path { animation: none; } }',
      );
    }
    styleEl.textContent = styleRules.join('\n');
    exportRoot.appendChild(styleEl);

    // Pick the scene source: the live (possibly culled) layers, or — for
    // scope 'all' with culled nodes — a one-off full render into detached
    // layers, leaving the live DOM untouched.
    let edgesClone;
    let nodesClone;
    let defsClone;
    if (scope === 'all' && this.lastCulledCount > 0 && typeof this.renderSceneInto === 'function') {
      const targets = {
        edgesLayer: svgEl('g', { class: this.edgesLayer.getAttribute('class') }),
        previewLayer: svgEl('g', { class: this.previewLayer.getAttribute('class') }),
        nodesLayer: svgEl('g', { class: this.nodesLayer.getAttribute('class') }),
        overlayLayer: svgEl('g', { class: this.overlayLayer.getAttribute('class') }),
        markerDefs: svgEl('g'),
      };
      const saved = {
        edgesLayer: this.edgesLayer,
        previewLayer: this.previewLayer,
        nodesLayer: this.nodesLayer,
        overlayLayer: this.overlayLayer,
        markerDefs: this.markerDefs,
        markerIds: this.markerIds,
        nodeElements: this.nodeElements,
        edgeElements: this.edgeElements,
        incidentEdges: this.incidentEdges,
        sceneNodeMap: this.sceneNodeMap,
        sceneHidden: this.sceneHidden,
        sceneOutgoing: this.sceneOutgoing,
      };
      this.renderSceneInto(targets, { cull: false });
      edgesClone = targets.edgesLayer.cloneNode(true);
      nodesClone = targets.nodesLayer.cloneNode(true);
      defsClone = targets.markerDefs.cloneNode(true);
      Object.assign(this, saved);
    } else {
      edgesClone = this.edgesLayer.cloneNode(true);
      nodesClone = this.nodesLayer.cloneNode(true);
      defsClone = this.markerDefs.cloneNode(true);
    }

    if (defsClone) {
      defsClone.querySelectorAll('path, circle').forEach((shape) => {
        const fill = shape.getAttribute('fill') || '';
        const preset = fill.match(/--vd-flowchart-palette-([a-z]+)-edge/);
        if (preset) {
          const resolved = resolvePresetColor(preset[1], 'edge');
          if (resolved) {
            shape.setAttribute('fill', resolved);
            return;
          }
        }
        if (fill.includes('var(')) shape.setAttribute('fill', defaultEdgeStroke);
      });
      exportRoot.appendChild(defsClone);
    }

    if (
      typeof options.background === 'string' &&
      options.background.trim() &&
      options.background.trim() !== 'transparent'
    ) {
      const bgColor =
        options.background.trim() === 'theme'
          ? defaultSurface
          : sanitizeCssColor(options.background.trim()) || defaultSurface;
      exportRoot.appendChild(
        svgEl('rect', {
          x: viewX,
          y: viewY,
          width: viewWidth,
          height: viewHeight,
          fill: bgColor,
        }),
      );
    }

    const sceneGroup = svgEl('g', { class: 'vd-flowchart-export-scene' });
    edgesClone
      .querySelectorAll(
        '.vd-flowchart-edge-hit, .vd-flowchart-edge-selection, .vd-flowchart-waypoints',
      )
      .forEach((el) => el.remove());
    edgesClone.querySelectorAll('.vd-flowchart-edge').forEach((edgeGroup) => {
      edgeGroup.classList.remove('is-selected', 'is-reconnecting');
      const edgeId = edgeGroup.getAttribute('data-edge-id');
      const edge = this.findEdge(edgeId);
      const pathEl = edgeGroup.querySelector('.vd-flowchart-edge-path');
      if (edge && pathEl) {
        const stroke = edge.color
          ? resolvePresetColor(edge.color, 'edge') || edge.color
          : defaultEdgeStroke;
        pathEl.setAttribute('stroke', stroke);
        pathEl.style.stroke = stroke;
      }
    });

    nodesClone
      .querySelectorAll(
        '.vd-flowchart-ports, .vd-flowchart-resize-handles, .vd-flowchart-node-lock, .vd-flowchart-collapse-badge, .vd-flowchart-selection-box',
      )
      .forEach((el) => el.remove());
    nodesClone.querySelectorAll('.vd-flowchart-node').forEach((nodeGroup) => {
      nodeGroup.classList.remove('is-selected', 'is-multi-selected', 'is-dragging');
      const nodeId = nodeGroup.getAttribute('data-node-id');
      const node = this.findNode(nodeId);
      if (!node) return;
      const shapeEl = nodeGroup.querySelector('.vd-flowchart-node-shape');
      const labelEl = nodeGroup.querySelector('.vd-flowchart-node-text');
      const presetFill = node.color ? resolvePresetColor(node.color, 'fill') : null;
      const presetStroke = node.color ? resolvePresetColor(node.color, 'stroke') : null;
      const presetText = node.color ? resolvePresetColor(node.color, 'text') : null;
      if (shapeEl) {
        const fill =
          node.fill || presetFill || (node.type === 'junction' ? '#2563eb' : defaultNodeFill);
        const stroke =
          node.stroke ||
          presetStroke ||
          (node.type === 'junction' ? defaultNodeFill : defaultNodeStroke);
        shapeEl.setAttribute('fill', fill);
        shapeEl.setAttribute('stroke', stroke);
        shapeEl.style.fill = fill;
        shapeEl.style.stroke = stroke;
      }
      if (labelEl) {
        const textColor = node.textColor || presetText || defaultNodeText;
        labelEl.setAttribute('fill', textColor);
        labelEl.style.fill = textColor;
      }
    });

    sceneGroup.appendChild(edgesClone);
    sceneGroup.appendChild(nodesClone);
    exportRoot.appendChild(sceneGroup);

    // beforeExport middleware: listeners receive the standalone <svg> element
    // and may rewrite it (void — export always proceeds).
    this.emit('beforeExport', exportRoot);

    return exportRoot.outerHTML;
  };
}
