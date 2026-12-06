// @vitest-environment jsdom

// UX v2: snapToGrid drag rounding, gridLines none/minor/major, zoomToSelection,
// find(text) + .vd-flowchart-find-highlight, markHistory(label), the theme prop
// (data-theme on the shell), and the labels i18n option + updateOptions.

import { afterEach, describe, expect, it } from 'vitest';

import {
  VdFlowchart as VdFlowchartCore,
  FLOWCHART_GRID_LINES,
  FLOWCHART_THEMES,
  FLOWCHART_DEFAULT_LABELS,
} from '../../src/core.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyCore = any;

const cores: AnyCore[] = [];

function makeCore(options: Record<string, unknown> = {}): AnyCore {
  const element = document.createElement('div');
  document.body.appendChild(element);
  const core = new VdFlowchartCore({ element, ...options }) as AnyCore;
  cores.push(core);
  canvasRect(core);
  return core;
}

function canvasRect(core: AnyCore) {
  core.canvasEl.getBoundingClientRect = () =>
    ({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 800,
      bottom: 560,
      width: 800,
      height: 560,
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

afterEach(() => {
  while (cores.length) cores.pop().destroy();
  document.body.replaceChildren();
});

function oneNode(core: AnyCore, id = 'a') {
  return core.addNode({ id, type: 'rect', x: 40, y: 40, width: 160, height: 80, text: 'A' });
}

function dragNode(
  core: AnyCore,
  id: string,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
) {
  const shape = core.element.querySelector(
    `g.vd-flowchart-node[data-node-id="${id}"] .vd-flowchart-node-shape`,
  )!;
  core.handlePointerDown(pointer(shape, fromX, fromY));
  core.handlePointerMove(pointer(shape, toX, toY));
  core.handlePointerUp(pointer(shape, toX, toY));
}

describe('ux — snapToGrid', () => {
  it('rounds the dragged node origin to the grid (default 24)', () => {
    const core = makeCore({ snapToGrid: true });
    oneNode(core);
    dragNode(core, 'a', 120, 80, 135, 95); // raw delta +15/+15 -> raw pos 55/55
    const node = core.findNode('a');
    expect(node.x % 24).toBe(0);
    expect(node.y % 24).toBe(0);
    expect(node.x).toBe(48); // round(55/24)*24
    expect(node.y).toBe(48);
  });

  it('leaves positions untouched when snapToGrid is off (1.6.1 default)', () => {
    const core = makeCore();
    expect(core.snapToGrid).toBe(false);
    oneNode(core);
    dragNode(core, 'a', 120, 80, 135, 95);
    expect(core.findNode('a').x).toBe(55);
    expect(core.findNode('a').y).toBe(55);
  });

  it('updateOptions toggles snapToGrid at runtime', () => {
    const core = makeCore();
    core.updateOptions({ snapToGrid: true });
    expect(core.snapToGrid).toBe(true);
    oneNode(core);
    dragNode(core, 'a', 120, 80, 135, 95);
    expect(core.findNode('a').x).toBe(48);
  });
});

describe('ux — gridLines', () => {
  it('defaults to minor and supports none / major via option + updateOptions', () => {
    expect(FLOWCHART_GRID_LINES).toEqual(['none', 'minor', 'major']);
    const core = makeCore();
    const minor = () =>
      core.svg.querySelector('rect.vd-flowchart-grid:not(.vd-flowchart-grid--major)');
    expect(core.gridLines).toBe('minor');
    expect(minor()!.getAttribute('visibility')).not.toBe('hidden');
    expect(core.svg.querySelector('.vd-flowchart-grid--major')).toBeNull(); // lazy: default DOM unchanged

    core.updateOptions({ gridLines: 'none' });
    expect(minor()!.getAttribute('visibility')).toBe('hidden');

    core.updateOptions({ gridLines: 'major' });
    const major = core.svg.querySelector('.vd-flowchart-grid--major');
    expect(major).not.toBeNull();
    expect(major!.getAttribute('visibility')).not.toBe('hidden');
    expect(minor()!.getAttribute('visibility')).toBe('hidden');

    const core2 = makeCore({ gridLines: 'none' });
    expect(core2.svg.querySelector('rect.vd-flowchart-grid')!.getAttribute('visibility')).toBe(
      'hidden',
    );
  });
});

describe('ux — zoomToSelection', () => {
  it('frames the selected nodes (centres them, clamps the scale)', () => {
    const core = makeCore();
    oneNode(core, 'a');
    core.addNode({ id: 'b', type: 'rect', x: 400, y: 300, width: 160, height: 80, text: 'B' });
    core.selectNode('a');
    core.zoomToSelection();
    const viewport = core.documentData.viewport;
    // canvas falls back to 800x560; node a spans 40..200 x, 40..120 y.
    // scale = min((800-160)/160, (560-160)/80) = 4 -> clamped to maxScale 3.
    expect(viewport.scale).toBe(3);
    // The selection centre (120, 80) lands on the canvas centre (400, 280).
    expect(viewport.x + 120 * viewport.scale).toBeCloseTo(400, 5);
    expect(viewport.y + 80 * viewport.scale).toBeCloseTo(280, 5);
  });

  it('frames the endpoints of a selected edge', () => {
    const core = makeCore();
    oneNode(core, 'a');
    core.addNode({ id: 'b', type: 'rect', x: 400, y: 40, width: 160, height: 80, text: 'B' });
    const edge = core.addEdge({
      from: { nodeId: 'a', port: 'right' },
      to: { nodeId: 'b', port: 'left' },
    });
    core.select({ kind: 'edge', id: edge.id });
    core.zoomToSelection();
    const viewport = core.documentData.viewport;
    // bounds 40..560 x, 40..120 y -> centre (300, 80); scale min(640/520, 400/80)=1.23 -> >1
    expect(viewport.scale).toBeGreaterThan(1);
    expect(viewport.x + 300 * viewport.scale).toBeCloseTo(400, 5);
  });
});

describe('ux — find + highlight', () => {
  it('selects case-insensitive text matches and marks them with the highlight class', () => {
    const core = makeCore();
    core.load({
      nodes: [
        { id: 'a1', type: 'rect', x: 0, y: 0, text: 'Alpha' },
        { id: 'b', type: 'rect', x: 200, y: 0, text: 'Beta' },
        { id: 'a2', type: 'rect', x: 400, y: 0, text: 'Alphabet' },
      ],
      edges: [],
    });
    const matches = core.find('ALPHA');
    expect(matches).toEqual(['a1', 'a2']);
    expect(core.getSelectedNodeIds().sort()).toEqual(['a1', 'a2']);
    const highlighted = core.element.querySelectorAll('.vd-flowchart-find-highlight');
    expect(highlighted.length).toBeGreaterThanOrEqual(2);
    // Clearing the query removes the highlights.
    expect(core.find('')).toEqual([]);
    expect(core.element.querySelectorAll('.vd-flowchart-find-highlight')).toHaveLength(0);
    // No match: empty result, no crash.
    expect(core.find('zzz')).toEqual([]);
  });
});

describe('ux — markHistory', () => {
  it('pushes a named checkpoint that undo stops at', () => {
    const core = makeCore();
    oneNode(core, 'a');
    const before = core.history.length;
    core.markHistory('before-edit');
    expect(core.history.length).toBe(before + 1);
    expect(core.history.at(-1).reason).toBe('before-edit');
    expect(core.historyIndex).toBe(core.history.length - 1);
    // A later change, then undo returns exactly to the checkpoint.
    core.addNode({ id: 'b', type: 'rect', x: 300, y: 0 });
    expect(core.findNode('b')).toBeTruthy();
    core.undo();
    expect(core.findNode('b')).toBeNull();
    expect(core.history.at(core.historyIndex).reason).toBe('before-edit');
  });
});

describe('ux — theme and labels', () => {
  it('theme sets data-theme on the shell; auto clears it', () => {
    expect(FLOWCHART_THEMES).toEqual(['light', 'dark', 'auto']);
    const core = makeCore({ theme: 'dark' });
    expect(core.root.getAttribute('data-theme')).toBe('dark');
    core.updateOptions({ theme: 'light' });
    expect(core.root.getAttribute('data-theme')).toBe('light');
    core.updateOptions({ theme: 'auto' });
    expect(core.root.getAttribute('data-theme')).toBeNull();
    const plain = makeCore();
    expect(plain.root.getAttribute('data-theme')).toBeNull();
  });

  it('labels i18n overrides chrome strings; defaults are the pinned English', () => {
    expect(FLOWCHART_DEFAULT_LABELS.delete).toBe('Delete');
    const core = makeCore({ labels: { delete: 'Löschen', toolbarLabel: 'Werkzeuge' } });
    expect(core.toolbar.getAttribute('aria-label')).toBe('Werkzeuge');
    expect(core.deleteButton.textContent).toBe('Löschen');
    // updateOptions merges label overrides and re-syncs the toolbar.
    core.updateOptions({ labels: { 'zoom-in': 'Vergrößern' } });
    expect(core.labels['zoom-in']).toBe('Vergrößern');
    expect(core.labels.delete).toBe('Löschen'); // merged, not replaced
    const zoomIn = core.toolbar.querySelector('[data-flowchart-action="zoom-in"]')!;
    expect(zoomIn.getAttribute('aria-label')).toBe('Vergrößern');
    // The English default editor is unchanged.
    const plain = makeCore();
    expect(plain.deleteButton.textContent).toBe('Delete');
    expect(plain.toolbar.getAttribute('aria-label')).toBe('Flowchart tools');
  });
});
