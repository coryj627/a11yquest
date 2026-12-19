import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { simulateDocuments, start, transport } from '../references/playwright/document-transport.mjs';
import { extract, replayExtraction, temporary } from '../references/playwright/zip.mjs';
import { render } from '../skills/a11yquest-playwright/scripts/generate.mjs';
import { run } from './artifacts.mjs';
import { workspace } from './workspace.mjs';

const home = `<a href="/article">Woodland</a>
  <script>
    if (localStorage.length || sessionStorage.length || document.cookie) throw Error("unexpected-state");
    localStorage.setItem("trail", "local-marker");
    sessionStorage.setItem("trail", "session-marker");
    document.cookie = "trail=cookie-marker; Secure; SameSite=Strict";
  </script>`;
const article = `<h1>Woodland</h1><label hidden><input type="checkbox">Evergreen</label>
  <script>
    if (localStorage.trail === "local-marker" && sessionStorage.trail === "session-marker"
        && document.cookie === "trail=cookie-marker") document.querySelector("label").hidden = false;
  </script>`;
const privateData = /local-marker|session-marker|cookie-marker|unexpected-state|server-marker/;

function setup(t) {
  const net = transport(t.mock);
  Object.assign(net, { body: home, article, headers: { 'set-cookie': 'server=server-marker; Secure' } });
  const root = temporary(t);
  const app = workspace(root, { allowDiscovery: true });
  t.after(() => app.close());
  const preview = () => app('explorepreview', { url: start, brief: 'Follow Woodland, then check the Evergreen checkbox' });
  const allow = ({ token }, signal) => app('exploreallow', { token }, signal);
  const explore = async () => allow(await preview());
  return { net, root, app, preview, allow, explore };
}

test('native storage lasts across approved navigation, never across visits or an independent ZIP run', async t => {
  const { net, root, app, preview, allow, explore } = setup(t);
  const visit = await preview();
  assert.deepEqual(net.lookups, []);
  assert.equal(visit.storagePolicy, 1);
  const result = await allow(visit);
  assert.equal(result.status, 'complete', result.boundary);
  assert.deepEqual(result.confirmed.map(step => step.check), ['destination', 'checked']);
  await assert.rejects(allow(visit));
  assert.deepEqual((await app('home')).saved, []);
  const saved = await app('approve', { token: result.approve });
  assert.deepEqual(saved.attempts, []);
  assert.equal((await explore()).status, 'complete');
  assert.deepEqual(net.requests, ['/', '/article', '/', '/article']);
  for (const { method, headers } of net.connections) {
    assert.equal(method, 'GET');
    assert.deepEqual(Object.keys(headers).sort(), ['Accept', 'Accept-Encoding', 'Host']);
  }
  const { cwd, contents } = await extract(t, app, await app('export', saved));
  assert.match(readFileSync(join(cwd, 'README.txt'), 'utf8'), /temporary storage/);
  simulateDocuments(cwd, home, article);
  const replay = await replayExtraction(cwd);
  assert.equal(replay.unassisted.outcome, 'completed');
  assert.equal(replay.requests, 2);
  assert.equal(replay.modelCalls, 0);
  for (const value of [result, saved, app.handoff(saved.key), contents.toString(), replay]) {
    assert.doesNotMatch(JSON.stringify(value), privateData);
  }
  for (const file of readdirSync(root, { recursive: true }).filter(name => name.endsWith('.json'))) {
    assert.doesNotMatch(readFileSync(join(root, file), 'utf8'), privateData);
  }
});

test('a stricter site sandbox and real exceptions still stop even with a visible target', async t => {
  const { net, explore } = setup(t);
  for (const restricted of [true, false]) {
    net.headers = restricted ? { 'content-security-policy': 'sandbox allow-scripts' } : {};
    net.body = restricted ? home : home + '<script>throw Error(sessionStorage.trail)</script>';
    const result = await explore();
    assert.equal(result.boundary, 'scriptError');
    assert.equal(result.approve, undefined);
    assert.doesNotMatch(JSON.stringify(result), privateData);
    assert.deepEqual(net.requests, ['/']);
    net.requests.length = 0;
  }
  net.body = home;
  assert.equal((await explore()).status, 'complete');
});

test('cancelling after a storage write discards the session and consumes the grant', async t => {
  const { net, preview, allow, explore } = setup(t);
  const visit = await preview();
  const controller = new AbortController();
  net.onRequest = () => {
    if (net.requests.at(-1) === '/article') net.hold = () => controller.abort();
  };
  const result = await allow(visit, controller.signal);
  assert.deepEqual(net.requests, ['/', '/article']);
  assert.equal(result.reason, 'cancelled');
  assert.equal(result.approve, undefined);
  await assert.rejects(allow(visit));
  net.onRequest = net.hold = undefined;
  assert.equal((await explore()).status, 'complete');
});

test('storage on a second page gives no authority for another operation or request', async t => {
  const { net, explore } = setup(t);
  for (const operation of [
    "fetch('/data?trail=' + sessionStorage.trail)", "fetch('/' + localStorage.trail)", "window.open('/other')", "location.href='/other'",
    "document.body.append(document.createElement('iframe'))", "document.forms[0].submit()",
    "new Worker('/worker.js')", "new SharedWorker('/shared.js')", "navigator.serviceWorker.register('/asset.js')",
    "navigator.sendBeacon('/beacon', localStorage.trail)",
  ]) {
    net.requests.length = 0;
    net.article = article + '<form></form><script>' + operation + '</script>';
    const result = await explore();
    assert.equal(result.reason, 'boundary', operation);
    assert.equal(result.approve, undefined);
    assert.deepEqual(net.requests, ['/', '/article'], operation);
    assert.doesNotMatch(JSON.stringify(result), privateData);
  }
});

test('replay verifies the requested action again and preserves the sandbox of an earlier approval', async t => {
  const { app, root, explore } = setup(t);
  const result = await explore();
  const saved = await app('approve', { token: result.approve });
  const record = JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  assert.equal(record.plan.storagePolicy, 1);
  assert.equal(saved.storagePolicy, 1);
  const receipt = name => JSON.parse(readFileSync(join(root, 'exploration-' + result.id, name + '.json')));
  assert.equal(receipt('started').storagePolicy, 1);
  assert.equal(receipt('finished').storagePolicy, 1);
  assert.equal(record.source.storagePolicy, 1);
  assert.equal(app.handoff(saved.key).storagePolicy, 1);
  for (const storagePolicy of [null, 0, 2, true, '1', {}]) assert.throws(() => render({ ...record.plan, storagePolicy }));
  const prior = structuredClone(record);
  delete prior.plan.storagePolicy;
  assert.doesNotMatch(render(prior.plan), /allow-same-origin/);
  for (const [name, revision, page] of [
    ['prior', prior, article],
    ['missing', record, article.replace('Evergreen', 'Deciduous')],
    ['ineffective', record, article.replace('<input ', '<input onclick="return false" ')],
    ['operation', record, article + '<script>fetch("/" + localStorage.trail)</script>'],
    ['worker', record, article + '<script>new Worker("/worker.js")</script>'],
    ['registration', record, article + '<script>navigator.serviceWorker.register("/asset.js")</script>'],
    ['exception', record, article + '<script>throw Error(sessionStorage.trail)</script>'],
  ]) {
    const dir = join(root, name);
    mkdirSync(dir, { mode: 0o700 });
    simulateDocuments(dir, home, page);
    const replay = await run(revision, 'browser', dir);
    assert.equal(replay.outcome, 'indeterminate', name);
    const runs = join(dir, 'runs');
    const log = JSON.parse(readFileSync(join(runs, readdirSync(runs).find(f => f.endsWith('.json')))));
    assert.equal(log.requests, name === 'prior' ? 1 : 2, name);
    if (name === 'prior' || name === 'exception') assert.equal(log.boundary, 'scriptError');
    assert.doesNotMatch(JSON.stringify(log), privateData);
  }
});

test('an inherited storage state or CSP bypass stops the exported test before any lookup', async t => {
  const { app, explore } = setup(t);
  const saved = await app('approve', { token: (await explore()).approve });
  for (const contextOptions of [{ storageState: { cookies: [], origins: [
    { origin: new URL(start).origin, localStorage: [{ name: 'trail', value: 'local-marker' }] },
  ] } }, { bypassCSP: true }]) {
    const { cwd } = await extract(t, app, await app('export', saved));
    simulateDocuments(cwd, home, article);
    const config = join(cwd, 'playwright.config.mjs');
    writeFileSync(config, readFileSync(config, 'utf8').replace('export default {};', [
      'import { writeFileSync } from "node:fs";',
      'state.onLookup = () => writeFileSync("lookup", "unexpected");',
      'export default ' + JSON.stringify({ use: { contextOptions } }) + ';',
    ].join('\n')));
    await assert.rejects(replayExtraction(cwd), /Missing or conflicting evidence/);
    assert(!readdirSync(cwd).includes('lookup'));
    assert(!readdirSync(join(cwd, 'runs')).some(file => file.endsWith('.used') || file.endsWith('.json')));
  }
});
