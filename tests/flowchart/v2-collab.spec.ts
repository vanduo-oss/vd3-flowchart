// @vitest-environment jsdom

// Collaboration seam: attachProvider({ applyRemote, broadcast, onPresence })
// wires remote documents through load() silently (no history entry) and
// renders presence cursors in the overlay layer. The ./yjs subpath binds a
// Y.Doc-like object via dynamic import only.

import { afterEach, describe, expect, it, vi } from 'vitest';

import { VdFlowchart as VdFlowchartCore } from '../../src/core.js';
import { attachYjs } from '../../src/yjs.js';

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

function remoteDoc() {
  return {
    version: '1.3.0',
    viewport: { x: 0, y: 0, scale: 1 },
    nodes: [{ id: 'remote-1', type: 'rect', x: 10, y: 10, width: 160, height: 96, text: 'Remote' }],
    edges: [],
  };
}

describe('collab — attachProvider seam', () => {
  it('broadcasts every local change payload', () => {
    const core = makeCore();
    const broadcast = vi.fn();
    core.attachProvider({ broadcast });
    core.addNode({ id: 'a', type: 'rect', x: 0, y: 0 });
    expect(broadcast).toHaveBeenCalled();
    const last = broadcast.mock.calls.at(-1)?.[0];
    expect(last).toMatchObject({ reason: 'node:add' });
  });

  it('applyRemote loads the remote document silently without a history entry', () => {
    const core = makeCore();
    core.addNode({ id: 'local', type: 'rect', x: 0, y: 0 });
    const historyLength = core.history.length;
    const applyRemote = vi.fn((doc: unknown) =>
      core.load(doc, { silent: true, fromProvider: true }),
    );
    core.attachProvider({ applyRemote });
    core.applyRemote(remoteDoc());
    expect(applyRemote).toHaveBeenCalled();
    expect(core.findNode('remote-1')).toBeTruthy();
    expect(core.findNode('local')).toBeNull();
    expect(core.history.length).toBe(historyLength); // no history entry
    expect(core.element.querySelectorAll('g.vd-flowchart-node')).toHaveLength(1);
  });

  it('the default applyRemote (no provider hook) also loads silently', () => {
    const core = makeCore();
    core.attachProvider({});
    const historyLength = core.history.length;
    core.applyRemote(remoteDoc());
    expect(core.findNode('remote-1')).toBeTruthy();
    expect(core.history.length).toBe(historyLength);
  });

  it('a broken transport never breaks the editor', () => {
    const core = makeCore();
    core.attachProvider({
      broadcast: () => {
        throw new Error('transport down');
      },
    });
    expect(() => core.addNode({ id: 'a', type: 'rect', x: 0, y: 0 })).not.toThrow();
    expect(core.findNode('a')).toBeTruthy();
  });

  it('detachProvider unsubscribes the broadcast', () => {
    const core = makeCore();
    const broadcast = vi.fn();
    core.attachProvider({ broadcast });
    core.detachProvider();
    core.addNode({ id: 'a', type: 'rect', x: 0, y: 0 });
    expect(broadcast).not.toHaveBeenCalled();
  });
});

describe('collab — presence cursors in the overlay layer', () => {
  it('setPresence renders cursors with names and calls onPresence', () => {
    const core = makeCore();
    const onPresence = vi.fn();
    core.attachProvider({ onPresence });
    core.setPresence([
      { id: 'u1', name: 'Ada', x: 100, y: 50 },
      { id: 'u2', name: 'Grace', x: 200, y: 150, color: '#ff0000' },
    ]);
    const group = core.overlayLayer.querySelector('.vd-flowchart-presence');
    expect(group).not.toBeNull();
    expect(group!.getAttribute('aria-hidden')).toBe('true');
    const cursors = core.overlayLayer.querySelectorAll('.vd-flowchart-presence-cursor');
    expect(cursors).toHaveLength(2);
    expect(cursors[0].getAttribute('data-user-id')).toBe('u1');
    expect(cursors[0].getAttribute('transform')).toContain('100');
    expect(cursors[0].querySelector('.vd-flowchart-presence-name')?.textContent).toBe('Ada');
    expect(cursors[1].querySelector('path')?.getAttribute('fill')).toBe('#ff0000');
    expect(onPresence).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'u1' }),
      expect.objectContaining({ id: 'u2' }),
    ]);
    // Re-render replaces (not duplicates) the presence layer.
    core.render();
    expect(core.overlayLayer.querySelectorAll('.vd-flowchart-presence')).toHaveLength(1);
    // Clearing removes the layer.
    core.setPresence([]);
    expect(core.overlayLayer.querySelector('.vd-flowchart-presence')).toBeNull();
  });
});

describe('collab — ./yjs subpath (dynamic import only)', () => {
  function fakeYMap() {
    const store = new Map<string, unknown>();
    const observers: (() => void)[] = [];
    return {
      store,
      get: (key: string) => store.get(key),
      set(key: string, value: unknown) {
        store.set(key, value);
        observers.forEach((fn) => fn());
      },
      observe: (fn: () => void) => observers.push(fn),
      unobserve: (fn: () => void) => {
        const index = observers.indexOf(fn);
        if (index !== -1) observers.splice(index, 1);
      },
    };
  }

  function fakeYDoc() {
    const maps = new Map<string, ReturnType<typeof fakeYMap>>();
    return {
      transact(fn: () => void) {
        fn();
      },
      getMap(key: string) {
        if (!maps.has(key)) maps.set(key, fakeYMap());
        return maps.get(key)!;
      },
    };
  }

  it('binds a provided Y.Doc-like object: initial sync, remote apply, local broadcast', async () => {
    const core = makeCore();
    core.addNode({ id: 'seed', type: 'rect', x: 0, y: 0, text: 'Seed' });
    const ydoc = fakeYDoc();
    const handle = await attachYjs(core, ydoc);
    const map = ydoc.getMap('flowchart');
    // No shared document yet -> the editor state is pushed into the map.
    expect(map.get('document')).toMatchObject({ nodes: [expect.objectContaining({ id: 'seed' })] });

    // Remote update applies silently (no history entry).
    const historyLength = core.history.length;
    map.set('document', remoteDoc());
    expect(core.findNode('remote-1')).toBeTruthy();
    expect(core.findNode('seed')).toBeNull();
    expect(core.history.length).toBe(historyLength);

    // Local change is broadcast into the map.
    core.addNode({ id: 'local-2', type: 'rect', x: 5, y: 5 });
    const shared = map.get('document') as { nodes: { id: string }[] };
    expect(shared.nodes.map((n) => n.id)).toContain('local-2');

    handle.detach();
    const sizeAfterDetach = (map.get('document') as { nodes: unknown[] }).nodes.length;
    core.addNode({ id: 'after-detach', type: 'rect', x: 9, y: 9 });
    expect((map.get('document') as { nodes: { id: string }[] }).nodes).toHaveLength(
      sizeAfterDetach,
    );
  });

  it('prefers an existing shared document on attach', async () => {
    const core = makeCore();
    const ydoc = fakeYDoc();
    ydoc.getMap('flowchart').set('document', remoteDoc());
    await attachYjs(core, ydoc);
    expect(core.findNode('remote-1')).toBeTruthy();
  });

  it('rejects with a helpful error when yjs is not installed and no ydoc is passed', async () => {
    vi.resetModules();
    vi.doMock('yjs', () => {
      throw new Error("Cannot find package 'yjs'");
    });
    try {
      const { attachYjs: attachYjsNoPeer } = await import('../../src/yjs.js');
      const core = makeCore();
      await expect(attachYjsNoPeer(core)).rejects.toThrow(/optional peer 'yjs'/);
    } finally {
      vi.doUnmock('yjs');
      vi.resetModules();
    }
  });

  it('rejects a non-Y.Doc argument', async () => {
    const core = makeCore();
    await expect(attachYjs(core, { not: 'a ydoc' } as never)).rejects.toThrow(/getMap/);
  });
});
