import assert from 'node:assert/strict';
import test from 'node:test';
import { fingerprint } from './application-runtime.mjs';
import { prerequisites } from './broker-requirements.mjs';
import { broker } from './on-demand-broker.mjs';
import { routerKey } from './public-requirements.mjs';
import { routeRecord, routerRequirements } from './router-evidence.mjs';

const path = '/items/blue';
const segment = '/items/$d$article/__PAGE__';
const tree = routerKey('/', path, '/_tree');
const page = routerKey('/', path, segment);
const file = '/_next/static/chunks/add.js';
const script = fingerprint({ source: '/', path: file, type: 'script' });
const boot = '(self.__next_f=self.__next_f||[]).push([0])';
const push = row => 'self.__next_f.push(' + JSON.stringify([1, row]) + ')';
const row = (key, value) => key + ':' + JSON.stringify(value) + '\n';
const start = { base: new Map([['start', 'document']]), links: new Set([path]) };

function body(rendered = false, src = file, chunk = file) {
  const parts = ['', 'items', { n: 'article', t: 'd', k: 'blue', s: [] }, '__PAGE__'];
  const nodes = parts.map((s, i) => {
    const node = { s };
    if (i < 3) node.c = '$Q' + (i + 1);
    if (rendered) node.d = { r: src && i === 3 ? [['$', 'script', null, { src }]] : [] };
    return node;
  });
  return row(0, { b: 'build-test', t: { t: nodes[0] } }) +
    nodes.slice(1).map((node, i) => row(i + 1, [['children', node]])).join('') +
    (rendered && chunk ? row(4, chunk) + '5:I[1,["$4"],""]\n' : '');
}

function begin() {
  const controller = routerRequirements(start, [boot, push(row(0, { b: 'build-test' }))], 'start');
  const keys = controller.begin([path], false, 'start inputs');
  return { controller, keys };
}

test('only the matching connected route supplies the dynamic segment', () => {
  const valid = body();
  assert.deepEqual(routeRecord(Buffer.from(valid), path), { build: 'build-test', segment });
  for (const attempt of [
    valid.replace('blue', 'red'), valid.replace('items', 'news'), valid.replace('"d"', '"c"'),
    valid.replace('article', 'a/b'), valid.replace('$Q3', '$Q2'), valid.replace('$Q1', '$Q4'),
    valid.replace('children', 'slot'), valid.replace('__PAGE__', 'leaf'), valid.slice(0, -1),
    valid.replace('"k":', '"k":"red","k":'), valid + row(2, 'second'), valid + row(4, 'extra'),
    body(true), Buffer.alloc(1024 ** 2 + 1), Buffer.from([0xff]),
  ]) assert.throws(() => routeRecord(Buffer.from(attempt), path));
  assert.throws(() => routeRecord(Buffer.from(valid), path, true));
});

test('a matching build identifier must come from the initial root and agree across responses', () => {
  const payload = row(0, { b: 'build-test-longer', other: 'build-test' });
  const controller = routerRequirements(start, [boot, push(payload)], 'start');
  controller.begin([path], false, 'inputs');
  controller.beforeRead(tree);
  assert.throws(() => controller.accept(tree, Buffer.from(body())), /Unrelated/);
  assert.throws(() => routerRequirements(start, [boot, push(payload + payload)], 'start'));
  assert.throws(() => routerRequirements(start, [boot, push(row(0, { other: 'build-test' }))], 'start'));
});

test('every derived key must precede its own dispatch and every read must complete', () => {
  const { controller, keys } = begin();
  assert.deepEqual(keys, new Set(['start', tree]));
  assert.throws(() => controller.beforeRead(page));
  assert.throws(() => controller.accept(tree, Buffer.from(body())));
  controller.beforeRead(tree);
  controller.accept(tree, Buffer.from(body()));
  assert.deepEqual(keys, new Set(['start', tree, page]));
  assert.throws(() => controller.beforeRead(tree));
  assert.throws(() => controller.beforeRead(script));
  controller.beforeRead(page);
  assert.throws(() => controller.confirm(fingerprint([...keys].sort())));
  controller.accept(page, Buffer.from(body(true)));
  assert.deepEqual(keys, new Set(['start', tree, page, script]));
  const digest = fingerprint([...keys].sort());
  assert.throws(() => controller.confirm(digest));
  controller.beforeRead(script);
  assert.throws(() => controller.confirm(fingerprint(['start', tree, page, 'other'].sort())));
  controller.confirm(digest);
  assert.throws(() => controller.finish());
});

test('a changed route, dangling import or unrelated script cannot supply a dependency', () => {
  const other = file.replace('add', 'other');
  for (const attempt of [
    body(true).replace('build-test', 'other'), body(true).replace('article', 'product'),
    body(true).replace('$4', '$9'), body(true, other), body(true, null), body(true, file, null),
    body(true, file + '?id=1'), body(true, file, 'https://elsewhere.invalid/a.js'),
    body(true).replace('"script"', '"template"'), body(true) + '6:I[1,[],""]\n',
  ]) {
    const { controller, keys } = begin();
    controller.beforeRead(tree);
    controller.accept(tree, Buffer.from(body()));
    controller.beforeRead(page);
    assert.throws(() => controller.accept(page, Buffer.from(attempt)));
    assert.equal(keys.size, 3);
    assert.throws(() => controller.beforeRead(script));
  }
});

// Exercise the independent host without the predictor. Even possession of
// every key cannot replace the receipt for the correct parent.
async function host(waitFor) {
  const entries = new Map([
    ['start', { request: { source: '/', type: 'document' } }],
    [tree, { request: { source: '/', type: 'fetch', segment: '/_tree' } }],
    [page, { request: { source: '/', type: 'fetch', segment } }],
    [script, { request: { source: '/', type: 'script' } }],
  ]);
  const policy = { base: new Set(['start']), header: new Set(['one']), articles: new Set(),
    groups: new Map([['one', new Set([tree, page, script])]]) };
  policy.parents = prerequisites(policy, entries);
  const pending = Promise.withResolvers();
  const media = { document: 'text/html', fetch: 'text/x-component', script: 'application/javascript' };
  const session = broker(entries, async entry => {
    if (entry === entries.get(waitFor)) await pending.promise;
    return { headers: { 'content-type': media[entry.request.type] }, data: 'YQ==' };
  }, undefined, new AbortController().signal, policy);
  await session.read('start');
  assert.equal(session.predict(['one']), fingerprint([...entries.keys()].sort()));
  return { session, release: pending.resolve };
}

test('pending tree and page reads do not authorize children and a refusal cancels in-flight work', async () => {
  for (const [parent, child] of [[tree, page], [page, script]]) {
    const { session, release } = await host(parent);
    if (parent === page) await session.read(tree);
    const ongoing = session.read(parent);
    const prior = session.stats.reads;
    await assert.rejects(session.read(child), /Outside grant/);
    assert.equal(session.stats.reads, prior);
    release();
    await assert.rejects(ongoing, /abort/i);
    assert.equal(session.stats.verified, prior - 1);
  }
  const { session } = await host();
  for (const key of [tree, page, script]) await session.read(key);
  assert.equal(session.stats.verified, 4);
  session.cancel();
});
