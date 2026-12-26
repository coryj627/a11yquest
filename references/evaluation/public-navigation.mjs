// #251. Offline only. Embed these helpers in both disposable guests.
// A literal registration corroborates a public import. It cannot establish
// the meaning of the code, authorize reads or substitute for a transition.
import { linkKinds } from './mixed-navigation.mjs';

// Only the offline dependency comparison also reads an unwrapped push.
export function chunkRegistration(bytes, parser, allowDirect = false, grouped = false, inventory = false) {
  if (!bytes?.length || bytes.length > (inventory === true ? 256 * 1024 : 65536)) return;
  const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const { babelParse, types } = parser('playwright/lib/transform/babelBundle');
  const file = babelParse(source, 'guest.js', true);
  const tree = file.program;
  if (tree.body.length !== 1) return;
  let call = tree.body[0]?.expression;
  if (types.isCallExpression(call) && types.isArrowFunctionExpression(call.callee)) {
    const body = call.callee.body.body;
    if (call.arguments.length || body?.length !== 1) return;
    call = body[0].expression;
  } else if (!allowDirect) return;
  if (!types.isCallExpression(call) || call.arguments.length !== 1 ||
      source.slice(call.callee.start, call.callee.end) !== '(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push') return;
  if (!types.isArrayExpression(call.arguments[0])) return;
  const { elements: entries } = call.arguments[0];
  if ((!grouped && entries.length % 2 !== 1) || !types.isConditionalExpression(entries[0]) ||
      source.slice(entries[0].start, entries[0].end) !== '"object"==typeof document?document.currentScript:void 0') return;
  const modules = new Map();
  // Only #259 reads runs of keys sharing a factory. Preserve the same
  // node for every key so an ambiguous caller can never become unique.
  for (let i = 1; i < entries.length;) {
    const start = i;
    while (types.isNumericLiteral(entries[i])) i++;
    const factory = entries[i];
    if (start === i || (!grouped && i !== start + 1) || !types.isArrowFunctionExpression(factory)) return;
    for (const key of entries.slice(start, i)) {
      if (!Number.isSafeInteger(key.value) || modules.has(key.value) ||
          (allowDirect && source.slice(key.start, key.end) !== String(key.value))) return;
      modules.set(key.value, factory);
    }
    i++;
  }
  return { modules, types, file, source, elements: entries };
}

export function registration(bytes, id, parser) {
  if (!Number.isSafeInteger(id) || id < 1) return false;
  const record = chunkRegistration(bytes, parser);
  if (!record) return false;
  const { modules, types } = record;
  if (!modules.has(id)) return false;
  const fields = new Set();
  types.traverseFast(modules.get(id), node => {
    if (types.isObjectProperty(node) && !node.computed) fields.add(node.key.name);
  });
  return ['useLinkStatus', 'onClick', 'prefetch'].every(field => fields.has(field));
}

// Compare Chromium's actual per-anchor listeners to the proposed split.
// Both client links have the same listener location. Its presence cannot
// tell us whether a given link will prefetch or intercept the click.
export async function publicLinks(session, doc, view, pin, digest, parser) {
  function requireMatch(ok) {
    if (!ok) throw Error('Incomplete public link evidence');
  }
  requireMatch(doc && doc.url === view.source && view.links.length === 3);
  function external(script) {
    const request = doc.requests.get(script?.url);
    requireMatch(script && request?.type === 'Script' && request.received && doc.deliveries.has(script.url) &&
      script.hash === digest(doc.deliveries.get(script.url)));
    return script;
  }
  let component;
  const kinds = linkKinds(view, pin, digest, ([id, chunks], rows) => {
    requireMatch(Number.isSafeInteger(id) && id > 0 && chunks.length === 1 &&
      typeof chunks[0] === 'string' && /^\$[0-9a-f]+$/.test(chunks[0]));
    const path = JSON.parse(rows.get(chunks[0].slice(1)));
    requireMatch(typeof path === 'string' && /^\/_next\/static\/chunks\/[\w-]+\.js$/.test(path));
    const url = new URL(path, doc.url).href;
    if (component) return requireMatch(component.id === id && component.url === url);
    const matches = [...doc.scripts.values()].filter(s => s.url === url);
    requireMatch(matches.length === 1);
    const script = external(matches[0]);
    requireMatch(registration(doc.deliveries.get(url), id, parser));
    component = { id, url, hash: script.hash };
  });
  requireMatch(component && new Set(kinds).size === 3);
  const { root } = await session.send('DOM.getDocument', { depth: 0 });
  const { nodeIds } = await session.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: 'header nav a' });
  requireMatch(nodeIds.length === kinds.length && new Set(nodeIds).size === kinds.length);
  let handler;
  const objectGroup = 'trial-links';
  try {
    for (const [i, nodeId] of nodeIds.entries()) {
      const { attributes } = await session.send('DOM.getAttributes', { nodeId });
      const href = attributes.findIndex((name, index) => index % 2 === 0 && name === 'href');
      requireMatch(href >= 0 && attributes[href + 1] === new URL(view.links[i]).pathname);
      const { object } = await session.send('DOM.resolveNode', { nodeId, objectGroup });
      requireMatch(object.objectId);
      const { listeners } = await session.send('DOMDebugger.getEventListeners', { objectId: object.objectId, depth: 1 });
      if (kinds[i] === 'document') {
        requireMatch(listeners.length === 0);
        continue;
      }
      const [event] = listeners;
      requireMatch(listeners.length === 1 && event.type === 'click' && event.useCapture === false &&
        event.passive === false && event.once === false &&
        [event.lineNumber, event.columnNumber].every(n => Number.isSafeInteger(n) && n >= 0));
      const script = external(doc.scripts.get(event.scriptId));
      requireMatch((event.lineNumber > script.startLine ||
          (event.lineNumber === script.startLine && event.columnNumber >= script.startColumn)) &&
        (event.lineNumber < script.endLine ||
          (event.lineNumber === script.endLine && event.columnNumber < script.endColumn)));
      const location = digest(JSON.stringify([script.url, script.hash, event.lineNumber, event.columnNumber]));
      requireMatch(!handler || handler === location);
      handler = location;
    }
  } finally {
    await session.send('Runtime.releaseObjectGroup', { objectGroup });
  }
  return { kinds, evidence: digest(JSON.stringify([component, handler, pin.payload])) };
}
