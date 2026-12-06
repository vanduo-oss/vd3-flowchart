// @vitest-environment jsdom

// Routing v2: obstacle-aware orthogonal (pads ALL node rects), the new built-in
// 'step' and 'bus' routes, and the optional autoJunction.

import { afterEach, describe, expect, it } from 'vitest';

import { VdFlowchart as VdFlowchartCore, FLOWCHART_EDGE_ROUTES } from '../../src/core.js';
import {
  buildStepPoints,
  buildBusPoints,
  collectRouteObstacles,
  pathIntersectsObstacles,
  routeAroundObstacles,
  segmentsIntersect,
  simplifyPoints,
} from '../../src/core/edges.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyCore = any;

const cores: AnyCore[] = [];

function makeCore(options: Record<string, unknown> = {}): AnyCore {
  const element = document.createElement('div');
  document.body.appendChild(element);
  const core = new VdFlowchartCore({ element, ...options }) as AnyCore;
  cores.push(core);
  return core;
}

afterEach(() => {
  while (cores.length) cores.pop().destroy();
  document.body.replaceChildren();
});

function pathPoints(d: string) {
  return [...d.matchAll(/([MLQC])\s+([\d.-]+)\s+([\d.-]+)/g)].map((m) => ({
    command: m[1],
    x: Number(m[2]),
    y: Number(m[3]),
  }));
}

// Does any straight segment between consecutive on-curve coordinates cross rect?
function polylineCrossesRect(
  points: Array<{ x: number; y: number }>,
  rect: {
    left: number;
    top: number;
    right: number;
    bottom: number;
  },
) {
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    const minX = Math.min(a.x, b.x);
    const maxX = Math.max(a.x, b.x);
    const minY = Math.min(a.y, b.y);
    const maxY = Math.max(a.y, b.y);
    if (minX < rect.right && maxX > rect.left && minY < rect.bottom && maxY > rect.top) return true;
  }
  return false;
}

describe('routing v2 — obstacle-aware orthogonal', () => {
  it('an orthogonal edge never crosses a third node between its endpoints', () => {
    const core = makeCore();
    // A left, C right, B stacked in the middle so the naive path crosses B.
    core.addNode({
      id: 'a',
      type: 'rect',
      x: 0,
      y: 100,
      width: 160,
      height: 80,
      text: 'A',
    });
    core.addNode({
      id: 'b',
      type: 'rect',
      x: 260,
      y: 100,
      width: 160,
      height: 80,
      text: 'B',
    });
    core.addNode({
      id: 'c',
      type: 'rect',
      x: 520,
      y: 100,
      width: 160,
      height: 80,
      text: 'C',
    });
    core.addEdge({
      from: { nodeId: 'a', port: 'right' },
      to: { nodeId: 'c', port: 'left' },
      route: 'orthogonal',
    });
    const d = core.element.querySelector('.vd-flowchart-edge-path')!.getAttribute('d')!;
    const points = pathPoints(d).map((p) => ({ x: p.x, y: p.y }));
    const b = core.findNode('b');
    const bRect = { left: b.x, top: b.y, right: b.x + b.width, bottom: b.y + b.height };
    expect(polylineCrossesRect(points, bRect)).toBe(false);
  });

  it('keeps the exact 1.6.1 geometry when no third node blocks the path', () => {
    const core = makeCore();
    core.addNode({
      id: 'a',
      type: 'rect',
      x: 0,
      y: 0,
      width: 180,
      height: 96,
      text: 'A',
    });
    core.addNode({
      id: 'b',
      type: 'rect',
      x: 0,
      y: 136,
      width: 180,
      height: 96,
      text: 'B',
    });
    core.addEdge({
      from: { nodeId: 'a', port: 'bottom' },
      to: { nodeId: 'b', port: 'top' },
      route: 'orthogonal',
    });
    const d = core.element.querySelector('.vd-flowchart-edge-path')!.getAttribute('d')!;
    const ys = [...d.matchAll(/[MLQ]\s+[\d.-]+\s+([\d.-]+)/g)].map((m) => Number(m[1]));
    for (const y of ys) {
      expect(y).toBeGreaterThanOrEqual(96);
      expect(y).toBeLessThanOrEqual(136);
    }
  });

  it('collectRouteObstacles pads all node rects and excludes endpoint ancestors', () => {
    const core = makeCore();
    core.addNode({
      id: 'lane',
      type: 'rect',
      x: 0,
      y: 0,
      width: 800,
      height: 400,
      data: { container: true },
    });
    core.addNode({
      id: 'inner',
      type: 'rect',
      x: 50,
      y: 60,
      width: 180,
      height: 96,
      parentId: 'lane',
    });
    core.addNode({
      id: 'target',
      type: 'rect',
      x: 2000,
      y: 0,
      width: 100,
      height: 100,
    });
    core.addNode({
      id: 'blocker',
      type: 'rect',
      x: 900,
      y: 0,
      width: 100,
      height: 100,
    });
    const inner = core.findNode('inner');
    const target = core.findNode('target');
    const obstacles = collectRouteObstacles(core, inner, target, 16);
    expect(obstacles).not.toBeNull();
    // Third-party nodes are padded by the clearance on every side.
    expect(obstacles!.some((r) => r.left === 900 - 16 && r.right === 1000 + 16)).toBe(true);
    // Endpoint rects are included unpadded so the stubs stay clear.
    expect(obstacles!.some((r) => r.left === 50 && r.right === 230)).toBe(true);
    expect(obstacles!.some((r) => r.left === 2000 && r.right === 2100)).toBe(true);
    // lane (ancestor of `inner`) is excluded entirely: exactly 3 obstacles.
    expect(obstacles).toHaveLength(3);
  });

  it('routeAroundObstacles detours around a blocking rect', () => {
    const rect = { left: 90, top: -50, right: 110, bottom: 50 };
    const start = { x: 50, y: 0 };
    const goal = { x: 150, y: 0 };
    const path = routeAroundObstacles(start, goal, [rect]);
    expect(path).not.toBeNull();
    expect(path![0]).toEqual(start);
    expect(path![path!.length - 1]).toEqual(goal);
    expect(pathIntersectsObstacles(path!, [rect])).toBe(false);
  });

  it('segmentsIntersect finds a crossing point', () => {
    const hit = segmentsIntersect(
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
      { x: 10, y: 0 },
    );
    expect(hit).toEqual({ x: 5, y: 5 });
    expect(
      segmentsIntersect({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 5, y: -5 }, { x: 5, y: 5 }),
    ).toBeNull();
  });

  it('simplifyPoints drops collinear middles', () => {
    expect(
      simplifyPoints([
        { x: 0, y: 0 },
        { x: 5, y: 0 },
        { x: 10, y: 0 },
      ]),
    ).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
    ]);
  });
});

describe('routing v2 — step and bus routes', () => {
  it('FLOWCHART_EDGE_ROUTES includes step and bus and they render as polylines', () => {
    expect(FLOWCHART_EDGE_ROUTES).toContain('step');
    expect(FLOWCHART_EDGE_ROUTES).toContain('bus');
    const core = makeCore();
    core.addNode({ id: 'a', type: 'rect', x: 0, y: 0, width: 100, height: 60 });
    core.addNode({ id: 'b', type: 'rect', x: 300, y: 160, width: 100, height: 60 });
    const step = core.addEdge({
      from: { nodeId: 'a', port: 'right' },
      to: { nodeId: 'b', port: 'left' },
      route: 'step',
    });
    const bus = core.addEdge({
      from: { nodeId: 'a', port: 'bottom' },
      to: { nodeId: 'b', port: 'top' },
      route: 'bus',
    });
    expect(step.route).toBe('step');
    expect(bus.route).toBe('bus');
    const dOf = (id: string) =>
      core.element
        .querySelector(`[data-edge-id="${id}"] .vd-flowchart-edge-path`)!
        .getAttribute('d')!;
    const allNums = (d: string) => [...d.matchAll(/-?[\d.]+/g)].map((m) => Number(m[0]));
    const stepD = dOf(step.id);
    const busD = dOf(bus.id);
    for (const d of [stepD, busD]) {
      expect(d).toContain('L');
      expect(d).not.toContain('C');
    }
    // step: Z with the vertical transition at midX = (132 + 268)/2 = 200;
    // bus: horizontal trunk at midY = (30 + 190)/2 = 110 (corner rounding
    // moves the rendered coords by a fraction, hence the tolerance).
    expect(allNums(stepD).some((n) => Math.abs(n - 200) < 3)).toBe(true);
    expect(allNums(busD).some((n) => Math.abs(n - 110) < 3)).toBe(true);
  });

  it('buildStepPoints/buildBusPoints produce orthogonal point lists', () => {
    const step = buildStepPoints({ x: 0, y: 0 }, { x: 100, y: 80 }, 'right', 'left');
    expect(step[0]).toEqual({ x: 0, y: 0 });
    expect(step.at(-1)).toEqual({ x: 100, y: 80 });
    expect(step.length).toBeGreaterThanOrEqual(3);
    const bus = buildBusPoints({ x: 0, y: 0 }, { x: 100, y: 80 }, 'bottom', 'top');
    expect(bus.some((p) => p.y === 40)).toBe(true);
  });
});

describe('routing v2 — autoJunction', () => {
  it('inserts a junction node where a new edge crosses an existing one', () => {
    const core = makeCore({ autoJunction: true });
    // Two long horizontal edges that cross once the diagonal is added.
    core.addNode({ id: 'a', type: 'rect', x: 0, y: 0, width: 100, height: 60 });
    core.addNode({ id: 'b', type: 'rect', x: 400, y: 0, width: 100, height: 60 });
    core.addNode({ id: 'c', type: 'rect', x: 0, y: 200, width: 100, height: 60 });
    core.addNode({ id: 'd', type: 'rect', x: 400, y: 200, width: 100, height: 60 });
    core.addEdge({
      from: { nodeId: 'a', port: 'right' },
      to: { nodeId: 'b', port: 'left' },
      route: 'straight',
    });
    // Diagonal crosses the first edge: from c to d is straight horizontal too...
    // Use a real crossing: c -> b (diagonal across a->b? no). Use a->d and c->b.
    core.removeEdge(core.documentData.edges[0].id);
    core.addEdge({
      from: { nodeId: 'a', port: 'bottom' },
      to: { nodeId: 'c', port: 'top' },
      route: 'straight',
    });
    core.addEdge({
      from: { nodeId: 'a', port: 'right' },
      to: { nodeId: 'd', port: 'left' },
      route: 'straight',
    });
    // Now c -> b crosses a -> d.
    const before = core.documentData.edges.length;
    core.addEdge({
      from: { nodeId: 'c', port: 'right' },
      to: { nodeId: 'b', port: 'left' },
      route: 'straight',
    });
    const junctions = core.documentData.nodes.filter(
      (n: { type: string }) => n.type === 'junction',
    );
    expect(junctions.length).toBeGreaterThanOrEqual(1);
    // The new edge itself (+1) was split through the junction (splice 1 -> 2, +1 net).
    expect(core.documentData.edges.length).toBe(before + 2);
    // The junction sits on both split segments.
    const j = junctions[0];
    const touching = core.documentData.edges.filter(
      (e: { from: { nodeId: string }; to: { nodeId: string } }) =>
        e.from.nodeId === j.id || e.to.nodeId === j.id,
    );
    expect(touching).toHaveLength(2);
  });

  it('does nothing when autoJunction is off (default)', () => {
    const core = makeCore();
    core.addNode({ id: 'a', type: 'rect', x: 0, y: 0, width: 100, height: 60 });
    core.addNode({ id: 'b', type: 'rect', x: 400, y: 0, width: 100, height: 60 });
    core.addNode({ id: 'c', type: 'rect', x: 0, y: 200, width: 100, height: 60 });
    core.addNode({ id: 'd', type: 'rect', x: 400, y: 200, width: 100, height: 60 });
    core.addEdge({
      from: { nodeId: 'a', port: 'right' },
      to: { nodeId: 'd', port: 'left' },
      route: 'straight',
    });
    core.addEdge({
      from: { nodeId: 'c', port: 'right' },
      to: { nodeId: 'b', port: 'left' },
      route: 'straight',
    });
    expect(
      core.documentData.nodes.filter((n: { type: string }) => n.type === 'junction'),
    ).toHaveLength(0);
  });
});
