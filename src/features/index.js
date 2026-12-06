// v2 features install: wires the feature modules onto an editor instance.
// Everything here is additive — assigned as own instance properties, so the
// pinned VdFlowchart prototype surface is unchanged.

import { installInterop } from './interop.js';
import { installCollab } from './collab.js';
import { installUx } from './ux.js';
import { syncContainerBounds } from './containers.js';

export function installFeatures(editor, options = {}) {
  installInterop(editor);
  installCollab(editor);
  installUx(editor);
  // Containers auto-grow on every scene render.
  editor.syncContainerBounds = () => syncContainerBounds(editor);
  return editor;
}

export { parseMermaid, toMermaid, parseDot } from './interop.js';
export { attachProvider, detachProvider, renderPresence, presenceColor } from './collab.js';
export { zoomToSelection, find, markHistory, applyTheme, syncChromeLabels } from './ux.js';
export { syncContainerBounds, clampChildToParent, getChildrenByParent, isContainerNode } from './containers.js';
