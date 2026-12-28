// #353 and #355. No deployment artifacts or prior visit. Only disposable copies and
// simulated DNS/HTTPS, including in the worker running each extracted ZIP.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { hash } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { openGuest } from '../../web/discovery.mjs';
import { workspace } from '../../web/workspace.mjs';
import { start, transport, simulateDocuments } from '../playwright/document-transport.mjs';
import { extract, replayExtraction, replayResult, temporary } from '../playwright/zip.mjs';
import { bindCoverage, discloseCoverage, limitedCoverage } from './limited-coverage.mjs';
import { concurrent, trialGuest } from './guest-trial.mjs';

// Embedded in the existing offline, scriptless Chromium parse. Limit the
// question to plain documents without another source of application code.
function simpleDocument(html) {
  // A fragment parse would drop attributes on the document and body.
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  const elements = parsed.querySelectorAll('*');
  if (elements.length > 512) throw Error();
  let source;
  for (const el of elements) {
    if (el instanceof HTMLScriptElement) {
      if (source || el.attributes.length !== 1 || !el.getAttribute('src') || el.textContent) throw Error();
      source = el.getAttribute('src');
    } else if (el instanceof HTMLAnchorElement) {
      if (!el.hasAttribute('href') || el.attributes.length !== 1) throw Error();
    } else if (!/^(HTML|HEAD|BODY|TITLE|HEADER|NAV|MAIN|H[1-6]|P|DIV|SPAN|FOOTER)$/.test(el.tagName) || el.attributes.length) {
      throw Error();
    }
  }
  return source;
}

// Only the one original script element may report an error, and only on
// the first document. Do not suppress page exceptions or rejection reports.
function observeDocument(key) {
  const say = console.warn.bind(console, key);
  const stop = () => say('stop');
  let refused;
  addEventListener('error', event => {
    const el = event.target;
    if (!(el instanceof HTMLScriptElement)) return;
    if (!event.isTrusted || refused || document.scripts.length !== 1 ||
        el !== document.scripts[0] || !el.isConnected || el.src !== el.getAttribute('src')) return stop();
    refused = el;
    say('error', el.src);
  }, true);
  addEventListener('DOMContentLoaded', () => {
    if (document.scripts.length !== Number(!!refused) || refused !== document.scripts[0]) return stop();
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

async function refusalTrial(page, native, counts, outside, signal) {
  const { default: dns } = await import('node:dns/promises');
  const { default: https } = await import('node:https');
  const testOnly = {};
  if (!dns.lookup.mock || !https.request.mock || !process.emit('trial-withheld', testOnly)) throw Error();
  const state = await page.context().storageState();
  if (state.cookies.length || state.origins.length) throw Error();
  const probe = counts.refusal = { pages: 0, denied: 0, failed: 0, network: 0, errors: 0, clicks: 0, anchors: 0 };
  const nonce = globalThis.crypto.randomUUID();
  const { session } = native;
  let doc, source, request, id, target, receipt, expected;
  const stop = reason => {
    if (!signal.aborted) probe.stop = reason;
    outside('unverified', 'script');
  };
  await page.addInitScript(observeDocument, nonce);
  await testOnly.prepare?.(page);
  await session.send('Page.enable');
  session.on('Network.requestWillBeSent', event => {
    if (event.type !== 'Script') return;
    const entry = doc?.requests.get(source);
    if (!doc || doc !== native.current() || probe.pages !== 1 || id || entry?.reason !== 'parser' ||
        event.requestId !== entry.requestId || event.request.url !== source ||
        event.loaderId !== doc.loader || event.frameId !== doc.frame || event.documentURL !== doc.url) return stop('identity');
    id = event.requestId;
  });
  session.on('Network.loadingFailed', event => {
    if (event.type !== 'Script' && event.requestId !== id) return;
    if (!id || event.requestId !== id || event.type !== 'Script' || probe.network ||
        !event.errorText.startsWith('net::ERR_BLOCKED_BY_CLIENT')) return stop('failure');
    if (testOnly.omit !== 'network') probe.network++;
  });
  session.on('Network.responseReceived', event => {
    if (event.type === 'Script' || event.response.url === source) stop('response');
  });
  page.on('requestfailed', item => {
    if (item.resourceType() !== 'script') return;
    if (item !== request || probe.failed ||
        !item.failure()?.errorText.startsWith('net::ERR_BLOCKED_BY_CLIENT')) return stop('request');
    if (testOnly.omit !== 'request') probe.failed++;
  });
  page.on('console', message => {
    const text = message.text();
    if (!text.startsWith(nonce + ' ')) return;
    if (source && text === nonce + ' error ' + source && probe.pages === 1 && request && !probe.errors) {
      if (testOnly.omit !== 'element') probe.errors++;
    } else if (target && text === nonce + ' click ' + target && probe.clicks === probe.pages - 1) {
      probe.clicks++;
    } else stop('element');
  });
  session.on('Page.frameRequestedNavigation', event => {
    if (!target || event.frameId !== doc?.frame || event.reason !== 'anchorClick' ||
        event.disposition !== 'currentTab' || event.url !== target ||
        ++probe.anchors !== probe.pages) stop('navigation');
  });

  function confirm() {
    signal.throwIfAborted();
    if (!receipt || !id || target || probe.denied !== 1 || probe.network !== 1 ||
        probe.failed !== 1 || probe.errors !== 1 || probe.clicks !== probe.pages - 1 ||
        probe.anchors !== probe.clicks) stop('incomplete');
    signal.throwIfAborted();
    counts.coverage = limitedCoverage();
  }
  return {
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
      let declared;
      try { declared = await styles.trialSource(); }
      catch { return stop('inert'); }
      signal.throwIfAborted();
      if (doc !== native.current()) return stop('changed');
      if (first) {
        if (!declared) return stop('missing');
        let file;
        try { file = publicAddress(declared); }
        catch { return stop('scope'); }
        if (file.origin === new URL(url).origin || !file.pathname.endsWith('.js') ||
            unsafeGuestAction(file.pathname)) return stop('scope');
        source = declared;
        // Bind the public document, including the position and exact spelling
        // of its one declaration. Never claim a digest of unrequested bytes.
        receipt = hash('sha256', JSON.stringify([url, source, hash('sha256', body)]));
        if (expected && receipt !== expected) return stop('review');
      } else if (declared) return stop('additional');
      target = undefined;
      probe.pages++;
    },
    async deny(route) {
      const item = route.request();
      if (probe.pages !== 1 || target || request || item.url() !== source ||
          item.isNavigationRequest() || item.postDataBuffer() || item.headers().authorization) return stop('script');
      request = item;
      probe.denied++;
      await route.abort('blockedbyclient');
    },
    confirm,
  };
}

// The guard and generator edits apply before author review in a disposable
// checkout. No exported script or permission is edited after approval.
function configure(insert, edit) {
  concurrent(insert);
  insert('interactive', "    ({ resourceType, requestStage: 'Response' })) });",
    "    ({ resourceType, requestStage: 'Response', urlPattern: '" + start + "*' })) });", '');
  // Reuse the scriptless parser and its cancellation in both copies,
  // independent of which stylesheet features the ZIP generator includes.
  insert('static-styles', '    const links = await parser.evaluate(html => {', [
    '    if (document.inspect) return await parser.evaluate(' + simpleDocument + ',',
    '      new TextDecoder("utf-8", { fatal: true }).decode(document.body));',
  ].join('\n'));
  insert('static-styles', '    document(url, body) {',
    '    trialSource() { return declaredStyles(page, { inspect: true, body: current.body }, signal); },');
  insert('interactive', 'export async function protectInteractive', limitedCoverage + '\n' + observeDocument + '\n' + refusalTrial);
  insert('interactive', "  await context.route('**/*', async route => {",
    '  const lab = await refusalTrial(page, initiators.native, counts, outside, stopped);');
  // Replace these two blanket stops with the same two checks bound to the
  // denied request and trusted element. Keep the other stop paths intact.
  insert('interactive', "/* scripts */  page.on('requestfailed', request => { if (request.resourceType() === 'script') outside('scriptError', 'script'); });", '', '');
  insert('interactive', "/* scripts */    addEventListener('error', event => { if (event.target instanceof HTMLScriptElement) block(); }, true);", '', '');
  insert('interactive', "      requireScope(parsed?.origin === origin, 'origin', resource);", [
    '      if (kind === "script" && parsed?.origin !== origin) {',
    '        requireScope(++attempts <= 64, "limit", kind);',
    '        return await lab.deny(route);',
    '      }',
    '      requireScope(kind === "document", "type", resource);',
  ].join('\n'));
  insert('interactive', '      initiators.delivering(target.href, response.body);', [
    '      await lab.document(target.href, response.body, styles);',
    '      stopped.throwIfAborted();',
  ].join('\n'));
  insert('interactive', '      ids.confirm();', '      lab.confirm();');
  insert('interactive', '    arm(address) {', '    arm(address) {\n      lab.arm(address);', '');
  insert('interactive', '    async begin() {', '    lab,');
  bindCoverage(insert, edit);
  discloseCoverage(edit);
}

const brief = 'Go to Guides, find Alpine Trails and open the article.';
const external = 'https://assets.example.org/extra.js';
const declaration = '<script src="' + external + '"></script>';
const first = '<h1>Home</h1><a href="/article">Guides</a>';
const home = declaration + first;
const listing = '<h1>Guides</h1><a href="/alpine">Alpine Trails</a>';
const article = '<h1>Alpine Trails</h1>';
const route = ['/', '/article', '/alpine'];

function documents({ body = home, index = listing, last = article, forest = false } = {}) {
  if (forest) return { body, article: listing + '<a href="/forest">Forest Trails</a>',
    scripts: { '/alpine': { body: article }, '/forest': { body: '<h1>Forest Trails</h1>' } } };
  return { body, article: index, scripts: { '/alpine': { body: last } } };
}

function checkHost(net, paths) {
  assert.deepEqual(net.requests, paths);
  assert.deepEqual([...new Set(net.lookups)], [new URL(start).hostname + '.']);
  assert.deepEqual(net.connections.map(c => c.servername), paths.map(() => new URL(start).hostname));
}

async function explore(t, app, options = {}) {
  const net = Object.assign(options.net ?? transport(t.mock), documents(options));
  const preview = await app('explorepreview', { url: start, brief });
  assert.equal(preview.problem, undefined);
  assert.deepEqual(net.lookups, []);
  if (!options.standard) process.once('trial-withheld', probe => {
    probe.omit = options.omit;
    if (options.inject) probe.prepare = page => page.addInitScript(options.inject);
  });
  const allow = () => app('exploreallow', { token: preview.token });
  const result = await allow();
  assert.ok(!JSON.stringify(result).includes(external));
  await assert.rejects(allow());
  t.diagnostic(JSON.stringify({ visit: result.status, stop: result.refusal?.stop ?? result.boundary,
    steps: result.confirmed.length, elapsed: result.browserMs }));
  checkHost(net, options.paths ?? route);
  assert.deepEqual((await app('home')).saved, []);
  return result;
}

function completed(result) {
  assert.deepEqual(result.coverage, limitedCoverage());
  assert.equal(result.withheldFetches, undefined);
  assert.deepEqual(result.refusal, { pages: 3, denied: 1, failed: 1, network: 1, errors: 1, clicks: 2, anchors: 2 });
  assert.equal(result.idPauses, 3);
  assert.equal(result.idResponses, 3);
  assert.equal(result.requests, 3);
  assert.equal(result.blockedRequests, 0);
}

test('the ordinary interactive guest stops at the foreign script before either click', async t => {
  const app = workspace(temporary(t), { allowDiscovery: true });
  t.after(app.close);
  const result = await explore(t, app, { standard: true, paths: ['/'] });
  assert.deepEqual([result.status, result.reason, result.boundary, result.resource],
    ['interrupted', 'boundary', 'origin', 'script']);
  assert.equal(result.coverage, undefined);
  assert.deepEqual(result.confirmed, []);
  assert.equal(result.approve, undefined);
});

function configureWorker(cwd, options = {}) {
  const site = documents(options);
  simulateDocuments(cwd, site.body, site.article, false, {}, site.scripts);
  // Test-only witness in the worker. No expected refusal address, browser
  // event or response from exploration is supplied to the fresh guest.
  appendFileSync(join(cwd, 'playwright.config.mjs'), [
    '', "import { writeFileSync } from 'node:fs';",
    'process.once("trial-withheld", probe => {',
    '  probe.omit = ' + JSON.stringify(options.omit) + ';',
    options.inject ? '  probe.prepare = page => page.addInitScript(' + options.inject + ');' : '',
    '  process.once("exit", () => writeFileSync("observed.json", JSON.stringify({',
    '    lookups: state.lookups, requests: state.requests,',
    '    connections: state.connections.map(({ servername }) => ({ servername }))',
    '  })));',
    '});', '',
  ].join('\n'));
}

async function replay(t, app, saved, options = {}) {
  const preview = await app('export', saved);
  assert.deepEqual(preview.coverage, limitedCoverage());
  assert.ok(preview.filename.startsWith('limited-journey-revision-' + saved.revision + '-'));
  const { cwd, contents } = await extract(t, app, preview);
  assert.ok(!contents.includes(external) && !contents.includes(home));
  assert.ok(!contents.includes('"fetchDigests": ['));
  const manifest = JSON.parse(readFileSync(join(cwd, 'replay.json')));
  const receipt = JSON.parse(readFileSync(join(cwd, 'coverage.json')));
  assert.deepEqual(receipt, { reviewKey: saved.key, coverage: limitedCoverage(), refusalDigest: manifest.plan.refusalDigest });
  assert.match(receipt.refusalDigest, /^[a-f0-9]{64}$/);
  assert.ok(!JSON.stringify([preview, app.handoff(saved.key)]).includes(receipt.refusalDigest));
  assert.deepEqual(manifest.plan.coverage, receipt.coverage);
  assert.deepEqual(JSON.parse(readFileSync(join(cwd, 'progress.json'))).map(a => [a.outcome, a.coverage]),
    saved.attempts.map(a => [a.outcome, a.coverage]));
  assert.ok(readFileSync(join(cwd, 'README.txt')).includes(limitedCoverage().notice));
  configureWorker(cwd, options);
  let result;
  try { result = await replayExtraction(cwd); }
  catch (error) {
    if (error.code !== 1 || !/^indeterminate /.test(error.stdout)) throw error;
    result = replayResult(cwd);
  }
  t.diagnostic(JSON.stringify({ replay: result.unassisted.outcome, stop: result.refusal?.stop ?? result.boundary,
    steps: result.unassisted.confirmed.length, elapsed: result.elapsedMs }));
  checkHost(JSON.parse(readFileSync(join(cwd, 'observed.json'))), options.paths ?? route);
  assert.ok(!JSON.stringify(result).includes(external));
  return result;
}

test('one inert declaration and three refusal reports precede two independently verified clicks', async t => {
  const make = await trialGuest(t, configure);
  const app = make(t);
  const result = await explore(t, app);
  assert.equal(result.status, 'complete', result.reason);
  completed(result);
  assert.deepEqual(result.confirmed.map(step => [step.control.name, step.url, step.shows.name]), [
    ['Guides', start + 'article', 'Guides'],
    ['Alpine Trails', start + 'alpine', 'Alpine Trails'],
  ]);
  const saved = await app('approve', { token: result.approve });
  assert.deepEqual(saved.coverage, limitedCoverage());
  assert.deepEqual(app.handoff(saved.key).coverage, limitedCoverage());
  for (const step of app.handoff(saved.key).steps) {
    assert.equal(step.observed.verifiedInput, 'click');
    assert.equal(step.observed.keyboardActivation, 'unmeasured');
    assert.equal(step.observed.keyboardReachability, 'unmeasured');
  }
  const fresh = await replay(t, app, saved);
  completed(fresh);
  assert.deepEqual(fresh.unassisted, { outcome: 'limited', confirmed: ['step-1', 'step-2'] });
});

// Drop one report without changing the network decision. The late
// mutation runs after the link has passed preparation.
const faults = [
  ['missing declaration', { body: first }, 'missing'],
  ['duplicate declaration', { body: declaration + home }, 'inert'],
  ['different additional script', { body: declaration.replace('extra', 'second') + home }, 'inert'],
  ['missing request failure', { omit: 'request' }, 'incomplete'],
  ['missing native failure', { omit: 'network' }, 'incomplete'],
  ['missing element error', { omit: 'element' }, 'incomplete'],
  ['unrelated exception', { inject: () => {
    addEventListener('DOMContentLoaded', () => { throw Error('separate error'); });
  } }, 'scriptError'],
  ['late change', { inject: () => {
    addEventListener('pointerdown', () => { document.links[0].href = '/changed'; }, true);
  } }, 'element'],
];

test('refusal uncertainty, independent errors and changed links stop before navigation or a save', async t => {
  const make = await trialGuest(t, configure);
  for (const [label, options, why] of [
    ...faults,
    ['body handler', { body: '<body onload="void 0">' + home + '</body>' }, 'inert'],
    ['inline code', { body: home + '<script>void 0</script>' }, 'inert'],
    ['event handler', { body: home.replace('<a ', '<a onclick="return false" ') }, 'inert'],
    ['preload', { body: '<link rel="preload" as="script" href="' + external + '">' + home }, 'inert'],
    ['extra parameter', { body: home.replace('.js', '.js?v=1') }, 'scope'],
    ['protected address', { body: home.replace('extra', 'checkout') }, 'scope'],
    ['same origin', { body: home.replace(external, start + 'extra.js') }, 'scope'],
  ]) await t.test(label, async child => {
    const result = await explore(child, make(child), { ...options, paths: ['/'] });
    assert.equal(result.status, 'interrupted');
    assert.equal(result.reason, 'boundary');
    assert.equal(result.refusal.stop ?? result.boundary, why);
    if (why === 'incomplete' || !result.refusal.pages) assert.equal(result.coverage, undefined);
    assert.deepEqual(result.confirmed, []);
    assert.equal(result.approve, undefined);
  });
});

test('each fresh extraction verifies the refusal, target, address and arrival again', async t => {
  const make = await trialGuest(t, configure);
  const app = make(t);
  const firstRun = await explore(t, app);
  completed(firstRun);
  const saved = await app('approve', { token: firstRun.approve });
  for (const [label, options, why, paths = ['/'], confirmed = []] of [
    ...faults,
    ['changed script', { body: home.replace('extra', 'changed') }, 'review'],
    ['changed source document', { body: home.replace('Home', 'Library') }, 'review'],
    ['new dependency on destination', { index: declaration + listing }, 'additional', route.slice(0, 2)],
    ['changed destination link', { index: listing.replace('/alpine', '/other') }, undefined, route.slice(0, 2), ['step-1']],
    ['competing control', { index: listing + '<a href="/other">Alpine Trails</a>' }, undefined, route.slice(0, 2), ['step-1']],
    ['changed arrival heading', { last: '<h1>Other</h1>' }, undefined, route, ['step-1']],
  ]) await t.test(label, async child => {
    const run = await replay(child, app, saved, { ...options, paths });
    assert.equal(run.unassisted.outcome, 'indeterminate');
    assert.deepEqual(run.unassisted.confirmed, confirmed);
    if (why) assert.equal(run.refusal.stop ?? run.boundary, why);
    if (why === 'review' || why === 'incomplete' || !run.refusal.pages) assert.equal(run.coverage, undefined);
    if (confirmed.length) assert.deepEqual(run.coverage, limitedCoverage());
  });
});

// Separate first-party controls in the unmodified guest. The script (when
// present) belongs to this synthetic site. It never stands in for a refused
// response. Use the same link text and identical headings at two addresses.
const cancelEnter = 'document.links[0].onkeydown = e => { if (e.key === "Enter") e.preventDefault(); }';
for (const [scenario, behavior, input, arrival] of [
  ['no dependency with a pointer', null, 'click', '/article'],
  ['no dependency with Enter', null, 'Enter', '/article'],
  ['corrected destination', 'document.links[0].href = "/current"', 'click', '/current'],
  ['keyboard barrier', cancelEnter, 'Enter', null],
  ['same barrier with a pointer', cancelEnter, 'click', '/article'],
]) test('separate application control — ' + scenario, async t => {
  const net = transport(t.mock);
  net.body = first + (behavior ? '<script src="/behavior.js"></script>' : '');
  net.article = '<h1>Guides</h1>';
  net.scripts = {
    '/current': { body: net.article },
    '/behavior.js': { body: behavior, headers: { 'content-type': 'text/javascript' } },
  };
  const counts = { blockedRequests: 0 };
  const { page, guard, close } = await openGuest(start, counts, AbortSignal.timeout(30000), true);
  t.after(close);
  const link = page.getByRole('link', { name: 'Guides', exact: true });
  assert.equal(await link.count(), 1);
  assert.equal(await link.getAttribute('href'), arrival ?? '/article');
  const url = new URL(arrival ?? '/article', start).href;
  if (input === 'Enter') {
    await page.keyboard.press('Tab');
    assert.equal(await link.evaluate(el => el === document.activeElement), true);
    // Observe the native event after the site's own listener.
    await page.evaluate(() => addEventListener('keydown', event => {
      if (event.isTrusted && event.key === 'Enter' && event.defaultPrevented) {
        document.title = 'Enter was cancelled';
      }
    }, { once: true }));
  }
  guard.confirm();
  guard.arm(url);
  if (input === 'click') await link.click();
  else await page.keyboard.press('Enter');
  if (arrival) {
    await page.waitForURL(url);
    guard.confirm();
    assert.ok(await page.getByRole('heading', { level: 1, name: 'Guides', exact: true }).isVisible());
  } else {
    assert.equal(await page.title(), 'Enter was cancelled');
    assert.equal(page.url(), start);
  }
  assert.equal(counts.blockedRequests, 0);
  checkHost(net, ['/', ...(behavior ? ['/behavior.js'] : []), ...(arrival ? [arrival] : [])]);
});

// Embed in the disposable browser suite so only this copy can arm the
// simulated guest. Reuse the ordinary narrow viewport and keyboard checks.
async function reviewWithVirtual(t, site, request) {
  const { net, page, input, brief, press, heading } = await guestEditor(t, 1, {});
  const read = await reader(page, 230);
  Object.assign(net, site);
  await input.fill(start);
  await brief.fill(request);
  await press('Review new site');
  await heading('Allow this guest journey?');
  assert.match(await read('Allow exploration'), /Limited coverage exercise[\s\S]*Allow exploration/);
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
    assert.match(text, /Limited coverage[\s\S]*blocked one script[\s\S]*effect on any step is unknown[\s\S]*screen reader access were not tested/);
    assert(text.indexOf(action) > text.indexOf('access were not tested'));
    if (action !== 'Download journey ZIP') await press(action);
  }
  assert.deepEqual(net.requests, ['/', '/article', '/alpine']);
}

test('limited coverage precedes the existing decisions by keyboard and Virtual', async t => {
  const { dir } = await trialGuest(t, (insert, edit) => {
    configure(insert, edit);
    edit('web/browser.test.mjs', "'../references/playwright/document-transport.mjs'",
      JSON.stringify(new URL('../playwright/document-transport.mjs', import.meta.url).href), '');
    edit('web/browser.test.mjs', 'async function reader(page, limit = 110) {', [
      reviewWithVirtual,
      "test('limited coverage', t => reviewWithVirtual(t, " + JSON.stringify(documents()) + ', ' + JSON.stringify(brief) + '));',
    ].join('\n'));
  });
  const { PATH, HOME, USERPROFILE, TMPDIR, TEMP, SystemRoot, PLAYWRIGHT_BROWSERS_PATH } = process.env;
  const out = execFileSync(process.execPath, ['--test', '--test-reporter=tap', '--test-name-pattern=^limited coverage$',
    join(dir, 'web/browser.test.mjs')], { encoding: 'utf8', timeout: 30000,
    env: { PATH, HOME, USERPROFILE, TMPDIR, TEMP, SystemRoot, PLAYWRIGHT_BROWSERS_PATH } });
  assert.match(out, /# pass 1\b/);
});

test('limited coverage survives reopening, a local attempt, a fresh edit and both ZIPs', async t => {
  const make = await trialGuest(t, configure);
  const root = temporary(t);
  const first = make(t, root);
  const net = transport(t.mock);
  const visit = await explore(t, first, { net, forest: true });
  const saved = await first('approve', { token: visit.approve });
  first.close();
  const app = make(t, root);
  const original = await app('open', saved);
  assert.deepEqual(original.coverage, limitedCoverage());
  const packet = app.handoff(saved.key);
  assert.equal(packet.format, 3);
  assert.deepEqual(packet.assumptions, [limitedCoverage().notice]);
  assert.ok(!JSON.stringify(packet).includes(external));
  for (const coverage of [undefined, { ...packet.coverage, blocked: [] },
    { ...packet.coverage, actualImpact: 'none' }, { ...packet.coverage, keyboard: 'verified' }]) {
    assert.throws(() => app.handoff(saved.key, { ...packet, coverage }), /handoff mismatch/);
  }
  let worker;
  process.once('limited-worker', dir => {
    worker = dir;
    configureWorker(dir, { forest: true });
  });
  const tested = await app('run', { token: original.run });
  assert.equal(tested.attempts.length, 1);
  assert.equal(tested.attempts[0].outcome, 'limited');
  assert.deepEqual(tested.attempts[0].coverage, limitedCoverage());
  checkHost(JSON.parse(readFileSync(join(worker, 'observed.json'))), route);
  await assert.rejects(app('run', { token: original.run }));
  // A new attempt missing the browser failure cannot borrow the saved
  // refusal. Only the revision's own coverage and first attempt keep it.
  process.once('limited-worker', dir => {
    worker = dir;
    configureWorker(dir, { forest: true, omit: 'network' });
  });
  const interrupted = await app('run', { token: tested.run });
  assert.deepEqual(interrupted.coverage, limitedCoverage());
  assert.deepEqual(interrupted.attempts.map(a => [a.outcome, a.confirmed, a.coverage]),
    [['limited', 2, limitedCoverage()], ['indeterminate', 0, undefined]]);
  checkHost(JSON.parse(readFileSync(join(worker, 'observed.json'))), ['/']);
  const change = await app('revise', { key: saved.key, request: 'Open Forest Trails instead' });
  assert.deepEqual(change.tasks, [brief.replace('Alpine', 'Forest')]);
  checkHost(net, route);
  const revisedRoute = ['/', '/article', '/forest'];
  process.once('trial-withheld', () => {});
  const next = await app('exploreallow', { token: change.token });
  completed(next);
  checkHost(net, [...route, ...revisedRoute]);
  const revised = await app('approve', { token: next.approve });
  assert.equal(revised.revision, 2);
  assert.deepEqual(revised.coverage, limitedCoverage());
  assert.deepEqual(revised.attempts, []);
  assert.deepEqual(app.handoff(saved.key), packet);
  assert.equal(app.handoff(revised.key).steps[1].control.name, 'Forest Trails');
  completed(await replay(t, app, interrupted, { forest: true }));
  completed(await replay(t, app, revised, { forest: true, paths: revisedRoute }));

  // An edited history file cannot erase the limitation in portable progress
  // or smuggle an external address into the archive.
  const path = join(root, original.key, '000001-browser', 'summary.json');
  const summary = JSON.parse(readFileSync(path));
  summary.coverage.notice = external;
  writeFileSync(path, JSON.stringify(summary));
  const { contents, cwd } = await extract(t, app, await app('export', original));
  assert.ok(!contents.includes(external));
  assert.deepEqual(JSON.parse(readFileSync(join(cwd, 'progress.json')))[0],
    { target: 'browser', outcome: 'unknown' });
});

test('limited coverage cannot be removed or contradicted in a record or extraction', async t => {
  const make = await trialGuest(t, configure);
  const root = temporary(t);
  const app = make(t, root);
  const result = await explore(t, app);
  const saved = await app('approve', { token: result.approve });
  const { cwd } = await extract(t, app, await app('export', saved));
  const path = join(cwd, 'replay.json');
  const manifest = JSON.parse(readFileSync(path));
  // No packages installed, no network. Every mismatch must stop before
  // creating a grant, even when the inventory omits the coverage file.
  for (const change of [
    m => { delete m.files['coverage.json']; },
    m => { delete m.plan.coverage; },
    m => { m.plan.coverage.blocked.push(m.plan.coverage.blocked[0]); },
    m => { m.plan.coverage.actualImpact = 'none'; },
    m => { m.plan.refusalDigest = '0'.repeat(64); },
    m => { m.plan.steps.pop(); },
    m => {
      // A matching file checksum alone cannot change the reviewed decision.
      const bytes = JSON.stringify({ reviewKey: saved.key, coverage: { ...limitedCoverage(), level: 'full' },
        refusalDigest: m.plan.refusalDigest });
      writeFileSync(join(cwd, 'coverage.json'), bytes);
      m.files['coverage.json'] = hash('sha256', bytes);
    },
  ]) {
    const copy = structuredClone(manifest);
    change(copy);
    writeFileSync(path, JSON.stringify(copy));
    assert.throws(() => execFileSync(process.execPath, ['replay.mjs', '--allow-once', 'browser'],
      { cwd, env: {}, stdio: 'pipe' }), /AssertionError/);
    assert.equal(existsSync(join(cwd, 'runs')), false);
  }
  const file = join(root, readdirSync(root).find(name => name.startsWith('d-' + saved.key)));
  const record = JSON.parse(readFileSync(file));
  delete record.plan.coverage;
  writeFileSync(file, JSON.stringify(record));
  const blocked = await app('open', saved);
  assert.ok(blocked.blocked);
  assert.equal(blocked.run, undefined);
  assert.throws(() => app.handoff(saved.key));
  await assert.rejects(app('export', saved));
});
