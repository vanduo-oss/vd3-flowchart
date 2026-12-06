// @vitest-environment jsdom

// Plugin API: registerNodeType / registerEdgeRoute / registerLayout /
// registerTool, the `plugins` option (core + Vue prop), middleware
// (beforeChange / afterRender / beforeExport), and the unknown-node-type
// fallback policy. Registries are module-global, so each test uses unique
// type/route/layout/tool names.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';

import {
  VdFlowchart as VdFlowchartCore,
  registerEdgeRoute,
  registerLayout,
  registerNodeType,
  registerTool,
  FLOWCHART_NODE_TYPES,
} from '../../src/core.js';
import { VdFlowchart } from '../../src/index.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyCore = any;

const cores: AnyCore[] = [];
const wrappers: { unmount(): void }[] = [];

function makeCore(options: Record<string, unknown> = {}): AnyCore {
  const element = document.createElement('div');
  document.body.appendChild(element);
  const core = new VdFlowchartCore({ element, ...options }) as AnyCore;
  cores.push(core);
  return core;
}

afterEach(() => {
  while (cores.length) cores.pop().destroy();
  while (wrappers.length) wrappers.pop()!.unmount();
  document.body.replaceChildren();
});

describe('plugin API — built-ins register through the same API', () => {
  it('exposes the 7 built-in node types, 3 routes, 3 layouts, and the arrow tool', () => {
    const core = makeCore();
    const typeOptions = [
      ...core.element.querySelectorAll('.vd-flowchart-palette-btn[data-node-type]'),
    ].map((el: Element) => el.getAttribute('data-node-type'));
    for (const type of FLOWCHART_NODE_TYPES) {
      expect(typeOptions).toContain(type);
    }
    const arrangeOptions = [...core.arrangeSelect.options].map((o: HTMLOptionElement) => o.value);
    expect(arrangeOptions).toEqual(['tree', 'radial', 'grid']);
    expect(core.element.querySelector('[data-tool="arrow"]')).not.toBeNull();
  });
});

describe('plugin API — registerNodeType', () => {
  it('renders a custom node type with its shape and connectable ports', () => {
    registerNodeType({
      type: 'hex-test',
      label: 'Hex test',
      defaultSize: { width: 160, height: 100, text: 'Hex' },
      shape: (node: { width: number; height: number }) => ({
        tag: 'polygon',
        attrs: {
          points: `${node.width / 2},0 ${node.width},${node.height / 2} ${node.width / 2},${node.height} 0,${node.height / 2}`,
        },
      }),
      ports: ['top', 'bottom'],
    });
    const core = makeCore();
    core.load({
      version: '1.3.0',
      nodes: [{ id: 'h1', type: 'hex-test', x: 10, y: 10, text: 'Hex node' }],
      edges: [],
    });
    // The custom shape rendered (polygon with the vd-flowchart-node-shape class).
    const shape = core.element.querySelector('.vd-flowchart-node-shape--hex-test');
    expect(shape).not.toBeNull();
    expect(shape!.tagName.toLowerCase()).toBe('polygon');
    // Only the registered ports render as handles.
    const ports = [...core.element.querySelectorAll('.vd-flowchart-port-group')].map(
      (el: Element) => el.getAttribute('data-port'),
    );
    expect(ports.sort()).toEqual(['bottom', 'top']);
    // Connectable: an edge to the custom node normalizes and renders.
    const b = core.addNode({ type: 'rect', x: 400, y: 10 });
    const edge = core.addEdge({ from: 'h1', to: b.id, autoPort: true });
    expect(edge).not.toBeNull();
    expect(core.element.querySelector('.vd-flowchart-edge-path')).not.toBeNull();
    // The type survives serialization unchanged (stored on the node).
    expect(core.toJSON().nodes[0].type).toBe('hex-test');
    // No fallback warning for a registered type.
    expect(core.loadWarnings).toEqual([]);
  });

  it('appears in the palette and the inspector type select', () => {
    registerNodeType({
      type: 'pill-test',
      label: 'Pill test',
      defaultSize: { width: 120, height: 60, text: 'Pill' },
      shape: { tag: 'rect', attrs: { x: 0, y: 0, rx: 30 } },
    });
    const core = makeCore();
    expect(
      core.element.querySelector('.vd-flowchart-palette-btn[data-node-type="pill-test"]'),
    ).not.toBeNull();
    const node = core.addNode({ type: 'rect' });
    core.selectNode(node.id);
    const options = [...core.element.querySelectorAll('select[data-field="node-type"] option')].map(
      (o: HTMLOptionElement) => o.value,
    );
    expect(options).toContain('pill-test');
  });

  it('falls back to rounded-rect with a warning when no plugin matches', () => {
    const core = makeCore();
    core.load({
      version: '1.3.0',
      nodes: [{ id: 'mystery-1', type: 'no-such-type', x: 0, y: 0 }],
      edges: [],
    });
    const node = core.findNode('mystery-1');
    expect(node.type).toBe('rounded-rect');
    expect(core.element.querySelector('.vd-flowchart-node-shape--rounded-rect')).not.toBeNull();
    expect(core.loadWarnings.some((w: string) => w.includes('no-such-type'))).toBe(true);
  });
});

describe('plugin API — registerEdgeRoute', () => {
  it('routes edges through a custom path function', () => {
    registerEdgeRoute('step-test', (from, to) => [
      from.point,
      { x: to.point.x, y: from.point.y },
      to.point,
    ]);
    const core = makeCore();
    const a = core.addNode({ type: 'rect', x: 0, y: 0, width: 100, height: 60 });
    const b = core.addNode({ type: 'rect', x: 300, y: 100, width: 100, height: 60 });
    const edge = core.addEdge({
      from: { nodeId: a.id, port: 'right' },
      to: { nodeId: b.id, port: 'left' },
      route: 'step-test',
    });
    expect(edge.route).toBe('step-test');
    const d = core.element.querySelector('.vd-flowchart-edge-path')!.getAttribute('d')!;
    // A stepped polyline: three segments, no cubic C command.
    expect(d).toContain('L');
    expect(d).not.toContain('C');
    // The custom route is offered in the inspector route select.
    core.selectEdge(edge.id);
    const routes = [...core.element.querySelectorAll('select[data-field="edge-route"] option')].map(
      (o: HTMLOptionElement) => o.value,
    );
    expect(routes).toContain('step-test');
  });
});

describe('plugin API — registerLayout', () => {
  it('is used by the toolbar select and layout()', () => {
    registerLayout(
      'force-test',
      (doc) => {
        const positions = new Map();
        (doc.nodes || []).forEach((node, index) => {
          positions.set(node.id, { x: index * 50, y: index * 70 });
        });
        return positions;
      },
      { label: 'Force test' },
    );
    const core = makeCore();
    core.addNode({ id: 'n1', type: 'rect', x: 0, y: 0 });
    core.addNode({ id: 'n2', type: 'rect', x: 500, y: 500 });
    const values = [...core.arrangeSelect.options].map((o: HTMLOptionElement) => o.value);
    expect(values).toContain('force-test');
    core.layout('force-test');
    expect(core.findNode('n1')).toMatchObject({ x: 0, y: 0 });
    expect(core.findNode('n2')).toMatchObject({ x: 50, y: 70 });
    expect(core.layoutMode).toBe('force-test');
  });
});

describe('plugin API — registerTool', () => {
  it('adds a palette tool that fires its activate/deactivate hooks', () => {
    const onActivate = vi.fn();
    const onDeactivate = vi.fn();
    registerTool('stamp-test', { label: 'Stamp test', onActivate, onDeactivate });
    const core = makeCore();
    const button = core.element.querySelector('.vd-flowchart-palette-btn[data-tool="stamp-test"]');
    expect(button).not.toBeNull();
    button!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(core.activeTool).toBe('stamp-test');
    expect(onActivate).toHaveBeenCalledTimes(1);
    button!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(core.activeTool).toBeNull();
    expect(onDeactivate).toHaveBeenCalledTimes(1);
  });
});

describe('plugin API — plugins option (core) and prop (Vue)', () => {
  it('installs object and function plugins exactly once', () => {
    const install = vi.fn((editor: AnyCore, api: Record<string, unknown>) => {
      api.registerNodeType({
        type: 'opt-test',
        defaultSize: { width: 100, height: 60, text: 'Opt' },
        shape: { tag: 'ellipse', attrs: { cx: 50, cy: 30, rx: 50, ry: 30 } },
      });
      editor.on('afterRender', () => undefined);
    });
    const fnPlugin = vi.fn();
    const objPlugin = { name: 'obj', install };
    const core = makeCore({ plugins: [objPlugin, fnPlugin] });
    expect(install).toHaveBeenCalledTimes(1);
    expect(fnPlugin).toHaveBeenCalledTimes(1);
    core.updateOptions({ plugins: [objPlugin, fnPlugin] });
    expect(install).toHaveBeenCalledTimes(1); // same reference: not reinstalled
    expect(core.element.querySelector('[data-node-type="opt-test"]')).not.toBeNull();
  });

  it('keeps plugin-typed nodes from the constructor data (plugins install before normalize)', () => {
    const plugin = {
      install(_editor: AnyCore, api: Record<string, unknown>) {
        api.registerNodeType({
          type: 'ctor-data-test',
          defaultSize: { width: 120, height: 70, text: 'Ctor' },
          shape: () => ({
            tag: 'polygon',
            attrs: { points: '30,0 90,0 120,35 90,70 30,70 0,35' },
          }),
        });
      },
    };
    const core = makeCore({
      plugins: [plugin],
      data: {
        nodes: [{ id: 'n1', type: 'ctor-data-test', x: 0, y: 0 }],
        edges: [],
      },
    });
    // The type survived normalization (not flattened to rounded-rect) and the
    // plugin shape rendered.
    expect(core.findNode('n1').type).toBe('ctor-data-test');
    expect(core.findNode('n1').width).toBe(120);
    expect(core.findNode('n1').height).toBe(70);
    const shape = core.element.querySelector('[data-node-id="n1"] .vd-flowchart-node-shape');
    expect(shape?.tagName.toLowerCase()).toBe('polygon');
    expect(shape?.getAttribute('class')).toContain('vd-flowchart-node-shape--ctor-data-test');
  });

  it('threads the plugins prop through the Vue wrapper', () => {
    const plugin = {
      install(_editor: AnyCore, api: Record<string, unknown>) {
        api.registerNodeType({
          type: 'vue-test',
          defaultSize: { width: 90, height: 90, text: 'V' },
          shape: { tag: 'circle', attrs: { cx: 45, cy: 45, r: 45 } },
        });
      },
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const wrapper = mount(VdFlowchart as any, { props: { plugins: [plugin] } });
    wrappers.push(wrapper);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const core = (wrapper.vm as any).getInstance();
    expect(core.element.querySelector('[data-node-type="vue-test"]')).not.toBeNull();
  });
});

describe('middleware — beforeChange / afterRender / beforeExport', () => {
  it('beforeChange returning false cancels removeNode and fires no change', () => {
    const core = makeCore();
    const node = core.addNode({ type: 'rect', x: 0, y: 0 });
    const reasons: string[] = [];
    core.on('change', (p: { reason: string }) => reasons.push(p.reason));
    core.on('beforeChange', ({ reason }: { reason: string }) => reason !== 'node:remove');
    expect(core.removeNode(node.id)).toBe(false);
    expect(core.findNode(node.id)).not.toBeNull();
    expect(reasons).not.toContain('node:remove');
    // Other reasons still pass.
    expect(core.updateNode(node.id, { text: 'ok' })).not.toBeNull();
    expect(reasons).toContain('node:update');
  });

  it('beforeChange can cancel edge removal and clear', () => {
    const core = makeCore();
    const a = core.addNode({ type: 'rect', x: 0, y: 0 });
    const b = core.addNode({ type: 'rect', x: 300, y: 0 });
    const edge = core.addEdge({ from: a.id, to: b.id });
    core.on('beforeChange', ({ reason }: { reason: string }) => reason !== 'edge:remove');
    expect(core.removeEdge(edge.id)).toBe(false);
    expect(core.findEdge(edge.id)).not.toBeNull();
  });

  it('afterRender fires after each render', () => {
    const core = makeCore();
    const spy = vi.fn();
    core.on('afterRender', spy);
    core.addNode({ type: 'rect' });
    expect(spy).toHaveBeenCalled();
  });

  it('beforeExport receives the svg root and may rewrite it', () => {
    const core = makeCore();
    core.addNode({ type: 'rect', x: 0, y: 0, text: 'A' });
    core.on('beforeExport', (svgRoot: SVGSVGElement) => {
      svgRoot.setAttribute('data-before-export', 'seen');
    });
    const svg = core.exportSvg();
    expect(svg).toContain('data-before-export="seen"');
    expect(svg).toContain('vd-flowchart-export');
  });
});
