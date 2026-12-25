// #277. Observe only the first interruption in a disposable paired trial.
// No handoff or permission can be derived from this observation.
import { requestMapping } from './module-mappings.mjs';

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
  insert('interactive', "  await context.route('**/*', async route => {", [
    "/* author */  stopped.addEventListener('abort', () => {",
    "/* author */    process.emit('pending-pair', start, scripts.pendingTargets(), initiators.native.current());",
    "/* author */  }, { once: true });",
  ].join('\n'));
}

export function watchPair(t) {
  let snapshot;
  function capture(start, targets, doc) {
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
    snapshot = { routes, distinct, start, pending };
  }
  process.once('pending-pair', capture);
  t.after(() => process.off('pending-pair', capture));
  return () => {
    if (!snapshot) return;
    const { routes, distinct, start, pending } = snapshot;
    snapshot = undefined;
    if (!pending) return { routes, distinct };
    const result = { routes, distinct, native: pending.length,
      held: pending.filter(r => r.held).length };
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
