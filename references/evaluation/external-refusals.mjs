// #363. Embedded only in the simulated guest and its independently run ZIP.
// One route can correspond to several elements at a repeated address. Require
// a unique declaration within each document, and fresh evidence after a click.
export function externalRefusals(native, probe, stop, testOnly, multiple) {
  const seen = new Set();
  if (multiple) probe.byPage = [];
  let doc, entries, ids, sealed;

  function find(url, kind) {
    if (!doc || sealed || doc !== native.current()) return;
    const item = entries.get(url);
    if (item?.kind === kind) return item;
  }
  function record(item, channel, count) {
    if (!item?.request || item[channel]) return stop(channel);
    // Fault injection in the disposable comparison can only remove evidence.
    const report = channel === 'failed' ? 'request' : channel;
    if (testOnly.omit === report || testOnly.omit === report + ':' + probe.pages + ':' + item.position) return;
    item[channel] = true;
    probe[count]++;
  }

  return {
    open(current, declarations) {
      if (doc && !sealed) return stop('unfinished');
      doc = current;
      entries = new Map();
      ids = new Map();
      sealed = false;
      for (const { kind, path } of declarations) {
        let file;
        try { file = publicAddress(path); }
        catch { return stop('scope'); }
        if (file.origin === new URL(doc.url).origin || !file.pathname.endsWith(kind === 'script' ? '.js' : '.css') ||
            unsafeGuestAction(file.pathname)) return stop('scope');
        if (entries.has(file.href)) return stop('duplicate');
        entries.set(file.href, { kind, position: entries.size + 1 });
      }
    },
    requested(event) {
      const { request, requestId, initiator, type } = event;
      const item = find(request.url, type.toLowerCase());
      const entry = doc?.requests.get(request.url);
      if (!item || item.id || !requestId || seen.has(requestId) || entry?.requestId !== requestId ||
          entry.type !== type || event.frameId !== doc.frame || event.loaderId !== doc.loader ||
          event.documentURL !== doc.url || initiator?.type !== 'parser' || initiator.url !== doc.url ||
          initiator.stack || request.isLinkPreload || !doc.requests.get(doc.url)?.received) return stop('identity');
      seen.add(requestId);
      ids.set(requestId, item);
      item.id = requestId;
    },
    async deny(route) {
      const request = route.request();
      const item = find(request.url(), request.resourceType());
      if (!item || item.request || request.isNavigationRequest() || request.postDataBuffer() ||
          request.headers().authorization) return stop('request');
      item.request = request;
      probe.denied++;
      await route.abort('blockedbyclient');
    },
    failed(request) {
      const item = find(request.url(), request.resourceType());
      if (item?.request !== request || !request.failure()?.errorText.startsWith('net::ERR_BLOCKED_BY_CLIENT')) {
        return stop('request');
      }
      record(item, 'failed', 'failed');
    },
    network(event) {
      const item = ids?.get(event.requestId);
      if (!item && !seen.has(event.requestId) && !['Script', 'Stylesheet'].includes(event.type)) return;
      if (sealed || doc !== native.current() || !item || item.kind !== event.type?.toLowerCase() ||
          !event.errorText.startsWith('net::ERR_BLOCKED_BY_CLIENT')) return stop('failure');
      record(item, 'network', 'network');
    },
    error(kind, url) { record(find(url, kind), 'element', 'errors'); },
    response(event) {
      if (entries?.has(event.response.url) || ids?.has(event.requestId)) stop('response');
    },
    confirm() {
      if (sealed) return;
      if (!doc || doc !== native.current()) return stop('incomplete');
      for (const [url, item] of entries) {
        const entry = doc.requests.get(url);
        if (!item.id || !item.request || entry?.requestId !== item.id || entry.received ||
            doc.deliveries.has(url) || !item.failed || !item.network || !item.element) return stop('incomplete');
      }
      sealed = true;
      if (multiple) probe.byPage.push(Array.from(entries.values(), item => item.kind));
    },
  };
}
