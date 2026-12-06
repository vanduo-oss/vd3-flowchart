// @vitest-environment jsdom

// Ports v2: node-type port lists with label/maxConnections, per-node
// node.ports override, multiplicity enforced in addEdge/updateEdge (rejected
// with a `connect` error payload), labeled port rendering. The default
// four-side-port behavior is unchanged (pinned by handles.spec.ts).

import { afterEach, describe, expect, it } from 'vitest';

import { VdFlowchart as VdFlowchartCore, registerNodeType } from '../../src/core.js';
import { getNodePorts, getPortEntry } from '../../src/core/model.js';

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

registerNodeType({
  type: 'v2-device',
  label: 'Device',
  defaultSize: { width: 180, height: 120, text: 'Device' },
  shape: (node: { width: number; height: number }) => ({
    tag: 'rect',
    attrs: { x: 0, y: 0, width: node.width, height: node.height, rx: 10 },
  }),
  ports: [
    { id: 'in-1', side: 'left', label: 'In 1', maxConnections: 1 },
    { id: 'in-2', side: 'left', label: 'In 2' },
    { id: 'out', side: 'right', label: 'Out', maxConnections: 2 },
    { id: 'top', side: 'top' },
  ],
});

describe('ports v2 — type port lists and node.ports override', () => {
  it('a type port list drives the rendered handles and getNodePorts', () => {
    const core = makeCore();
    const node = core.addNode({ type: 'v2-device', x: 0, y: 0 });
    core.selectNode(node.id);
    const ports = [...core.element.querySelectorAll('.vd-flowchart-port-group')].map((el: Element) =>
      el.getAttribute('data-port'),
    );
    expect(ports.sort()).toEqual(['in-1', 'in-2', 'out', 'top']);
    // Labeled ports render a label next to the handle.
    const labels = [...core.element.querySelectorAll('.vd-flowchart-port-label')].map(
      (el: Element) => el.textContent,
    );
    expect(labels).toEqual(expect.arrayContaining(['In 1', 'In 2', 'Out']));
    expect(getNodePorts(core.findNode(node.id)).map((p: { id: string }) => p.id)).toEqual([
      'in-1',
      'in-2',
      'out',
      'top',
    ]);
    const entry = getPortEntry(core.findNode(node.id), 'in-1');
    expect(entry).toMatchObject({ id: 'in-1', side: 'left', label: 'In 1', maxConnections: 1 });
  });

  it('node.ports overrides the type list per instance and serializes', () => {
    const core = makeCore();
    const node = core.addNode({
      type: 'v2-device',
      x: 0,
      y: 0,
      ports: [
        { id: 'only', side: 'bottom', label: 'Only', maxConnections: 1 },
      ],
    });
    core.selectNode(node.id);
    const ports = [...core.element.querySelectorAll('.vd-flowchart-port-group')].map((el: Element) =>
      el.getAttribute('data-port'),
    );
    expect(ports).toEqual(['only']);
    expect(core.toJSON().nodes[0].ports).toEqual([
      { id: 'only', side: 'bottom', label: 'Only', maxConnections: 1 },
    ]);
    // Default nodes still expose the four side ports.
    expect(getNodePorts({ type: 'rect' }).map((p: { id: string }) => p.id)).toEqual([
      'top',
      'right',
      'bottom',
      'left',
    ]);
  });

  it('edges can target a named port and it survives serialization', () => {
    const core = makeCore();
    const a = core.addNode({ id: 'a', type: 'rect', x: 0, y: 0 });
    const dev = core.addNode({ id: 'dev', type: 'v2-device', x: 400, y: 0 });
    const edge = core.addEdge({ from: { nodeId: 'a', port: 'right' }, to: { nodeId: 'dev', port: 'in-2' } });
    expect(edge).not.toBeNull();
    expect(edge.to).toEqual({ nodeId: 'dev', port: 'in-2' });
    expect(core.toJSON().edges[0].to.port).toBe('in-2');
    // The edge anchors at the left side (in-2's side).
    const path = core.element.querySelector('.vd-flowchart-edge-path')!;
    expect(path.getAttribute('d')).toContain('M');
  });
});

describe('ports v2 — multiplicity enforcement', () => {
  it('a full port rejects a second edge and the connect event carries an error', () => {
    const core = makeCore();
    const a = core.addNode({ id: 'a', type: 'rect', x: 0, y: 0 });
    const b = core.addNode({ id: 'b', type: 'rect', x: 0, y: 200 });
    const dev = core.addNode({ id: 'dev', type: 'v2-device', x: 400, y: 100 });
    const connects: unknown[] = [];
    core.on('connect', (p: unknown) => connects.push(p));

    const first = core.addEdge({ from: { nodeId: 'a', port: 'right' }, to: { nodeId: 'dev', port: 'in-1' } });
    expect(first).not.toBeNull();
    expect(connects).toHaveLength(1);
    expect(connects[0]).toMatchObject({ edge: expect.objectContaining({ id: first.id }) });

    // Second edge onto in-1 (maxConnections: 1) is rejected with an error payload.
    const second = core.addEdge({ from: { nodeId: 'b', port: 'right' }, to: { nodeId: 'dev', port: 'in-1' } });
    expect(second).toBeNull();
    expect(core.documentData.edges).toHaveLength(1);
    expect(connects).toHaveLength(2);
    expect(connects[1]).toMatchObject({
      error: 'port-full',
      edge: null,
      nodeId: 'dev',
      port: 'in-1',
      maxConnections: 1,
    });

    // A different port (in-2, unlimited) still accepts.
    const third = core.addEdge({ from: { nodeId: 'b', port: 'right' }, to: { nodeId: 'dev', port: 'in-2' } });
    expect(third).not.toBeNull();
  });

  it('updateEdge enforces multiplicity when moving an endpoint onto a full port', () => {
    const core = makeCore();
    const a = core.addNode({ id: 'a', type: 'rect', x: 0, y: 0 });
    const b = core.addNode({ id: 'b', type: 'rect', x: 0, y: 200 });
    const dev = core.addNode({ id: 'dev', type: 'v2-device', x: 400, y: 100 });
    core.addEdge({ from: { nodeId: 'a', port: 'right' }, to: { nodeId: 'dev', port: 'in-1' } });
    const edge = core.addEdge({ from: { nodeId: 'b', port: 'right' }, to: { nodeId: 'dev', port: 'in-2' } });
    const connects: unknown[] = [];
    core.on('connect', (p: unknown) => connects.push(p));
    const rejected = core.updateEdge(edge.id, { to: { nodeId: 'dev', port: 'in-1' } });
    expect(rejected).toBeNull();
    expect(core.findEdge(edge.id).to.port).toBe('in-2'); // unchanged
    expect(connects.at(-1)).toMatchObject({ error: 'port-full', port: 'in-1' });
    // Moving to a free port works.
    const ok = core.updateEdge(edge.id, { to: { nodeId: 'dev', port: 'out' } });
    expect(ok.to.port).toBe('out');
  });

  it('node.ports maxConnections is honored per instance', () => {
    const core = makeCore();
    const a = core.addNode({ id: 'a', type: 'rect', x: 0, y: 0 });
    const b = core.addNode({ id: 'b', type: 'rect', x: 0, y: 200 });
    const target = core.addNode({
      id: 't',
      type: 'rect',
      x: 400,
      y: 100,
      ports: [{ id: 'solo', side: 'left', maxConnections: 1 }],
    });
    expect(core.addEdge({ from: a.id, to: { nodeId: 't', port: 'solo' } })).not.toBeNull();
    const connects: unknown[] = [];
    core.on('connect', (p: unknown) => connects.push(p));
    expect(core.addEdge({ from: b.id, to: { nodeId: 't', port: 'solo' } })).toBeNull();
    expect(connects.at(-1)).toMatchObject({ error: 'port-full', port: 'solo' });
    void target;
  });
});

describe('ports v2 — canConnect hook', () => {
  it('addEdge rejects a forbidden pair and emits a connect error', () => {
    const core = makeCore({
      canConnect: (from: { nodeId: string }, to: { nodeId: string }) => !(to.nodeId === 'blocked'),
    });
    const a = core.addNode({ id: 'a', type: 'rect', x: 0, y: 0 });
    const blocked = core.addNode({ id: 'blocked', type: 'rect', x: 300, y: 0 });
    const ok = core.addNode({ id: 'ok', type: 'rect', x: 600, y: 0 });
    const connects: unknown[] = [];
    core.on('connect', (p: unknown) => connects.push(p));
    expect(core.addEdge({ from: a.id, to: blocked.id })).toBeNull();
    expect(connects.at(-1)).toMatchObject({ error: 'forbidden', edge: null });
    expect(core.addEdge({ from: a.id, to: ok.id })).not.toBeNull();
  });

  it('findConnectionTarget skips targets the hook vetoes', () => {
    const core = makeCore({
      canConnect: (_from: unknown, to: { nodeId: string }) => to.nodeId !== 'b',
    });
    core.load({
      nodes: [
        { id: 'a', type: 'rect', x: 0, y: 0, width: 100, height: 60 },
        { id: 'b', type: 'rect', x: 200, y: 0, width: 100, height: 60 },
        { id: 'c', type: 'rect', x: 200, y: 200, width: 100, height: 60 },
      ],
      edges: [],
    });
    const nearB = core.findConnectionTarget(
      { x: 190, y: 30 },
      'a',
      null,
      { x: 100, y: 30 },
      { nodeId: 'a', port: 'right' },
    );
    // b is vetoed; c is the only allowed target in snap range? c is out of range -> null
    expect(nearB === null || nearB.node.id === 'c').toBe(true);
    const nearC = core.findConnectionTarget(
      { x: 250, y: 190 },
      'a',
      null,
      { x: 100, y: 30 },
      { nodeId: 'a', port: 'right' },
    );
    expect(nearC?.node.id).toBe('c');
  });
});
