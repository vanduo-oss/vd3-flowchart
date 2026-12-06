// @vitest-environment jsdom

// Containers / swimlanes via node.parentId: lane rendering (background rect +
// header), auto-grow to the children bbox + padding, collapse hides children,
// lock clamps child drags, dragging the parent moves the children, and the
// 'lane' layout mode stacks containers vertically.

import { afterEach, describe, expect, it } from 'vitest';

import { VdFlowchart as VdFlowchartCore } from '../../src/core.js';
import { CONTAINER_PADDING } from '../../src/core/model.js';

// CONTAINER_PADDING is { left, top, right, bottom } — the spec uses the named
// fields so the expectations stay correct if the padding values change.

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

function canvasRect(core: AnyCore) {
  core.canvasEl.getBoundingClientRect = () =>
    ({ x: 0, y: 0, left: 0, top: 0, right: 800, bottom: 560, width: 800, height: 560 }) as DOMRect;
}

afterEach(() => {
  while (cores.length) cores.pop().destroy();
  document.body.replaceChildren();
});

function laneDoc() {
  return {
    nodes: [
      {
        id: 'lane',
        type: 'rect',
        x: 0,
        y: 0,
        width: 400,
        height: 200,
        text: 'Lane A',
        data: { container: true },
      },
      {
        id: 'kid',
        type: 'rounded-rect',
        x: 60,
        y: 80,
        width: 160,
        height: 80,
        text: 'Kid',
        parentId: 'lane',
      },
    ],
    edges: [],
  };
}

describe('containers — rendering and auto-grow', () => {
  it('renders a parentId parent as a lane behind its children with a header', () => {
    const core = makeCore();
    core.load(laneDoc());
    const laneEl = core.element.querySelector('.vd-flowchart-node[data-node-id="lane"]')!;
    expect(laneEl.classList.contains('is-container')).toBe(true);
    const header = laneEl.querySelector('.vd-flowchart-container-header');
    expect(header?.textContent).toBe('Lane A');
    // Containers render before non-containers in the nodes layer.
    const order = [
      ...core.element.querySelectorAll('.vd-flowchart-nodes > .vd-flowchart-node'),
    ].map((el: Element) => el.getAttribute('data-node-id'));
    expect(order).toEqual(['lane', 'kid']);
  });

  it('auto-grows the parent to the children bbox + padding', () => {
    const core = makeCore();
    core.load(laneDoc());
    const lane = core.findNode('lane');
    // children bbox: x 60..220, y 80..160 -> lane = 60-16, 80-40, w 160+32, h 80+56
    expect(lane.x).toBe(60 - CONTAINER_PADDING.left);
    expect(lane.y).toBe(80 - CONTAINER_PADDING.top);
    expect(lane.width).toBe(160 + CONTAINER_PADDING.left + CONTAINER_PADDING.right);
    expect(lane.height).toBe(80 + CONTAINER_PADDING.top + CONTAINER_PADDING.bottom);
    expect(core.toJSON().nodes[0]).toMatchObject({
      x: 44,
      y: 40,
      width: 192,
      height: 136,
    });
  });

  it('moving a child beyond the parent edge grows the parent (unlocked)', () => {
    const core = makeCore();
    canvasRect(core);
    core.load(laneDoc());
    const kidEl = core.element.querySelector(
      '.vd-flowchart-node[data-node-id="kid"] .vd-flowchart-node-shape',
    )!;
    core.handlePointerDown(pointer(kidEl, 140, 120));
    core.handlePointerMove(pointer(kidEl, 640, 420)); // move kid far right/down
    core.handlePointerUp(pointer(kidEl, 640, 420));
    const kid = core.findNode('kid');
    const lane = core.findNode('lane');
    expect(kid.x).toBeGreaterThan(400);
    // Parent grew to contain the child + padding.
    expect(lane.x + lane.width).toBeGreaterThanOrEqual(kid.x + kid.width);
    expect(lane.y + lane.height).toBeGreaterThanOrEqual(kid.y + kid.height);
    expect(lane.x).toBeLessThanOrEqual(kid.x);
  });

  it('a locked parent clamps the child drag inside its bounds', () => {
    const core = makeCore();
    canvasRect(core);
    core.load(laneDoc());
    core.setNodeLocked('lane', true);
    const laneBefore = { ...core.findNode('lane') };
    const kidEl = core.element.querySelector(
      '.vd-flowchart-node[data-node-id="kid"] .vd-flowchart-node-shape',
    )!;
    core.handlePointerDown(pointer(kidEl, 140, 120));
    core.handlePointerMove(pointer(kidEl, 5000, 5000));
    core.handlePointerUp(pointer(kidEl, 5000, 5000));
    const kid = core.findNode('kid');
    const lane = core.findNode('lane');
    expect(kid.x).toBeLessThanOrEqual(lane.x + lane.width - kid.width);
    expect(kid.y).toBeLessThanOrEqual(lane.y + lane.height - kid.height);
    expect(kid.x).toBeGreaterThanOrEqual(lane.x);
    // Locked lane does not auto-grow.
    expect(lane.width).toBe(laneBefore.width);
  });

  it('dragging the parent moves the children with it', () => {
    const core = makeCore();
    canvasRect(core);
    core.load(laneDoc());
    const kidBefore = { ...core.findNode('kid') };
    const laneShape = core.element.querySelector(
      '.vd-flowchart-node[data-node-id="lane"] .vd-flowchart-node-shape',
    )!;
    core.handlePointerDown(pointer(laneShape, 100, 60));
    expect(core.interaction?.kind).toBe('drag-node');
    expect(core.interaction.nodeIds).toContain('kid');
    core.handlePointerMove(pointer(laneShape, 200, 160));
    core.handlePointerUp(pointer(laneShape, 200, 160));
    const kid = core.findNode('kid');
    expect(kid.x - kidBefore.x).toBe(100);
    expect(kid.y - kidBefore.y).toBe(100);
  });
});

describe('containers — collapse and lock semantics', () => {
  it('collapsing a container hides its parentId children', () => {
    const core = makeCore();
    core.load(laneDoc());
    expect(core.isNodeHidden('kid')).toBe(false);
    expect(core.setCollapsed('lane', true)).toBe(true);
    expect(core.isNodeHidden('kid')).toBe(true);
    expect(core.element.querySelector('.vd-flowchart-node[data-node-id="kid"]')).toBeNull();
    // The collapse toggle shows the +N badge.
    const toggle = core.element.querySelector('[data-collapse-toggle="lane"]');
    expect(toggle).not.toBeNull();
    expect(toggle!.textContent).toContain('+1');
    expect(core.setCollapsed('lane', false)).toBe(true);
    expect(core.isNodeHidden('kid')).toBe(false);
  });

  it('a locked container is not itself draggable and keeps its rect (children clamp instead)', () => {
    const core = makeCore();
    canvasRect(core);
    core.load(laneDoc());
    core.setNodeLocked('lane', true);
    const laneBefore = { ...core.findNode('lane') };
    const laneShape = core.element.querySelector(
      '.vd-flowchart-node[data-node-id="lane"] .vd-flowchart-node-shape',
    )!;
    core.handlePointerDown(pointer(laneShape, 100, 60));
    // The locked lane is filtered out of the drag set.
    expect(core.interaction?.nodeIds ?? []).not.toContain('lane');
    core.handlePointerMove(pointer(laneShape, 5000, 5000));
    core.handlePointerUp(pointer(laneShape, 5000, 5000));
    const lane = core.findNode('lane');
    // Locked containers do not auto-grow: the rect is fixed.
    expect(lane.width).toBe(laneBefore.width);
    expect(lane.height).toBe(laneBefore.height);
    expect(lane.x).toBe(laneBefore.x);
    expect(lane.y).toBe(laneBefore.y);
    // The child that joined the drag stayed clamped inside the fixed parent.
    const kid = core.findNode('kid');
    expect(kid.x).toBeLessThanOrEqual(lane.x + lane.width - kid.width);
    expect(kid.y).toBeLessThanOrEqual(lane.y + lane.height - kid.height);
  });
});

describe('containers — lane layout mode', () => {
  it("layout('lane') stacks containers vertically and places children inside", () => {
    const core = makeCore();
    core.load({
      nodes: [
        {
          id: 'lane1',
          type: 'rect',
          x: 0,
          y: 0,
          width: 10,
          height: 10,
          text: 'L1',
          data: { container: true },
        },
        {
          id: 'lane2',
          type: 'rect',
          x: 0,
          y: 0,
          width: 10,
          height: 10,
          text: 'L2',
          data: { container: true },
        },
        { id: 'c1', type: 'rect', x: 0, y: 0, width: 100, height: 60, parentId: 'lane1' },
        { id: 'c2', type: 'rect', x: 0, y: 0, width: 100, height: 60, parentId: 'lane2' },
        { id: 'solo', type: 'rect', x: 0, y: 0, width: 100, height: 60 },
      ],
      edges: [],
    });
    core.layout('lane');
    expect(core.layoutMode).toBe('lane');
    const y1 = core.findNode('lane1').y;
    const y2 = core.findNode('lane2').y;
    expect(y2).toBeGreaterThan(y1);
    // Children are positioned (and the containers auto-grow around them).
    const c1 = core.findNode('c1');
    const lane1 = core.findNode('lane1');
    expect(lane1.y).toBeLessThanOrEqual(c1.y);
    expect(lane1.x).toBeLessThanOrEqual(c1.x);
    void y1;
  });
});
