import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { Readable } from 'node:stream';
import test from 'node:test';
import { isDeepStrictEqual } from 'node:util';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { start, transport } from '../playwright/document-transport.mjs';
import { protectInteractive } from '../../skills/a11yquest-playwright/scripts/interactive.mjs';
import { observeScriptRequests } from '../../skills/a11yquest-playwright/scripts/script-initiator.mjs';
import { prepareAction, soleHeadingMatches } from '../../skills/a11yquest-playwright/scripts/discovered.mjs';

const options = { offline: true, serviceWorkers: 'block', acceptDownloads: false };
const parent = start + 'parent.js';
const child = start + 'extra.js';
const refusedBody = 'window.delivered = true';
const article = start + 'article';
const html = '<!doctype html><a href="/article">Read article</a><script src="/parent.js"></script>';
const source = `
  if (localStorage.length || document.cookie) throw Error("guest state");
  localStorage.seen = "yes";
  window.errors = [];
  function add(address) {
    const s = document.createElement("script");
    s.src = address;
    s.onerror = e => errors.push(["main", e.isTrusted]);
    document.head.appendChild(s);
    return s;
  }
  const first = add("/extra.js");
  const widget = document.createElement("div");
  document.body.appendChild(widget);
  const root = widget.attachShadow({mode:"open"});
  if (innerWidth < 600) {
    const helper = document.createElement("script");
    helper.src = innerWidth < 500 ? "" : "/extra.js";
    helper.onerror = e => errors.push(["widget", e.isTrusted]);
    root.appendChild(helper);
  }
  widget.remove();
`;

// Establish the refusal on all three layouts with the real guard. Only
// the separate offline measurement below can observe what follows an abort.
async function fixture(t) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const net = transport(t.mock);
  const file = body => ({ body, headers: { 'content-type': 'text/javascript', 'content-disposition': 'inline' },
    fields: { 'content-type': ['text/javascript'], 'content-disposition': ['inline'] } });
  net.body = html;
  net.scripts = { '/parent.js': file(source), '/extra.js': file(refusedBody) };
  let policy;
  for (const width of [800, 550, 420]) {
    const page = await browser.newPage({ ...options, viewport: { width, height: 600 } });
    const delivered = [];
    page.on('response', response => {
      if (response.url() === start) policy = response.headers()['content-security-policy'];
      delivered.push(response.url());
    });
    const counts = { blockedRequests: 0 };
    const guest = await protectInteractive(page, start, counts);
    // Make the local response arrive after the parser has finished. An
    // instantaneous mock can beat Chromium's report of the calling script.
    const held = Promise.withResolvers();
    net.hold = undefined;
    net.onRequest = () => {
      if (net.requests.at(-1) === '/extra.js') net.hold = (_, respond) => held.resolve(respond);
    };
    await page.goto(await guest.begin(), { waitUntil: 'domcontentloaded' });
    const respond = await held.promise;
    const closed = page.waitForEvent('close', { timeout: 5000 });
    const { body, headers, fields } = net.scripts['/extra.js'];
    respond(Object.assign(Readable.from([Buffer.from(body)]), {
      statusCode: 200, headers, headersDistinct: fields, complete: true,
    }));
    await closed;
    assert.throws(() => guest.confirm());
    assert.equal(counts.boundary, 'scriptSource');
    assert.equal(counts.scriptSourceRule, 'missing');
    assert.equal(counts.scriptInitiator, 'externalScript');
    assert.equal(counts.insertionRule, 'parameter');
    assert.deepEqual(net.requests.splice(0), ['/', '/parent.js', '/extra.js']);
    assert.deepEqual(delivered, [start, parent]);
  }
  assert.ok(policy && !policy.includes('unsafe-eval'));
  return { browser, policy };
}

// Run in a private Chromium world before the synthetic scripts. Bind the
// candidate before the abort, independently of its address at error time.
function listen() {
  const added = new Set();
  let candidate;
  new MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes) {
      if (node instanceof HTMLScriptElement) added.add(node);
    }
  }).observe(document, { subtree: true, childList: true });
  globalThis.bindCandidate = url => {
    const matches = [...added].filter(node => node.src === url);
    [candidate] = matches;
    return [matches.length, candidate?.isConnected];
  };
  addEventListener('error', event => {
    const node = event.target;
    if (node instanceof HTMLScriptElement) {
      globalThis.reportError(JSON.stringify([event.isTrusted, node === candidate, node.src]));
    }
  }, true);
}

// Use only the fixed local files below. A digest represents the response
// held by the test host. The dependency route always aborts without a body.
async function observe({ browser, policy }, { width = 800, body = html, script = source,
  file = refusedBody, destination = 'Article', follow = false, replay, waitForError = false } = {}) {
  const page = await browser.newPage({ ...options, viewport: { width, height: 600 } });
  try {
    const session = await page.context().newCDPSession(page);
    const observer = await observeScriptRequests(session);
    const worldName = 'script-comparison';
    let contextId, requestId, refused, binding, nodes, caller;
    const events = [], network = [], failures = [], errors = [], requests = [], delivered = [];
    session.on('Runtime.executionContextCreated', ({ context }) => {
      if (context.name === worldName) contextId = context.id;
    });
    session.on('Runtime.bindingCalled', ({ name, payload }) => {
      if (name === 'reportError') events.push(JSON.parse(payload));
    });
    session.on('Network.requestWillBeSent', e => {
      if (e.type === 'Script' && e.request.url === child) requestId = e.requestId;
    });
    session.on('Network.loadingFailed', e => {
      network.push([e.type, !!requestId && e.requestId === requestId, e.blockedReason]);
    });
    page.on('requestfailed', request => failures.push(request === refused));
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', r => delivered.push(r.url()));
    await session.send('Runtime.enable');
    await session.send('Page.enable');
    await session.send('Runtime.addBinding', { name: 'reportError', executionContextName: worldName });
    await session.send('Page.addScriptToEvaluateOnNewDocument', {
      worldName, source: '(' + listen.toString() + ')()',
    });
    const doc = { url: start, body: Buffer.from(body) };
    const headers = { 'content-type': 'text/html', 'content-security-policy': policy };
    let armed = false;
    await page.route('**/*', async route => {
      const request = route.request();
      const url = request.url();
      requests.push(url);
      if (request.method() === 'GET' && request.frame() === page.mainFrame()) {
        if (url === start && requests.length === 1) {
          observer.delivering(start, doc.body);
          return route.fulfill({ headers, body: doc.body });
        }
        if (url === parent && requests.length === 2) {
          observer.delivering(parent, Buffer.from(script));
          return route.fulfill({ contentType: 'text/javascript', body: script });
        }
        if (url === child && requests.length === 3) {
          refused = request;
          const snapshot = await session.send('DOMSnapshot.captureSnapshot', { computedStyles: [] });
          nodes = snapshot.documents[0].nodes.nodeName.filter(i => snapshot.strings[i] === 'SCRIPT').length;
          const { result } = await session.send('Runtime.evaluate', { contextId, returnByValue: true,
            expression: 'bindCandidate(' + JSON.stringify(child) + ')' });
          binding = result.value;
          caller = observer.importCaller(doc, child);
        }
        if (armed && url === article && request.isNavigationRequest()) {
          armed = false;
          return route.fulfill({ headers, body: '<h2>' + destination + '</h2>' });
        }
      }
      return route.abort('blockedbyclient');
    });
    const exception = waitForError && page.waitForEvent('pageerror', { timeout: 3000 });
    await page.goto(start);
    if (exception) await exception;
    assert.ok(!delivered.includes(child));
    const { result } = await session.send('Runtime.evaluate', { contextId, returnByValue: true,
      expression: 'performance.getEntriesByType("resource").map(r => [r.initiatorType, r.name, r.responseStatus])' });
    const timing = result.value;
    const proof = { requests, delivered, binding, nodes, timing, network, failures, events, errors,
      caller: caller && [caller.url, caller.line, caller.column, hash('sha256', caller.body)],
      document: hash('sha256', doc.body), withheld: refused && hash('sha256', file) };
    // Only the test reads this ground truth. It is never a recovery signal.
    if (!follow) return { proof, actual: await page.evaluate(() => window.errors) };
    if (replay && !isDeepStrictEqual(proof, replay)) {
      return Object.keys(proof).filter(key => !isDeepStrictEqual(proof[key], replay[key]));
    }
    assert.equal(caller.url, parent);
    assert.deepEqual(delivered, [start, parent]);
    assert.deepEqual(binding, [1, true]);
    assert.deepEqual(events, [[true, true, child]]);
    assert.deepEqual(network, [['Script', true, 'inspector']]);
    assert.deepEqual(failures, [true]);
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, [start, parent, child]);
    const control = { role: 'link', name: 'Read article' };
    const link = page.getByRole(control.role, { name: control.name, exact: true });
    if (!await link.isVisible()) return 'missing';
    const action = await prepareAction(page, link, { control, input: 'click', url: article, presentation: 'text' });
    armed = true;
    try { await action.act(); } finally { await action.dispose(); }
    if (page.url() !== article || armed) return 'inactive';
    assert.deepEqual(delivered, [start, parent, article]);
    return await soleHeadingMatches(page, 'Article', 2) ? 'arrived' : 'wrong heading';
  } finally {
    await page.context().close();
  }
}

test('withheld script has the same browser evidence for one, shared and independent component failures', { timeout: 20000 }, async t => {
  const guest = await fixture(t);
  const { proof, actual } = await observe(guest);
  assert.deepEqual(actual, [['main', true]]);
  assert.deepEqual(proof.binding, [1, true]);
  assert.equal(proof.nodes, 2);
  assert.equal(proof.caller[0], parent);
  assert.deepEqual(proof.events, [[true, true, child]]);
  assert.deepEqual(proof.network, [['Script', true, 'inspector']]);
  assert.deepEqual(proof.failures, [true]);
  assert.deepEqual(proof.requests, [start, parent, child]);
  assert.deepEqual(proof.timing, [['script', parent, 200], ['script', child, 0]]);
  assert.deepEqual(proof.delivered, [start, parent]);
  // A detached script can report its failure locally. A separate trusted
  // error from a new node can then carry the same address at the window.
  const replaced = await observe(guest, { script: source + `
    first.remove();
    first.onerror = () => {
      const second = add("");
      second.src = "/extra.js";
    };` });
  assert.deepEqual(replaced.proof.network, proof.network);
  assert.deepEqual(replaced.proof.events, [[true, false, child]]);
  for (const width of [550, 420]) {
    const fresh = await observe(guest, { width });
    assert.deepEqual(fresh.actual.sort(), [['main', true], ['widget', true]]);
    assert.deepEqual(fresh.proof, proof);
  }
});

test('withheld script comparison checks the link, action and arrival independently on fresh pages', { timeout: 30000 }, async t => {
  const guest = await fixture(t);
  const { proof: replay } = await observe(guest);
  assert.equal(await observe(guest, { follow: true, replay }), 'arrived');
  assert.equal(await observe(guest, { follow: true, body: html.replace('<a ', '<a hidden ') }), 'missing');
  assert.equal(await observe(guest, { follow: true, script: source +
    'document.querySelector("a").onclick = e => e.preventDefault()' }), 'inactive');
  assert.equal(await observe(guest, { follow: true, destination: 'Unrelated' }), 'wrong heading');

  // Require the specific evidence to differ. A source digest change alone
  // would mask lost failure notifications in these negative controls.
  for (const [field, changes] of [
    ['withheld', { file: 'changed' }],
    ['caller', { script: source + ' ' }],
    ['document', { body: html + ' ' }],
    ['withheld', { script: 'void 0' }],
    ['requests', { script: source.replaceAll('/extra.js', '/different.js') }],
    ['events', { script: source + 'first.remove()' }],
    ['events', { script: source + 'first.dispatchEvent(new Event("error"))' }],
    ['events', { script: source + 'add("/extra.js")' }],
    ['requests', { script: source + 'first.onerror = () => add("/extra.js")' }],
    ['requests', { script: source + 'add("https://other.example.org/extra.js")' }],
    ['errors', { script: source + 'throw Error("independent")', waitForError: true }],
    ['errors', { script: source + 'Promise.reject(Error("independent"))', waitForError: true }],
  ]) {
    const differences = await observe(guest, { follow: true, replay, ...changes });
    assert.ok(Array.isArray(differences) && differences.includes(field), field);
  }
});
