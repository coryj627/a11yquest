// #237. Only the disposable header builds opt in. Eligibility starts after
// the normal synchronous setup checks, before the first author action.
export function receiptWindow({ session, current }, page, signal, counts, mode, notify) {
  const delivered = new WeakSet();
  const context = page.context();
  page.on('response', response => {
    if (response.status() === 200 && !Object.hasOwn(response.headers(), 'x-trial-response')) {
      delivered.add(response.request());
    }
  });
  let used = false;
  return function begin(network) {
    if (used || signal.aborted || network.size !== 1) return;
    const [record] = network.values();
    const { event, doc, request } = record;
    const id = event.networkId;
    const url = event.request.url;
    const observed = doc.requests.get(url);
    if (!record.sent || !delivered.has(request) || request.url() !== url || event.resourceType !== 'Script' ||
        !id || network.get(id) !== record || current() !== doc || !doc.deliveries.has(url) ||
        observed?.requestId !== id || observed.received || observed.type !== 'Script' ||
        counts.directImports !== 1 || counts.blockedEvaluation !== 2 ||
        counts.idResponses !== 2 || counts.idPauses !== 3 || counts.scriptResponses !== 2) return;
    used = true;
    const start = performance.now();
    const limit = 10;
    const pending = Promise.withResolvers();
    let failure, receivedAt;
    const end = reason => {
      failure ??= reason;
      pending.resolve();
    };
    const conflict = () => end('conflict');
    const closed = () => end('closed');
    const cancelled = () => end('cancelled');
    // The original observer and the native response handler run first.
    // A raw protocol event must never stand in for their verification.
    const received = report => {
      if (receivedAt !== undefined || report.requestId !== id || current() !== doc ||
          !observed.received || network.size || counts.idResponses !== 3) return conflict();
      receivedAt = performance.now();
      pending.resolve();
    };
    const timer = setTimeout(() => end('unobserved'), limit);
    context.once('request', conflict);
    session.once('Network.requestWillBeSent', conflict);
    session.once('Network.loadingFailed', conflict);
    session.on('Network.responseReceived', received);
    session.once('close', closed);
    signal.addEventListener('abort', cancelled, { once: true });
    counts.receiptCutoff = counts.idResponses;
    notify();
    return pending.promise.then(() => {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancelled);
      session.off('close', closed);
      session.off('Network.responseReceived', received);
      session.off('Network.loadingFailed', conflict);
      session.off('Network.requestWillBeSent', conflict);
      context.off('request', conflict);
      const now = performance.now();
      if (signal.aborted) failure ??= 'cancelled';
      if (current() !== doc || doc.requests.get(url) !== observed || !observed.received ||
          observed.requestId !== id || network.size) failure ??= 'conflict';
      if (now - start >= limit) failure ??= 'expired';
      counts.receiptTiming = failure ?? 'late';
      if (receivedAt !== undefined) counts.receiptUs = Math.round((receivedAt - start) * 1000);
      return mode === 'synchronize' && !failure && receivedAt !== undefined;
    });
  };
}
