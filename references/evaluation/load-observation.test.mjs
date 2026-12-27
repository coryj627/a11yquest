import assert from 'node:assert/strict';
import test from 'node:test';
import { transport } from '../playwright/document-transport.mjs';
import { pairedTrial } from './first-visit.mjs';
import { trialGuest } from './guest-trial.mjs';
import { observeLoad, watchLoad } from './load-observation.mjs';
import { brief, child, denseRegistration, file, positionFixture, registration, startup } from './module-fixture.mjs';
import { watchSix } from './pending-pair.mjs';

async function observe(t, site, delayed = false) {
  const create = await trialGuest(t, insert => {
    pairedTrial(insert);
    observeLoad(insert);
  });
  const net = Object.assign(transport(t.mock), site);
  const app = create(t);
  const { token } = await app('explorepreview', brief);
  assert.deepEqual(net.lookups, []);
  if (delayed) {
    // Withhold the preload receipt until just after the first dynamic
    // request. No change to the browser or its intercepted responses.
    function delay(session) {
      let receipt;
      const emit = session.emit.bind(session);
      t.mock.method(session, 'emit', (name, event, ...rest) => {
        if (name === 'Network.responseReceived' && event.response.url.endsWith('/start.js')) {
          receipt = () => emit(name, event, ...rest);
          return true;
        }
        const result = emit(name, event, ...rest);
        if (name === 'Network.requestWillBeSent' && event.initiator.type === 'script' && receipt) {
          receipt();
          receipt = undefined;
        }
        return result;
      });
    }
    process.once('trial-assets', delay);
    t.after(() => process.off('trial-assets', delay));
  }
  const finish = watchLoad(t), frozen = watchSix(t);
  const visit = await app('exploreallow', { token });
  const load = finish(), pending = frozen();
  assert.equal(finish(), undefined);
  assert.equal(visit.status, 'interrupted');
  assert.equal(visit.approve, undefined);
  assert.deepEqual(visit.confirmed, []);
  assert.equal(visit.firstVisit.children, 0);
  assert.deepEqual(net.requests.sort(), ['/', ...startup].sort());
  assert.equal(net.lookups.length, net.requests.length + 1);
  assert.equal(net.connections.length, net.requests.length);
  assert.doesNotMatch(JSON.stringify(load), /https:|\.js|requestId|scriptId|sha256|[a-f\d]{32}/);
  if (load.checks) {
    assert.equal(load.common, true);
    assert.equal(pending.native, 6);
    assert.deepEqual(load.checks.map(c => c.held), pending.checks.map(c => c.held));
    assert.equal(visit.additionalScript, 'other');
    assert.equal(visit.candidateCount, 2);
  }
  return load;
}

test('verify six calls at request time while the paired guest still stops on the second hold', async t => {
  const site = positionFixture();
  site.scripts['/start.js'] = file(denseRegistration(4000));
  const { checks, worker } = await observe(t, site);
  assert.equal(worker.parsed, 1);
  assert(checks.every(c => c.inventory.tags === 4 && c.inventory.confirmed === 4 &&
    c.inventory.accepted === 3 && c.inventory.skipped === 1 && !c.inventory.stop));
  assert(checks.every(c => c.stage === 'mapped' && c.exact === 1));
  assert.deepEqual(checks.map(c => c.stages.length), [1, 2, 2, 2, 2, 2]);
});

test('a computed caller cannot borrow a different position for the same file', async t => {
  const site = positionFixture();
  site.scripts['/caller.js'].body = site.scripts['/caller.js'].body.replace('t.A(53)', 't.A(50+3)');
  const { checks } = await observe(t, site);
  assert.equal(checks[1].stages.length, 1);
  assert.equal(checks[1].exact, 0);
  assert(checks.filter(c => c.exact === 1).length === 5);
});

test('a competing owner in a large registration invalidates every request', async t => {
  const site = positionFixture();
  site.scripts['/start.js'] = file(registration('58,()=>{}').padEnd(65537));
  const { checks } = await observe(t, site);
  assert(checks.every(c => c.stage === 'ownership'));
});

test('reject a reused module ID even if every requested address has a prediction', async t => {
  const { checks } = await observe(t, positionFixture(74));
  assert(checks.every(c => c.stage === 'reuse'));
});

test('a delayed receipt cannot complete the inventory of an earlier request', async t => {
  const { checks } = await observe(t, positionFixture(), true);
  assert.equal(checks[0].inventory.confirmed, 3);
  assert.equal(checks[0].stage, 'startup');
  assert(checks.slice(1).every(c => c.inventory.confirmed === 4 && c.stage === 'mapped'));
});

test('refuse an oversized startup file before handing it to Chromium', async t => {
  const site = positionFixture();
  site.scripts['/start.js'].body = site.scripts['/start.js'].body.padEnd(262145);
  const { observed, worker } = await observe(t, site);
  assert.equal(observed, 0);
  assert.equal(worker.stop, 'file');
  assert.equal(worker.parsed, 0);
});

test('a verified startup response can still be in the worker at the first dynamic hold', async t => {
  const site = positionFixture();
  site.body += '<script async src="/later.js"></script>';
  site.scripts['/later.js'] = file(registration('60,()=>{}').padEnd(65537));
  site.scripts['/start.js'] = file(registration('42,()=>{}'));
  site.scripts['/runtime.js'].body = site.scripts['/runtime.js'].body.replace('"load"', '"DOMContentLoaded"');
  site.scripts['/caller.js'] = file(registration('41,t=>{if(innerWidth<100)t.A(58);else t.A(52)}'));
  const create = await trialGuest(t, insert => {
    pairedTrial(insert);
    observeLoad(insert);
  });
  const net = Object.assign(transport(t.mock), site);
  const app = create(t);
  const { token } = await app('explorepreview', brief);
  const finish = watchLoad(t), frozen = watchSix(t);
  const started = Promise.withResolvers(), held = Promise.withResolvers();
  // Order the fixture's last blocking script and the worker's completion.
  // The browser still produces the real request, denial and native hold.
  net.schedule = (path, send) => path === '/start.js' ? started.promise.then(send) : send();
  function overlap(worker) {
    const terminate = worker.terminate.bind(worker);
    t.mock.method(worker, 'terminate', async () => {
      const code = await terminate();
      await held.promise;
      return code;
    });
    started.resolve();
  }
  function attach(session) {
    session.on('Fetch.requestPaused', event => {
      if (event.request.url.endsWith(child)) held.resolve();
    });
    session.once('close', held.resolve);
  }
  process.once('worker', overlap);
  process.once('trial-assets', attach);
  t.after(() => process.off('worker', overlap));
  t.after(() => process.off('trial-assets', attach));
  const visit = await app('exploreallow', { token });
  const load = finish(), pending = frozen();
  assert.equal(visit.status, 'interrupted');
  assert.equal(visit.approve, undefined);
  assert.deepEqual(visit.confirmed, []);
  assert.deepEqual(net.requests.sort(), ['/', ...startup, '/later.js'].sort());
  assert.equal(net.lookups.length, 7);
  assert.equal(net.connections.length, 6);
  assert.equal(visit.inlineScripts, 5);
  assert.equal(visit.firstVisit.declared, 4);
  assert.equal(visit.firstVisit.children, 0);
  assert.equal(visit.idResponses, 5);
  assert.equal(visit.idPauses, 7);
  assert.equal(load.worker.parsed, 1);
  assert.equal(load.observed, 1);
  assert.equal(load.checks[0].held, true);
  assert.equal(load.checks[0].inventory.tags, 5);
  assert.equal(load.checks[0].inventory.confirmed, 4);
  assert.equal(load.checks[0].stage, 'startup');
  assert.deepEqual(pending.checks.map(c => [c.initiator, c.declaration]),
    [['parser', 'consumed'], ['externalScript', 'missing']]);
});
