import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { receiptWindow } from './receipt-timing.mjs';

function fixture(t, mode = 'synchronize') {
  const session = new EventEmitter(), context = new EventEmitter();
  const page = Object.assign(new EventEmitter(), { context: () => context });
  const controller = new AbortController();
  const request = { url: () => 'child' };
  const event = { networkId: 'one', resourceType: 'Script', request: { url: 'child' } };
  const observed = { requestId: 'one', type: 'Script' };
  const doc = { requests: new Map([['child', observed]]), deliveries: new Map([['child', {}]]) };
  const record = { request, event, doc, sent: true };
  const network = new Map([['one', record]]);
  const counts = { idResponses: 2, idPauses: 3, scriptResponses: 2, directImports: 1, blockedEvaluation: 2 };
  let current = doc;
  const begin = receiptWindow({ session, current: () => current }, page, controller.signal, counts, mode, () => {});
  page.emit('response', { status: () => 200, headers: () => ({}), request: () => request });
  t.after(() => {
    assert.deepEqual(context.eventNames(), []);
    assert.deepEqual(session.eventNames(), []);
  });
  return {
    counts, session, context, record, network, observed, controller,
    begin: () => begin(network),
    change: () => { current = { ...doc }; },
    report(id = 'one') {
      // Simulate the two preceding observers accepting this receipt.
      observed.received = true;
      network.delete('one');
      counts.idResponses++;
      session.emit('Network.responseReceived', { requestId: id });
    },
  };
}

test('zero or multiple missing responses, unmatched delivery and stale evidence cannot open a wait', t => {
  for (const alter of [
    f => f.network.clear(), f => f.network.set('other', {}),
    f => { f.record.sent = false; },
    f => { f.record.request = { url: () => 'child' }; },
    f => { f.observed.received = true; }, f => { f.observed.requestId = 'other'; },
    f => f.record.doc.deliveries.clear(), f => f.change(), f => f.controller.abort(),
    f => { f.counts.directImports = 0; }, f => { f.counts.blockedEvaluation = 1; },
    f => { f.record.event.resourceType = 'Document'; },
  ]) {
    const f = fixture(t);
    alter(f);
    assert.equal(f.begin(), undefined);
    assert.equal(f.counts.receiptCutoff, undefined);
  }
});

test('only a matching report before the monotonic deadline can resume once', async t => {
  let now = 100;
  t.mock.method(performance, 'now', () => now);
  for (const [mode, elapsed, accepted] of [
    ['measure', 1, false], ['synchronize', 9, true], ['synchronize', 10, false], ['synchronize', 12, false],
  ]) {
    const f = fixture(t, mode);
    const pending = f.begin();
    assert.equal(f.begin(), undefined);
    now += elapsed;
    f.report();
    assert.equal(await pending, accepted);
    assert.equal(f.counts.receiptCutoff, 2);
    assert.equal(f.counts.receiptUs, elapsed * 1000);
    assert.equal(f.counts.receiptTiming, elapsed < 10 ? 'late' : 'expired');
  }
  const f = fixture(t);
  const pending = f.begin();
  f.report();
  now += 10;
  assert.equal(await pending, false);
  assert.equal(f.counts.receiptTiming, 'expired');
});

test('a timer, incomplete observation, other activity or a conflicting report cannot supply proof', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const [act, reason] of [
    [() => t.mock.timers.tick(10), 'unobserved'],
    [f => f.controller.abort(), 'cancelled'],
    [f => f.session.emit('close'), 'closed'],
    [f => f.session.emit('Network.responseReceived', { requestId: 'one' }), 'conflict'],
    [f => f.report('other'), 'conflict'],
    [f => { f.report(); f.report(); }, 'conflict'],
    [f => { f.report(); f.change(); }, 'conflict'],
    [f => { f.report(); f.context.emit('request'); }, 'conflict'],
    [f => f.session.emit('Network.requestWillBeSent'), 'conflict'],
    [f => f.session.emit('Network.loadingFailed'), 'conflict'],
    [f => { f.report(); f.controller.abort(); }, 'cancelled'],
  ]) {
    const f = fixture(t);
    const pending = f.begin();
    act(f);
    assert.equal(await pending, false);
    assert.equal(f.counts.receiptTiming, reason);
    f.report();
    assert.equal(f.counts.receiptTiming, reason);
    assert.equal(f.begin(), undefined);
  }
});
