// Hand-written declarations for the `@vanduo-oss/vd3-flowchart/yjs` subpath.
// yjs is an optional peer, loaded only via dynamic import('yjs').

import type { VdFlowchart } from './core';

export interface AttachYjsOptions {
  /** Shared map key inside the Y.Doc (default 'flowchart'). */
  mapKey?: string;
  /** Optional Yjs Awareness instance for presence cursors. */
  awareness?: unknown;
  /** Called when presence lists change. */
  onPresence?: (list: unknown[]) => void;
}

export interface YjsBinding {
  /** The Y.Doc this binding is attached to. */
  ydoc: unknown;
  /** The shared map holding the flowchart document under `mapKey`. */
  map: unknown;
  /** Detach all observers and the provider seam. */
  detach(): void;
}

/**
 * Bind an editor to a Y.Doc. When `ydoc` is omitted, a new one is created via
 * dynamic `import('yjs')` (the optional peer must be installed then). Local
 * changes are written to `ydoc.getMap('flowchart').document`; remote updates
 * apply through load(doc, { silent: true, fromProvider: true }).
 */
export function attachYjs(
  editor: VdFlowchart,
  ydoc?: unknown,
  options?: AttachYjsOptions,
): Promise<YjsBinding>;

/** Load the optional 'yjs' peer via dynamic import (rejects with guidance when absent). */
export function loadYjs(): Promise<unknown>;
