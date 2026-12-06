// BPMN 2.0 stencil + XML subset for @vanduo-oss/vd3-flowchart — subpath export
// `@vanduo-oss/vd3-flowchart/bpmn`. No runtime dependencies: the stencil
// registers through the public registerNodeType API and the XML subset uses
// the platform DOMParser when available (jsdom/browsers); `toBpmnXml` is a
// plain string builder.
//
//   import { installBpmn, bpmnPlugin, toBpmnXml, fromBpmnXml } from '@vanduo-oss/vd3-flowchart/bpmn';
//   installBpmn();                    // or <VdFlowchart :plugins="[bpmnPlugin]">
//   editor.load(fromBpmnXml(xml));    // BPMN XML subset -> document
//   toBpmnXml(editor.toJSON());       // document -> BPMN XML subset

import {
  FLOWCHART_DOCUMENT_VERSION,
  normalizeDocument,
  registerNodeType,
  svgEl,
} from './core/model.js';
// Side-effect import: registers the built-in node types into this module
// graph. The /bpmn subpath is bundled as its own entry, so without this the
// registry here would be empty and fromBpmnXml -> normalizeDocument would
// have no default sizes to fall back to.
import './core/nodes.js';

export const BPMN_NODE_TYPES = [
  'bpmn:start-event',
  'bpmn:end-event',
  'bpmn:intermediate-event',
  'bpmn:task',
  'bpmn:user-task',
  'bpmn:service-task',
  'bpmn:exclusive-gateway',
  'bpmn:parallel-gateway',
  'bpmn:pool',
];

// --- stencil -------------------------------------------------------------------

function eventShape(node, thick) {
  const circle = svgEl('ellipse', {
    cx: node.width / 2,
    cy: node.height / 2,
    rx: node.width / 2,
    ry: node.height / 2,
  });
  circle.style.strokeWidth = thick ? '4px' : '1.5px';
  return circle;
}

function taskShape(node) {
  const group = svgEl('g', {});
  group.appendChild(
    svgEl('rect', {
      x: 0,
      y: 0,
      width: node.width,
      height: node.height,
      rx: 8,
      ry: 8,
    }),
  );
  // Corner type glyph (BPMN task marker) in the top-left corner.
  const kind = node.data?.bpmnType || node.type;
  const gx = 7;
  const gy = 7;
  const glyph = svgEl('path', {
    class: 'vd-flowchart-bpmn-glyph',
    d:
      kind === 'bpmn:user-task'
        ? // person: head + shoulders
          `M ${gx + 4} ${gy} a 2 2 0 1 1 0.1 0 M ${gx} ${gy + 8} a 4 4 0 0 1 8 0`
        : kind === 'bpmn:service-task'
          ? // gear-ish: circle + spokes
            `M ${gx + 4} ${gy + 4} m -3 0 a 3 3 0 1 0 6 0 a 3 3 0 1 0 -6 0 M ${gx + 4} ${gy} V ${gy + 8} M ${gx} ${gy + 4} H ${gx + 8}`
          : // plain task: small outlined square
            `M ${gx} ${gy} h 8 v 8 h -8 Z`,
    fill: 'none',
    'stroke-width': 1.4,
  });
  group.appendChild(glyph);
  return group;
}

function gatewayShape(node, glyph) {
  const group = svgEl('g', {});
  group.appendChild(
    svgEl('polygon', {
      points: `${node.width / 2},0 ${node.width},${node.height / 2} ${node.width / 2},${node.height} 0,${node.height / 2}`,
    }),
  );
  const cx = node.width / 2;
  const cy = node.height / 2;
  const s = Math.min(node.width, node.height) * 0.22;
  group.appendChild(
    svgEl('path', {
      class: 'vd-flowchart-bpmn-glyph',
      d:
        glyph === 'plus'
          ? `M ${cx - s} ${cy} H ${cx + s} M ${cx} ${cy - s} V ${cy + s}`
          : `M ${cx - s} ${cy - s} L ${cx + s} ${cy + s} M ${cx + s} ${cy - s} L ${cx - s} ${cy + s}`,
      'stroke-width': 2.2,
      fill: 'none',
    }),
  );
  return group;
}

function poolShape(node) {
  const rect = svgEl('rect', {
    x: 0,
    y: 0,
    width: node.width,
    height: node.height,
    rx: 4,
    ry: 4,
  });
  rect.style.strokeDasharray = '8 5';
  return rect;
}

// Register the BPMN stencil. Accepts the plugin `api` (from install(editor,
// api)) or nothing (registers globally); returns the list of type names.
export function installBpmn(api) {
  const register = api?.registerNodeType ? api.registerNodeType : registerNodeType;
  register({
    type: 'bpmn:start-event',
    label: 'Start event',
    defaultSize: { width: 36, height: 36, text: '' },
    minWidth: 36,
    minHeight: 36,
    maxWidth: 36,
    maxHeight: 36,
    resizable: false,
    textEditable: false,
    shape: (node) => eventShape(node, false),
    ports: ['top', 'right', 'bottom', 'left'],
  });
  register({
    type: 'bpmn:end-event',
    label: 'End event',
    defaultSize: { width: 36, height: 36, text: '' },
    minWidth: 36,
    minHeight: 36,
    maxWidth: 36,
    maxHeight: 36,
    resizable: false,
    textEditable: false,
    shape: (node) => eventShape(node, true),
    ports: ['top', 'right', 'bottom', 'left'],
  });
  register({
    type: 'bpmn:intermediate-event',
    label: 'Intermediate event',
    defaultSize: { width: 36, height: 36, text: '' },
    minWidth: 36,
    minHeight: 36,
    maxWidth: 36,
    maxHeight: 36,
    resizable: false,
    textEditable: false,
    shape: (node) => {
      const outer = eventShape(node, false);
      const inner = svgEl('ellipse', {
        cx: node.width / 2,
        cy: node.height / 2,
        rx: node.width / 2 - 4,
        ry: node.height / 2 - 4,
        fill: 'none',
      });
      const group = svgEl('g', {});
      group.appendChild(outer);
      group.appendChild(inner);
      return group;
    },
    ports: ['top', 'right', 'bottom', 'left'],
  });
  for (const type of ['bpmn:task', 'bpmn:user-task', 'bpmn:service-task']) {
    register({
      type,
      label: type.replace('bpmn:', '').replace('-', ' '),
      defaultSize: { width: 160, height: 96, text: type.replace('bpmn:', '') },
      shape: taskShape,
    });
  }
  register({
    type: 'bpmn:exclusive-gateway',
    label: 'Exclusive gateway',
    defaultSize: { width: 48, height: 48, text: '' },
    minWidth: 48,
    minHeight: 48,
    resizable: false,
    textEditable: false,
    shape: (node) => gatewayShape(node, 'x'),
  });
  register({
    type: 'bpmn:parallel-gateway',
    label: 'Parallel gateway',
    defaultSize: { width: 48, height: 48, text: '' },
    minWidth: 48,
    minHeight: 48,
    resizable: false,
    textEditable: false,
    shape: (node) => gatewayShape(node, 'plus'),
  });
  register({
    type: 'bpmn:pool',
    label: 'Pool',
    defaultSize: { width: 420, height: 220, text: 'Pool' },
    shape: poolShape,
  });
  return [...BPMN_NODE_TYPES];
}

// Usable directly as an editor plugin: <VdFlowchart :plugins="[bpmnPlugin]" />.
export const bpmnPlugin = {
  name: 'bpmn-stencil',
  install(_editor, api) {
    installBpmn(api);
  },
};

// --- BPMN XML subset -------------------------------------------------------------
// In:  <definitions><collaboration><participant id name processRef/></collaboration>
//      <process id> <startEvent|endEvent|task|userTask|serviceTask|exclusiveGateway|
//      parallelGateway id name/> <sequenceFlow id sourceRef targetRef name/> </process>
//      </definitions>
// Out: the same subset. Pools become container nodes (parentId); flow elements
// of a participant's process become children of its pool.

const XML_FLOW_ELEMENTS = {
  startevent: { type: 'bpmn:start-event' },
  endevent: { type: 'bpmn:end-event' },
  intermediatecatchevent: { type: 'bpmn:intermediate-event' },
  task: { type: 'bpmn:task' },
  usertask: { type: 'bpmn:user-task' },
  servicetask: { type: 'bpmn:service-task' },
  scripttask: { type: 'bpmn:task' },
  exclusivegateway: { type: 'bpmn:exclusive-gateway' },
  parallelgateway: { type: 'bpmn:parallel-gateway' },
  inclusivegateway: { type: 'bpmn:exclusive-gateway' },
};

const XML_TYPE_TO_TAG = {
  'bpmn:start-event': 'startEvent',
  'bpmn:end-event': 'endEvent',
  'bpmn:intermediate-event': 'intermediateCatchEvent',
  'bpmn:task': 'task',
  'bpmn:user-task': 'userTask',
  'bpmn:service-task': 'serviceTask',
  'bpmn:exclusive-gateway': 'exclusiveGateway',
  'bpmn:parallel-gateway': 'parallelGateway',
};

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function parseXml(text) {
  if (typeof DOMParser !== 'function') {
    throw new Error('fromBpmnXml requires DOMParser (browser or jsdom); toBpmnXml works anywhere.');
  }
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(String(text ?? ''), 'application/xml');
  const error = xmlDoc.querySelector('parsererror');
  if (error) {
    throw new Error(
      `BPMN XML parse error: ${error.textContent?.slice(0, 120) || 'malformed XML'}.`,
    );
  }
  return xmlDoc;
}

function childrenOf(element, localName) {
  return [...element.children].filter(
    (child) => child.localName?.toLowerCase() === localName.toLowerCase(),
  );
}

export function fromBpmnXml(xml) {
  const xmlDoc = parseXml(xml);
  const definitions =
    xmlDoc.documentElement?.localName?.toLowerCase() === 'definitions'
      ? xmlDoc.documentElement
      : xmlDoc.querySelector('definitions');
  if (!definitions) throw new Error('BPMN XML parse error: missing <definitions> root.');

  // Participants -> pool container nodes; processRef -> process element.
  const pools = []; // { id, name, processRef, nodeId }
  const processPool = new Map(); // processId -> pool nodeId
  for (const collaboration of childrenOf(definitions, 'collaboration')) {
    for (const participant of childrenOf(collaboration, 'participant')) {
      const pool = {
        id: participant.getAttribute('id') || `pool-${pools.length + 1}`,
        name: participant.getAttribute('name') || '',
        processRef: participant.getAttribute('processRef') || '',
      };
      pools.push(pool);
      if (pool.processRef) processPool.set(pool.processRef, pool.id);
    }
  }
  const processes = childrenOf(definitions, 'process');
  if (!processes.length) {
    throw new Error('BPMN XML parse error: no <process> element found.');
  }

  const nodes = [];
  const edges = [];
  const nodeIds = new Set();

  pools.forEach((pool, index) => {
    const nodeId = pool.id;
    nodeIds.add(nodeId);
    nodes.push({
      id: nodeId,
      type: 'bpmn:pool',
      x: 40 + index * 460,
      y: 40,
      width: 420,
      height: 220,
      text: pool.name || pool.id,
      data: { container: true, bpmn: true },
    });
  });

  const ensureFlowNode = (element, fallbackIndex) => {
    const id = element.getAttribute('id') || `node-${fallbackIndex}`;
    if (nodeIds.has(id)) return id;
    const tag = element.localName.toLowerCase();
    const mapping = XML_FLOW_ELEMENTS[tag];
    if (!mapping) return null;
    nodeIds.add(id);
    const processId = element.closest('process')?.getAttribute('id') || '';
    const poolId = processPool.get(processId);
    const node = {
      id,
      type: mapping.type,
      x: 0,
      y: 0,
      text: element.getAttribute('name') || '',
      data: { bpmn: true, bpmnType: mapping.type },
    };
    if (poolId) node.parentId = poolId;
    nodes.push(node);
    return id;
  };

  let flowIndex = 0;
  processes.forEach((process) => {
    [...process.children].forEach((element) => {
      const tag = element.localName.toLowerCase();
      if (XML_FLOW_ELEMENTS[tag]) {
        ensureFlowNode(element, flowIndex++);
      } else if (tag === 'sequenceflow') {
        const sourceRef = element.getAttribute('sourceRef');
        const targetRef = element.getAttribute('targetRef');
        if (!sourceRef || !targetRef) return;
        edges.push({
          id: element.getAttribute('id') || `flow-${edges.length + 1}`,
          from: { nodeId: sourceRef, port: 'right' },
          to: { nodeId: targetRef, port: 'left' },
          kind: 'arrow',
          startMarker: 'none',
          endMarker: 'arrow',
          strokeWidth: 2.25,
          route: 'orthogonal',
          label: element.getAttribute('name') || '',
          data: { bpmn: true },
        });
      }
    });
  });

  const document = {
    version: FLOWCHART_DOCUMENT_VERSION,
    viewport: { x: 0, y: 0, scale: 1 },
    nodes,
    edges,
  };
  // Simple deterministic positions: flow nodes in a row (pools keep their
  // column); containers auto-grow around their children at render.
  let cursorX = 60;
  let cursorY = 60;
  nodes.forEach((node) => {
    if (node.type === 'bpmn:pool') return;
    if (node.parentId) return;
    node.x = cursorX;
    node.y = cursorY;
    cursorX += 220;
    if (cursorX > 1200) {
      cursorX = 60;
      cursorY += 160;
    }
  });
  // Children inside pools: a row inside the pool rect.
  pools.forEach((pool) => {
    const kids = nodes.filter((node) => node.parentId === pool.id);
    let x = 80;
    const y = 88;
    kids.forEach((kid) => {
      kid.x = x;
      kid.y = y;
      x += kid.type.includes('gateway') || kid.type.includes('event') ? 80 : 200;
    });
  });
  return normalizeDocument(document);
}

export function toBpmnXml(doc, options = {}) {
  installBpmn();
  const document = normalizeDocument(doc || {});
  const processId = options.processId || 'process-1';
  const pools = document.nodes.filter(
    (node) => node.type === 'bpmn:pool' || node.data?.bpmnPool === true,
  );
  const lines = [];
  lines.push('<?xml version="1.0" encoding="UTF-8"?>');
  lines.push(
    `<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="definitions-1" targetNamespace="http://vanduo.dev/bpmn">`,
  );
  if (pools.length) {
    lines.push('  <collaboration id="collaboration-1">');
    pools.forEach((pool, index) => {
      const processRef = `process-${index + 1}`;
      lines.push(
        `    <participant id="${escapeXml(pool.id)}" name="${escapeXml(pool.text || pool.id)}" processRef="${processRef}" />`,
      );
    });
    lines.push('  </collaboration>');
  }

  const emitProcess = (processElementId, nodes, edges) => {
    lines.push(`  <process id="${escapeXml(processElementId)}" isExecutable="false">`);
    nodes.forEach((node) => {
      if (node.type === 'bpmn:pool') return;
      const tag = XML_TYPE_TO_TAG[node.type];
      if (!tag) return;
      const name = node.text ? ` name="${escapeXml(node.text)}"` : '';
      lines.push(`    <${tag} id="${escapeXml(node.id)}"${name} />`);
    });
    edges.forEach((edge) => {
      const name = edge.label ? ` name="${escapeXml(edge.label)}"` : '';
      lines.push(
        `    <sequenceFlow id="${escapeXml(edge.id)}" sourceRef="${escapeXml(edge.from.nodeId)}" targetRef="${escapeXml(edge.to.nodeId)}"${name} />`,
      );
    });
    lines.push('  </process>');
  };

  if (pools.length) {
    pools.forEach((pool, index) => {
      const kids = document.nodes.filter((node) => node.parentId === pool.id);
      const kidIds = new Set(kids.map((node) => node.id));
      const edges = document.edges.filter(
        (edge) => kidIds.has(edge.from.nodeId) && kidIds.has(edge.to.nodeId),
      );
      emitProcess(`process-${index + 1}`, [...kids, pool], edges);
    });
    const outside = document.nodes.filter(
      (node) => node.type !== 'bpmn:pool' && !pools.some((pool) => node.parentId === pool.id),
    );
    if (outside.length) {
      const ids = new Set(outside.map((node) => node.id));
      emitProcess(
        processId,
        outside,
        document.edges.filter((edge) => ids.has(edge.from.nodeId) && ids.has(edge.to.nodeId)),
      );
    }
  } else {
    emitProcess(processId, document.nodes, document.edges);
  }
  lines.push('</definitions>');
  return `${lines.join('\n')}\n`;
}
