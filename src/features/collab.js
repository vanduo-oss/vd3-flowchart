// Collaboration seam: attachProvider({ applyRemote, broadcast, onPresence }) +
// the presence layer (remote cursors rendered in the overlay layer).
// The document model is a JSON snapshot, so a provider only has to move
// `change` payloads around; applyRemote funnels through load() silently.

import { formatNumber, sanitizeId, svgEl } from '../core/model.js';

export const PRESENCE_COLORS = ['#2563eb', '#dc2626', '#16a34a', '#d97706', '#7c3aed', '#0d9488'];

export function presenceColor(id) {
  const text = String(id ?? '');
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) >>> 0;
  }
  return PRESENCE_COLORS[hash % PRESENCE_COLORS.length];
}

// Render the presence list into the overlay layer as absolutely-positioned
// cursors (aria-hidden); the list is [{ id, name?, x, y, color? }].
export function renderPresence(editor) {
  if (!editor.overlayLayer) return;
  editor.overlayLayer
    .querySelectorAll('.vd-flowchart-presence')
    .forEach((element) => element.remove());
  const list = Array.isArray(editor.presence) ? editor.presence : [];
  if (!list.length) return;
  const scale = editor.documentData?.viewport?.scale || 1;
  const group = svgEl('g', { class: 'vd-flowchart-presence', 'aria-hidden': 'true' });
  list.forEach((user, index) => {
    if (!user || !Number.isFinite(Number(user.x)) || !Number.isFinite(Number(user.y))) return;
    const id = sanitizeId(user.id) || `user-${index}`;
    const color = user.color || presenceColor(id);
    const cursor = svgEl('g', {
      class: 'vd-flowchart-presence-cursor',
      'data-user-id': id,
      transform: `translate(${formatNumber(Number(user.x))} ${formatNumber(Number(user.y))})`,
    });
    const size = 14 / scale;
    cursor.appendChild(
      svgEl('path', {
        d: `M 0 0 L ${formatNumber(size * 0.9)} ${formatNumber(size * 0.35)} L ${formatNumber(size * 0.35)} ${formatNumber(size)} L 0 ${formatNumber(size * 0.75)} Z`,
        fill: color,
        stroke: '#ffffff',
        'stroke-width': formatNumber(1.5 / scale),
      }),
    );
    if (user.name) {
      const label = svgEl('text', {
        class: 'vd-flowchart-presence-name',
        x: formatNumber(size * 0.9),
        y: formatNumber(size + 4 / scale),
        'font-size': formatNumber(11 / scale),
        fill: color,
      });
      label.textContent = String(user.name).slice(0, 24);
      cursor.appendChild(label);
    }
    group.appendChild(cursor);
  });
  editor.overlayLayer.appendChild(group);
}

// Wire a transport-agnostic provider:
//   applyRemote(doc)  — called by the transport with a remote document; the
//                       default loads it silently without a history entry.
//   broadcast(change) — called with every local `change` payload.
//   onPresence(list)  — optional; the editor also renders the list itself via
//                       setPresence().
export function attachProvider(editor, provider) {
  if (!provider || typeof provider !== 'object') {
    throw new TypeError('attachProvider expects { applyRemote?, broadcast?, onPresence? }.');
  }
  const previous = editor.provider;
  if (previous?.unsubscribe) previous.unsubscribe();

  // `on` returns the editor (chainable), so the unsubscribe closure is built
  // from `off` explicitly.
  const broadcastHandler = (payload) => {
    try {
      provider.broadcast?.(payload);
    } catch {
      /* a broken transport must not break the editor */
    }
  };
  editor.on('change', broadcastHandler);
  const unsubscribe = () => editor.off('change', broadcastHandler);

  editor.provider = {
    provider,
    unsubscribe,
    applyRemote:
      typeof provider.applyRemote === 'function'
        ? (doc) => provider.applyRemote(doc)
        : (doc) => editor.load(doc, { silent: true, fromProvider: true }),
  };

  editor.applyRemote = (doc) => editor.provider.applyRemote(doc);
  editor.setPresence = (list) => {
    editor.presence = Array.isArray(list) ? list : [];
    renderPresence(editor);
    try {
      provider.onPresence?.(editor.presence);
    } catch {
      /* ignore */
    }
    return editor;
  };
  return editor;
}

export function detachProvider(editor) {
  if (editor.provider?.unsubscribe) editor.provider.unsubscribe();
  editor.provider = null;
  editor.applyRemote = undefined;
  editor.setPresence = undefined;
  editor.presence = [];
  renderPresence(editor);
  return editor;
}

export function installCollab(editor) {
  editor.presence = [];
  editor.provider = null;
  editor.attachProvider = (provider) => attachProvider(editor, provider);
  editor.detachProvider = () => detachProvider(editor);
  editor.setPresence = (list) => {
    editor.presence = Array.isArray(list) ? list : [];
    renderPresence(editor);
    return editor;
  };
  editor.renderPresence = () => renderPresence(editor);
}
