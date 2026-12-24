import assert from 'node:assert/strict';
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { temporary } from '../playwright/zip.mjs';
import { digest, inventory, predict, publicResponses, replayRecord, score } from './deployed-assets.mjs';

const origin = 'https://example.org';
const script = '/_next/static/chunks/main.js';
const other = '/_next/static/chunks/other.js';
const css = '/_next/static/chunks/home.css';
const html = { scripts: [script], styles: [css], preloads: [script, 'https://other.example' + script] };
function fixture(t) {
  const root = temporary(t);
  mkdirSync(join(root, 'server/app/page'), { recursive: true });
  mkdirSync(join(root, 'static/chunks'), { recursive: true });
  function write(name, body) { writeFileSync(join(root, name), body); }
  write('BUILD_ID', 'release-1');
  write('server/app/index.html', '<p>release-1</p>');
  write('server/app/page/build-manifest.json', JSON.stringify({
    rootMainFiles: ['static/chunks/main.js'],
    pagesChunkGroupBootstrapParams: { '/page': { otherChunks: ['static/chunks/main.js'] } },
  }));
  write('static/chunks/main.js', 'throw Error()');
  write('static/chunks/other.js', 'unrelated');
  write('static/chunks/home.css', 'body {}');
  return { root, write };
}

test('public snapshots need only response files and bind the exact two documents and scripts', t => {
  const root = temporary(t);
  mkdirSync(join(root, '_next/static/chunks'), { recursive: true });
  const write = (file, bytes) => writeFileSync(join(root, file), bytes);
  const read = (destination = '/about') => publicResponses(root, { destination, keepChunks: true });
  write('index.html', 'home');
  write('about.html', 'about');
  write(script, 'script');
  assert.throws(() => inventory(root));
  const initial = read();
  assert.deepEqual(initial.roots, []);
  assert.deepEqual([...initial.files], [[script, digest('script')]]);
  assert.equal(initial.chunks.get(script).toString(), 'script');
  write('BUILD_ID', 'ignored');
  write('other.html', 'ignored');
  assert.equal(read().binding, initial.binding);
  for (const file of [script, 'index.html', 'about.html']) {
    const before = read();
    write(file, 'changed');
    assert.notEqual(read().binding, before.binding);
  }
  for (const path of ['/index', '/missing', '/./about', '/about?a', '../about', '/other#', null]) {
    assert.throws(() => read(path));
  }
  write(script, '');
  assert.throws(() => read());
});

test('freeze even unused bytes, reject stale IDs, incomplete builds and non-local names', t => {
  const { root, write } = fixture(t);
  const build = inventory(root);
  const prediction = predict(build, html);
  write('static/chunks/other.js', 'changed');
  assert.notEqual(predict(inventory(root), html).binding, prediction.binding);
  assert.notEqual(predict(build, { ...html, scripts: [other] }).binding, prediction.binding);
  for (const path of [script + '?q', '/absent.js', '../file.js', origin + script]) {
    assert.throws(() => predict(build, { ...html, scripts: [path] }));
  }
  write('BUILD_ID', 'release-2');
  assert.throws(() => inventory(root));
  write('BUILD_ID', 'release-1');
  write('server/app/page/build-manifest.json', '{"rootMainFiles":["../../escape.js"]}');
  assert.throws(() => inventory(root));
});

test('pin the selected second document including its route, build and bytes', t => {
  const { root, write } = fixture(t);
  const destination = '/about';
  const binding = () => inventory(root, { destination }).binding;
  assert.throws(binding);
  write('server/app/about.html', 'release-2');
  assert.throws(binding);
  write('server/app/about.html', 'release-1');
  write('server/app/blog.html', 'release-1');
  const before = binding();
  assert.notEqual(inventory(root, { destination: '/blog' }).binding, before);
  write('server/app/about.html', 'release-1 changed');
  assert.notEqual(binding(), before);
  for (const path of ['/index', '/a/../about', '/about?test', '/about#more', '../about', 'about', null]) {
    assert.throws(() => inventory(root, { destination: path }));
  }
});

test('do not follow links in the chunk directory', { skip: process.platform === 'win32' }, t => {
  const { root } = fixture(t);
  symlinkSync('main.js', join(root, 'static/chunks/alias.js'));
  assert.throws(() => inventory(root));
});

test('count denied, repeated, altered and unrelated requests without promoting them', t => {
  const build = inventory(fixture(t).root);
  const first = { kind: 'script', url: origin + script, status: 200, body: digest('throw Error()') };
  const rows = [first, { ...first, body: digest('changed') }, { kind: 'script', url: first.url },
    { ...first, url: first.url + '?v=1' }, { ...first, url: 'https://other.example' + script },
    { ...first, url: origin + other, body: digest('unrelated') }];
  const result = score(build, predict(build, html), rows, origin);
  assert.deepEqual(result.scripts, { attempts: 6, candidates: 1, exact: 1,
    changed: 1, unmeasured: 1, missing: 3, unused: 0 });
  assert.equal(result.styles.unused, 1);
  assert.equal(result.preloadOnly, 1);
  assert.equal(result.directory.exact, 2);
});

test('replay requires independent response bytes, identical attempts and the full refusal count', () => {
  const first = { kind: 'script', url: origin + script, status: 200, body: digest('main') };
  const rows = [first, { kind: 'script', url: origin + other }];
  const visit = { verified: true, document: Buffer.from('page'), rows, counts: { blockedRequests: 12 } };
  const record = replayRecord(visit);
  assert.deepEqual(record, replayRecord({ ...visit, rows: rows.toReversed() }));
  assert.throws(() => replayRecord({ ...visit, rows: [rows[1]] }));
  assert.throws(() => replayRecord({ ...visit, verified: false }));
  assert.throws(() => replayRecord({ ...visit, rows: [first, { ...first, body: undefined }] }));
  for (const update of [{ rows: [first] }, { rows: [...rows, first] },
    { rows: [{ ...first, body: digest('altered') }, rows[1]] },
    { document: Buffer.from('different') }, { counts: { blockedRequests: 11 } }]) {
    assert.notDeepEqual(record, replayRecord({ ...visit, ...update }));
  }
});
