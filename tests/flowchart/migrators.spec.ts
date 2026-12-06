// @vitest-environment jsdom

// Document migrator registry: registerMigration(from, to, fn) +
// migrateDocument(json) -> { document, warnings }, and load(data, { migrate: true })
// running the chain within the same major. Unknown majors are rejected before
// any mutation; the default migrate: false keeps the 1.6.1 reject behavior.
// Migrations register into a module-global registry, so each test uses its own
// version numbers.

import { afterEach, describe, expect, it } from 'vitest';

import {
  VdFlowchart as VdFlowchartCore,
  FLOWCHART_DOCUMENT_VERSION,
  registerMigration,
  migrateDocument,
} from '../../src/core.js';
import fixtureDoc from '../fixtures/flowchart-doc-1.1.json';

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

describe('migrators — migrateDocument', () => {
  it('walks a registered chain within the same major and reports warnings', () => {
    registerMigration('1.0.5', '1.1.0', (doc: Record<string, unknown>) => ({
      ...doc,
      version: '1.1.0',
      migratedFrom105: true,
    }));
    registerMigration('1.1.0', '1.3.0', (doc: Record<string, unknown>) => ({
      ...doc,
      version: '1.3.0',
      migratedFrom110: true,
    }));
    const input = { version: '1.0.5', nodes: [{ id: 'a' }], edges: [] };
    const { document, warnings } = migrateDocument(input);
    // The chain continues through the built-in 1.3.0 -> 1.4.0 step.
    expect(document.version).toBe('1.4.0');
    expect(document.migratedFrom105).toBe(true);
    expect(document.migratedFrom110).toBe(true);
    expect(warnings).toHaveLength(3);
    expect(warnings[0]).toContain('1.0.5');
    expect(warnings[1]).toContain('1.1.0');
    expect(warnings[2]).toContain('1.3.0');
    // The input is never mutated.
    expect(input.version).toBe('1.0.5');
    expect('migratedFrom105' in input).toBe(false);
  });

  it('ships a built-in 1.3.0 -> 1.4.0 migrator (identity + version field)', () => {
    const input = { version: '1.3.0', nodes: [{ id: 'a', type: 'rect' }], edges: [] };
    const { document, warnings } = migrateDocument(input);
    expect(document.version).toBe('1.4.0');
    expect(document.nodes).toEqual([{ id: 'a', type: 'rect' }]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('1.3.0');
    expect(warnings[0]).toContain('1.4.0');
    expect(input.version).toBe('1.3.0'); // input untouched
    // The current version passes through with no warnings.
    const current = migrateDocument({ version: '1.4.0', nodes: [] });
    expect(current.document.version).toBe('1.4.0');
    expect(current.warnings).toEqual([]);
  });

  it('accepts string input and documents without a version', () => {
    const { document, warnings } = migrateDocument('{"version":"1.2.0","nodes":[]}');
    expect(document.version).toBe('1.2.0');
    expect(warnings).toEqual([]);
    const noVersion = migrateDocument({ nodes: [] });
    expect(noVersion.document.nodes).toEqual([]);
  });

  it('passes through older same-major versions without registered steps', () => {
    const { document, warnings } = migrateDocument({ version: '1.2.0', nodes: [] });
    expect(document.version).toBe('1.2.0');
    expect(warnings).toEqual([]);
  });

  it('rejects unknown majors before any migration runs', () => {
    const input = { version: '2.0.0', nodes: [{ id: 'a' }] };
    expect(() => migrateDocument(input)).toThrow(RangeError);
    expect(input.nodes).toHaveLength(1);
    expect(() => migrateDocument({ version: '9.9.9' })).toThrow(/Unsupported/);
    expect(() => migrateDocument({ version: 'garbage' })).toThrow();
    expect(() => migrateDocument('{broken')).toThrow(TypeError);
    expect(() => migrateDocument([])).toThrow(TypeError);
  });

  it('rejects future same-major versions with no registered step', () => {
    expect(() => migrateDocument({ version: '1.5.0', nodes: [] })).toThrow(RangeError);
  });

  it('rejects a migration that returns a non-object', () => {
    registerMigration('1.0.9', '1.3.0', () => 42);
    expect(() => migrateDocument({ version: '1.0.9', nodes: [] })).toThrow(TypeError);
  });
});

describe('migrators — load(data, { migrate: true })', () => {
  it('runs the chain and surfaces warnings on the editor', () => {
    registerMigration('1.0.7', '1.3.0', (doc: Record<string, unknown>) => ({
      ...doc,
      version: '1.3.0',
      data: { ...(doc.data || {}), migrated: true },
    }));
    const core = makeCore();
    core.load(
      { version: '1.0.7', nodes: [{ id: 'm1', type: 'rect' }], edges: [] },
      { migrate: true },
    );
    expect(core.toJSON().version).toBe(FLOWCHART_DOCUMENT_VERSION);
    expect(core.toJSON().nodes[0].id).toBe('m1');
    expect(core.loadWarnings.some((w: string) => w.includes('1.0.7'))).toBe(true);
  });

  it('loads the 1.1 fixture with migrate on (older same-major upgrades)', () => {
    const core = makeCore();
    core.load(fixtureDoc, { migrate: true });
    expect(core.toJSON().version).toBe('1.4.0');
    expect(core.toJSON().nodes.map((n: { id: string }) => n.id)).toEqual([
      'start',
      'process',
      'decision',
    ]);
  });

  it('still rejects a 2.x document with migrate on, before mutating current work', () => {
    const core = makeCore();
    core.addNode({ id: 'saved', text: 'Keep me' });
    const before = core.toJSON();
    expect(() => core.load({ version: '2.0.0', nodes: [] }, { migrate: true })).toThrow(RangeError);
    expect(core.toJSON()).toEqual(before);
  });

  it('default migrate: false still rejects versions newer than the current format', () => {
    const core = makeCore();
    core.addNode({ id: 'saved', text: 'Keep me' });
    const before = core.toJSON();
    expect(() => core.load({ version: '1.5.0', nodes: [] })).toThrow(RangeError);
    expect(() => core.load({ version: '2.0.0', nodes: [] })).toThrow(RangeError);
    expect(core.toJSON()).toEqual(before);
    expect(core.loadWarnings).toEqual([]);
  });

  it('a 1.3.0 document migrates to 1.4.0 with migrate on (built-in step warns)', () => {
    const core = makeCore();
    core.load(
      { version: '1.3.0', nodes: [{ id: 'x', type: 'rect' }], edges: [] },
      { migrate: true },
    );
    expect(core.toJSON().nodes[0].id).toBe('x');
    expect(core.toJSON().version).toBe('1.4.0');
    expect(core.loadWarnings).toHaveLength(1);
    expect(core.loadWarnings[0]).toContain('1.3.0');
  });

  it('a 1.4.0 document loads with migrate on and no warnings', () => {
    const core = makeCore();
    core.load(
      { version: '1.4.0', nodes: [{ id: 'x', type: 'rect' }], edges: [] },
      { migrate: true },
    );
    expect(core.toJSON().nodes[0].id).toBe('x');
    expect(core.toJSON().version).toBe('1.4.0');
    expect(core.loadWarnings).toEqual([]);
  });
});
