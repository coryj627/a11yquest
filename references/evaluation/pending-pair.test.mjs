import assert from 'node:assert/strict';
import test from 'node:test';
import { transport } from '../playwright/document-transport.mjs';
import { pairedTrial } from './first-visit.mjs';
import { trialGuest } from './guest-trial.mjs';
import { brief, file, preloadBuild, registration, second, startup } from './module-fixture.mjs';
import { stopBeforeDynamic, watchPair } from './pending-pair.mjs';

for (const [name, calls, expected, withhold] of [
  ['one selected file', 'if(innerWidth>=1000)t.A(52);else t.A(53)', ['mapped']],
  ['two distinct files', 't.A(52);t.A(53)', ['mapped', 'mapped']],
  ['second marker missing', 't.A(52);t.A(53)', ['mapped', 'mapped'], true],
  ['second caller computed', 't.A(52);if(innerWidth<100)t.A(53);else t.A(50+3)', ['mapped', 'requester']],
  ['unpredicted second file', 't.A(52);if(innerWidth<100)t.A(53);else insert("/other.js")', ['mapped', 'address']],
]) {
  test('pending routes without a dynamic read, ' + name, async t => {
    const create = await trialGuest(t, insert => {
      pairedTrial(insert);
      stopBeforeDynamic(insert);
      if (withhold) {
        // Lose the second marker before the native observer can match it.
        insert('interactive', '    const fields = event.responseHeaders?.filter(h => h.name.toLowerCase() === marker);',
          '    if (event.request.url.endsWith(' + JSON.stringify(second) + ')) return;');
      }
    });
    const site = preloadBuild();
    site.scripts['/caller.js'] = file(registration('41,t=>{' + calls + '}'));
    site.scripts['/start.js'] = file('addEventListener("load",()=>tools.r(41))');
    const net = Object.assign(transport(t.mock), site);
    const app = create(t);
    const plan = await app('explorepreview', brief);
    const finish = watchPair(t);
    const visit = await app('exploreallow', { token: plan.token });
    const result = finish();
    t.diagnostic(JSON.stringify({ result, reason: visit.reason, boundary: visit.boundary }));
    assert.equal(visit.status, 'interrupted');
    assert.equal(visit.reason, 'boundary');
    assert.equal(visit.approve, undefined);
    assert.equal(visit.confirmed.length, 0);
    assert.deepEqual(net.requests.sort(), ['/', ...startup].sort());
    assert.equal(net.lookups.length, 1 + net.requests.length);
    assert.equal(result.distinct, result.routes);
    assert.equal(result.native, expected.length);
    assert.equal(result.candidates, 2);
    assert.deepEqual(result.checks.map(c => c.stage).sort(), expected.sort());
    assert.ok(result.held <= result.routes);
    if (withhold) {
      assert.equal(result.routes, 2);
      assert.equal(result.checks[1].held, false);
      assert.ok(result.held <= 1);
    }
    assert.equal(result.held, result.checks.filter(c => c.held).length);
    assert.doesNotMatch(JSON.stringify(result), /https:|\.js|requestId|scriptId|caller|sha256/);
  });
}

test('a lost document or later hold cannot fill in missing evidence', t => {
  const target = brief.url + 'missing.js';
  const finish = watchPair(t);
  process.emit('pending-pair', brief.url, [target, target], undefined);
  assert.deepEqual(finish(), { routes: 2, distinct: 1 });
  const request = { type: 'Script' };
  const capture = watchPair(t);
  const requests = new Map([[brief.url, { received: true }], [target, request]]);
  process.emit('pending-pair', brief.url, [target], { url: brief.url, requests, deliveries: new Map() });
  request.held = true;
  assert.deepEqual(capture(), { routes: 1, distinct: 1, native: 1, held: 0 });
  assert.equal(capture(), undefined);
});

test('six pending requests retain totals without selecting a pair', t => {
  const targets = Array.from({ length: 6 }, (_, i) => brief.url + i + '.js');
  const requests = new Map([[brief.url, { received: true }]]);
  const before = { get choices() { assert.fail('outside the comparison limit'); } };
  for (const target of targets) requests.set(target, { type: 'Script', held: target === targets[0], before });
  requests.set(brief.url + 'received.js', { type: 'Script', received: true });
  requests.set(brief.url + 'style.css', { type: 'Stylesheet' });
  const finish = watchPair(t);
  process.emit('pending-pair', brief.url, targets, { url: brief.url, requests, deliveries: new Map() });
  assert.deepEqual(finish(), { routes: 6, distinct: 6, native: 6, held: 1 });
});
