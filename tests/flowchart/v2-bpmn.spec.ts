// @vitest-environment jsdom

// BPMN subpath (src/bpmn.js): the stencil registers bpmn:* node types via
// registerNodeType (task renders a rounded rect + corner glyph, gateways a
// diamond, events circles, pools containers), and fromBpmnXml/toBpmnXml cover
// the BPMN 2.0 XML subset with pools -> parentId containers. No dependencies.

import { afterEach, describe, expect, it } from 'vitest';

import { VdFlowchart as VdFlowchartCore } from '../../src/core.js';
import {
  BPMN_NODE_TYPES,
  bpmnPlugin,
  fromBpmnXml,
  installBpmn,
  toBpmnXml,
} from '../../src/bpmn.js';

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

const BPMN_XML = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="d1">
  <collaboration id="collab-1">
    <participant id="pool-1" name="Order desk" processRef="process-1" />
  </collaboration>
  <process id="process-1" isExecutable="false">
    <startEvent id="start" name="Order received" />
    <task id="task-1" name="Check stock" />
    <exclusiveGateway id="gw-1" name="In stock?" />
    <userTask id="task-2" name="Pick items" />
    <endEvent id="end" />
    <sequenceFlow id="f1" sourceRef="start" targetRef="task-1" />
    <sequenceFlow id="f2" sourceRef="task-1" targetRef="gw-1" name="checked" />
    <sequenceFlow id="f3" sourceRef="gw-1" targetRef="task-2" name="yes" />
    <sequenceFlow id="f4" sourceRef="task-2" targetRef="end" />
  </process>
</definitions>`;

describe('bpmn subpath — stencil', () => {
  it('installBpmn registers every BPMN type via registerNodeType', () => {
    const registered = installBpmn();
    expect(registered).toEqual(BPMN_NODE_TYPES);
    const core = makeCore();
    const task = core.addNode({ id: 't', type: 'bpmn:task', x: 0, y: 0, text: 'Check' });
    expect(task.type).toBe('bpmn:task');
    const taskEl = core.element.querySelector('g.vd-flowchart-node[data-node-id="t"]')!;
    // Rounded rect shape (the plugin shape element carries the shape class) + corner glyph.
    const shapeEl = taskEl.querySelector('.vd-flowchart-node-shape')!;
    expect(shapeEl.querySelector('rect')!.getAttribute('rx')).toBe('8');
    expect(taskEl.querySelector('.vd-flowchart-bpmn-glyph')).not.toBeNull();
    // Connectable: default four side ports when selected.
    core.selectNode('t');
    expect(taskEl.querySelectorAll('.vd-flowchart-port-group')).toHaveLength(4);
  });

  it('gateways render a diamond with an X / plus glyph; events render circles', () => {
    installBpmn();
    const core = makeCore();
    core.addNode({ id: 'gw', type: 'bpmn:exclusive-gateway', x: 0, y: 0 });
    core.addNode({ id: 'gw2', type: 'bpmn:parallel-gateway', x: 100, y: 0 });
    core.addNode({ id: 'ev', type: 'bpmn:start-event', x: 200, y: 0 });
    core.addNode({ id: 'ev2', type: 'bpmn:end-event', x: 300, y: 0 });
    const gw = core.element.querySelector('g.vd-flowchart-node[data-node-id="gw"]')!;
    expect(gw.querySelector('polygon')).not.toBeNull();
    expect(gw.querySelector('.vd-flowchart-bpmn-glyph')!.getAttribute('d')).toContain('L');
    const gw2 = core.element.querySelector('g.vd-flowchart-node[data-node-id="gw2"]')!;
    expect(gw2.querySelector('.vd-flowchart-bpmn-glyph')!.getAttribute('d')).toContain('H');
    const ev = core.element.querySelector('g.vd-flowchart-node[data-node-id="ev"]')!;
    expect(ev.querySelector('ellipse')).not.toBeNull();
    const ev2 = core.element.querySelector('g.vd-flowchart-node[data-node-id="ev2"]')!;
    expect(ev2.querySelector('ellipse')!.style.strokeWidth).toBe('4px');
  });

  it('bpmnPlugin works through the plugins option', () => {
    const core = makeCore({ plugins: [bpmnPlugin] });
    const node = core.addNode({ id: 'u', type: 'bpmn:user-task', x: 0, y: 0 });
    expect(node.id).toBe('u');
    expect(
      core.element.querySelector('g.vd-flowchart-node[data-node-id="u"] .vd-flowchart-bpmn-glyph'),
    ).not.toBeNull();
  });
});

describe('bpmn subpath — XML subset', () => {
  it('fromBpmnXml maps participants to pools (parentId containers) and flows to edges', () => {
    installBpmn();
    const doc = fromBpmnXml(BPMN_XML);
    const pool = doc.nodes.find((n: { id: string }) => n.id === 'pool-1');
    expect(pool).toMatchObject({ type: 'bpmn:pool', text: 'Order desk' });
    expect(pool.data.container).toBe(true);
    for (const id of ['start', 'task-1', 'gw-1', 'task-2', 'end']) {
      expect(doc.nodes.find((n: { id: string }) => n.id === id).parentId).toBe('pool-1');
    }
    expect(doc.nodes.find((n: { id: string }) => n.id === 'task-1').type).toBe('bpmn:task');
    expect(doc.nodes.find((n: { id: string }) => n.id === 'task-2').type).toBe('bpmn:user-task');
    expect(doc.nodes.find((n: { id: string }) => n.id === 'gw-1').type).toBe(
      'bpmn:exclusive-gateway',
    );
    expect(doc.edges).toHaveLength(4);
    expect(doc.edges.find((e: { id: string }) => e.id === 'f2')).toMatchObject({
      from: { nodeId: 'task-1' },
      to: { nodeId: 'gw-1' },
      label: 'checked',
    });
    // Loads and renders: pool is a container, children inside it.
    const core = makeCore();
    core.load(doc);
    const poolEl = core.element.querySelector('g.vd-flowchart-node[data-node-id="pool-1"]')!;
    expect(poolEl.classList.contains('is-container')).toBe(true);
    expect(core.element.querySelectorAll('g.vd-flowchart-node')).toHaveLength(6);
    expect(core.element.querySelectorAll('.vd-flowchart-edge-path')).toHaveLength(4);
  });

  it('toBpmnXml emits the subset and round-trips through fromBpmnXml', () => {
    installBpmn();
    const core = makeCore();
    core.load(fromBpmnXml(BPMN_XML));
    const xml = toBpmnXml(core.toJSON());
    expect(xml).toContain('<definitions');
    expect(xml).toContain('<participant id="pool-1" name="Order desk" processRef="process-1"');
    expect(xml).toContain('<task id="task-1" name="Check stock" />');
    expect(xml).toContain('<exclusiveGateway id="gw-1" name="In stock?" />');
    expect(xml).toContain('<startEvent id="start" name="Order received" />');
    expect(xml).toContain(
      '<sequenceFlow id="f3" sourceRef="gw-1" targetRef="task-2" name="yes" />',
    );
    const reparsed = fromBpmnXml(xml);
    expect(reparsed.nodes).toHaveLength(6);
    expect(reparsed.edges).toHaveLength(4);
    expect(reparsed.nodes.find((n: { id: string }) => n.id === 'task-2').parentId).toBe('pool-1');
  });

  it('fromBpmnXml throws on malformed XML and on missing process', () => {
    expect(() => fromBpmnXml('<definitions><process')).toThrow(/parse error/i);
    expect(() => fromBpmnXml('<definitions></definitions>')).toThrow(/no <process>/);
  });
});
