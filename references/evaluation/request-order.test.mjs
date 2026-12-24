import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { notificationWindow } from './request-order.mjs';

const event = 'Network.requestWillBeSent';
const child = 'child';
const document = { url: 'page', body: Buffer.from('html') };
function fixture(t) {
  const session = new EventEmitter();
  const context = new EventEmitter();
  const controller = new AbortController();
  const doc = {
    url: document.url,
    requests: new Map([['page', { received: true }],
      ['parent', { type: 'Script', reason: 'parser', received: true }]]),
    deliveries: new Map([['page', document.body], ['parent', Buffer.from('js')]]),
    scripts: new Map([['id', { url: 'parent' }]]),
  };
  let current = doc;
  const begin = notificationWindow(session, () => current);
  t.after(() => {
    assert.deepEqual(session.eventNames(), []);
    assert.deepEqual(context.eventNames(), []);
  });
  return {
    doc, session, context, controller,
    replace() { current = { ...doc }; },
    start: (page = document) => begin(page, child, { context: () => context }, controller.signal),
    report(url = child, requestId = 'one') {
      doc.requests.set(child, { requestId: 'one' });
      session.emit(event, { type: 'Script', request: { url }, requestId });
    },
  };
}

test('no wait for existing evidence, a different document or an ambiguous parent', t => {
  for (const change of [
    d => d.requests.set(child, {}), d => d.requests.set('other', {}),
    d => d.deliveries.clear(), d => d.scripts.clear(),
    d => { d.requests.get('parent').reason = 'preload'; },
    d => { d.requests.get('parent').received = false; },
  ]) {
    const f = fixture(t);
    change(f.doc);
    assert.equal(f.start(), undefined);
  }
  const f = fixture(t);
  assert.equal(f.start({ ...document, body: Buffer.from('html') }), undefined);
  assert.equal(f.start({ ...document, sealed: true }), undefined);
  assert.equal(f.start({ ...document, imported: true }), undefined);
});

test('one matching notification only resumes the source check', async t => {
  const f = fixture(t);
  const pending = f.start();
  assert.equal(f.start(), undefined);
  f.report();
  assert.equal(await pending, 'reported');
  f.doc.requests.delete(child);
  assert.equal(f.start(), undefined);
});

test('conflicting, absent or cancelled evidence never resumes the source check', async t => {
  for (const [emit, reason] of [
    [f => f.report('other'), 'conflict'],
    [f => f.report(child, 'different'), 'conflict'],
    [f => f.session.emit(event, { type: 'Script', request: { url: child } }), 'conflict'],
    [f => { f.report(); f.report(); }, 'conflict'],
    [f => { f.report(); f.replace(); }, 'conflict'],
    [f => { f.report(); f.context.emit('request'); }, 'conflict'],
    [f => f.controller.abort(), 'cancelled'],
    [f => f.session.emit('close'), 'cancelled'],
    [() => {}, 'expired'],
  ]) {
    const f = fixture(t);
    const pending = f.start();
    emit(f);
    assert.equal(await pending, reason);
    f.report();
    assert.equal(f.start(), undefined);
  }
});

test('a report at the monotonic deadline loses even before the timer callback', async t => {
  const f = fixture(t);
  let clock = 100;
  t.mock.method(performance, 'now', () => clock);
  const pending = f.start();
  clock += 10;
  f.report();
  assert.equal(await pending, 'expired');
});
