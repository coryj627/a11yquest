import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { fingerprint } from './application-runtime.mjs';
import { publicHost } from './public-host.mjs';
import { routerKey } from './public-requirements.mjs';

const routes = ['/', '/blog', '/stats', '/outreach', '/shop'];
const visible = routes.map(fingerprint).sort();
const script = '/_next/static/chunks/abcdefghijklm.js';
const extra = '/_next/static/chunks/nopqrstuvwxyz.js';
const keyOf = path => fingerprint({ source: '/', path, type: 'script' });
const tree = routerKey('/', '/blog', '/_tree');
const page = routerKey('/', '/blog', '/blog/__PAGE__');
const row = (id, value) => id + ':' + JSON.stringify(value) + '\n';
const home = '<link rel="preload" href="https://example.invalid/blocked.js">' +
  '<link rel="stylesheet" href="/_next/static/chunks/abcdefghijklm.css">' +
  '<header><nav>' + routes.map(path => '<a href="' + path + '">item</a>').join('') + '</nav></header>' +
  '<a href="/blog/blue">blue</a><script src="' + script + '"></script>' +
  '<script>(self.__next_f=self.__next_f||[]).push([0])</script>' +
  '<script>self.__next_f.push(' + JSON.stringify([1, row(0, { b: 'example' })]) + ')</script>';

function route(render, target = 'blue', file = extra) {
  const nodes = ['', 'blog', '__PAGE__'].map((s, i) => {
    const node = { s };
    if (i < 2) node.c = '$Q' + (i + 1);
    if (render) node.d = { r: [] };
    return node;
  });
  if (render) nodes[2].d.r.push('$L3', ['$', 'script', null, { src: file }]);
  const link = ['$', '$L4', null, { href: '/blog/' + target }];
  const article = ['$', 'article', target, { children: [['$', 'h3', null, { children: link }]] }];
  return row(0, { b: 'example', t: { t: nodes[0] } }) +
    row(1, [['children', nodes[1]]]) + row(2, [['children', nodes[2]]]) +
    (render ? row(3, article) + '4:I[1,' + JSON.stringify([file]) + ',""]\n' : '');
}

async function setup(t) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const parser = await browser.newPage({ offline: true, javaScriptEnabled: false, serviceWorkers: 'block' });
  await parser.context().route('**/*', route => route.abort());
  return (html = home, segment = route(true), pending) => {
    const reads = [];
    const host = publicHost(parser, async ({ request, headers }) => {
      reads.push(request);
      const { type } = request;
      const media = { document: 'text/html', script: 'application/javascript',
        stylesheet: 'text/css', fetch: 'text/x-component' };
      let body = type === 'document' ? html : '/* inert */';
      if (type === 'fetch') {
        assert.deepEqual(headers, { rsc: '1', 'next-router-prefetch': '1',
          'next-router-segment-prefetch': request.segment, 'next-url': '/' });
        if (pending) await pending.promise;
        body = request.segment === '/_tree' ? route(false) : segment;
      }
      return { headers: { 'content-type': media[type] }, data: Buffer.from(body).toString('base64') };
    });
    t.after(() => host.cancel());
    return { host, reads };
  };
}

test('public declarations cannot widen the operator policy or send arbitrary query values', async t => {
  const create = await setup(t);
  for (const path of ['https://elsewhere.invalid/a.js', '//example.invalid/a.js', script + '?new=1',
    script + '#new', script + '/more', '/settings', script.replace('chunks', '../chunks'),
    script.replace('abcdefghijklm', 'small'), script.replace('.js', '.css')]) {
    const { host, reads } = create(home.replace(script, path));
    await assert.rejects(host.read(host.document), /Outside asset policy/);
    assert.equal(reads.length, 1);
  }
  for (const html of [home.replace('/shop', '/account'), home.replace('/blog/blue', '/blog/sign-in'),
    home.replace('/blog/blue', '/blog/blue?x=1'), home.replace('/blog/blue', '/blog/%2fother'),
    home.replace('/blog/blue', '/blog/checkout'), '<base href="https://example.invalid/">' + home]) {
    const { host, reads } = create(html);
    await assert.rejects(host.read(host.document));
    assert.equal(reads.length, 1);
  }
});

test('early, unlisted and substituted keys stop before the corresponding read', async t => {
  const create = await setup(t);
  for (const key of [page, keyOf(extra), routerKey('/blog', '/blog/blue', '/_tree'),
    routerKey('/', '/account', '/_tree'), keyOf(script + '?new=1'), keyOf('https://example.invalid/blocked.js'),
    fingerprint({ source: '/', path: script, type: 'script', method: 'POST' })]) {
    const { host, reads } = create();
    await host.read(host.document);
    host.predict(visible);
    await assert.rejects(host.read(key), /Outside grant/);
    await assert.rejects(host.read(tree));
    assert.equal(reads.length, 1);
  }
  const pending = Promise.withResolvers();
  const { host, reads } = create(home, route(true), pending);
  await host.read(host.document);
  host.predict(visible);
  const request = host.read(tree);
  await assert.rejects(host.read(page), /Outside grant/);
  pending.resolve();
  await assert.rejects(request, /abort/i);
  assert.equal(reads.length, 2);
});

test('article scope, imports, render declarations and parent records must agree', async t => {
  const create = await setup(t);
  for (const body of [route(true, 'green'), route(true).replace('$L3', '$L5'),
    route(true).replace('example', 'changed'), route(true).replace(extra, script),
    route(true, 'blue', extra + '?other'), route(true, 'blue', 'https://elsewhere.invalid/new.js')]) {
    const { host, reads } = create(home, body);
    await host.read(host.document);
    host.predict(visible);
    await host.read(tree);
    await assert.rejects(host.read(page));
    await assert.rejects(host.read(keyOf(extra)));
    assert.equal(reads.length, 3);
  }
});

test('a completed parent adds exact children and missing siblings prevent arrival', async t => {
  const { host, reads } = (await setup(t))();
  await host.read(host.document);
  host.predict(visible);
  assert(host.required().has(tree) && !host.required().has(page));
  await host.read(tree);
  assert(host.required().has(page) && !host.required().has(keyOf(extra)));
  await host.read(page);
  assert(host.required().has(keyOf(extra)));
  await host.read(keyOf(extra));
  assert.equal(reads.at(-1).path, extra);
  assert.throws(() => host.arrive(), /Outside grant/);
  assert.throws(() => host.finish());
});
