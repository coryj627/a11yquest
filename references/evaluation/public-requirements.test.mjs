import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { fingerprint } from './application-runtime.mjs';
import { declarations } from './browser-declarations.mjs';
import { initial, forecast, score } from './public-requirements.mjs';

const loader = '/_next/static/chunks/start.js';
const main = '/_next/static/chunks/app.css';
const markup = { scripts: [loader], styles: [main], images: [], fonts: [], links: ['/', '/notes', '/notes/reading'] };

test('only declared startup assets enter the initial set', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true, javaScriptEnabled: false, serviceWorkers: 'block' });
  let requests = 0;
  await page.route('**/*', route => { requests++; return route.abort(); });
  const html = Buffer.from('<link rel="preload" as="script" href="/_next/static/chunks/hint.js">' +
    '<link rel="stylesheet" href="' + main + '">' +
    '<script src="' + loader + '"></script><script nomodule src="/other.js"></script>' +
    '<link rel="preload" as="font" href="/_next/static/media/site.woff2">' +
    '<a href="/notes">Notes</a>');
  const basic = await declarations(page, html);
  assert.deepEqual(basic, { scripts: [loader], styles: [main], preloads: ['/_next/static/chunks/hint.js'] });
  const inputs = await declarations(page, html, true);
  assert.deepEqual([...initial(inputs).base.values()], ['document', 'script', 'stylesheet', 'font']);
  assert.deepEqual(inputs.links, ['/notes']);
  await assert.rejects(declarations(page, Buffer.from('<base href="https://other.example.org/">'), true));
  await assert.rejects(declarations(page, Buffer.from('<img srcset="one 1x, two 1x">'), true));
  assert.equal(requests, 0);
});

test('unknown links, foreign or ambiguous declarations and excessive sets fail closed', () => {
  const start = initial(markup);
  for (const path of ['https://other.example.org/x.js', '/_next/static/chunks/x.js?x=1', '/out', '../app.js']) {
    assert.throws(() => initial({ ...markup, scripts: [path] }));
    assert.throws(() => forecast(start, ['/'], '/', [path]));
  }
  for (const paths of [[], ['/other'], ['/notes', '/notes'], ['/notes?x=1']]) {
    assert.throws(() => forecast(start, paths, '/'));
  }
  assert.throws(() => initial({ ...markup, scripts: Array.from({ length: 64 }, (_, i) => '/_next/static/chunks/' + i + '.js') }));
  assert.throws(() => forecast(start, ['/notes'], 'https://other.example.org/'));
});

test('order is immaterial but an equal-size replacement, missing member or duplicate cannot match', () => {
  const start = initial(markup);
  const first = forecast(start, ['/', '/notes'], '/');
  assert.deepEqual(first, forecast(start, ['/notes', '/'], '/'));
  assert.equal(first.get(fingerprint({ source: '/', path: loader, type: 'script' })), 'script');
  const required = [...first.keys()].reverse();
  assert(score(first, required).exact);
  assert.equal(score(first, [...required, 'unseen']).missing, 1);
  assert.throws(() => score(first, [...required, required[0]]));
  const changed = score(first, ['other', ...required.slice(1)]);
  assert(!changed.exact);
  assert.equal(changed.missing, 1);
  assert.deepEqual(changed.extra, { page: 1 });
  const next = forecast(start, ['/notes/reading'], '/blog', ['/_next/static/chunks/late.js']);
  assert.equal(next.size, start.base.size + 3);
  assert.equal(first.size, start.base.size + 4);
});
