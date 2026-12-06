/**
 * Vue 3 bindings for the flowchart component — the primary export surface.
 *
 *   import { VdFlowchart } from '@vanduo-oss/vd3-flowchart';
 *   <VdFlowchart :data="doc" :readonly="false" @change="onChange" @ready="onReady" />
 *
 * The core editor stays framework-agnostic in ./core.js. SSR-safe: the editor
 * is created on mount (client) into a plain container the server can
 * pre-render.
 */
import { defineComponent, h, ref, onMounted, onBeforeUnmount, watch } from 'vue';
import { VdFlowchart as VdFlowchartCore } from './core.js';

// `ready` and `history` are forwarded from the core editor like the rest.
const FORWARDED_EVENTS = ['change', 'select', 'viewport', 'connect', 'ready', 'history'];
// Props passed to the core on creation and through updateOptions() after.
const EDITOR_OPTION_KEYS = [
  'readonly',
  'gridSize',
  'autoFit',
  'history',
  'historyLimit',
  'keyboardShortcuts',
  'snapGuides',
  'minimap',
  'autoLayout',
  'minScale',
  'maxScale',
  'minNodeSize',
  'maxNodeSize',
  'plugins',
];

export const VdFlowchart = defineComponent({
  name: 'VdFlowchart',
  props: {
    /** Flowchart document — `{ nodes, edges }`. */
    data: { type: Object, default: () => ({}) },
    /** Render as a non-editable viewer. */
    readonly: { type: Boolean, default: false },
    /** Background grid size in px. */
    gridSize: { type: Number, default: undefined },
    /** Keep the current selection across `data`-driven reloads when possible. */
    preserveSelection: { type: Boolean, default: false },
    /** Fit the view to content once the editor reports a measurable size. */
    autoFit: { type: Boolean, default: false },
    /** Enable the built-in undo/redo history (default true). */
    history: { type: Boolean, default: true },
    /** Maximum number of history entries to retain. */
    historyLimit: { type: Number, default: undefined },
    /** Keyboard model: 'mindmap' (Tab child, Enter sibling) or 'basic'. */
    keyboardShortcuts: { type: String, default: 'mindmap' },
    /** Snap dragged nodes to other nodes' edges and centres (default true). */
    snapGuides: { type: Boolean, default: true },
    /** Show the overview minimap in the canvas corner (default true). */
    minimap: { type: Boolean, default: true },
    /** Re-run the current layout after keyboard or handle insertions (default false). */
    autoLayout: { type: Boolean, default: false },
    /** Lowest camera scale. Defaults to 0.35. Set it together with maxScale. */
    minScale: { type: Number, default: undefined },
    /** Highest camera scale. Defaults to 3. Set it together with minScale. */
    maxScale: { type: Number, default: undefined },
    /** Smallest resizable-node side. Defaults to 56. Set it together with maxNodeSize. */
    minNodeSize: { type: Number, default: undefined },
    /** Largest resizable-node side. Defaults to 420. Set it together with minNodeSize. */
    maxNodeSize: { type: Number, default: undefined },
    /** Editor plugins: `{ install(editor, api) }` objects or bare functions. */
    plugins: { type: Array, default: () => [] },
  },
  emits: ['change', 'select', 'viewport', 'connect', 'ready', 'history'],
  setup(props, { emit, expose }) {
    const el = ref(null);
    let instance = null;

    const editorOptions = () =>
      Object.fromEntries(
        EDITOR_OPTION_KEYS.flatMap((key) => {
          const value = props[key];
          if (
            (key === 'minScale' ||
              key === 'maxScale' ||
              key === 'minNodeSize' ||
              key === 'maxNodeSize') &&
            value == null
          ) {
            return [];
          }
          return [[key, value]];
        }),
      );

    const create = () => {
      instance = new VdFlowchartCore({
        element: el.value,
        data: props.data,
        ...editorOptions(),
      });
      FORWARDED_EVENTS.forEach((name) => {
        instance.on(name, (payload) => emit(name, payload));
      });
    };

    onMounted(() => {
      if (typeof window === 'undefined' || !el.value) return;
      create();
    });

    // External replacements are silent; feeding change.document back is safe.
    watch(
      () => props.data,
      (next) => {
        if (instance && typeof instance.load === 'function') {
          instance.load(next, { preserveSelection: props.preserveSelection, silent: true });
        }
      },
      { deep: true },
    );
    watch(
      () => EDITOR_OPTION_KEYS.map((key) => props[key]),
      () => {
        if (instance) instance.updateOptions(editorOptions());
      },
    );

    onBeforeUnmount(() => {
      if (instance) {
        instance.destroy();
        instance = null;
      }
    });

    expose({
      getInstance: () => instance,
      undo: () => instance?.undo(),
      redo: () => instance?.redo(),
      canUndo: () => Boolean(instance?.canUndo()),
      canRedo: () => Boolean(instance?.canRedo()),
      layout: (mode, options) => instance?.layout(mode, options),
      fitNode: (nodeId, padding) => instance?.fitNode(nodeId, padding),
      setNodeColor: (nodeId, colorOrPatch) => instance?.setNodeColor(nodeId, colorOrPatch) ?? null,
      setEdgeColor: (edgeId, color) => instance?.setEdgeColor(edgeId, color) ?? null,
      setSelectionColor: (colorOrPatch) => instance?.setSelectionColor(colorOrPatch),
      clearSelectionColor: () => instance?.clearSelectionColor(),
      bringToFront: (targetId) => instance?.bringToFront(targetId),
      bringForward: (targetId) => instance?.bringForward(targetId),
      sendBackward: (targetId) => instance?.sendBackward(targetId),
      sendToBack: (targetId) => instance?.sendToBack(targetId),
      alignNodes: (alignment, nodeIds) => instance?.alignNodes(alignment, nodeIds),
      distributeNodes: (axis, nodeIds) => instance?.distributeNodes(axis, nodeIds),
      setNodeLocked: (nodeId, locked) => Boolean(instance?.setNodeLocked(nodeId, locked)),
      toggleNodeLocked: (nodeId) => Boolean(instance?.toggleNodeLocked(nodeId)),
      duplicateSelection: () => instance?.duplicateSelection() ?? null,
      copySelection: () => Boolean(instance?.copySelection()),
      pasteClipboard: () => Boolean(instance?.pasteClipboard()),
      pasteSelection: () => instance?.pasteSelection() ?? null,
      cutSelection: () => Boolean(instance?.cutSelection()),
      exportSvg: (options) => instance?.exportSvg(options) ?? '',
    });

    return () => h('div', { ref: el, class: 'vd-flowchart' });
  },
});
