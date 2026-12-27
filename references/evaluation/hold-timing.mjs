import assert from 'node:assert/strict';

// Check the allowed report fields before recording anything from a visit.
export function assertHoldReport(report) {
  if (report.outcome === 'ineligible') {
    assert.equal(Object.keys(report).length, 1);
    return;
  }
  const { outcome, cutoff, lateUs } = report;
  assert.deepEqual(Object.keys(report).sort(), ['cutoff', 'lateUs', 'outcome']);
  assert(['complete', 'already', 'expired', 'closed', 'cancelled', 'conflict'].includes(outcome));
  assert(Array.isArray(cutoff) && Array.isArray(lateUs) && cutoff.length === lateUs.length);
  assert(cutoff.length >= 1 && cutoff.length <= 6);
  for (const [index, held] of cutoff.entries()) {
    assert.equal(typeof held, 'boolean');
    const us = lateUs[index];
    if (held) assert.equal(us, null);
    else if (us !== null) assert(Number.isInteger(us) && us >= 0 && us <= 10000);
    else assert(outcome !== 'complete' && outcome !== 'already');
  }
}

// #301. Only after the original guest aborts. The cloned entries have no
// resolvers. Matching a delayed marker can only finish a timing report.
export async function observeHolds({ start, session, current, pending, held, identify }, targets, context, signal) {
  const doc = current();
  const routes = new Set(targets);
  const refused = { outcome: 'ineligible' };
  if (!doc || !routes.size || routes.size > 6 || routes.size !== targets.length ||
      pending.size + held.size !== routes.size) return refused;
  const rows = [...doc.requests].filter(([, request]) => !request.received);
  if (rows.length !== routes.size) return refused;
  const ids = rows.map(([, request]) => request.requestId);
  const cutoff = ids.map(id => held.has(id));
  const unbound = new Set(rows.filter((_, i) => !cutoff[i]).map(([url]) => url));
  let until = start + 10;
  for (const entry of pending.values()) {
    if (entry.doc !== doc || entry.type !== 'Script' || !unbound.delete(entry.url) ||
        !Number.isFinite(entry.until)) return refused;
    until = Math.min(until, entry.until);
  }
  const { frame, loader } = doc;
  const requestCount = doc.requests.size;
  function intact() {
    return current() === doc && doc.frame === frame && doc.loader === loader &&
      doc.requests.size === requestCount && rows.every(([url, request], i) =>
        routes.has(url) && doc.requests.get(url) === request && request.type === 'Script' &&
        ids[i] && request.requestId === ids[i] && !request.received && !doc.deliveries.has(url));
  }
  if (unbound.size || new Set(ids).size !== ids.length || !intact()) return refused;
  const lateUs = ids.map(() => null);
  if (signal.aborted) return { cutoff, lateUs, outcome: 'cancelled' };
  if (!pending.size) return { cutoff, lateUs, outcome: 'already' };
  const remaining = until - performance.now();
  if (remaining <= 0) return { cutoff, lateUs, outcome: 'expired' };

  const pauses = new Set();
  const finished = Promise.withResolvers();
  let failure;
  function end(reason) {
    failure ??= reason;
    finished.resolve();
  }
  const conflict = () => end('conflict');
  const closed = () => end('closed');
  const cancelled = () => end('cancelled');
  function pause(event) {
    if (failure) return;
    if (performance.now() >= until) return end('expired');
    const match = identify(event, pending, conflict);
    const index = ids.indexOf(event.networkId);
    if (!match || pauses.has(event.requestId) || index < 0 || cutoff[index] ||
        lateUs[index] !== null || !intact()) return conflict();
    const now = performance.now();
    if (now >= until) return end('expired');
    pending.delete(match.token);
    pauses.add(event.requestId);
    lateUs[index] = Math.round((now - start) * 1000);
    if (!pending.size) finished.resolve();
  }

  const timer = setTimeout(() => end('expired'), Math.ceil(remaining));
  const events = [
    [context, 'request', conflict], [context, 'close', closed], [session, 'close', closed],
    [session, 'Network.requestWillBeSent', conflict], [session, 'Network.loadingFailed', conflict],
    [session, 'Network.responseReceived', conflict], [session, 'Fetch.requestPaused', pause],
  ];
  for (const [source, event, listener] of events) source.on(event, listener);
  signal.addEventListener('abort', cancelled, { once: true });
  try {
    await finished.promise;
    if (signal.aborted) failure ??= 'cancelled';
    if (!intact()) failure ??= 'conflict';
    if (performance.now() >= until) failure ??= 'expired';
    return { cutoff, lateUs, outcome: failure ?? 'complete' };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancelled);
    for (const [source, event, listener] of events) source.off(event, listener);
  }
}
