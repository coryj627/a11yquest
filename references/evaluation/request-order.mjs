// #233. Disposable browser experiment only. The result can permit another
// check of the caller. It never authorizes a request or releases a response.
// This function is also embedded in the separately approved experimental ZIP.
export function notificationWindow(session, current) {
  let used = false;
  return function begin(document, input, page, stopped) {
    const doc = current();
    // Already observed (including invalid or incomplete) evidence goes
    // straight to the original check. Never wait for a better event.
    if (!doc || doc.requests.has(input)) return;
    if (used || stopped.aborted || document.sealed || document.imported ||
        document.url !== doc.url || doc.deliveries.get(doc.url) !== document.body ||
        !doc.requests.get(doc.url)?.received || doc.requests.size !== 2 ||
        doc.deliveries.size !== 2 || doc.deliveries.has(input)) return;
    const parent = [...doc.requests].find(([, r]) =>
      r.type === 'Script' && r.reason === 'parser' && r.received);
    if (!parent || !doc.deliveries.has(parent[0]) ||
        ![...doc.scripts.values()].some(script => script.url === parent[0])) return;
    used = true;
    const context = page.context();
    const limit = 10;
    const until = performance.now() + limit;
    const pending = Promise.withResolvers();
    let stop, seen = false;
    const conflict = () => pending.resolve(stop ??= 'conflict');
    const cancelled = () => pending.resolve(stop ??= 'cancelled');
    const report = event => {
      const request = doc.requests.get(input);
      // The existing observer runs first and rejects duplicates, redirects,
      // stale loaders and unverified contexts. Require its actual record.
      if (seen || current() !== doc || event.type !== 'Script' || event.request?.url !== input ||
          !request?.requestId || event.requestId !== request.requestId) return conflict();
      seen = true;
      pending.resolve('reported');
    };
    const timer = setTimeout(() => pending.resolve('expired'), limit);
    session.on('Network.requestWillBeSent', report);
    session.once('close', cancelled);
    context.once('request', conflict);
    stopped.addEventListener('abort', cancelled, { once: true });
    return pending.promise.then(result => {
      clearTimeout(timer);
      session.off('Network.requestWillBeSent', report);
      session.off('close', cancelled);
      context.off('request', conflict);
      stopped.removeEventListener('abort', cancelled);
      if (stop || stopped.aborted) return stop ?? 'cancelled';
      if (performance.now() >= until) return 'expired';
      if (current() !== doc || document.sealed || document.imported) return 'conflict';
      return result;
    });
  };
}
