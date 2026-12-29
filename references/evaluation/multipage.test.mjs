import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { localRead } from './on-demand-broker.mjs';
import { bytes, resource } from './multipage-assets.mjs';
import { review } from './multipage-host.mjs';

const pages = ['Start', 'Chapters', 'Travel'].map(heading => ({ heading, path: '/' + heading.toLowerCase() + '.html' }));
const brief = 'Go to Chapters, find Travel and open the article.';

test('bind both instructions to the approved documents without accepting new permissions', () => {
  const open = (text = brief, scope = pages, input = 'keyboard', parent) =>
    review(text, scope, 'Contents', input, parent);
  assert.equal(typeof open(), 'function');
  for (const change of [
    'Go to Chapters, find Safety and open the article.',
    'Go to Chapters using the header navigation. Open Travel.',
    brief + ' Never open Travel.',
    brief + ' Open Travel.',
    brief + ' Stop when the dialog opens.',
  ]) assert.throws(() => open(change));
  for (const page of [{ ...pages[2], path: pages[0].path }, { ...pages[2], path: '/checkout.html' },
    { ...pages[2], path: '/image.svg' }, { ...pages[2], headers: {} }]) {
    assert.throws(() => open(brief, [pages[0], pages[1], page]));
  }
  assert.throws(() => open(brief, pages, 'submit'));
  assert.throws(() => open(brief, pages, 'click', { plan: { pages } }));
});

test('static resources require an exact path, matching kind and bounded canonical response', () => {
  for (const path of ['//host/a.js', '/a.js?v=1', '/a.js#more', '/fonts/../a.js', '/a%2fb.css',
    '/admin/api.js', '/session_token.js', '/post/checkout.js', '/file.json', '/.hidden.js', '/a/b/c/d/e.js']) {
    assert.throws(() => resource(path));
  }
  assert.throws(() => resource('/content.min.js', 'stylesheet'));
  const file = resource('/styles/article.css', 'stylesheet');
  const { headers } = file;
  const data = Buffer.from('main{}').toString('base64');
  assert.equal(bytes(file, { headers, data }).toString(), 'main{}');
  for (const bad of ['', data + ' ', 'a'.repeat(3 * 1024 ** 2)]) {
    assert.throws(() => bytes(file, { headers, data: bad }));
  }
  assert.throws(() => bytes(file, { headers: { ...headers, 'set-cookie': 'x=y' }, data }));
});

test('only opted-in, declared SVG images with matching media and nosniff can cross the transport', async t => {
  const image = resource('/figure.svg');
  let headers = image.headers;
  const server = createServer((_, response) => response.writeHead(200, headers).end('<svg/>'));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const load = (request, svgImage) => localRead(server.address().port, { request, headers: {}, svgImage },
    AbortSignal.timeout(2000), () => {});
  await assert.rejects(load(image), /Media refused/);
  await assert.rejects(load({ ...image, type: 'script' }, true), /Media refused/);
  await assert.rejects(load({ ...image, path: '/figure.js' }, true), /Media refused/);
  assert.equal(bytes(image, await load(image, true)).toString(), '<svg/>');
  headers = { 'content-type': 'image/svg+xml' };
  await assert.rejects(load(image, true), /Media refused/);
  headers = { ...image.headers, 'content-type': 'text/html' };
  await assert.rejects(load(image, true), /Media refused/);
});
