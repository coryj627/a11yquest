import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { localRead } from './on-demand-broker.mjs';
import { virtual } from './comparison-browser.mjs';
import { requirements } from '../../web/intent.mjs';
import { bytes, destination, documents, resource } from './multipage-assets.mjs';
import { discover, review } from './multipage-host.mjs';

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
    { ...pages[2], path: '/travel/' }, { ...pages[2], path: '/image.svg' }, { ...pages[2], headers: {} }]) {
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

test('discover from the start and two exact link names only', () => {
  const start = virtual + pages[0].path;
  const open = (url = start, text = brief) => discover(url, text, 'keyboard');
  assert.equal(typeof open(), 'function');
  for (const url of [start + '?x', start + '#part', virtual + '/a/../start.html', virtual + '/admin.html',
    'https://other.invalid/start.html', virtual + '/start.js']) assert.throws(() => open(url));
  for (const text of ['Open Chapters', brief + ' Never open Travel.', brief + ' Open Another.',
    'Go to Chapters using the header navigation. Open Travel.', 'Go to Chapters, find Checkout and open the article.',
    'Go to Chapters, find Chapters and open the article.']) assert.throws(() => open(start, text));
  assert.throws(() => discover(start, brief, 'submit'));
  assert.throws(() => discover(start, brief, 'keyboard', {}));
});

test('literal chapter destinations stay under the current directory', () => {
  const resolve = path => destination(virtual + '/guide/start.html', path);
  assert.equal(resolve('next.html').path, '/guide/next.html');
  assert.equal(resolve('/guide/topic/end.html').path, '/guide/topic/end.html');
  for (const raw of [null, '', 'start.html', 'x.html?arg', 'x.html#part', 'x.html?', 'x.html#', ' x.html',
    'https://outside.invalid/x.html', '//outside.invalid/x.html', '/other/x.html', 'x%2fy.html', 'x\\y.html',
    '../next.html', 'x/../next.html', 'x//y.html', 'x.js', 'checkout.html', 'account/x.html', 'admin/panel.html',
    'javascript:void(0)', 'https://user:pass@outside.invalid/x.html']) assert.throws(() => resolve(raw));
});

test('area instructions are opt-in, separate for each link and never silently dropped', () => {
  const start = virtual + pages[0].path;
  const first = 'Go to Chapters using the header navigation, ';
  for (const second of ['open Travel in the main content', 'find Travel in main content and open the article',
    'go to Travel in the main content']) {
    const text = first + second + '.';
    const route = requirements(text, start, false, { mainContent: true });
    assert.deepEqual(route.actions.map(a => [a.kind, a.name, a.navigation?.area, a.wording]),
      [['link', 'Chapters', 'header', first.slice(0, -2)], ['link', 'Travel', 'main', second]]);
    assert(!requirements(text, start).actions.some(action => action.navigation?.area === 'main'));
    assert.equal(typeof discover(start, text, 'keyboard'), 'function');
    assert.throws(() => review(text, pages, 'Contents', 'keyboard'));
  }
  for (const text of ['open Travel in the footer', 'open Travel or News in main content',
    'open Travel in main content. Never open Travel.', 'open Travel in main content, then click Apply',
    'open Travel using the header navigation in main content', 'open Checkout in main content',
    'activate Travel under Topics in the side navigation']) {
    assert.throws(() => discover(start, first + text, 'click'));
  }
  for (const areas of [['main'], ['main', 'side'], ['footer', 'main'], ['page', 'page', 'main'], null]) {
    assert.throws(() => documents({ start: '/start.html', names: ['Chapters', 'Travel'], input: 'click', areas }));
  }
});

test('extensionless documents keep their exact path, directory and review identity', () => {
  for (const path of ['/', '/guides', '/guides/', '/guides/route-2/', '/field/trails/new_pages/intro']) {
    assert.equal(typeof discover(virtual + path, brief, 'keyboard'), 'function');
    const file = resource(path, 'document');
    assert.equal(file.type, 'document');
    assert.equal(file.headers['content-type'], 'text/html');
    assert.equal(file.path, path);
    for (const type of [undefined, 'script', 'stylesheet', 'image', 'font']) assert.throws(() => resource(path, type));
  }
  const directory = virtual + '/guides/';
  const leaf = virtual + '/guides';
  assert.equal(destination(directory, 'forest-trails/').path, '/guides/forest-trails/');
  assert.equal(destination(leaf, 'forest-trails').path, '/forest-trails');
  assert.equal(destination(leaf, '/guides/forest-trails').path, '/guides/forest-trails');
  assert.equal(destination(directory, 'forest.html').path, '/guides/forest.html');
  const ids = ['forest', 'forest/', 'forest.html'].map(raw => destination(directory, raw).id);
  assert.equal(new Set(ids).size, 3);
  assert.equal(destination(directory, '/guides/forest').id, ids[0]);
});

test('extensionless paths cannot widen a directory, cross origins or grant a protected action', () => {
  const current = virtual + '/guides/';
  for (const raw of ['/', '/guides/', '/guides', '/guides-extra/story', '/other', 'story?x', 'story#x',
    'story?', 'story#', '../story', 'a/../story', './story', 'story//', 'a//story', '%2e%2e/story',
    'story%2f', 'story\\extra', ' story', 'story\n', 'story;param', 'story.html/', 'story.php', 'story.js',
    '//outside.invalid/story', 'https://outside.invalid/story', current + 'story', 'javascript:void(0)',
    'api/data', 'admin/panel', 'session_token', 'checkout/', 'sign-out', 'cart/add', 'a/b/c/d',
    'x'.repeat(193)]) assert.throws(() => destination(current, raw), raw);
  for (const path of ['//', '/?q', '/#', '/guides//', '/a/../b', '/a%2Fb', '/login/', '/private/feed',
    '/a/b/c/d/e/', '/assets/file.css', '/' + 'x'.repeat(200)]) {
    assert.throws(() => discover(virtual + path, brief, 'click'), path);
  }
});

test('a redirect or wrong media cannot supply an extensionless document', async t => {
  const request = resource('/guides', 'document');
  const reads = [];
  let status = 301, headers = { ...request.headers, location: '/guides/' };
  const server = createServer((req, response) => {
    reads.push(req.url);
    response.writeHead(status, headers).end('<h1>Guides</h1>');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const read = async () => bytes(request, await localRead(server.address().port, { request, headers: {} },
    AbortSignal.timeout(2000), () => {}));
  await assert.rejects(read(), /Response refused/);
  status = 200;
  await assert.rejects(read(), /Response refused/);
  for (const invalid of [{ ...request.headers, 'content-type': 'text/javascript' }, { 'content-type': 'text/html' }]) {
    headers = invalid;
    await assert.rejects(read(), assert.AssertionError);
  }
  assert.deepEqual(reads, Array(4).fill('/guides'));
});
