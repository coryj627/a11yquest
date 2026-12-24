import assert from 'node:assert/strict';
import test from 'node:test';
import { start, simulateDocuments, transport } from '../playwright/document-transport.mjs';
import { extract, replayExtraction, replayResult } from '../playwright/zip.mjs';
import { digest } from './deployed-assets.mjs';
import { trialGuest } from './guest-trial.mjs';
import { deliveryTrial } from './mapped-delivery.mjs';
import { predictions, predictionTrial, watchPredictions } from './predict-mapping.mjs';
import { brief, child, file, fixture, path, registration, row } from './module-fixture.mjs';

const startup = ['/runtime.js', '/table.js', '/caller.js', '/start.js'];
const address = src => digest(new URL(src, start).href);

function build() {
  const scripts = fixture();
  scripts['/runtime.js'].body = scripts['/runtime.js'].body.replace('return new Promise(() => {});',
    'return new Promise(resolve => {script.onload=resolve});');
  scripts['/start.js'] = file('if(innerWidth < 600) insert("/other.js"); else tools.r(41)');
  scripts[child] = file(registration(`73,()=>{
    const a = document.createElement("a");
    a.href = "/article";
    a.textContent = "Field guides";
    if (innerWidth < 1000) a.onclick = e => {e.preventDefault();location.assign("/other")};
    document.querySelector("nav").appendChild(a);
  }`));
  const body = '<!doctype html><title>Atlas</title><body><header><nav></nav></header>' +
    startup.map(src => '<script src="' + src + '"></script>').join('');
  return { body, scripts, article: '<h1>Field guides</h1>' };
}

// The operator builds this before the guest starts. Transport receives
// a different copy and can return different bytes at any address.
function inventory({ body, scripts }) {
  return {
    document: digest(body),
    sources: Object.fromEntries(startup.map(src => [address(src), {
      digest: digest(scripts[src].body), input: ['/table.js', '/caller.js'].includes(src),
    }])),
    inputs: 2,
    children: Object.fromEntries(Object.keys(scripts).filter(src => !startup.includes(src))
      .map(src => [address(src), digest(scripts[src].body)])),
  };
}

test('commit exact choices using the previous scripts alone', () => {
  for (const [key, name, id] of [[52, path, 73], [53, 'static/release/chunks/other.js', 74]]) {
    const p = predictions(start);
    const caller = registration('41,t=>{t.A(' + key + ')}');
    const table = fixture()['/table.js'].body;
    const inputs = [table, caller];
    if (key === 53) inputs.reverse();
    p.observe(Buffer.from(inputs[0]));
    assert.equal(p.snapshot().single, undefined);
    p.observe(Buffer.from(inputs[1]));
    const ready = p.snapshot();
    assert.equal(ready.rows, 2);
    assert.deepEqual(ready.single, { requester: 41, target: start + '_next/' + name, key, id,
      caller: digest(caller), table: digest(table) });
    p.observe(Buffer.from(table));
    assert.equal(p.snapshot().single, undefined);
    assert.ok(Object.isFrozen(ready.single));
  }
});

async function visit(t, buildCopy = build(), vary = () => {}, configure = deliveryTrial) {
  const release = inventory(buildCopy);
  const net = Object.assign(transport(t.mock), structuredClone(buildCopy));
  vary(net, release);
  const create = await trialGuest(t, insert => configure(insert, release));
  let counts;
  const track = (_, trace) => { counts = trace; };
  process.once('trial-assets', track);
  t.after(() => process.off('trial-assets', track));
  const app = create(t);
  const preview = await app('explorepreview', brief);
  assert.deepEqual(net.lookups, []);
  const result = await app('exploreallow', { token: preview.token });
  await assert.rejects(app('exploreallow', { token: preview.token }));
  t.diagnostic(JSON.stringify({ status: result.status, boundary: result.boundary, reason: result.reason,
    rule: result.scriptRule, source: result.scriptSourceRule, requests: net.requests, trace: counts?.forecast }));
  return { app, result, net, trace: counts?.forecast };
}

const sequence = { observed: 2, choices: 1, predicted: 1, lastInput: 2, request: 3, bytes: 4, linked: 5, released: 6, sent: 5 };

test('unsupported, incomplete and conflicting inputs prevent a unique prediction', () => {
  const { scripts } = build();
  for (const extra of [Buffer.alloc(65537), Buffer.from('unrelated();'),
    Buffer.from(registration('51,61,t=>{t.A(53)}')), Buffer.from(registration('75,t=>{t.A(5+47)}')),
    Buffer.from(registration('73,()=>{}')), Buffer.from(registration('52,' + row(path, 73)))]) {
    const p = predictions(start);
    p.observe(Buffer.from(scripts['/caller.js'].body));
    p.observe(extra);
    p.observe(Buffer.from(scripts['/table.js'].body));
    assert.equal(p.snapshot().single, undefined);
  }
});

test('verified module creates the only link, fresh ZIPs repeat all checks', async t => {
  const { app, result, net, trace } = await visit(t);
  assert.equal(result.status, 'complete');
  assert.deepEqual(trace, sequence);
  assert.equal(result.confirmed[0].navigation.area, 'header');
  assert.deepEqual(net.requests, ['/', ...startup, child, '/article']);
  const saved = await app('approve', { token: result.approve });
  let pin;
  for (const mode of ['original', 'fresh', 'changed mapping', 'changed caller', 'changed child', 'wrong heading', 'redirect click', 'private DNS', 'unexpected file']) {
    const archive = await app('export', saved);
    pin ??= archive.sha256;
    assert.equal(archive.sha256, pin);
    const { cwd, contents } = await extract(t, app, archive);
    assert.doesNotMatch(contents.toString(), /guide\.js|t\.A\(52\)|static\/release\/chunks/);
    const files = structuredClone(net.scripts);
    if (mode === 'changed mapping') files['/table.js'].body = files['/table.js'].body.replace('s(73)', 's(74)');
    if (mode === 'changed caller') files['/caller.js'].body = files['/caller.js'].body.replace('t.A(52)', 't.A(53)');
    if (mode === 'changed child') files[child].body += '\n';
    const heading = mode === 'wrong heading' ? '<h1>Other</h1>' : net.article;
    const width = mode === 'unexpected file' ? 500 : mode === 'redirect click' ? 800 : 1280;
    simulateDocuments(cwd, net.body, heading, mode === 'private DNS', {}, files, { width, height: 640 });
    const run = replayExtraction(cwd);
    if (mode === 'original' || mode === 'fresh') {
      const replay = await run;
      assert.equal(replay.unassisted.outcome, 'completed');
      assert.equal(replay.unassisted.confirmed.length, 1);
      assert.deepEqual(replay.forecast, sequence);
      continue;
    }
    await assert.rejects(run, { code: 1, stdout: /^indeterminate / });
    const replay = replayResult(cwd);
    assert.deepEqual(replay.unassisted.confirmed, []);
    t.diagnostic(JSON.stringify({ mode, boundary: replay.boundary, requests: replay.requests,
      reason: replay.unassisted.reason, trace: replay.forecast }));
    if (mode === 'wrong heading' || mode === 'redirect click') {
      assert.deepEqual(replay.forecast, sequence);
      if (mode === 'wrong heading') assert.equal(replay.unassisted.reason, 'outcome');
      else assert.equal(replay.requests, 6);
    } else {
      assert.equal(replay.commandCount, 1);
      assert.equal(replay.forecast.released, undefined);
      assert.equal(replay.forecast.bytes, undefined);
      if (mode === 'changed child') assert.equal(replay.forecast.request, 3);
      else if (mode === 'unexpected file') {
        assert.equal(replay.requests, 5);
        assert.equal(replay.scriptRule, 'address');
      } else assert.equal(replay.forecast.predicted, undefined);
    }
  }
});

test('only one forecast, a separate file pin and matching browser evidence permit delivery', async t => {
  for (const mode of ['ordinary guest', 'no independent pin', 'changed file', 'wrong registration',
    'two candidates', 'computed call', 'wrong requested file', 'unrelated initiator', 'unexpected disposition', 'no module action']) {
    await t.test(mode, async t => {
      const site = build();
      const files = site.scripts;
      if (mode === 'wrong registration') files[child].body = files[child].body.replace('73,', '74,');
      if (mode === 'two candidates') files['/caller.js'] = file(registration('41,t=>{if(innerWidth)t.A(52);else t.A(53)}'));
      if (mode === 'computed call') files['/caller.js'].body = files['/caller.js'].body.replace('52', '50+2');
      if (mode === 'wrong requested file') {
        files['/runtime.js'].body = files['/runtime.js'].body.replace('base + input', 'base + "static/release/chunks/other.js"');
        files['/_next/static/release/chunks/other.js'] = files[child];
      }
      if (mode === 'unrelated initiator') files['/start.js'] = file('insert("' + child + '")');
      if (mode === 'no module action') files[child] = file(registration('73,()=>{}'));
      const { result, trace, net } = await visit(t, site, (net, release) => {
        if (mode === 'changed file') net.scripts[child].body += '\n';
        if (mode === 'unexpected disposition') {
          net.scripts[child].headers['content-disposition'] = 'attachment';
          net.scripts[child].fields['content-disposition'] = ['attachment'];
        }
        if (mode === 'no independent pin') release.children = {};
      }, mode === 'ordinary guest' ? () => {} : deliveryTrial);
      assert.equal(result.status, 'interrupted');
      assert.equal(result.approve, undefined);
      assert.deepEqual(result.confirmed, []);
      assert.equal(net.requests.includes('/article'), false);
      if (mode === 'ordinary guest') {
        assert.equal(result.scriptSourceRule, 'missing');
        return;
      }
      if (mode === 'no module action') {
        assert.deepEqual(trace, sequence);
        return;
      }
      assert.equal(trace.sent, 4);
      assert.equal(trace.released, undefined);
      assert.equal(trace.linked, undefined);
      const read = ['wrong registration', 'changed file', 'unrelated initiator', 'unexpected disposition'].includes(mode);
      assert.deepEqual(net.requests, ['/', ...startup, ...(read ? [child] : [])]);
      if (['wrong registration', 'unrelated initiator'].includes(mode)) assert.equal(trace.bytes, 4);
      else assert.equal(trace.bytes, undefined);
      if (['two candidates', 'computed call'].includes(mode)) {
        assert.equal(trace.predicted, undefined);
        assert.equal(trace.choices, mode === 'two candidates' ? 2 : 0);
      } else assert.equal(trace.predicted, 1);
    });
  }
});

test('passive observer counts an exact candidate without enabling delivery', async t => {
  const finish = watchPredictions(t, start);
  const { result } = await visit(t, build(), undefined, predictionTrial);
  assert.equal(result.scriptSourceRule, 'missing');
  assert.equal(result.approve, undefined);
  assert.deepEqual(finish(), { measured: true, accepted: 2, skipped: 2, ambiguous: false, calls: 1,
    rows: 2, choices: 1, exactFiles: 1, single: false, stage: 'matched', response: true, mapped: 1, requestPredicted: false, linked: 1, predicted: false });
});

test('measure the frozen request separately from a withheld or absent response', async t => {
  for (const mode of ['held connection', 'overlap', 'unverified caller', 'wrong target', 'ambiguous', 'changed ID', 'sibling registration']) {
    await t.test(mode, async t => {
      const site = build();
      const files = site.scripts;
      // A load handler lets the ordinary confirmation cutoff see the
      // outstanding request. No waits or special permissions are added.
      const extra = mode === 'overlap' ? ';insert("/second.js")' : '';
      files['/start.js'] = file('addEventListener("load",()=>{tools.r(41)' + extra + '})');
      if (mode === 'unverified caller') files['/caller.js'].body += '\n//# sourceURL=' + start + 'caller.js';
      if (mode === 'ambiguous') files['/caller.js'] = file(registration('41,t=>{if(innerWidth)t.A(52);else t.A(53)}'));
      const response = mode === 'changed ID' || mode === 'sibling registration';
      if (response) files[child].body = registration('74,()=>{}');
      if (mode === 'sibling registration') {
        files['/caller.js'] = file(registration('41,t=>{if(innerWidth)t.A(52);else t.A(53)}'));
        files['/table.js'] = file(registration('52,' + row(path, 73) + ',53,' + row(path, 74)));
      }
      const other = '/_next/static/release/chunks/other.js';
      if (mode === 'wrong target') {
        files['/runtime.js'].body = files['/runtime.js'].body.replace('base + input', JSON.stringify(other));
        files[other] = files[child];
      }
      const finish = watchPredictions(t, start);
      const { result, net } = await visit(t, site, net => {
        if (mode === 'overlap') {
          net.scripts[child].pending = true;
          net.scripts['/second.js'] = { ...file('void 0'), pending: true };
        } else if (!response) net.connecting = mode === 'wrong target' ? other : child;
      }, predictionTrial);
      assert.equal(result.status, 'interrupted');
      assert.equal(result.approve, undefined);
      assert.deepEqual(result.confirmed, []);
      assert.ok(!net.requests.includes('/article'));
      const report = finish();
      t.diagnostic(JSON.stringify(report));
      if (response) {
        assert.equal(report.exactFiles, mode === 'sibling registration' ? 2 : 1);
        assert.equal(result.scriptSourceRule, 'missing');
        assert.equal(report.response, true);
        assert.equal(report.mapped, 1);
        assert.equal(report.linked, 0);
        return;
      }
      assert.equal(result.scriptRule, 'pending');
      assert.equal(report.pending.length, mode === 'overlap' ? 2 : 1);
      for (const record of report.pending) {
        assert.equal(record.phase, mode === 'overlap' ? 'dispatch' : 'connection');
        assert.equal(record.response, false);
        assert.equal(record.predicted, undefined);
        assert.equal(record.linked, undefined);
      }
      const record = report.pending.find(r => r.mapped) ?? report.pending[0];
      if (mode === 'wrong target') {
        assert.equal(record.exactFiles, 0);
        assert.equal(record.stage, 'path');
      } else if (mode === 'unverified caller') {
        assert.equal(record.stage, 'stack');
        assert.equal(record.mapped, undefined);
      } else {
        assert.equal(report.pending.filter(r => r.mapped === 1).length, 1);
        assert.equal(record.choices, mode === 'ambiguous' ? 2 : 1);
        assert.equal(record.requestPredicted, false);
      }
    });
  }
});

test('late or replaced observations cannot repair a pending request', t => {
  const finish = watchPredictions(t, start);
  process.emit('prediction-page', start);
  const inputs = fixture();
  const doc = { url: start, requests: new Map(), scripts: new Map(), deliveries: new Map() };
  for (const mode of ['late input', 'missing stack', 'repeat stack', 'delivered', 'replaced', 'body already seen']) {
    const target = start + mode;
    doc.requests.set(target, { type: 'Script' });
    const progress = { stage: 'waiting' };
    process.emit('trial-origin', target, progress, undefined,
      { mappingDocument: () => mode === 'replaced' ? { ...doc } : doc });
    if (mode === 'late input') {
      for (const src of ['/caller.js', '/table.js']) process.emit('prediction-input', Buffer.from(inputs[src].body));
    }
    if (mode !== 'missing stack') process.emit('mapping-stack', doc, target, []);
    if (mode === 'repeat stack') process.emit('mapping-stack', doc, target, []);
    if (mode === 'delivered') doc.deliveries.set(target, Buffer.alloc(1));
    if (mode === 'body already seen') process.emit('mapping-body', target, [Buffer.alloc(1)]);
    progress.sample('pending');
    if (mode === 'missing stack') process.emit('mapping-stack', doc, target, []);
  }
  const { pending } = finish();
  assert.equal(pending.length, 6);
  assert.equal(pending[0].choices, 0);
  assert.equal(pending[0].stage, 'stack');
  for (const record of pending.slice(1)) assert.deepEqual(record, { phase: 'waiting', measured: false });
});
