import assert from 'node:assert/strict';
import { mkdtempDisposableSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from '../references/ilts-04/node_modules/@playwright/test/index.mjs';
import { simulateDocuments, start, transport } from '../references/playwright/document-transport.mjs';
import { extract, replayExtraction } from '../references/playwright/zip.mjs';
import { protectInteractive } from '../skills/a11yquest-playwright/scripts/interactive.mjs';
import { render } from '../skills/a11yquest-playwright/scripts/generate.mjs';
import { run } from './artifacts.mjs';
import { workspace } from './workspace.mjs';

const type = 'application/x-javascript';
const asset = '/assets/swallow.js';
const tag = '<script defer src="' + asset + '"></script>';
const label = '<label hidden><input type="checkbox">Nesting</label>';
const reveal = 'document.querySelector("label").hidden=false; /* synthetic-marker */';
const script = (media = type, body = reveal) => ({ headers: { 'content-type': media }, body });
const brief = 'Check the Nesting checkbox';

function setup(t) {
  const net = transport(t.mock);
  net.body = tag + label;
  net.scripts = { [asset]: script() };
  const dir = mkdtempDisposableSync(join(tmpdir(), 'guest-script-'));
  const app = workspace(dir.path, { allowDiscovery: true });
  t.after(async () => { await app.close(); dir.remove(); });
  const preview = (text = brief) => app('explorepreview', { url: start, brief: text });
  const allow = ({ token }) => app('exploreallow', { token });
  const explore = async text => allow(await preview(text));
  return { net, app, preview, allow, explore, root: dir.path };
}

// Independent browser comparison. Serve the supplied content type unchanged,
// with nosniff, without using the a11yQuest guard or any external network.
test('Chromium accepts the compatibility type under nosniff and refuses plain text', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true, serviceWorkers: 'block' });
  for (const media of ['text/javascript', type, 'text/plain']) {
    await page.route('**/*', route => route.fulfill(route.request().url() === start
      ? { contentType: 'text/html', body: tag + label }
      : { headers: { 'content-type': media, 'x-content-type-options': 'nosniff' }, body: reveal }), { times: 2 });
    await page.goto(start);
    assert.equal(await page.getByRole('checkbox', { name: 'Nesting' }).isVisible(), media !== 'text/plain', media);
  }
});

test('one guest decision supports the compatibility type and independent ZIP verification', async t => {
  const { app, net, preview, allow, root } = setup(t);
  const visit = await preview();
  assert.deepEqual(net.lookups, []);
  const result = await allow(visit);
  assert.equal(result.status, 'complete', result.boundary);
  assert.equal(result.confirmed[0].check, 'checked');
  assert.equal(result.legacyScripts, 1);
  await assert.rejects(allow(visit));
  assert.deepEqual(net.requests, ['/', asset]);
  assert(net.connections.every(c => c.method === 'GET' && !c.headers.Cookie && !c.headers.Authorization));
  const saved = await app('approve', { token: result.approve });
  assert.equal(saved.usesLegacyScripts, true);
  const offline = workspace(root);
  const { cwd, contents } = await extract(t, offline, await offline('export', saved));
  assert.match(readFileSync(join(cwd, 'README.txt'), 'utf8'), /external scripts/);
  const record = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  assert.equal(Object.keys(record.plan.scripts[0]).length, 1);
  for (const scripts of [null, [], [null, null], [{}], [{ address: 'invalid' }], [{ ['a'.repeat(64)]: 'raw' }]]) {
    assert.throws(() => render({ ...record.plan, scripts }));
  }
  simulateDocuments(cwd, net.body, '', false, {}, net.scripts);
  const replay = await replayExtraction(cwd);
  assert.equal(replay.unassisted.outcome, 'completed');
  assert.equal(replay.requests, 2);
  for (const value of [result, record, offline.handoff(saved.key), contents.toString(), replay]) {
    assert.doesNotMatch(JSON.stringify(value), /swallow\.js|synthetic-marker/);
  }
});

test('only the requested alias and the existing optional UTF-8 parameter are supported', async t => {
  const { net, explore } = setup(t);
  for (const media of ['APPLICATION/X-JAVASCRIPT', type + '; charset=UTF-8', 'text/javascript', 'application/ecmascript']) {
    net.scripts[asset] = script(media);
    const result = await explore();
    assert.equal(result.status, 'complete', media);
  }
  for (const media of ['', 'text/plain', 'text/html', 'text/x-javascript', 'application/x-ecmascript',
    type + '2', type + '+json', type + '; charset=latin1', type + ';charset=utf-8;foo=bar',
    type + ';charset=utf-8;charset=utf-8', type + ',text/plain']) {
    net.scripts[asset] = script(media);
    const result = await explore();
    assert.equal(result.boundary, 'response', media);
    assert.equal(result.approve, undefined);
  }
  for (const extra of [{ status: 302 }, { distinct: [type, 'text/plain'] },
    ...[{ location: start }, { refresh: '0' }, { 'content-disposition': 'attachment' },
      { 'content-encoding': 'gzip' }].map(headers => ({ headers: { ...script().headers, ...headers } }))]) {
    net.scripts[asset] = { ...script(), ...extra };
    assert.equal((await explore()).boundary, 'response');
  }
  net.scripts[asset] = script(type, ' '.repeat(2 * 1024 * 1024 + 1));
  assert.equal((await explore()).boundary, 'size');
});

test('script errors, blocked operations and out-of-scope requests cannot confirm a visible control', async t => {
  const { net, explore } = setup(t);
  net.body = tag + label.replace(' hidden', '');
  for (const code of ['throw Error("private-marker")', 'const =', 'void localStorage.length', 'fetch("/private-marker")',
    'window.open("/private-marker")', 'document.body.append(document.createElement("iframe"))']) {
    net.requests.length = 0;
    net.headers = code.includes('localStorage') ? { 'content-security-policy': 'sandbox allow-scripts' } : {};
    net.scripts[asset] = script(type, code);
    const result = await explore();
    assert.equal(result.reason, 'boundary', code);
    assert.equal(result.approve, undefined);
    assert.deepEqual(net.requests, ['/', asset]);
    assert.doesNotMatch(JSON.stringify(result), /swallow\.js|private-marker/);
  }
  net.scripts[asset] = script();
  for (const path of [asset + '?a=b', '/other.bin', '/checkout/buy.js', 'https://other.example.org/file.js']) {
    net.body = tag.replace(asset, path) + label;
    net.requests.length = 0;
    assert.equal((await explore()).reason, 'boundary');
    assert.deepEqual(net.requests, ['/']);
  }
  net.body = '<link rel="stylesheet" href="/theme.css">' + label;
  net.scripts['/theme.css'] = script();
  assert.equal((await explore()).boundary, 'response');
  net.headers = { 'content-type': type };
  assert.equal((await explore()).boundary, 'response');
});

test('a legacy script stays bound to its page, media type, contents and independently checked control', async t => {
  const { app, net, explore, root } = setup(t);
  const page = '<h1>Meadow</h1>' + tag + label;
  net.body = '<a href="/article">Meadow</a>';
  net.article = page;
  const result = await explore('Follow Meadow, then check the Nesting checkbox');
  assert.equal(result.status, 'complete', result.reason);
  await app('approve', { token: result.approve });
  const record = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  assert.equal(record.plan.scripts[0], null);
  for (const [name, home, detail, response, requests] of [
    ['unchanged', net.body, page, script(), 3],
    ['changed', net.body, page, script(type, reveal + '/*changed*/'), 3],
    ['type', net.body, page, script('text/javascript'), 3],
    ['address', net.body, page.replace(asset, '/replaced.js'), script(), 2],
    ['removed', net.body, page.replace(tag, '').replace(' hidden', ''), script(), 2],
    ['added', net.body, page + tag.replace(asset, '/other.js'), script(), undefined],
    ['wrongPage', tag + net.body, page, script(), 2],
    ['label', net.body, page.replace('Nesting', 'Foraging'), script(), 3],
    ['effect', net.body, page.replace('<input ', '<input onclick="return false" '), script(), 3],
    ['exception', net.body, page + '<script>throw Error("private-marker")</script>', script(), undefined],
  ]) {
    const dir = join(root, name);
    mkdirSync(dir, { mode: 0o700 });
    simulateDocuments(dir, home, detail, false, {}, { [asset]: response });
    const replay = await run(record, 'browser', dir);
    assert.equal(replay.outcome, name === 'unchanged' ? 'completed' : 'indeterminate', name);
    const runs = join(dir, 'runs');
    const log = JSON.parse(readFileSync(join(runs, readdirSync(runs).find(f => f.endsWith('.json')))));
    if (requests !== undefined) assert.equal(log.requests, requests, name);
    if (['type', 'changed', 'address', 'added', 'removed', 'wrongPage'].includes(name)) {
      assert.equal(log.boundary, 'scriptChanged', name);
    }
    assert.doesNotMatch(JSON.stringify(log), /swallow\.js|synthetic-marker|private-marker/);
  }
});

test('an old interactive approval retains its original script response boundary', async t => {
  const { app, net, explore, root } = setup(t);
  net.scripts[asset] = script('application/javascript');
  const result = await explore();
  await app('approve', { token: result.approve });
  const record = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  delete record.plan.storagePolicy;
  delete record.plan.scripts;
  assert.doesNotMatch(render(record.plan), /legacyScript|scriptChecks/);
  const dir = join(root, 'previous');
  mkdirSync(dir, { mode: 0o700 });
  simulateDocuments(dir, net.body, '', false, {}, { [asset]: script() });
  const replay = await run(record, 'browser', dir);
  assert.equal(replay.outcome, 'indeterminate');
  assert.equal(replay.confirmed, 0);
});

test('the guest guard forwards the original type with nosniff and strips response credentials', async t => {
  const net = transport(t.mock);
  const media = type + '; charset=UTF-8';
  net.body = tag + label;
  net.scripts = { [asset]: script(media) };
  net.scripts[asset].headers['set-cookie'] = 'sample=value';
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true, serviceWorkers: 'block', acceptDownloads: false });
  const guard = await protectInteractive(page, start, { blockedRequests: 0 });
  const response = page.waitForResponse(r => r.request().resourceType() === 'script');
  await page.goto(await guard.begin());
  guard.confirm();
  const headers = await (await response).allHeaders();
  assert.equal(headers['content-type'], media);
  assert.equal(headers['x-content-type-options'], 'nosniff');
  assert.equal(headers['set-cookie'], undefined);
  assert.deepEqual(await page.context().cookies(), []);
  assert.equal(await page.getByRole('checkbox', { name: 'Nesting' }).isVisible(), true);
});

test('a companion script on a compatibility page must still match before replay can use it', async t => {
  const { app, net, explore, root } = setup(t);
  net.body = tag + '<script src="/color.js"></script>' + label;
  net.scripts['/color.js'] = script('text/javascript', 'document.title="Field";');
  const result = await explore();
  assert.equal(result.status, 'complete', result.boundary);
  await app('approve', { token: result.approve });
  const record = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  assert.equal(Object.keys(record.plan.scripts[0]).length, 2);
  net.scripts['/color.js'].body += '/* new build */';
  const dir = join(root, 'companion');
  mkdirSync(dir, { mode: 0o700 });
  simulateDocuments(dir, net.body, '', false, {}, net.scripts);
  const replay = await run(record, 'browser', dir);
  assert.equal(replay.outcome, 'indeterminate');
  assert.equal(replay.confirmed, 0);
});
