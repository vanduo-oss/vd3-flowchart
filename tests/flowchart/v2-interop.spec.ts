// @vitest-environment jsdom

// Interop v2: importMermaid / toMermaid / importDot (subset parsers with
// line-numbered errors), the system clipboard under the custom MIME
// application/vnd.vd3-flowchart+json (internal clipboard as fallback),
// exportPng via canvas, and print().

import { afterEach, describe, expect, it, vi } from 'vitest';

import { VdFlowchart as VdFlowchartCore, FLOWCHART_CLIPBOARD_MIME } from '../../src/core.js';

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
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  delete (globalThis as any).ClipboardItem;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  delete (navigator as any).clipboard;
  vi.restoreAllMocks();
});

const MERMAID = 'graph LR\n  A[Start] --> B{Decision}\n  B -->|yes| C[End]\n';

describe('interop — mermaid import/export', () => {
  it('parses the LR subset: nodes, labeled edges, shapes', () => {
    const core = makeCore();
    const doc = core.importMermaid(MERMAID);
    expect(doc.nodes).toHaveLength(3);
    expect(doc.edges).toHaveLength(2);
    const a = doc.nodes.find((n: { id: string }) => n.id === 'A');
    const b = doc.nodes.find((n: { id: string }) => n.id === 'B');
    const c = doc.nodes.find((n: { id: string }) => n.id === 'C');
    expect(a.text).toBe('Start');
    expect(b.type).toBe('diamond');
    expect(c.text).toBe('End');
    const yes = doc.edges.find((e: { label: string }) => e.label === 'yes');
    expect(yes).toMatchObject({ from: { nodeId: 'B' }, to: { nodeId: 'C' }, endMarker: 'arrow' });
    expect(doc.edges.find((e: { label: string }) => e.label === '')).toBeTruthy();
    // Loads and renders.
    core.load(doc);
    expect(core.element.querySelectorAll('g.vd-flowchart-node')).toHaveLength(3);
    expect(core.element.querySelectorAll('.vd-flowchart-edge-path')).toHaveLength(2);
  });

  it('supports TD/BT/RL directions, --- lines, and -- label --> syntax', () => {
    const core = makeCore();
    const doc = core.importMermaid('graph TD\n  A --- B\n  B -- ok --> C\n');
    expect(doc.edges[0].endMarker).toBe('none');
    expect(doc.edges[1].label).toBe('ok');
    const doc2 = core.importMermaid('flowchart BT\n  X --> Y\n');
    expect(doc2.nodes.map((n: { id: string }) => n.id)).toEqual(['X', 'Y']);
  });

  it('maps subgraphs to container nodes via parentId', () => {
    const core = makeCore();
    const doc = core.importMermaid(
      'graph LR\n  subgraph S1[Service]\n    A --> B\n  end\n  B --> C\n',
    );
    const sub = doc.nodes.find((n: { id: string }) => n.id === 'S1');
    expect(sub.data.container).toBe(true);
    expect(sub.text).toBe('Service');
    expect(doc.nodes.find((n: { id: string }) => n.id === 'A').parentId).toBe('S1');
    expect(doc.nodes.find((n: { id: string }) => n.id === 'B').parentId).toBe('S1');
    expect(doc.nodes.find((n: { id: string }) => n.id === 'C').parentId).toBeUndefined();
    // Renders as a lane behind its children.
    core.load(doc);
    const laneEl = core.element.querySelector('g.vd-flowchart-node[data-node-id="S1"]')!;
    expect(laneEl.classList.contains('is-container')).toBe(true);
  });

  it('toMermaid round-trips the subset', () => {
    const core = makeCore();
    core.load(core.importMermaid(MERMAID));
    const out = core.toMermaid();
    expect(out).toContain('graph LR');
    expect(out).toContain('A[Start]');
    expect(out).toContain('B{Decision}');
    expect(out).toContain('C[End]');
    expect(out).toContain('A --> B');
    expect(out).toContain('B -->|yes| C');
    const reparsed = core.importMermaid(out);
    expect(reparsed.nodes).toHaveLength(3);
    expect(reparsed.edges).toHaveLength(2);
    expect(reparsed.edges.find((e: { label: string }) => e.label === 'yes')).toBeTruthy();
  });

  it('throws line-numbered errors before mutating the document', () => {
    const core = makeCore();
    core.load({ nodes: [{ id: 'keep', type: 'rect', x: 0, y: 0 }], edges: [] });
    expect(() => core.importMermaid('graph LR\n  A -->\n')).toThrow(/line 2/);
    expect(() => core.importMermaid('A --> B')).toThrow(/line 1/);
    expect(() => core.importMermaid('graph LR\n  A ==>> B')).toThrow(/line 2/);
    expect(() => core.importMermaid('graph LR\n  subgraph S\n  A --> B\n')).toThrow(
      /missing "end"/,
    );
    // importMermaid returns a document; the editor is untouched until load().
    expect(core.documentData.nodes.map((n: { id: string }) => n.id)).toEqual(['keep']);
  });
});

describe('interop — DOT import', () => {
  it('parses the digraph subset with labels and shapes', () => {
    const core = makeCore();
    const doc = core.importDot(
      'digraph G {\n  a [label="Alpha", shape=box];\n  b [label="Beta", shape=ellipse];\n  a -> b [label="x"];\n  b -> c;\n}\n',
    );
    expect(doc.nodes).toHaveLength(3);
    expect(doc.edges).toHaveLength(2);
    expect(doc.nodes.find((n: { id: string }) => n.id === 'a')).toMatchObject({
      text: 'Alpha',
      type: 'rect',
    });
    expect(doc.nodes.find((n: { id: string }) => n.id === 'b').type).toBe('circle');
    expect(doc.edges[0].label).toBe('x');
    expect(doc.edges[0].endMarker).toBe('arrow');
    expect(() => core.importDot('graph { a -- b }')).not.toThrow(); // undirected -> lines
    expect(core.importDot('graph { a -- b }').edges[0].endMarker).toBe('none');
    expect(() => core.importDot('not a dot file')).toThrow(/line 1/);
  });
});

describe('interop — system clipboard MIME', () => {
  function stubSystemClipboard() {
    const written: { types: string[]; data: Record<string, unknown> }[] = [];
    let readItems: {
      types: string[];
      getType: (mime: string) => Promise<{ text: () => Promise<string> }>;
    }[] = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).ClipboardItem = class {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      constructor(public data: Record<string, any>) {}
    };
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        write: vi.fn(async (items: { data: Record<string, unknown> }[]) => {
          written.push({ types: Object.keys(items[0].data), data: items[0].data });
        }),
        read: vi.fn(async () => readItems),
      },
    });
    return {
      written,
      setReadItems(items: typeof readItems) {
        readItems = items;
      },
    };
  }

  it('copy writes the custom MIME alongside text/plain', async () => {
    const stub = stubSystemClipboard();
    const core = makeCore();
    const node = core.addNode({ id: 'a', type: 'rect', x: 0, y: 0, text: 'A' });
    core.selectNode(node.id);
    expect(core.copySelection()).toBe(true);
    await vi.waitFor(() => expect(stub.written).toHaveLength(1));
    expect(stub.written[0].types).toContain(FLOWCHART_CLIPBOARD_MIME);
    expect(stub.written[0].types).toContain('text/plain');
  });

  it('paste in a fresh page reads the custom MIME and remaps ids', async () => {
    const stub = stubSystemClipboard();
    const source = makeCore();
    source.addNode({ id: 'a', type: 'rect', x: 0, y: 0, text: 'A' });
    source.selectNode('a');
    source.copySelection();
    await vi.waitFor(() => expect(stub.written).toHaveLength(1));
    const json = JSON.stringify({
      version: '1.3.0',
      viewport: { x: 0, y: 0, scale: 1 },
      nodes: [{ id: 'a', type: 'rect', x: 0, y: 0, width: 160, height: 96, text: 'A' }],
      edges: [],
    });
    stub.setReadItems([
      {
        types: [FLOWCHART_CLIPBOARD_MIME],
        getType: async () => ({ text: async () => json }),
      },
    ]);

    // Fresh editor: no internal clipboard payload.
    const fresh = makeCore();
    expect(fresh.clipboard).toBeNull();
    expect(fresh.pasteClipboard()).toBe(true);
    await vi.waitFor(() => expect(fresh.documentData.nodes).toHaveLength(1));
    const pasted = fresh.documentData.nodes[0];
    expect(pasted.id).not.toBe('a'); // remapped
    expect(pasted.text).toBe('A');
  });

  it('falls back to the internal clipboard when the system clipboard is unavailable', () => {
    const core = makeCore();
    core.addNode({ id: 'a', type: 'rect', x: 0, y: 0, text: 'A' });
    core.selectNode('a');
    core.copySelection();
    expect(core.readSystemClipboard?.()).toBeNull(); // no navigator.clipboard
    const fresh = makeCore();
    expect(fresh.pasteClipboard()).toBe(false); // nothing anywhere
    // Internal clipboard still works within one editor (1.6.1 behavior).
    expect(core.pasteClipboard()).toBe(true);
    expect(core.documentData.nodes).toHaveLength(2);
  });

  it('rejects an invalid system-clipboard payload without mutating', async () => {
    const stub = stubSystemClipboard();
    stub.setReadItems([
      {
        types: [FLOWCHART_CLIPBOARD_MIME],
        getType: async () => ({ text: async () => '{"version":"9.9.9","nodes":[],"edges":[]}' }),
      },
    ]);
    const core = makeCore();
    core.pasteClipboard();
    await vi.waitFor(() => expect(navigator.clipboard.read).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(core.documentData.nodes).toHaveLength(0);
  });
});

describe('interop — exportPng and print', () => {
  it('exportPng resolves a PNG data URL via canvas', async () => {
    const core = makeCore();
    core.load({
      nodes: [{ id: 'a', type: 'rect', x: 40, y: 40, width: 160, height: 80, text: 'A' }],
      edges: [],
    });
    const drawn: unknown[] = [];
    const originalImage = globalThis.Image;
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (globalThis as any).Image = class {
      width = 800;
      height = 560;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    };
    URL.createObjectURL = vi.fn(() => 'blob:mock');
    URL.revokeObjectURL = vi.fn();
    const originalCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag: string, options?: unknown) => {
      const element = originalCreateElement(tag as keyof HTMLElementTagNameMap, options as never);
      if (tag === 'canvas') {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (element as any).getContext = () => ({
          fillRect: vi.fn(),
          drawImage: vi.fn((...args: unknown[]) => drawn.push(args)),
          fillStyle: '',
        });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (element as any).toDataURL = () => 'data:image/png;base64,iVBORw0KGgo=';
      }
      return element;
    });
    try {
      const dataUrl = await core.exportPng({ scale: 2, background: '#ffffff' });
      expect(dataUrl).toMatch(/^data:image\/png;base64,/);
      expect(drawn).toHaveLength(1);
      expect(URL.createObjectURL).toHaveBeenCalled();
    } finally {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (globalThis as any).Image = originalImage;
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    }
  });

  it('print opens a window with the SVG and @media print styles', () => {
    const core = makeCore();
    core.load({
      nodes: [{ id: 'a', type: 'rect', x: 40, y: 40, width: 160, height: 80, text: 'A' }],
      edges: [],
    });
    let written = '';
    let printed = false;
    const fakeWindow = {
      document: {
        write(html: string) {
          written = html;
        },
        close() {},
      },
      focus() {},
      print() {
        printed = true;
      },
    };
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(fakeWindow as never);
    expect(core.print({ title: 'My chart' })).toBe(true);
    expect(openSpy).toHaveBeenCalled();
    expect(written).toContain('@media print');
    expect(written).toContain('<svg');
    expect(written).toContain('My chart');
    expect(printed).toBe(true);
  });
});
