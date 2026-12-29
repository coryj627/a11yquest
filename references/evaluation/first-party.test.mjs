import assert from 'node:assert/strict';
import test from 'node:test';
import { fingerprint } from './application-runtime.mjs';
import { stageKeys } from './broker-requirements.mjs';
import { firstPartyTask, imageName, initialRoutes, pageSegment } from './first-party.mjs';
import { routerKey } from './public-requirements.mjs';
import { publicHost } from './public-host.mjs';
import { routeRecord } from './router-evidence.mjs';
import { exploration } from './untrusted-visit.mjs';

const task = { label: 'News', path: '/news', heading: 'Daily news', header: false };
const row = (key, value) => key + ':' + JSON.stringify(value) + '\n';

test('journey intent cannot grant a write, separate resource or arbitrary route', () => {
  assert.deepEqual(firstPartyTask(task), task);
  for (const edit of [{ path: '/' }, { path: '/news/second' }, { path: '//other' }, { path: '/news?q' },
    { path: '/sign-out' }, { path: '/checkout' }, { path: '/api' }, { path: '/news#other' },
    { label: 'Confirm' }, { label: 'Buy now' }, { headers: {} }, { header: 1 }, { path: '/news%2Fother' }]) {
    assert.throws(() => exploration('keyboard', 800, { ...task, ...edit }));
  }
  const markup = { header: ['/'], links: ['/news', '/other', '/'] };
  assert.deepEqual(initialRoutes(markup, task), new Set(['/', '/news']));
  assert.throws(() => initialRoutes(markup, { ...task, header: true }));
  assert.throws(() => initialRoutes({ ...markup, links: ['/'] }, task));
  for (const path of ['/account', '/admin', '/add-to-cart', 'https://outside.invalid', '/news/../path', '/other?a']) {
    assert.throws(() => initialRoutes({ ...markup, header: [path] }, task));
  }
  assert.throws(() => initialRoutes({ ...markup, header: Array(13).fill('/') }, task));
  assert.equal(pageSegment('/news', '/news/first'), '/news/$d$slug/__PAGE__');
  assert.equal(pageSegment('/news', '/'), '/__PAGE__');
  assert.throws(() => pageSegment('/news', '/other'));
  assert.throws(() => pageSegment('/news', '/news/delete'));
});

test('the optimizer can read only the one declared local raster variant', () => {
  const path = '/_next/image?url=%2Fassets%2Fphotos%2Fsmall-bird.png&w=1080&q=75';
  assert.equal(imageName(path), 'small-bird');
  for (const other of ['..', 'https%3A%2F%2Foutside.invalid', 'api', 'token', 'photos%252Fother', 'a/b', 'account']) {
    assert.throws(() => imageName(path.replace('photos', other)));
  }
  for (const other of [path + '&q=80', path.replace('1080', '800'), path.replace('png', 'js')]) {
    assert.throws(() => imageName(other));
  }
});

test('arrival can retire a page link but must keep the header and all earlier receipts', () => {
  const policy = { header: new Set(['top', 'current']), persistent: new Set(['top']),
    articles: new Set(['new']), base: new Set(['home']),
    groups: new Map(['top', 'current', 'new'].map(id => [id, new Set([id])])) };
  assert.deepEqual(stageKeys(policy, ['top', 'new'], true), new Set(['home', 'top', 'current', 'new']));
  for (const visible of [['top'], ['new'], ['top', 'outside'], ['top', 'new', 'new']]) {
    assert.throws(() => stageKeys(policy, visible, true));
  }
  assert.throws(() => stageKeys(policy, ['top'], false));
});

function data(render) {
  const nodes = ['', 'news', '__PAGE__'].map((s, index) => ({ s,
    ...(index < 2 && { c: '$Q' + (index + 1) }),
    ...(render && { d: { r: index === 2 ? render : [] } }),
  }));
  return row(0, { b: 'day', t: { t: nodes[0] } }) +
    row(1, [['children', nodes[1]]]) + row(2, [['children', nodes[2]]]);
}

test('a return path needs connected render evidence and an observed link before a host read', async t => {
  const back = ['$', 'a', null, { href: '/' }];
  const page = data(['$L3']) + row(3, ['$', 'main', null, { children: back }]);
  const paths = new Set();
  routeRecord(Buffer.from(page), task.path, true, paths, true);
  assert.deepEqual(paths, new Set(['/']));
  const unused = data(['/', ['$', 'div', null, { href: '/' }]]) + row(3, back);
  for (const body of [page, unused]) {
    const reads = [];
    const parser = { evaluate: () => ({ scripts: ['/_next/static/chunks/abcdefghijklm.js'],
      styles: [], preloads: [], fonts: [], images: [], header: [], links: ['/news', '/other'],
      pushes: ['(self.__next_f=self.__next_f||[]).push([0])',
        'self.__next_f.push(' + JSON.stringify([1, row(0, { b: 'day' })]) + ')'] }) };
    const host = publicHost(parser, async ({ request }) => {
      reads.push(request.path);
      const media = { document: 'text/html', script: 'application/javascript', fetch: 'text/x-component' };
      const bytes = request.type !== 'fetch' ? 'fixture' : request.segment === '/_tree' ? data() : body;
      return { headers: { 'content-type': media[request.type] }, data: Buffer.from(bytes).toString('base64') };
    }, undefined, undefined, task);
    t.after(host.cancel);
    await host.read(host.document);
    host.predict([fingerprint('/news')]);
    for (const key of host.required()) if (key !== host.document) await host.read(key);
    await host.read(routerKey('/', '/news', '/news/__PAGE__'));
    host.arrive();
    const visible = [fingerprint('/')];
    if (body === page) {
      host.predict(visible);
      assert(host.required().has(routerKey('/news', '/', '/_tree')));
      await assert.rejects(host.read(routerKey('/news', '/other', '/_tree')), /Outside grant/);
    } else assert.throws(() => host.predict(visible));
    assert.equal(reads.length, 4);
  }
});
