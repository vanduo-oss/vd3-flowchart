// Type-level smoke for the v2 plugin API + migrators on the published surface.
// Run via `pnpm test:types` (tsc --noEmit -p tests/types/tsconfig.json) after build.

import {
  VdFlowchartCore,
  VdFlowchart as VdFlowchartVue,
  registerNodeType,
  registerEdgeRoute,
  registerLayout,
  registerTool,
  registerMigration,
  migrateDocument,
  type FlowchartPlugin,
  type FlowchartNodeTypeDefinition,
  type FlowchartDocument,
  type FlowchartBeforeChangeEvent,
  type MigrateDocumentResult,
  type VdFlowchartProps,
} from '@vanduo-oss/vd3-flowchart';

const hexNode: FlowchartNodeTypeDefinition = {
  type: 'hex',
  label: 'Hexagon',
  defaultSize: { width: 160, height: 100, text: 'Hex' },
  resizable: true,
  textEditable: true,
  shape: (node) => ({
    tag: 'polygon',
    attrs: { points: `${node.width / 2},0 ${node.width},50` },
  }),
  ports: ['top', 'bottom'],
};
registerNodeType(hexNode);
registerEdgeRoute('step', (from, to) => [from.point, { x: to.point.x, y: from.point.y }, to.point]);
registerLayout(
  'force',
  (doc) => new Map(doc.nodes?.map((n) => [String(n.id), { x: 0, y: 0 }]) ?? []),
);
registerTool('stamp', { label: 'Stamp', onActivate: (editor) => editor.deselect() });
registerMigration('1.3.0', '1.4.0', (doc) => ({ ...doc, version: '1.4.0' }));

const migrated: MigrateDocumentResult = migrateDocument({ version: '1.3.0', nodes: [], edges: [] });
const warnings: string[] = migrated.warnings;
const doc: FlowchartDocument = migrated.document;

const plugin: FlowchartPlugin = {
  name: 'hex-plugin',
  install(editor, api) {
    api.registerNodeType(hexNode);
    editor.on('beforeChange', (event: FlowchartBeforeChangeEvent) => {
      if (event.reason === 'node:remove') return false;
      return undefined;
    });
    editor.on('afterRender', () => undefined);
    editor.on('beforeExport', (svgRoot) => {
      svgRoot.setAttribute('data-x', '1');
    });
  },
};

const editor = new VdFlowchartCore({ element: '#app', plugins: [plugin] });
editor.load({ version: '1.3.0', nodes: [], edges: [] }, { migrate: true, silent: true });
editor.updateOptions({ plugins: [plugin] });
editor.layout('force');
editor.addNode({ type: 'hex', text: 'custom' });
editor.addEdge({ from: 'a', to: 'b', route: 'step' });

const props: VdFlowchartProps = { data: { nodes: [], edges: [] }, plugins: [plugin] };
void VdFlowchartVue;
void warnings;
void doc;
void props;
