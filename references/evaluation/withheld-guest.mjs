// Shared disposable guest for #353, #355, #357, #359, #361 and #363.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { start } from '../playwright/document-transport.mjs';
import { bindCoverage, discloseCoverage } from './limited-coverage.mjs';
import { concurrent, trialGuest } from './guest-trial.mjs';
import { externalRefusals } from './external-refusals.mjs';
import { activeDocument, firstParty, observeAssets } from './active-coverage.mjs';

// Embedded in the existing offline, scriptless Chromium parse. Only the
// active trial supplies an inventory for the script and stylesheet nodes.
export function simpleDocument(html, inventory) {
  // A fragment parse would drop attributes on the document and body.
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  const elements = parsed.querySelectorAll('*');
  if (elements.length > 512) throw Error('elementLimit');
  let source;
  for (const el of elements) {
    if (inventory && (el instanceof HTMLScriptElement || el instanceof HTMLLinkElement)) continue;
    if (inventory && /^(ARTICLE|SECTION|UL|LI|ASIDE)$/.test(el.tagName) && !el.attributes.length) continue;
    if (el instanceof HTMLScriptElement) {
      if (source || el.attributes.length !== 1 || !el.getAttribute('src') || el.textContent) throw Error();
      source = el.getAttribute('src');
    } else if (el instanceof HTMLAnchorElement) {
      if (!el.hasAttribute('href') || el.attributes.length !== 1) throw Error('anchor');
    } else if (!/^(HTML|HEAD|BODY|TITLE|HEADER|NAV|MAIN|H[1-6]|P|DIV|SPAN|FOOTER)$/.test(el.tagName)) {
      throw Error(el.tagName === 'META' ? 'metadata' : 'element');
    } else if (el.attributes.length) {
      throw Error(el === parsed.documentElement ? 'rootAttributes' : 'attributes');
    }
  }
  return inventory ? inventory(parsed) : source;
}

// Allow only trusted errors on the exact refused elements. The host
// independently checks the original declarations and the network failures.
function observeDocument(key, inventory, multiple) {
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

async function refusalTrial(page, native, counts, outside, signal, active, multiple) {
  const { default: dns } = await import('node:dns/promises');
  const { default: https } = await import('node:https');
  const testOnly = {};
  if (!dns.lookup.mock || !https.request.mock || !process.emit('trial-withheld', testOnly)) throw Error();
  const state = await page.context().storageState();
  if (state.cookies.length || state.origins.length) throw Error();
  const probe = counts.refusal = { pages: 0, denied: 0, failed: 0, network: 0, errors: 0, clicks: 0, anchors: 0 };
  const nonce = globalThis.crypto.randomUUID();
  const { session } = native;
  let doc, target, receipt, expected;
  const stop = reason => {
    if (!signal.aborted) probe.stop = reason;
    outside('unverified', 'script');
  };
  const refusals = externalRefusals(native, probe, stop, testOnly, multiple);
  const assets = active && firstParty(native, counts, stop, testOnly);
  await session.send('Page.enable');
  if (active) await observeAssets({ session, current: () => doc }, observeDocument, nonce, report, stop, multiple);
  else await page.addInitScript(observeDocument, nonce);
  await testOnly.prepare?.(page);
  session.on('Network.requestWillBeSent', event => {
    if (!['Script', 'Stylesheet'].includes(event.type) || assets && assets.requested(event)) return;
    refusals.requested(event);
  });
  session.on('Network.loadingFailed', event => {
    refusals.network(event);
  });
  session.on('Network.responseReceived', event => {
    refusals.response(event);
    if (active && assets.received(event)) return;
    if (['Script', 'Stylesheet'].includes(event.type)) stop('response');
  });
  page.on('requestfailed', item => {
    if (['script', 'stylesheet'].includes(item.resourceType())) refusals.failed(item);
  });
  if (!active) page.on('console', message => report(message.text()));
  function report(text) {
    if (active && (text.startsWith(nonce + ' load ') || text.startsWith(nonce + ' ready '))) {
      return assets.report(text.slice(nonce.length + 1));
    }
    if (!text.startsWith(nonce + ' ')) return;
    if (text.startsWith(nonce + ' error ')) {
      const [, , kind, url, ...extra] = text.split(' ');
      if (extra.length) return stop('element');
      refusals.error(kind, url);
    } else if (target && text === nonce + ' click ' + target && probe.clicks === probe.pages - 1) {
      probe.clicks++;
    } else stop('element');
  }
  session.on('Page.frameRequestedNavigation', event => {
    if (!target || event.frameId !== doc?.frame || event.reason !== 'anchorClick' ||
        event.disposition !== 'currentTab' || event.url !== target ||
        ++probe.anchors !== probe.pages) stop('navigation');
  });

  function confirm() {
    signal.throwIfAborted();
    if (!receipt || target || probe.clicks !== probe.pages - 1 || probe.anchors !== probe.clicks) stop('incomplete');
    signal.throwIfAborted();
    refusals.confirm();
    signal.throwIfAborted();
    if (active) assets.confirm();
    signal.throwIfAborted();
    counts.coverage = limitedCoverage(assets?.scope);
  }
  return {
    assets,
    expect(digest) {
      if (!/^[a-f0-9]{64}$/.test(digest)) throw Error();
      expected = digest;
    },
    get digest() { return receipt; },
    arm(url) {
      confirm();
      target = url;
    },
    async document(url, body, styles) {
      const first = probe.pages === 0;
      if (!first && (url !== target || probe.clicks !== probe.pages || probe.anchors !== probe.pages)) {
        return stop('transition');
      }
      doc = native.current();
      if (!doc || doc.url !== url) return stop('document');
      let inventory;
      try { inventory = await styles.trialSource(); }
      catch { return stop('inert'); }
      signal.throwIfAborted();
      if (doc !== native.current()) return stop('changed');
      const source = active ? inventory.source : inventory;
      const declarations = multiple ? inventory.external : source ? [{ kind: 'script', path: source }] : [];
      if (first && !declarations.length) return stop('missing');
      if (!first && !multiple && source) return stop('additional');
      refusals.open(doc, declarations);
      signal.throwIfAborted();
      if (first) {
        receipt = hash('sha256', JSON.stringify([url, multiple ? declarations : source, hash('sha256', body)]));
        if (expected && receipt !== expected) return stop('review');
      }
      if (active) assets.open(doc, url, body, inventory);
      target = undefined;
      probe.pages++;
    },
    deny(route) {
      if (target) return stop('transition');
      return refusals.deny(route);
    },
    confirm,
  };
}

// The guard and generator edits apply before author review in a disposable
// checkout. No exported script or permission is edited after approval.
export function configure(insert, edit, perKind = 0) {
  // Numeric profiles retain the earlier fixed-count comparison trials.
  assert([0, 1, 2, 3, 'declared', 'multiple'].includes(perKind));
  const multiple = perKind === 'multiple';
  const active = perKind !== 0;
  concurrent(insert);
  if (active) insert('interactive',
    '        session.emit("trial-delivery", event.resourceType, event.request.url);',
    '        session.emit("trial-delivery", event.resourceType, event.request.url, hash("sha256", body));', '');
  insert('interactive', "    ({ resourceType, requestStage: 'Response' })) });",
    "    ({ resourceType, requestStage: 'Response', urlPattern: '" + start + "*' })) });", '');
  // Reuse the scriptless parser and its cancellation in both copies,
  // independent of which stylesheet features the ZIP generator includes.
  insert('static-styles', '    const links = await parser.evaluate(html => {', [
    '    if (document.inspect) return await parser.evaluate(' +
      (active ? 'html => (' + simpleDocument + ')(html, root => (' + activeDocument + ')(root, ' + multiple + '))' : simpleDocument) + ',',
    '      new TextDecoder("utf-8", { fatal: true }).decode(document.body));',
  ].join('\n'));
  insert('static-styles', '    document(url, body) {',
    '    trialSource() { return declaredStyles(page, { inspect: true, body: current.body }, signal); },');
  const observers = active ? [activeDocument, firstParty, observeAssets] : [];
  insert('interactive', 'export async function protectInteractive', [...observers, observeDocument, externalRefusals, refusalTrial].join('\n'));
  insert('interactive', "  await context.route('**/*', async route => {",
    '  const lab = await refusalTrial(page, initiators.native, counts, outside, stopped, ' + active + ', ' + multiple + ');');
  // Replace these two blanket stops with the same two checks bound to the
  // denied request and trusted element. Keep the other stop paths intact.
  insert('interactive', "/* scripts */  page.on('requestfailed', request => { if (request.resourceType() === 'script') outside('scriptError', 'script'); });", '', '');
  insert('interactive', "/* scripts */    addEventListener('error', event => { if (event.target instanceof HTMLScriptElement) block(); }, true);", '', '');
  insert('interactive', "      requireScope(parsed?.origin === origin, 'origin', resource);", [
    '      if ((kind === "script" || (' + multiple + ' && kind === "stylesheet")) && parsed?.origin !== origin) {',
    '        requireScope(++attempts <= 64, "limit", kind);',
    '        return await lab.deny(route);',
    '      }',
    '      requireScope(kind === "document"' + (active ? ' || lab.assets.accepts(request)' : '') + ', "type", resource);',
  ].join('\n'));
  insert('interactive', '      initiators.delivering(target.href, response.body);', [
    '      if (kind === "document") await lab.document(target.href, response.body, styles);',
    active ? '      else lab.assets.check(kind, target.href, response);' : '',
    '      stopped.throwIfAborted();',
  ].join('\n'));
  insert('interactive', '      ids.confirm();', '      lab.confirm();');
  insert('interactive', '    arm(address) {', '    arm(address) {\n      lab.arm(address);', '');
  insert('interactive', '    async begin() {', '    lab,');
  bindCoverage(insert, edit, perKind);
  discloseCoverage(edit, perKind);
}

// Embed in the disposable browser suite so only this copy can arm the
// simulated guest. Reuse the ordinary narrow viewport and keyboard checks.
async function reviewWithVirtual(t, site, request, perKind) {
  const { net, page, input, brief, press, heading } = await guestEditor(t, 1, {});
  const read = await reader(page, 230);
  Object.assign(net, site);
  await input.fill(start);
  await brief.fill(request);
  await press('Review new site');
  await heading('Allow this guest journey?');
  const preview = await read('Allow exploration');
  assert.match(preview, /Limited coverage exercise[\s\S]*Allow exploration/);
  if (perKind === 'multiple') {
    assert.match(preview, /block scripts and stylesheets from other sites[\s\S]*layout[\s\S]*including blocked files/);
  }
  if (perKind === 'declared') assert.match(preview, /up to three scripts and three stylesheets/);
  assert.deepEqual(net.lookups, []);
  process.once('trial-withheld', () => {});
  await press('Allow exploration');
  for (const [title, action] of [
    ['Review your new plan', 'Approve and save plan'],
    ['Revision 1 saved', 'Review export'],
    ['Review your export', 'Download journey ZIP'],
  ]) {
    await heading(title);
    const text = await read(action);
    assert.match(text, /Limited coverage[\s\S]*effect on any step is unknown[\s\S]*screen reader access were not tested/);
    if (perKind === 'multiple') {
      assert.match(text, /blocked files from other sites[\s\S]*Page 1 blocked 2 scripts and 2 stylesheets[\s\S]*Page 2 blocked 1 script and 1 stylesheet[\s\S]*Page 3 blocked 1 script and 1 stylesheet/);
      assert.match(text, /layout[\s\S]*controls[\s\S]*links[\s\S]*Enter/);
    } else assert.match(text, /blocked one script/);
    if (perKind === 1) assert.match(text, /one script and one stylesheet from the site on each page/);
    if (perKind > 1) assert(text.includes(perKind + ' scripts and ' + perKind + ' stylesheets from the site on each page'));
    if (perKind === 'declared') {
      assert.match(text, /Page 1 has 1 script and 2 stylesheets[\s\S]*Page 2 has 3 scripts and 1 stylesheet[\s\S]*Page 3 has 0 scripts and 0 stylesheets/);
    }
    assert(text.indexOf(action) > text.indexOf('access were not tested'));
    if (action !== 'Download journey ZIP') await press(action);
  }
  const paths = ['/', '/article', '/alpine'];
  if (perKind === 'declared' || perKind === 'multiple') {
    assert.equal(net.requests.length, paths.length + site.order.flat().length);
    assert.deepEqual(net.requests.filter(path => paths.includes(path)), paths);
    return;
  }
  const width = 1 + 2 * perKind;
  assert.equal(net.requests.length, paths.length * width);
  assert.deepEqual(net.requests.filter((_, i) => i % width === 0), paths);
}

export async function reviewCoverage(t, site, brief, perKind = 0, setup = configure, review = reviewWithVirtual) {
  const { dir } = await trialGuest(t, (insert, edit) => {
    setup(insert, edit, perKind);
    edit('web/browser.test.mjs', "'../references/playwright/document-transport.mjs'",
      JSON.stringify(new URL('../playwright/document-transport.mjs', import.meta.url).href), '');
    edit('web/browser.test.mjs', 'async function reader(page, limit = 110) {', [
      review,
      "test('limited coverage', t => " + review.name + "(t, " + JSON.stringify(site) + ', ' + JSON.stringify(brief) + ', ' + JSON.stringify(perKind) + '));',
    ].join('\n'));
  });
  const { PATH, HOME, USERPROFILE, TMPDIR, TEMP, SystemRoot, PLAYWRIGHT_BROWSERS_PATH } = process.env;
  const out = execFileSync(process.execPath, ['--test', '--test-reporter=tap', '--test-name-pattern=^limited coverage$',
    join(dir, 'web/browser.test.mjs')], { encoding: 'utf8', timeout: 30000,
    env: { PATH, HOME, USERPROFILE, TMPDIR, TEMP, SystemRoot, PLAYWRIGHT_BROWSERS_PATH } });
  assert.match(out, /# pass 1\b/);
}
