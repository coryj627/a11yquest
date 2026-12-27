// #277. Observe only the first interruption in a disposable paired trial.
// No handoff or permission can be derived from this observation.
import { requestMapping, describeRequest } from './module-mappings.mjs';
import { captureOrigin } from './pending-origin.mjs';
import { predictions } from './predict-mapping.mjs';
import { positionGroups } from './first-visit.mjs';
import { startupWorker } from './mapped-delivery.mjs';
import { boundedInventory } from './bounded-inventory.mjs';

export function stopBeforeDynamic(insert) {
  // Keep the ordinary checks on the first native hold and any later
  // request. Leave the first mapped route unanswered until the existing
  // cutoff. Deny a host lookup independently, even if that branch changes.
  insert('interactive', '      await trial.checkSource(target.href, kind);',
    "      if (kind === 'script' && counts.moduleStage === 'mapped') return;");
  insert('interactive', "    requireScope(++attempts <= 64, 'limit', kind);", [
    "    if (kind === 'script') requireScope(['parser', 'preload'].includes(",
    "      initiators.native.current()?.requests.get(url.href)?.reason), 'unverified', kind);",
    "    if (kind === 'document') requireScope(initial, 'navigation', kind);",
  ].join('\n'));
  insert('interactive', '      trial.confirm();',
    "      requireScope(false, 'unverified', 'script');");

  // Use the existing ledger, including entries awaiting a native hold.
  // Only the checked 403 marker binds a route to a Chromium request.
  insert('script-media', '      doc.pending.add(entry);',
    '/* author */      entry.target = url.href;');
  insert('script-media', '    expect(reviewed) { expected = reviewed; },',
    '/* author */    pendingTargets: () => Array.from(current?.pending ?? [], entry => entry.target),');
  insert('interactive', '    entry.resolve(network.get(event.networkId));',
    '/* author */    doc.requests.get(event.request.url).held = true;');
  insert('static-styles', '    document(url, body) {', '/* author */    trialDocument: () => current,');
  // Remember which immutable snapshot was current at the last handoff.
  insert('interactive', '    before = predictor.snapshot();',
    '    before = predictor.snapshot();\n/* author */    native.current().startupSnapshot = before;', '');
  insert('interactive', "  await context.route('**/*', async route => {", [
    "/* author */  stopped.addEventListener('abort', () => {",
    "/* author */    process.emit('pending-pair', start, scripts.pendingTargets(), initiators.native.current(),",
    '/* author */      styles.trialDocument(), initiators);',
    "/* author */  }, { once: true });",
  ].join('\n'));
}

export function watchPair(t) {
  return watch(t, false);
}

// #281. Report individual native requests in browser order. No URL, ID,
// source text or stack leaves the observer. Never choose a subset of a
// larger group as if it were the complete inventory.
export function watchSix(t) {
  return watch(t, true);
}

// #291. Nothing new runs at the interruption. Take the same snapshot as
// watchSix, then consume it once, only after the observed browser closes.
export function watchPositions(t) {
  let compare;
  const finish = watch(t, true, analyze => { compare = analyze; });
  // #295. The host selects the comparison only when consuming the
  // snapshot. This choice never reaches the guest or its live predictor.
  return async (browser, mode) => {
    if (browser.isConnected() !== false) throw Error('Observation requires shutdown');
    const result = finish();
    const analyze = compare;
    compare = undefined;
    if (analyze) result.positions = await analyze(mode);
    return result;
  };
}

function watch(t, details, afterShutdown) {
  let snapshot;
  function capture(start, targets, doc, styles, observer) {
    const routes = targets.length;
    const distinct = new Set(targets).size;
    if (!doc || doc.url !== start || !doc.requests.get(start)?.received) {
      snapshot = { routes, distinct };
      return;
    }
    // Take only request-time evidence. Never consult the live document
    // after the stop, even if another browser notification follows.
    const pending = [];
    for (const [target, request] of doc.requests) {
      if (request.type !== 'Script' || request.received || doc.deliveries.has(target)) continue;
      const { held, before, stack } = request;
      pending.push({ target, held: !!held, before, stack });
    }
    if (details && pending.length <= 6) {
      for (const entry of pending) {
        entry.addresses = targets.filter(target => target === entry.target).length;
        entry.origin = captureOrigin(styles, observer, entry.target);
      }
    }
    snapshot = { routes, distinct, start, pending };
    if (details && pending.length && pending.length <= 6) {
      snapshot.inventory = captureStartup(doc, styles, pending);
    }
  }
  process.once('pending-pair', capture);
  t.after(() => process.off('pending-pair', capture));
  return () => {
    if (!snapshot) return;
    const { routes, distinct, start, pending, inventory } = snapshot;
    snapshot = undefined;
    if (!pending) return { routes, distinct };
    const result = { routes, distinct, native: pending.length,
      held: pending.filter(r => r.held).length };
    if (details) {
      if (!pending.length || pending.length > 6) return result;
      result.commonSnapshot = !!pending[0].before && pending.every(r => r.before === pending[0].before);
      const lists = new Map();
      result.checks = pending.map(({ target, held, addresses, before, stack, origin }, index) => {
        const check = { held, addresses, ...origin(), ...describeRequest({ url: start, target, ...stack }, before, lists) };
        // Compare bounded positions, never functions, arguments or the
        // identities of the requested files. Only retain a row number.
        if (stack?.count && stack.count === stack.frames.length && stack.frames.every(f =>
          f.scriptId && f.url && Number.isSafeInteger(f.lineNumber) && Number.isSafeInteger(f.columnNumber))) {
          const first = pending.findIndex(r => r.stack?.count === stack.count && r.stack.frames.length === stack.count &&
            stack.frames.every((f, i) => {
              const other = r.stack.frames[i];
              return f.scriptId === other.scriptId && f.url === other.url &&
                f.lineNumber === other.lineNumber && f.columnNumber === other.columnNumber;
            }));
          if (first >= 0 && first < index) check.samePositionsAs = first + 1;
        }
        return check;
      });
      if (inventory) result.inventory = inventory(result.checks, afterShutdown);
      return result;
    }
    // Compare at most two independent browser requests against the same
    // earlier prediction. An address alone never establishes the caller.
    if (!pending.length || pending.length > 2) return result;
    const set = pending[0].before;
    if (!set || set.ambiguous || set.calls > 32 || pending.some(r => r.before !== set) ||
        !set.choices.length || set.choices.length > 2) return result;
    const [a, b] = set.choices;
    if (b && (a.target === b.target || a.key === b.key || a.id === b.id)) return result;
    result.candidates = set.choices.length;
    result.checks = pending.map(({ target, held, stack }) => {
      const selected = set.choices.find(c => c.target === target);
      const stage = selected ? requestMapping({ url: start, target, ...stack }, selected).stage : 'address';
      return { held, stage };
    });
    return result;
  };
}

// #285. Use only the original inert tag inventory and the inputs already
// handed off at the cutoff. Parse after shutdown. No results go to the guest.
function captureStartup(doc, styles, pending) {
  const start = doc.url, before = doc.startupSnapshot;
  if (!before || !styles?.scriptHints || styles.sealed || styles.url !== start ||
      styles.body !== doc.deliveries.get(start)) return;
  const tags = styles.scriptHints.scripts.length;
  const inputs = [];
  for (const [url, bytes] of doc.deliveries) {
    const request = doc.requests.get(url);
    if (request?.type === 'Script') inputs.push({ url, bytes, reason: request.reason, received: request.received });
  }
  const current = pending.every(r => r.before === before);
  return (checks, afterShutdown) => {
    const report = { tags, handed: inputs.length, confirmed: inputs.filter(s => s.received).length, current };
    if (!current || before.accepted + before.skipped !== inputs.length ||
        inputs.some(s => !s.received || !['parser', 'preload'].includes(s.reason))) return report;
    const analysis = predictions(start, true);
    const skipped = inputs.filter(s => !analysis.observe(s.bytes));
    const set = analysis.snapshot();
    if (set.accepted !== before.accepted || set.skipped !== before.skipped) return report;
    // Anchor the loader to a verified original mapping. Equal URLs or
    // suggestive frame positions alone cannot identify that source.
    const anchor = pending.find((_, i) => checks[i].stage === 'mapped');
    const loader = anchor?.stack?.frames[0];
    const commonLoader = !!loader && pending.every(({ stack }) => {
      const frame = stack?.frames[0];
      return frame?.url === loader.url && frame.scriptId === loader.scriptId;
    });
    Object.assign(report, { accepted: set.accepted, skipped: set.skipped,
      oversized: skipped.filter(s => s.bytes.length > 65536).length,
      skippedPreloads: skipped.filter(s => s.reason === 'preload').length,
      commonLoader, calls: set.calls, candidates: set.choices.length, ambiguous: set.ambiguous });
    if (commonLoader) {
      report.skippedLoader = skipped.some(s => s.url === loader.url);
      report.complete = tags === inputs.length && skipped.length === 1 && report.skippedLoader;
    }
    afterShutdown?.(mode => comparePositions(start, inputs, pending, report, set, mode));
    // Test the positions individually even if the group exceeds its
    // budget. A local match is neither a live prediction nor a grant.
    for (const [i, { target, stack }] of pending.entries()) {
      const matches = set.choices.filter(c => c.target === target);
      checks[i].localMatches = matches.length;
      if (set.ambiguous || matches.length !== 1 || !stack) continue;
      checks[i].localStage = requestMapping({ url: start, target, ...stack }, matches[0], true).stage;
    }
    return report;
  };
}

// A worker refusal discards the entire extended inventory. Still report
// whether the original smaller sources explain the individual frames.
// Neither a position match nor a complete inventory proves a native hold.
async function comparePositions(start, inputs, pending, report, original, mode) {
  const large = inputs.filter(s => s.bytes.length > 65536);
  const result = { bytes: large.reduce((sum, s) => sum + s.bytes.length, 0),
    largest: Math.max(0, ...large.map(s => s.bytes.length)),
    overLimit: large.filter(s => s.bytes.length > 256 * 1024).length };
  // #299. Select the same worker and budget as the isolated trial only
  // here, after shutdown. Earlier comparisons keep their original worker.
  const selective = mode === 'selective';
  const parser = boundedInventory(startupWorker({ selective }), new URL('../ilts-04/package.json', import.meta.url),
    result, selective ? 'budget' : mode);
  const signal = AbortSignal.timeout(3000);
  let set = original;
  try {
    for (const s of large) await parser.prepare(s.bytes, signal);
    const extended = predictions(start, true, parser.entries);
    for (const s of inputs) extended.observe(s.bytes);
    set = extended.snapshot();
  } catch (error) {
    if (!result.inventory.stop) throw error;
  }
  result.basis = set === original ? 'original' : 'extended';
  result.complete = set !== original && report.tags === inputs.length && report.skippedLoader === true &&
    report.commonLoader && set.skipped === 1 && set.accepted === inputs.length - 1 && !set.ambiguous;
  result.calls = set.calls;
  result.candidates = set.choices.length;
  result.addresses = new Set(set.choices.map(c => c.target)).size;
  result.rule = set.ambiguous ? 'ownership' : set.calls > 32 ? 'calls' :
    !set.choices.length || set.choices.length > 12 ? 'entries' : positionGroups(set.choices).rule;
  result.checks = pending.map(({ target, stack }) => {
    const choices = set.choices.filter(c => c.target === target);
    const row = { candidates: choices.length };
    if (!stack || !choices.length || choices.length > 2) return row;
    if (choices.length === 2) {
      const [a, b] = choices;
      row.sameKey = a.key === b.key;
      row.sameChild = a.id === b.id;
      row.sameRequester = a.requester === b.requester;
    }
    row.stages = choices.map(choice => requestMapping({ url: start, target, ...stack }, choice, true).stage);
    row.exact = row.stages.filter(stage => stage === 'mapped').length;
    return row;
  });
  return result;
}
