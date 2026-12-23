// #220. The private debugger and fixture-only scoring stay out of the guest and ZIP.
import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { simulateDocuments, start, transport } from '../playwright/document-transport.mjs';
import { extract, replayExtraction, temporary } from '../playwright/zip.mjs';
import { protectInteractive } from '../../skills/a11yquest-playwright/scripts/interactive.mjs';
import { workspace } from '../../web/workspace.mjs';

const parent = start + 'parent.js';
const html = '<!doctype html><title>Library</title><body><header><nav><a href="/article">Exhibits</a></nav></header>' +
  '<script src="/parent.js"></script>';
const options = width => ({ offline: true, serviceWorkers: 'block', acceptDownloads: false,
  viewport: { width, height: 640 } });

// Keep the document, caller and addresses fixed across layouts except for the
// explicit address controls. A clone of the innerHTML script stays inert.
// Both clones have the same visible attributes and creation call site.
const source = `
  if (localStorage.length || sessionStorage.length || document.cookie) throw Error("guest state");
  localStorage.seen = "yes";
  window.errors = [];
  const box = document.createElement("div");
  box.innerHTML = '<script src="/extra.js"></script>';
  const other = (innerWidth === 960 ? box.firstChild : document.createElement("script")).cloneNode(true);
  other.src = "/extra.js";
  other.onerror = e => errors.push(["other", e.isTrusted]);
  if (innerWidth === 600 || innerWidth === 400)
    document.head.appendChild = document.head.appendChild.bind(document.head, other);
  function add(address) {
    const s = document.createElement("script");
    s.src = address;
    s.onerror = e => errors.push(["first", e.isTrusted]);
    document.head.appendChild(s);
    if (innerWidth === 900) s.remove();
    if (innerWidth >= 950) document.head.appendChild(other);
    window.sample = [address, s.isConnected, other.isConnected];
  }
  if (innerWidth < 1000) add(innerWidth <= 400 ? "/other.js" : "/extra.js");
`;
const cases = [
  // width, argument, element inserted first, detached, second insertion
  [800, '/extra.js', true, false, false],
  [600, '/extra.js', false, false, false],
  [400, '/other.js', false, false, false],
  [300, '/other.js', true, false, false],
  [900, '/extra.js', true, true, false],
  [950, '/extra.js', true, false, true],
  [960, '/extra.js', true, false, true],
];
const script = body => ({ body, headers: { 'content-type': 'text/javascript', 'content-disposition': 'inline' },
  fields: { 'content-type': ['text/javascript'], 'content-disposition': ['inline'] } });
const withheld = script('throw Error("unexpected delivery")');

// Set the breakpoints before releasing the synthetic parent. Compare node
// identities within one document only. Never evaluate page expressions to
// recover locals, or treat the head's mutation breakpoint as the child ID.
async function observe(page) {
  const session = await page.context().newCDPSession(page);
  const send = (method, params) => session.send(method, params);
  await send('Network.enable');
  await send('DOM.enable');
  await send('DOM.setNodeStackTracesEnabled', { enable: true });
  await send('Debugger.enable');
  const { root } = await send('DOM.getDocument', { depth: -1 });
  const { nodeId: head } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: 'head' });
  await send('DOMDebugger.setDOMBreakpoint', { nodeId: head, type: 'subtree-modified' });
  const lineNumber = source.split('\n').findIndex(line => line.includes('const s ='));
  const { breakpointId } = await send('Debugger.setBreakpointByUrl', { url: parent, lineNumber });
  const inserted = [], calls = [], requests = [], args = [];
  let scriptId, candidate, failure;
  session.on('Debugger.scriptParsed', event => {
    if (event.url === parent && event.hash === hash('sha256', source)) scriptId = event.scriptId;
  });
  session.on('Debugger.paused', async ({ hitBreakpoints, reason, data, callFrames: [frame] }) => {
    try {
      assert.ok(scriptId && frame.location.scriptId === scriptId);
      const entry = hitBreakpoints?.includes(breakpointId);
      if (!entry) {
        assert.equal(reason, 'DOM');
        if (!data.insertion) return;
        assert.equal(data.targetNodeId, head);
        calls.push([frame.location.lineNumber, frame.location.columnNumber]);
      }
      const local = frame.scopeChain.find(scope => scope.type === 'local');
      const { result } = await send('Runtime.getProperties', { objectId: local.object.objectId, ownProperties: true });
      args.push(result.find(p => p.name === 'address').value.value);
      if (!entry && calls.length === 1) {
        const objectId = result.find(p => p.name === 's').value.objectId;
        const { node } = await send('DOM.describeNode', { objectId });
        assert.equal(node.nodeName, 'SCRIPT');
        candidate = node.backendNodeId;
      }
    } catch (error) {
      failure ??= error;
    } finally {
      await send('Debugger.resume').catch(error => { failure ??= error; });
    }
  });
  session.on('DOM.childNodeInserted', ({ parentNodeId, node }) => {
    if (parentNodeId === head && node.nodeName === 'SCRIPT') inserted.push({ node, removed: false });
  });
  session.on('DOM.childNodeRemoved', ({ nodeId }) => {
    const entry = inserted.find(item => item.node.nodeId === nodeId);
    if (entry) entry.removed = true;
  });
  session.on('Network.requestWillBeSent', event => {
    if (event.type === 'Script' && event.request.url !== parent) requests.push(event);
  });

  const progress = () => ({ reads: args.length, mutations: calls.length,
    inserts: inserted.length, requests: requests.length });
  const collect = async () => {
    if (failure) throw failure;
    assert.equal(requests.length, 1);
    const [event] = requests;
    const { request, initiator, requestId } = event;
    // The network event identifies the caller, with no key for a DOM node.
    for (const record of [event, request, initiator]) {
      assert.ok(!('nodeId' in record || 'backendNodeId' in record));
    }
    assert.equal(new Set(inserted.map(item => item.node.backendNodeId)).size, inserted.length);
    assert.ok(requestId && candidate);
    assert.equal(request.method, 'GET');
    assert.equal(initiator.type, 'script');
    const frames = initiator.stack.callFrames;
    assert.ok(frames.length && frames.every(frame => frame.url === parent && frame.scriptId === scriptId));
    const locations = frames.map(frame => [frame.lineNumber, frame.columnNumber]);
    assert.deepEqual(locations[0], calls[0]);
    // Parsing can invalidate the frontend IDs. Resolve only the backend
    // identities already captured at insertion, skipping removed nodes.
    await send('DOM.getDocument', { depth: -1 });
    const nodes = [];
    for (const { node, removed } of inserted) {
      const item = { candidate: node.backendNodeId === candidate, attributes: node.attributes, removed };
      if (!removed) {
        const { nodeIds: [nodeId] } = await send('DOM.pushNodesByBackendIdsToFrontend',
          { backendNodeIds: [node.backendNodeId] });
        const { creation } = await send('DOM.getNodeStackTraces', { nodeId });
        assert.ok(creation.callFrames.length);
        item.creation = creation.callFrames.map(frame => [frame.lineNumber, frame.columnNumber]);
      }
      nodes.push(item);
    }
    return { args, calls, nodes, locations, url: request.url };
  };
  return { collect, progress };
}

function respond(send, { body, headers, fields }) {
  send(Object.assign(Readable.from([Buffer.from(body)]), {
    statusCode: 200, headers, headersDistinct: fields, complete: true,
  }));
}

async function guarded(browser, net, width, mode, immediate = false) {
  const page = await browser.newPage(options(width));
  const counts = { blockedRequests: 0 };
  const guard = await protectInteractive(page, start, counts, AbortSignal.timeout(5000));
  const delivered = [];
  let policy;
  page.on('response', response => {
    delivered.push(response.url());
    if (response.url() === start) policy = response.headers()['content-security-policy'];
  });
  let observations, atRequest;
  const loading = Promise.withResolvers(), pending = Promise.withResolvers();
  net.hold = undefined;
  net.onRequest = () => {
    if (net.requests.length === 2) net.hold = (_, send) => loading.resolve(send);
    if (net.requests.length === 3) net.hold = (_, send) => {
      atRequest = observations?.progress();
      if (immediate) respond(send, withheld);
      else pending.resolve(send);
    };
  };
  const closed = page.waitForEvent('close', { timeout: 5000 });
  const ready = page.goto(await guard.begin(), { waitUntil: 'domcontentloaded' }).then(() => true, error => {
    if (!immediate || counts.boundary !== 'scriptSource') throw error;
    return false;
  });
  const release = await loading.promise;
  const before = performance.now();
  if (mode === 'before') observations = await observe(page);
  respond(release, script(source));
  const parsed = await ready;
  let proof, elapsed, sample;
  if (!immediate) {
    const send = await pending.promise;
    if (mode === 'late') {
      const late = await observe(page);
      assert.deepEqual(late.progress(), { reads: 0, mutations: 0, inserts: 0, requests: 0 });
    }
    proof = observations && await observations.collect();
    elapsed = performance.now() - before;
    // Only the fixture uses this truth, after collecting the browser evidence.
    sample = await page.evaluate(() => window.sample);
    respond(send, withheld);
  }
  await closed;
  assert.throws(() => guard.confirm());
  assert.equal(counts.boundary, 'scriptSource');
  assert.equal(counts.scriptSourceRule, 'missing');
  if (!immediate) {
    assert.equal(counts.scriptInitiator, 'externalScript');
    assert.equal(counts.insertionRule, 'parameter');
  }
  assert.equal(counts.blockedRequests, 1);
  assert.deepEqual(delivered, [start, parent]);
  assert.ok(policy && !policy.includes('unsafe-eval'));
  const path = width === 300 ? '/other.js' : '/extra.js';
  assert.deepEqual(net.requests.splice(0), ['/', '/parent.js', path]);
  return { policy, proof, sample, elapsed, atRequest, parsed, inserts: observations?.progress().inserts };
}

// A guard refusal closes the guest, so measure actual consumers on separate
// offline pages. Abort the one child request without ever providing its body.
async function score(browser, width, policy, instrument) {
  const page = await browser.newPage(options(width));
  try {
    const pending = Promise.withResolvers();
    let observations;
    const requests = [];
    await page.route('**/*', async route => {
      const url = route.request().url();
      requests.push(url);
      if (url === start) return route.fulfill({ body: html,
        headers: { 'content-type': 'text/html', 'content-security-policy': policy } });
      if (url === parent) {
        observations = instrument && await observe(page);
        return route.fulfill({ body: source, contentType: 'text/javascript' });
      }
      if (url !== start + 'extra.js' || requests.length !== 3) return route.abort('blockedbyclient');
      pending.resolve(route);
    });
    await page.goto(start, { waitUntil: 'domcontentloaded' });
    const child = await pending.promise;
    const proof = observations && await observations.collect();
    await child.abort('blockedbyclient');
    await page.waitForLoadState('load');
    assert.deepEqual(requests, [start, parent, start + 'extra.js']);
    const errors = await page.evaluate(() => window.errors);
    assert.deepEqual(errors.sort(), width === 950 ? [['first', true], ['other', true]] : [['first', true]]);
    return proof;
  } finally { await page.context().close(); }
}

test('script insertion evidence separates a swap but cannot count consumers before delivery', { timeout: 30000 }, async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const net = transport(t.mock);
  net.body = html;
  const timings = [];
  let shared;
  for (const [width, address, first, removed, second] of cases) {
    const plain = await guarded(browser, net, width, 'off');
    const { policy, proof, sample, elapsed, atRequest } = await guarded(browser, net, width, 'before');
    timings.push([plain.elapsed, elapsed].map(Math.round));
    assert.deepEqual(sample, [address, first && !removed, !first || second]);
    assert.deepEqual(sample, plain.sample);
    assert.equal(policy, plain.policy);
    assert.deepEqual(proof.args, Array(second ? 3 : 2).fill(address));
    assert.equal(proof.url, new URL(first ? address : '/extra.js', start).href);
    assert.deepEqual(proof.nodes.map(n => n.candidate), second ? [true, false] : [first]);
    assert.equal(proof.nodes[0].removed, removed);
    for (const node of proof.nodes) assert.deepEqual(node.attributes, ['src', new URL(proof.url).pathname]);
    if (!second) continue;
    t.diagnostic('Head insertions known at request and before refusal ' + [atRequest.inserts, proof.nodes.length]);
    shared ??= proof;
    assert.deepEqual(proof, shared);
    await score(browser, width, policy, false);
    assert.deepEqual(await score(browser, width, policy, true), shared);
  }
  const late = await guarded(browser, net, 950, 'late');
  assert.deepEqual(late.sample, ['/extra.js', true, true]);
  // With an immediate response, observation itself may change when the
  // refusal closes the page. Only the refusal is required in either order.
  for (const mode of ['off', 'before']) {
    const { parsed, inserts } = await guarded(browser, net, 950, mode, true);
    t.diagnostic('Immediate refusal ' + mode + ', DOMContentLoaded reached ' + parsed +
      ', insertions seen ' + (inserts ?? 'unobserved'));
  }
  t.diagnostic('Held parent to decision in ms, ordinary and observed ' + JSON.stringify(timings));
});

test('script insertion in an independent ZIP stops before the first action even with identical bytes', async t => {
  const net = transport(t.mock);
  net.body = html;
  net.article = '<h1>Exhibits</h1>';
  net.scripts = { '/parent.js': script(source), '/extra.js': withheld, '/other.js': withheld };
  const app = workspace(temporary(t), { allowDiscovery: true, prepared: [] });
  t.after(app.close);
  const review = await app('explorepreview', { url: start, brief: 'Go to Exhibits using the header navigation' });
  assert.deepEqual(net.requests, []);
  const visit = await app('exploreallow', { token: review.token });
  assert.equal(visit.status, 'complete');
  await assert.rejects(app('exploreallow', { token: review.token }));
  assert.deepEqual(net.requests, ['/', '/parent.js', '/article']);
  const saved = await app('approve', { token: visit.approve });
  let digest;
  for (const width of [1280, ...cases.map(([width]) => width)]) {
    const archive = await app('export', saved);
    digest ??= archive.sha256;
    assert.equal(archive.sha256, digest);
    const { cwd, contents } = await extract(t, app, archive);
    assert.doesNotMatch(contents.toString(), /setDOMBreakpoint|getNodeStackTraces|Runtime.getProperties|unexpected delivery/);
    simulateDocuments(cwd, html, net.article, false, {}, net.scripts, { width, height: 640 });
    const replay = replayExtraction(cwd);
    if (width === 1280) {
      const result = await replay;
      assert.equal(result.unassisted.outcome, 'completed');
      assert.equal(result.unassisted.confirmed.length, 1);
      continue;
    }
    await assert.rejects(replay, { code: 1, stdout: /^indeterminate / });
    const folder = join(cwd, 'runs');
    const [file] = readdirSync(folder).filter(f => f.endsWith('.json'));
    const result = JSON.parse(readFileSync(join(folder, file)));
    assert.equal(result.environment.viewport.width, width);
    // The saved inventory stops the extra address before the host reads it.
    assert.equal(result.boundary, 'scriptChanged');
    assert.equal(result.scriptRule, 'address');
    assert.equal(result.blockedRequests, 1);
    assert.equal(result.requests, 2);
    assert.deepEqual(result.unassisted.confirmed, []);
  }
});
