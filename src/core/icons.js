// Clean-room, first-party icon set for the flowchart toolbar, palette, and
// in-canvas badges. Every glyph is an original 24x24 geometric composition
// (lines, arrows, rects, circles) drawn for this package — no third-party
// icon path data ships in the bundle. All icons inherit `currentColor`.
//
// `ICONS` maps an icon name to inner SVG markup (one or more elements). Use
// `createIcon(name, attrs)` for a standalone <svg>, or `appendIcon(target,
// name)` to append the glyph's elements into an existing SVG container.

export const ICON_VIEW_BOX = '0 0 24 24';

// Stroke-based glyphs keep `fill="none"` locally; the root svg carries
// fill="currentColor" so solid parts pick it up.
const STROKE =
  'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';

export const ICONS = {
  'zoom-in': `<circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15.6 15.6 21 21" ${STROKE}/><path d="M7.5 10.5h6M10.5 7.5v6" ${STROKE}/>`,
  'zoom-out': `<circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15.6 15.6 21 21" ${STROKE}/><path d="M7.5 10.5h6" ${STROKE}/>`,
  'reset-view': `<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" ${STROKE}/><path d="M4.5 3.5v4h4" ${STROKE}/>`,
  'fit-view': `<path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15" ${STROKE}/>`,
  undo: `<path d="M8.5 5 3.5 10l5 5" ${STROKE}/><path d="M3.5 10H14a6 6 0 0 1 0 12h-3" ${STROKE}/>`,
  redo: `<path d="M15.5 5l5 5-5 5" ${STROKE}/><path d="M20.5 10H10a6 6 0 0 0 0 12h3" ${STROKE}/>`,
  minimap: `<rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="12.5" y="10.5" width="5.5" height="6.5" rx="1" fill="currentColor"/>`,
  palette: `<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-0.9 1.5-2-.6-1.4.4-2.8 1.9-2.8H17a4 4 0 0 0 4-4c0-4.7-4-9.2-9-9.2Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="8" cy="9.5" r="1.4" fill="currentColor"/><circle cx="12" cy="7.5" r="1.4" fill="currentColor"/><circle cx="16" cy="9.5" r="1.4" fill="currentColor"/><circle cx="7.5" cy="13.8" r="1.4" fill="currentColor"/>`,
  clear: `<path d="M4.5 6.5h15" ${STROKE}/><path d="M9 6.5V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5v1.5" ${STROKE}/><path d="M6.5 6.5 7.4 19a1.5 1.5 0 0 0 1.5 1.4h6.2a1.5 1.5 0 0 0 1.5-1.4l0.9-12.5" ${STROKE}/><path d="M10.2 10.5v6M13.8 10.5v6" ${STROKE}/>`,
  lock: `<rect x="5" y="10.5" width="14" height="9.5" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" ${STROKE}/><circle cx="12" cy="15.2" r="1.5" fill="currentColor"/>`,
  unlock: `<rect x="5" y="10.5" width="14" height="9.5" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 10.5V8a4 4 0 0 1 7.7-1.5" ${STROKE}/><circle cx="12" cy="15.2" r="1.5" fill="currentColor"/>`,
  'bring-to-front': `<path d="M5 15v4h4" ${STROKE}/><rect x="5" y="5" width="14" height="10" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/>`,
  'send-to-back': `<path d="M15 9V5h4" ${STROKE}/><rect x="5" y="9" width="14" height="10" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/>`,
};

function parseIconMarkup(markup) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg">${markup}</svg>`,
    'image/svg+xml',
  );
  const root = doc.documentElement;
  if (!root || root.tagName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) {
    return [];
  }
  return [...root.childNodes];
}

/** Standalone 24x24 `currentColor` icon element. */
export function createIcon(name, attrs = {}) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', ICON_VIEW_BOX);
  svg.setAttribute('fill', 'currentColor');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  Object.entries(attrs).forEach(([key, value]) => {
    if (value != null) svg.setAttribute(key, String(value));
  });
  appendIcon(svg, name);
  return svg;
}

/** Append an icon's glyph elements into an existing SVG container. */
export function appendIcon(target, name) {
  for (const node of parseIconMarkup(ICONS[name] || '')) {
    target.appendChild(document.importNode(node, true));
  }
  return target;
}
