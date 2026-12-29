// #402. Only the isolated article comparison uses this policy. No network
// client or page-provided permission. The host parses before document release.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fingerprint } from './application-runtime.mjs';
import { externalRefusals, observeAssets, observeDocument } from './external-refusals.mjs';
import { publicAddress } from '../../skills/a11yquest-playwright/scripts/public-guest.mjs';
import { resource } from './multipage-assets.mjs';

export function inventory(entries, origin) {
  assert(Array.isArray(entries) && entries.length <= 64, 'Declaration limit');
  const files = [], seen = new Set();
  for (const [path, kind] of entries) {
    if (kind !== 'stylesheet' && kind !== 'script') continue;
    assert(typeof path === 'string' && path.length <= 200 && !seen.has(path), 'Ambiguous declaration');
    seen.add(path);
    const blocked = path.startsWith('https://');
    if (blocked) {
      const address = publicAddress(path);
      assert(address.origin !== origin && address.href === path, 'Unexpected origin');
      resource(address.pathname, kind);
    } else {
      assert(path.startsWith('/'), 'Expected root-relative asset');
      resource(path, kind, true);
    }
    files.push({ path, kind, blocked });
  }
  const withheld = files.filter(file => file.blocked);
  assert(withheld.length && withheld.length <= 4 && withheld.filter(f => f.kind === 'script').length <= 1 &&
    withheld.filter(f => f.kind === 'stylesheet').length <= 3, 'Outside refusal budget');
  return files;
}

export function coveragePage(files, pin) {
  return files.flatMap(({ path, kind, blocked }, index) =>
    blocked ? [{ kind, id: fingerprint([pin, index, kind, path]) }] : []);
}

export const warning = 'Limited coverage. The browser blocked external scripts or stylesheets on this journey. ' +
  'This can change what appears, the keyboard path and where links lead. The actual impact is unknown.';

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
export function articleGuard(origin, files) {
  const probe = { pages: 0, denied: 0, failed: 0, network: 0, errors: 0 };
  const addresses = new Set();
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
    else if (event !== 'load' || doc.local.get(url) !== kind || !doc.pending.delete(url)) stop('Unexpected load');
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
            blocked: new Set(), local: new Map(), pending: new Set(), files: [], loaded: { stylesheet: 0, script: 0 } };
        }
        if (!doc || doc.sealed || doc.requests.has(url) || addresses.add(url).size > 64) {
          return stop('unexpected request');
        }
        if (doc.local.has(url) && (frameId !== doc.frame || loaderId !== doc.loader ||
            event.documentURL !== doc.url || event.initiator?.type !== 'parser' ||
            event.initiator.url !== doc.url || event.initiator.stack || event.request.isLinkPreload)) {
          return stop('unexpected first-party source');
        }
        doc.requests.set(url, { requestId, type });
        if (has(url)) refusals.requested(event);
      });
      session.on('Network.responseReceived', event => {
        const { type, requestId, response: { url } } = event;
        const record = doc?.requests.get(url);
        if (!record || record.requestId !== requestId || record.received) return stop('unexpected response');
        record.received = true;
        doc.deliveries.add(url);
        if (type === 'Document') {
          const declarations = files.get(url)?.dependencies;
          if (!declarations || doc.url !== url) return stop('missing declarations');
          doc.files = declarations;
          for (const file of declarations) {
            if (file.blocked) doc.blocked.add(file.path);
            else doc.local.set(origin + file.path, file.kind);
          }
          doc.pending = new Set(doc.local.keys());
          probe.pages++;
          refusals.open(doc, declarations.filter(file => file.blocked));
        } else refusals.response(event);
      });
      session.on('Network.loadingFailed', event => refusals.network(event));
      await observeAssets(native, observeDocument, key, report, stop, true, rendered);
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
      if (!doc?.ready || doc.pending.size || !doc.blocked.size) return stop('incomplete declaration evidence');
      for (const [url, kind] of doc.local) {
        const record = doc.requests.get(url);
        if (!record?.received || record.type.toLowerCase() !== kind) return stop('missing first-party response');
      }
      refusals.confirm();
      if (probe.denied !== probe.failed || probe.denied !== probe.network || probe.denied !== probe.errors) {
        return stop('incomplete refusal');
      }
      doc.sealed = true;
    },
  };
}
