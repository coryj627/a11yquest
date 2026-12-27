// #311. Explicit offline series. Every extraction installs independently.
// The harness can delay a worker and observe the native response. It
// supplies neither the guest's decision nor a prior registration.
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { appendFileSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { simulateDocuments, start, transport } from '../playwright/document-transport.mjs';
import { extract, replayExtraction, replayResult } from '../playwright/zip.mjs';
import { digest } from './deployed-assets.mjs';
import { trialGuest } from './guest-trial.mjs';
import { singleGuest } from './isolated-launch.mjs';
import { brief, child, registration } from './module-fixture.mjs';
import { declared, fullInventory, overlapSite, overlapWorker } from './startup-overlap.mjs';
import { synchronize } from './startup-sync.mjs';
import { syncDelivery } from './sync-delivery.mjs';

const key = path => digest(new URL(path, start).href);

// Advance the clock during the final identity check without sleeping.
for (const ms of [249, 250, 251]) {
  test('terminal startup decision at ' + ms + ' ms', t => {
    let now = 0, evaluated = false, resumed = false, stopped = false;
    t.mock.method(performance, 'now', () => now);
    const target = 'child', choice = { target, id: 73 };
    const set = { choices: [choice] };
    const request = { requestId: 'one', held: true, stack: {}, before: set };
    const doc = { requests: new Map([[target, request]]), deliveries: new Map() };
    const page = { scripts: new Set(), usedScripts: new Set() };
    const observer = { explain: () => 'externalScript', native: {
      session: new EventEmitter(),
      current() {
        if (evaluated) now = ms;
        return doc;
      },
    } };
    const measurement = { stop() { stopped = true; } };
    const sync = synchronize(measurement, new AbortController().signal, () => {
      evaluated = true;
      return { result: { stage: 'mapped' }, selected: choice };
    }, () => { resumed = true; });
    sync.begin({ doc, page, observer, target, request, set, styles: { trialDocument: () => page } },
      { inventory: { tags: 0 } }, 0);
    measurement.held(target, choice);
    const report = sync.finish();
    assert.equal(report.us, ms * 1000);
    assert.equal(report.outcome, ms < 250 ? 'verified' : 'expired');
    assert.equal(resumed, ms < 250);
    assert.equal(stopped, ms >= 250);
  });
}

function observe(t, net) {
  function attach(session, counts) {
    const events = counts.sequence = [];
    // At the native request the only eligible next lookup belongs to
    // this file. Stop recording at dispatch, before the eventual click.
    session.on('Network.requestWillBeSent', event => {
      if (event.request.url.endsWith(child)) {
        net.onLookup = () => events.push('lookup-' + counts.sync?.outcome);
      }
    });
    net.onRequest = () => {
      if (net.requests.at(-1) !== child) return;
      net.onLookup = undefined;
      events.push('read-' + counts.sync?.outcome);
    };
    session.on('trial-delivery', (_, url) => {
      if (url.endsWith(child)) events.push('send-' + counts.moduleStage);
    });
    session.on('Network.responseReceived', ({ response }) => {
      if (response.url.endsWith(child)) events.push('receipt');
    });
    session.on('Debugger.scriptParsed', script => {
      if (script.url.endsWith(child)) events.push('parsed');
    });
  }
  process.once('trial-assets', attach);
  t.after(() => process.off('trial-assets', attach));
}

function report(t, label, r) {
  t.diagnostic(JSON.stringify({ label, status: r.status ?? r.unassisted?.outcome,
    reason: r.reason ?? r.unassisted?.reason, boundary: r.boundary, stage: r.moduleStage,
    rule: r.scriptRule, received: r.idResponses, children: r.firstVisit?.children,
    worker: r.inventory, sync: r.sync, events: r.sequence, ms: r.browserMs ?? r.elapsedMs }));
  assert.equal(r.boundBrowser, true);
  assert.doesNotMatch(JSON.stringify(r.sync), /https:|\.js|requestId|scriptId|sha256|[a-f\d]{32}/);
}

async function explore(t, change, delay, mismatch = false) {
  const { launch, bind, assertClosed } = singleGuest(t, chromium);
  const create = await trialGuest(t, insert => {
    syncDelivery(insert);
    // Keep both real predictions and the stack intact. Substitute only
    // the copy crossing from the held route to the startup comparison.
    if (mismatch) insert('interactive', '    measurement.held(url, selected);',
      '    measurement.held(url, { ...selected, id: selected.id + 1 });', '');
    bind(insert);
  });
  const app = create(t), site = overlapSite(true), expected = [...declared];
  fullInventory(site, expected);
  site.article = '<style>@media(width:940px){h1{display:none}}</style>' + site.article;
  change?.(site);
  const net = Object.assign(transport(t.mock), structuredClone(site));
  const { token } = await app('explorepreview', brief);
  assert.deepEqual(net.lookups, []);
  // An unfinished host response never reaches the parser. Waiting on
  // that worker would also prevent the fixture from starting the call.
  if (!net.scripts['/later.js'].pending) overlapWorker(t, net, 6, delay);
  observe(t, net);
  const result = await app('exploreallow', { token });
  report(t, t.name, result);
  assertClosed();
  assert.equal(net.lookups.length, 1 + net.requests.length);
  assert.equal(net.connections.length, net.requests.length);
  await assert.rejects(app('exploreallow', { token }));
  return { app, launch, result, site, expected, net };
}

function complete(r, expected) {
  if (r.unassisted) assert.equal(r.unassisted.outcome, 'completed');
  else assert.equal(r.status, 'complete');
  assert.equal((r.unassisted ?? r).confirmed.length, 1);
  assert.equal(r.blockedRequests, 0);
  assert.equal(r.firstVisit.children, 1);
  assert.equal(r.preloadReceived, true);
  assert.equal(r.idPauses, 38);
  assert.equal(r.idResponses, 38);
  assert.deepEqual(r.handoffs.toSorted(), ['/', ...expected, child, '/article'].map(key).sort());
  assert.deepEqual(r.sequence, ['lookup-verified', 'read-verified', 'send-registered', 'receipt', 'parsed']);
  const { sync } = r;
  assert.equal(sync.initial.stage, 'startup');
  assert.equal(sync.initial.inventory.confirmed, 34);
  assert.equal(sync.admitted, 35);
  assert.equal(sync.outstanding, 1);
  assert.equal(sync.initial.inventory.handed, 34);
  assert.equal(sync.bound, true);
  assert.equal(sync.inventory.confirmed, 35);
  assert.equal(sync.inventory.accepted, 34);
  assert.equal(sync.inventory.candidates, 12);
  assert.equal(sync.inventory.calls, 16);
  assert.equal(sync.exact, 1);
  assert.equal(sync.outcome, 'verified');
  assert.ok(sync.us > 0 && sync.us <= 250000);
  assert.equal(r.inventory.parsed, 7);
  assert.equal(r.inventory.bytes, 1124818);
}

async function record(t) {
  const { app, launch, result, site, expected, net } = await explore(t);
  complete(result, expected);
  assert.deepEqual(net.requests.toSorted(), ['/', ...expected, child, '/article'].sort());
  const [action] = result.confirmed;
  assert.equal(action.input, 'click');
  assert.equal(action.navigation.area, 'header');
  assert.equal(action.url, start + 'article');
  assert.equal(action.shows.name, 'Field guides');
  const saved = await app('approve', { token: result.approve });
  let archive;
  return async (label, { change, width = 1280, delay = 0 } = {}) => {
    const preview = await app('export', saved);
    archive ??= preview.sha256;
    assert.equal(preview.sha256, archive);
    const { cwd, contents } = await extract(t, app, preview);
    assert.doesNotMatch(contents.toString(), /part-\d+\.js|nested\.json|A11YQUEST_TEST_SECCOMP/);
    const { plan } = JSON.parse(readFileSync(join(cwd, 'replay.json')));
    assert.equal(plan.scripts.length, 2);
    assert.equal(Object.keys(plan.scripts[1]).length, 1);
    assert.equal(Object.keys(plan.scripts[0]).length, 37);
    for (const path of [...expected, child]) assert.match(plan.scripts[0][key(path)], /^inline:[a-f0-9]{64}$/);
    const copy = structuredClone(site);
    change?.(copy);
    simulateDocuments(cwd, copy.body, copy.article, false, {}, copy.scripts);
    const config = join(cwd, 'playwright.config.mjs');
    appendFileSync(config, [
      '', 'const child = ' + JSON.stringify(child) + ';',
      "const t = { mock, after: fn => process.once('exit', fn) };",
      '(' + overlapWorker + ')(t, state, 6, ' + delay + ');',
      '(' + observe + ')(t, state);',
    ].join('\n'));
    renameSync(config, join(cwd, 'fixture.mjs'));
    const use = { viewport: { width, height: 720 },
      launchOptions: { executablePath: launch.executablePath, chromiumSandbox: true } };
    writeFileSync(config, "import './fixture.mjs';\nexport default " + JSON.stringify({ use }));
    const run = replayExtraction(cwd);
    if (change || width !== 1280 || delay) {
      await assert.rejects(run, { code: 1, stdout: /^indeterminate / });
      const replay = replayResult(cwd);
      report(t, label, replay);
      assert.deepEqual(replay.unassisted.confirmed, []);
      return replay;
    }
    const replay = await run.catch(error => {
      report(t, label, replayResult(cwd));
      throw error;
    });
    report(t, label, replay);
    complete(replay, expected);
  };
}

test('one dynamic file with a held startup receipt and fresh ZIP', async t => {
  const replay = await record(t);
  await replay('fresh');
  for (const [label, path, change] of [
    ['markup', '/', s => { s.body += ' '; }],
    ['caller', '/caller.js', s => { s.scripts['/caller.js'].body += ' '; }],
    ['outstanding input', '/later.js', s => { s.scripts['/later.js'].body += ' '; }],
    ['changed module', child, s => { s.scripts[child].body += ' '; }],
    ['changed registration', child, wrongId],
    ...[['content-type', 'Text/JavaScript'], ['content-disposition', 'INLINE']].map(([header, value]) =>
      [header, child, s => {
        const file = s.scripts[child];
        file.headers[header] = value;
        file.fields[header] = [value];
      }]),
  ]) {
    const r = await replay(label, { change });
    assert.equal(r.firstVisit.children, 0);
    assert(!r.handoffs.includes(key(path)));
    assert(!r.handoffs.includes(key('/article')));
    assert.deepEqual(r.sequence, path === child ? ['lookup-verified', 'read-verified'] : []);
    if (change === wrongId) assert.equal(r.moduleStage, 'registration');
    else {
      assert.equal(r.scriptRule, 'response');
      if (path === child) assert.equal(r.moduleStage, 'registered');
    }
  }
  // Matching hashes alone cannot compensate for missing current evidence.
  const late = await replay('same files after deadline', { delay: 300 });
  assert.equal(late.sync.outcome, 'expired');
  assert.equal(late.firstVisit.children, 0);
  assert.deepEqual(late.sequence, []);
  const other = await replay('changed click', { width: 640 });
  assert.equal(other.boundary, 'navigation');
  assert.equal(other.firstVisit.children, 1);
  assert(!other.handoffs.includes(key('/other')));
  const hidden = await replay('hidden result', { width: 940 });
  assert.equal(hidden.unassisted.reason, 'outcome');
  assert(hidden.handoffs.includes(key('/article')));
  await replay('unchanged after refusals');
});

test('a verified child cannot grant another request', async t => {
  const { result, expected, net } = await explore(t, site => {
    site.scripts[child].body = registration('73,()=>{insert("/new.js")}');
  });
  assert.equal(result.status, 'interrupted');
  assert.equal(result.approve, undefined);
  assert.deepEqual(result.confirmed, []);
  assert.equal(result.additionalScript, 'other');
  assert.equal(result.firstVisit.children, 1);
  assert.deepEqual(result.sequence, ['lookup-verified', 'read-verified', 'send-registered', 'receipt', 'parsed']);
  assert.deepEqual(net.requests.toSorted(), ['/', ...expected, child].sort());
});

function wrongId(site) {
  site.scripts[child].body = registration('74,()=>{}');
}

for (const [label, outcome, change, delay] of [
  ['wrong module', 'verified', wrongId],
  ['additional registration', 'verified', s => { s.scripts[child].body = registration('73,()=>{},74,()=>{}'); }],
  ['altered prediction', 'prediction'],
  ['competing startup owner', 'ownership', s => {
    s.scripts['/later.js'].body = registration('58,()=>{}').padEnd(65537);
  }],
  ['unadmitted response', 'unadmitted', s => { s.scripts['/later.js'].pending = true; }],
  ['additional request', 'newRequest', s => {
    const file = s.scripts['/runtime.js'];
    file.body = file.body.replace('()=>tools.r(41)', '()=>{tools.r(41);insert("/new.js")}');
  }],
  ['expired startup', 'expired', undefined, 300],
]) {
  test(label + ' stops before release', async t => {
    const { result, expected, net } = await explore(t, change, delay, outcome === 'prediction');
    assert.equal(result.status, 'interrupted');
    assert.equal(result.approve, undefined);
    assert.deepEqual(result.confirmed, []);
    assert.equal(result.sync.initial.inventory.confirmed, 34);
    assert.equal(result.sync.outcome, outcome);
    assert.equal(result.firstVisit.children, 0);
    assert(!result.handoffs.includes(key(child)));
    if (outcome === 'verified') {
      assert.equal(result.moduleStage, 'registration');
      assert.deepEqual(result.sequence, ['lookup-verified', 'read-verified']);
      expected.push(child);
    } else assert.deepEqual(result.sequence, []);
    assert.deepEqual(net.requests.toSorted(), ['/', ...expected].sort());
  });
}
