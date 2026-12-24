// #241. Two fixed routes of a trusted local Next build, never a live site.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { start, simulateDocuments, transport } from '../playwright/document-transport.mjs';
import { extract, replayExtraction, replayResult } from '../playwright/zip.mjs';
import { assetResponses, declarations, digest, inventory, predict, publicResponses } from './deployed-assets.mjs';
import { concurrent, trialGuest } from './guest-trial.mjs';
import { routerDenial, varyRouter } from './router-denials.mjs';
import { routerPage, routerPrediction } from './router-page.mjs';
import { linkKinds, linkModule } from './mixed-navigation.mjs';
import { chunkRegistration, publicLinks, registration } from './public-navigation.mjs';

// #247. Only fixture inputs vary. Neither build supplies expected traffic.
const sample = process.env.A11YQUEST_CONTEXT_BUILD;
const responses = process.env.A11YQUEST_PUBLIC_PAGES;
const buildRoot = process.env.A11YQUEST_MIXED_BUILD;
assert([responses, buildRoot, sample, process.env.A11YQUEST_BLOCKED_BUILD].filter(Boolean).length <= 1,
  'Select one offline build or response set per process.');
const mixed = responses || buildRoot;
const publicOnly = Boolean(responses);
const snapshot = publicOnly ? publicResponses : inventory;
const output = sample || process.env.A11YQUEST_BLOCKED_BUILD;
const choice = sample
  ? { destination: '/about', label: 'About', heading: 'ABOUT', header: false, external: false }
  : { destination: '/blog', label: 'Blog', heading: 'All blog posts', header: true, external: true };
const { destination, label, heading, header, external } = choice;

async function fixture(root = output, task = choice) {
  const { destination, label, heading, header, external } = task;
  const brief = (header ? 'Go to ' + label + ' using the header navigation' : 'Open ' + label) +
    '\nStop when the main heading reads “' + heading + '”';
  const references = task.references === true;
  const build = snapshot(root, { keepChunks: true, destination, references });
  const parser = await chromium.launch();
  try {
    const page = await parser.newPage({ offline: true, javaScriptEnabled: false,
      acceptDownloads: false, serviceWorkers: 'block' });
    await page.context().route('**/*', route => route.abort());
    const files = {}, pages = [], locks = [];
    let hint;
    for (const [path, bytes] of [['/', build.document], [destination, build.arrival]]) {
      const body = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      assert.ok(bytes.equals(Buffer.from(body)));
      const { scripts, styles, preloads } = predict(build, await declarations(page, bytes));
      const outside = preloads.filter(p => new URL(p, start).origin !== new URL(start).origin);
      assert.equal(outside.length, Number(external));
      hint ??= outside[0] ?? null;
      assert.equal(outside[0] ?? null, hint);
      const assets = assetResponses(build, { scripts, styles });
      Object.assign(files, assets);
      const url = new URL(path, start).href;
      const { links, scripts: payload } = await page.evaluate(({ body, url }) => {
        const template = document.createElement('template');
        template.innerHTML = body;
        return {
          links: [...template.content.querySelectorAll('a[href^="/"]')].map(el => new URL(el.getAttribute('href'), url).href),
          scripts: [...template.content.querySelectorAll('script:not([src])')].map(s => s.textContent)
            .filter(text => text.startsWith('self.__next_f.push(')),
        };
      }, { body, url });
      const components = references && {
        ...(publicOnly ? {} : { module: linkModule(build.manifests[pages.length]) }),
        payload: digest(JSON.stringify(payload)),
      };
      locks.push({ url, links: links.map(digest), ...(references && { components }), files: {
        [digest(url)]: { kind: 'document', hash: digest(bytes) },
        ...Object.fromEntries(Object.keys(assets).map(name => [digest(new URL(name, start).href),
          { kind: name.endsWith('.js') ? 'script' : 'stylesheet', hash: build.files.get(name) }])),
      } });
      pages.push({ path, body });
    }
    if (publicOnly) assert.equal(Object.keys(files).length, build.files.size, 'Unexpected public assets');
    const pins = { hint: hint === null ? null : digest(hint), pages: locks, header, references, publicOnly };
    const full = { ...files, [destination]: { body: pages[1].body } };
    const site = { root, brief, destination, binding: build.binding, hint, pins, pages, full };
    if (!external) return site;
    const banner = await page.evaluate(html => {
      const template = document.createElement('template');
      template.innerHTML = html;
      return template.content.querySelector('header').outerHTML;
    }, pages[0].body);
    const assets = Object.keys(files);
    assert.equal(assets.length, 8);
    assert.equal(Object.keys(locks[1].files).length, 8);
    const control = { ...files, [destination]: { body: '<h1>' + heading + '</h1>' } };
    const reduced = '<!doctype html><meta charset=utf-8>' + assets.map(path => path.endsWith('.css')
      ? '<link rel="stylesheet" href="' + path + '">' : '<script async src="' + path + '"></script>').join('') + banner;
    return { ...site, reduced, control };
  } finally { await parser.close(); }
}

// A second, fixed-input measurement. Only the test process can supply its
// sealed fixture. No origin, deployment or page message can opt a guest in.
async function observeBlocked(page, native, counts, pins, outside, stopped) {
  const { session } = native;
  const fixture = {};
  const { default: https } = await import('node:https');
  const { default: dns } = await import('node:dns/promises');
  if (!https.request.mock || !dns.lookup.mock || !process.emit('trial-offline', fixture) ||
      (fixture.hint === null ? null : hash('sha256', fixture.hint)) !== pins.hint) throw new Error();
  const destination = pins.pages[1].url;
  await fixture.prepare?.(page, session);
  const state = await page.context().storageState();
  if (state.cookies.length || state.origins.length) throw new Error();
  const probe = counts.probe = { denied: 0, failed: 0, network: 0, errors: 0, clicks: 0, background: 0, actionFetch: 0 };
  const nonce = randomUUID();
  const failed = new Set(), pending = new Set(), seen = new Set(), ids = new Set();
  const stop = reason => {
    probe.stop ??= reason;
    outside('unverified');
  };
  let current = -1, loader, frame, pendingHeaders = 0;
  // Only the previous comparisons use measured counts. In the page
  // experiment, keep fetches paused until the document supplies its set.
  const expected = pins.derive ? pins.pages.map(() => undefined) : [5, 13];
  const measured = pins.derive && pins.pages.map(() => Promise.withResolvers());
  if (measured) stopped.addEventListener('abort', () => measured.forEach(p => p.resolve()), { once: true });
  const predicted = new Set(), approvals = [];
  let review, opening, transition, anchor = false;
  if (pins.references) {
    await session.send('Page.enable');
    session.on('Page.frameRequestedNavigation', event => {
      if (transition !== null) return;
      if (anchor || current !== 0 || event.frameId !== frame || event.url !== destination ||
          event.reason !== 'anchorClick' || event.disposition !== 'currentTab') return stop('native navigation');
      anchor = true;
      probe.anchor = true;
    });
  }
  function expectGroup(keys, evidence) {
    // Bind the entire group to each member. A smaller viewport cannot
    // silently drop an approved prefetch before the click.
    const sorted = [...keys].sort();
    const group = hash('sha256', JSON.stringify(evidence ? [sorted, evidence] : sorted));
    for (const key of keys) {
      const receipt = hash('sha256', group + key);
      if (predicted.has(key) || (review && !review.includes(receipt))) return stop('review');
      approvals.push(receipt);
      predicted.add(key);
    }
  }
  async function predict() {
    const source = pins.pages[current];
    const document = loader;
    const view = await routerPage(session, frame, source.url, pins.references);
    stopped.throwIfAborted();
    if (loader !== document || pins.pages[current] !== source) return stop('document');
    const pagePlan = routerPrediction(view, source.links, value => hash('sha256', value));
    let keys = pagePlan.keys, evidence, ordinary;
    if (pins.references) {
      if (view.links.length !== source.links.length ||
          view.links.some((url, i) => hash('sha256', url) !== source.links[i])) return stop('link mismatch');
      const digest = value => hash('sha256', value);
      const doc = pins.publicOnly && native.current();
      const proof = pins.publicOnly && await publicLinks(session, doc, view, source.components, digest, trialParser);
      stopped.throwIfAborted();
      if (pins.publicOnly && (!proof || native.current() !== doc || loader !== document ||
          doc.frame !== frame || doc.loader !== loader || source !== pins.pages[current])) return stop('document');
      const kinds = proof ? proof.kinds : linkKinds(view, source.components, digest);
      evidence = view.links.map((url, i) => [url, kinds[i]]);
      if (proof) evidence = { links: evidence, binding: proof.evidence };
      keys = keys.filter((_, i) => kinds[i] === 'prefetch');
      if (!keys.length) return stop('missing prefetch evidence');
      ordinary = kinds[view.links.indexOf(destination)] === 'document';
    }
    if (current === 0) opening = { pagePlan, ordinary };
    expectGroup(keys, evidence);
    stopped.throwIfAborted();
    expected[current] = predicted.size;
    probe.predicted = predicted.size;
    if (current === pins.pages.length - 1 && review && predicted.size !== review.length) stop('review');
    measured[current].resolve();
  }
  const ready = expected.map(() => Promise.withResolvers());
  function complete() {
    const n = current + 1;
    const scripts = pins.hint === null ? 0 : n;
    return n > 0 && probe.background === expected[current] && !pendingHeaders && !pending.size && !failed.size &&
      probe.denied === scripts && probe.network === scripts && probe.failed === scripts && probe.errors === scripts &&
      probe.clicks === current &&
      (transition === null ? anchor && probe.actionFetch === 0 : probe.actionFetch === current);
  }
  function checkProgress() {
    if (complete()) ready[current].resolve();
  }
  session.on('Network.requestWillBeSent', event => {
    if (event.type === 'Document') {
      loader = event.loaderId;
      frame = event.frameId;
    }
    if (event.request.url !== fixture.hint) return;
    if (!loader || !frame || loader !== event.loaderId || frame !== event.frameId) return stop('document');
    if (event.type !== 'Script' || !event.request.isLinkPreload || event.initiator.type !== 'parser' ||
        event.documentURL !== pins.pages[current]?.url || event.request.method !== 'GET' ||
        event.redirectResponse || !event.requestId || pending.size || ids.has(event.requestId)) return stop('preload');
    ids.add(event.requestId);
    pending.add(event.requestId);
  });
  session.on('Network.loadingFailed', event => {
    if (!pending.delete(event.requestId)) return;
    if (event.type !== 'Script' || !event.errorText.startsWith('net::ERR_BLOCKED_BY_CLIENT')) return stop('failure');
    probe.network++;
    checkProgress();
  });
  session.on('Network.responseReceived', event => {
    if (event.response.url === fixture.hint) stop('external response');
  });
  page.on('console', message => {
    if (message.text() === nonce + ' error') {
      if (++probe.errors !== current + 1 || probe.denied !== probe.errors) stop('element');
      checkProgress();
    }
    if (message.text() === nonce + ' click') {
      if (++probe.clicks !== 1 || current !== 0) stop('click');
    }
  });
  return {
    init: { nonce, hint: fixture.hint, header: pins.header, path: new URL(destination).pathname },
    review(keys) {
      if (!Array.isArray(keys) || !keys.length || new Set(keys).size !== keys.length) throw Error();
      review = keys;
    },
    get digests() { return [...approvals].sort(); },
    arm(address) {
      if (!opening || address !== destination || current !== 0 || transition !== undefined || !complete()) throw Error();
      // A verified ordinary link requires a native browser navigation instead
      // of a router fetch. Missing transition evidence cannot select this path.
      transition = opening.ordinary ? null : opening.pagePlan.transition(address);
      if (transition !== null) expectGroup([transition]);
      stopped.throwIfAborted();
    },
    async settle() {
      stopped.throwIfAborted();
      const entry = ready[current];
      const cancel = () => entry.reject(new Error());
      const until = performance.now() + 1000;
      const timer = setTimeout(() => { stop('deadline'); cancel(); }, 1000);
      stopped.addEventListener('abort', cancel, { once: true });
      try {
        if (pins.derive) {
          await Promise.all([entry.promise, predict().catch(() => stop('page observation'))]);
        } else await entry.promise;
        if (performance.now() >= until) stop('deadline');
        const name = current === 0 ? 'homeSet' : 'fetchSet';
        probe[name] = hash('sha256', JSON.stringify([...seen].sort()));
        if (pins.reviewed && pins.reviewed[name] !== probe[name]) stop('denials changed');
        if (pins.derive) counts.withheldFetches = predicted.size;
        stopped.throwIfAborted();
      } finally {
        clearTimeout(timer);
        stopped.removeEventListener('abort', cancel);
      }
    },
    allowed(kind, url) {
      if (pins.router && kind === 'document' && current === 0) {
        if (pendingHeaders || failed.size || probe.clicks !== 1) return false;
        if (transition === null ? !anchor || probe.actionFetch !== 0 : probe.actionFetch !== 1) return false;
      }
      const target = pins.pages[kind === 'document' ? current + 1 : current];
      return target?.files[hash('sha256', url)]?.kind === kind;
    },
    file(kind, url, body) {
      if (kind === 'document') current++;
      const item = pins.pages[current]?.files[hash('sha256', url)];
      if (!item || item.kind !== kind || item.hash !== hash('sha256', body) ||
          (kind === 'document' && (pins.pages[current].url !== url || probe.clicks !== current))) {
        stop('file');
        throw new Error();
      }
    },
    async deny(route, url) {
      const request = route.request();
      if (request.isNavigationRequest() || request.postDataBuffer() || request.headers().authorization ||
          request.url().length > 2048 || !pins.pages[current]) return stop('request');
      if (request.resourceType() === 'script') {
        if (url.href !== fixture.hint || ++probe.denied !== current + 1) return stop('extra script');
      } else {
        // Only offline Next router GETs can be observed here. Every one is
        // aborted before DNS, including the one caused by the actual click.
        const source = pins.pages[current];
        const clicks = probe.clicks;
        // A sixth route can already be paused while the fifth failure arrives.
        // Account for it before yielding. A rejected read stops the guest.
        pendingHeaders++;
        if (measured) {
          await measured[current].promise;
          stopped.throwIfAborted();
        }
        const headers = pins.router ? await request.allHeaders() : request.headers();
        pendingHeaders--;
        stopped.throwIfAborted();
        if (pins.pages[current] !== source || probe.clicks !== clicks) return stop('phase');
        const prefetch = headers['next-router-prefetch'] === '1';
        if (!source.links.includes(hash('sha256', url.origin + url.pathname))) return stop('fetch');
        let identity = [current, prefetch, url.href];
        if (pins.router) {
          identity = routerDenial(request, headers, source.url, probe.clicks === 1, publicAddress, unsafeGuestAction, destination);
          if (!identity) return stop('router');
        } else if (url.origin !== new URL(source.url).origin || headers.rsc !== '1' ||
            url.href !== url.origin + url.pathname + url.search || unsafeGuestAction(url.pathname) ||
            !/^\?_rsc=[a-zA-Z0-9_-]{16}$/.test(url.search)) return stop('fetch');
        const key = hash('sha256', JSON.stringify(identity));
        if (seen.has(key)) return stop('repeated');
        if (pins.router && !prefetch) {
          probe.transition = key;
          if (pins.derive ? key !== transition : pins.reviewed && key !== pins.reviewed.transition) return stop('transition changed');
        }
        if (prefetch) {
          if (pins.derive && !predicted.has(key)) return stop('page mismatch');
          if (probe.background >= expected[current]) return stop('extra fetch');
        } else if (headers['next-router-prefetch'] !== undefined || current || probe.clicks !== 1 ||
            url.origin + url.pathname !== destination || ++probe.actionFetch !== 1) return stop('transition');
        seen.add(key);
        probe.background++;
      }
      failed.add(request);
      await route.abort('blockedbyclient');
    },
    failure(request) {
      if (!failed.delete(request)) return false;
      if (!request.failure()?.errorText.startsWith('net::ERR_BLOCKED_BY_CLIENT')) stop('denial');
      if (request.resourceType() === 'script') probe.failed++;
      checkProgress();
      return true;
    },
    confirm() {
      if (!complete()) stop('incomplete');
    },
  };
}

function fixedTrial(insert, edit, pins) {
  concurrent(insert);
  // Keep every first-party delivery behind the same native identity check.
  // The foreign address never gets a response or a host read.
  insert('interactive', "    ({ resourceType, requestStage: 'Response' })) });",
    "    ({ resourceType, requestStage: 'Response', urlPattern: '" + start + "*' })) });", '');
  if (pins.router) insert('interactive', 'export async function protectInteractive', routerDenial.toString());
  if (pins.references) insert('interactive', 'export async function protectInteractive', linkKinds.toString());
  if (pins.publicOnly && pins.references) {
    insert('interactive', 'export async function protectInteractive', [
      "let trialBase = import.meta.url;",
      "/* author */trialBase = new URL('../../../references/ilts-04/package.json', import.meta.url);",
      "const trialParser = process.getBuiltinModule('node:module').createRequire(trialBase);",
      chunkRegistration.toString(), registration.toString(), publicLinks.toString(),
    ].join('\n'));
  }
  if (pins.derive) {
    insert('interactive', 'export async function protectInteractive', routerPage.toString() + '\n' + routerPrediction.toString());
    insert('interactive', '    arm(address) {', '    arm(address) {\n      lab.arm(address);', '');
    insert('interactive', '    async begin() {', '    reviewRouter: lab.review, get routerDigests() { return lab.digests; },');
    edit('web/exploration.mjs', 'fetchDigests: browser.guard.background.digests', 'fetchDigests: browser.guard.routerDigests', '');
    const runner = 'skills/a11yquest-playwright/assets/journey.spec.mjs.in';
    edit(runner, '/* interactive */      expectedURL = await guard.begin();', '      guard.reviewRouter(plan.fetchDigests);');
    edit(runner, '/* fetch */      await guard.background.ready(plan.fetchDigests);', '      await guard.background.ready();', '');
  }
  insert('interactive', 'export async function protectInteractive', observeBlocked.toString());
  insert('interactive', '/* author */  auditSession = await observePolicy(page, evidence);', '', '');
  insert('interactive', '  const initiators = await observeScriptRequests(auditSession);', '', '');
  insert('interactive', '  await context.addInitScript(key => {', [
    '/* author */  auditSession = await observePolicy(page, evidence);',
    '  const initiators = await observeScriptRequests(auditSession);',
    '  const lab = await observeBlocked(page, initiators.native, counts, ' + JSON.stringify(pins) + ', outside, stopped);',
  ].join('\n'), '');
  insert('interactive', '/* denial */    const warn = console.warn.bind(console);', [
    '  await context.addInitScript(({ key, nonce, hint, header, path: trialPath }) => {',
    '    const notice = console.warn.bind(console);',
    '    const source = Function.call.bind(Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype, "src").get);',
    '    addEventListener("unhandledrejection", () => notice("a11yQuest:scope-stop"), true);',
    '    addEventListener("click", event => {',
    '      if (event.isTrusted && event.target.closest(header ? "header nav a" : "a")?.getAttribute("href") === trialPath) notice(nonce, "click");',
    '      else notice("a11yQuest:scope-stop");',
    '    }, true);',
  ].join('\n'));
  insert('interactive', "/* scripts */    addEventListener('error', event => { if (event.target instanceof HTMLScriptElement) block(); }, true);", [
    '    addEventListener("error", event => {',
    '      if (!(event.target instanceof HTMLScriptElement)) return;',
    '      if (hint && event.isTrusted && source(event.target) === hint) notice(nonce, "error");',
    '      else block();',
    '    }, true);',
  ].join('\n'), '');
  insert('interactive', '  }, refusalKey);', '  }, { key: typeof refusalKey === "string" ? refusalKey : "", ...lab.init });', '');
  insert('interactive', "  page.on('requestfailed', request => { if (request.resourceType() === 'script') outside('scriptError', 'script'); });",
    "  page.on('requestfailed', request => { if (!lab.failure(request) && request.resourceType() === 'script') outside('scriptError', 'script'); });", '');
  insert('interactive', "      requireScope(parsed?.origin === origin, 'origin', resource);", [
    '      if (kind === "fetch" || (kind === "script" && parsed?.origin !== origin)) {',
    '        requireScope(++attempts <= 64, "limit", kind);',
    '        return await lab.deny(route, parsed);',
    '      }',
  ].join('\n'));
  insert('interactive', "    requireScope(++attempts <= 64, 'limit', kind);",
    "    requireScope(lab.allowed(kind, url.href), 'unverified', kind);");
  insert('interactive', '      initiators.delivering(target.href, response.body);', '      lab.file(kind, target.href, response.body);');
  insert('interactive', '      ids.confirm();', '      lab.confirm();');
  insert('interactive', '    async begin() {', '    settle: lab.settle,');
  edit('web/discovery.mjs', '    if (interactive) await guard.background.ready();', '    await guard.settle();');
  edit('web/interaction.mjs', "  transition.stage = 'effect';", '  await guard.settle();');
  edit('skills/a11yquest-playwright/assets/journey.spec.mjs.in',
    '      await check();', '      await guard.settle();');
}

function standard(insert, hint) {
  concurrent(insert);
  insert('interactive', "      requireScope(parsed?.origin === origin, 'origin', resource);", [
    '      if (kind === "script" && hash("sha256", request.url()) === "' + digest(hint) + '") {',
    '        counts.abortAttempts = (counts.abortAttempts ?? 0) + 1;',
    '        return await route.abort("blockedbyclient");',
    '      }',
  ].join('\n'));
}

function summary(t, label, result) {
  t.diagnostic(label + ' ' + JSON.stringify({
    outcome: result.status ?? result.unassisted.outcome, boundary: result.boundary, rule: result.operationRule,
    reason: result.reason ?? result.unassisted?.reason, stop: result.idStop, attempts: result.abortAttempts,
    reads: result.requests, reports: result.idResponses, scripts: result.inlineScripts, sheets: result.inlineStyles,
    confirmed: (result.confirmed ?? result.unassisted?.confirmed)?.length, ms: result.browserMs ?? result.elapsedMs,
    blocked: result.blockedRequests,
    probe: result.probe && { ...result.probe, homeSet: undefined, fetchSet: undefined, transition: undefined },
  }));
}

// Independent test inputs, absent from the fingerprinted runner and approval.
const explorationValues = new WeakMap();
function queryValues(site) {
  if (site.variation) return Array.from({ length: 128 }, () => randomUUID().replaceAll('-', '').slice(0, 16));
}

function checkVariations(values, recorded, result) {
  assert.equal(recorded.length, result.probe.background);
  assert.equal(new Set(recorded).size, recorded.length);
  for (const base of [0, 64]) {
    const slots = recorded.filter(i => i >= base && i < base + 64).sort((a, b) => a - b);
    assert.ok(slots.length);
    assert.deepEqual(slots, slots.map((_, i) => base + i));
  }
  const report = JSON.stringify(result);
  assert.ok(values.every(value => !report.includes(value)));
}

async function explore(t, app, site, label, home = site.pages[0].body, files = site.full) {
  assert.equal(snapshot(site.root, { destination: site.destination, references: site.pins.references }).binding, site.binding);
  const net = transport(t.mock);
  Object.assign(net, { body: home, scripts: files });
  const values = queryValues(site);
  const recorded = [];
  if (site.diagnostic) process.once('trial-offline', fixture => {
    fixture.hint = site.hint;
    fixture.prepare = async (page, session) => {
      if (site.viewport) await page.setViewportSize(site.viewport);
      if (values) await varyRouter(page, session, values, site.variation, index => recorded.push(index));
    };
  });
  const preview = await app('explorepreview', { url: start, brief: site.brief });
  assert.equal(net.lookups.length, 0);
  const result = await app('exploreallow', { token: preview.token });
  summary(t, label, result);
  if (values && result.status === 'complete') {
    checkVariations(values, recorded, result);
    explorationValues.set(app, values);
  }
  await assert.rejects(app('exploreallow', { token: preview.token }));
  assert.ok(net.connections.every(c => c.servername === new URL(start).hostname));
  return result;
}

async function replay(t, app, saved, site, label, home = site.pages[0].body, files = site.full, fault) {
  const { cwd, contents } = await extract(t, app, await app('export', saved));
  if (site.hint) assert.ok(!contents.includes(site.hint));
  if (publicOnly) {
    assert.ok(!contents.includes('page_client-reference-manifest') && !contents.includes('linkModule('));
    assert.ok(site.pins.pages.every(p => !Object.hasOwn(p.components, 'module')));
  }
  assert.ok(!contents.includes(site.root));
  assert.ok(site.pages.every(p => !contents.includes(p.body)));
  for (const value of explorationValues.get(app) ?? []) assert.ok(!contents.includes(value));
  if (site.pins.derive) {
    assert.ok(saved.withheldFetches > 0);
    assert.ok(contents.includes('"fetchDigests": ['));
  }
  for (const asset of Object.values(site.full)) assert.ok(!contents.includes(asset.body));
  if (site.pins.reviewed) {
    for (const key of Object.values(site.pins.reviewed)) assert.ok(contents.includes(key));
  }
  assert.equal(snapshot(site.root, { destination: site.destination, references: site.pins.references }).binding, site.binding);
  simulateDocuments(cwd, home, '', false, {}, files, site.viewport);
  const values = queryValues(site);
  if (values) assert.ok(values.every(v => !explorationValues.get(app)?.includes(v)));
  const audit = join(cwd, 'denial-indexes');
  if (site.diagnostic) appendFileSync(join(cwd, 'playwright.config.mjs'), [
    '', "import { appendFileSync } from 'node:fs';",
    'process.once("trial-offline", fixture => {',
    '  fixture.hint = ' + JSON.stringify(site.hint) + ';',
    '  fixture.prepare = async (page, session) => {',
    values ? '    await (' + varyRouter.toString() + ')(page, session, ' + JSON.stringify(values) + ', ' +
      JSON.stringify(site.variation) + ', index => appendFileSync(' + JSON.stringify(audit) + ', Buffer.from([index])));' : '',
    fault ? '    await (' + interference.toString() + ')(page, session, ' + JSON.stringify(fault) + ', ' + JSON.stringify(site.destination) + ');' : '',
    '  };',
    '});', '',
  ].join('\n'));
  let result;
  try { result = await replayExtraction(cwd); }
  catch (error) {
    if (error.code !== 1 || !/^indeterminate /.test(error.stdout)) throw error;
    result = replayResult(cwd);
  }
  summary(t, label, result);
  if (values && result.unassisted.outcome === 'completed') checkVariations(values, [...readFileSync(audit)], result);
  return result;
}

// Negative controls run only in the Playwright test worker. They never
// modify the extracted script or grant, add a route or provide a response.
function interference(page, session, mode, destination) {
  if (mode === 'missing listener' || mode === 'moved listeners') {
    const send = session.send.bind(session);
    session.send = async (method, ...args) => {
      const report = await send(method, ...args);
      if (method !== 'DOMDebugger.getEventListeners') return report;
      if (mode === 'missing listener') return { listeners: [] };
      for (const listener of report.listeners) listener.columnNumber++;
      return report;
    };
    return;
  }
  if (mode === 'missing anchor') {
    const emit = session.emit.bind(session);
    session.emit = (name, ...args) => name === 'Page.frameRequestedNavigation' ? false : emit(name, ...args);
    return;
  }
  if (mode === 'missing failure') {
    const emit = session.emit.bind(session);
    session.emit = (name, ...args) => name === 'Network.loadingFailed' && args[0].type === 'Script'
      ? false : emit(name, ...args);
    return;
  }
  if (mode === 'history absent' || mode === 'history changed') {
    // Alter only the history entry Chromium stores. The observed requests
    // cannot supply the missing tree or redefine an approved transition.
    return page.addInitScript(mode => {
      const replace = history.replaceState.bind(history);
      history.replaceState = (state, ...args) => {
        if (!state?.__PRIVATE_NEXTJS_INTERNALS_TREE) return replace(state, ...args);
        const copy = structuredClone(state);
        if (mode === 'history absent') delete copy.__PRIVATE_NEXTJS_INTERNALS_TREE;
        else copy.__PRIVATE_NEXTJS_INTERNALS_TREE.tree[4]++;
        return replace(copy, ...args);
      };
    }, mode);
  }
  const scripts = {
    'remove payload': () => addEventListener('DOMContentLoaded', () => {
      for (const node of [...document.scripts]) {
        if (node.textContent.startsWith('self.__next_f.push(')) node.remove();
      }
    }),
    'script navigation': path => addEventListener('click', event => {
      event.preventDefault();
      event.stopImmediatePropagation();
      location.assign(path);
    }, true),
    'delegated bypass': () => addEventListener('DOMContentLoaded', () => {
      // Leave all per-anchor evidence intact while disabling the router.
      document.querySelector('nav').addEventListener('click', event => event.stopPropagation());
    }),
    'arrival listener': () => addEventListener('DOMContentLoaded', () => {
      if (location.pathname !== '/') document.links[0].addEventListener('click', () => {});
    }),
    'skip router': () => addEventListener('DOMContentLoaded', () => {
      for (const link of document.links) link.addEventListener('click', event => event.stopPropagation());
    }),
    'wrong label': path => addEventListener('DOMContentLoaded', () => {
      if (location.pathname !== '/') return;
      for (const link of document.links) {
        if (link.getAttribute('href') === path) link.setAttribute('aria-label', 'Elsewhere');
      }
    }),
    'wrong heading': path => {
      if (location.pathname !== path) return;
      addEventListener('DOMContentLoaded', () => document.querySelector('h1').setAttribute('aria-label', 'Elsewhere'));
    },
    'other destination': () => addEventListener('click', event => {
      event.preventDefault();
      event.stopImmediatePropagation();
      location.assign('/other');
    }, true),
    'inactive link': () => addEventListener('click', event => {
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true),
    'extra script': () => addEventListener('DOMContentLoaded', () => {
      const extra = document.createElement('script');
      extra.src = 'https://other.invalid/other.js';
      document.head.appendChild(extra);
    }),
    'unrelated error': () => addEventListener('DOMContentLoaded', () => {
      throw Error('Unrelated failure');
    }),
  };
  return page.addInitScript(scripts[mode], destination);
}

// Independent scoring only. No expected counts are passed to the page experiment.
const homeReads = sample ? 8 : 9;
const totalReads = sample ? 16 : 17;
function verified(result, reviewed, background = sample ? 3 : 13) {
  if (result.unassisted) {
    assert.equal(result.unassisted.outcome, 'completed');
    assert.equal(result.unassisted.confirmed.length, 1);
    assert.equal(result.commandCount, 2);
  } else {
    assert.equal(result.status, 'complete');
    assert.equal(result.confirmed.length, 1);
    const [step] = result.confirmed;
    assert.equal(step.navigation?.area, header ? 'header' : undefined);
    assert.equal(step.control.name, label);
    assert.equal(step.input, 'click');
    assert.equal(step.url, new URL(destination, start).href);
    assert.equal(step.shows.name, heading);
  }
  assert.equal(result.blockedRequests, 0);
  assert.equal(result.requests, totalReads);
  assert.equal(result.idPauses, totalReads);
  assert.equal(result.idResponses, totalReads);
  assert.equal(result.inlineScripts, sample ? 14 : 13);
  assert.equal(result.inlineStyles ?? 0, sample ? 0 : 2);
  if (derive) {
    const { homeSet, fetchSet, transition } = result.probe;
    assert.ok(homeSet && fetchSet && transition);
    reviewed = { homeSet, fetchSet, transition, predicted: background };
    assert.equal(result.withheldFetches, background);
  }
  const scripts = external ? 2 : 0;
  assert.deepEqual(result.probe, { denied: scripts, failed: scripts, network: scripts, errors: scripts,
    clicks: 1, background, actionFetch: 1, ...reviewed });
}

const derive = Boolean(sample) || process.env.A11YQUEST_PAGE_ROUTER === '1';
const variable = derive || process.env.A11YQUEST_ROUTER_DENIALS === '1';
const series = process.env.A11YQUEST_BLOCKED_SERIES === '1';
test('the real script failure remains a stop in the guest and extracted control ZIP', { skip: !output || series || derive }, async t => {
  const site = await fixture();
  const create = await trialGuest(t, insert => standard(insert, site.hint));
  await t.test('full page', async t => {
    const visit = await explore(t, create(t), site, 'ordinary');
    assert.equal(visit.status, 'interrupted');
    assert.equal(visit.approve, undefined);
    assert.deepEqual(visit.confirmed, []);
    assert.equal(visit.abortAttempts, 1);
  });
  const app = create(t);
  const control = await explore(t, app, site, 'reduced', site.reduced, site.control);
  assert.equal(control.status, 'complete');
  const saved = await app('approve', { token: control.approve });
  const ok = await replay(t, app, saved, site, 'reduced ZIP', site.reduced, site.control);
  assert.equal(ok.unassisted.outcome, 'completed');
  const stop = await replay(t, app, saved, site, 'ordinary ZIP');
  assert.equal(stop.unassisted.outcome, 'indeterminate');
  assert.deepEqual(stop.unassisted.confirmed, []);
  assert.equal(stop.abortAttempts, 1);
});

test('a separate frozen two-page measurement verifies the full link action offline', { skip: !output, timeout: 120000 }, async t => {
  const site = { ...await fixture(), diagnostic: true };
  if (variable) site.pins.router = true;
  // Only the older comparisons freeze sets from an unsaved visit.
  // The first browser journey in the page experiment is the real attempt.
  if (derive) site.pins.derive = true;
  else await t.test('calibrate', async t => {
    const measure = await trialGuest(t, (insert, edit) => fixedTrial(insert, edit, site.pins));
    const visit = await explore(t, measure(t), site, 'measure');
    assert.equal(visit.status, 'complete');
    const { homeSet, fetchSet } = visit.probe;
    assert.ok(homeSet && fetchSet);
    site.pins.reviewed = { homeSet, fetchSet };
    if (variable) {
      assert.ok(visit.probe.transition);
      site.pins.reviewed.transition = visit.probe.transition;
    }
    verified(visit, site.pins.reviewed);
  });
  if (!derive) assert.ok(site.pins.reviewed);
  if (variable && !derive) site.variation = 'rotate';
  const create = await trialGuest(t, (insert, edit) => fixedTrial(insert, edit, site.pins));
  if (series) {
    for (let i = 0; i < 10; i++) await t.test('pair ' + i, async t => {
      const app = create(t);
      const input = derive && i % 2 ? { ...site, variation: 'rotate' } : site;
      const visit = await explore(t, app, input, 'full');
      verified(visit, site.pins.reviewed);
      const saved = await app('approve', { token: visit.approve });
      const run = await replay(t, app, saved, input, 'full ZIP');
      verified(run, site.pins.reviewed);
      assert.deepEqual(run.probe, visit.probe);
    });
    return;
  }
  const app = create(t);
  const result = await explore(t, app, site, 'full');
  verified(result, site.pins.reviewed);
  const saved = await app('approve', { token: result.approve });
  const full = await replay(t, app, saved, site, 'full ZIP');
  verified(full, site.pins.reviewed);
  assert.deepEqual(full.probe, result.probe);
  // Only the larger site has offscreen anchors.
  if (derive && !sample) await t.test('substitute another listed route in exploration and replay', async t => {
    const changed = { ...site, variation: 'substitute' };
    const visit = await explore(t, create(t), changed, 'substitute');
    assert.equal(visit.status, 'interrupted');
    assert.equal(visit.approve, undefined);
    const zip = await replay(t, app, saved, changed, 'substitute ZIP');
    assert.equal(zip.unassisted.outcome, 'indeterminate');
    for (const run of [visit, zip]) {
      assert.equal(run.probe.stop, 'page mismatch');
      assert.equal(run.requests, homeReads);
      assert.equal(run.probe.clicks, 0);
    }
  });
  if (derive) for (const fault of ['history absent', 'history changed']) {
    await t.test(fault, async t => {
      const run = await replay(t, app, saved, site, fault, undefined, undefined, fault);
      assert.equal(run.unassisted.outcome, 'indeterminate');
      assert.deepEqual(run.unassisted.confirmed, []);
      assert.equal(run.probe.stop, fault === 'history absent' ? 'deadline' : 'review');
      assert.equal(run.probe.clicks, 0);
      assert.equal(run.requests, homeReads);
    });
  }
  if (derive) await t.test('viewport', async t => {
    const tall = { ...site, viewport: { width: 1280, height: 1400 } };
    const other = create(t);
    const visit = await explore(t, other, tall, 'tall');
    const n = visit.probe.background;
    verified(visit, undefined, n);
    if (sample) {
      assert.equal(n, result.probe.background);
      const same = await replay(t, app, saved, tall, 'unchanged viewport set');
      verified(same);
      assert.deepEqual(same.probe, result.probe);
      return;
    }
    assert.notEqual(n, result.probe.background);
    const revised = await other('approve', { token: visit.approve });
    const replayed = await replay(t, other, revised, tall, 'tall ZIP');
    verified(replayed, undefined, n);
    assert.deepEqual(replayed.probe, visit.probe);
    for (const [workspace, plan, profile] of [[app, saved, tall], [other, revised, site]]) {
      const mismatch = await replay(t, workspace, plan, profile, 'viewport mismatch');
      assert.equal(mismatch.unassisted.outcome, 'indeterminate');
      assert.deepEqual(mismatch.unassisted.confirmed, []);
      assert.equal(mismatch.probe.stop, 'review');
      assert.equal(mismatch.probe.clicks, 0);
      assert.equal(mismatch.requests, homeReads);
    }
  });
  if (variable) {
    const variant = { ...site, variation: derive ? 'rotate' : undefined };
    verified(await replay(t, app, saved, variant, 'alternate queries'), site.pins.reviewed);
    for (const [variation, reason, clicked] of [
      ['duplicate', 'repeated', 0], ['extra parameter', 'router', 0], ['other origin', 'fetch', 0],
      ['unlisted', 'fetch', 0], ['missing prefetch', 'deadline', 0], ['premature', 'router', 0],
      // The changed transition targets /. Reject it earlier if the source never linked there.
      ['different transition', site.pins.pages[0].links.includes(digest(start)) ? 'router' : 'fetch', 1],
      ['changed state', 'transition changed', 1], ['stale source', 'router', 1],
      ['missing transition', undefined, 1], ['pending headers', 'deadline', 0],
    ]) await t.test(variation, async t => {
      const result = await replay(t, app, saved, { ...site, variation }, variation);
      assert.equal(result.unassisted.outcome, 'indeterminate');
      assert.deepEqual(result.unassisted.confirmed, []);
      if (variation === 'missing transition') {
        assert.equal(result.boundary, 'unverified');
        assert.equal(result.probe.actionFetch, 0);
      } else assert.equal(result.probe.stop, reason);
      if (variation === 'pending headers') assert.equal(result.probe.background, sample ? 1 : 5);
      assert.equal(result.probe.clicks, clicked);
      if (variation !== 'stale source') assert.equal(result.requests, homeReads);
    });
  } else {
    const changed = await replay(t, app, saved, { ...site, variation: 'rotate' }, 'exact with new queries');
    assert.equal(changed.unassisted.outcome, 'indeterminate');
    assert.equal(changed.probe.stop, 'denials changed');
    assert.equal(changed.probe.clicks, 0);
  }
  await t.test('no trial fixture', async t => {
    const run = await replay(t, app, saved, { ...site, diagnostic: false }, 'no fixture');
    assert.equal(run.unassisted.outcome, 'indeterminate');
    assert.deepEqual(run.unassisted.confirmed, []);
    assert.equal(run.requests, 0);
  });
  if (!derive) await t.test('unexpected prefetch set', async t => {
    const pins = structuredClone(site.pins);
    pins.reviewed.homeSet = '0'.repeat(64);
    const altered = await trialGuest(t, (insert, edit) => fixedTrial(insert, edit, pins));
    const visit = await explore(t, altered(t), site, 'changed set');
    assert.equal(visit.status, 'interrupted');
    assert.equal(visit.approve, undefined);
    assert.equal(visit.probe.stop, 'denials changed');
    assert.equal(visit.probe.clicks, 0);
  });
  for (const name of [...(external ? ['missing failure'] : []), 'extra script', 'unrelated error', 'wrong label', 'inactive link', 'other destination', 'wrong heading']) {
    await t.test(name, async t => {
      const run = await replay(t, app, saved, site, name, undefined, undefined, name);
      assert.equal(run.unassisted.outcome, 'indeterminate');
      assert.deepEqual(run.unassisted.confirmed, []);
      if (name === 'missing failure') assert.equal(run.probe.stop, 'deadline');
      if (name === 'extra script') assert.equal(run.probe.stop, 'extra script');
      if (name === 'unrelated error') assert.equal(run.boundary, 'scriptError');
      if (name === 'wrong label') {
        assert.equal(run.requests, homeReads);
        assert.equal(run.probe.actionFetch, 0);
        assert.equal(run.probe.background, sample ? 1 : 5);
      }
      if (name === 'wrong heading') {
        assert.equal(run.unassisted.reason, 'outcome');
        assert.equal(run.probe.clicks, 1);
        assert.equal(run.idResponses, totalReads);
      } else if (name === 'inactive link' || name === 'other destination') {
        // The injected listener may run before or after the click observer.
        assert.equal(run.requests, homeReads);
        assert.equal(run.probe.actionFetch, 0);
        if (name === 'other destination') assert.equal(run.boundary, 'navigation');
        else assert.equal(run.unassisted.reason, 'outcome');
      } else assert.equal(run.probe.clicks, 0);
    });
  }
  for (const path of [site.pages[0].path, destination, Object.keys(site.full).find(p => p.endsWith('.js'))]) {
    const label = path.endsWith('.js') ? 'script' : path === '/' ? 'home' : 'destination';
    await t.test('changed ' + label, async t => {
      const files = structuredClone(site.full);
      let home = site.pages[0].body;
      if (path === '/') home += ' ';
      else files[path].body += ' ';
      const changed = await replay(t, app, saved, site, 'changed', home, files);
      assert.equal(changed.unassisted.outcome, 'indeterminate');
      assert.deepEqual(changed.unassisted.confirmed, []);
      if (label === 'script') assert.equal(changed.boundary, 'scriptChanged');
      else assert.equal(changed.probe.stop, 'file');
      assert.equal(changed.probe.clicks, path === destination ? 1 : 0);
    });
  }
});

// #249. Changing the kind of link must not change the task or its scope.
const titles = ['Coast', 'Forest', 'Desert'];
async function mixedSite(variant, label, references = false) {
  const site = await fixture(publicOnly ? join(responses, variant) : join(buildRoot, variant, '.next'), {
    label, destination: '/' + label.toLowerCase(), heading: label + ' guide', header: true, external: false, references,
  });
  site.diagnostic = true;
  Object.assign(site.pins, { derive: true, router: true });
  return site;
}

if (mixed) for (const variant of ['original', 'rotated']) for (const label of titles) {
  test(variant + ' ' + label + ' with visible anchors alone', async t => {
    const site = await mixedSite(variant, label);
    const create = await trialGuest(t, (insert, edit) => fixedTrial(insert, edit, site.pins));
    const visit = await explore(t, create(t), site, 'anchors');
    assert.equal(visit.status, 'interrupted');
    assert.equal(visit.approve, undefined);
    assert.deepEqual(visit.confirmed, []);
    assert.equal(visit.probe.stop, 'deadline');
    assert.equal(visit.probe.predicted, 3);
    assert.equal(visit.probe.background, 1);
    assert.equal(visit.probe.clicks, 0);
  });
}

// Only the assertions know which behavior each fixture assigned to a title.
function verifyMixed(run, variant, label) {
  const ordinary = label === (variant === 'original' ? 'Coast' : 'Desert');
  const count = ordinary ? 2 : 3;
  if (run.unassisted) {
    assert.equal(run.unassisted.outcome, 'completed');
    assert.equal(run.commandCount, 2);
    assert.equal(run.unassisted.confirmed.length, 1);
  } else {
    assert.equal(run.status, 'complete');
    assert.equal(run.confirmed.length, 1);
    const [step] = run.confirmed;
    assert.equal(step.navigation.area, 'header');
    assert.equal(step.control.name, label);
    assert.equal(step.input, 'click');
    assert.equal(step.url, start + label.toLowerCase());
    assert.equal(step.shows.name, label + ' guide');
  }
  assert.equal(run.requests, 14);
  assert.equal(run.idPauses, 14);
  assert.equal(run.idResponses, 14);
  assert.equal(run.blockedRequests, 0);
  assert.equal(run.withheldFetches, count);
  const { probe } = run;
  assert.equal(probe.clicks, 1);
  assert.equal(probe.predicted, count);
  assert.equal(probe.background, count);
  assert.equal(probe.actionFetch, ordinary ? 0 : 1);
  assert.equal(probe.anchor, ordinary ? true : undefined);
  const target = start + (variant === 'original' ? 'forest' : 'coast');
  const prefetch = origin => digest(JSON.stringify([origin, 'prefetch', target]));
  const group = [prefetch(start)];
  assert.equal(probe.homeSet, digest(JSON.stringify(group)));
  group.push(prefetch(start + label.toLowerCase()));
  if (!ordinary) group.push(probe.transition);
  assert.equal(probe.fetchSet, digest(JSON.stringify(group.sort())));
  assert.equal(probe.stop, undefined);
}

if (mixed) for (const variant of ['original', 'rotated']) for (const label of titles) {
  test(variant + ' ' + label + (publicOnly ? ' with public evidence' : ' with build evidence'), async t => {
    const site = await mixedSite(variant, label, true);
    const create = await trialGuest(t, (insert, edit) => fixedTrial(insert, edit, site.pins));
    for (let i = 0; i < (series ? 2 : 1); i++) await t.test('pair ' + i, async t => {
      const input = i ? { ...site, variation: 'rotate' } : site;
      const app = create(t);
      const visit = await explore(t, app, input, 'mixed');
      verifyMixed(visit, variant, label);
      const saved = await app('approve', { token: visit.approve });
      const zip = await replay(t, app, saved, input, 'mixed ZIP');
      verifyMixed(zip, variant, label);
      assert.deepEqual(zip.probe, visit.probe);
      if (series || variant !== 'original') return;
      if (label === 'Coast') await t.test('same menu with rotated behavior', async t => {
        const other = await mixedSite('rotated', label, true);
        const run = await replay(t, app, saved, other, 'rotated build');
        assert.equal(run.unassisted.outcome, 'indeterminate');
        assert.deepEqual(run.unassisted.confirmed, []);
        assert.equal(run.requests, 1);
        assert.equal(run.probe.stop, 'file');
        assert.equal(run.probe.clicks, 0);
      });
      const controls = {
        Coast: ['missing anchor', 'script navigation', 'wrong label', 'other destination'],
        Forest: ['skip router', 'remove payload', 'wrong heading', 'extra script'],
        Desert: ['skip router', 'missing transition', 'changed state', 'missing prefetch', 'duplicate', 'pending headers'],
      };
      if (publicOnly) {
        controls.Coast.push('missing listener', 'moved listeners', 'arrival listener');
        controls.Forest.push('delegated bypass');
        controls.Desert.push('delegated bypass');
      }
      for (const fault of controls[label]) await t.test(fault, async t => {
        const vary = ['missing transition', 'changed state', 'missing prefetch', 'duplicate', 'pending headers'].includes(fault);
        const run = await replay(t, app, saved, vary ? { ...site, variation: fault } : site, fault,
          undefined, undefined, vary ? undefined : fault);
        assert.equal(run.unassisted.outcome, 'indeterminate');
        assert.deepEqual(run.unassisted.confirmed, []);
        if (fault === 'arrival listener') {
          assert.equal(run.requests, 14);
          assert.equal(run.probe.clicks, 1);
          assert.equal(run.probe.stop, 'page observation');
        } else if (fault === 'wrong heading') {
          assert.equal(run.idResponses, 14);
          assert.equal(run.unassisted.reason, 'outcome');
        } else if (fault !== 'extra script') assert.equal(run.requests, 7);
        if (fault === 'remove payload' || fault === 'missing listener' || (publicOnly && fault === 'skip router')) {
          assert.equal(run.probe.stop, 'page observation');
          assert.equal(run.probe.clicks, 0);
        }
        if (fault === 'moved listeners') {
          assert.equal(run.probe.stop, 'review');
          assert.equal(run.probe.clicks, 0);
        }
        if (fault === 'script navigation') assert.equal(run.probe.stop, 'native navigation');
        if (fault === 'delegated bypass' || (!publicOnly && fault === 'skip router')) {
          assert.equal(run.probe.clicks, 1);
          assert.equal(run.probe.actionFetch, 0);
        }
        if (fault === 'missing anchor') assert.equal(run.probe.anchor, undefined);
      });
    });
  });
}
