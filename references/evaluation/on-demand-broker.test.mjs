import assert from 'node:assert/strict';
import { hash } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { fingerprint } from './application-runtime.mjs';
import { segmentChunks } from './dependency-records.mjs';
import { broker, localRead } from './on-demand-broker.mjs';

const document = { source: '/', path: '/', type: 'document' };
const script = { source: '/', path: '/bundle.js', type: 'script' };
const router = { source: '/blog', path: '/blog/example', type: 'fetch', segment: '/_tree' };
const start = fingerprint(document);
const resource = fingerprint(script);
const bytes = data => Buffer.from(data).toString('base64');
const home = { headers: { 'content-type': 'text/html' }, data: bytes('<h1>Home</h1>') };
const asset = { headers: { 'content-type': 'application/javascript' }, data: bytes('void 0') };
const resources = new Map([document, script, router].map(request => [fingerprint(request), { request }]));

const policy = { base: new Set([start, resource]), header: new Set(['header']), articles: new Set(['item']),
  groups: new Map([['header', new Set()], ['item', new Set([fingerprint(router)])]]) };

function session(read, prior, signal = new AbortController().signal) {
  return broker(resources, read, prior && { receipts: prior }, signal, policy);
}

test('unrecognized, premature and repeated requests stop before their host read', async () => {
  for (const bad of [resource, fingerprint(router), 'https://other.example.org/', fingerprint({ ...document, path: '/submit' }),
    fingerprint({ ...document, path: '/?other' }), fingerprint({ ...document, method: 'POST' })]) {
    const host = session(() => assert.fail('No read authorized'));
    await assert.rejects(host.read(bad), /Outside grant/);
    await assert.rejects(host.read(start));
    assert.equal(host.stats.reads, 0);
  }
  for (const bad of [start, fingerprint(router), fingerprint({ ...script, path: '/bundle.js?extra' }),
    fingerprint({ ...script, source: '/blog' })]) {
    const host = session(async () => home);
    await host.read(start);
    await assert.rejects(host.read(bad), /Outside grant/);
    assert.equal(host.stats.reads, 1);
  }
  assert.throws(() => session().arrive(), /Outside grant/);
  assert.throws(() => session().finish(), /Outside grant/);
});

test('a concurrent duplicate and cancellation both invalidate an in-flight response', async () => {
  for (const cancel of [false, true]) {
    const abort = new AbortController();
    const pending = Promise.withResolvers();
    const host = session(async entry => entry.request.type === 'document' ? home : pending.promise, undefined, abort.signal);
    await host.read(start);
    const first = host.read(resource);
    if (cancel) abort.abort();
    else await assert.rejects(host.read(resource), /Outside grant/);
    pending.resolve(asset);
    await assert.rejects(first, { name: 'AbortError' });
    assert.deepEqual(host.stats, { reads: 2, verified: 1, peak: 1, bytes: 0 });
    assert.throws(() => host.finish());
  }
});

test('a replay cannot add a read or deliver changed bytes or metadata', async () => {
  const first = session(async () => home, []);
  await assert.rejects(first.read(start));
  assert.equal(first.stats.reads, 0);
  const pin = fingerprint([start, home.headers, hash('sha256', Buffer.from(home.data, 'base64'))]);
  for (const response of [home, { ...home, data: bytes('different') },
    { ...home, headers: { ...home.headers, 'cache-control': 'no-store' } }]) {
    const host = session(async () => response, [[start, pin]]);
    if (response === home) {
      await host.read(start);
      await assert.rejects(host.read(resource), /Outside grant/);
      assert.equal(host.stats.reads, 1);
    } else {
      await assert.rejects(host.read(start), /Response changed/);
      assert.equal(host.stats.verified, 0);
    }
  }
});

test('a trusted deployment pin is independently required even on the first visit', async () => {
  const changed = new Map([[start, { request: document, pin: '0'.repeat(64) }]]);
  const host = broker(changed, async () => home, undefined, new AbortController().signal, policy);
  await assert.rejects(host.read(start), /Deployment changed/);
  assert.equal(host.stats.verified, 0);
});

test('overlapping reads share one aggregate budget', async () => {
  const entries = new Map(resources);
  for (let i = 1; i <= 7; i++) entries.set(i, { request: { ...script, path: '/' + i } });
  const host = broker(entries, async ({ request }, signal, reserve) => {
    if (request.type === 'document') return home;
    reserve(2 * 1024 ** 2);
    return asset;
  }, undefined, new AbortController().signal, { ...policy, base: new Set(entries.keys()) });
  await host.read(start);
  const attempts = await Promise.allSettled(Array.from({ length: 7 }, (_, n) => host.read(n + 1)));
  assert(attempts.every(item => item.status === 'rejected'));
  assert.equal(host.stats.verified, 1);
});

test('the HTTP transport accepts only a bounded read and never follows a redirect', async t => {
  const requests = [];
  let respond;
  const server = createServer((req, res) => {
    requests.push(req);
    respond(res);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const load = (entry, signal, reserve) => localRead(server.address().port, entry, signal, reserve);
  respond = res => res.writeHead(200, home.headers).end(Buffer.from(home.data, 'base64'));
  assert.deepEqual(await session(load).read(start), home);
  for (const [name, send] of [
    ['redirect', res => res.writeHead(302, { location: '/other' }).end()],
    ['cookie', res => res.writeHead(200, { ...home.headers, 'set-cookie': 'sample=yes' }).end('sample')],
    ['refresh', res => res.writeHead(200, { ...home.headers, refresh: '0' }).end('sample')],
    ['attachment', res => res.writeHead(200, { ...home.headers, 'content-disposition': 'attachment' }).end('sample')],
    ['content type', res => res.writeHead(200, asset.headers).end('sample')],
    ['duplicate', res => res.writeHead(200, ['content-type', 'text/html', 'content-type', 'text/html']).end('sample')],
    ['oversize', res => res.writeHead(200, home.headers).end(Buffer.alloc(2 * 1024 ** 2 + 1))],
  ]) {
    await t.test(name, async () => {
      respond = send;
      const before = requests.length;
      const host = session(load);
      await assert.rejects(host.read(start));
      assert.equal(requests.length, before + 1);
      assert.equal(host.stats.verified, 0);
    });
  }
  for (const request of requests) {
    assert.equal(request.url, '/');
    assert.equal(request.method, 'GET');
    assert.deepEqual(Object.keys(request.headers).sort(), ['connection', 'host']);
  }
});

test('segment imports resolve only literal paths and reject malformed streams', () => {
  const source = '0:{}\n1:"/_next/static/chunks/main.js"\n2:I[100,["$1"],""]\n';
  const chunks = text => [...segmentChunks(Buffer.from(text))];
  assert.deepEqual(chunks(source + '3:X\n3:300\n3:C\n'), ['/_next/static/chunks/main.js']);
  for (const extra of ['3:X\n3:300\n', '3:X\n3:1\n3:2\n3:C\n',
    '3:X\n3:"/_next/static/chunks/no.js"\n3:C\n', '3:I[100,["$9"],""]\n',
    '3:I[100,["/wrong.js"],""]\n', '3:X\n3:1\n3:C\n4:I[200,["$3"],""]\n']) {
    assert.throws(() => chunks(source + extra), /Unsupported dependency records/);
  }
});

test('the stage cannot close on missing, pending, late or substituted reads', async () => {
  const extra = fingerprint({ ...script, path: '/alternative.js' });
  const items = new Map(resources).set(extra, { request: { ...script, path: '/alternative.js' } });
  const pending = Promise.withResolvers();
  async function begin() {
    const visit = broker(items, async entry => {
      if (entry.request.type === 'document') return home;
      if (entry.request.type === 'fetch') return pending.promise;
      return asset;
    }, undefined, new AbortController().signal, policy);
    await visit.read(start);
    visit.predict(['header']);
    return visit;
  }
  const missing = await begin();
  assert.throws(() => missing.arrive(), /Outside grant/);
  const changed = await begin();
  await assert.rejects(changed.read(extra), /Outside grant/);
  assert.equal(changed.stats.reads, 1);
  for (const bad of [[], ['header'], ['item'], ['header', 'item', 'item'], ['header', 'other']]) {
    const visit = await begin();
    await visit.read(resource);
    visit.arrive();
    assert.throws(() => visit.predict(bad));
    await assert.rejects(visit.read(fingerprint(router)));
  }
  const visit = await begin();
  await visit.read(resource);
  visit.arrive();
  visit.predict(['header', 'item']);
  const read = visit.read(fingerprint(router));
  assert.throws(() => visit.finish(), /Outside grant/);
  pending.resolve({ headers: { 'content-type': 'text/x-component' }, data: bytes('delivery') });
  await assert.rejects(read, { name: 'AbortError' });
  assert.equal(visit.stats.verified, 2);
  const late = await begin();
  await late.read(resource);
  late.arrive();
  await assert.rejects(late.read(extra), /Outside grant/);
});

test('a second prediction cannot remove a requirement or extend the grant', async () => {
  const visit = session(async () => home);
  await visit.read(start);
  const keys = visit.predict(['header']);
  assert.deepEqual(new Set(keys), policy.base);
  assert.throws(() => visit.predict(['header']), /Outside grant/);
  await assert.rejects(visit.read(resource), { name: 'AbortError' });
});

test('first-visit fingerprints require the whole stage and a completed receipt for each read', async () => {
  const pending = Promise.withResolvers();
  const stalled = session(entry => entry.request.type === 'document' ? home : pending.promise);
  await stalled.read(start);
  stalled.predict(['header']);
  const inflight = stalled.read(resource);
  assert.throws(() => stalled.checkpoint(), /Outside grant/);
  pending.resolve(asset);
  await assert.rejects(inflight, { name: 'AbortError' });

  const visit = session(entry => entry.request.type === 'document' ? home : asset);
  await visit.read(start);
  await visit.read(resource);
  const keys = visit.predict(['header']);
  const proof = visit.checkpoint();
  assert.equal(proof.required, fingerprint(keys));
  assert.match(proof.receipts, /^[a-f0-9]{64}$/);
  visit.arrive();
  visit.predict(['header', 'item']);
  assert.throws(() => visit.checkpoint(), /Outside grant/);
  await assert.rejects(visit.read(fingerprint(router)), { name: 'AbortError' });
});
