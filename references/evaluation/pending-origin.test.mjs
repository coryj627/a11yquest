import assert from 'node:assert/strict';
import test from 'node:test';
import { start, transport, simulateDocuments } from '../playwright/document-transport.mjs';
import { extract, replayExtraction, replayResult } from '../playwright/zip.mjs';
import { trialGuest } from './guest-trial.mjs';
import { originEvidence, originTrial, watchOrigins } from './pending-origin.mjs';

const input = { url: start, brief: 'Go to Field guides using the header navigation' };
const header = '<header><nav><a href="/article">Field guides</a></nav></header>';
const parent = '/boot.js';
const child = '/part.js';
const selected = address => [child, '/extra.js'].includes(new URL(address).pathname);
const tag = '<script src="/part.js"></script>';
const moduleTag = '<script type="module" src="/boot.js"></script>';
const insertScript = `
function add(path) {
  const el = document.createElement("script");
  el.src = path;
  document.head.appendChild(el);
}
`;
const guest = `
if (sessionStorage.length || localStorage.length || document.cookie) document.querySelector("nav").remove();
sessionStorage.seen = "1";
`;
const file = body => ({ body, headers: { 'content-type': 'text/javascript', 'content-disposition': 'inline' },
  fields: { 'content-type': ['text/javascript'], 'content-disposition': ['inline'] } });

function setup(t, markup, code = '') {
  const net = transport(t.mock);
  net.body = '<!doctype html><title>Atlas</title><body>' + header + markup;
  net.article = '<h1>Field guides</h1>';
  net.scripts = { [parent]: file(guest + code), [child]: file('void 0') };
  return net;
}

async function visit(t, create, net, fixture) {
  const app = create(t);
  const records = watchOrigins(t, selected, fixture);
  const preview = await app('explorepreview', input);
  assert.equal(preview.problem, undefined);
  assert.deepEqual(net.lookups, []);
  const result = await app('exploreallow', { token: preview.token });
  await assert.rejects(app('exploreallow', { token: preview.token }));
  t.diagnostic(JSON.stringify({ records, status: result.status, boundary: result.boundary,
    rule: result.scriptRule, stage: result.scriptStage, commands: result.commands }));
  if (result.status === 'complete') {
    assert.equal(result.confirmed.length, 1);
    assert.equal(result.confirmed[0].navigation.area, 'header');
    assert.equal(net.requests.at(-1), '/article');
  } else {
    assert.equal(result.status, 'interrupted');
    assert.deepEqual(result.confirmed, []);
    assert.equal(result.approve, undefined);
    assert(!net.requests.includes('/article'));
  }
  assert(!net.requests.includes('/other'));
  return { app, result, records };
}

// A missing CDP report at interception must stay unknown. Require the
// specific operation when a verified caller is available in these controls.
const added = insertScript + 'add("/part.js")';
const computed = 'const path = "/part.js"; import(path)';
test('early readings do not grant script delivery', async t => {
  const create = await trialGuest(t, originTrial);
  for (const [name, markup, code, declaration, initiator, operation, allowed] of [
    ['parser', tag, '', 'unparsed', 'parser', undefined, true],
    ['preload', '<link rel="preload" as="script" href="/part.js">' + tag, '', 'unparsed', 'preload', undefined, true],
    ['inline', '<script>' + added + '</script>', '', 'unparsed', 'documentScript'],
    ['write', '<script>document.write(\'<script src="/part.js"><\\/script>\')</script>', '', 'unparsed', 'documentScript'],
    ['literal', moduleTag, 'await import("/part.js")', 'missing', 'externalScript', 'literalImport', true],
    ['static', moduleTag, 'import "/part.js"', 'missing', 'module'],
    ['parameter', moduleTag, added, 'missing', 'externalScript', 'appendChild'],
    ['computed', moduleTag, 'const path = "/part.js"; await import(path)', 'missing', 'externalScript', 'computedImport'],
    ['inactive', '<template>' + tag + '</template>' + moduleTag, added, 'ineligible', 'externalScript'],
    ['two insertions', moduleTag, added + '; add("/part.js")', 'missing', 'externalScript', 'appendChild'],
  ]) await t.test(name, async t => {
    const net = setup(t, markup, code);
    const { result, records } = await visit(t, create, net);
    assert.equal(records.length, 1);
    for (const reading of [records[0].route, records[0].connect]) {
      assert.equal(reading.declaration, declaration);
      if (reading.initiator === 'unknown') assert.equal(reading.operation, undefined);
      else {
        assert.equal(reading.initiator, initiator);
        assert.equal(reading.operation, operation);
      }
    }
    if (allowed) {
      assert.equal(result.status, 'complete');
      if (operation === 'literalImport') assert.equal(result.directImports, 1);
    } else {
      assert.equal(result.boundary, 'scriptSource');
      assert.equal(result.commands, 1);
    }
  });
});

test('no script response before the existing setup cutoff', async t => {
  const create = await trialGuest(t, originTrial);
  for (const [operation, code] of [
    ['literalImport', 'import("/part.js")'],
    ['appendChild', 'add("/part.js")'],
    ['computedImport', computed],
    ['unverified', 'add("/part.js")'],
    ['overlap', 'add("/part.js"); import("/extra.js")'],
  ]) await t.test(operation, async t => {
    const suffix = operation === 'unverified' ? '\n//# sourceURL=' + start + 'boot.js' : '';
    const net = setup(t, moduleTag, insertScript + 'addEventListener("load", () => { ' + code + ' });' + suffix);
    const overlap = operation === 'overlap';
    if (overlap) {
      net.scripts[child].pending = true;
      net.scripts['/extra.js'] = { ...file('void 0'), pending: true };
    } else net.connecting = child;
    const { records, result } = await visit(t, create, net);
    assert.equal(result.boundary, 'scriptChanged');
    assert.equal(result.scriptRule, 'pending');
    assert.equal(result.scriptStage, overlap ? 'overlap' : 'connection');
    assert.equal(result.commands, 1);
    assert.deepEqual(net.requests.slice(0, 2), ['/', parent]);
    assert.deepEqual(net.requests.slice(2).sort(), overlap ? ['/extra.js', child] : []);
    assert.equal(records.length, overlap ? 2 : 1);
    if (operation === 'unverified') {
      for (const reading of Object.values(records[0])) {
        assert.deepEqual(reading, { declaration: 'missing', initiator: 'unknown' });
      }
      assert.ok(records[0].pending);
      return;
    }
    for (const { pending } of records) {
      assert.equal(pending.declaration, 'missing');
      assert.equal(pending.initiator, 'externalScript');
      if (pending.operation === 'appendChild') assert.equal(pending.insertionRule, 'parameter');
    }
    assert.deepEqual(records.map(x => x.pending.operation).sort(), overlap ? ['appendChild', 'literalImport'] : [operation]);
  });
});

const shared = '<script async src="/part.js"></script><script src="/boot.js"></script>';
const addSecond = insertScript + `
if (innerWidth < 1000) add("/part.js");
console.warn("fixture-ready");
`;
const reused = file(`
console.warn("fixture-ran");
if (window.started) document.querySelector("nav").addEventListener("click", event => {
  event.preventDefault();
  location.assign("/other");
});
window.started = true;
`);

test('one declared request with and without a second runtime consumer', async t => {
  for (const width of [1280, 800]) await t.test(String(width), async t => {
    const net = setup(t, shared, addSecond);
    net.scripts[child] = reused;
    const create = await trialGuest(t, (insert, edit) => {
      originTrial(insert);
      insert('interactive', "/* dependency */  page.once('close', () => initiators?.clear());",
        "/* author */  process.emit('trial-origin-page', page);");
      edit('web/discovery.mjs', '    const guard = interactive ? await protectInteractive(page, url, counts, signal, landing)',
        '    await page.setViewportSize({ width: ' + width + ', height: 640 });');
    });
    let sample, release, ready = false, runs = 0;
    function send() {
      if (ready && release) {
        sample();
        release();
        release = undefined;
      }
    }
    net.schedule = (path, respond) => {
      if (path !== child) return respond();
      release = respond;
      send();
    };
    function listen(page) {
      page.on('console', message => {
        if (message.text() === 'fixture-ran') runs++;
        if (message.text() === 'fixture-ready') { ready = true; send(); }
      });
    }
    // Only the simulated host uses this marker for timing. The guest still
    // has to verify the response, and ZIP replay has no marker listener.
    process.once('trial-origin-page', listen);
    t.after(() => process.off('trial-origin-page', listen));
    const { app, result, records } = await visit(t, create, net, (_, observe) => { sample = observe; });
    assert.equal(records.length, 1);
    assert.deepEqual(records[0].held, { declaration: 'declared', initiator: 'parser' });
    assert.equal(net.requests.filter(path => path === child).length, 1);
    assert.equal(runs, width === 1280 ? 1 : 2);
    assert.equal(result.commands, 2);
    if (width === 800) assert.equal(result.boundary, 'navigation');
    else {
      assert.equal(result.status, 'complete');
      await independent(t, app, result, net);
    }
  });
});

async function independent(t, app, result, net) {
  const saved = await app('approve', { token: result.approve });
  let pin;
  for (const mode of ['unchanged', 'second consumer', 'changed child', 'changed heading']) {
    const archive = await app('export', saved);
    pin ??= archive.sha256;
    assert.equal(archive.sha256, pin);
    const { cwd, contents } = await extract(t, app, archive);
    assert.doesNotMatch(contents.toString(), /trial-origin|trialDocument|\.sample\?\.|fixture-ready|fixture-ran|part\.js/);
    const assets = structuredClone(net.scripts);
    if (mode === 'changed child') assets[child].body += '\nvoid 0;';
    const article = mode === 'changed heading' ? '<h1>Other</h1>' : net.article;
    const width = mode === 'second consumer' ? 800 : 1280;
    simulateDocuments(cwd, net.body, article, false, {}, assets, { width, height: 640 });
    const run = replayExtraction(cwd);
    if (mode === 'unchanged') {
      const replay = await run;
      assert.equal(replay.unassisted.outcome, 'completed');
      assert.equal(replay.unassisted.confirmed.length, 1);
      assert.equal(replay.requests, 4);
      continue;
    }
    await assert.rejects(run, { code: 1, stdout: /^indeterminate / });
    const replay = replayResult(cwd);
    t.diagnostic(mode + ' ' + JSON.stringify({ boundary: replay.boundary, reason: replay.unassisted.reason,
      requests: replay.requests, rule: replay.scriptRule, commands: replay.commandCount }));
    assert.deepEqual(replay.unassisted.confirmed, []);
    if (mode === 'changed heading') {
      assert.equal(replay.requests, 4);
      assert.equal(replay.unassisted.reason, 'outcome');
    } else if (mode === 'changed child') {
      assert.equal(replay.scriptRule, 'response');
      assert.equal(replay.commandCount, 1);
    } else {
      assert.equal(replay.requests, 3);
      assert.equal(replay.boundary, 'navigation');
      assert.equal(replay.commandCount, 2);
    }
  }
}

// Exercise timing and invalidation without racing the browser's event loop.
test('late and conflicting evidence stays local to the sample and document', t => {
  const url = start + child.slice(1);
  const doc = { url: start, body: Buffer.from(tag), scripts: new Set([url]),
    scriptHints: { declarations: [child], scripts: [child], preloads: [] } };
  const native = { url: start, deliveries: new Map([[start, doc.body]]), requests: new Map([[start, { received: true }]]) };
  const unknown = { declaration: 'unknown', initiator: 'unknown' };
  let initiator = 'unknown';
  const observer = { trialDocument: () => native, explain: () => initiator };
  const progress = { stage: 'unknown' };
  const records = watchOrigins(t, selected);
  process.emit('trial-origin', url, progress, () => doc, observer);
  initiator = 'parser';
  progress.stage = 'connection';
  progress.sample('connect');
  progress.stage = 'reading';
  progress.sample('pending');
  assert.deepEqual(records, [{ route: { declaration: 'declared', initiator: 'unknown' },
    connect: { declaration: 'declared', initiator: 'parser' } }]);
  const sample = (current = doc) => originEvidence(current, observer, url);
  assert.deepEqual(sample({ ...doc, sealed: true }), unknown);
  assert.deepEqual(sample({ ...doc, body: Buffer.from(tag) }), unknown);
  assert.deepEqual(originEvidence(doc, undefined, url), unknown);
  doc.scriptHints.preloads.push(child);
  assert.equal(sample().declaration, 'ambiguous');
  doc.scriptHints.preloads.pop();
  doc.scriptHints.declarations.push(child + '#alias');
  assert.equal(sample().declaration, 'ambiguous');
  doc.scriptHints.declarations.shift();
  doc.scripts.clear();
  doc.scriptHints.scripts = [child + '#alias'];
  assert.equal(sample().declaration, 'addressSpelling');
  native.requests.get(start).received = false;
  assert.deepEqual(sample(), unknown);
  native.requests.get(start).received = true;
  native.deliveries.set(url, Buffer.alloc(1));
  assert.deepEqual(sample(), unknown);
});
