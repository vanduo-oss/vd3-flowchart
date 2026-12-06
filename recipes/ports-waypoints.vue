<script setup lang="ts">
import { ref } from 'vue';
import {
  VdFlowchart,
  registerNodeType,
  type FlowchartNodePort,
  type VdFlowchartDocument,
  type VdFlowchartExposed,
} from '@vanduo-oss/vd3-flowchart';
import '@vanduo-oss/vd3-flowchart/css';

// Ports v2 + waypoints + containers in one document:
// - a node TYPE port list with labels and maxConnections (multiplicity is
//   enforced by addEdge/updateEdge; rejected connects emit `connect` with
//   `{ error: 'port-full', edge: null }`);
// - per-node `node.ports` overrides the type list;
// - `edge.points` are draggable waypoints every route passes through
//   (select the edge to drag them; Alt-drag deletes; double-click a segment
//   of a waypoint edge inserts a point);
// - `node.parentId` renders the parent as a swimlane that auto-grows.

const devicePorts: FlowchartNodePort[] = [
  { id: 'in-1', side: 'left', label: 'In 1', maxConnections: 1 },
  { id: 'in-2', side: 'left', label: 'In 2' },
  { id: 'out', side: 'right', label: 'Out', maxConnections: 2 },
];

registerNodeType({
  type: 'device',
  label: 'Device',
  defaultSize: { width: 180, height: 120, text: 'Device' },
  shape: (node) => ({
    tag: 'rect',
    attrs: { x: 0, y: 0, width: node.width, height: node.height, rx: 10 },
  }),
  ports: devicePorts,
});

const editor = ref<VdFlowchartExposed | null>(null);
const document = ref<VdFlowchartDocument>({
  nodes: [
    { id: 'lane', type: 'rect', text: 'Rack A', x: 20, y: 20, width: 640, height: 260, data: { container: true } },
    { id: 'src', type: 'rect', text: 'Source', x: 60, y: 90 },
    { id: 'dev', type: 'device', text: 'Gateway', x: 320, y: 70, parentId: 'lane' },
    { id: 'dst', type: 'rect', text: 'Sink', x: 560, y: 90 },
  ],
  edges: [
    {
      id: 'e1',
      from: { nodeId: 'src', port: 'right' },
      to: { nodeId: 'dev', port: 'in-1' },
      route: 'orthogonal',
      points: [{ x: 250, y: 130 }],
    },
    { id: 'e2', from: { nodeId: 'dev', port: 'out' }, to: { nodeId: 'dst', port: 'left' }, route: 'step' },
  ],
});

function logConnect(payload: unknown) {
  // Rejected connections arrive here with { error, edge: null }.
  console.info('connect', payload);
}
</script>
<template>
  <!-- canConnect vetoes pairs (here: no self-connections); snapToGrid rounds
       drags; gridLines 'major' shows only the major grid. -->
  <VdFlowchart
    ref="editor"
    :data="document"
    :can-connect="(from, to) => from.nodeId !== to.nodeId"
    snap-to-grid
    grid-lines="major"
    auto-fit
    style="height: 420px"
    @change="document = $event.document"
    @connect="logConnect"
  />
</template>
