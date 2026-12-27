// Run separately. Every arm gets a fresh disconnected browser and only
// the host's simulated transport. Neither arm can read a dynamic script.
import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { transport } from '../playwright/document-transport.mjs';
import { trialGuest } from './guest-trial.mjs';
import { boundLauncher } from './isolated-launch.mjs';
import { watchLoad } from './load-observation.mjs';
import { brief, child, denseRegistration, file, registration, workerSizes } from './module-fixture.mjs';
import { watchSix } from './pending-pair.mjs';
import { declared, overlapSite, overlapWorker } from './startup-overlap.mjs';
import { startupTrial, watchSynchronized } from './startup-sync.mjs';

// Match the earlier tag count and input sizes with generated modules only.
function fullInventory(site, expected) {
  const sizes = [...workerSizes].sort((a, b) => a - b);
  site.scripts['/later.js'].body = denseRegistration(4000).padEnd(sizes.pop());
  let tags = '';
  for (let i = 0; i < 30; i++) {
    const name = '/part-' + i + '.js';
    expected.push(name);
    const body = registration((100 + i) + ',()=>{}');
    site.scripts[name] = file(body.padEnd(sizes[i] ?? body.length));
    tags += '<script src="' + name + '"></script>';
  }
  site.body = site.body.replace('<script src="/start.js">', tags + '<script src="/start.js">');
}

function control(t, net, scenario) {
  const later = net.scripts['/later.js'];
  if (scenario === 'conflict') later.body = registration('58,()=>{}').padEnd(65537);
  if (scenario === 'new') {
    const runtime = net.scripts['/runtime.js'];
    runtime.body = runtime.body.replace('()=>tools.r(41)', '()=>{tools.r(41);insert("/new.js")}');
  }
  if (scenario === 'unadmitted') {
    later.pending = true;
    return;
  }
  if (scenario === 'receipt' || scenario === 'missing' || scenario === 'unbound') {
    // Change only the timing of the observer's copy of a real receipt.
    later.body = later.body.trimEnd();
    net.body = net.body.replace('async src=', 'defer src=');
    function attach(session) {
      const emit = session.emit.bind(session);
      let held;
      t.mock.method(session, 'emit', (name, value, ...args) => {
        if (scenario === 'unbound' && name === 'Fetch.requestPaused' && value.request.url.endsWith(child)) return true;
        if (name === 'Network.responseReceived' && value.response.url.endsWith('/later.js')) {
          held = () => emit(name, value, ...args);
          return true;
        }
        const result = emit(name, value, ...args);
        if ((scenario === 'receipt' && name === 'Fetch.requestPaused' && value.request.url.endsWith(child)) ||
            (scenario === 'unbound' && name === 'Network.requestWillBeSent' && value.request.url.endsWith(child))) {
          setImmediate(held);
        }
        return result;
      });
    }
    process.once('trial-assets', attach);
    t.after(() => process.off('trial-assets', attach));
    return;
  }
  overlapWorker(t, net, scenario === 'large' ? 6 : 0);
  if (!['bytes', 'copy', 'identity', 'cancelled', 'context', 'document'].includes(scenario)) return;
  // Tamper only inside the disposable fixture, after admission. A refusal
  // must happen before Chromium can receive the last startup script.
  function change(measurement, start, observer) {
    const handoff = measurement.handoff;
    measurement.handoff = (kind, url, bytes) => {
      if (url.endsWith('/later.js')) {
        const doc = observer.native.current();
        if (scenario === 'bytes') bytes[0] ^= 1;
        if (scenario === 'copy') bytes = Buffer.from(bytes);
        if (scenario === 'identity') doc.requests.get(url).requestId += '-changed';
        if (scenario === 'document') observer.clear();
        if (scenario === 'context') doc.loader += '-changed';
        if (scenario === 'cancelled') measurement.stop();
      }
      return handoff(kind, url, bytes);
    };
  }
  process.once('trial-load', change);
  t.after(() => process.off('trial-load', change));
}

async function visit(t, mode, scenario, outcome) {
  const { launch, bind } = boundLauncher(t);
  const original = chromium.launch.bind(chromium);
  let browser;
  t.mock.method(chromium, 'launch', async options => {
    assert.equal(browser, undefined);
    browser = await original({ ...options, ...launch });
    return browser;
  });
  const bounded = mode === 'bounded';
  const create = await trialGuest(t, insert => {
    startupTrial(insert, bounded);
    bind(insert);
  });
  const site = overlapSite(scenario === 'large'), expected = [...declared];
  if (scenario === 'large') fullInventory(site, expected);
  const net = Object.assign(transport(t.mock), site);
  const app = create(t);
  const { token } = await app('explorepreview', brief);
  assert.deepEqual(net.lookups, []);
  const finish = bounded ? watchSynchronized(t) : watchLoad(t);
  const frozen = watchSix(t);
  control(t, net, scenario);
  const result = await app('exploreallow', { token });
  assert.equal(browser.isConnected(), false);
  const load = finish(), pending = frozen();
  const { sync } = load;
  t.diagnostic(JSON.stringify({ mode, scenario, ms: result.browserMs, reads: net.requests.length,
    receipts: result.idResponses, reason: result.boundary, worker: load.worker, sync,
    observed: load.observed, initial: sync?.initial.stage ?? load.checks?.[0].stage }));
  assert.equal(result.status, 'interrupted');
  assert.equal(result.approve, undefined);
  assert.equal(result.boundBrowser, true);
  assert.deepEqual(result.confirmed, []);
  assert.equal(result.firstVisit.children, 0);
  assert.deepEqual(net.requests.sort(), ['/', ...expected].sort());
  assert.equal(net.lookups.length, 1 + net.requests.length);
  assert.equal(net.connections.length, net.requests.length);
  assert.doesNotMatch(JSON.stringify(load), /https:|\.js|requestId|scriptId|sha256|[a-f\d]{32}/);
  const tags = expected.length;
  const initial = bounded ? sync.initial : load.checks[0];
  assert.equal(initial.stage, 'startup');
  assert(Number.isSafeInteger(initial.us));
  assert.equal(initial.exact, undefined);
  assert.equal(initial.inventory.tags, tags);
  assert.equal(initial.inventory.confirmed, tags - 1);
  if (scenario === 'large') {
    assert.equal(load.worker.parsed, 7);
    assert.equal(load.worker.bytes, 1124818);
    assert.equal(initial.inventory.calls, 16);
    assert.equal(initial.inventory.candidates, 12);
    assert.equal(initial.inventory.addresses, 7);
  }
  if (!bounded) {
    assert.equal(sync, undefined);
    assert.equal(initial.held, true);
    assert.equal(result.idResponses, tags);
    assert.equal(pending.held, 2);
    return;
  }
  if (scenario === 'unbound') {
    assert.equal(sync.bound, false);
    assert.equal(result.idResponses, tags + 1);
    assert.equal(result.idPauses, tags + 1);
    if (sync.outcome === 'cancelled') assert.equal(result.idStop, 'timeout');
    else assert.equal(sync.outcome, outcome);
    assert.equal(sync.exact, undefined);
    return;
  }
  assert.equal(sync.outcome, outcome);
  if (scenario === 'document') assert.equal(load.stop, 'document');
  if (scenario === 'new' || scenario === 'unadmitted') {
    assert.equal(sync.admitted, scenario === 'unadmitted' ? tags - 1 : tags);
    assert.equal(sync.exact, undefined);
    return;
  }
  assert.equal(load.observed, 1);
  assert.equal(sync.bound, true);
  assert.equal(result.idPauses, tags + 2);
  assert.equal(sync.admitted, tags);
  assert.equal(sync.outstanding, 1);
  if (outcome !== 'verified' && scenario !== 'conflict') {
    assert.equal(sync.inventory, undefined);
    assert.equal(result.idResponses, tags);
    assert.equal(result.firstVisit.declared, scenario === 'missing' ? tags : tags - 1);
    return;
  }
  assert.equal(result.idResponses, tags + 1);
  assert.equal(pending.held, 1);
  assert.equal(sync.inventory.confirmed, tags);
  if (scenario === 'conflict') assert.equal(sync.exact, undefined);
  else {
    assert.equal(sync.inventory.accepted, tags - 1);
    assert.equal(sync.inventory.skipped, 1);
    assert.equal(sync.exact, 1);
    assert(sync.us <= 250000);
  }
}

for (const scenario of ['worker', 'large']) {
  for (let i = 0; i < 5; i++) {
    const arms = ['original', 'bounded'];
    for (const mode of i % 2 ? arms.reverse() : arms) {
      test(mode + ' ' + scenario + ' ' + (i + 1), t => visit(t, mode, scenario, 'verified'));
    }
  }
}
for (const [scenario, outcome] of [
  ['receipt', 'verified'], ['conflict', 'ownership'], ['new', 'newRequest'], ['unadmitted', 'unadmitted'],
  ['bytes', 'changed'], ['copy', 'changed'], ['identity', 'changed'], ['context', 'changed'],
  ['document', 'changed'], ['cancelled', 'cancelled'], ['missing', 'expired'], ['unbound', 'expired'],
]) test(scenario, t => visit(t, 'bounded', scenario, outcome));
