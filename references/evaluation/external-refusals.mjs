// #363 and #402. Shared by the simulated guest and the disconnected article lab.
import { publicAddress } from '../../skills/a11yquest-playwright/scripts/public-guest.mjs';
import { unsafeGuestAction } from '../../skills/a11yquest-playwright/scripts/interactive.mjs';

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

// Allow only trusted errors on the exact refused elements. The host
// independently checks the original declarations and the network failures.
export function observeDocument(key, inventory, multiple) {
  const say = inventory ? (...parts) => globalThis[key](key + ' ' + parts.join(' ')) : console.warn.bind(console, key);
  const stop = () => say('stop');
  let refused;
  const loaded = new Map();
  let atReady;
  addEventListener('error', event => {
    const el = event.target;
    if (multiple && (el instanceof HTMLScriptElement || el instanceof HTMLLinkElement)) {
      const js = el instanceof HTMLScriptElement;
      const url = js ? el.src : el.href;
      if (!event.isTrusted || !el.isConnected || el.parentElement !== document.head || loaded.has(el) ||
          url !== el.getAttribute(js ? 'src' : 'href') || (atReady && atReady.get(el) !== url)) return stop();
      loaded.set(el, url);
      return say('error', js ? 'script' : 'stylesheet', url);
    }
    if (!(el instanceof HTMLScriptElement)) return;
    if (!event.isTrusted || refused || document.scripts.length !== 1 ||
        el !== document.scripts[0] || !el.isConnected || el.src !== el.getAttribute('src')) return stop();
    refused = el;
    say('error', 'script', el.src);
  }, true);
  // Matching URLs alone would also accept a clone substituted after load.
  if (inventory) document.addEventListener('load', event => {
    const el = event.target;
    if (!(el instanceof HTMLScriptElement || el instanceof HTMLLinkElement)) return;
    if (!event.isTrusted || !el.isConnected || el.parentElement !== document.head || loaded.has(el)) return stop();
    const url = el.src || el.href;
    if (atReady && atReady.get(el) !== url) return stop();
    loaded.set(el, url);
    say('load', el instanceof HTMLScriptElement ? 'script' : 'stylesheet', url);
  }, true);
  addEventListener('DOMContentLoaded', event => {
    if (!event.isTrusted || event.target !== document) return stop();
    let current;
    try { current = inventory?.(document, multiple); }
    catch { return stop(); }
    if (!multiple && (document.scripts.length !== Number(!!refused) + (current?.script.length ?? 0) ||
        (refused && refused !== document.scripts[0]))) return stop();
    if (current) {
      // A stylesheet can report its load after DOMContentLoaded. Pin the
      // exact elements now and require every load at the normal guard cutoff.
      atReady = new Map();
      for (const el of document.querySelectorAll('script,link')) atReady.set(el, el.src || el.href);
      for (const [el, url] of loaded) if (atReady.get(el) !== url) return stop();
      say('ready', JSON.stringify(current));
    }
    new MutationObserver(stop).observe(document, {
      subtree: true, childList: true, attributes: true, characterData: true,
    });
  }, { once: true });
  addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!event.isTrusted || !link || event.defaultPrevented) return stop();
    say('click', link.href);
  }, true);
}

// Use a browser-only binding instead of reading reports from application
// console output. Bind it to this frame and each fresh document context.
export async function observeAssets(native, observe, key, report, stop, multiple, inventory) {
  const { session, current } = native;
  let context, document;
  session.on('Runtime.executionContextCreated', ({ context: world }) => {
    if (world.name !== key) return;
    document = current();
    if (!document || world.auxData?.isDefault !== false || world.auxData.frameId !== document.frame) return stop('world');
    context = world.id;
  });
  session.on('Runtime.bindingCalled', ({ name, executionContextId, payload }) => {
    if (name !== key) return;
    if (!context || context !== executionContextId || document !== current()) return stop('world');
    report(payload);
  });
  await session.send('Runtime.enable');
  await session.send('Runtime.addBinding', { name: key, executionContextName: key });
  await session.send('Page.addScriptToEvaluateOnNewDocument', { worldName: key,
    source: '(' + observe + ')(' + JSON.stringify(key) + ', ' + inventory + ', ' + multiple + ')' });
}
