// Edge geometry: curve/straight/orthogonal path builders, markers, retraction,
// the edge-route registry dispatch, and edge mutations.

import { DIRECTION_PORTS } from '../mindmap.js';
import {
  DEFAULT_MAX_SCALE,
  DEFAULT_MIN_SCALE,
  FLOWCHART_PORTS,
  clamp,
  deepClone,
  edgeVisualScale,
  emitBeforeChange,
  formatNumber,
  getEdgeRouteDef,
  isPlainObject,
  nextId,
  nodeVisualScale,
  normalizeEdge,
  normalizeEdgeColor,
  normalizeEdgeMarker,
  normalizeEdgeRoute,
  normalizeEdgeStrokeStyle,
  normalizeEdgeStrokeWidth,
  normalizeEndpoint,
  registerEdgeRoute,
  resolveEdgeColorValue,
  sanitizeId,
  svgEl,
  syncEdgeKind,
  toFiniteNumber,
} from './model.js';
import { getPortByDirection, getPortNormal, getPortPosition } from './nodes.js';

export const EDGE_HIT_STROKE_MIN = 16;

export const ORTHOGONAL_STUB_LENGTH = 32;

export const ORTHOGONAL_CORNER_RADIUS = 12;

export const ORTHOGONAL_CLEARANCE = 16;

export const EDGE_CURVATURE = 0.5;

export const MIN_CURVE_ARM = 22;

export const MAX_CURVE_ARM = 260;

export const FLOWCHART_EDGE_ROUTE_LABELS = {
  curve: 'Curve',
  straight: 'Straight',
  orthogonal: 'Stepped orthogonal',
};

// Built-in routes register through the same public API as plugin routes. The
// dispatch in buildEdgePath keeps the byte-stable built-in geometry branches;
// the registered fns below are the same builders those branches call.
registerEdgeRoute(
  'curve',
  (from, to, ctx) => buildCurvePath(from.point, to.point, from.port, to.port, ctx?.metrics),
  { builtin: true, label: FLOWCHART_EDGE_ROUTE_LABELS.curve },
);
registerEdgeRoute('straight', (from, to) => buildStraightPath(from.point, to.point), {
  builtin: true,
  label: FLOWCHART_EDGE_ROUTE_LABELS.straight,
});
registerEdgeRoute(
  'orthogonal',
  (from, to, ctx) =>
    buildOrthogonalPath(
      from.point,
      to.point,
      from.port,
      to.port,
      from.node ? getNodeRectBounds(from.node, ctx?.metrics?.clearance ?? 0) : null,
      to.node ? getNodeRectBounds(to.node, ctx?.metrics?.clearance ?? 0) : null,
      ctx?.metrics,
    ),
  { builtin: true, label: FLOWCHART_EDGE_ROUTE_LABELS.orthogonal },
);

export function offsetPoint(point, normal, distance) {
  return {
    x: point.x + normal.x * distance,
    y: point.y + normal.y * distance,
  };
}

export function isHorizontalPort(port) {
  return port === 'left' || port === 'right';
}

export function addDistinctPoint(points, point) {
  const previous = points[points.length - 1];
  if (!previous || previous.x !== point.x || previous.y !== point.y) {
    points.push(point);
  }
}

export function buildPathFromPoints(points) {
  return points
    .map((point, index) => {
      const command = index === 0 ? 'M' : 'L';
      return `${command} ${formatNumber(point.x)} ${formatNumber(point.y)}`;
    })
    .join(' ');
}

export function buildRoundedPath(points, radius) {
  if (points.length < 3 || radius <= 0) {
    return buildPathFromPoints(points);
  }

  let d = `M ${formatNumber(points[0].x)} ${formatNumber(points[0].y)}`;
  for (let index = 1; index < points.length - 1; index += 1) {
    const prev = points[index - 1];
    const corner = points[index];
    const next = points[index + 1];
    const lenIn = Math.hypot(corner.x - prev.x, corner.y - prev.y);
    const lenOut = Math.hypot(next.x - corner.x, next.y - corner.y);
    const r = Math.min(radius, lenIn / 2, lenOut / 2);

    if (!(r > 0)) {
      d += ` L ${formatNumber(corner.x)} ${formatNumber(corner.y)}`;
      continue;
    }

    const approach = {
      x: corner.x - ((corner.x - prev.x) / lenIn) * r,
      y: corner.y - ((corner.y - prev.y) / lenIn) * r,
    };
    const departure = {
      x: corner.x + ((next.x - corner.x) / lenOut) * r,
      y: corner.y + ((next.y - corner.y) / lenOut) * r,
    };
    d += ` L ${formatNumber(approach.x)} ${formatNumber(approach.y)}`;
    d += ` Q ${formatNumber(corner.x)} ${formatNumber(corner.y)} ${formatNumber(departure.x)} ${formatNumber(departure.y)}`;
  }
  const last = points[points.length - 1];
  d += ` L ${formatNumber(last.x)} ${formatNumber(last.y)}`;
  return d;
}

export function getPolylineLabelPoint(points) {
  let totalLength = 0;
  for (let index = 1; index < points.length; index += 1) {
    totalLength += Math.hypot(
      points[index].x - points[index - 1].x,
      points[index].y - points[index - 1].y,
    );
  }

  if (!totalLength) {
    const first = points[0] || { x: 0, y: 0 };
    return { x: formatNumber(first.x), y: formatNumber(first.y) };
  }

  const halfway = totalLength / 2;
  let covered = 0;
  for (let index = 1; index < points.length; index += 1) {
    const start = points[index - 1];
    const end = points[index];
    const segmentLength = Math.hypot(end.x - start.x, end.y - start.y);
    if (!segmentLength) continue;
    if (covered + segmentLength >= halfway) {
      const ratio = (halfway - covered) / segmentLength;
      return {
        x: formatNumber(start.x + (end.x - start.x) * ratio),
        y: formatNumber(start.y + (end.y - start.y) * ratio),
      };
    }
    covered += segmentLength;
  }

  const last = points[points.length - 1] || { x: 0, y: 0 };
  return { x: formatNumber(last.x), y: formatNumber(last.y) };
}

export function routeMetrics(edgeScale = 1) {
  const scale = clamp(toFiniteNumber(edgeScale, 1), 0.01, 1);
  return {
    scale,
    minCurveArm: MIN_CURVE_ARM * scale,
    maxCurveArm: MAX_CURVE_ARM * scale,
    stub: ORTHOGONAL_STUB_LENGTH * scale,
    corner: ORTHOGONAL_CORNER_RADIUS * scale,
    clearance: ORTHOGONAL_CLEARANCE * scale,
  };
}

export function curveControlPoint(point, port, target, curvature, metrics = routeMetrics(1)) {
  const normal = getPortNormal(port);
  const dx = target.x - point.x;
  const dy = target.y - point.y;
  const distance = Math.hypot(dx, dy) || 1;
  const align = (normal.x * dx + normal.y * dy) / distance;
  const ease = 0.55 + 0.45 * align;
  const arm = clamp(distance * curvature * ease, metrics.minCurveArm, metrics.maxCurveArm);
  return { x: point.x + normal.x * arm, y: point.y + normal.y * arm };
}

export function buildCurvePath(
  fromPoint,
  toPoint,
  fromPort = 'right',
  toPort = 'left',
  metrics = routeMetrics(1),
) {
  const controlA = curveControlPoint(fromPoint, fromPort, toPoint, EDGE_CURVATURE, metrics);
  const controlB = curveControlPoint(toPoint, toPort, fromPoint, EDGE_CURVATURE, metrics);

  // Cubic bezier value at t = 0.5 for an accurate on-curve label anchor.
  const labelX = 0.125 * fromPoint.x + 0.375 * controlA.x + 0.375 * controlB.x + 0.125 * toPoint.x;
  const labelY = 0.125 * fromPoint.y + 0.375 * controlA.y + 0.375 * controlB.y + 0.125 * toPoint.y;

  return {
    d: `M ${formatNumber(fromPoint.x)} ${formatNumber(fromPoint.y)} C ${formatNumber(controlA.x)} ${formatNumber(controlA.y)} ${formatNumber(controlB.x)} ${formatNumber(controlB.y)} ${formatNumber(toPoint.x)} ${formatNumber(toPoint.y)}`,
    labelX: formatNumber(labelX),
    labelY: formatNumber(labelY),
  };
}

export function buildStraightPath(fromPoint, toPoint) {
  return {
    d: buildPathFromPoints([fromPoint, toPoint]),
    labelX: formatNumber((fromPoint.x + toPoint.x) / 2),
    labelY: formatNumber((fromPoint.y + toPoint.y) / 2),
  };
}

export function getNodeRectBounds(node, pad = 0) {
  if (!node) return null;
  return {
    left: node.x - pad,
    top: node.y - pad,
    right: node.x + node.width + pad,
    bottom: node.y + node.height + pad,
  };
}

export function segmentIntersectsRect(a, b, rect) {
  if (!rect) return false;
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);
  return minX < rect.right && maxX > rect.left && minY < rect.bottom && maxY > rect.top;
}

export function pickOrthogonalChannel(from, to, low, high) {
  const costLow = Math.abs(low - from) + Math.abs(low - to);
  const costHigh = Math.abs(high - from) + Math.abs(high - to);
  if (costLow < costHigh) return low;
  if (costHigh < costLow) return high;
  return to >= from ? high : low;
}

export function getOrthogonalMidpoints(fromStub, toStub, fromPort, toPort) {
  const sourceHorizontal = isHorizontalPort(fromPort);
  const targetHorizontal = isHorizontalPort(toPort);

  if (sourceHorizontal && targetHorizontal) {
    const midX = (fromStub.x + toStub.x) / 2;
    return [
      { x: midX, y: fromStub.y },
      { x: midX, y: toStub.y },
    ];
  }

  if (!sourceHorizontal && !targetHorizontal) {
    const midY = (fromStub.y + toStub.y) / 2;
    return [
      { x: fromStub.x, y: midY },
      { x: toStub.x, y: midY },
    ];
  }

  if (sourceHorizontal) {
    return [{ x: toStub.x, y: fromStub.y }];
  }

  return [{ x: fromStub.x, y: toStub.y }];
}

export function getOrthogonalPoints(
  fromPoint,
  toPoint,
  fromPort,
  toPort,
  fromRect,
  toRect,
  metrics = routeMetrics(1),
) {
  const fromNormal = getPortNormal(fromPort);
  const toNormal = getPortNormal(toPort);
  const sourceHorizontal = isHorizontalPort(fromPort);
  const targetHorizontal = isHorizontalPort(toPort);
  const minStub = 4 * (metrics.scale || 1);
  let fromStubLen = metrics.stub;
  let toStubLen = metrics.stub;

  if (sourceHorizontal && targetHorizontal && fromNormal.x === -toNormal.x) {
    const span = (toPoint.x - fromPoint.x) * fromNormal.x;
    if (span > 0) {
      const fitted = Math.min(metrics.stub, span * 0.45, span / 2);
      fromStubLen = fitted;
      toStubLen = fitted;
    }
  } else if (!sourceHorizontal && !targetHorizontal && fromNormal.y === -toNormal.y) {
    const span = (toPoint.y - fromPoint.y) * fromNormal.y;
    if (span > 0) {
      const fitted = Math.min(metrics.stub, span * 0.45, span / 2);
      fromStubLen = fitted;
      toStubLen = fitted;
    }
  } else if (sourceHorizontal !== targetHorizontal) {
    const spanFrom = sourceHorizontal
      ? (toPoint.x - fromPoint.x) * fromNormal.x
      : (toPoint.y - fromPoint.y) * fromNormal.y;
    const spanTo = targetHorizontal
      ? (fromPoint.x - toPoint.x) * toNormal.x
      : (fromPoint.y - toPoint.y) * toNormal.y;
    if (spanFrom > 0 && spanFrom < metrics.stub) {
      fromStubLen = Math.min(spanFrom / 2, Math.max(minStub, spanFrom * 0.5));
    }
    if (spanTo > 0 && spanTo < metrics.stub) {
      toStubLen = Math.min(spanTo / 2, Math.max(minStub, spanTo * 0.5));
    }
  }

  const fromStub = offsetPoint(fromPoint, fromNormal, fromStubLen);
  const toStub = offsetPoint(toPoint, toNormal, toStubLen);
  const mids = [];

  if (sourceHorizontal && targetHorizontal) {
    // A straight vertical bridge only works when the ports face each other AND
    // the stubs leave room between them. Otherwise (facing-but-overlapping, or
    // same-direction ports) `facing && hasRoom` is false and we always detour
    // through a clear horizontal channel — the channel handles every such case.
    const facing = fromNormal.x === -toNormal.x;
    const hasRoom = fromNormal.x > 0 ? fromStub.x <= toStub.x : fromStub.x >= toStub.x;
    if (facing && hasRoom) {
      const midX = (fromStub.x + toStub.x) / 2;
      mids.push({ x: midX, y: fromStub.y }, { x: midX, y: toStub.y });
    } else {
      const top = Math.min(fromRect.top, toRect.top);
      const bottom = Math.max(fromRect.bottom, toRect.bottom);
      const yChannel = pickOrthogonalChannel(fromStub.y, toStub.y, top, bottom);
      mids.push({ x: fromStub.x, y: yChannel }, { x: toStub.x, y: yChannel });
    }
  } else if (!sourceHorizontal && !targetHorizontal) {
    // Mirror of the both-horizontal case; see the comment above.
    const facing = fromNormal.y === -toNormal.y;
    const hasRoom = fromNormal.y > 0 ? fromStub.y <= toStub.y : fromStub.y >= toStub.y;
    if (facing && hasRoom) {
      const midY = (fromStub.y + toStub.y) / 2;
      mids.push({ x: fromStub.x, y: midY }, { x: toStub.x, y: midY });
    } else {
      const left = Math.min(fromRect.left, toRect.left);
      const right = Math.max(fromRect.right, toRect.right);
      const xChannel = pickOrthogonalChannel(fromStub.x, toStub.x, left, right);
      mids.push({ x: xChannel, y: fromStub.y }, { x: xChannel, y: toStub.y });
    }
  } else {
    // Perpendicular ports form an L with a single corner. Two corners respect
    // the exit/entry directions: the "clean" one continues the source stub's
    // axis, the alternate continues the target stub's axis. Prefer the clean
    // corner, but fall back to the alternate when the clean L's legs would cut
    // through either node (e.g. target tucked beside/under the source).
    const cleanCorner = sourceHorizontal
      ? { x: toStub.x, y: fromStub.y }
      : { x: fromStub.x, y: toStub.y };
    const altCorner = sourceHorizontal
      ? { x: fromStub.x, y: toStub.y }
      : { x: toStub.x, y: fromStub.y };
    const legsClear = (corner) =>
      !segmentIntersectsRect(fromStub, corner, fromRect) &&
      !segmentIntersectsRect(fromStub, corner, toRect) &&
      !segmentIntersectsRect(corner, toStub, fromRect) &&
      !segmentIntersectsRect(corner, toStub, toRect);
    mids.push(legsClear(cleanCorner) || !legsClear(altCorner) ? cleanCorner : altCorner);
  }

  const points = [];
  [fromPoint, fromStub, ...mids, toStub, toPoint].forEach((point) =>
    addDistinctPoint(points, point),
  );
  return points;
}

export function buildOrthogonalPath(
  fromPoint,
  toPoint,
  fromPort = 'right',
  toPort = 'left',
  fromRect = null,
  toRect = null,
  metrics = routeMetrics(1),
) {
  let points;
  if (fromRect && toRect) {
    points = getOrthogonalPoints(fromPoint, toPoint, fromPort, toPort, fromRect, toRect, metrics);
  } else {
    const fromStub = offsetPoint(fromPoint, getPortNormal(fromPort), metrics.stub);
    const toStub = offsetPoint(toPoint, getPortNormal(toPort), metrics.stub);
    points = [];
    [
      fromPoint,
      fromStub,
      ...getOrthogonalMidpoints(fromStub, toStub, fromPort, toPort),
      toStub,
      toPoint,
    ].forEach((point) => addDistinctPoint(points, point));
  }

  const label = getPolylineLabelPoint(points);
  return {
    d: buildRoundedPath(points, metrics.corner),
    labelX: label.x,
    labelY: label.y,
  };
}

export function getPortOuterOffset(node, port) {
  if (!node || node.type === 'label') return 0;
  const visual = nodeVisualScale(node);
  const baseStroke = node.type === 'junction' ? 1.25 : 1.5;
  const halfStroke = Math.max(0.015, (baseStroke * visual) / 2);
  if (node.type === 'diamond') {
    const w = Math.max(1, toFiniteNumber(node.width, 184));
    const h = Math.max(1, toFiniteNumber(node.height, 120));
    const diag = Math.hypot(w, h);
    const miterFactor = isHorizontalPort(port) ? Math.min(4, diag / h) : Math.min(4, diag / w);
    return halfStroke * miterFactor;
  }
  return halfStroke;
}

export function getMarkerEndpointRetraction(markerType, strokeWidth, edgeScale = 1) {
  if (!markerType || markerType === 'none') return 0;
  const scale = clamp(toFiniteNumber(edgeScale, 1), 0.01, 1);
  const effective = Math.max(0.02, normalizeEdgeStrokeWidth(strokeWidth) * scale);
  if (markerType === 'dot') {
    return formatNumber(Math.max(2.75 * scale, effective * 1.45));
  }
  return formatNumber(Math.max(1.5 * scale, effective * 0.85));
}

export function buildEdgePath(edge, fromNode = null, toNode = null, ctx = null) {
  const fromPort = edge?.from?.port || edge?.fromPort || 'right';
  const toPort = edge?.to?.port || edge?.toPort || 'left';
  const rawFromPoint = edge?.fromPoint || (fromNode ? getPortPosition(fromNode, fromPort) : null);
  const rawToPoint = edge?.toPoint || (toNode ? getPortPosition(toNode, toPort) : null);
  const route = normalizeEdgeRoute(edge?.route);
  const visualScale = edgeVisualScale(fromNode, toNode);
  const metrics = routeMetrics(visualScale);

  if (!rawFromPoint || !rawToPoint) {
    return { d: '', labelX: 0, labelY: 0 };
  }

  // Plugin-registered routes dispatch through the registry: fn(from, to, ctx)
  // returns world points[] (rendered as a rounded polyline) or { d, labelX, labelY }.
  const routeDef = getEdgeRouteDef(route);
  if (routeDef && !routeDef.builtin) {
    const custom = routeDef.fn(
      { point: rawFromPoint, port: fromPort, node: fromNode },
      { point: rawToPoint, port: toPort, node: toNode },
      ctx,
    );
    if (Array.isArray(custom) && custom.length >= 2) {
      const label = getPolylineLabelPoint(custom);
      return { d: buildRoundedPath(custom, metrics.corner), labelX: label.x, labelY: label.y };
    }
    if (custom && typeof custom === 'object' && typeof custom.d === 'string') {
      return {
        d: custom.d,
        labelX: toFiniteNumber(custom.labelX, 0),
        labelY: toFiniteNumber(custom.labelY, 0),
      };
    }
    return { d: '', labelX: 0, labelY: 0 };
  }

  const strokeWidth = normalizeEdgeStrokeWidth(edge?.strokeWidth);
  const startMarker = edge?.startMarker || 'none';
  const endMarker = edge?.endMarker || 'none';
  const rawDistance = Math.hypot(rawToPoint.x - rawFromPoint.x, rawToPoint.y - rawFromPoint.y);
  const maxRetract = rawDistance > 0 ? rawDistance * 0.45 : 0;

  const fromMarkerRetract =
    !edge?.fromPoint && fromNode && startMarker !== 'none'
      ? getMarkerEndpointRetraction(startMarker, strokeWidth, visualScale)
      : 0;
  const fromBorderRetract = fromMarkerRetract > 0 ? getPortOuterOffset(fromNode, fromPort) : 0;
  const toMarkerRetract =
    !edge?.toPoint && toNode && endMarker !== 'none'
      ? getMarkerEndpointRetraction(endMarker, strokeWidth, visualScale)
      : 0;
  const toBorderRetract = toMarkerRetract > 0 ? getPortOuterOffset(toNode, toPort) : 0;

  const fromRetract = Math.min(maxRetract, fromMarkerRetract + fromBorderRetract);
  const toRetract = Math.min(maxRetract, toMarkerRetract + toBorderRetract);

  if (route === 'straight') {
    const borderFrom =
      fromBorderRetract > 0
        ? offsetPoint(
            rawFromPoint,
            getPortNormal(fromPort),
            Math.min(maxRetract, fromBorderRetract),
          )
        : rawFromPoint;
    const borderTo =
      toBorderRetract > 0
        ? offsetPoint(rawToPoint, getPortNormal(toPort), Math.min(maxRetract, toBorderRetract))
        : rawToPoint;
    const dx = borderTo.x - borderFrom.x;
    const dy = borderTo.y - borderFrom.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.01) {
      const ux = dx / dist;
      const uy = dy / dist;
      const sRetract = Math.min(dist * 0.45, fromMarkerRetract);
      const eRetract = Math.min(dist * 0.45, toMarkerRetract);
      return buildStraightPath(
        { x: borderFrom.x + ux * sRetract, y: borderFrom.y + uy * sRetract },
        { x: borderTo.x - ux * eRetract, y: borderTo.y - uy * eRetract },
      );
    }
    return buildStraightPath(rawFromPoint, rawToPoint);
  }

  const fromPoint =
    fromRetract > 0
      ? offsetPoint(rawFromPoint, getPortNormal(fromPort), fromRetract)
      : rawFromPoint;
  const toPoint =
    toRetract > 0 ? offsetPoint(rawToPoint, getPortNormal(toPort), toRetract) : rawToPoint;

  if (route === 'orthogonal') {
    const fromRect =
      !edge?.fromPoint && fromNode ? getNodeRectBounds(fromNode, metrics.clearance) : null;
    const toRect = !edge?.toPoint && toNode ? getNodeRectBounds(toNode, metrics.clearance) : null;
    return buildOrthogonalPath(fromPoint, toPoint, fromPort, toPort, fromRect, toRect, metrics);
  }

  return buildCurvePath(fromPoint, toPoint, fromPort, toPort, metrics);
}

export function createArrowMarker(
  id,
  strokeWidth,
  reversed = false,
  edgeScale = 1,
  fill = 'var(--vd-flowchart-accent)',
) {
  const scale = clamp(toFiniteNumber(edgeScale, 1), 0.01, 1);
  const effective = Math.max(0.02, strokeWidth * scale);
  const size = formatNumber(Math.max(9 * scale, effective * 4.4));
  const refInset = formatNumber(Math.max(1.5 * scale, effective * 0.85));
  const marker = svgEl('marker', {
    id,
    markerWidth: size,
    markerHeight: size,
    refX: reversed ? refInset : formatNumber(size - refInset),
    refY: formatNumber(size / 2),
    orient: 'auto',
    markerUnits: 'userSpaceOnUse',
  });
  marker.appendChild(
    svgEl('path', {
      d: reversed
        ? `M ${formatNumber(size)} 0 L 0 ${formatNumber(size / 2)} L ${formatNumber(size)} ${formatNumber(size)} z`
        : `M 0 0 L ${formatNumber(size)} ${formatNumber(size / 2)} L 0 ${formatNumber(size)} z`,
      fill,
    }),
  );
  return marker;
}

export function createDotMarker(
  id,
  strokeWidth,
  edgeScale = 1,
  fill = 'var(--vd-flowchart-accent)',
) {
  const scale = clamp(toFiniteNumber(edgeScale, 1), 0.01, 1);
  const effective = Math.max(0.02, strokeWidth * scale);
  const size = formatNumber(Math.max(8 * scale, effective * 3.3));
  const radius = formatNumber(Math.max(2.75 * scale, effective * 1.45));
  const marker = svgEl('marker', {
    id,
    markerWidth: size,
    markerHeight: size,
    refX: formatNumber(size / 2),
    refY: formatNumber(size / 2),
    orient: 'auto',
    markerUnits: 'userSpaceOnUse',
  });
  marker.appendChild(
    svgEl('circle', {
      cx: formatNumber(size / 2),
      cy: formatNumber(size / 2),
      r: radius,
      fill,
    }),
  );
  return marker;
}

// Attaches the edges methods to the editor prototype (mixin).
export function applyEdgesMethods(proto) {
  // The end of `edge` that best matches `direction`, measured from the label
  // anchor so either end can be reached from a selected connection.
  proto.getEdgeEndInDirection = function getEdgeEndInDirection(edge, direction) {
    const fromNode = this.findNode(edge.from.nodeId);
    const toNode = this.findNode(edge.to.nodeId);
    if (!fromNode || !toNode) return fromNode || toNode;
    const { labelX, labelY } = buildEdgePath(edge, fromNode, toNode, this);
    const vector = { right: [1, 0], left: [-1, 0], down: [0, 1], up: [0, -1] }[direction];
    const score = (node) =>
      (node.x + node.width / 2 - labelX) * vector[0] +
      (node.y + node.height / 2 - labelY) * vector[1];
    return score(toNode) >= score(fromNode) ? toNode : fromNode;
  };

  // Connections attached to `nodeId` on the `direction` side, outgoing or
  // incoming, in document order.
  proto.getSideEdges = function getSideEdges(nodeId, direction) {
    const port = DIRECTION_PORTS[direction];
    return this.documentData.edges.filter(
      (edge) =>
        (edge.from.nodeId === nodeId && edge.from.port === port) ||
        (edge.to.nodeId === nodeId && edge.to.port === port),
    );
  };

  // Select a connection on one side of a node; repeating cycles through them.
  proto.selectSideEdge = function selectSideEdge(nodeId, direction) {
    const edges = this.getSideEdges(nodeId, direction);
    if (!edges.length) return false;
    const currentIndex =
      this.selection?.kind === 'edge'
        ? edges.findIndex((edge) => edge.id === this.selection.id)
        : -1;
    const next = edges[(currentIndex + 1) % edges.length];
    this.select({ kind: 'edge', id: next.id });
    this.edgeCycleAnchor = nodeId;
    return true;
  };

  proto.getMarkerId = function getMarkerId(
    markerType,
    position,
    strokeWidth,
    edgeScale = 1,
    color = '',
  ) {
    const width = normalizeEdgeStrokeWidth(strokeWidth);
    // Two decimals, not four: a resize drag changes the scale every frame, and
    // a four-decimal key would leave an orphan marker for each pointer move.
    const scale = clamp(formatNumber(Math.max(edgeScale, 0.01)), 0.01, 1);
    const fill = resolveEdgeColorValue(color);
    const key = `${markerType}:${position}:${width}:${scale}:${fill}`;
    if (this.markerIds.has(key)) {
      return this.markerIds.get(key);
    }

    const markerId = nextId(`flowchart-${markerType}-${position}`);
    const marker =
      markerType === 'dot'
        ? createDotMarker(markerId, width, scale, fill)
        : createArrowMarker(markerId, width, position === 'start', scale, fill);
    this.markerDefs.appendChild(marker);
    this.markerIds.set(key, markerId);
    return markerId;
  };

  proto.getEdgeStrokeWidth = function getEdgeStrokeWidth(edge) {
    return normalizeEdgeStrokeWidth(edge?.strokeWidth);
  };

  proto.getEdgeHitStrokeWidth = function getEdgeHitStrokeWidth(edge, edgeScale = 1) {
    const visual = clamp(toFiniteNumber(edgeScale, 1), 0.01, 1);
    const base = this.getEdgeStrokeWidth(edge);
    const view = Math.max(this.documentData?.viewport?.scale || 1, 0.0001);
    const legacy = Math.max(EDGE_HIT_STROKE_MIN, base + 12);
    if (visual >= 0.999 && view >= DEFAULT_MIN_SCALE && view <= DEFAULT_MAX_SCALE) {
      return formatNumber(legacy);
    }
    return formatNumber(Math.max(base * visual, EDGE_HIT_STROKE_MIN / view));
  };

  // Re-pick each edge's from/to port from the nodes' current centers, so a
  // freshly laid-out graph attaches connectors on sensible sides. Returns
  // whether any port actually changed.
  proto.rerouteEdgePorts = function rerouteEdgePorts(flowDirection = null) {
    let changed = false;
    const flow =
      flowDirection === 'down' ||
      flowDirection === 'up' ||
      flowDirection === 'left' ||
      flowDirection === 'right'
        ? flowDirection
        : null;
    const outDegree = new Map();
    if (flow) {
      this.documentData.edges.forEach((edge) => {
        const fromId = edge?.from?.nodeId;
        if (fromId) outDegree.set(fromId, (outDegree.get(fromId) || 0) + 1);
      });
    }
    this.documentData.edges.forEach((edge) => {
      const fromNode = this.findNode(edge.from.nodeId);
      const toNode = this.findNode(edge.to.nodeId);
      if (!fromNode || !toNode) return;
      const fromCenter = {
        x: fromNode.x + fromNode.width / 2,
        y: fromNode.y + fromNode.height / 2,
      };
      const toCenter = { x: toNode.x + toNode.width / 2, y: toNode.y + toNode.height / 2 };
      let nextFrom;
      let nextTo;
      if (flow) {
        const dx = toCenter.x - fromCenter.x;
        const dy = toCenter.y - fromCenter.y;
        const vertical = flow === 'down' || flow === 'up';
        const sign = flow === 'up' || flow === 'left' ? -1 : 1;
        const mainDelta = (vertical ? dy : dx) * sign;
        const crossDelta = vertical ? dx : dy;
        const isDiamondBranch =
          fromNode.type === 'diamond' && (outDegree.get(fromNode.id) || 0) >= 2;
        if (mainDelta < -8) {
          const allNodes = this.documentData.nodes;
          if (vertical) {
            const minX = Math.min(fromNode.x, toNode.x);
            const maxRight = Math.max(fromNode.x + fromNode.width, toNode.x + toNode.width);
            const minY = Math.min(fromCenter.y, toCenter.y) - 8;
            const maxY = Math.max(fromCenter.y, toCenter.y) + 8;
            let rightCount = 0;
            let leftCount = 0;
            allNodes.forEach((n) => {
              if (!n || n.id === fromNode.id || n.id === toNode.id) return;
              const ny = n.y + n.height / 2;
              if (ny < minY || ny > maxY) return;
              const nx = n.x + n.width / 2;
              if (nx >= maxRight - 20) rightCount += 1;
              if (nx <= minX + 20) leftCount += 1;
            });
            const side =
              leftCount < rightCount
                ? 'left'
                : rightCount < leftCount
                  ? 'right'
                  : crossDelta < -8
                    ? 'left'
                    : 'right';
            nextFrom = side;
            nextTo = side;
          } else {
            const minY = Math.min(fromNode.y, toNode.y);
            const maxBottom = Math.max(fromNode.y + fromNode.height, toNode.y + toNode.height);
            const minX = Math.min(fromCenter.x, toCenter.x) - 8;
            const maxX = Math.max(fromCenter.x, toCenter.x) + 8;
            let bottomCount = 0;
            let topCount = 0;
            allNodes.forEach((n) => {
              if (!n || n.id === fromNode.id || n.id === toNode.id) return;
              const nx = n.x + n.width / 2;
              if (nx < minX || nx > maxX) return;
              const ny = n.y + n.height / 2;
              if (ny >= maxBottom - 20) bottomCount += 1;
              if (ny <= minY + 20) topCount += 1;
            });
            const side =
              topCount < bottomCount
                ? 'top'
                : bottomCount < topCount
                  ? 'bottom'
                  : crossDelta < -8
                    ? 'top'
                    : 'bottom';
            nextFrom = side;
            nextTo = side;
          }
        } else if (mainDelta >= 12) {
          if (vertical) {
            nextTo = sign > 0 ? 'top' : 'bottom';
            if (isDiamondBranch && Math.abs(crossDelta) >= fromNode.width * 0.45) {
              nextFrom = crossDelta > 0 ? 'right' : 'left';
            } else {
              nextFrom = sign > 0 ? 'bottom' : 'top';
            }
          } else {
            nextTo = sign > 0 ? 'left' : 'right';
            if (isDiamondBranch && Math.abs(crossDelta) >= fromNode.height * 0.45) {
              nextFrom = crossDelta > 0 ? 'bottom' : 'top';
            } else {
              nextFrom = sign > 0 ? 'right' : 'left';
            }
          }
        } else if (vertical) {
          nextFrom = dx >= 0 ? 'right' : 'left';
          nextTo = dx >= 0 ? 'left' : 'right';
        } else {
          nextFrom = dy >= 0 ? 'bottom' : 'top';
          nextTo = dy >= 0 ? 'top' : 'bottom';
        }
      } else {
        nextFrom = getPortByDirection(fromNode, toCenter).port;
        nextTo = getPortByDirection(toNode, fromCenter).port;
      }
      if (nextFrom !== edge.from.port || nextTo !== edge.to.port) {
        edge.from.port = nextFrom;
        edge.to.port = nextTo;
        changed = true;
      }
    });
    return changed;
  };

  proto.updateEdge = function updateEdge(edgeId, patch = {}, options = {}) {
    const edge = this.findEdge(edgeId);
    if (!edge) return null;
    if (!emitBeforeChange(this, options.reason || 'edge:update', patch)) return null;

    const nodeIds = new Set(this.documentData.nodes.map((node) => node.id));
    const nextFrom = patch.from ? normalizeEndpoint(patch.from, edge.from.port) : edge.from;
    const nextTo = patch.to ? normalizeEndpoint(patch.to, edge.to.port) : edge.to;

    if (patch.from != null || patch.to != null) {
      if (!nodeIds.has(nextFrom.nodeId) || !nodeIds.has(nextTo.nodeId)) return null;
      if (!FLOWCHART_PORTS.includes(nextFrom.port) || !FLOWCHART_PORTS.includes(nextTo.port))
        return null;
      if (nextFrom.nodeId === nextTo.nodeId && nextFrom.port === nextTo.port) return null;
      edge.from = nextFrom;
      edge.to = nextTo;
    }

    if (patch.kind != null) {
      edge.kind = patch.kind === 'line' ? 'line' : 'arrow';
      if (patch.startMarker == null && patch.endMarker == null) {
        if (edge.kind === 'line') {
          edge.startMarker = 'none';
          edge.endMarker = 'none';
        } else if (edge.endMarker === 'none' && edge.startMarker === 'none') {
          edge.endMarker = 'arrow';
        }
      }
    }
    if (patch.startMarker != null) {
      edge.startMarker = normalizeEdgeMarker(patch.startMarker) || 'none';
    }
    if (patch.endMarker != null) {
      edge.endMarker = normalizeEdgeMarker(patch.endMarker) || 'none';
    }
    if (patch.route != null) {
      edge.route = normalizeEdgeRoute(patch.route);
    }
    if (patch.strokeWidth != null) {
      edge.strokeWidth = normalizeEdgeStrokeWidth(patch.strokeWidth);
    }
    if (patch.label != null) {
      edge.label = String(patch.label);
    }
    if ('color' in patch) {
      const nextColor = normalizeEdgeColor(patch.color);
      if (nextColor) edge.color = nextColor;
      else delete edge.color;
    }
    if ('strokeStyle' in patch) {
      const nextStrokeStyle = normalizeEdgeStrokeStyle(patch.strokeStyle);
      if (nextStrokeStyle && nextStrokeStyle !== 'solid') edge.strokeStyle = nextStrokeStyle;
      else delete edge.strokeStyle;
    }
    if (isPlainObject(patch.data)) {
      edge.data = deepClone(patch.data);
    }

    syncEdgeKind(edge);

    this.render({
      scene: true,
      inspector: options.inspector !== false,
      json: true,
    });
    this.emitChange(options.reason || 'edge:update', { edge: deepClone(edge) });
    return deepClone(edge);
  };

  // Accept `from`/`to` as a bare node id or `{ nodeId, port }`. When `autoPort`
  // is set, fill any omitted port by aiming each endpoint at the other node's
  // center via getPortByDirection — the same geometry the live connect tool
  // uses, so a programmatic edge picks the same side a dragged one would.
  proto.resolveEdgeEndpoints = function resolveEdgeEndpoints(partialEdge) {
    const toEndpoint = (value) => {
      if (typeof value === 'string') return { nodeId: value };
      if (isPlainObject(value)) return { ...value };
      return {};
    };
    const from = toEndpoint(partialEdge.from);
    const to = toEndpoint(partialEdge.to);

    if (partialEdge.autoPort) {
      const fromNode = this.findNode(sanitizeId(from.nodeId));
      const toNode = this.findNode(sanitizeId(to.nodeId));
      if (fromNode && toNode) {
        const fromCenter = {
          x: fromNode.x + fromNode.width / 2,
          y: fromNode.y + fromNode.height / 2,
        };
        const toCenter = { x: toNode.x + toNode.width / 2, y: toNode.y + toNode.height / 2 };
        if (!FLOWCHART_PORTS.includes(from.port))
          from.port = getPortByDirection(fromNode, toCenter).port;
        if (!FLOWCHART_PORTS.includes(to.port))
          to.port = getPortByDirection(toNode, fromCenter).port;
      }
    }

    const rest = { ...partialEdge };
    delete rest.autoPort;
    return { ...rest, from, to };
  };

  proto.addEdge = function addEdge(partialEdge = {}) {
    if (this.readonly) return null;
    if (!emitBeforeChange(this, 'edge:add', partialEdge)) return null;

    const input = this.resolveEdgeEndpoints(partialEdge);
    const nodeIds = new Set(this.documentData.nodes.map((node) => node.id));
    const usedIds = new Set(this.documentData.edges.map((edge) => edge.id));
    const edge = normalizeEdge(input, this.documentData.edges.length, nodeIds, usedIds);

    if (!edge) return null;
    if (edge.from.nodeId === edge.to.nodeId && edge.from.port === edge.to.port) return null;

    this.documentData.edges.push(edge);
    this.select({ kind: 'edge', id: edge.id });
    this.syncJsonTextarea();
    this.emit('connect', { edge: deepClone(edge) });
    this.emitChange('edge:add', { edge: deepClone(edge) });
    return deepClone(edge);
  };

  proto.removeEdge = function removeEdge(edgeId) {
    const edgeIndex = this.documentData.edges.findIndex((edge) => edge.id === edgeId);
    if (edgeIndex === -1) return false;
    if (!emitBeforeChange(this, 'edge:remove', { edgeId })) return false;

    this.documentData.edges.splice(edgeIndex, 1);
    if (this.selection?.kind === 'edge' && this.selection.id === edgeId) {
      this.selection = null;
    }

    this.render();
    this.emitChange('edge:remove', { edgeId });
    return true;
  };

  proto.setEdgeColor = function setEdgeColor(edgeId, color) {
    if (this.readonly) return null;
    const id = sanitizeId(edgeId);
    if (!this.findEdge(id)) return null;
    const nextColor =
      color == null || color === '' || color === 'default'
        ? null
        : isPlainObject(color)
          ? normalizeEdgeColor(color.color ?? color.stroke)
          : normalizeEdgeColor(color);
    return this.updateEdge(id, { color: nextColor }, { reason: 'edge:color' });
  };
}
