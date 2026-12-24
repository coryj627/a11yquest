import assert from 'node:assert/strict';
import { appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from '../ilts-04/node_modules/@playwright/test/index.mjs';
import { start, simulateDocuments, transport } from '../playwright/document-transport.mjs';
import { extract, replayExtraction, replayResult, temporary } from '../playwright/zip.mjs';
import { workspace } from '../../web/workspace.mjs';
import { publicResponses } from './deployed-assets.mjs';
import { dependencyReport } from './dependency-records.mjs';

const child = '/_next/static/build-1/chunks/part.js';
const other = '/_next/static/build-1/chunks/other.js';
const target = new URL(child, start).href;
const boot = '<script>(self.__next_f=self.__next_f||[]).push([0])</script>';
const push = data => '<script>self.__next_f.push(' + JSON.stringify([1, data]) + ')</script>';
const root = '0:{"module":"$La"}\n';
const record = 'a:I[41,["$1"],""]\n';
const pathRow = path => '1:' + JSON.stringify(path) + '\n';
const rows = root + record + pathRow(child);
const chunk = (id = 41, value = 1) => '(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push([' +
  '"object"==typeof document?document.currentScript:void 0,' + id + ',()=>{return ' + value + '}]);';

async function offlineReader(t) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ javaScriptEnabled: false, offline: true,
    acceptDownloads: false, serviceWorkers: 'block' });
  await page.context().route('**/*', route => route.abort());
  return (html, url = target, body) => dependencyReport(page, { url: start, bytes: Buffer.from(html) },
    url, body === undefined ? undefined : Buffer.from(body));
}

test('match the exact file and module in one import, including split records', async t => {
  const read = await offlineReader(t);
  const html = boot + push(root + record.slice(0, 5)) + push(record.slice(5) + pathRow(child));
  const match = await read(html, target, chunk());
  assert.deepEqual(match, { listed: true, literal: true, imports: 1, modules: 1, chunks: 1, alsoDeclared: 0,
    matchingModules: 1, registration: 'parsed', registered: 1, knownIds: 1, jointMatches: 1 });
  assert.deepEqual(await read(html, target, chunk(41, 2)), match);
  // The same import can be copied into a document with no reference to it.
  assert.deepEqual(await read(boot + push(rows.replace(root, '0:{}\n')), target, chunk()), match);
  assert.equal((await read(html)).registration, undefined);
  assert.equal((await read(html, target, chunk(42))).jointMatches, 0);
  for (const body of [chunk() + 'throw Error()', chunk() + chunk(), chunk('41.000000000000001'), 'not valid (', Buffer.alloc(65537)]) {
    assert.equal((await read(html, target, body)).registration, 'unknown');
  }
  const split = boot + push(rows + 'b:I[42,["' + other + '"],"default",1]\n');
  const wrong = await read(split, target, chunk(42));
  assert.equal(wrong.listed, true);
  assert.equal(wrong.knownIds, 1);
  assert.equal(wrong.jointMatches, 0);
  const direct = boot + push(root + 'a:I[41,["' + child + '"],""]\n');
  assert.deepEqual(await read(direct, target, chunk()), match);
});

test('an unrelated mention and a row inside opaque text are not imports', async t => {
  const read = await offlineReader(t);
  const fake = 'Rain ☔\nb:I[41,["$2"],""]\n2:"' + child + '"\n' + 'x'.repeat(70000);
  const text = '3:T' + Buffer.byteLength(fake).toString(16) + ',' + fake;
  const payload = ':HL["' + child + '","script"]\n' + text + root + record + pathRow(other) +
    '4:"' + child + '"\n5:X\n5:C\n';
  const html = boot + push(payload.slice(0, 90)) + push(payload.slice(90));
  const report = await read(html + '<template>' + push(rows) + '</template>', target, chunk());
  assert.equal(report.literal, true);
  assert.equal(report.listed, false);
  assert.equal(report.knownIds, 1);
  assert.equal(report.jointMatches, 0);
  assert.equal(report.imports, 1);
  assert.equal((await read(boot + push(rows), new URL(other, start).href)).listed, false);
});

test('incomplete, conflicting and unsupported inputs remain unknown', async t => {
  const read = await offlineReader(t);
  for (const invalid of [
    rows + pathRow(child), rows + pathRow(other), rows + 'b:I[41,["' + other + '"],""]\n',
    rows.replace('$1', '$9'), rows.replace('$1', '$a'), rows.replace('$1', '$1","$1'),
    rows.replace('41,', '41.000000000000001,'), rows.slice(0, -1), rows + '3:X\n', rows + '3:T20,short', rows + '3:T1,☔',
    rows + '3:I[4,null,""]\n', rows + '3:Z[]\n', rows + '3:broken\n',
    rows + '4:T100001,' + 'x'.repeat(1048577),
    ...[child + '?v=1', child + '#x', child.replace('part', '%70art'), child.replace('part', '../chunks/part'),
      'https://other.example.org' + child].map(path => root + record + pathRow(path)),
  ]) assert.deepEqual(await read(boot + push(invalid)), { listed: null });
  for (const html of [boot + boot + push(rows), push(rows), '<base href="/">' + boot + push(rows),
    boot + push(rows).replace(')</script>', ');run()</script>'), boot + push(rows) + '<script>self.__next_f.push([2])</script>',
    '<template>' + boot + push(rows) + '</template>', '<script type="application/json">self.__next_f.push([1])</script>']) {
    assert.deepEqual(await read(html), { listed: null });
  }
  for (const url of [target + '?x=1', target + '#other', 'https://other.example.org' + child]) {
    assert.deepEqual(await read(boot + push(rows), url), { listed: null });
  }
});

// The optional #251 inputs contain only public response files.
const pages = process.env.A11YQUEST_PUBLIC_PAGES;
test('correlate the two frozen public menus without build files', { skip: !pages }, async t => {
  const read = await offlineReader(t);
  for (const variant of ['original', 'rotated']) {
    const { document, chunks } = publicResponses(join(pages, variant), { destination: '/coast', keepChunks: true });
    const hits = [];
    for (const [path, bytes] of chunks) {
      const report = await read(document, new URL(path, start).href, bytes);
      assert.equal(report.imports, 7);
      assert.equal(report.modules, 5);
      assert.equal(report.chunks, 1);
      assert.equal(report.alsoDeclared, 1);
      if (report.listed) hits.push(report);
    }
    assert.equal(hits.length, 1);
    assert.equal(hits[0].matchingModules, 5);
    assert.equal(hits[0].jointMatches, 3);
  }
});

const file = body => ({ body, headers: { 'content-type': 'text/javascript', 'content-disposition': 'inline' },
  fields: { 'content-type': ['text/javascript'], 'content-disposition': ['inline'] } });
const header = '<header><nav><a href="/article">Field guides</a></nav></header>';
const parent = '/boot.js';
const loader = 'if(sessionStorage.length || localStorage.length || document.cookie) document.querySelector("nav").remove();\n' +
  'sessionStorage.seen="1";\nfunction add(path){const s=document.createElement("script");' +
  's.src=path;document.head.appendChild(s)}\n' +
  'if(innerWidth<1000)add("' + child + '");else import("' + child + '");';
const html = data => '<!doctype html><title>Atlas</title><body>' + header + boot + push(data) +
  '<script src="/boot.js"></script>';
const input = { url: start, brief: 'Go to Field guides using the header navigation' };

async function visit(t, code) {
  const net = transport(t.mock);
  net.body = html(rows);
  net.scripts = { [parent]: file(code), [child]: file(chunk()) };
  net.article = '<h1>Field guides</h1>';
  const app = workspace(temporary(t), { allowDiscovery: true, prepared: [] });
  t.after(app.close);
  const preview = await app('explorepreview', input);
  assert.deepEqual(net.lookups, []);
  const result = await app('exploreallow', { token: preview.token });
  await assert.rejects(app('exploreallow', { token: preview.token }));
  assert.deepEqual(net.requests.slice(0, 3), ['/', parent, child]);
  return { net, app, result };
}

test('a matching import and registration cannot authorize insertion', async t => {
  const { net, result } = await visit(t, loader.replace('innerWidth<1000', 'true'));
  assert.equal(result.boundary, 'scriptSource');
  assert.equal(result.scriptSourceRule, 'missing');
  assert.equal(result.approve, undefined);
  assert.deepEqual(result.confirmed, []);
  assert.equal(net.requests.length, 3);
  const read = await offlineReader(t);
  const report = await read(net.body, new URL(net.requests[2], start).href, net.scripts[child].body);
  assert.equal(report.jointMatches, 1);
});

test('the same ZIP rechecks the caller, bytes and destination independently of matching records', async t => {
  const { net, app, result } = await visit(t, loader);
  assert.equal(result.status, 'complete');
  assert.equal(result.directImports, 1);
  assert.equal(result.confirmed[0].navigation.area, 'header');
  assert.deepEqual(net.requests, ['/', parent, child, '/article']);
  const saved = await app('approve', { token: result.approve });
  const read = await offlineReader(t);
  const original = await read(net.body, target, net.scripts[child].body);
  assert.equal(original.jointMatches, 1);
  let pin;
  for (const mode of ['unchanged', 'insertion', 'changed bytes', 'changed record', 'wrong heading']) {
    const archive = await app('export', saved);
    pin ??= archive.sha256;
    assert.equal(archive.sha256, pin);
    const { cwd, contents } = await extract(t, app, archive);
    assert.doesNotMatch(contents.toString(), /dependencyReport|__next_f|part\.js|chunkRegistration/);
    const files = structuredClone(net.scripts);
    if (mode === 'changed bytes') files[child].body = chunk(41, 2);
    const document = mode === 'changed record' ? html(rows.replace('41,', '42,')) : net.body;
    const arrival = mode === 'wrong heading' ? '<h1>Other</h1>' : net.article;
    const width = mode === 'insertion' ? 800 : 1280;
    simulateDocuments(cwd, document, arrival, false, {}, files, { width, height: 640 });
    // Observe only the isolated transport. The runner gets no report from
    // exploration and does not call the comparison or wait for it.
    appendFileSync(join(cwd, 'playwright.config.mjs'), [
      '', "import { writeFileSync } from 'node:fs';",
      'state.onRequest = () => {',
      '  const path = state.requests.at(-1);',
      '  if (path === ' + JSON.stringify(child) + ') writeFileSync("sample.json",',
      '    JSON.stringify([state.body, path, state.scripts[path].body]), { flag: "wx" });',
      '};',
    ].join('\n'));
    const run = replayExtraction(cwd);
    if (mode === 'unchanged') {
      const replay = await run;
      assert.equal(replay.unassisted.outcome, 'completed');
      assert.equal(replay.unassisted.confirmed.length, 1);
    } else {
      await assert.rejects(run, { code: 1, stdout: /^indeterminate / });
      const replay = replayResult(cwd);
      t.diagnostic(JSON.stringify({ mode, boundary: replay.boundary, rule: replay.scriptRule,
        reason: replay.unassisted.reason, commands: replay.commandCount, requests: replay.requests }));
      assert.deepEqual(replay.unassisted.confirmed, []);
      if (mode === 'wrong heading') assert.equal(replay.unassisted.reason, 'outcome');
      else {
        assert.equal(replay.commandCount, 1);
        if (mode === 'insertion') assert.equal(replay.boundary, 'scriptSource');
        else assert.equal(replay.scriptRule, 'response');
      }
    }
    const [markup, path, body] = JSON.parse(readFileSync(join(cwd, 'sample.json')));
    const observed = await read(markup, new URL(path, start).href, body);
    if (mode === 'changed record') assert.equal(observed.jointMatches, 0);
    else assert.deepEqual(observed, original);
  }
});
