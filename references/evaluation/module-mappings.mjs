// #259. Read-only comparison after the guest closes. Never execute a
// factory or return an address, identifier or grant to the browser.
import { hash } from 'node:crypto';
import { createRequire } from 'node:module';
import { publicAddress } from '../../skills/a11yquest-playwright/scripts/public-guest.mjs';
import { scriptLoadingOperation } from '../../skills/a11yquest-playwright/scripts/script-loading-operation.mjs';
import { chunkRegistration } from './public-navigation.mjs';

const parser = createRequire(new URL('../ilts-04/package.json', import.meta.url));
const babel = parser('playwright/lib/transform/babelBundle');
const { types: t, traverse, babelParse } = babel;
const at = (frame, loc) => loc?.line === frame.lineNumber + 1 && loc.column === frame.columnNumber;
const named = (node, name) => t.isIdentifier(node, { name });
const method = (node, name) => t.isMemberExpression(node) && !node.computed && named(node.property, name);
const only = list => list?.length === 1 ? list[0] : undefined;
const numeric = (node, source) => t.isNumericLiteral(node) && Number.isSafeInteger(node.value) &&
  node.value > 0 && source.slice(node.start, node.end) === String(node.value);

function requireEvidence(ok) {
  if (!ok) throw Error('Incomplete mapping');
}

// Without a frame, keep unresolved calls to the loader as uncertainty.
// A shared factory cannot identify a unique requesting module.
function invocations(bundle, operation, frame) {
  const matches = [];
  traverse(bundle.file, {
    CallExpression(path) {
      const { callee } = path.node;
      if (!method(callee, operation) || (frame && !at(frame, callee.property.loc.start))) return;
      const binding = path.scope.getBinding(callee.object.name);
      const unresolved = () => {
        if (!frame && operation === 'A') matches.push({ path, key: null });
      };
      if (!binding?.constant) return unresolved();
      const keys = [...bundle.modules].filter(([, fn]) => only(fn.params) === binding.identifier &&
        path.findParent(p => p.node === fn));
      if (keys.length === 1) matches.push({ path, key: keys[0][0], owner: keys[0][1] });
      else unresolved();
    },
  });
  return matches;
}

function mapping(bundle, invocation, each) {
  // Match one literal item in Promise.all([file].map(x => t.l(x)))
  // and the continuation in this very expression.
  const { path, owner, key } = invocation;
  const factory = only(owner.body.body)?.expression;
  const select = only(factory?.arguments);
  const item = path.parentPath.node;
  const map = path.parentPath.parentPath.node;
  const file = only(map.callee?.object?.elements);
  const then = select?.body;
  const all = then?.callee?.object;
  const resolve = only(then?.arguments);
  const id = only(resolve?.body?.arguments);
  requireEvidence(t.isCallExpression(factory) && method(factory.callee, 'v') &&
    named(factory.callee.object, owner.params[0].name) && t.isArrowFunctionExpression(select) &&
    t.isIdentifier(only(select.params)) && t.isCallExpression(then) && method(then.callee, 'then') &&
    t.isCallExpression(all) && t.matchesPattern(all.callee, 'Promise.all') && !path.scope.hasBinding('Promise', true) &&
    only(all.arguments) === map && t.isCallExpression(map) && method(map.callee, 'map') &&
    (!each || at(each, map.callee.property.loc.start)) && t.isArrayExpression(map.callee.object) && t.isStringLiteral(file) &&
    only(map.arguments) === item && t.isArrowFunctionExpression(item) && item.body === path.node &&
    t.isIdentifier(only(item.params)) && named(only(path.node.arguments), item.params[0].name) &&
    t.isArrowFunctionExpression(resolve) && !resolve.params.length && t.isCallExpression(resolve.body) &&
    named(resolve.body.callee, select.params[0].name) && numeric(id, bundle.source));
  requireEvidence(/^static\/(?:[\w-]+\/)?chunks\/[\w~-]+\.js$/.test(file.value) &&
    bundle.source.slice(file.start + 1, file.end - 1) === file.value);
  return { key, path: '/_next/' + file.value, id: id.value };
}

// #261. Read the supported declarations without a request, frame or
// child inventory. Never choose a branch using the observed target.
export function mappingEntries(bytes) {
  const bundle = chunkRegistration(bytes, parser, true, true);
  if (!bundle) return;
  const requests = invocations(bundle, 'A').map(({ path, key }) => {
    const argument = only(path.node.arguments);
    return { requester: key, key: numeric(argument, bundle.source) ? argument.value : null };
  });
  const rows = [];
  for (const call of invocations(bundle, 'l')) {
    try { rows.push(mapping(bundle, call)); }
    catch { /* Unresolved keys cannot produce a prediction. */ }
  }
  return { keys: [...bundle.modules.keys()], requests, rows };
}

// Check the loader's own dispatch and bridge frames. An observed fallback
// prefix and matching property names cannot prove runtime argument values.
function loaderEvidence(bytes, frames, split, target, url) {
  const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const tree = babelParse(source, 'guest.js', true);
  const insertion = scriptLoadingOperation(tree, babel, source, { url: frames[0].url }, target,
    node => at(frames[0], node?.loc?.start), url);
  requireEvidence(insertion.operation === 'appendChild' && insertion.insertionRule === 'parameter');
  let prefix = false, dispatch = false, bridge = false;
  t.traverseFast(tree, node => {
    if (t.isConditionalExpression(node) && t.isStringLiteral(node.alternate, { value: '/_next/' })) prefix = true;
    if (!t.isAssignmentExpression(node, { operator: '=' }) || !t.isFunctionExpression(node.right)) return;
    const param = only(node.right.params);
    const ret = only(node.right.body.body);
    if (!t.isIdentifier(param) || !t.isReturnStatement(ret) || !t.isCallExpression(ret.argument)) return;
    const call = ret.argument;
    if (method(node.left, 'l') && at(frames[split - 1], call.loc.start) &&
        named(call.arguments.at(-1), param.name)) dispatch = true;
    if (method(node.left, 'A') && t.isCallExpression(call.callee) &&
        at(frames[split + 2], call.callee.loc.end) && method(call.callee.callee, 'r') &&
        t.isThisExpression(call.callee.callee.object) && named(only(call.callee.arguments), param.name)) bridge = true;
  });
  requireEvidence(prefix && dispatch && bridge);
}

// The input is a snapshot of the existing observer at request time. Only
// same-document, previously received scripts may supply a call site.
export function mappingReport(sample, prediction) {
  return inspectMapping(sample, prediction, true);
}

// #263. The request can support the caller, exact path and expected
// continuation even when there is no registration to check.
export function requestMapping(sample, prediction) {
  const { stage } = inspectMapping(sample, prediction, false);
  return { stage, mapped: stage === 'mapped' };
}

function inspectMapping({ url, target, seen, frames, count, child } = {}, prediction, checkFile) {
  const report = { stage: 'stack', linked: false };
  try {
    const origin = publicAddress(url).origin;
    requireEvidence(publicAddress(target).origin === origin && count === frames.length &&
      count >= 6 && count <= 32 && seen.length <= 256);
    // Start at the actual insertion. Expect consecutive loader frames,
    // two mapping frames, the loader bridge and the requesting module.
    const split = frames.findIndex(f => f.scriptId !== frames[0].scriptId);
    requireEvidence(split >= 2 && split + 3 < count && frames[split].scriptId === frames[split + 1].scriptId &&
      frames[0].scriptId === frames[split + 2].scriptId);
    const selected = frames.slice(0, split + 4).map((f, index) => {
      const script = only(seen.filter(s => s.id === f.scriptId || s.url === f.url));
      requireEvidence(script && script.id === f.scriptId && script.url === f.url && script.url !== target &&
        publicAddress(script.url).origin === origin);
      // #275. Name only the rejected frame position. This is not proof of
      // the script's function. The same parser requirement still applies.
      if (script.reason === 'preload') {
        if (index < split || index === split + 2) report.stage = 'preloadAtLoader';
        else report.stage = index === split + 3 ? 'preloadAtCaller' : 'preloadAtTable';
      }
      requireEvidence(script.reason === 'parser' &&
        script.startLine === 0 && script.startColumn === 0 && script.bytes.length <= 65536 &&
        Number.isSafeInteger(f.lineNumber) && f.lineNumber >= 0 &&
        Number.isSafeInteger(f.columnNumber) && f.columnNumber >= 0);
      return script;
    });
    const sources = new Set(selected);
    requireEvidence(sources.size === 3);
    for (const script of sources) requireEvidence(hash('sha256', script.bytes) === script.hash);
    report.stage = 'loader';
    loaderEvidence(selected[0].bytes, frames, split, target, url);
    report.stage = 'mapping';
    const table = chunkRegistration(selected[split].bytes, parser, true, true);
    const link = mapping(table, only(invocations(table, 'l', frames[split])), frames[split + 1]);
    report.stage = 'requester';
    const requester = chunkRegistration(selected.at(-1).bytes, parser, true, true);
    const request = only(invocations(requester, 'A', frames[split + 3]));
    const key = only(request.path.node.arguments);
    requireEvidence(numeric(key, requester.source) && request.key > 0 && key.value === link.key &&
      !requester.modules.has(link.key) && !table.modules.has(request.key));
    report.stage = 'path';
    requireEvidence(origin + link.path === target);
    if (prediction) {
      report.stage = 'prediction';
      requireEvidence(prediction.target === target && prediction.id === link.id && prediction.key === link.key &&
        prediction.requester === request.key && prediction.table === selected[split].hash &&
        prediction.caller === selected.at(-1).hash);
    }
    requireEvidence(!requester.modules.has(link.id) && !table.modules.has(link.id));
    if (!checkFile) return { stage: 'mapped', linked: false };
    report.stage = 'registration';
    const returned = chunkRegistration(child, parser, true);
    requireEvidence(returned?.modules.size === 1 && returned.modules.has(link.id));
    return { stage: 'matched', linked: true };
  } catch {
    return report;
  }
}

// Disposable author only. Snapshot membership at the browser request,
// before the response. Do the parsing later, after the guard's decision.
export function mappingTrial(insert) {
  insert('script-initiator', '    delivering(url, body) {', '/* author */    mappingDocument: () => doc,');
  insert('script-initiator', '      if (!url && top) {',
    "/* author */      if (!url && top) process.emit('mapping-stack', doc, request.url, stack.callFrames);");
  insert('interactive', '/* scriptFile */        const importDigest = await styles.declaredScript(url.href);',
    "/* author */        process.emit('mapping-body', url.href, parts);");
  insert('interactive', '/* author */    counts.scriptSourceRule = rule;',
    "/* author */    if (rule === 'missing') process.emit('mapping-stop', initiators?.mappingDocument(), url);");
}

// Reused at the same request event by the isolated delivery comparison.
export function snapshotStack(doc, stack) {
  const seen = [];
  for (const [id, script] of doc.scripts) {
    const request = doc.requests.get(script.url);
    const bytes = doc.deliveries.get(script.url);
    if (request?.type === 'Script' && request.received && bytes) {
      seen.push({ id, ...script, reason: request.reason, bytes });
    }
  }
  return { seen, frames: stack.slice(0, 32), count: stack.length };
}

export function watchMapping(t, onPending) {
  const stacks = new Map(), bodies = new Map();
  let sample;
  function listen(event, fn) {
    process.on(event, fn);
    t.after(() => process.off(event, fn));
  }
  listen('mapping-stack', (doc, target, stack) => {
    stacks.set(target, stacks.has(target) ? null : { doc, ...snapshotStack(doc, stack) });
  });
  listen('mapping-body', (url, parts) => bodies.set(url, bodies.has(url) ? null : parts));
  if (onPending) listen('mapping-pending', (current, target, phase) => {
    const entry = stacks.get(target);
    const request = current?.requests.get(target);
    if (!entry || entry.doc !== current || current.deliveries.has(target) || bodies.has(target) ||
        request?.type !== 'Script' || request.received) return onPending(phase);
    const { seen, frames, count } = entry;
    onPending(phase, { url: current.url, target, seen, frames, count });
  });
  listen('mapping-stop', (current, target) => {
    const entry = stacks.get(target);
    if (!entry || entry.doc !== current || current.deliveries.has(target) || !bodies.get(target)) return;
    const { seen, frames, count } = entry;
    const parts = bodies.get(target);
    sample = () => ({ url: current.url, target, seen, frames, count, child: Buffer.concat(parts) });
  });
  return () => sample?.();
}
