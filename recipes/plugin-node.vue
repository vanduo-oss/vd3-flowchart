<script setup lang="ts">
import { ref } from 'vue';
import {
  VdFlowchart,
  registerNodeType,
  type FlowchartPlugin,
  type VdFlowchartDocument,
  type VdFlowchartExposed,
} from '@vanduo-oss/vd3-flowchart';
import '@vanduo-oss/vd3-flowchart/css';

// A custom "hex" node type, registered through the same public API the
// built-ins use. `shape` returns an SVG descriptor; `ports` limits the
// connection handles to top/bottom.
registerNodeType({
  type: 'hex',
  label: 'Hex',
  defaultSize: { width: 160, height: 100, text: 'Hex' },
  shape: (node) => ({
    tag: 'polygon',
    attrs: {
      points: `${node.width / 2},0 ${node.width},${node.height / 2} ${node.width / 2},${node.height} 0,${node.height / 2}`,
    },
  }),
  ports: ['top', 'bottom'],
});

// Plugins install once per editor via the `plugins` prop (or the core
// `plugins` option). `api` carries the register* functions.
const hexPlugin: FlowchartPlugin = {
  name: 'hex-plugin',
  install(editor, api) {
    api.registerNodeType({
      type: 'hex',
      label: 'Hex',
      defaultSize: { width: 160, height: 100, text: 'Hex' },
      shape: (node) => ({
        tag: 'polygon',
        attrs: {
          points: `${node.width / 2},0 ${node.width},${node.height / 2} ${node.width / 2},${node.height} 0,${node.height / 2}`,
        },
      }),
      ports: ['top', 'bottom'],
    });
    // Middleware: veto deletions of hex nodes.
    editor.on('beforeChange', ({ reason, patch }) => {
      if (reason === 'node:remove') return false;
      return undefined;
    });
  },
};

const editor = ref<VdFlowchartExposed | null>(null);
const document = ref<VdFlowchartDocument>({
  nodes: [
    { id: 'start', text: 'Start', x: 40, y: 120 },
    { id: 'hex1', type: 'hex', text: 'Custom shape', x: 300, y: 100 },
  ],
  edges: [{ id: 'next', from: { nodeId: 'start', port: 'right' }, to: { nodeId: 'hex1', port: 'left' } }],
});
</script>
<template>
  <VdFlowchart ref="editor" :data="document" :plugins="[hexPlugin]" auto-fit style="height: 480px"
    @change="document = $event.document" />
</template>
