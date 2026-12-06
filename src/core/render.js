// Scene rendering: layers, renderScene/renderNode/renderEdge, drag frames.

import { DIRECTION_PORTS } from '../mindmap.js';
import { buildEdgePath } from './edges.js';
import { appendIcon } from './icons.js';
import {
  FLOWCHART_COLOR_PRESETS,
  clearChildren,
  edgeVisualScale,
  formatNumber,
  formatScale,
  getChildrenByParent,
  getRegisteredNodeType,
  isContainerNode,
  isNodeResizable,
  nodeVisualScale,
  normalizeEdgeStrokeStyle,
  svgEl,
} from './model.js';
import {
  COLLAPSE_TOGGLE_OFFSET,
  CONNECTION_PORT_HIT_RADIUS,
  CONNECTION_PORT_RADIUS,
  RESIZE_HANDLES,
  RESIZE_HANDLE_SIZE,
  RESIZE_PORT_GAP,
  estimateChars,
  getNodeFontMetrics,
  getNodePorts,
  getPortHandlePosition,
  getPortNormal,
  getPortPosition,
  getResizeCursor,
  getResizeHandlePosition,
  wrapText,
} from './nodes.js';

export const SELECTION_OUTSET = 4;

export const SELECTION_BOX_TYPES = new Set(['circle', 'diamond', 'label']);

export const RECONNECT_ENDPOINT_RADIUS = 7;

export const RECONNECT_ENDPOINT_HIT_RADIUS = 12;

// Attaches the render methods to the editor prototype (mixin).
export function applyRenderMethods(proto) {
  proto.render = function render(options = {}) {
    if (this.destroyed) return;
    this.syncGrid();

    const shouldRenderScene = options.scene !== false;
    const shouldRenderInspector = options.inspector !== false;
    const shouldRenderJson = options.json !== false;

    if (shouldRenderScene) this.renderScene();
    if (shouldRenderInspector) this.renderSelectionPanel();
    if (shouldRenderJson) this.syncJsonTextarea();
    if (shouldRenderInspector) this.renderGraphOutline();
    this.updateToolbarLabel();
    this.updatePaletteState();
    this.positionTextEditor();
    this.scheduleMinimap();
    this.emit('afterRender', { options });
  };

  proto.renderScene = function renderScene() {
    this.syncSelectedNodeIds();
    // Containers auto-grow to their children before anything renders.
    this.syncContainerBounds?.();
    const viewport = this.documentData.viewport;
    this.world.setAttribute(
      'transform',
      `matrix(${viewport.scale} 0 0 ${viewport.scale} ${viewport.x} ${viewport.y})`,
    );

    clearChildren(this.edgesLayer);
    clearChildren(this.previewLayer);
    clearChildren(this.nodesLayer);
    clearChildren(this.overlayLayer);
    clearChildren(this.markerDefs);
    this.markerIds = new Map();

    const hidden = this.getHiddenNodeIds();
    this.sceneHidden = hidden;
    this.sceneOutgoing = this.getOutgoingMap();
    const nodeMap = new Map(
      this.documentData.nodes.filter((node) => !hidden.has(node.id)).map((node) => [node.id, node]),
    );
    this.sceneNodeMap = nodeMap;
    this.nodeElements = new Map();
    this.edgeElements = new Map();
    this.incidentEdges = new Map();

    this.documentData.edges.forEach((edge) => {
      const edgeElement = this.renderEdge(edge, nodeMap);
      if (edgeElement) {
        this.edgesLayer.appendChild(edgeElement);
        this.edgeElements.set(edge.id, edgeElement);
        for (const id of new Set([edge.from.nodeId, edge.to.nodeId])) {
          if (!this.incidentEdges.has(id)) this.incidentEdges.set(id, []);
          this.incidentEdges.get(id).push(edge);
        }
      }
    });

    if (this.interaction?.kind === 'connect' || this.interaction?.kind === 'reconnect') {
      this.previewLayer.appendChild(this.renderPreviewEdge(this.interaction));
    }

    // Containers/swimlanes render behind everything else (stable sort keeps
    // the 1.6.1 order when no containers exist).
    const renderOrder = [...this.documentData.nodes].sort((a, b) => {
      const aContainer = isContainerNode(this.documentData.nodes, a) ? 1 : 0;
      const bContainer = isContainerNode(this.documentData.nodes, b) ? 1 : 0;
      return bContainer - aContainer; // containers first => painted behind
    });
    renderOrder.forEach((node) => {
      if (hidden.has(node.id)) return;
      const element = this.renderNode(node);
      this.nodesLayer.appendChild(element);
      this.nodeElements.set(node.id, element);
    });

    if (this.reconnectEdgeId && !this.readonly) {
      const reconnectEdge = this.findEdge(this.reconnectEdgeId);
      if (reconnectEdge) {
        const fromNode = nodeMap.get(reconnectEdge.from.nodeId);
        const toNode = nodeMap.get(reconnectEdge.to.nodeId);
        if (fromNode && toNode) {
          this.overlayLayer.appendChild(
            this.renderReconnectEndpoints(reconnectEdge, fromNode, toNode),
          );
        }
      }
    }

    // Collaboration presence cursors live in the overlay layer (aria-hidden).
    this.renderPresence?.();

    this.syncConnectingState();
  };

  // Drag frames change one translation and its connected paths. Keep unrelated
  // SVG elements intact; the release event still refreshes inspector/history.
  proto.renderDraggedNode = function renderDraggedNode(node) {
    const element = this.nodeElements?.get(node.id);
    if (!element) {
      this.render({ inspector: false, json: false });
      return;
    }
    element.setAttribute('transform', `translate(${formatNumber(node.x)} ${formatNumber(node.y)})`);
    element.classList.add('is-dragging');
    for (const edge of this.incidentEdges.get(node.id) || []) {
      const previous = this.edgeElements.get(edge.id);
      const next = this.renderEdge(edge, this.sceneNodeMap);
      if (previous && next) {
        previous.replaceWith(next);
        this.edgeElements.set(edge.id, next);
      }
    }
  };

  proto.applyEdgeMarkers = function applyEdgeMarkers(pathElement, edge, edgeScale = 1) {
    const width = this.getEdgeStrokeWidth(edge);
    const color = edge.color || '';
    if (edge.startMarker && edge.startMarker !== 'none') {
      pathElement.setAttribute(
        'marker-start',
        `url(#${this.getMarkerId(edge.startMarker, 'start', width, edgeScale, color)})`,
      );
    }
    if (edge.endMarker && edge.endMarker !== 'none') {
      pathElement.setAttribute(
        'marker-end',
        `url(#${this.getMarkerId(edge.endMarker, 'end', width, edgeScale, color)})`,
      );
    }
  };

  proto.renderEdge = function renderEdge(edge, nodeMap) {
    const fromNode = nodeMap.get(edge.from.nodeId);
    const toNode = nodeMap.get(edge.to.nodeId);
    if (!fromNode || !toNode) return null;

    const visual = edgeVisualScale(fromNode, toNode);
    const edgePath = buildEdgePath(edge, fromNode, toNode, this);
    const selected = this.selection?.kind === 'edge' && this.selection.id === edge.id;
    const inReconnectMode = this.reconnectEdgeId === edge.id;
    const strokeStyle = normalizeEdgeStrokeStyle(edge.strokeStyle);
    const strokeClass = strokeStyle !== 'solid' ? ` is-stroke-${strokeStyle}` : '';

    const group = svgEl('g', {
      class: `vd-flowchart-edge${selected ? ' is-selected' : ''}${inReconnectMode ? ' is-reconnecting' : ''}${strokeClass}`,
      'data-edge-id': edge.id,
    });
    if (edge.color) {
      if (FLOWCHART_COLOR_PRESETS.includes(edge.color) && edge.color !== 'default') {
        group.setAttribute('data-color', edge.color);
      } else {
        group.setAttribute('data-color', 'custom');
      }
    }
    const baseStroke = this.getEdgeStrokeWidth(edge);
    const strokeWidth =
      visual < 0.999 ? formatNumber(Math.max(0.02, baseStroke * visual)) : baseStroke;

    if (selected) {
      group.appendChild(
        svgEl('path', {
          class: 'vd-flowchart-edge-selection',
          d: edgePath.d,
          'stroke-width':
            visual < 0.999
              ? formatNumber((baseStroke + 7) * visual)
              : formatNumber(strokeWidth + 7),
        }),
      );
    }

    const visiblePath = svgEl('path', {
      class: 'vd-flowchart-edge-path',
      d: edgePath.d,
      'stroke-width': strokeWidth,
      'data-edge-id': edge.id,
    });
    if (edge.color && !FLOWCHART_COLOR_PRESETS.includes(edge.color)) {
      visiblePath.style.stroke = edge.color;
    }
    if (strokeStyle === 'dashed' || strokeStyle === 'animated') {
      visiblePath.setAttribute(
        'stroke-dasharray',
        visual < 0.999 ? `${formatNumber(8 * visual)} ${formatNumber(5 * visual)}` : '8 5',
      );
    } else if (strokeStyle === 'dotted') {
      visiblePath.setAttribute(
        'stroke-dasharray',
        visual < 0.999 ? `${formatNumber(2 * visual)} ${formatNumber(5 * visual)}` : '2 5',
      );
    }
    this.applyEdgeMarkers(visiblePath, edge, visual);

    const hitPath = svgEl('path', {
      class: 'vd-flowchart-edge-hit',
      d: edgePath.d,
      'stroke-width': this.getEdgeHitStrokeWidth(edge, visual),
      'data-edge-id': edge.id,
    });

    group.appendChild(visiblePath);
    group.appendChild(hitPath);

    // Waypoints: draggable handles on the path while the edge is selected.
    if (
      selected &&
      !this.readonly &&
      Array.isArray(edge.points) &&
      edge.points.length &&
      this.textEditor?.edgeId !== edge.id
    ) {
      const scale = this.documentData.viewport.scale || 1;
      const size = 9 / scale;
      const waypointGroup = svgEl('g', { class: 'vd-flowchart-waypoints' });
      edge.points.forEach((point, index) => {
        waypointGroup.appendChild(
          svgEl('rect', {
            class: 'vd-flowchart-waypoint',
            x: formatNumber(point.x - size / 2),
            y: formatNumber(point.y - size / 2),
            width: formatNumber(size),
            height: formatNumber(size),
            rx: formatNumber(size / 4),
            'data-edge-id': edge.id,
            'data-waypoint': String(index),
          }),
        );
      });
      group.appendChild(waypointGroup);
    }

    if (edge.label && this.textEditor?.edgeId !== edge.id) {
      const labelOffset = visual < 0.999 ? formatNumber(8 * visual) : 8;
      const label = svgEl('text', {
        class: 'vd-flowchart-edge-label',
        x: edgePath.labelX,
        y: edgePath.labelY - labelOffset,
        'text-anchor': 'middle',
        'data-edge-id': edge.id,
      });
      if (visual < 0.999) {
        label.style.fontSize = `${formatNumber(Math.max(0.06, 12 * visual))}px`;
        label.style.strokeWidth = `${formatNumber(Math.max(0.03, 5 * visual))}px`;
      }
      label.textContent = edge.label;
      group.appendChild(label);
    }

    return group;
  };

  proto.renderReconnectEndpoints = function renderReconnectEndpoints(edge, fromNode, toNode) {
    const scale = this.documentData.viewport.scale || 1;
    const group = svgEl('g', { class: 'vd-flowchart-edge-endpoints' });
    [
      { endpoint: 'from', point: getPortPosition(fromNode, edge.from.port) },
      { endpoint: 'to', point: getPortPosition(toNode, edge.to.port) },
    ].forEach(({ endpoint, point }) => {
      group.appendChild(
        svgEl('circle', {
          class: 'vd-flowchart-edge-endpoint-hit',
          cx: point.x,
          cy: point.y,
          r: RECONNECT_ENDPOINT_HIT_RADIUS / scale,
          'data-edge-id': edge.id,
          'data-edge-endpoint': endpoint,
        }),
      );
      group.appendChild(
        svgEl('circle', {
          class: 'vd-flowchart-edge-endpoint',
          cx: point.x,
          cy: point.y,
          r: RECONNECT_ENDPOINT_RADIUS / scale,
          'data-edge-id': edge.id,
          'data-edge-endpoint': endpoint,
        }),
      );
    });
    return group;
  };

  proto.renderPreviewEdge = function renderPreviewEdge(interaction) {
    const fromPort = interaction.fromPort || interaction.source?.port || 'right';
    const toPort = interaction.toPort || interaction.target?.port || 'left';
    const fromNode = interaction.source?.nodeId ? this.findNode(interaction.source.nodeId) : null;
    const toNode = interaction.target?.nodeId ? this.findNode(interaction.target.nodeId) : null;
    const visual = edgeVisualScale(fromNode, toNode);
    const edgePath = buildEdgePath(
      {
        strokeWidth: interaction.strokeWidth,
        route: interaction.route,
        fromPoint: interaction.fromPoint,
        toPoint: interaction.toPoint,
        from: { port: fromPort },
        to: { port: toPort },
      },
      fromNode,
      toNode,
      this,
    );
    const baseStroke = this.getEdgeStrokeWidth(interaction);
    return svgEl('path', {
      class: 'vd-flowchart-preview-path',
      d: edgePath.d,
      'stroke-width':
        visual < 0.999 ? formatNumber(Math.max(0.02, baseStroke * visual)) : baseStroke,
    });
  };

  proto.renderLockBadge = function renderLockBadge(node) {
    const scale = this.documentData.viewport.scale || 1;
    const badgeSize = 16 / scale;
    const offsetX = node.width - badgeSize / 2 - 4 / scale;
    const offsetY = badgeSize / 2 + 4 / scale;
    const badge = svgEl('g', {
      class: 'vd-flowchart-node-lock',
      transform: `translate(${formatNumber(offsetX)} ${formatNumber(offsetY)})`,
      'data-node-id': node.id,
    });
    const title = svgEl('title');
    title.textContent = 'Locked node';
    badge.appendChild(title);
    badge.appendChild(
      svgEl('circle', {
        cx: 0,
        cy: 0,
        r: formatNumber(badgeSize / 2),
      }),
    );
    const iconScale = (badgeSize * 0.62) / 24;
    const iconOffset = -12 * iconScale;
    const iconGroup = svgEl('g', {
      transform: `translate(${formatNumber(iconOffset)} ${formatNumber(iconOffset)}) scale(${formatScale(iconScale)})`,
    });
    appendIcon(iconGroup, 'lock');
    badge.appendChild(iconGroup);
    return badge;
  };

  proto.renderNode = function renderNode(node) {
    const selected = this.isNodeSelected(node.id);
    // Frames and handles describe one node; a group shows only the outline.
    const soloSelected = selected && !this.hasMultiSelection();
    const dragging =
      this.interaction?.kind === 'drag-node' && this.interaction.nodeIds.includes(node.id);
    const resizing =
      this.interaction?.kind === 'resize-node' && this.interaction.nodeId === node.id;
    const editing = this.textEditor?.nodeId === node.id;
    // Containers/swimlanes (parentId) render as a lane behind their children.
    const container = isContainerNode(this.documentData.nodes, node);
    const group = svgEl('g', {
      class: `vd-flowchart-node${selected ? ' is-selected' : ''}${dragging ? ' is-dragging' : ''}${resizing ? ' is-resizing' : ''}${editing ? ' is-editing' : ''}${node.locked ? ' is-locked' : ''}${container ? ' is-container' : ''}`,
      transform: `translate(${formatNumber(node.x)} ${formatNumber(node.y)})`,
      'data-node-id': node.id,
    });
    if (node.color) {
      group.setAttribute('data-color', node.color);
    }
    const portsVisible = this.shouldShowNodePorts(node);

    const visual = nodeVisualScale(node);
    const corner =
      node.type === 'rounded-rect' || node.type === 'textbox'
        ? 16
        : node.type === 'junction'
          ? node.width / 2
          : 6;
    const hitbox = svgEl('rect', {
      x: 0,
      y: 0,
      width: node.width,
      height: node.height,
      rx: visual < 0.999 && node.type !== 'junction' ? formatNumber(corner * visual) : corner,
      fill: 'transparent',
      'data-node-id': node.id,
    });
    group.appendChild(hitbox);
    const shape = this.renderNodeShape(node);
    this.applyScaledNodeShape(node, shape);
    if (node.fill) shape.style.fill = node.fill;
    if (node.stroke) shape.style.stroke = node.stroke;
    group.appendChild(shape);
    if (container) {
      // Lane header label at the top-left; the centered body text is hidden
      // for containers (the header carries the lane title).
      const header = svgEl('text', {
        class: 'vd-flowchart-container-header',
        x: formatNumber(12),
        y: formatNumber(24),
        'data-node-id': node.id,
      });
      header.textContent = node.text || node.id;
      if (node.textColor) header.style.fill = node.textColor;
      group.appendChild(header);
    } else {
      const textEl = this.renderNodeText(node);
      if (node.textColor) textEl.style.fill = node.textColor;
      group.appendChild(textEl);
    }
    if (node.locked) {
      group.appendChild(this.renderLockBadge(node));
    }

    const scale = this.documentData.viewport.scale || 1;
    if (soloSelected && !this.readonly && SELECTION_BOX_TYPES.has(node.type)) {
      const outset = SELECTION_OUTSET / scale;
      group.appendChild(
        svgEl('rect', {
          class: 'vd-flowchart-selection-box',
          x: -outset,
          y: -outset,
          width: node.width + outset * 2,
          height: node.height + outset * 2,
        }),
      );
    }

    if (soloSelected && !this.readonly && isNodeResizable(node)) {
      group.appendChild(this.renderResizeControls(node));
    }

    const collapseToggle = this.renderCollapseToggle(node, soloSelected);
    if (this.readonly) {
      if (collapseToggle) group.appendChild(collapseToggle);
      return group;
    }

    getNodePorts(node).forEach((entry) => {
      const port = entry.id;
      const position =
        entry.x != null && entry.y != null
          ? { x: formatNumber(entry.x), y: formatNumber(entry.y) }
          : getPortHandlePosition({ ...node, x: 0, y: 0 }, entry.side, scale);
      const portGroup = svgEl('g', {
        class: `vd-flowchart-port-group${portsVisible ? ' is-visible' : ''}`,
        'data-node-id': node.id,
        'data-port': port,
      });
      portGroup.appendChild(
        svgEl('circle', {
          class: 'vd-flowchart-port-hit',
          cx: position.x,
          cy: position.y,
          r: CONNECTION_PORT_HIT_RADIUS / scale,
        }),
      );
      portGroup.appendChild(
        svgEl('circle', {
          class: 'vd-flowchart-port',
          cx: position.x,
          cy: position.y,
          r: CONNECTION_PORT_RADIUS / scale,
        }),
      );
      const arm = (CONNECTION_PORT_RADIUS - 2.5) / scale;
      portGroup.appendChild(
        svgEl('path', {
          class: 'vd-flowchart-port-plus',
          d: `M ${formatNumber(position.x - arm)} ${formatNumber(position.y)} H ${formatNumber(position.x + arm)} M ${formatNumber(position.x)} ${formatNumber(position.y - arm)} V ${formatNumber(position.y + arm)}`,
        }),
      );
      // Ports v2: labeled ports render their label next to the handle.
      if (entry.label) {
        const normal = getPortNormal(entry.side);
        const labelOffset = (CONNECTION_PORT_RADIUS + 10) / scale;
        const label = svgEl('text', {
          class: 'vd-flowchart-port-label',
          x: formatNumber(position.x + normal.x * labelOffset),
          y: formatNumber(position.y + normal.y * labelOffset),
          'text-anchor': normal.x !== 0 ? (normal.x > 0 ? 'start' : 'end') : 'middle',
          'dominant-baseline': 'middle',
          'data-node-id': node.id,
          'data-port': port,
        });
        if (normal.y !== 0) {
          label.setAttribute('dy', normal.y > 0 ? '0.9em' : '-0.4em');
        }
        label.textContent = entry.label;
        portGroup.appendChild(label);
      }
      group.appendChild(portGroup);
    });
    if (collapseToggle) group.appendChild(collapseToggle);

    return group;
  };

  // "+N" on a collapsed node, or "−" on a single selected node with children,
  // placed beyond the connection handle on the side its branch leaves from.
  proto.renderCollapseToggle = function renderCollapseToggle(node, soloSelected) {
    const outgoing = this.sceneOutgoing || this.getOutgoingMap();
    const childIds = [
      ...(outgoing.get(node.id) || []).filter((id) => id !== node.id),
      // Containers collapse their parentId children as well.
      ...getChildrenByParent(this.documentData.nodes, node.id).map((child) => child.id),
    ];
    if (!childIds.length) return null;
    const count = node.collapsed
      ? this.countCollapsedDescendants(
          node.id,
          this.sceneHidden || this.getHiddenNodeIds(),
          outgoing,
        )
      : 0;
    if (!node.collapsed && !(soloSelected && !this.readonly)) return null;

    const sides = new Map();
    this.documentData.edges.forEach((edge) => {
      if (edge.from.nodeId !== node.id || edge.to.nodeId === node.id) return;
      sides.set(edge.from.port, (sides.get(edge.from.port) || 0) + 1);
    });
    const port =
      [...sides].sort((a, b) => b[1] - a[1])[0]?.[0] ||
      DIRECTION_PORTS[this.getGrowthDirection(node)];
    const scale = this.documentData.viewport.scale || 1;
    const anchor = getPortPosition({ ...node, x: 0, y: 0 }, port);
    const normal = getPortNormal(port);
    const offset = COLLAPSE_TOGGLE_OFFSET / scale;
    const cx = formatNumber(anchor.x + normal.x * offset);
    const cy = formatNumber(anchor.y + normal.y * offset);
    const label = node.collapsed ? `+${count}` : '−';
    const radius = (node.collapsed && label.length > 2 ? 12 : 9) / scale;

    const group = svgEl('g', {
      class: `vd-flowchart-collapse-toggle${node.collapsed ? ' is-collapsed' : ''}`,
      'data-collapse-toggle': node.id,
    });
    const title = svgEl('title');
    title.textContent = node.collapsed ? `Expand ${count} hidden nodes` : 'Collapse branch';
    group.appendChild(title);
    group.appendChild(svgEl('circle', { cx, cy, r: formatNumber(radius) }));
    const text = svgEl('text', {
      x: cx,
      y: cy,
      'font-size': formatNumber(10 / scale),
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
    });
    text.textContent = label;
    group.appendChild(text);
    return group;
  };

  proto.renderResizeControls = function renderResizeControls(node) {
    const scale = this.documentData.viewport.scale || 1;
    const zone = 14 / scale;
    const cornerZone = 22 / scale;
    const handleSize = RESIZE_HANDLE_SIZE / scale;
    const gap = RESIZE_PORT_GAP / scale;
    const group = svgEl('g', { class: 'vd-flowchart-resize-controls' });

    const zones = {
      n: { x: 0, y: -zone / 2, width: node.width, height: zone },
      e: { x: node.width - zone / 2, y: 0, width: zone, height: node.height },
      s: { x: 0, y: node.height - zone / 2, width: node.width, height: zone },
      w: { x: -zone / 2, y: 0, width: zone, height: node.height },
      ne: {
        x: node.width - cornerZone / 2,
        y: -cornerZone / 2,
        width: cornerZone,
        height: cornerZone,
      },
      se: {
        x: node.width - cornerZone / 2,
        y: node.height - cornerZone / 2,
        width: cornerZone,
        height: cornerZone,
      },
      sw: {
        x: -cornerZone / 2,
        y: node.height - cornerZone / 2,
        width: cornerZone,
        height: cornerZone,
      },
      nw: { x: -cornerZone / 2, y: -cornerZone / 2, width: cornerZone, height: cornerZone },
    };

    RESIZE_HANDLES.forEach((handle) => {
      const zoneRect = zones[handle];
      const cursor = getResizeCursor(handle);
      const zoneSegments = [];
      if (handle === 'e' || handle === 'w') {
        const upperHeight = Math.max(0, node.height / 2 - gap / 2);
        const lowerY = node.height / 2 + gap / 2;
        const lowerHeight = Math.max(0, node.height - lowerY);
        zoneSegments.push(
          { x: zoneRect.x, y: zoneRect.y, width: zoneRect.width, height: upperHeight },
          { x: zoneRect.x, y: lowerY, width: zoneRect.width, height: lowerHeight },
        );
      } else if (handle === 'n' || handle === 's') {
        const leftWidth = Math.max(0, node.width / 2 - gap / 2);
        const rightX = node.width / 2 + gap / 2;
        const rightWidth = Math.max(0, node.width - rightX);
        zoneSegments.push(
          { x: zoneRect.x, y: zoneRect.y, width: leftWidth, height: zoneRect.height },
          { x: rightX, y: zoneRect.y, width: rightWidth, height: zoneRect.height },
        );
      } else {
        zoneSegments.push(zoneRect);
      }
      zoneSegments
        .filter((segment) => segment.width > 0 && segment.height > 0)
        .forEach((segment) => {
          const hit = svgEl('rect', {
            class: 'vd-flowchart-resize-zone',
            x: segment.x,
            y: segment.y,
            width: segment.width,
            height: segment.height,
            'data-node-id': node.id,
            'data-resize-handle': handle,
            style: `cursor: ${cursor}`,
          });
          group.appendChild(hit);
        });
      // Sides resize through the invisible strips only; a visible dot there
      // would sit on the same axis as the connection handle.
      if (handle.length === 1) return;
      const position = getResizeHandlePosition(node, handle);
      const outset = SELECTION_OUTSET / scale;
      position.x += handle.includes('e') ? outset : -outset;
      position.y += handle.includes('s') ? outset : -outset;
      const dot = svgEl('rect', {
        class: 'vd-flowchart-resize-handle',
        x: position.x - handleSize / 2,
        y: position.y - handleSize / 2,
        width: handleSize,
        height: handleSize,
        rx: handleSize / 5,
        ry: handleSize / 5,
        'data-node-id': node.id,
        'data-resize-handle': handle,
        style: `cursor: ${cursor}`,
      });
      group.appendChild(dot);
    });

    return group;
  };

  proto.applyScaledNodeShape = function applyScaledNodeShape(node, shape) {
    const visual = nodeVisualScale(node);
    if (!shape || visual >= 0.999) return;
    const baseStroke = node.type === 'junction' ? 1.25 : 1.5;
    shape.style.strokeWidth = String(formatNumber(Math.max(0.03, baseStroke * visual)));
    if (node.type === 'textbox') {
      shape.style.strokeDasharray = `${formatNumber(8 * visual)} ${formatNumber(5 * visual)}`;
    }
    const baseRadius =
      node.type === 'rounded-rect'
        ? 18
        : node.type === 'textbox'
          ? 14
          : node.type === 'rect'
            ? 2
            : 0;
    if (baseRadius > 0) {
      const scaled = String(formatNumber(baseRadius * visual));
      shape.setAttribute('rx', scaled);
      shape.setAttribute('ry', scaled);
    }
  };

  proto.renderNodeShape = function renderNodeShape(node) {
    const baseClass = `vd-flowchart-node-shape vd-flowchart-node-shape--${node.type}`;
    const spec = getRegisteredNodeType(node.type);
    if (spec?.shape) {
      const produced = spec.shape(node, this);
      // Plugin shapes may return an SVG element or a { tag, attrs, text? } descriptor.
      if (produced && produced.nodeType === 1) {
        if (!produced.getAttribute('class')) produced.setAttribute('class', baseClass);
        return produced;
      }
      if (produced && typeof produced === 'object' && typeof produced.tag === 'string') {
        const element = svgEl(produced.tag, { ...(produced.attrs || {}) });
        const existingClass = element.getAttribute('class');
        element.setAttribute('class', existingClass ? `${baseClass} ${existingClass}` : baseClass);
        if (produced.text != null) element.textContent = String(produced.text);
        return element;
      }
    }
    return svgEl('rect', {
      class: baseClass,
      x: 0,
      y: 0,
      width: node.width,
      height: node.height,
      rx: 0,
      ry: 0,
    });
  };

  proto.renderNodeText = function renderNodeText(node) {
    const textElement = svgEl('text', {
      class: `vd-flowchart-node-text vd-flowchart-node-text--${node.type}`,
      'data-node-id': node.id,
    });

    if (node.type === 'junction' || !node.text) {
      return textElement;
    }

    const visual = nodeVisualScale(node);
    const metrics = getNodeFontMetrics(node);
    const lineHeight =
      visual < 0.999 ? Math.max(0.06, metrics.lineHeight * visual) : metrics.lineHeight;
    if (visual < 0.999) {
      textElement.style.fontSize = `${formatNumber(Math.max(0.05, metrics.fontSize * visual))}px`;
    }
    const equivalentWidth = visual < 0.999 ? node.width / visual : node.width;

    if (node.type === 'textbox') {
      const lines = wrapText(node.text, estimateChars(equivalentWidth - 32));
      const padX = visual < 0.999 ? formatNumber(16 * visual) : 16;
      const startY = visual < 0.999 ? formatNumber(28 * visual) : 28;
      lines.forEach((line, index) => {
        const span = svgEl('tspan', {
          x: padX,
          y:
            visual < 0.999
              ? formatNumber(startY + index * lineHeight)
              : startY + index * lineHeight,
        });
        span.textContent = line;
        textElement.appendChild(span);
      });
      return textElement;
    }

    const lines = wrapText(node.text, estimateChars(equivalentWidth));
    const totalHeight = (lines.length - 1) * lineHeight;
    const startY = node.height / 2 - totalHeight / 2;
    textElement.setAttribute('text-anchor', 'middle');
    textElement.setAttribute('dominant-baseline', 'middle');
    lines.forEach((line, index) => {
      const span = svgEl('tspan', {
        x: node.width / 2,
        y: visual < 0.999 ? formatNumber(startY + index * lineHeight) : startY + index * lineHeight,
        'text-anchor': 'middle',
        'dominant-baseline': 'middle',
      });
      span.textContent = line;
      textElement.appendChild(span);
    });

    return textElement;
  };
}
