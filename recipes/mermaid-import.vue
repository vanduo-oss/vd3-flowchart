<script setup lang="ts">
import { ref } from 'vue';
import {
  VdFlowchart,
  type VdFlowchartDocument,
  type VdFlowchartExposed,
} from '@vanduo-oss/vd3-flowchart';
import '@vanduo-oss/vd3-flowchart/css';

// Mermaid interop: `importMermaid(text)` parses the graph LR/TD/BT/RL subset
// (node shapes, labeled edges, subgraphs as containers) and returns a
// document — load it into `data` to render. `toMermaid()` emits the same
// subset from the current document. Parse errors throw with a line number
// before any document mutation, so they are safe to surface in the UI.
const mermaid = ref(
  ['graph LR', '  subgraph Approval[Approval]', '    A[Start] --> B{Decision}', '  end', '  B -->|yes| C[End]', ''].join(
    '\n',
  ),
);
const error = ref('');
const editor = ref<VdFlowchartExposed | null>(null);
const document = ref<VdFlowchartDocument>({ nodes: [], edges: [] });

function importMermaid() {
  error.value = '';
  try {
    const doc = editor.value?.importMermaid(mermaid.value);
    if (doc) document.value = doc;
  } catch (err) {
    error.value = String((err as Error).message || err);
  }
}

function exportMermaid() {
  mermaid.value = editor.value?.toMermaid() ?? '';
}
</script>
<template>
  <div style="display: grid; gap: 8px">
    <textarea v-model="mermaid" rows="6" style="font-family: monospace" />
    <div>
      <button type="button" @click="importMermaid">Import mermaid</button>
      <button type="button" @click="exportMermaid">Export mermaid</button>
      <span v-if="error" style="color: #c92a2a">{{ error }}</span>
    </div>
    <VdFlowchart ref="editor" :data="document" auto-fit style="height: 420px" @change="document = $event.document" />
  </div>
</template>
