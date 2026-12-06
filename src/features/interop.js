// Interop: mermaid + DOT import (subset parsers, no deps), mermaid export,
// system clipboard via the application/vnd.vd3-flowchart+json MIME (with the
// internal in-memory clipboard as the 1.6.1 fallback), exportPng via canvas,
// and print(). Installed onto the editor instance by ./index.js.

import { computeLayout } from '../layout.js';
import {
  FLOWCHART_CLIPBOARD_MIME,
  FLOWCHART_DOCUMENT_VERSION,
  clamp,
  deepClone,
  normalizeDocument,
  sanitizeCssColor,
  toFiniteNumber,
} from '../core/model.js';

const MERMAID_DIRECTIONS = { LR: 'right', RL: 'left', TD: 'down', BT: 'up' };

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function quoteMermaidLabel(label) {
  const text = String(label ?? '');
  if (!text) return '""';
  if (/[\][(){}|>"#]/.test(text)) return `"${text.replace(/"/g, '#quot;')}"`;
  return text;
}

// --- mermaid subset parser ----------------------------------------------------
// graph|flowchart LR|TD|BT|RL; node defs id[label] id(label) id[(label)]
// id{{label}} id>label]; edges -->, ---, -- label -->, -->|label|, ---|label|;
// subgraph <id> [title] ... end (subgraphs become container nodes via parentId).
// Unknown syntax throws with the 1-based line number before any mutation.

function splitStatements(text) {
  // Split on ';' and newlines, respecting quotes and bracket depth.
  const statements = [];
  let current = '';
  let depth = 0;
  let quote = null;
  let line = 1;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quote) {
      current += char;
      if (char === '\n') line += 1;
      if (char === quote && text[index - 1] !== '\\') quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      current += char;
      continue;
    }
    if ('[({'.includes(char)) depth += 1;
    if ('])}'.includes(char)) depth = Math.max(0, depth - 1);
    if ((char === ';' && depth === 0) || char === '\n') {
      statements.push({ text: current, line });
      current = '';
      if (char === '\n') line += 1;
      continue;
    }
    current += char;
  }
  if (current.trim()) statements.push({ text: current, line });
  return statements;
}

function unquote(label) {
  const trimmed = String(label ?? '').trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).replace(/#quot;/g, '"');
  }
  return trimmed;
}

// Parse one endpoint like `A["Start here"]` into { id, label, shape }.
const ENDPOINT_RE =
  /^\s*([A-Za-z0-9_][\w-]*)\s*(?:\[\(([^\]]*)\)\]|\[([^\]]*)\]|\(([^)]*)\)|\{\{([^}]*)\}\}|\{([^}]*)\}|>([^\]]*)\])?\s*$/;

function parseEndpoint(raw, line) {
  const match = ENDPOINT_RE.exec(raw);
  if (!match) {
    throw new Error(`Mermaid parse error (line ${line}): cannot parse "${raw.trim()}".`);
  }
  const id = match[1];
  const label = unquote(match[2] ?? match[3] ?? match[4] ?? match[5] ?? match[6] ?? match[7] ?? '');
  let shape = 'rect';
  if (match[2] != null) shape = 'cylinder';
  else if (match[4] != null) shape = 'circle';
  else if (match[5] != null || match[6] != null) shape = 'diamond';
  else if (match[7] != null) shape = 'flag';
  return { id, label, shape };
}

function parseConnector(rest, line) {
  if (rest.startsWith('-->|')) {
    const end = rest.indexOf('|', 4);
    if (end === -1) throw new Error(`Mermaid parse error (line ${line}): unterminated -->|...|.`);
    return { kind: 'arrow', label: rest.slice(4, end).trim(), length: end + 1 };
  }
  if (rest.startsWith('-->')) return { kind: 'arrow', label: '', length: 3 };
  if (rest.startsWith('---|')) {
    const end = rest.indexOf('|', 4);
    if (end === -1) throw new Error(`Mermaid parse error (line ${line}): unterminated ---|...|.`);
    return { kind: 'line', label: rest.slice(4, end).trim(), length: end + 1 };
  }
  if (rest.startsWith('---')) return { kind: 'line', label: '', length: 3 };
  if (rest.startsWith('--')) {
    const match = /^--\s*([^>]*?)\s*-->/.exec(rest);
    if (match) return { kind: 'arrow', label: match[1].trim(), length: match[0].length };
    throw new Error(
      `Mermaid parse error (line ${line}): unsupported connector "${rest.slice(0, 12)}".`,
    );
  }
  return null;
}

const MERMAID_SHAPES = {
  rect: 'rect',
  circle: 'circle',
  diamond: 'diamond',
  cylinder: 'rect',
  flag: 'rect',
};

export function parseMermaid(text) {
  const input = String(text ?? '');
  if (!input.trim()) throw new Error('Mermaid parse error (line 1): empty input.');
  const statements = splitStatements(input);
  let direction = 'LR';
  let headerSeen = false;
  const nodes = [];
  const edges = [];
  const nodeIds = new Set();
  const edgeIds = new Set();
  const stack = []; // subgraph contexts

  const ensureNode = (endpoint) => {
    if (!nodeIds.has(endpoint.id)) {
      nodeIds.add(endpoint.id);
      const parent = stack.length ? stack[stack.length - 1].id : null;
      const node = {
        id: endpoint.id,
        type: MERMAID_SHAPES[endpoint.shape] || 'rounded-rect',
        x: 0,
        y: 0,
        text: endpoint.label || endpoint.id,
        data: {},
      };
      if (parent) node.parentId = parent;
      nodes.push(node);
    }
    return endpoint.id;
  };

  const addEdge = (fromId, toId, conn, line) => {
    if (!fromId || !toId) {
      throw new Error(`Mermaid parse error (line ${line}): edge is missing an endpoint.`);
    }
    let id = `e-${fromId}-${toId}-${edges.length}`;
    while (edgeIds.has(id)) id = `${id}-x`;
    edgeIds.add(id);
    edges.push({
      id,
      from: { nodeId: fromId, port: 'right' },
      to: { nodeId: toId, port: 'left' },
      kind: conn.kind === 'line' ? 'line' : 'arrow',
      startMarker: 'none',
      endMarker: conn.kind === 'line' ? 'none' : 'arrow',
      strokeWidth: 2.25,
      route: 'curve',
      label: conn.label || '',
      data: {},
    });
  };

  statements.forEach(({ text: raw, line }) => {
    const stmt = raw.trim();
    if (!stmt || stmt.startsWith('%%')) return;
    const header = /^\s*(graph|flowchart)\s+(LR|TD|BT|RL)\b/i.exec(stmt);
    if (header) {
      if (headerSeen)
        throw new Error(`Mermaid parse error (line ${line}): duplicate graph header.`);
      headerSeen = true;
      direction = header[2].toUpperCase();
      return;
    }
    if (/^end\b/i.test(stmt)) {
      if (!stack.length)
        throw new Error(`Mermaid parse error (line ${line}): "end" without subgraph.`);
      stack.pop();
      return;
    }
    const subgraph = /^subgraph\s+(.+)$/i.exec(stmt);
    if (subgraph) {
      const rest = subgraph[1].trim();
      const titleMatch = /^([A-Za-z0-9_][\w-]*)\s*\[([^\]]*)\]$/.exec(rest);
      const id = titleMatch ? titleMatch[1] : rest.replace(/["']/g, '');
      const title = titleMatch ? unquote(titleMatch[2]) : id;
      if (!/^[A-Za-z0-9_][\w-]*$/.test(id)) {
        throw new Error(`Mermaid parse error (line ${line}): bad subgraph id "${id}".`);
      }
      if (nodeIds.has(id))
        throw new Error(`Mermaid parse error (line ${line}): duplicate id "${id}".`);
      nodeIds.add(id);
      const parent = stack.length ? stack[stack.length - 1].id : null;
      const node = { id, type: 'rect', x: 0, y: 0, text: title || id, data: { container: true } };
      if (parent) node.parentId = parent;
      nodes.push(node);
      stack.push({ id });
      return;
    }

    // Edge chain or single node statement.
    const dashIndex = stmt.indexOf('--');
    if (dashIndex === -1) {
      const endpoint = parseEndpoint(stmt, line);
      ensureNode(endpoint);
      return;
    }
    const leftRaw = stmt.slice(0, dashIndex);
    let rest = stmt.slice(dashIndex);
    let leftId = ensureNode(parseEndpoint(leftRaw, line));
    while (rest) {
      const conn = parseConnector(rest, line);
      if (!conn)
        throw new Error(
          `Mermaid parse error (line ${line}): bad edge near "${rest.slice(0, 12)}".`,
        );
      rest = rest.slice(conn.length);
      const nextDash = rest.indexOf('--');
      const rightRaw = (nextDash === -1 ? rest : rest.slice(0, nextDash)).trim();
      if (!rightRaw)
        throw new Error(`Mermaid parse error (line ${line}): edge is missing a target.`);
      const rightId = ensureNode(parseEndpoint(rightRaw, line));
      addEdge(leftId, rightId, conn, line);
      leftId = rightId;
      rest = nextDash === -1 ? '' : rest.slice(nextDash);
    }
  });

  if (!headerSeen) {
    throw new Error(
      'Mermaid parse error (line 1): expected "graph LR|TD|BT|RL" or "flowchart ...".',
    );
  }
  if (stack.length) {
    throw new Error(
      `Mermaid parse error: subgraph "${stack[stack.length - 1].id}" is missing "end".`,
    );
  }

  const document = {
    version: FLOWCHART_DOCUMENT_VERSION,
    viewport: { x: 0, y: 0, scale: 1 },
    nodes,
    edges,
  };
  const positions = computeLayout(document, 'tree', {
    direction: MERMAID_DIRECTIONS[direction] || 'right',
  });
  nodes.forEach((node) => {
    const position = positions.get(node.id);
    if (position) {
      node.x = position.x;
      node.y = position.y;
    }
  });
  return normalizeDocument(document);
}

// Emit the same mermaid subset from a document.
export function toMermaid(doc, options = {}) {
  const document = doc?.nodes ? doc : normalizeDocument(doc || {});
  const direction = ['LR', 'TD', 'BT', 'RL'].includes(options.direction) ? options.direction : 'LR';
  const lines = [`graph ${direction}`];
  const nodes = document.nodes || [];
  const edges = document.edges || [];
  const containers = new Set(nodes.filter((node) => node.parentId).map((node) => node.parentId));
  const emitted = new Set();

  const nodeShape = (node) => {
    const label = quoteMermaidLabel(node.text || node.id);
    if (node.type === 'circle') return `${node.id}(${label})`;
    if (node.type === 'diamond') return `${node.id}{${label}}`;
    return `${node.id}[${label}]`;
  };

  const emitNode = (node) => {
    if (emitted.has(node.id)) return;
    emitted.add(node.id);
    lines.push(`  ${nodeShape(node)}`);
  };

  nodes
    .filter((node) => containers.has(node.id))
    .forEach((container) => {
      lines.push(
        `  subgraph ${container.id}[${quoteMermaidLabel(container.text || container.id)}]`,
      );
      nodes
        .filter((node) => node.parentId === container.id)
        .forEach((child) => {
          emitNode(child);
        });
      lines.push('  end');
      emitted.add(container.id);
    });
  nodes.filter((node) => !node.parentId && !emitted.has(node.id)).forEach(emitNode);

  edges.forEach((edge) => {
    const isLine = edge.startMarker === 'none' && edge.endMarker === 'none';
    const label = edge.label ? `|${edge.label}|` : '';
    const connector = isLine ? '---' : '-->';
    lines.push(`  ${edge.from.nodeId} ${connector}${label} ${edge.to.nodeId}`);
  });

  return `${lines.join('\n')}\n`;
}

// --- DOT subset parser ----------------------------------------------------------
// digraph name { a [label="A"]; a -> b [label="x"]; a -> b -> c; }
// Node shape attrs map to built-in types; unknown statements throw with a line
// number.

const DOT_SHAPES = {
  box: 'rect',
  rect: 'rect',
  rectangle: 'rect',
  ellipse: 'circle',
  circle: 'circle',
  diamond: 'diamond',
  plaintext: 'label',
  note: 'textbox',
};

function dotStatements(text) {
  const withoutComments = String(text ?? '')
    .replace(/\/\*[\s\S]*?\*\//g, (m) => '\n'.repeat(m.split('\n').length - 1))
    .replace(/(^|\s)\/\/[^\n]*/g, '$1')
    .replace(/(^|\s)#[^\n]*/g, '$1');
  const statements = [];
  let current = '';
  let line = 1;
  let quote = null;
  // The body slice starts just after the opening '{', so we are already inside.
  let depth = 1;
  for (let index = 0; index < withoutComments.length; index += 1) {
    const char = withoutComments[index];
    if (quote) {
      current += char;
      if (char === '\n') line += 1;
      if (char === quote && withoutComments[index - 1] !== '\\') quote = null;
      continue;
    }
    if (char === '"') {
      quote = char;
      current += char;
      continue;
    }
    if (char === '{') depth += 1;
    if (char === '}') depth -= 1;
    if (char === ';' && depth >= 1) {
      statements.push({ text: current, line });
      current = '';
      continue;
    }
    if (char === '\n') {
      if (depth >= 1 && current.trim()) {
        statements.push({ text: current, line });
        current = '';
      }
      line += 1;
      continue;
    }
    current += char;
  }
  if (current.trim()) statements.push({ text: current, line });
  return { statements, withoutComments };
}

function parseDotAttrs(raw) {
  const attrs = {};
  if (!raw) return attrs;
  const attrRe = /([A-Za-z_][\w]*)\s*=\s*("([^"]*)"|[^,\]]+)/g;
  let match;
  while ((match = attrRe.exec(raw))) {
    attrs[match[1].toLowerCase()] = match[3] ?? match[2].trim();
  }
  return attrs;
}

export function parseDot(text) {
  const input = String(text ?? '');
  const header = /^\s*(?:strict\s+)?(digraph|graph)\s*([A-Za-z0-9_"]*?)\s*\{/m.exec(input);
  if (!header) throw new Error('DOT parse error (line 1): expected "digraph { ... }".');
  const directed = header[1].toLowerCase() === 'digraph';
  const bodyStart = header.index + header[0].length;
  const { statements } = dotStatements(input.slice(bodyStart));

  const nodes = [];
  const edges = [];
  const nodeIds = new Set();

  const ensureNode = (id, attrs) => {
    if (!nodeIds.has(id)) {
      nodeIds.add(id);
      const shape = attrs?.shape ? DOT_SHAPES[String(attrs.shape).toLowerCase()] : null;
      nodes.push({
        id,
        type: shape || 'rounded-rect',
        x: 0,
        y: 0,
        text: attrs?.label ?? id,
        data: {},
      });
    }
    return id;
  };

  statements.forEach(({ text: raw, line }) => {
    const stmt = raw.trim().replace(/}$/, '').trim();
    if (!stmt) return;
    if (/^(graph|node|edge|subgraph|strict)\b/i.test(stmt)) return; // default-attr statements
    const parts = stmt.split(/\s*(->|--)\s*/).filter((part) => part !== '');
    if (parts.length === 1) {
      // node statement: id [attrs]
      const match = /^([A-Za-z0-9_".][\w."-]*)\s*(?:\[(.*)\])?$/.exec(parts[0].trim());
      if (!match) throw new Error(`DOT parse error (line ${line}): cannot parse "${stmt}".`);
      const id = match[1].replace(/^"|"$/g, '');
      ensureNode(id, parseDotAttrs(match[2]));
      return;
    }
    // edge chain: id -> id -> id with optional attrs on the last segment
    let connector = null;
    const ids = [];
    const segments = stmt.split(/\s*(->|--)\s*/);
    for (let index = 0; index < segments.length; index += 1) {
      const isConnector = segments[index] === '->' || segments[index] === '--';
      if (isConnector) {
        connector = segments[index];
        continue;
      }
      ids.push(segments[index]);
    }
    if (ids.length < 2) throw new Error(`DOT parse error (line ${line}): bad edge "${stmt}".`);
    for (let index = 0; index < ids.length - 1; index += 1) {
      const fromMatch = /^([A-Za-z0-9_".][\w."-]*)\s*(?:\[(.*)\])?$/.exec(ids[index].trim());
      const toMatch = /^([A-Za-z0-9_".][\w."-]*)\s*(?:\[(.*)\])?$/.exec(ids[index + 1].trim());
      if (!fromMatch || !toMatch) {
        throw new Error(`DOT parse error (line ${line}): bad edge endpoint in "${stmt}".`);
      }
      const fromId = ensureNode(
        fromMatch[1].replace(/^"|"$/g, ''),
        parseDotAttrs(fromMatch[2]),
        line,
      );
      const toAttrs = parseDotAttrs(toMatch[2]);
      const toId = ensureNode(toMatch[1].replace(/^"|"$/g, ''), toAttrs);
      const isLine = (connector || '->') === '--' || !directed;
      edges.push({
        id: `e-${fromId}-${toId}-${edges.length}`,
        from: { nodeId: fromId, port: 'right' },
        to: { nodeId: toId, port: 'left' },
        kind: isLine ? 'line' : 'arrow',
        startMarker: 'none',
        endMarker: isLine ? 'none' : 'arrow',
        strokeWidth: 2.25,
        route: 'curve',
        label: toAttrs.label ?? '',
        data: {},
      });
    }
  });

  const document = {
    version: FLOWCHART_DOCUMENT_VERSION,
    viewport: { x: 0, y: 0, scale: 1 },
    nodes,
    edges,
  };
  const positions = computeLayout(document, 'tree', { direction: 'right' });
  nodes.forEach((node) => {
    const position = positions.get(node.id);
    if (position) {
      node.x = position.x;
      node.y = position.y;
    }
  });
  return normalizeDocument(document);
}

// --- system clipboard -----------------------------------------------------------

function clipboardAvailable() {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.clipboard?.read === 'function' &&
    typeof navigator.clipboard?.write === 'function'
  );
}

// Copy: also write the selection to the system clipboard under the custom MIME
// (feature-detected; the internal clipboard stays the source of truth).
export async function writeSystemClipboard(editor) {
  if (editor.readonly || !clipboardAvailable() || typeof ClipboardItem !== 'function') {
    return false;
  }
  const payload = editor.clipboard;
  if (!payload) return false;
  const doc = {
    version: FLOWCHART_DOCUMENT_VERSION,
    viewport: { x: 0, y: 0, scale: 1 },
    nodes:
      payload.kind === 'nodes' ? payload.data.nodes : payload.kind === 'node' ? [payload.data] : [],
    edges:
      payload.kind === 'nodes' ? payload.data.edges : payload.kind === 'edge' ? [payload.data] : [],
  };
  const json = JSON.stringify(doc);
  try {
    const item = new ClipboardItem({
      [FLOWCHART_CLIPBOARD_MIME]: new Blob([json], { type: FLOWCHART_CLIPBOARD_MIME }),
      'text/plain': new Blob([json], { type: 'text/plain' }),
    });
    await navigator.clipboard.write([item]);
    return true;
  } catch {
    return false;
  }
}

// Paste: read the custom MIME first, validate with a normalizeDocument
// dry-run, then paste with remapped ids. Returns null when the system clipboard
// is unavailable; otherwise a Promise<boolean>.
export function readSystemClipboard(editor) {
  if (editor.readonly || !clipboardAvailable()) return null;
  return (async () => {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        if (!item.types?.includes(FLOWCHART_CLIPBOARD_MIME)) continue;
        const blob = await item.getType(FLOWCHART_CLIPBOARD_MIME);
        const text = await blob.text();
        let parsed;
        try {
          parsed = JSON.parse(text);
        } catch {
          return false;
        }
        // Dry-run validation: throws before any mutation on a bad document.
        let normalized;
        try {
          normalized = normalizeDocument(parsed);
        } catch {
          return false;
        }
        if (!normalized.nodes.length && !normalized.edges.length) return false;
        editor.pasteNodeGroup({
          nodes: deepClone(normalized.nodes),
          edges: deepClone(normalized.edges),
        });
        return true;
      }
      return false;
    } catch {
      return false;
    }
  })();
}

// --- PNG export + print ----------------------------------------------------------

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Failed to rasterize the SVG export.'));
    image.src = url;
  });
}

export async function exportPng(editor, options = {}) {
  if (typeof document === 'undefined') {
    throw new Error('exportPng requires a browser DOM (canvas).');
  }
  const scale = clamp(toFiniteNumber(options.scale, 2), 0.1, 16);
  const svgText = editor.exportSvg({
    background: options.background ?? 'theme',
    padding: options.padding,
  });
  const widthMatch = /width="([\d.]+)"/.exec(svgText);
  const heightMatch = /height="([\d.]+)"/.exec(svgText);
  const width = toFiniteNumber(widthMatch?.[1], 800);
  const height = toFiniteNumber(heightMatch?.[1], 560);
  const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const image = await loadImage(url);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(width * scale));
    canvas.height = Math.max(1, Math.ceil(height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D context is unavailable.');
    const background = typeof options.background === 'string' ? options.background.trim() : '';
    if (background && background !== 'transparent' && background !== 'theme') {
      context.fillStyle = sanitizeCssColor(background) || '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function printDiagram(editor, options = {}) {
  if (typeof window === 'undefined' || typeof window.open !== 'function') return false;
  const title = String(options?.title ?? 'Flowchart');
  const svg = editor.exportSvg({
    background: options?.background ?? '#ffffff',
    padding: options?.padding,
  });
  const printWindow = window.open('', '_blank', 'width=960,height=720');
  if (!printWindow) return false;
  printWindow.document.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>${escapeXml(title)}</title>` +
      '<style>html,body{margin:0;padding:0;background:#fff}svg{display:block;max-width:100%;height:auto}' +
      '@media print{html,body{margin:0;padding:0}svg{max-width:100%;height:auto}}</style>' +
      `</head><body>${svg}</body></html>`,
  );
  printWindow.document.close();
  try {
    printWindow.focus?.();
    printWindow.print?.();
  } catch {
    /* printing is best-effort */
  }
  return true;
}

// --- install ----------------------------------------------------------------------

export function installInterop(editor) {
  editor.importMermaid = (text) => parseMermaid(text);
  editor.importDot = (text) => parseDot(text);
  editor.toMermaid = (options) => toMermaid(editor.toJSON(), options);
  editor.writeSystemClipboard = () => writeSystemClipboard(editor);
  editor.readSystemClipboard = () => readSystemClipboard(editor);
  editor.pasteSystemClipboard = () => readSystemClipboard(editor);
  editor.exportPng = (options) => exportPng(editor, options);
  editor.print = (options) => printDiagram(editor, options);
}
