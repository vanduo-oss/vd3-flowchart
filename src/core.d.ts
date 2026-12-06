// Type definitions for the framework-agnostic flowchart editor core.
// Hand-written to mirror the runtime in ./core.js (the vanilla auto-init layer
// has been excised).

export type FlowchartNodeType =
  'rounded-rect' | 'rect' | 'diamond' | 'circle' | 'textbox' | 'label' | 'junction' | (string & {}); // plugin-registered node types

// The four side ports, plus (ports v2) any named port id declared by a node
// type's port list or a per-node `node.ports` override.
export type FlowchartPort = 'top' | 'right' | 'bottom' | 'left' | (string & {});
export type FlowchartEdgeMarker = 'none' | 'arrow' | 'dot';
export type FlowchartEdgeRoute =
  'curve' | 'straight' | 'orthogonal' | 'step' | 'bus' | (string & {});
/** Grid line visibility: 'none' | 'minor' | 'major' (default 'minor'). */
export type FlowchartGridLines = 'none' | 'minor' | 'major';
/** Shell theme: 'light' | 'dark' | 'auto' (data-theme; 'auto' uses the CSS cascade). */
export type FlowchartTheme = 'light' | 'dark' | 'auto';
export type FlowchartEdgeStrokeStyle = 'solid' | 'dashed' | 'dotted' | 'animated';
export type FlowchartEdgeKind = 'line' | 'arrow';
export type FlowchartDirection = 'right' | 'left' | 'up' | 'down';
export type LayoutMode = 'tree' | 'radial' | 'grid' | (string & {});
export type FlowchartColorPreset =
  | 'default'
  | 'primary'
  | 'secondary'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'violet'
  | 'teal'
  | 'orange'
  | 'pink'
  | 'neutral';
export type FlowchartNodeAlignment = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';
export type FlowchartDistributeAxis = 'horizontal' | 'vertical';
/**
 * `'mindmap'` (default): Tab adds a child, Enter adds a sibling, F2/Space or
 * typing edits. `'basic'`: Enter edits and Tab moves focus as usual.
 */
export type FlowchartKeyboardShortcuts = 'mindmap' | 'basic';

export interface FlowchartViewport {
  x: number;
  y: number;
  scale: number;
}

export interface FlowchartNode {
  id: string;
  type: FlowchartNodeType;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  data: Record<string, unknown>;
  /** Present (and true) only on collapsed nodes; document format 1.4.0. */
  collapsed?: true;
  /** Named theme-adaptive color preset (omitted when `'default'`). */
  color?: Exclude<FlowchartColorPreset, 'default'>;
  /** Custom CSS fill override for the node shape. */
  fill?: string;
  /** Custom CSS stroke override for the node shape. */
  stroke?: string;
  /** Custom CSS fill override for the node text label. */
  textColor?: string;
  /** Present (and true) only when the node is locked against drag/resize/delete. */
  locked?: true;
  /** Container/swimlane parent (omitted at top level); the parent renders as a lane. */
  parentId?: string;
  /** Per-instance port override (ports v2); wins over the type's port list. */
  ports?: FlowchartNodePort[];
}

export interface FlowchartEndpoint {
  nodeId: string;
  port: FlowchartPort;
}

export interface FlowchartEdge {
  id: string;
  from: FlowchartEndpoint;
  to: FlowchartEndpoint;
  kind: FlowchartEdgeKind;
  startMarker: FlowchartEdgeMarker;
  endMarker: FlowchartEdgeMarker;
  strokeWidth: number;
  route: FlowchartEdgeRoute;
  label: string;
  data: Record<string, unknown>;
  /** Named preset or custom CSS color (omitted when default). */
  color?: Exclude<FlowchartColorPreset, 'default'> | string;
  /** Stroke pattern style (omitted when `'solid'`). */
  strokeStyle?: Exclude<FlowchartEdgeStrokeStyle, 'solid'>;
  /** Draggable waypoints the route passes through (omitted when empty; 2dp). */
  points?: Array<{ x: number; y: number }>;
}

export interface FlowchartNodeColorPatch {
  color?: FlowchartColorPreset | string | null;
  fill?: string | null;
  stroke?: string | null;
  textColor?: string | null;
}

export interface ExportSvgOptions {
  /** Padding in world units around visible content (default 32). */
  padding?: number;
  /** Optional background color (`'transparent'`, `'theme'`, or CSS color). */
  background?: string;
  /**
   * Export scope: `'all'` (default) serializes the full graph regardless of
   * viewport culling; `'viewport'` crops the export to the current viewport.
   */
  scope?: 'all' | 'viewport';
}

export interface FlowchartDocument {
  version: string;
  viewport: FlowchartViewport;
  nodes: FlowchartNode[];
  edges: FlowchartEdge[];
}

/** Snapshot delivered by the `select` event and `getSelectionSnapshot()`. */
export type FlowchartSelection =
  | { kind: 'node'; id: string; node: FlowchartNode }
  | { kind: 'edge'; id: string; edge: FlowchartEdge };

/** Reference to an anchor node for relative placement. */
export interface FlowchartRelativeTo {
  node?: string;
  nodeId?: string;
  id?: string;
  direction?: FlowchartDirection;
  distance?: number;
  /** Angle in degrees, screen space (0 = right, 90 = down). Overrides direction. */
  angle?: number;
}

export interface FlowchartNodeInput {
  id?: string;
  type?: FlowchartNodeType;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  text?: string;
  data?: Record<string, unknown>;
  collapsed?: boolean;
  color?: FlowchartColorPreset | string | null;
  fill?: string | null;
  stroke?: string | null;
  textColor?: string | null;
  locked?: boolean;
  /** Container/swimlane parent id (renders the parent as a lane). */
  parentId?: string | null;
  /** Per-instance port override (ports v2). */
  ports?: Array<FlowchartPort | FlowchartNodePort> | null;
  /** Place relative to another node instead of at the viewport center. */
  relativeTo?: string | FlowchartRelativeTo;
}

export interface FlowchartEndpointInput {
  nodeId?: string;
  /** Side port or a named port id declared by the node's type / node.ports. */
  port?: FlowchartPort | string;
}

export interface FlowchartEdgeInput {
  id?: string;
  from?: string | FlowchartEndpointInput;
  to?: string | FlowchartEndpointInput;
  /** Infer omitted ports from node geometry. */
  autoPort?: boolean;
  kind?: FlowchartEdgeKind;
  startMarker?: FlowchartEdgeMarker;
  endMarker?: FlowchartEdgeMarker;
  strokeWidth?: number;
  route?: FlowchartEdgeRoute;
  label?: string;
  color?: FlowchartColorPreset | string | null;
  strokeStyle?: FlowchartEdgeStrokeStyle | null;
  /** Draggable waypoints the route passes through. */
  points?: Array<{ x: number; y: number }> | null;
  data?: Record<string, unknown>;
}

export interface AddChildNodeOptions extends FlowchartNodeInput {
  direction?: FlowchartDirection;
  distance?: number;
  angle?: number;
  /** Extra options merged into the parent → child edge. */
  edge?: FlowchartEdgeInput;
}

export interface InsertBranchNodeOptions {
  /** Side of the parent to grow on; defaults to the branch's growth direction. */
  direction?: FlowchartDirection;
  /** Sibling to stack next to; defaults to the last sibling on that side. */
  anchorId?: string;
  /** Place before `anchorId` instead of after it. */
  before?: boolean;
  /** Open the label editor on the new node. */
  edit?: boolean;
}

export interface InsertSiblingNodeOptions {
  before?: boolean;
  edit?: boolean;
}

export interface StartTextEditOptions {
  /** Replace the label with this text and place the caret at the end. */
  initialText?: string;
}

/** Which parts of the editor a render() pass updates. */
export interface RenderOptions {
  /** Re-render the SVG scene (default true). */
  scene?: boolean;
  /** Re-render the inspector panel (default true). */
  inspector?: boolean;
  /** Re-sync the JSON textarea (default true). */
  json?: boolean;
}

export interface LayoutOptions {
  /** Force a specific root node id; defaults to nodes with no incoming edges. */
  root?: string;
  direction?: FlowchartDirection;
  levelGap?: number;
  siblingGap?: number;
  radius?: number;
  columns?: number;
  gap?: number;
  /** Re-pick edge ports after moving nodes (default true). */
  reroutePorts?: boolean;
  /** Call fitView() after arranging. */
  fit?: boolean;
}

export interface MutationOptions {
  reason?: string;
  inspector?: boolean;
}

export interface LoadOptions {
  /** Keep the prior selection if the entity still exists after load. */
  preserveSelection?: boolean;
  /** Suppress change notification; an identical document is a no-op. Used by Vue data updates. */
  silent?: boolean;
  /**
   * Run the registered migration chain (registerMigration) within the same major
   * version before loading. Default false keeps the strict 1.x reject behavior;
   * unknown majors are still rejected before any mutation either way.
   */
  migrate?: boolean;
  /** Collaboration: apply a remote document silently WITHOUT a history entry. */
  fromProvider?: boolean;
}

export interface RemoveNodeOptions {
  /** Also remove every node reachable through outgoing edges (cycle-safe). */
  cascade?: boolean;
  reason?: string;
}

export interface FlowchartChangeEvent {
  reason: string;
  document: FlowchartDocument;
  node?: FlowchartNode;
  edge?: FlowchartEdge;
  nodeId?: string;
  nodeIds?: string[];
  edgeId?: string;
  mode?: LayoutMode;
}

export interface FlowchartSelectEvent {
  /** Primary item; keeps its single-item shape when several nodes are selected. */
  selection: FlowchartSelection | null;
  /** Every selected node id, the primary node included. */
  nodeIds: string[];
}

export interface FlowchartViewportEvent {
  reason: string;
  viewport: FlowchartViewport;
  document: FlowchartDocument;
}

export interface FlowchartConnectEvent {
  edge: FlowchartEdge | null;
  /** Set when the connection was rejected (ports v2 multiplicity / canConnect). */
  error?: 'port-full' | 'forbidden' | string;
  nodeId?: string;
  port?: string;
  maxConnections?: number;
  from?: FlowchartEndpoint;
  to?: FlowchartEndpoint;
}

export interface FlowchartHistoryEvent {
  reason: string;
  canUndo: boolean;
  canRedo: boolean;
}

export interface FlowchartEventMap {
  change: FlowchartChangeEvent;
  select: FlowchartSelectEvent;
  viewport: FlowchartViewportEvent;
  connect: FlowchartConnectEvent;
  history: FlowchartHistoryEvent;
  ready: VdFlowchart;
  /** Middleware: return false to cancel the mutation (no `change` fires). */
  beforeChange: FlowchartBeforeChangeEvent;
  /** Middleware: fired after every render(). */
  afterRender: { options: Record<string, unknown> };
  /** Middleware: receives the standalone <svg> element before exportSvg serializes it. */
  beforeExport: SVGSVGElement;
}

/** A point or endpoint handed to a custom edge route: { point, port, node }. */
export interface FlowchartRouteEndpoint {
  point: { x: number; y: number };
  port: FlowchartPort;
  node: FlowchartNode | null;
}

/** Custom edge route result: world points (rounded polyline) or an explicit path. */
export type FlowchartEdgeRouteResult =
  Array<{ x: number; y: number }> | { d: string; labelX?: number; labelY?: number };

/** Custom edge route: fn(from, to, ctx) -> points[] or { d, labelX, labelY }. */
export type FlowchartEdgeRouteFn = (
  from: FlowchartRouteEndpoint,
  to: FlowchartRouteEndpoint,
  ctx: unknown,
) => FlowchartEdgeRouteResult;

/** Shape descriptor returned by a node type's `shape` (or an SVG element). */
export interface FlowchartShapeDescriptor {
  tag: string;
  attrs?: Record<string, string | number>;
  text?: string;
}

/** Port entry of a node type: { id, side, label?, maxConnections?, x?, y? }. */
export interface FlowchartNodePort {
  id: string;
  side: FlowchartPort;
  /** Optional label rendered next to the port handle. */
  label?: string;
  /** Maximum incident edges on this port (enforced by addEdge/updateEdge). */
  maxConnections?: number;
  x?: number;
  y?: number;
}

/**
 * Custom node type definition for registerNodeType(). `shape(node, ctx)` returns
 * an SVG element or a { tag, attrs, text? } descriptor; `ports` is a list of
 * sides / port entries or a function of the node.
 */
export interface FlowchartNodeTypeDefinition {
  type: string;
  label?: string;
  shape?: (node: FlowchartNode, ctx: unknown) => SVGElement | FlowchartShapeDescriptor;
  ports?:
    | FlowchartPort[]
    | FlowchartNodePort[]
    | ((node: FlowchartNode) => Array<FlowchartPort | FlowchartNodePort>);
  /** Ports v2 entries may carry label/maxConnections on the type level too. */
  defaultSize?: { width?: number; height?: number; text?: string };
  resizable?: boolean;
  textEditable?: boolean;
  minWidth?: number;
  minHeight?: number;
  maxWidth?: number;
  maxHeight?: number;
}

/** Custom layout: fn(documentData, options) -> Map<id, {x, y}> (or plain object). */
export type FlowchartLayoutFn = (
  documentData: Partial<FlowchartDocument>,
  options: LayoutOptions,
) => Map<string, { x: number; y: number }> | Record<string, { x: number; y: number }>;

/** Palette tool definition for registerTool(). */
export interface FlowchartToolDefinition {
  label?: string;
  icon?: string;
  onActivate?: (editor: VdFlowchart) => void;
  onDeactivate?: (editor: VdFlowchart) => void;
}

/** Editor plugin: an object with install(editor, api) or a bare function. */
export type FlowchartPlugin =
  | ((editor: VdFlowchart, api: FlowchartPluginApi) => void)
  | { name?: string; install: (editor: VdFlowchart, api: FlowchartPluginApi) => void };

/** Registration functions handed to plugin install(). */
export interface FlowchartPluginApi {
  registerNodeType(def: FlowchartNodeTypeDefinition): unknown;
  registerEdgeRoute(name: string, fn: FlowchartEdgeRouteFn): unknown;
  registerLayout(mode: string, fn: FlowchartLayoutFn, meta?: { label?: string }): unknown;
  registerTool(name: string, def?: FlowchartToolDefinition): unknown;
  registerMigration(
    from: string,
    to: string,
    fn: (doc: FlowchartDocument) => FlowchartDocument | void,
  ): void;
  migrateDocument(json: unknown): MigrateDocumentResult;
}

/** Payload of the `beforeChange` middleware; returning false cancels the mutation. */
export interface FlowchartBeforeChangeEvent {
  reason: string;
  patch: Record<string, unknown>;
  document: FlowchartDocument;
}

/** Result of migrateDocument(): the migrated document plus human-readable warnings. */
export interface MigrateDocumentResult {
  document: FlowchartDocument;
  warnings: string[];
}

/** UI string overrides for the `labels` option; functions receive interpolation args. */
export type FlowchartLabels = Record<string, string | ((...args: unknown[]) => string)>;

/** Connection validation hook consulted by the connect tool and addEdge/updateEdge. */
export type FlowchartCanConnect = (
  from: { nodeId: string; port: string },
  to: { nodeId: string; port: string },
) => boolean;

/** A remote presence cursor rendered in the overlay layer. */
export interface FlowchartPresenceUser {
  id: string;
  name?: string;
  x: number;
  y: number;
  color?: string;
}

/** Transport-agnostic collaboration provider (see attachProvider). */
export interface FlowchartProvider {
  applyRemote?: (doc: Partial<FlowchartDocument>) => void;
  broadcast?: (change: FlowchartChangeEvent) => void;
  onPresence?: (list: FlowchartPresenceUser[]) => void;
}

export interface ExportPngOptions {
  /** Raster scale factor (default 2). */
  scale?: number;
  /** Background: CSS color, 'theme', or 'transparent'. */
  background?: string;
  /** Padding in world units (same as exportSvg). */
  padding?: number;
}

export interface PrintOptions {
  title?: string;
  background?: string;
  padding?: number;
}

export interface VdFlowchartOptions {
  element?: Element | string;
  /** Alias for `element`. */
  target?: Element | string;
  data?: Partial<FlowchartDocument> | string;
  readonly?: boolean;
  gridSize?: number;
  /** Fit to content once the canvas reports a measurable size. */
  autoFit?: boolean;
  /** Enable built-in undo/redo (default true). */
  history?: boolean;
  /** Maximum retained history entries (default 100). */
  historyLimit?: number;
  /** Keyboard model on the focused canvas (default `'mindmap'`). */
  keyboardShortcuts?: FlowchartKeyboardShortcuts;
  /** Snap dragged nodes to other nodes' edges and centres; Alt bypasses (default true). */
  snapGuides?: boolean;
  /** Additionally snap dragged nodes (and waypoints) to the grid (default false). */
  snapToGrid?: boolean;
  /** Background grid lines: 'none' | 'minor' | 'major' (default 'minor'). */
  gridLines?: FlowchartGridLines;
  /** Shell theme via data-theme: 'light' | 'dark' | 'auto' (default: CSS cascade). */
  theme?: FlowchartTheme;
  /** UI string overrides (see FLOWCHART_DEFAULT_LABELS). */
  labels?: FlowchartLabels;
  /** Connection validation hook consulted in the connect tool and addEdge/updateEdge. */
  canConnect?: FlowchartCanConnect;
  /** Auto-insert a junction node when edges cross (default false). */
  autoJunction?: boolean;
  /** Show the overview minimap; it hides on canvases narrower than 480px (default true). */
  minimap?: boolean;
  /** Re-run the current tree or radial layout after insertions, in the same undo step (default false). */
  autoLayout?: boolean;
  /** Lowest camera scale. Default `0.35`. Pair with `maxScale`. */
  minScale?: number;
  /** Highest camera scale. Default `3`. Pair with `minScale`. */
  maxScale?: number;
  /** Smallest resizable-node side. Default `56`. Junctions stay fixed. Pair with `maxNodeSize`. */
  minNodeSize?: number;
  /** Largest resizable-node side. Default `420`. Pair with `minNodeSize`. */
  maxNodeSize?: number;
  /** Editor plugins, installed once each at construction (see FlowchartPlugin). */
  plugins?: FlowchartPlugin[];
  /**
   * Run built-in layouts in `dist/layout-worker.js` via `layoutAsync()`.
   * `true` resolves the worker next to the ESM entry; a string is used as the
   * worker URL directly. Without Workers (SSR/jsdom) layout falls back to
   * synchronous execution. Default false (sync `layout()`).
   */
  layoutInWorker?: boolean | string;
}

export class VdFlowchart {
  constructor(options?: VdFlowchartOptions);

  readonly element: Element;
  readonly readonly: boolean;
  readonly gridSize: number;
  /** The `layoutInWorker` option (false = sync layout only). */
  readonly layoutInWorker: boolean | string;

  // Selection
  select(selection: { kind: 'node' | 'edge'; id: string } | null): void;
  selectNode(nodeId: string): this;
  selectEdge(edgeId: string): this;
  deselect(): this;
  /** Select several nodes; `primary` (default: the last id) drives single-node UI. */
  selectNodes(nodeIds: string[], options?: { primary?: string }): this;
  toggleNodeSelection(nodeId: string): this;
  getSelectedNodeIds(): string[];
  isNodeSelected(nodeId: string): boolean;

  // Events
  on<K extends keyof FlowchartEventMap>(
    event: K,
    callback: (payload: FlowchartEventMap[K]) => void,
  ): this;
  off<K extends keyof FlowchartEventMap>(
    event: K,
    callback: (payload: FlowchartEventMap[K]) => void,
  ): this;

  // Nodes & edges
  addNode(partialNode?: FlowchartNodeInput): FlowchartNode;
  addChildNode(
    parentId: string,
    options?: AddChildNodeOptions,
  ): { node: FlowchartNode; edge: FlowchartEdge | null } | null;
  /** Add a connected node on a side of the parent; node and edge undo as one step. */
  insertBranchNode(
    parentId: string,
    options?: InsertBranchNodeOptions,
  ): { node: FlowchartNode; edge: FlowchartEdge | null } | null;
  /** Add a sibling next to a node (a child when the node has no parent). */
  insertSiblingNode(
    nodeId: string,
    options?: InsertSiblingNodeOptions,
  ): { node: FlowchartNode; edge: FlowchartEdge | null } | null;
  duplicateSelection(): FlowchartNode | FlowchartNode[] | null;
  copySelection(): boolean;
  pasteClipboard(): boolean;
  pasteSelection(): FlowchartNode | FlowchartNode[] | null;
  cutSelection(): boolean;
  /** Collapse or expand a node's branch; undoable, reason `node:collapse`. */
  setCollapsed(nodeId: string, collapsed: boolean): boolean;
  toggleCollapsed(nodeId: string): boolean;
  /** Set or clear a node's color preset or custom CSS fill/stroke/textColor. */
  setNodeColor(
    nodeId: string,
    colorOrPatch: FlowchartColorPreset | string | FlowchartNodeColorPatch | null,
  ): FlowchartNode | null;
  /** Set or clear an edge's color preset or custom CSS stroke color. */
  setEdgeColor(
    edgeId: string,
    color: FlowchartColorPreset | string | { color?: string | null; stroke?: string | null } | null,
  ): FlowchartEdge | null;
  /** Apply a color preset or custom color patch to the current selection. */
  setSelectionColor(
    colorOrPatch: FlowchartColorPreset | string | FlowchartNodeColorPatch | null,
  ): this;
  /** Reset the current selection's colors back to the theme default. */
  clearSelectionColor(): this;
  /** Lock or unlock one or more nodes against dragging, resizing, inline editing, and deletion. */
  setNodeLocked(nodeId?: string | string[] | boolean, locked?: boolean): boolean;
  /** Toggle locked state on the specified node(s) or current selection. */
  toggleNodeLocked(nodeId?: string | string[]): boolean;
  /** Nodes not hidden inside a collapsed branch. */
  getVisibleNodes(): FlowchartNode[];
  isNodeHidden(nodeId: string): boolean;
  nudgeNode(nodeId: string, direction: FlowchartDirection, distance: number): FlowchartNode | null;
  nudgeNodes(nodeIds: string[], direction: FlowchartDirection, distance: number): FlowchartNode[];
  /** Select the nearest node in a direction (spatial keyboard navigation). */
  navigateSelection(direction: FlowchartDirection): boolean;
  updateNode(
    nodeId: string,
    patch?: Partial<FlowchartNodeInput>,
    options?: MutationOptions,
  ): FlowchartNode | null;
  removeNode(nodeId: string, options?: RemoveNodeOptions): boolean;
  addEdge(partialEdge?: FlowchartEdgeInput): FlowchartEdge | null;
  updateEdge(
    edgeId: string,
    patch?: FlowchartEdgeInput,
    options?: MutationOptions,
  ): FlowchartEdge | null;
  removeEdge(edgeId: string): boolean;
  deleteSelection(): boolean;

  // Layout & Arrange (Z-Order, Align, Distribute)
  layout(mode?: LayoutMode, options?: LayoutOptions): this;
  /**
   * Async variant of layout(): with `layoutInWorker` on and Workers available,
   * positions are computed in `dist/layout-worker.js`; otherwise it computes
   * synchronously. Always resolves with the editor.
   */
  layoutAsync(mode?: LayoutMode, options?: LayoutOptions): Promise<this>;
  autoArrange(options?: LayoutOptions): this;
  bringToFront(targetId?: string | string[]): this;
  bringForward(targetId?: string | string[]): this;
  sendBackward(targetId?: string | string[]): this;
  sendToBack(targetId?: string | string[]): this;
  alignNodes(alignment?: FlowchartNodeAlignment, nodeIds?: string[]): this;
  distributeNodes(axis?: FlowchartDistributeAxis, nodeIds?: string[]): this;

  // History
  undo(): this;
  redo(): this;
  canUndo(): boolean;
  canRedo(): boolean;
  clearHistory(): this;

  // Viewport
  setViewport(viewport: Partial<FlowchartViewport>): this;
  zoomIn(): this;
  zoomOut(): this;
  resetView(): this;
  fitView(): this;
  /** Zoom around the view centre to an absolute scale (clamped). */
  zoomTo(scale: number): this;
  /** Pan just enough to bring a node into view. */
  revealNode(nodeId: string): void;
  /** Centre and frame one visible node. Padding is screen pixels. */
  fitNode(nodeId: string, padding?: number): this;
  /** Show or hide the minimap. */
  setMinimapEnabled(enabled: boolean): this;
  /** Pan so a world point is at the centre of the view. */
  centerViewOn(worldX: number, worldY: number): this;
  /** Open, close, or toggle the keyboard shortcuts overlay. */
  toggleShortcutsHelp(force?: boolean): this;

  // Document & Export
  clear(): this;
  load(data: Partial<FlowchartDocument> | string, options?: LoadOptions): this;
  toJSON(): FlowchartDocument;
  /** Schedule a render pass; with a real frame loop at most one scene render runs per animation frame. */
  scheduleRender(options?: RenderOptions): void;
  /** Run any queued render immediately (synchronous); no-op when nothing is queued. */
  flushRender(): void;
  /** Serialize visible scene to a cropped, standalone `<svg>` string. */
  exportSvg(options?: ExportSvgOptions): string;
  /** Rasterize exportSvg() through a canvas; resolves a PNG data URL. */
  exportPng(options?: ExportPngOptions): Promise<string>;
  /** Open a print window with the SVG export and @media print styles. */
  print(options?: PrintOptions): boolean;

  // Interop (v2)
  /** Parse a mermaid `graph LR/TD/BT/RL` subset into a document (throws with line number). */
  importMermaid(text: string): FlowchartDocument;
  /** Parse a DOT `digraph { a -> b [label="x"] }` subset into a document. */
  importDot(text: string): FlowchartDocument;
  /** Emit the mermaid subset from the current document. */
  toMermaid(options?: { direction?: 'LR' | 'TD' | 'BT' | 'RL' }): string;
  /** Write the internal clipboard to the system clipboard (custom MIME) when available. */
  writeSystemClipboard(): Promise<boolean>;
  /** Read the system clipboard's custom MIME; null when unavailable, else Promise<boolean>. */
  readSystemClipboard(): Promise<boolean> | null;
  /** Async paste from the system clipboard (custom MIME) with remapped ids. */
  pasteSystemClipboard(): Promise<boolean> | null;

  // Collaboration (v2)
  attachProvider(provider: FlowchartProvider): this;
  detachProvider(): this;
  /** Apply a remote document silently (no history entry) via the attached provider. */
  applyRemote(doc: Partial<FlowchartDocument>): this;
  /** Render remote presence cursors into the overlay layer. */
  setPresence(list: FlowchartPresenceUser[]): this;
  renderPresence(): void;

  // UX (v2)
  /** Frame the current selection (or a selected edge's endpoints). */
  zoomToSelection(): this;
  /** Find nodes by text; selects + centres matches and marks them .vd-flowchart-find-highlight. */
  find(text: string): string[];
  /** Push a named undo checkpoint (bypasses coalescing). */
  markHistory(label?: string): this;
  /** Apply the `theme` option to the shell (data-theme). */
  applyTheme(): this;
  /** Re-apply chrome labels after a `labels` update. */
  syncChromeLabels(): this;
  /** Auto-grow containers/swimlanes to their children bbox + padding. */
  syncContainerBounds(): void;

  // Text editing
  startTextEdit(nodeId: string, options?: StartTextEditOptions): boolean;
  /** Open the inline label editor on a connection. */
  startEdgeLabelEdit(edgeId: string, options?: StartTextEditOptions): boolean;
  /** Select a connection on one side of a node; repeated calls cycle. */
  selectSideEdge(nodeId: string, direction: FlowchartDirection): boolean;
  stopTextEdit(options?: { commit?: boolean }): void;

  // Lifecycle
  /** Update editor options without replacing the document, camera or selection. */
  updateOptions(
    options: Pick<
      VdFlowchartOptions,
      | 'readonly'
      | 'gridSize'
      | 'autoFit'
      | 'history'
      | 'historyLimit'
      | 'keyboardShortcuts'
      | 'snapGuides'
      | 'snapToGrid'
      | 'gridLines'
      | 'theme'
      | 'labels'
      | 'canConnect'
      | 'autoJunction'
      | 'minimap'
      | 'autoLayout'
      | 'minScale'
      | 'maxScale'
      | 'minNodeSize'
      | 'maxNodeSize'
      | 'plugins'
    >,
  ): this;
  destroy(): void;
}

/** Pure layout helper: computes node top-left positions without mutating input. */
export function computeLayout(
  documentData: Partial<FlowchartDocument>,
  mode?: LayoutMode,
  options?: LayoutOptions,
): Map<string, { x: number; y: number }>;

export const LAYOUT_MODES: readonly LayoutMode[];

export const VD_FLOWCHART_VERSION: string;
/** Schema version used by toJSON(), independent of the package release. */
export const FLOWCHART_DOCUMENT_VERSION: string;
export const FLOWCHART_NODE_TYPES: readonly FlowchartNodeType[];
export const FLOWCHART_PORTS: readonly FlowchartPort[];
export const FLOWCHART_EDGE_MARKERS: readonly FlowchartEdgeMarker[];
export const FLOWCHART_EDGE_ROUTES: readonly FlowchartEdgeRoute[];
export const FLOWCHART_EDGE_STROKE_STYLES: readonly FlowchartEdgeStrokeStyle[];
export const FLOWCHART_COLOR_PRESETS: readonly FlowchartColorPreset[];
export const FLOWCHART_NODE_ALIGNMENTS: readonly FlowchartNodeAlignment[];
export const FLOWCHART_DISTRIBUTE_AXES: readonly FlowchartDistributeAxis[];
export const FLOWCHART_KEYBOARD_SHORTCUTS: readonly FlowchartKeyboardShortcuts[];
export const FLOWCHART_GRID_LINES: readonly FlowchartGridLines[];
export const FLOWCHART_THEMES: readonly FlowchartTheme[];
/** System-clipboard MIME type carrying a flowchart JSON document. */
export const FLOWCHART_CLIPBOARD_MIME: 'application/vnd.vd3-flowchart+json';
/** Default UI strings for the `labels` option (i18n). */
export const FLOWCHART_DEFAULT_LABELS: Record<string, string | ((...args: unknown[]) => string)>;

/** Parse a mermaid `graph LR/TD/BT/RL` subset into a document (throws with a line number). */
export function parseMermaid(text: string): FlowchartDocument;
/** Emit the mermaid subset from a document. */
export function toMermaid(
  doc: Partial<FlowchartDocument>,
  options?: { direction?: 'LR' | 'TD' | 'BT' | 'RL' },
): string;
/** Parse a DOT `digraph { a -> b [label="x"] }` subset into a document. */
export function parseDot(text: string): FlowchartDocument;

/** Register a custom node type (or re-register a built-in). Shared by plugins. */
export function registerNodeType(def: FlowchartNodeTypeDefinition): unknown;
/** Register a custom edge route; `fn(from, to, ctx)` returns points[] or { d, labelX, labelY }. */
export function registerEdgeRoute(name: string, fn: FlowchartEdgeRouteFn): unknown;
/** Register a custom layout used by layout() and the toolbar select. */
export function registerLayout(
  mode: string,
  fn: FlowchartLayoutFn,
  meta?: { label?: string },
): unknown;
/** Register a palette tool. */
export function registerTool(name: string, def?: FlowchartToolDefinition): unknown;
/**
 * Register a document migrator applied when migrating `from` -> `to`
 * (e.g. '1.3.0' -> '1.4.0'). Chains are walked by migrateDocument().
 */
export function registerMigration(
  from: string,
  to: string,
  fn: (doc: FlowchartDocument) => FlowchartDocument | void,
): void;
/**
 * Walk the registered migration chain from `json.version` to
 * FLOWCHART_DOCUMENT_VERSION within the same major. Returns
 * { document, warnings }; the input is never mutated. Unknown majors throw
 * before any migration runs.
 */
export function migrateDocument(json: unknown): MigrateDocumentResult;
