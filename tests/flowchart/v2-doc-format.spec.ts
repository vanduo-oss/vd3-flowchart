// @vitest-environment jsdom

// v2 document format 1.4.0 (bumped at the 2.0.0 release): the optional fields
// (node.parentId, node.ports, edge.points) are accepted and written only when
// non-default, so default documents serialize byte-stably with only the
// version field moved from 1.3.0 to 1.4.0. load() accepts 1.1 through 1.4.0.

import { afterEach, describe, expect, it } from 'vitest';

import {
  VdFlowchart as VdFlowchartCore,
  FLOWCHART_DOCUMENT_VERSION,
  FLOWCHART_EDGE_ROUTES,
} from '../../src/core.js';
import extendedFixture from '../fixtures/flowchart-doc-1.3-extended.json';
import fixture14 from '../fixtures/flowchart-doc-1.4.json';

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

describe('v2 doc format — version 1.4.0, fields are additive', () => {
  it('keeps FLOWCHART_DOCUMENT_VERSION at 1.4.0 and toJSON() byte-stable for default docs', () => {
    expect(FLOWCHART_DOCUMENT_VERSION).toBe('1.4.0');
    const core = makeCore();
    const a = core.addNode({ type: 'rect', x: 10, y: 20, text: 'A' });
    const b = core.addNode({ type: 'rect', x: 300, y: 20, text: 'B' });
    core.addEdge({ from: a.id, to: b.id });
    const doc = core.toJSON();
    expect(doc.version).toBe('1.4.0');
    // No new keys appear on plain nodes/edges.
    for (const node of doc.nodes) {
      expect('parentId' in node).toBe(false);
      expect('ports' in node).toBe(false);
    }
    for (const edge of doc.edges) {
      expect('points' in edge).toBe(false);
    }
    // Byte-stable: reloading and re-serializing is identity.
    const reloaded = makeCore();
    reloaded.load(JSON.parse(JSON.stringify(doc)));
    expect(JSON.stringify(reloaded.toJSON())).toBe(JSON.stringify(doc));
  });

  it('round-trips parentId, node.ports and edge.points (rounded 2dp) and writes them only when set', () => {
    const core = makeCore();
    core.load(extendedFixture);
    const doc = core.toJSON();
    expect(doc.version).toBe('1.4.0');

    const lane = doc.nodes.find((n: { id: string }) => n.id === 'lane');
    expect(lane.data).toEqual({ container: true });
    const child = doc.nodes.find((n: { id: string }) => n.id === 'in-lane');
    expect(child.parentId).toBe('lane');
    expect(child.ports).toEqual([
      { id: 'in', side: 'left', label: 'in', maxConnections: 1 },
      { id: 'out', side: 'right', label: 'out' },
    ]);
    const edge = doc.edges[0];
    expect(edge.from).toEqual({ nodeId: 'in-lane', port: 'out' }); // named port kept
    expect(edge.points).toEqual([
      { x: 400, y: 148 },
      { x: 520.5, y: 184.25 },
    ]);
    // Reload is a fixed point.
    const again = makeCore();
    again.load(doc);
    expect(JSON.stringify(again.toJSON())).toBe(JSON.stringify(doc));
  });

  it('loads the versioned 1.4.0 fixture and round-trips it byte-stably', () => {
    expect(fixture14.version).toBe('1.4.0');
    const core = makeCore();
    core.load(fixture14);
    const doc = core.toJSON();
    expect(doc.version).toBe('1.4.0');
    const child = doc.nodes.find((n: { id: string }) => n.id === 'in-lane');
    expect(child.parentId).toBe('lane');
    expect(child.ports).toEqual([
      { id: 'in', side: 'left', label: 'in', maxConnections: 1 },
      { id: 'out', side: 'right', label: 'out' },
    ]);
    expect(doc.edges[0].points).toEqual([
      { x: 400, y: 148 },
      { x: 520.5, y: 184.25 },
    ]);
    const again = makeCore();
    again.load(JSON.parse(JSON.stringify(doc)));
    expect(JSON.stringify(again.toJSON())).toBe(JSON.stringify(doc));
  });

  it('load() accepts every document version from 1.1 through 1.4.0', () => {
    for (const version of ['1.1.0', '1.2.0', '1.3.0', '1.4.0']) {
      const core = makeCore();
      expect(() =>
        core.load({ version, nodes: [{ id: 'n', type: 'rect', x: 0, y: 0 }], edges: [] }),
      ).not.toThrow();
      expect(core.toJSON().version).toBe('1.4.0');
    }
  });

  it('rounds waypoint coordinates to 2 decimals on load', () => {
    const core = makeCore();
    core.load({
      nodes: [
        { id: 'a', x: 0, y: 0 },
        { id: 'b', x: 400, y: 0 },
      ],
      edges: [
        {
          id: 'e',
          from: { nodeId: 'a', port: 'right' },
          to: { nodeId: 'b', port: 'left' },
          points: [{ x: 100.123456, y: 50.987654 }],
        },
      ],
    });
    expect(core.toJSON().edges[0].points).toEqual([{ x: 100.12, y: 50.99 }]);
  });

  it('drops a dangling parentId with a warning instead of failing', () => {
    const core = makeCore();
    core.load({
      nodes: [
        { id: 'a', x: 0, y: 0, parentId: 'ghost' },
        { id: 'b', x: 200, y: 0 },
      ],
      edges: [],
    });
    const node = core.toJSON().nodes.find((n: { id: string }) => n.id === 'a');
    expect('parentId' in node).toBe(false);
    expect(core.loadWarnings.some((w: string) => w.includes('ghost'))).toBe(true);
  });

  it('drops a parentId cycle with a warning', () => {
    const core = makeCore();
    core.load({
      nodes: [
        { id: 'a', x: 0, y: 0, parentId: 'b' },
        { id: 'b', x: 200, y: 0, parentId: 'a' },
      ],
      edges: [],
    });
    const doc = core.toJSON();
    expect(doc.nodes.every((n: { parentId?: string }) => !n.parentId)).toBe(true);
    expect(core.loadWarnings.some((w: string) => w.includes('cycle'))).toBe(true);
  });

  it('updateNode can set and clear parentId and ports', () => {
    const core = makeCore();
    core.addNode({ id: 'lane', type: 'rect', x: 0, y: 0, width: 400, height: 200 });
    core.addNode({ id: 'kid', type: 'rect', x: 20, y: 60 });
    core.updateNode('kid', { parentId: 'lane' });
    expect(core.toJSON().nodes.find((n: { id: string }) => n.id === 'kid').parentId).toBe('lane');
    core.updateNode('kid', { ports: [{ id: 'in', side: 'left', maxConnections: 2 }] });
    expect(core.toJSON().nodes.find((n: { id: string }) => n.id === 'kid').ports).toEqual([
      { id: 'in', side: 'left', maxConnections: 2 },
    ]);
    core.updateNode('kid', { parentId: null, ports: null });
    const kid = core.toJSON().nodes.find((n: { id: string }) => n.id === 'kid');
    expect('parentId' in kid).toBe(false);
    expect('ports' in kid).toBe(false);
  });

  it('updateEdge can set, change and clear edge.points', () => {
    const core = makeCore();
    const a = core.addNode({ id: 'a', x: 0, y: 0 });
    const b = core.addNode({ id: 'b', x: 400, y: 0 });
    const edge = core.addEdge({ from: a.id, to: b.id });
    core.updateEdge(edge.id, { points: [{ x: 100, y: 40 }] });
    expect(core.toJSON().edges[0].points).toEqual([{ x: 100, y: 40 }]);
    core.updateEdge(edge.id, { points: [] });
    expect('points' in core.toJSON().edges[0]).toBe(false);
  });

  it('FLOWCHART_EDGE_ROUTES additionally includes step and bus', () => {
    expect(FLOWCHART_EDGE_ROUTES).toEqual(['curve', 'straight', 'orthogonal', 'step', 'bus']);
  });
});
