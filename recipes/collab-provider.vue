<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import {
  VdFlowchart,
  type FlowchartPresenceUser,
  type FlowchartProvider,
  type VdFlowchartDocument,
  type VdFlowchartExposed,
} from '@vanduo-oss/vd3-flowchart';
import '@vanduo-oss/vd3-flowchart/css';

// Collaboration seam: attachProvider({ applyRemote, broadcast, onPresence })
// wires any transport. Every local `change` is broadcast; applyRemote loads a
// remote document silently (load(doc, { silent: true, fromProvider: true }) —
// no history entry). Presence cursors render in the overlay layer from
// setPresence([{ id, name, x, y, color? }]).
//
// For real multi-client sync use the optional ./yjs subpath:
//   import { attachYjs } from '@vanduo-oss/vd3-flowchart/yjs';
//   await attachYjs(editor.getInstance()); // needs the optional peer `yjs`
// yjs is loaded via dynamic import('yjs') only — never bundled.

const editor = ref<VdFlowchartExposed | null>(null);
const document = ref<VdFlowchartDocument>({
  nodes: [
    { id: 'a', text: 'Local node', x: 60, y: 80 },
    { id: 'b', text: 'Remote target', x: 320, y: 80 },
  ],
  edges: [{ id: 'e1', from: { nodeId: 'a', port: 'right' }, to: { nodeId: 'b', port: 'left' } }],
});
const status = ref('provider attached (in-memory demo transport)');

const provider: FlowchartProvider = {
  // Local edits are broadcast to the transport.
  broadcast: (change) => {
    // A real transport would send `change` to other peers.
    void change;
  },
  // Remote documents apply silently and never pollute undo history.
  applyRemote: (doc) => {
    editor.value?.getInstance()?.load(doc, { silent: true, fromProvider: true });
  },
  onPresence: (list: FlowchartPresenceUser[]) => {
    void list;
  },
};

function attach() {
  editor.value?.attachProvider(provider);
  // Demo: show a fake remote cursor moving.
  editor.value?.getInstance()?.setPresence([{ id: 'peer-1', name: 'Peer', x: 200, y: 140, color: '#dc2626' }]);
  status.value = 'attached — remote presence cursor rendered';
}

function simulateRemote() {
  editor.value?.getInstance()?.applyRemote({
    nodes: [{ id: 'remote', text: 'From peer', x: 200, y: 260 }],
    edges: [],
  });
  status.value = 'remote document applied silently (no undo entry)';
}

onBeforeUnmount(() => editor.value?.detachProvider());
</script>
<template>
  <div style="display: grid; gap: 8px">
    <div>
      <button type="button" @click="attach">Attach provider</button>
      <button type="button" @click="simulateRemote">Apply remote doc</button>
      <span>{{ status }}</span>
    </div>
    <VdFlowchart ref="editor" :data="document" auto-fit style="height: 420px" @change="document = $event.document" />
  </div>
</template>
