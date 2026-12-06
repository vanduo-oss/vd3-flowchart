// @vitest-environment jsdom

// Regression: the ./bpmn subpath must work STANDALONE. Every dist entry
// (root, ./bpmn, ./yjs) is a self-contained esbuild bundle — CJS cannot split
// chunks — so dist/bpmn.js carries its own copy of the node-type registry.
// This spec imports ONLY src/bpmn.js and vitest isolates module graphs per
// test file, which reproduces that standalone-bundle situation: before the
// subpath registered the built-in types itself, fromBpmnXml crashed inside
// normalizeDocument with "Cannot read properties of undefined (reading
// 'width')" because getNodeSpec('rounded-rect') found an empty registry.

import { describe, expect, it, vi } from 'vitest';

import { fromBpmnXml, installBpmn, toBpmnXml } from '../../src/bpmn.js';

const XML = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL">
  <collaboration id="c1"><participant id="pool1" name="Order desk" processRef="p1" /></collaboration>
  <process id="p1">
    <startEvent id="start" name="Order received" />
    <task id="check" name="Check stock" />
    <exclusiveGateway id="gw" name="In stock?" />
    <endEvent id="done" />
    <sequenceFlow id="f1" sourceRef="start" targetRef="check" />
    <sequenceFlow id="f2" sourceRef="check" targetRef="gw" name="checked" />
    <sequenceFlow id="f3" sourceRef="gw" targetRef="done" name="yes" />
  </process>
</definitions>`;

describe('bpmn subpath standalone (own module graph, no root entry import)', () => {
  it('fromBpmnXml normalizes every node with finite default sizes', () => {
    const doc = fromBpmnXml(XML);
    expect(doc.nodes).toHaveLength(5);
    expect(doc.edges).toHaveLength(3);
    for (const node of doc.nodes) {
      expect(Number.isFinite(node.width)).toBe(true);
      expect(Number.isFinite(node.height)).toBe(true);
      expect(node.width).toBeGreaterThan(0);
      expect(node.height).toBeGreaterThan(0);
    }
    // Without installBpmn() the bpmn:* types are unknown to this registry and
    // flatten to the rounded-rect fallback — but nothing may crash.
    expect(doc.nodes.find((node) => node.id === 'check')?.type).toBe('rounded-rect');
  });

  it('installBpmn() from the same subpath lets fromBpmnXml keep bpmn:* types', () => {
    installBpmn();
    const doc = fromBpmnXml(XML);
    expect(doc.nodes.find((node) => node.id === 'check')?.type).toBe('bpmn:task');
    expect(doc.nodes.find((node) => node.id === 'gw')?.type).toBe('bpmn:exclusive-gateway');
    expect(doc.nodes.find((node) => node.id === 'pool1')?.type).toBe('bpmn:pool');
    expect(toBpmnXml(doc)).toContain('<task id="check" name="Check stock" />');
  });

  it('toBpmnXml serializes bpmn:* nodes cleanly even before installBpmn() is called', async () => {
    vi.resetModules();
    const { toBpmnXml: standaloneToBpmnXml } = await import('../../src/bpmn.js');
    const xml = standaloneToBpmnXml({
      version: '1.4.0',
      viewport: { x: 0, y: 0, scale: 1 },
      nodes: [
        { id: 's', type: 'bpmn:start-event', x: 0, y: 0, text: 'Start' },
        { id: 't', type: 'bpmn:task', x: 120, y: 0, text: 'Work' },
        { id: 'e', type: 'bpmn:end-event', x: 320, y: 0, text: 'Done' },
      ],
      edges: [
        { id: 'e1', from: { nodeId: 's', port: 'right' }, to: { nodeId: 't', port: 'left' } },
        { id: 'e2', from: { nodeId: 't', port: 'right' }, to: { nodeId: 'e', port: 'left' } },
      ],
    });
    expect(xml).toContain('<startEvent id="s" name="Start" />');
    expect(xml).toContain('<task id="t" name="Work" />');
    expect(xml).toContain('<endEvent id="e" name="Done" />');
    expect(xml).toContain('<sequenceFlow id="e1" sourceRef="s" targetRef="t" />');
    expect(xml).toContain('<sequenceFlow id="e2" sourceRef="t" targetRef="e" />');
  });
});
