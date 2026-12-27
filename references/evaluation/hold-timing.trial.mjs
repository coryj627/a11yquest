// #301. Run separately with the disconnected launcher and simulated DNS
// and HTTPS. Completion of this comparison never resumes a browser action.
import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { transport } from '../playwright/document-transport.mjs';
import { pairedTrial } from './first-visit.mjs';
import { trialGuest } from './guest-trial.mjs';
import { assertHoldReport, observeHolds } from './hold-timing.mjs';
import { boundLauncher } from './isolated-launch.mjs';
import { brief, child, positionFixture, startup } from './module-fixture.mjs';
import { stopBeforeDynamic, watchPositions } from './pending-pair.mjs';

// Delay only the observer's copy of genuine response pauses. Never
// continue a request or synthesize a positive marker.
function controls(t, fault) {
  let released = false;
  const queued = [];
  function attach(session) {
    const emit = session.emit.bind(session);
    t.mock.method(session, 'emit', (name, event, ...args) => {
      if (name !== 'Fetch.requestPaused' || event.resourceType !== 'Script') return emit(name, event, ...args);
      const path = new URL(event.request.url).pathname;
      if (startup.includes(path) || path === child) return emit(name, event, ...args);
      const deliver = () => {
        if (path.endsWith('group-53.js')) {
          if (fault === 'missing') return;
          if (fault === 'wrong') event = { ...event, networkId: 'other' };
        }
        emit(name, event, ...args);
      };
      if (released) deliver();
      else queued.push(deliver);
      return true;
    });
  }
  if (fault !== 'ordinary') {
    process.once('trial-assets', attach);
    t.after(() => process.off('trial-assets', attach));
  }
  return () => {
    function release() {
      released = true;
      for (const send of queued.reverse()) send();
    }
    if (fault === 'lag') {
      const timer = setTimeout(release, 4);
      t.after(() => clearTimeout(timer));
    } else if (fault !== 'ordinary') setImmediate(release);
  };
}

async function visit(t, mode, fault) {
  const { launch, bind } = boundLauncher(t);
  const original = chromium.launch.bind(chromium);
  let browser, timing;
  t.mock.method(chromium, 'launch', async options => {
    assert.equal(browser, undefined);
    browser = await original({ ...options, ...launch });
    return browser;
  });
  const create = await trialGuest(t, insert => {
    pairedTrial(insert);
    bind(insert);
    stopBeforeDynamic(insert);
    insert('interactive', "  const ids = await nativeResponses(initiators.native, counts, stopped, () => outside('unverified'));",
      "  initiators.native.atCutoff = state => process.emit('trial-holds', state, scripts.pendingTargets(), page, signal);");
  });
  const net = Object.assign(transport(t.mock), positionFixture());
  const app = create(t);
  const plan = await app('explorepreview', brief);
  assert.deepEqual(net.lookups, []);
  const finish = watchPositions(t);
  const release = controls(t, fault);
  function cutoff(state, targets, page, signal) {
    const context = page.context();
    timing = observeHolds(state, targets, context, signal);
    // The guest has already aborted. Only defer these two teardown calls.
    // No time is added to the original observer, host reads or actions.
    if (mode === 'bounded') {
      for (const owner of [context, browser]) {
        const close = owner.close.bind(owner);
        t.mock.method(owner, 'close', async (...args) => {
          try { await timing; } finally { await close(...args); }
        });
      }
    }
    release();
  }
  process.once('trial-holds', cutoff);
  t.after(() => process.off('trial-holds', cutoff));
  const result = await app('exploreallow', { token: plan.token });
  assert.equal(browser.isConnected(), false);
  const report = await timing;
  const snapshot = await finish(browser, 'selective');
  assertHoldReport(report);
  assert.equal(result.reason, 'boundary');
  if (fault === 'ordinary' && result.boundary === 'unverified') {
    assert.equal(result.additionalScript, 'other');
  } else {
    assert.equal(result.boundary, 'scriptChanged');
    assert.equal(result.scriptRule, 'pending');
  }
  assert.equal(result.status, 'interrupted');
  assert.equal(result.boundBrowser, true);
  assert.equal(result.approve, undefined);
  assert.deepEqual(result.confirmed, []);
  assert.equal(result.firstVisit.children, 0);
  assert.deepEqual(net.requests.sort(), ['/', ...startup].sort());
  assert.equal(net.lookups.length, 1 + net.requests.length);
  assert.equal(net.connections.length, net.requests.length);
  assert.equal(result.idResponses, 5);
  assert.equal(result.idPauses, 5 + snapshot.held);
  assert.equal(snapshot.native, 6);
  assert.equal(snapshot.routes, 6);
  assert.deepEqual(report.cutoff, snapshot.checks.map(row => row.held));
  if (fault !== 'ordinary') assert.deepEqual(report.cutoff, [true, false, false, false, false, false]);
  assert(snapshot.positions.complete);
  assert.deepEqual(snapshot.positions.checks.map(row => row.exact), [1, 1, 1, 1, 1, 1]);
  if (mode === 'bounded' && (fault === 'delayed' || fault === 'lag')) {
    assert(['complete', 'expired'].includes(report.outcome));
  }
  if (fault === 'wrong' || fault === 'missing') {
    assert.notEqual(report.outcome, 'complete');
    if (mode === 'bounded') assert.equal(report.outcome, fault === 'wrong' ? 'conflict' : 'expired');
  }
  t.diagnostic(JSON.stringify({ mode, fault, outcome: report.outcome, cutoff: report.cutoff, lateUs: report.lateUs,
    boundary: result.boundary, rule: result.scriptRule, additional: result.additionalScript, held: snapshot.held, routes: snapshot.routes,
    native: snapshot.native, ms: result.browserMs, reads: net.requests.length }));
}

// Alternate the first arm, retaining every attempt. A delayed control
// can miss its deadline under load. Record it rather than trying again.
for (const fault of ['ordinary', 'delayed', 'lag', 'missing', 'wrong']) {
  for (let i = 0; i < (fault === 'ordinary' ? 10 : 4); i++) {
    const modes = ['shutdown', 'bounded'];
    for (const mode of i % 2 ? modes.reverse() : modes) {
      test(mode + ' ' + fault + ' ' + (i + 1), t => visit(t, mode, fault));
    }
  }
}
