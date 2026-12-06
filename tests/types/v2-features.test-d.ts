// Type-level smoke for the v2 feature surface of the published package.
// Run via `pnpm test:types` (tsc --noEmit -p tests/types/tsconfig.json) after build.
// Self-references resolve through package.json "exports" → built dist/*.d.ts.

import {
  VdFlowchartCore,
  FLOWCHART_EDGE_ROUTES,
  FLOWCHART_GRID_LINES,
  FLOWCHART_THEMES,
  FLOWCHART_CLIPBOARD_MIME,
  FLOWCHART_DEFAULT_LABELS,
  parseMermaid,
  toMermaid,
  parseDot,
  type FlowchartDocument,
  type FlowchartNode,
  type FlowchartEdge,
  type FlowchartNodePort,
  type FlowchartGridLines,
  type FlowchartTheme,
  type FlowchartLabels,
  type FlowchartCanConnect,
  type FlowchartPresenceUser,
  type FlowchartProvider,
  type FlowchartConnectEvent,
  type ExportPngOptions,
  type PrintOptions,
  type LoadOptions,
  type VdFlowchartProps,
} from '@vanduo-oss/vd3-flowchart';
import {
  BPMN_NODE_TYPES,
  bpmnPlugin,
  fromBpmnXml,
  installBpmn,
  toBpmnXml,
} from '@vanduo-oss/vd3-flowchart/bpmn';
import {
  attachYjs,
  loadYjs,
  type AttachYjsOptions,
  type YjsBinding,
} from '@vanduo-oss/vd3-flowchart/yjs';

// --- constants ---------------------------------------------------------------

const routes: readonly string[] = FLOWCHART_EDGE_ROUTES;
const routeStep: 'step' | 'bus' =
  routes.includes('step') && routes.includes('bus') ? 'step' : 'bus';
const gridLines: readonly FlowchartGridLines[] = FLOWCHART_GRID_LINES;
const themes: readonly FlowchartTheme[] = FLOWCHART_THEMES;
const mime: 'application/vnd.vd3-flowchart+json' = FLOWCHART_CLIPBOARD_MIME;
const defaultDeleteLabel: string | ((...args: unknown[]) => string) =
  FLOWCHART_DEFAULT_LABELS.delete;
void routeStep;
void gridLines;
void themes;
void mime;
void defaultDeleteLabel;

// --- document extensions -------------------------------------------------------

const port: FlowchartNodePort = { id: 'in-1', side: 'left', label: 'In 1', maxConnections: 1 };
const node: FlowchartNode = {
  id: 'n1',
  type: 'rect',
  x: 0,
  y: 0,
  width: 160,
  height: 96,
  text: 'A',
  data: {},
  parentId: 'lane',
  ports: [port],
};
const edge: FlowchartEdge = {
  id: 'e1',
  from: { nodeId: 'a', port: 'right' },
  to: { nodeId: 'b', port: 'in-1' },
  kind: 'arrow',
  startMarker: 'none',
  endMarker: 'arrow',
  strokeWidth: 2.25,
  route: 'step',
  label: '',
  data: {},
  points: [
    { x: 100, y: 40 },
    { x: 200, y: 120 },
  ],
};
const doc: FlowchartDocument = {
  version: '1.3.0',
  viewport: { x: 0, y: 0, scale: 1 },
  nodes: [node],
  edges: [edge],
};

// --- editor options + methods ----------------------------------------------------

const labels: FlowchartLabels = { delete: 'Löschen', zoomIn: () => 'Zoom in' };
const canConnect: FlowchartCanConnect = (from, to) => from.nodeId !== to.nodeId;

const editor = new VdFlowchartCore({
  element: '#app',
  snapToGrid: true,
  gridLines: 'major',
  theme: 'dark',
  labels,
  canConnect,
  autoJunction: true,
});

editor.updateOptions({ snapToGrid: false, gridLines: 'none', theme: 'auto', autoJunction: false });

const mermaidDoc: FlowchartDocument = editor.importMermaid('graph LR; A --> B');
const dotDoc: FlowchartDocument = editor.importDot('digraph { a -> b }');
const mermaidOut: string = editor.toMermaid({ direction: 'TD' });
const parsed = parseMermaid('graph TD\nA[Start] --> B{Go}\n');
const parsedDot = parseDot('digraph G { a -> b }');
const exportedMermaid: string = toMermaid(doc);
void mermaidDoc;
void dotDoc;
void mermaidOut;
void parsed;
void parsedDot;
void exportedMermaid;

const pngOptions: ExportPngOptions = { scale: 2, background: '#ffffff', padding: 16 };
const pngPromise: Promise<string> = editor.exportPng(pngOptions);
const printOptions: PrintOptions = { title: 'Chart', background: '#fff' };
const printed: boolean = editor.print(printOptions);
void pngPromise;
void printed;

const loadOptions: LoadOptions = { silent: true, fromProvider: true, preserveSelection: true };
editor.load(doc, loadOptions);

// --- collaboration seam ------------------------------------------------------------

const presence: FlowchartPresenceUser[] = [
  { id: 'u1', name: 'Ada', x: 10, y: 20, color: '#2563eb' },
];
const provider: FlowchartProvider = {
  applyRemote: (remote) => editor.load(remote, { silent: true, fromProvider: true }),
  broadcast: (change) => void change,
  onPresence: (list) => void list,
};
editor.attachProvider(provider);
editor.applyRemote(doc);
editor.setPresence(presence);
editor.detachProvider();

editor.on('connect', (payload: FlowchartConnectEvent) => {
  const err: string | undefined = payload.error;
  void err;
});

// --- ux methods ----------------------------------------------------------------------

editor.zoomToSelection();
const found: string[] = editor.find('start');
editor.markHistory('checkpoint');
editor.updateOptions({ labels: { delete: 'Supprimer' } });
void found;

// --- vue props -------------------------------------------------------------------------

const props: VdFlowchartProps = {
  snapToGrid: true,
  gridLines: 'minor',
  theme: 'light',
  labels: { delete: 'Delete' },
  canConnect: (from, to) => from.port !== to.port,
  autoJunction: false,
};
void props;

// --- bpmn subpath -------------------------------------------------------------------------

const types: readonly string[] = BPMN_NODE_TYPES;
const registered: string[] = installBpmn();
void types;
void registered;
void bpmnPlugin.name;
const fromXml: FlowchartDocument = fromBpmnXml('<definitions><process id="p"/></definitions>');
const xml: string = toBpmnXml(doc, { processId: 'process-1' });
void fromXml;
void xml;

// --- yjs subpath ----------------------------------------------------------------------------

async function bindYjs() {
  const options: AttachYjsOptions = { mapKey: 'flowchart', onPresence: (list) => void list };
  const handle: YjsBinding = await attachYjs(editor, undefined, options);
  handle.detach();
  const Y = await loadYjs();
  void Y;
}
void bindYjs;
