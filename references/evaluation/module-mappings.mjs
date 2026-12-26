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
export function mappingEntries(bytes, positions = false, inventory = false, selective = false) {
  const bundle = chunkRegistration(bytes, parser, true, true, inventory);
  if (!bundle) return;
  if (inventory && selective) {
    // #297. The full file and every key have already been checked. In this
    // worker's private tree, omit only sibling factories with no possible
    // loader calls from Babel's expensive scope traversal. Keep the owner
    // map, wrapper, original offsets and entire relevant factories intact.
    for (const [index, factory] of bundle.elements.entries()) {
      if (!t.isArrowFunctionExpression(factory)) continue;
      let relevant = false;
      t.traverseFast(factory, node => {
        if (t.isCallExpression(node) && (method(node.callee, 'A') || method(node.callee, 'l'))) {
          relevant = true;
          return t.traverseFast.stop;
        }
      });
      if (!relevant) bundle.elements[index] = null;
    }
  }
  const requests = invocations(bundle, 'A').map(({ path, key }) => {
    const argument = only(path.node.arguments);
    const request = { requester: key, key: numeric(argument, bundle.source) ? argument.value : null };
    if (positions) request.site = path.node.callee.property.start;
    return request;
  });
  const rows = [];
  for (const call of invocations(bundle, 'l')) {
    try {
      const row = mapping(bundle, call);
      if (positions) row.site = call.path.node.callee.property.start;
      rows.push(row);
    } catch { /* Unresolved keys cannot produce a prediction. */ }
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
export function mappingReport(sample, prediction, shared = false) {
  return inspectMapping(sample, prediction, { checkFile: true, shared });
}

// #263. The request can support the caller, exact path and expected
// continuation even when there is no registration to check.
export function requestMapping(sample, prediction, shared = false) {
  const { stage } = inspectMapping(sample, prediction, { shared });
  return { stage, mapped: stage === 'mapped' };
}

function inspectMapping({ url, target, seen, frames, count, child } = {}, prediction, { checkFile, detail, shared }) {
  const report = { stage: 'stack', linked: false };
  // Only the post-visit observer asks which requirement failed. Keep
  // requestMapping and mappingReport independent of these labels.
  function stackCheck(ok, rule) {
    if (!ok && detail) detail.rule = rule;
    requireEvidence(ok);
  }
  try {
    const origin = publicAddress(url).origin;
    stackCheck(publicAddress(target).origin === origin && count === frames.length &&
      count >= 6 && count <= 32 && seen.length <= 256, 'bounds');
    // Start at the actual insertion. Expect consecutive loader frames,
    // two mapping frames, the loader bridge and the requesting module.
    const split = frames.findIndex(f => f.scriptId !== frames[0].scriptId);
    stackCheck(split >= 2, 'loaderFrames');
    stackCheck(split + 3 < count, 'remainingFrames');
    stackCheck(frames[split].scriptId === frames[split + 1].scriptId, 'tableFrames');
    stackCheck(frames[0].scriptId === frames[split + 2].scriptId, 'loaderReturn');
    const selected = frames.slice(0, split + 4).map((f, index) => {
      if (detail) detail.frame = index + 1;
      const candidates = seen.filter(s => s.id === f.scriptId || s.url === f.url);
      stackCheck(candidates.length === 1, candidates.length ? 'ambiguousSource' : 'missingSource');
      const [script] = candidates;
      stackCheck(script.id === f.scriptId && script.url === f.url && script.url !== target &&
        publicAddress(script.url).origin === origin, 'sourceIdentity');
      // #275. Name only the rejected frame position. This is not proof of
      // the script's function. The same parser requirement still applies.
      if (script.reason === 'preload') {
        if (index < split || index === split + 2) report.stage = 'preloadAtLoader';
        else report.stage = index === split + 3 ? 'preloadAtCaller' : 'preloadAtTable';
      }
      stackCheck(script.reason === 'parser', 'sourceOrigin');
      stackCheck(script.startLine === 0 && script.startColumn === 0, 'sourceStart');
      stackCheck(script.bytes.length <= 65536, 'sourceSize');
      stackCheck(Number.isSafeInteger(f.lineNumber) && f.lineNumber >= 0 &&
        Number.isSafeInteger(f.columnNumber) && f.columnNumber >= 0, 'position');
      return script;
    });
    if (detail) delete detail.frame;
    const sources = new Set(selected);
    // Label the matching frame group only. At this point the code in
    // those positions has not been verified to perform either role.
    if (detail && sources.size === 2) {
      detail.callerShares = selected.at(-1) === selected[0] ? 'loader' : 'table';
    }
    // Only the isolated experiment may bind two roles to one parser
    // response. The loader must remain a different verified script.
    const together = shared === true && selected[split] === selected.at(-1);
    if (together) {
      stackCheck(sources.size === 2 && selected[0].hash !== selected[split].hash &&
        prediction?.caller === prediction?.table && Number.isSafeInteger(prediction?.callSite) &&
        Number.isSafeInteger(prediction?.loadSite), 'sourceCount');
    } else stackCheck(sources.size === 3 && prediction?.callSite === undefined, 'sourceCount');
    for (const script of sources) stackCheck(hash('sha256', script.bytes) === script.hash, 'sourceBytes');
    report.stage = 'loader';
    loaderEvidence(selected[0].bytes, frames, split, target, url);
    report.stage = 'mapping';
    const table = chunkRegistration(selected[split].bytes, parser, true, true);
    const load = only(invocations(table, 'l', frames[split]));
    const link = mapping(table, load, frames[split + 1]);
    report.stage = 'requester';
    const requester = together ? table : chunkRegistration(selected.at(-1).bytes, parser, true, true);
    const request = only(invocations(requester, 'A', frames[split + 3]));
    const key = only(request.path.node.arguments);
    requireEvidence(numeric(key, requester.source) && request.key > 0 && key.value === link.key);
    if (together) {
      // Resolve both Chromium positions independently in the same syntax
      // tree. Each receiver must bind to its own unique factory parameter.
      requireEvidence(request.key !== link.key && request.owner !== load.owner &&
        request.path.node.callee.property.start === prediction.callSite &&
        load.path.node.callee.property.start === prediction.loadSite);
    } else requireEvidence(!requester.modules.has(link.key) && !table.modules.has(request.key));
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

// #281. Describe evidence only after the visit. This section is excluded
// from the generated guest. A missing prediction must stay missing even
// if the stack alone shows the expected call pattern.
export function describeRequest(sample, before, lists) {
  const { target, url, frames, count, seen } = sample;
  try {
    if (publicAddress(target).origin !== publicAddress(url).origin) return { stage: 'otherOrigin' };
  } catch { return { stage: 'address' }; }
  if (!frames?.length) return { stage: 'noStack' };
  if (count !== frames.length || count > 32) return { stage: 'truncated' };
  const { choices, ambiguous, calls } = before ?? {};
  const result = { prediction: 'unavailable' };
  let selected;
  if (choices && calls <= 32 && choices.length <= 6) {
    result.candidates = choices.length;
    const conflict = ambiguous || ['target', 'key', 'id'].some(field =>
      new Set(choices.map(choice => choice[field])).size !== choices.length);
    if (!conflict) selected = choices.find(c => c.target === target);
    result.prediction = conflict ? 'ambiguous' : selected ? 'exact' : 'absent';
  }
  const detail = {};
  const { stage } = inspectMapping(sample, selected, { detail });
  result.stage = stage === 'mapped' && !selected ? 'unpredicted' : stage;
  if (stage === 'stack') {
    result.depth = count;
    result.rule = detail.rule ?? 'unverified';
    if (detail.frame) result.frame = detail.frame;
    if (detail.callerShares) result.callerShares = detail.callerShares;
    const split = frames.findIndex(f => f.scriptId !== frames[0].scriptId);
    if (split > 0) result.leadingFrames = split;
  }
  if (stage !== 'mapping') return result;

  // Getting this far already required a verified parser source at the
  // table frame and an exact loader. Test for a multi-file array at that
  // precise call. A literal list is not a per-file module registration.
  try {
    const frame = frames.find(f => f.scriptId !== frames[0].scriptId);
    const script = only(seen.filter(s => s.id === frame.scriptId));
    const table = chunkRegistration(script.bytes, parser, true, true);
    const invocation = only(invocations(table, 'l', frame));
    const map = invocation.path.parentPath.parentPath.node;
    const items = map.callee?.object?.elements;
    const item = only(map.arguments);
    if (method(map.callee, 'map') && at(frames[frames.indexOf(frame) + 1], map.callee.property.loc.start) &&
        t.isArrayExpression(map.callee.object) && items.length > 1 && items.length <= 32 &&
        t.isArrowFunctionExpression(item) && item.body === invocation.path.node && t.isIdentifier(only(item.params)) &&
        named(only(item.body.arguments), item.params[0].name) &&
        items.every(entry => t.isStringLiteral(entry) &&
          table.source.slice(entry.start + 1, entry.end - 1) === entry.value)) {
      // Number call sites within this observation only. Neither the script
      // identity nor the absolute source position belongs in the report.
      const location = JSON.stringify([frame.scriptId, frame.lineNumber, frame.columnNumber]);
      if (!lists.has(location)) lists.set(location, lists.size + 1);
      result.list = lists.get(location);
      const matches = items.filter(entry => new URL(url).origin + '/_next/' + entry.value === target);
      result.listSize = items.length;
      result.listMatches = matches.length;
      if (matches.length === 1) result.listPosition = items.indexOf(matches[0]) + 1;
    }
  } catch { /* No supported list evidence. Retain the original refusal. */ }
  return result;
}
