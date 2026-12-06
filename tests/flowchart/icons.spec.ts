// @vitest-environment jsdom

// Clean-room icon set: the toolbar/palette render first-party 24x24
// currentColor glyphs from src/core/icons.js, and no third-party (Phosphor)
// path data remains anywhere in the shipped sources.

import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { VdFlowchart as VdFlowchartCore } from '../../src/core.js';
import { ICONS, ICON_VIEW_BOX, createIcon } from '../../src/core/icons.js';

const here = dirname(fileURLToPath(import.meta.url));
const srcDir = join(here, '..', '..', 'src');

// Known Phosphor path signatures from the old inlined TOOLBAR_ICON_PATHS.
const PHOSPHOR_SIGNATURES = [
  'M229.66,218.34',
  'M240,56v48a8,8',
  'M216,48V88a8,8',
  'M228.92,49.69',
  'M200.77,53.89',
  'M208,80H176V56',
];

function listSources(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listSources(path));
    else if (entry.name.endsWith('.js')) out.push(path);
  }
  return out;
}

describe('clean-room icons — icon set', () => {
  it('covers every toolbar icon name at 24x24', () => {
    for (const name of [
      'zoom-out',
      'zoom-in',
      'reset-view',
      'fit-view',
      'undo',
      'redo',
      'minimap',
      'palette',
      'clear',
      'lock',
      'unlock',
    ]) {
      expect(ICONS[name], `ICONS.${name}`).toBeTruthy();
    }
    expect(ICON_VIEW_BOX).toBe('0 0 24 24');
  });

  it('createIcon builds a currentColor 24x24 svg with glyph children', () => {
    const svg = createIcon('zoom-in', { class: 'vd-flowchart-icon' }) as unknown as SVGSVGElement;
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.getAttribute('fill')).toBe('currentColor');
    expect(svg.getAttribute('class')).toBe('vd-flowchart-icon');
    expect(svg.childNodes.length).toBeGreaterThan(0);
  });
});

describe('clean-room icons — editor DOM and source scan', () => {
  it('toolbar buttons render 24x24 clean-room icons', () => {
    const element = document.createElement('div');
    document.body.appendChild(element);
    const core = new VdFlowchartCore({ element }) as unknown as {
      destroy(): void;
      element: HTMLElement;
    };
    const icons = [...core.element.querySelectorAll('svg.vd-flowchart-icon')];
    expect(icons.length).toBeGreaterThanOrEqual(6); // toolbar action buttons
    for (const icon of icons) {
      expect(icon.getAttribute('viewBox')).toBe('0 0 24 24');
      expect(icon.getAttribute('fill')).toBe('currentColor');
      expect(icon.childNodes.length).toBeGreaterThan(0);
    }
    core.destroy();
    document.body.replaceChildren();
  });

  it('no Phosphor path data or 256-grid remains in any shipped source', () => {
    for (const file of listSources(srcDir)) {
      const source = readFileSync(file, 'utf8');
      for (const signature of PHOSPHOR_SIGNATURES) {
        expect(source.includes(signature), `${file} contains Phosphor path data`).toBe(false);
      }
      expect(/phosphor/i.test(source), `${file} mentions Phosphor`).toBe(false);
      expect(source.includes('0 0 256 256'), `${file} uses the old 256 viewBox`).toBe(false);
    }
  });
});
