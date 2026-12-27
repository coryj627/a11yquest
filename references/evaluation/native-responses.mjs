// #235. Embedded only in the disposable header comparison. Playwright owns
// each route, Chromium holds its empty denial, and the original guard is the
// only source of bytes. Neither a pause nor the marker can grant a read.
export async function nativeResponses({ session, current, stylesheets, atCutoff }, counts, signal, stop, receipt, afterStop) {
  const types = new Map([['document', 'Document'], ['script', 'Script']]);
  if (stylesheets) types.set('stylesheet', 'Stylesheet');
  const marker = 'x-trial-response';
  const waiting = new Map();
  const network = new Map();
  const pauses = new Set();
  const seen = new Set();
  let failed = false;
  function cancel() {
    failed = true;
    for (const entry of waiting.values()) entry.resolve();
    waiting.clear();
  }
  function refuse(reason) {
    if (failed || signal.aborted) return;
    cancel();
    counts.idStop = reason;
    stop();
  }
  signal.throwIfAborted();
  // #301. An isolated diagnostic can inspect the first stop. Never pass
  // it a resolver, delivery callback or the live waiting map.
  signal.addEventListener('abort', () => {
    if (failed || !atCutoff) return cancel();
    const start = performance.now();
    const pending = new Map();
    for (const [token, { type, url, doc, until }] of waiting) pending.set(token, { type, url, doc, until });
    const held = new Set();
    for (const [id, record] of network) {
      if (record.sent || record.doc !== current()) return cancel();
      held.add(id);
    }
    cancel();
    atCutoff({ start, session, current, pending, held, identify });
  }, { once: true });
  session.once('close', () => {
    if (waiting.size || network.size) refuse('closed');
    cancel();
  });
  function matches(doc, event) {
    const request = doc?.requests.get(event.request.url);
    return doc && current() === doc && doc.frame === event.frameId &&
      request?.type === event.resourceType && request.requestId === event.networkId &&
      !request.received && !event.redirectedRequestId && event.request.method === 'GET';
  }
  function identify(event, entries, reject) {
    const fields = event.responseHeaders?.filter(h => h.name.toLowerCase() === marker);
    const entry = fields?.length === 1 && entries.get(fields[0].value);
    if (!entry || event.responseStatusCode !== 403 || event.responseErrorReason ||
        entry.url !== event.request.url || entry.type !== event.resourceType) return reject('route');
    if (!event.requestId || !event.networkId || pauses.has(event.requestId) ||
        seen.has(event.networkId)) return reject('identity');
    const doc = current();
    if ((entry.type !== 'Document' && entry.doc !== doc) || !matches(doc, event)) return reject('observer');
    return { token: fields[0].value, entry, doc };
  }
  session.on('Fetch.requestPaused', event => {
    if (failed) return;
    const match = identify(event, waiting, refuse);
    if (!match) return;
    const { token, entry, doc } = match;
    // A cutoff can occur before hold() resumes or its timer runs.
    if (performance.now() >= entry.until) return refuse('timeout');
    waiting.delete(token);
    pauses.add(event.requestId);
    seen.add(event.networkId);
    network.set(event.networkId, { event, doc, sent: false });
    counts.idPauses = (counts.idPauses ?? 0) + 1;
    entry.resolve(network.get(event.networkId));
  });
  // This is a post-delivery consistency check only. The existing observer
  // registers first and has to accept the response for this document.
  session.on('Network.responseReceived', ({ requestId, response }) => {
    const record = network.get(requestId);
    if (!record || failed) return;
    const { doc, event, sent } = record;
    if (!sent || current() !== doc || response.url !== event.request.url ||
        !doc.requests.get(response.url)?.received || response.status !== 200 ||
        Object.keys(response.headers).some(h => h.toLowerCase() === marker)) return refuse('response');
    network.delete(requestId);
    counts.idResponses = (counts.idResponses ?? 0) + 1;
  });
  session.on('Network.loadingFailed', ({ requestId }) => {
    if (network.has(requestId)) refuse('loading');
  });
  await session.send('Fetch.enable', { patterns: [...types.values()].map(resourceType =>
    ({ resourceType, requestStage: 'Response' })) });
  return {
    confirm(setup = false) {
      if (setup && !failed && !waiting.size && network.size && receipt) {
        const pending = receipt(network);
        if (pending) return pending.then(verified => {
          if (!verified) refuse('incomplete');
          this.confirm();
        });
      }
      if (waiting.size || network.size) {
        refuse('incomplete');
        if (counts.idStop === 'incomplete') afterStop?.(session, network, counts);
      }
      signal.throwIfAborted();
      if (failed) throw Error('Native observer unavailable');
    },
    async hold(route) {
      const request = route.request();
      const type = types.get(request.resourceType());
      if (!type || failed || signal.aborted) throw Error('No native response');
      const token = globalThis.crypto.randomUUID();
      const { promise, resolve } = Promise.withResolvers();
      // A missing interceptor gets only an inert denial. Never send the
      // intended bytes through Playwright or continue to the network.
      const until = performance.now() + 250;
      waiting.set(token, { resolve, type, url: request.url(), doc: current(), until });
      const timer = setTimeout(() => refuse('timeout'), 250);
      const denial = route.fulfill({ status: 403, body: '', headers: {
        [marker]: token, 'content-type': 'text/plain', 'x-content-type-options': 'nosniff',
        'cache-control': 'no-store', 'content-security-policy': "default-src 'none'",
      } }).catch(() => refuse('denial'));
      const record = await promise;
      clearTimeout(timer);
      if (performance.now() >= until) refuse('timeout');
      if (!record || failed) throw Error('No native match');
      if (receipt) record.request = request;
      return async ({ status, headers, body }) => {
        const { doc, event } = record;
        if (failed || signal.aborted || status !== 200 || !Buffer.isBuffer(body) || record.sent ||
            network.get(event.networkId) !== record || !matches(doc, event) ||
            doc.deliveries.get(event.request.url) !== body) {
          refuse('stale');
          throw Error('Invalid native handoff');
        }
        record.sent = true;
        await Promise.all([denial, session.send('Fetch.fulfillRequest', {
          requestId: event.requestId, responseCode: status, body: body.toString('base64'),
          responseHeaders: Object.entries(headers).map(([name, value]) => ({ name, value })),
        })]);
      };
    },
  };
}
