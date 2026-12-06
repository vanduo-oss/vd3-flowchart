// @vitest-environment jsdom

// v2 performance unit specs: render-only viewport culling (spatial index +
// CULL_PADDING + edge bbox test), rAF-batched scheduleRender with the jsdom/SSR
// sync fallback, mutation-epoch-cached getHiddenNodeIds, incremental
// edge/node/preview updates, exportSvg({ scope }) additivity, and the
// layoutAsync sync fallback (worker equality itself is covered in e2e).

import { afterEach, describe, expect, it } from 'vitest';

import { VdFlowchart as VdFlowchartCore } from '../../src/core.js';
import { computeLayout } from '../../src/layout.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyCore = any;

const cores: AnyCore[] = [];

function makeCore(options: Record<string, unknown> = {}, data?: unknown): AnyCore {
  const element = document.createElement('div');
  document.body.appendChild(element);
  const core = new VdFlowchartCore({ element, data, ...options }) as AnyCore;
  cores.push(core);
  return core;
}

function stubCanvas(core: AnyCore, width = 800, height = 600) {
  Object.defineProperty(core.canvasEl, 'clientWidth', { configurable: true, value: width });
  Object.defineProperty(core.canvasEl, 'clientHeight', { configurable: true, value: height });
}

function canvasRect(core: AnyCore, width = 800, height = 560) {
  core.canvasEl.getBoundingClientRect = () =>
    ({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: width,
      bottom: height,
      width,
      height,
      toJSON() {
        return {};
      },
    }) as DOMRect;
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

function countRenders(core: AnyCore) {
  const counter = { renders: 0 };
  const original = core.renderScene.bind(core);
  core.renderScene = () => {
    counter.renders += 1;
    original();
  };
  return counter;
}

const SPREAD_DOC = {
  viewport: { x: 0, y: 0, scale: 1 },
  nodes: [
    { id: 'a', type: 'rect', x: 0, y: 0, width: 100, height: 50, text: 'A' },
    { id: 'b', type: 'rect', x: 5000, y: 5000, width: 100, height: 50, text: 'B' },
    { id: 'c', type: 'rect', x: 2000, y: 300, width: 100, height: 50, text: 'C' },
    { id: 'd', type: 'rect', x: -3000, y: 200, width: 100, height: 50, text: 'D' },
    { id: 'e', type: 'rect', x: 3000, y: 400, width: 100, height: 50, text: 'E' },
  ],
  edges: [
    { id: 'ab', from: { nodeId: 'a', port: 'right' }, to: { nodeId: 'b', port: 'left' } },
    { id: 'bc', from: { nodeId: 'b', port: 'top' }, to: { nodeId: 'c', port: 'bottom' } },
    { id: 'de', from: { nodeId: 'd', port: 'right' }, to: { nodeId: 'e', port: 'left' } },
  ],
};

afterEach(() => {
  while (cores.length) cores.pop().destroy();
  document.body.replaceChildren();
});

describe('viewport culling is render-only', () => {
  it('renders only viewport-intersecting nodes/edges; toJSON, outline, minimap, keyboard stay full-graph', () => {
    const core = makeCore({}, SPREAD_DOC);
    stubCanvas(core);
    core.render();
    const svg = core.svg;
    // Viewport rect at scale 1 on an 800x600 canvas: [-64..864] x [-64..664].
    expect(svg.querySelector('[data-node-id="a"]')).toBeTruthy();
    expect(svg.querySelector('[data-node-id="b"]')).toBeNull();
    expect(svg.querySelector('[data-node-id="c"]')).toBeNull();
    expect(svg.querySelector('[data-node-id="d"]')).toBeNull();
    expect(svg.querySelector('[data-node-id="e"]')).toBeNull();
    // Edge with a visible endpoint renders; edge fully outside is culled;
    // edge crossing the viewport with both endpoints off-screen still renders.
    expect(svg.querySelector('[data-edge-id="ab"]')).toBeTruthy();
    expect(svg.querySelector('[data-edge-id="bc"]')).toBeNull();
    expect(svg.querySelector('[data-edge-id="de"]')).toBeTruthy();

    // Model, outline, minimap, and keyboard navigation cover the full graph.
    expect(core.toJSON().nodes).toHaveLength(5);
    expect(core.getVisibleNodes().map((node: { id: string }) => node.id)).toHaveLength(5);
    core.graphOutline.open = true;
    core.renderGraphOutline();
    expect(core.graphList.querySelectorAll('li')).toHaveLength(5);
    core.drawMinimap();
    expect(core.minimapSvg.querySelectorAll('.vd-flowchart-minimap-node')).toHaveLength(5);

    // Selecting an off-screen node still works (outline/keyboard path).
    core.selectNode('b');
    expect(core.selection).toEqual({ kind: 'node', id: 'b' });
    expect(core.isNodeSelected('b')).toBe(true);
    expect(svg.querySelector('[data-node-id="b"]')).toBeNull();
  });

  it('keeps marker defs for culled edges', () => {
    const core = makeCore(
      {},
      {
        viewport: { x: 0, y: 0, scale: 1 },
        nodes: [
          { id: 'x', type: 'rect', x: 5000, y: 5000, width: 100, height: 50 },
          { id: 'y', type: 'rect', x: 6000, y: 5000, width: 100, height: 50 },
        ],
        edges: [
          { id: 'xy', from: { nodeId: 'x', port: 'right' }, to: { nodeId: 'y', port: 'left' } },
        ],
      },
    );
    stubCanvas(core);
    core.render();
    expect(core.svg.querySelector('[data-edge-id="xy"]')).toBeNull();
    expect(core.svg.querySelector('marker')).toBeTruthy();
  });

  it('re-culls on viewport change (re-entering the viewport re-renders) and on structural change', () => {
    const core = makeCore({}, SPREAD_DOC);
    stubCanvas(core);
    core.render();
    const svg = core.svg;
    expect(svg.querySelector('[data-node-id="b"]')).toBeNull();

    // Pan so node b (5000,5000,100x50) is centred in the 800x600 canvas.
    core.setViewport({ x: 400 - 5050, y: 300 - 5050, scale: 1 });
    expect(svg.querySelector('[data-node-id="b"]')).toBeTruthy();
    expect(svg.querySelector('[data-node-id="a"]')).toBeNull();

    // Structural change re-culls: a new far node stays out, a near one renders.
    core.addNode({ id: 'far', type: 'rect', x: 9000, y: 9000, width: 100, height: 50 });
    expect(svg.querySelector('[data-node-id="far"]')).toBeNull();
    core.setViewport({ x: 0, y: 0, scale: 1 });
    core.addNode({ id: 'near', type: 'rect', x: 10, y: 10, width: 100, height: 50 });
    expect(svg.querySelector('[data-node-id="near"]')).toBeTruthy();
    expect(svg.querySelector('[data-node-id="far"]')).toBeNull();
  });

  it('is disabled when the canvas is not measurable (jsdom/SSR default)', () => {
    const core = makeCore(
      {},
      {
        viewport: { x: 0, y: 0, scale: 1 },
        nodes: [
          { id: 'a', type: 'rect', x: 0, y: 0, width: 100, height: 50 },
          { id: 'b', type: 'rect', x: 9000, y: 9000, width: 100, height: 50 },
        ],
        edges: [],
      },
    );
    expect(core.canvasEl.clientWidth).toBe(0);
    expect(core.svg.querySelector('[data-node-id="b"]')).toBeTruthy();
    expect(core.lastCulledCount).toBe(0);
  });

  it('exportSvg defaults to the full graph and supports scope: "viewport"', () => {
    const core = makeCore({}, SPREAD_DOC);
    stubCanvas(core);
    core.render();
    expect(core.svg.querySelector('[data-node-id="b"]')).toBeNull();

    const all = core.exportSvg();
    expect(all).toContain('data-node-id="a"');
    expect(all).toContain('data-node-id="b"');
    expect(all).toContain('data-edge-id="bc"');

    // Pan to node b: viewport-scoped export contains b (and the crossing edge
    // parts), not a; the default scope still exports everything.
    core.setViewport({ x: 400 - 5050, y: 300 - 5050, scale: 1 });
    const viewportOnly = core.exportSvg({ scope: 'viewport' });
    expect(viewportOnly).toContain('data-node-id="b"');
    expect(viewportOnly).not.toContain('data-node-id="a"');
    const allAgain = core.exportSvg();
    expect(allAgain).toContain('data-node-id="a"');
    expect(allAgain).toContain('data-node-id="b"');
    // The live DOM is untouched by exporting.
    expect(core.svg.querySelector('[data-node-id="b"]')).toBeTruthy();
    expect(core.svg.querySelector('[data-node-id="a"]')).toBeNull();
  });
});

describe('rAF-batched rendering with sync fallback', () => {
  it('coalesces ten rapid nudges into one scheduled render, flushed once', () => {
    const core = makeCore(
      {},
      { nodes: [{ id: 'a', type: 'rect', x: 0, y: 0, width: 100, height: 50 }] },
    );
    const callbacks: Array<() => void> = [];
    core.renderScheduler = (callback: () => void) => {
      callbacks.push(callback);
      return callbacks.length;
    };
    const counter = countRenders(core);
    for (let index = 0; index < 10; index += 1) core.nudgeNode('a', 'right', 8);
    expect(counter.renders).toBe(0); // nothing rendered synchronously
    expect(callbacks).toHaveLength(1); // exactly one frame booked
    core.flushRender();
    expect(counter.renders).toBe(1);
    core.nudgeNode('a', 'right', 8);
    expect(callbacks).toHaveLength(2);
    core.flushRender();
    expect(counter.renders).toBe(2);
    // The model still moved every step (batching is render-only).
    expect(core.findNode('a').x).toBe(88);
  });

  it('renders synchronously when no frame scheduler exists (jsdom / no rAF)', () => {
    const core = makeCore(
      {},
      { nodes: [{ id: 'a', type: 'rect', x: 0, y: 0, width: 100, height: 50 }] },
    );
    // jsdom's userAgent marks it as non-browser, so the scheduler is null.
    expect(core.renderScheduler).toBeNull();
    const counter = countRenders(core);
    core.nudgeNode('a', 'right', 8);
    expect(counter.renders).toBe(1); // immediate, like 1.6.1
    core.scheduleRender();
    expect(counter.renders).toBe(2); // scheduleRender falls back to sync
    core.flushRender(); // no-op with nothing queued
    expect(counter.renders).toBe(2);
  });

  it('getHiddenNodeIds is cached per mutation epoch', () => {
    const core = makeCore(
      {},
      {
        nodes: [
          { id: 'a', type: 'rect', x: 0, y: 0, width: 100, height: 50 },
          { id: 'b', type: 'rect', x: 300, y: 0, width: 100, height: 50 },
        ],
        edges: [
          { id: 'ab', from: { nodeId: 'a', port: 'right' }, to: { nodeId: 'b', port: 'left' } },
        ],
      },
    );
    const first = core.getHiddenNodeIds();
    expect(core.getHiddenNodeIds()).toBe(first); // same cached instance
    expect(first.size).toBe(0);
    core.setCollapsed('a', true);
    const second = core.getHiddenNodeIds();
    expect(second).not.toBe(first);
    expect(second.has('b')).toBe(true);
    expect(core.getHiddenNodeIds()).toBe(second);
    core.setCollapsed('a', false);
    expect(core.getHiddenNodeIds().size).toBe(0);
  });
});

describe('incremental frame updates', () => {
  it('waypoint drag replaces only the edge element in place', () => {
    const core = makeCore(
      {},
      {
        viewport: { x: 0, y: 0, scale: 1 },
        nodes: [
          { id: 'a', type: 'rect', x: 0, y: 0, width: 180, height: 96, text: 'A' },
          { id: 'b', type: 'rect', x: 500, y: 200, width: 180, height: 96, text: 'B' },
        ],
        edges: [
          {
            id: 'e',
            from: { nodeId: 'a', port: 'right' },
            to: { nodeId: 'b', port: 'left' },
            points: [{ x: 300, y: 40 }],
          },
        ],
      },
    );
    canvasRect(core);
    core.selectEdge('e');
    const handle = core.element.querySelector('.vd-flowchart-waypoint') as Element;
    const dBefore = core.element.querySelector('.vd-flowchart-edge-path')!.getAttribute('d');
    core.handlePointerDown(pointer(handle, 300, 40));
    expect(core.interaction?.kind).toBe('drag-waypoint');
    // Capture references after the pointerdown's own select+render.
    const nodeElA = core.nodeElements.get('a');
    const edgeElBefore = core.edgeElements.get('e');
    core.handlePointerMove(pointer(handle, 400, 140));
    expect(core.nodeElements.get('a')).toBe(nodeElA); // node element untouched
    expect(core.edgeElements.get('e')).not.toBe(edgeElBefore); // edge replaced in place
    const dAfter = core.element.querySelector('.vd-flowchart-edge-path')!.getAttribute('d')!;
    expect(dAfter).not.toBe(dBefore);
    expect(dAfter).toContain('400 140');
    core.handlePointerUp(pointer(handle, 400, 140));
    expect(core.toJSON().edges[0].points[0]).toEqual({ x: 400, y: 140 });
  });

  it('resize drag replaces only the node element and its incident edges', () => {
    const core = makeCore(
      {},
      {
        viewport: { x: 0, y: 0, scale: 1 },
        nodes: [
          { id: 'a', type: 'rect', x: 0, y: 0, width: 180, height: 96, text: 'A' },
          { id: 'b', type: 'rect', x: 400, y: 0, width: 180, height: 96, text: 'B' },
        ],
        edges: [
          { id: 'ab', from: { nodeId: 'a', port: 'right' }, to: { nodeId: 'b', port: 'left' } },
        ],
      },
    );
    canvasRect(core);
    core.selectNode('a');
    const handle = core.element.querySelector('[data-resize-handle="se"]') as Element;
    core.handlePointerDown(pointer(handle, 180, 96));
    expect(core.interaction?.kind).toBe('resize-node');
    const nodeElBefore = core.nodeElements.get('a');
    const edgeElBefore = core.edgeElements.get('ab');
    core.handlePointerMove(pointer(handle, 260, 160));
    expect(core.findNode('a').width).toBe(260);
    expect(core.findNode('a').height).toBe(160);
    expect(core.nodeElements.get('a')).not.toBe(nodeElBefore);
    expect(core.edgeElements.get('ab')).not.toBe(edgeElBefore);
    core.handlePointerUp(pointer(handle, 260, 160));
    expect(core.toJSON().nodes[0].width).toBe(260);
  });

  it('connect drag moves only the preview edge', () => {
    const core = makeCore(
      {},
      {
        viewport: { x: 0, y: 0, scale: 1 },
        nodes: [
          { id: 'a', type: 'rect', x: 0, y: 0, width: 180, height: 96, text: 'A' },
          { id: 'b', type: 'rect', x: 500, y: 0, width: 180, height: 96, text: 'B' },
        ],
        edges: [],
      },
    );
    canvasRect(core);
    core.selectNode('a');
    const port = core.element.querySelector('[data-node-id="a"][data-port="right"]') as Element;
    core.handlePointerDown(pointer(port, 180, 48));
    expect(core.interaction?.kind).toBe('connect');
    const nodeElA = core.nodeElements.get('a');
    core.handlePointerMove(pointer(port, 320, 120));
    const preview = core.previewLayer.querySelector('.vd-flowchart-preview-path');
    expect(preview).toBeTruthy();
    expect(core.nodeElements.get('a')).toBe(nodeElA); // scene untouched mid-drag
    core.handlePointerUp(pointer(port, 320, 120));
    expect(core.interaction).toBeNull();
  });
});

describe('worker layout (layoutInWorker + layoutAsync)', () => {
  it('falls back to synchronous layout without Workers and matches computeLayout', async () => {
    const doc = {
      viewport: { x: 0, y: 0, scale: 1 },
      nodes: [
        { id: 'a', type: 'rect', x: 0, y: 0, width: 180, height: 96, text: 'A' },
        { id: 'b', type: 'rect', x: 400, y: 0, width: 180, height: 96, text: 'B' },
        { id: 'c', type: 'rect', x: 800, y: 0, width: 180, height: 96, text: 'C' },
        { id: 'd', type: 'rect', x: 1200, y: 0, width: 180, height: 96, text: 'D' },
      ],
      edges: [
        { id: 'ab', from: { nodeId: 'a', port: 'right' }, to: { nodeId: 'b', port: 'left' } },
        { id: 'bc', from: { nodeId: 'b', port: 'right' }, to: { nodeId: 'c', port: 'left' } },
        { id: 'cd', from: { nodeId: 'c', port: 'right' }, to: { nodeId: 'd', port: 'left' } },
      ],
    };
    const core = makeCore({ layoutInWorker: true }, doc);
    expect(typeof Worker).toBe('undefined'); // jsdom has no Worker
    const before = core.toJSON();
    const result = await core.layoutAsync('grid');
    expect(result).toBe(core);
    expect(core.layoutWorker).toBeNull(); // sync fallback, no worker created
    const expected = computeLayout(before, 'grid');
    for (const node of core.documentData.nodes) {
      const position = expected.get(node.id)!;
      expect(node.x).toBe(position.x);
      expect(node.y).toBe(position.y);
    }
  });

  it('accepts an explicit worker URL string and keeps sync layout() as default', async () => {
    const core = makeCore(
      { layoutInWorker: '/dist/layout-worker.js' },
      {
        nodes: [{ id: 'a', type: 'rect', x: 0, y: 0, width: 180, height: 96 }],
        edges: [],
      },
    );
    expect(core.layoutInWorker).toBe('/dist/layout-worker.js');
    expect(core.layoutWorkerUrl).toBe('/dist/layout-worker.js');
    expect(core.getLayoutWorker()).toBeNull(); // no Worker constructor in jsdom
    const before = JSON.stringify(core.toJSON().nodes);
    core.layout('grid');
    expect(typeof core.layout).toBe('function');
    await core.layoutAsync('grid');
    expect(JSON.stringify(core.toJSON().nodes)).toBe(before); // single node: grid keeps it
  });
});
