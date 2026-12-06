<script setup lang="ts">
import { ref } from 'vue';
import { VdFlowchart, type VdFlowchartDocument, type VdFlowchartExposed } from '@vanduo-oss/vd3-flowchart';
import { bpmnPlugin, fromBpmnXml, toBpmnXml } from '@vanduo-oss/vd3-flowchart/bpmn';
import '@vanduo-oss/vd3-flowchart/css';

// BPMN stencil via the ./bpmn subpath: `bpmnPlugin` registers the bpmn:* node
// types (events, tasks with corner glyphs, gateways, pools) through the public
// registerNodeType API — no extra dependencies. `fromBpmnXml` / `toBpmnXml`
// cover the BPMN 2.0 XML subset; participants become pool containers
// (node.parentId) and sequenceFlows become orthogonal edges.
const xml = ref(
  [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL">',
    '  <collaboration id="c1"><participant id="pool1" name="Order desk" processRef="p1" /></collaboration>',
    '  <process id="p1">',
    '    <startEvent id="start" name="Order received" />',
    '    <task id="check" name="Check stock" />',
    '    <exclusiveGateway id="gw" name="In stock?" />',
    '    <endEvent id="done" />',
    '    <sequenceFlow id="f1" sourceRef="start" targetRef="check" />',
    '    <sequenceFlow id="f2" sourceRef="check" targetRef="gw" name="checked" />',
    '    <sequenceFlow id="f3" sourceRef="gw" targetRef="done" name="yes" />',
    '  </process>',
    '</definitions>',
    '',
  ].join('\n'),
);
const error = ref('');
const editor = ref<VdFlowchartExposed | null>(null);
const document = ref<VdFlowchartDocument>({ nodes: [], edges: [] });

function importXml() {
  error.value = '';
  try {
    document.value = fromBpmnXml(xml.value);
  } catch (err) {
    error.value = String((err as Error).message || err);
  }
}

function exportXml() {
  const doc = editor.value?.getInstance()?.toJSON();
  if (doc) xml.value = toBpmnXml(doc);
}
</script>
<template>
  <div style="display: grid; grid-template-columns: 320px 1fr; gap: 8px">
    <div style="display: grid; gap: 8px; align-content: start">
      <textarea v-model="xml" rows="14" style="font-family: monospace" />
      <div>
        <button type="button" @click="importXml">Import BPMN XML</button>
        <button type="button" @click="exportXml">Export BPMN XML</button>
      </div>
      <span v-if="error" style="color: #c92a2a">{{ error }}</span>
    </div>
    <!-- bpmnPlugin registers the stencil for this editor instance. -->
    <VdFlowchart ref="editor" :data="document" :plugins="[bpmnPlugin]" auto-fit style="height: 480px"
      @change="document = $event.document" />
  </div>
</template>
