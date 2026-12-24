import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { nativeResponses } from './native-responses.mjs';

async function observer(stylesheets = false) {
  const session = new EventEmitter();
  const controller = new AbortController();
  const sent = [], counts = {};
  let doc = { frame: 'main', requests: new Map(), deliveries: new Map() };
  session.send = async (method, params) => {
    if (method === 'Fetch.enable') {
      const types = stylesheets ? ['Document', 'Script', 'Stylesheet'] : ['Document', 'Script'];
      assert.deepEqual(params.patterns, types.map(resourceType => ({ resourceType, requestStage: 'Response' })));
      return;
    }
    assert.equal(method, 'Fetch.fulfillRequest');
    sent.push([params.requestId, Buffer.from(params.body, 'base64').toString()]);
  };
  const ids = await nativeResponses({ session, current: () => doc, stylesheets }, counts,
    controller.signal, () => controller.abort());
  function intercept(url, id, type = 'Script') {
    let fields;
    const entry = { requestId: id, type };
    doc.requests.set(url, entry);
    const submission = ids.hold({
      request: () => ({ url: () => url, resourceType: () => type.toLowerCase() }),
      async fulfill({ status, body, headers }) {
        assert.equal(status, 403);
        assert.equal(body, '');
        fields = Object.entries(headers).map(([name, value]) => ({ name, value }));
      },
    });
    const event = { requestId: 'pause-' + id, networkId: id, responseHeaders: fields,
      responseStatusCode: 403, request: { method: 'GET', url }, resourceType: type, frameId: 'main' };
    const response = { status: 200, headers: {}, body: Buffer.from(url) };
    return {
      event, submission, response,
      pause: (change = {}) => session.emit('Fetch.requestPaused', { ...event, ...change }),
      authorize: () => doc.deliveries.set(url, response.body),
      received(headers = {}) {
        entry.received = true;
        session.emit('Network.responseReceived', { requestId: id, response: { status: 200, url, headers } });
      },
    };
  }
  return { session, intercept, ids, controller, sent, counts,
    replace() { doc = { ...doc }; }, clear() { doc.requests.clear(); } };
}

test('stylesheet pauses require explicit observation, the original document and their own identity', async () => {
  const ordinary = await observer();
  await assert.rejects(ordinary.intercept('style', '1', 'Stylesheet').submission);
  assert.deepEqual(ordinary.sent, []);
  for (const fault of ['replacement', 'type', 'swapped', 'missing']) {
    const f = await observer(true);
    const a = f.intercept('style', '1', 'Stylesheet');
    const b = f.intercept('script', '2');
    if (fault === 'replacement') f.replace();
    if (fault === 'missing') {
      a.pause();
      b.pause();
      a.authorize();
      b.authorize();
      await (await b.submission)(b.response);
      await (await a.submission)(a.response);
      b.received();
      assert.throws(() => f.ids.confirm());
      assert.equal(f.counts.idStop, 'incomplete');
    } else {
      if (fault === 'type') a.pause({ resourceType: 'Script' });
      else if (fault === 'swapped') a.pause({ networkId: b.event.networkId });
      else a.pause();
      await Promise.all([assert.rejects(a.submission), assert.rejects(b.submission)]);
      assert.deepEqual(f.sent, []);
    }
    assert.equal(f.controller.signal.aborted, true);
  }
});

test('overlapping responses keep their own bytes when both pause and delivery order change', async () => {
  const f = await observer();
  const a = f.intercept('first', 'one'), b = f.intercept('second', 'two');
  b.pause();
  a.pause();
  const [first, second] = await Promise.all([a.submission, b.submission]);
  a.authorize();
  b.authorize();
  await first(a.response);
  await second(b.response);
  b.received();
  a.received();
  f.ids.confirm();
  assert.deepEqual(f.sent, [['pause-one', 'first'], ['pause-two', 'second']]);
  assert.deepEqual(f.counts, { idPauses: 2, idResponses: 2 });
  await assert.rejects(first(a.response));
  assert.equal(f.sent.length, 2);
});

test('a marker alone cannot stand in for native identity or the current document', async () => {
  for (const change of [
    { networkId: undefined }, { networkId: 'other' }, { requestId: '' }, { responseHeaders: [] },
    { resourceType: 'Document' }, { responseStatusCode: 200 }, { responseErrorReason: 'Aborted' },
    { frameId: 'other' }, { redirectedRequestId: 'earlier' }, { request: { method: 'POST', url: 'one' } },
  ]) {
    const f = await observer();
    const a = f.intercept('one', 'a');
    a.pause(change);
    await assert.rejects(a.submission);
    assert.equal(f.controller.signal.aborted, true);
    assert.deepEqual(f.sent, []);
  }
});

test('swapped, repeated and stale evidence cannot pair a pending response by address', async () => {
  for (const alter of [
    (f, a, b) => a.pause({ responseHeaders: b.event.responseHeaders }),
    (f, a, b) => a.pause({ networkId: b.event.networkId }),
    (f, a) => a.pause({ responseHeaders: a.event.responseHeaders.concat(a.event.responseHeaders) }),
    (f, a) => { f.replace(); a.pause(); },
    (f, a) => { f.clear(); a.pause(); },
    (f, a) => { a.pause(); a.pause(); },
    (f, a, b) => { a.pause(); b.pause({ requestId: a.event.requestId }); },
    (f, a, b) => { a.pause(); b.pause({ networkId: a.event.networkId }); },
    (f, a) => { f.controller.abort(); a.pause(); },
    (f, a) => { f.session.emit('close'); a.pause(); },
  ]) {
    const f = await observer();
    const a = f.intercept('first', 'a'), b = f.intercept('second', 'b');
    alter(f, a, b);
    await Promise.all([assert.rejects(a.submission), assert.rejects(b.submission)]);
    assert.deepEqual(f.sent, []);
  }
});

test('the same address and numeric IDs cannot transfer a marker across guests', async () => {
  const first = await observer(), next = await observer();
  const a = first.intercept('same', '1'), b = next.intercept('same', '1');
  b.pause({ responseHeaders: a.event.responseHeaders });
  await assert.rejects(b.submission);
  a.pause();
  a.authorize();
  await (await a.submission)(a.response);
  a.received();
  first.ids.confirm();
  assert.deepEqual(next.sent, []);
  assert.equal(first.sent.length, 1);
});

test('loss of evidence after a valid pause still withholds the bytes', async () => {
  for (const change of [
    f => f.replace(), f => f.controller.abort(), f => f.session.emit('close'),
    f => f.session.emit('Network.loadingFailed', { requestId: 'one' }),
    (f, a) => { a.response.body = Buffer.from(a.response.body); },
    (f, a) => a.received(), (f, a) => a.pause(),
  ]) {
    const f = await observer();
    const a = f.intercept('one', 'one');
    a.pause();
    const deliver = await a.submission;
    a.authorize();
    change(f, a);
    await assert.rejects(deliver(a.response));
    assert.deepEqual(f.sent, []);
  }
});

test('confirmation and timeout each stop outstanding work, including a late pause', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const reason of ['incomplete', 'timeout']) {
    const f = await observer();
    const a = f.intercept('one', 'one');
    if (reason === 'timeout') t.mock.timers.tick(250);
    else assert.throws(() => f.ids.confirm());
    a.pause();
    await assert.rejects(a.submission);
    assert.equal(f.counts.idStop, reason);
    assert.deepEqual(f.sent, []);
  }
});

test('missing final evidence or a visible marker prevents confirmation after delivery', async () => {
  for (const leaked of [true, false]) {
    const f = await observer();
    const a = f.intercept('one', 'a');
    a.pause();
    a.authorize();
    await (await a.submission)(a.response);
    if (leaked) a.received({ 'X-Trial-Response': 'unexpected' });
    assert.throws(() => f.ids.confirm());
    assert.equal(f.sent.length, 1);
    assert.equal(f.counts.idStop, leaked ? 'response' : 'incomplete');
  }
});
