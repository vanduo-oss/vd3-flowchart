// Type-level smoke for the v2 performance surface (run via pnpm test:types).
// Resolves the package self-reference -> built dist/*.d.ts.

import {
  VdFlowchartCore,
  type ExportSvgOptions,
  type RenderOptions,
  type VdFlowchartOptions,
} from '@vanduo-oss/vd3-flowchart';

declare const editor: VdFlowchartCore;

// exportSvg gains the additive `scope` option; default stays 'all'.
const exportAll: ExportSvgOptions = { padding: 24, background: 'theme' };
const exportViewport: ExportSvgOptions = { scope: 'viewport' };
const svgString: string = editor.exportSvg(exportViewport);
const svgDefault: string = editor.exportSvg(exportAll);

// Render batching surface.
const renderOptions: RenderOptions = { scene: true, inspector: false, json: false };
editor.scheduleRender(renderOptions);
editor.flushRender();

// Worker layout option + async layout.
const options: VdFlowchartOptions = { layoutInWorker: true };
const optionsUrl: VdFlowchartOptions = { layoutInWorker: '/dist/layout-worker.js' };
const workerFlag: boolean | string = editor.layoutInWorker;
const layoutPromise: Promise<VdFlowchartCore> = editor.layoutAsync('grid', { fit: true });
const layoutSync: VdFlowchartCore = editor.layout('tree');

export { svgString, svgDefault, options, optionsUrl, workerFlag, layoutPromise, layoutSync };
