// Optional Yjs binding — subpath export `@vanduo-oss/vd3-flowchart/yjs`.
// yjs is an OPTIONAL peer (peerDependenciesMeta) and is only ever loaded via a
// dynamic import, so it is never bundled and never required at import time.
//
//   import { attachYjs } from '@vanduo-oss/vd3-flowchart/yjs';
//   const handle = await attachYjs(editor);        // creates a Y.Doc via import('yjs')
//   // or bring your own: await attachYjs(editor, ydoc)
//
// The binding maps ydoc.getMap('flowchart') <-> editor.toJSON(): local change
// events are written into the map; remote map updates are applied through
// load(doc, { silent: true, fromProvider: true }) (no history entry).

// Non-literal specifier on purpose: esbuild leaves it as a runtime dynamic
// import, so `yjs` stays external-by-absence and is resolved only when used.
const YJS_MODULE_ID = 'yjs';

async function loadYjs() {
  try {
    return await import(YJS_MODULE_ID);
  } catch (error) {
    throw new Error(
      "attachYjs: the optional peer 'yjs' is not installed. Install it (pnpm add yjs) or pass an existing Y.Doc: attachYjs(editor, ydoc).",
      { cause: error },
    );
  }
}

export async function attachYjs(editor, ydoc, options = {}) {
  if (!editor || typeof editor.load !== 'function' || typeof editor.on !== 'function') {
    throw new TypeError('attachYjs(editor, ydoc?) expects a VdFlowchart editor instance.');
  }
  let doc = ydoc;
  if (!doc) {
    const Y = await loadYjs();
    doc = new Y.Doc();
  }
  if (typeof doc.getMap !== 'function') {
    throw new TypeError('attachYjs: ydoc must be a Y.Doc (has getMap).');
  }
  const mapKey = options.mapKey || 'flowchart';
  const map = doc.getMap(mapKey);

  let applyingRemote = false;

  // Editor -> Yjs: every local change is broadcast into the shared map.
  const onChange = (payload) => {
    if (applyingRemote) return;
    const document = payload?.document ?? editor.toJSON();
    doc.transact(() => {
      map.set('document', JSON.parse(JSON.stringify(document)));
    });
  };
  editor.on('change', onChange);

  // Initial state: prefer the shared document when present.
  const initial = map.get('document');
  if (initial) {
    applyingRemote = true;
    try {
      editor.load(initial, { silent: true, fromProvider: true });
    } finally {
      applyingRemote = false;
    }
  } else {
    doc.transact(() => {
      map.set('document', JSON.parse(JSON.stringify(editor.toJSON())));
    });
  }

  // Yjs -> editor: remote updates apply silently without a history entry.
  const observer = () => {
    const remote = map.get('document');
    if (!remote) return;
    if (applyingRemote) return;
    applyingRemote = true;
    try {
      editor.load(remote, { silent: true, fromProvider: true });
    } finally {
      applyingRemote = false;
    }
  };
  map.observe(observer);

  // Presence via Yjs awareness when the host wired it up.
  let awarenessObserver = null;
  const awareness = options.awareness || doc.awareness || null;
  if (awareness && typeof awareness.on === 'function') {
    awarenessObserver = () => {
      const states = awareness.getStates ? [...awareness.getStates().values()] : [];
      const list = states
        .filter((state) => state?.user?.id && state?.cursor)
        .map((state) => ({
          id: String(state.user.id),
          name: state.user.name,
          x: Number(state.cursor.x),
          y: Number(state.cursor.y),
          color: state.user.color,
        }))
        .filter((entry) => Number.isFinite(entry.x) && Number.isFinite(entry.y));
      if (typeof editor.setPresence === 'function') editor.setPresence(list);
    };
    awareness.on('change', awarenessObserver);
  }

  const handle = {
    ydoc: doc,
    map,
    detach() {
      editor.off('change', onChange);
      map.unobserve(observer);
      if (awareness && awarenessObserver) awareness.off('change', awarenessObserver);
      if (typeof editor.detachProvider === 'function') editor.detachProvider();
    },
  };

  // Route the editor through the collaboration seam so a host can also attach
  // its own provider on top.
  if (typeof editor.attachProvider === 'function') {
    editor.attachProvider({
      applyRemote: (remoteDoc) => editor.load(remoteDoc, { silent: true, fromProvider: true }),
      broadcast: (change) => onChange(change),
      onPresence: options.onPresence,
    });
  }
  return handle;
}

export { loadYjs };
