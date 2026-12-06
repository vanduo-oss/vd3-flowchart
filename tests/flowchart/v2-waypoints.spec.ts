// @vitest-environment jsdom

// Edge waypoints (edge.points): rendered as draggable handles on a selected
// edge, drag updates the point (persisted in toJSON), double-click on a
// segment inserts, Alt-drag deletes, and every route style passes through the
// points. Points serialize rounded to 2 decimals.

import { afterEach, describe, expect, it } from 'vitest';

import { VdFlowchart as VdFlowchartCore } from '../../src/core.js';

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

function twoNodes(core: AnyCore) {
  const a = core.addNode({ id: 'a', type: 'rect', x: 0, y: 0, width: 180, height: 96, text: 'A' });
  const b = core.addNode({ id: 'b', type: 'rect', x: 500, y: 200, width: 180, height: 96, text: 'B' });
  return { a, b };
}

function pointer(target: EventTarget, clientX: number, clientY: number, extra: object = {}) {
  return {
    button: 0,
    pointerId: 1,
    clientX,
    clientY,
    detail: 1,
    target,
    preventDefault() {},
    ...extra,
  } as unknown as PointerEvent;
}

afterEach(() => {
  while (cores.length) cores.pop().destroy();
  document.body.replaceChildren();
});

describe('waypoints — serialization and rendering', () => {
  it('renders square handles for each point on a selected edge only', () => {
    const core = makeCore();
    const { a, b } = twoNodes(core);
    const edge = core.addEdge({
      from: { nodeId: 'a', port: 'right' },
      to: { nodeId: 'b', port: 'left' },
      points: [
        { x: 300, y: 40 },
        { x: 400, y: 120 },
      ],
    });
    // Not selected yet after addEdge? addEdge selects the edge.
    let handles = core.element.querySelectorAll('.vd-flowchart-waypoint');
    expect(handles).toHaveLength(2);
    expect(handles[0].getAttribute('data-waypoint')).toBe('0');
    expect(handles[1].getAttribute('data-edge-id')).toBe(edge.id);

    core.deselect();
    handles = core.element.querySelectorAll('.vd-flowchart-waypoint');
    expect(handles).toHaveLength(0);

    core.selectEdge(edge.id);
    expect(core.element.querySelectorAll('.vd-flowchart-waypoint')).toHaveLength(2);
  });

  it('does not render handles in readonly mode', () => {
    const core = makeCore({ readonly: true });
    const { a, b } = twoNodes(core);
    const edge = core.addEdge
      ? null
      : null;
    void edge;
    core.load({
      nodes: [
        { id: 'a', type: 'rect', x: 0, y: 0 },
        { id: 'b', type: 'rect', x: 500, y: 0 },
      ],
      edges: [
        {
          id: 'e',
          from: { nodeId: 'a', port: 'right' },
          to: { nodeId: 'b', port: 'left' },
          points: [{ x: 300, y: 20 }],
        },
      ],
    });
    core.selectEdge('e');
    expect(core.element.querySelectorAll('.vd-flowchart-waypoint')).toHaveLength(0);
    void a;
    void b;
  });

  it('waypoints are excluded from exportSvg', () => {
    const core = makeCore();
    const { a, b } = twoNodes(core);
    const edge = core.addEdge({
      from: { nodeId: 'a', port: 'right' },
      to: { nodeId: 'b', port: 'left' },
      points: [{ x: 300, y: 40 }],
    });
    core.selectEdge(edge.id);
    const svg = core.exportSvg();
    expect(svg).not.toContain('vd-flowchart-waypoint');
  });
});

describe('waypoints — routes pass through the points', () => {
  it('straight route becomes a polyline through the points', () => {
    const core = makeCore();
    const { a, b } = twoNodes(core);
    const edge = core.addEdge({
      from: { nodeId: 'a', port: 'right' },
      to: { nodeId: 'b', port: 'left' },
      route: 'straight',
      points: [{ x: 300, y: 40 }],
    });
    core.selectEdge(edge.id);
    const d = core.element.querySelector('.vd-flowchart-edge-path')!.getAttribute('d')!;
    expect(d).toContain('L 300 40');
    expect(d).not.toContain('C');
  });

  it('curve route smooths through the points (bezier commands)', () => {
    const core = makeCore();
    const { a, b } = twoNodes(core);
    core.addEdge({
      from: { nodeId: 'a', port: 'right' },
      to: { nodeId: 'b', port: 'left' },
      route: 'curve',
      points: [
        { x: 300, y: 40 },
        { x: 420, y: 160 },
      ],
    });
    const d = core.element.querySelector('.vd-flowchart-edge-path')!.getAttribute('d')!;
    expect(d).toContain('C');
    // The curve passes through both waypoints (they appear as on-curve anchors).
    expect(d).toContain('300 40');
    expect(d).toContain('420 160');
  });

  it('orthogonal route bends through the points', () => {
    const core = makeCore();
    const { a, b } = twoNodes(core);
    core.addEdge({
      from: { nodeId: 'a', port: 'right' },
      to: { nodeId: 'b', port: 'left' },
      route: 'orthogonal',
      points: [{ x: 300, y: 40 }],
    });
    const d = core.element.querySelector('.vd-flowchart-edge-path')!.getAttribute('d')!;
    expect(d).toContain('300 40');
    expect(d).not.toContain('C');
  });

  it('step and bus routes pass through the points', () => {
    const core = makeCore();
    const { a, b } = twoNodes(core);
    for (const route of ['step', 'bus']) {
      const edge = core.addEdge({
        from: { nodeId: 'a', port: 'right' },
        to: { nodeId: 'b', port: 'left' },
        route,
        points: [{ x: 320, y: 60 }],
      });
      expect(edge.route).toBe(route);
      const d = core.element.querySelector('.vd-flowchart-edge-path')!.getAttribute('d')!;
      expect(d).toContain('320 60');
    }
  });
});

describe('waypoints — drag / insert / delete interactions', () => {
  function canvasRect(core: AnyCore) {
    core.canvasEl.getBoundingClientRect = () =>
      ({ x: 0, y: 0, left: 0, top: 0, right: 800, bottom: 560, width: 800, height: 560 }) as DOMRect;
  }

  it('dragging a handle moves the point and persists it in toJSON', () => {
    const core = makeCore();
    canvasRect(core);
    const { a, b } = twoNodes(core);
    const edge = core.addEdge({
      from: { nodeId: 'a', port: 'right' },
      to: { nodeId: 'b', port: 'left' },
      points: [
        { x: 300, y: 40 },
        { x: 400, y: 120 },
      ],
    });
    core.selectEdge(edge.id);
    const handle = core.element.querySelector('.vd-flowchart-waypoint[data-waypoint="0"]')!;
    // viewport is identity (x=0,y=0,scale=1): world == client coords.
    core.handlePointerDown(pointer(handle, 300, 40));
    expect(core.interaction?.kind).toBe('drag-waypoint');
    core.handlePointerMove(pointer(handle, 400, 140)); // +100 right, +100 down
    core.handlePointerUp(pointer(handle, 400, 140));
    expect(core.interaction).toBeNull();
    const points = core.toJSON().edges[0].points;
    expect(points[0]).toEqual({ x: 400, y: 140 });
    expect(points[1]).toEqual({ x: 400, y: 120 });
    // The path bends through the new position.
    const d = core.element.querySelector('.vd-flowchart-edge-path')!.getAttribute('d')!;
    expect(d).toContain('400 140');
  });

  it('drag snapToGrid rounds the dragged point to the grid', () => {
    const core = makeCore({ snapToGrid: true, gridSize: 24 });
    canvasRect(core);
    const { a, b } = twoNodes(core);
    const edge = core.addEdge({
      from: { nodeId: 'a', port: 'right' },
      to: { nodeId: 'b', port: 'left' },
      points: [{ x: 300, y: 40 }],
    });
    core.selectEdge(edge.id);
    const handle = core.element.querySelector('.vd-flowchart-waypoint')!;
    core.handlePointerDown(pointer(handle, 300, 40));
    core.handlePointerMove(pointer(handle, 310, 55)); // rounds to (312, 48)? 310/24=12.9->13*24=312, 55/24=2.29->2*24=48
    core.handlePointerUp(pointer(handle, 310, 55));
    expect(core.toJSON().edges[0].points[0]).toEqual({ x: 312, y: 48 });
  });

  it('double-click on a segment of a waypoint edge inserts a point; plain dblclick keeps the label editor', () => {
    const core = makeCore();
    canvasRect(core);
    const { a, b } = twoNodes(core);
    const withPoints = core.addEdge({
      id: 'wp',
      from: { nodeId: 'a', port: 'right' },
      to: { nodeId: 'b', port: 'left' },
      points: [{ x: 300, y: 100 }],
    });
    const hit = core.element.querySelector('[data-edge-id="wp"] .vd-flowchart-edge-hit')!;
    core.handleDoubleClick({
      target: hit,
      clientX: 350,
      clientY: 100,
      preventDefault() {},
      stopPropagation() {},
    } as unknown as MouseEvent);
    expect(core.toJSON().edges[0].points).toHaveLength(2);
    expect(core.toJSON().edges[0].points.some((p: { x: number; y: number }) => p.x === 350 && p.y === 100)).toBe(true);

    // A fresh edge without points keeps the 1.6.1 label editor on dblclick.
    const plain = core.addEdge({ id: 'plain', from: { nodeId: 'a', port: 'bottom' }, to: { nodeId: 'b', port: 'top' } });
    void plain;
    const plainHit = core.element.querySelector('[data-edge-id="plain"] .vd-flowchart-edge-hit')!;
    core.handleDoubleClick({
      target: plainHit,
      clientX: 100,
      clientY: 150,
      preventDefault() {},
      stopPropagation() {},
    } as unknown as MouseEvent);
    expect(core.textEditor?.edgeId).toBe('plain');
    void withPoints;
  });

  it('Alt-drag on a handle deletes the point', () => {
    const core = makeCore();
    canvasRect(core);
    const { a, b } = twoNodes(core);
    const edge = core.addEdge({
      from: { nodeId: 'a', port: 'right' },
      to: { nodeId: 'b', port: 'left' },
      points: [
        { x: 300, y: 40 },
        { x: 400, y: 120 },
      ],
    });
    core.selectEdge(edge.id);
    const handle = core.element.querySelector('.vd-flowchart-waypoint[data-waypoint="1"]')!;
    core.handlePointerDown(pointer(handle, 400, 120, { altKey: true }));
    expect(core.toJSON().edges[0].points).toEqual([{ x: 300, y: 40 }]);
    expect(core.interaction).toBeNull();
    void edge;
  });
});
