// Hand-written declarations for the `@vanduo-oss/vd3-flowchart/bpmn` subpath.

import type { FlowchartDocument, FlowchartPluginApi, VdFlowchart } from './core';

/** BPMN node type names registered by installBpmn(). */
export const BPMN_NODE_TYPES: readonly string[];

/**
 * Register the BPMN stencil (events, tasks, gateways, pools) through the
 * public registerNodeType API. Pass a plugin `api` or nothing (global registry).
 */
export function installBpmn(api?: FlowchartPluginApi): string[];

/** Ready-made editor plugin: `<VdFlowchart :plugins="[bpmnPlugin]" />`. */
export const bpmnPlugin: {
  name: string;
  install(editor: VdFlowchart, api: FlowchartPluginApi): void;
};

/** BPMN XML subset -> flowchart document (requires DOMParser). */
export function fromBpmnXml(xml: string): FlowchartDocument;

/** Flowchart document -> BPMN XML subset (common tasks/gateways/events/pools). */
export function toBpmnXml(
  doc: Partial<FlowchartDocument>,
  options?: { processId?: string },
): string;
