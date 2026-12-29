// #402 and #404. Only the isolated article comparisons use this policy. No network
// client or page-provided permission. The host parses before document release.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { EventEmitter, once } from 'node:events';
import { fingerprint } from './application-runtime.mjs';
import { externalRefusals, observeAssets, observeDocument } from './external-refusals.mjs';
import { publicAddress } from '../../skills/a11yquest-playwright/scripts/public-guest.mjs';
import { resource, selectorFile } from './multipage-assets.mjs';

// No origin-blind keys. Identical paths at two providers are distinct
// resources, including in the replay's independently rebuilt inventory.
export function providerFile(url, source, expected) {
  assert(typeof url === 'string' && url.length <= 200);
  const address = publicAddress(url);
  assert(address.origin !== source && address.href === url, 'Unexpected origin');
  const file = resource(address.pathname, expected);
  assert(['script', 'stylesheet'].includes(file.type), 'Unsupported provider type');
  return { ...file, origin: address.origin, id: fingerprint([address.origin, file.id]) };
}

// A discovery state belongs to one visit, separately held by the host
// and runner. Exact catalogs and withheld-file trials have no such state.
export function inventory(entries, origin, external, catalog, discovery) {
  assert(Array.isArray(entries) && entries.length <= 64, 'Declaration limit');
  const files = [], seen = new Set(), providers = [];
  let local = discovery?.local;
  for (const [path, kind] of entries) {
    if (kind !== 'stylesheet' && kind !== 'script') continue;
    assert(typeof path === 'string' && path.length <= 200 && !seen.has(path), 'Ambiguous declaration');
    seen.add(path);
    const outside = path.startsWith('https://');
    if ((catalog || discovery) && (outside || path.includes('?'))) {
      const file = selectorFile(path, kind, origin);
      if (catalog) assert(catalog.includes(file.id), 'Selector outside catalog');
      if (outside) providers.push(file);
      else if (discovery) {
        assert(!local || local === file.id, 'Changed local edition');
        local = file.id;
      }
    } else if (outside) {
      providers.push(providerFile(path, origin, kind));
    } else {
      assert(path.startsWith('/'), 'Expected root-relative asset');
      resource(path, kind, true);
    }
    files.push({ path, kind, blocked: outside && !external });
  }
  assert(providers.length && providers.length <= 4 && providers.filter(f => f.type === 'script').length <= 1 &&
    providers.filter(f => f.type === 'stylesheet').length <= 3, 'Outside provider budget');
  const ids = providers.map(file => file.id).sort();
  if (discovery) {
    const roles = new Set(providers.map(file => fingerprint([file.origin, file.type])));
    assert.deepEqual([...roles].sort(), external, 'Unapproved provider roles');
    const key = fingerprint(ids);
    assert(!discovery.providers || discovery.providers === key, 'Changed provider set');
    discovery.providers = key;
    discovery.local = local;
  } else if (external) assert.deepEqual(ids, external, 'Outside provider scope');
  return files;
}

export function coveragePage(files, pin) {
  return files.flatMap(({ path, kind }, index) =>
    path.startsWith('https://') ? [{ kind, id: fingerprint([pin, index, kind, path]) }] : []);
}

export const warning = 'Limited coverage. The browser blocked external scripts or stylesheets on this journey. ' +
  'This can change what appears, the keyboard path and where links lead. The actual impact is unknown.';

export function coverage(plan, pages) {
  return plan.external ? { level: 'isolated', pages,
    notice: 'Isolated comparison. The broker supplied declared third-party files from local servers. ' +
      'The first visit records fingerprints for replay. Live behavior is unverified.' } :
    { level: 'limited', notice: warning, pages };
}

// Serialized into Chromium's isolated world. Preserve original declaration
// order across script execution, including same-name files on other hosts.
function rendered(root) {
  return Array.from(root.querySelectorAll('script[src],link[rel~="stylesheet" i]'), el => {
    if (el.parentElement !== root.head) throw Error();
    return [el.getAttribute(el.localName === 'script' ? 'src' : 'href'),
      el.localName === 'script' ? 'script' : 'stylesheet'];
  });
}

// Reuse the per-element, Playwright request and Chromium ID checks from
// #363. Each document needs new evidence, even for a repeated address.
export function articleGuard(origin, files, external) {
  const probe = { pages: 0, denied: 0, failed: 0, network: 0, errors: 0 };
  const addresses = new Set(), ids = new Set(), requests = new EventEmitter();
  let doc, refusals, stop;
  const has = url => doc?.blocked.has(url);
  const key = 'article' + randomUUID().replaceAll('-', '');
  function report(text) {
    if (!doc || !text.startsWith(key + ' ')) return stop('Unexpected asset report');
    const [, event, kind, url] = text.split(' ');
    if (event === 'click') return; // The trusted anchor observer verifies input.
    if (doc.sealed) return stop('Late asset report');
    if (event === 'ready') {
      const expected = doc.files.map(file => [file.path, file.kind]);
      if (doc.ready || text !== key + ' ready ' + JSON.stringify(expected)) return stop('Changed declarations');
      doc.ready = true;
    } else if (event === 'error') refusals.error(kind, url);
    else if (event !== 'load' || doc.active.get(url) !== kind || !doc.pending.delete(url)) stop('Unexpected load');
    else doc.loaded[kind]++;
  }

  return {
    has,
    async install(session, fail) {
      stop = reason => fail('Article evidence refused: ' + reason);
      const native = { session, current: () => doc };
      refusals = externalRefusals(native, probe, stop, {}, true);
      await session.send('Network.enable');
      session.on('Network.requestWillBeSent', event => {
        const { type, requestId, frameId, loaderId, request: { url } } = event;
        if (type === 'Document') {
          if (doc && !doc.sealed) return stop('unfinished document');
          doc = { url, frame: frameId, loader: loaderId, requests: new Map(), deliveries: new Set(),
            blocked: new Set(), active: new Map(), pending: new Set(), files: [], loaded: { stylesheet: 0, script: 0 } };
        }
        if (!doc || doc.sealed || doc.requests.has(url) || addresses.add(url).size > 64) {
          return stop('unexpected request');
        }
        if (external) {
          if (!requestId || ids.has(requestId) || ids.size >= 96 || event.redirectResponse) return stop('request ID');
          ids.add(requestId);
        }
        if (external && (type === 'Script' || type === 'Stylesheet') && !doc.active.has(url)) {
          return stop('undeclared source');
        }
        if (doc.active.has(url) && (!requestId || type.toLowerCase() !== doc.active.get(url) ||
            frameId !== doc.frame || loaderId !== doc.loader ||
            event.documentURL !== doc.url || event.initiator?.type !== 'parser' ||
            event.initiator.url !== doc.url || event.initiator.stack || event.request.isLinkPreload)) {
          return stop('unexpected asset source');
        }
        doc.requests.set(url, { requestId, type });
        if (has(url)) refusals.requested(event);
        if (external && doc.active.has(url)) requests.emit(url);
      });
      session.on('Network.responseReceived', event => {
        const { type, requestId, response: { url } } = event;
        const record = doc?.requests.get(url);
        if (!record || record.requestId !== requestId || record.received) return stop('unexpected response');
        if (external && (type !== record.type || event.frameId !== doc.frame || event.loaderId !== doc.loader)) {
          return stop('unmatched response');
        }
        record.received = true;
        doc.deliveries.add(url);
        if (type === 'Document') {
          const declarations = files.get(url)?.dependencies;
          if (!declarations || doc.url !== url) return stop('missing declarations');
          doc.files = declarations;
          for (const file of declarations) {
            if (file.blocked) doc.blocked.add(file.path);
            else doc.active.set(new URL(file.path, origin).href, file.kind);
          }
          doc.pending = new Set(doc.active.keys());
          probe.pages++;
          refusals.open(doc, declarations.filter(file => file.blocked));
        } else refusals.response(event);
      });
      session.on('Network.loadingFailed', event => refusals.network(event));
      await observeAssets(native, observeDocument, key, report, stop, true, rendered);
    },
    // The host accepts only an opaque key. Require independent browser
    // evidence of this exact parser request before asking for a scoped file.
    async beforeRead(url, kind, owner) {
      const current = doc;
      assert(external && current?.url === owner && !current.sealed, 'Unexpected provider document');
      // Playwright can pause a request before this CDP session reports
      // its initiator. Only a validated event for this URL can resume it.
      if (!current.requests.has(url)) await once(requests, url, { signal: AbortSignal.timeout(250) });
      const record = current.requests.get(url);
      assert(current === doc && !doc.sealed && doc.active.get(url) === kind && doc.pending.has(url) &&
        record?.requestId && record.type.toLowerCase() === kind && !record.received, 'Missing provider request');
    },
    loads() {
      assert(doc.sealed && doc.loaded.stylesheet && doc.loaded.script);
      return { ...doc.loaded, blocked: doc.blocked.size };
    },
    deny: route => refusals.deny(route),
    failed(request) {
      if (!has(request.url())) return false;
      refusals.failed(request);
      return true;
    },
    confirm() {
      if (!doc?.ready || doc.pending.size || (external ? doc.blocked.size : !doc.blocked.size)) {
        return stop('incomplete declaration evidence');
      }
      for (const [url, kind] of doc.active) {
        const record = doc.requests.get(url);
        if (!record?.received || record.type.toLowerCase() !== kind) return stop('missing asset response');
      }
      refusals.confirm();
      if (probe.denied !== probe.failed || probe.denied !== probe.network || probe.denied !== probe.errors) {
        return stop('incomplete refusal');
      }
      doc.sealed = true;
    },
  };
}
