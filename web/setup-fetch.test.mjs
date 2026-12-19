import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { simulateDocuments, start, transport } from '../references/playwright/document-transport.mjs';
import { extract, replayExtraction, temporary } from '../references/playwright/zip.mjs';
import { render } from '../skills/a11yquest-playwright/scripts/generate.mjs';
import { setupFetch } from '../skills/a11yquest-playwright/scripts/setup-fetch.mjs';
import { run } from './artifacts.mjs';
import { workspace } from './workspace.mjs';

const path = '/background-marker?view=private-marker';
const control = '<label><input type="checkbox">Wetlands</label>';
const request = 'fetch("' + path + '")';
const script = code => '<script>' + code + '</script>';
const optional = control.replace('<label>', '<label hidden>') +
  script(request + '.catch(() => document.querySelector("label").hidden=false)');
const privateData = /background-marker|private-marker|error-marker/;

function setup(t) {
  const net = transport(t.mock);
  net.body = optional;
  const root = temporary(t);
  const app = workspace(root, { allowDiscovery: true });
  t.after(() => app.close());
  const preview = (brief = 'Check the Wetlands checkbox') => app('explorepreview', { url: start, brief });
  const allow = ({ token }, signal) => app('exploreallow', { token }, signal);
  const explore = async brief => allow(await preview(brief));
  const record = () => JSON.parse(readFileSync(join(root, readdirSync(root).find(f => f.startsWith('d-')))));
  return { net, root, app, preview, allow, explore, record };
}

test('a handled setup denial reveals the requested control in one visit and a fresh ZIP replay', async t => {
  const { net, app, root, preview, allow, record } = setup(t);
  const visit = await preview();
  assert.deepEqual(net.lookups, []);
  const result = await allow(visit);
  assert.equal(result.status, 'complete', result.boundary);
  assert.equal(result.withheldFetches, 1);
  assert.equal(result.blockedRequests, 0);
  assert.equal(result.confirmed[0].check, 'checked');
  assert.deepEqual(net.requests, ['/']);
  assert.equal(net.lookups.length, 2);
  await assert.rejects(allow(visit));
  assert.deepEqual((await app('home')).saved, []);
  const saved = await app('approve', { token: result.approve });
  assert.deepEqual(saved.attempts, []);
  assert.equal(saved.withheldFetches, 1);
  const offline = workspace(root);
  assert.equal(offline.handoff(saved.key).withheldFetches, 1);
  const exported = await offline('export', saved);
  assert.equal(exported.withheldFetches, 1);
  const { cwd, contents } = await extract(t, offline, exported);
  assert.match(readFileSync(join(cwd, 'README.txt'), 'utf8'), /background request/);
  simulateDocuments(cwd, optional);
  const replay = await replayExtraction(cwd);
  assert.equal(replay.unassisted.outcome, 'completed');
  assert.equal(replay.withheldFetches, 1);
  assert.equal(replay.requests, 1);
  assert.equal(replay.modelCalls, 0);
  for (const value of [result, saved, record(), offline.handoff(saved.key), contents.toString(), replay]) {
    assert.doesNotMatch(JSON.stringify(value), privateData);
  }
  for (const file of readdirSync(root, { recursive: true }).filter(name => name.endsWith('.json'))) {
    assert.doesNotMatch(readFileSync(join(root, file), 'utf8'), privateData);
  }
});

test('a denied request cannot replace necessary data or hide a script failure', async t => {
  const { net, explore } = setup(t);
  const caught = script(request + '.catch(() => {})');
  for (const [html, boundary] of [
    [script(request + '.then(() => document.body.innerHTML=' + JSON.stringify(control) + ').catch(() => {})'), false],
    [control + control + caught, false],
    [control.replace('<input ', '<input onclick="return false" ') + caught, false],
    [control + script(request), true],
    [control + script(request + '.catch(() => {throw Error("error-marker")})'), true],
    [control + script('addEventListener("unhandledrejection",e=>e.preventDefault());' + request), true],
    [control + script('console.warn=()=>{};onunhandledrejection=e=>e.preventDefault();' + request), true],
    [control + script(request + '.catch(() => {}); throw Error("error-marker")'), true],
  ]) {
    net.requests.length = 0;
    net.body = html;
    const result = await explore();
    assert.equal(result.status, 'interrupted');
    assert.equal(result.approve, undefined);
    if (boundary) assert.equal(result.reason, 'boundary');
    else assert.equal(result.withheldFetches, 1);
    assert.deepEqual(net.requests, ['/']);
    assert.doesNotMatch(JSON.stringify(result), privateData);
  }
});

test('denial never covers a repeat request, another origin, an unsafe path or an active operation', async t => {
  const { net, explore } = setup(t);
  const caught = request + '.catch(() => {})';
  for (const code of [
    caught + ';' + caught, caught.replace(path, '/background-marker'),
    caught.replace(path, 'https://other.example.org' + path),
    caught.replace(path, '/checkout' + path), caught.replace(path, '/login' + path),
    caught.replace(path, path + 'x'.repeat(2050)),
    'fetch("' + path + '",{method:"POST"}).catch(()=>{})',
    'fetch("' + path + '",{headers:{Authorization:"private-marker"}}).catch(()=>{})',
    'const x=new XMLHttpRequest(); x.open("GET","' + path + '"); x.send()',
    caught + ';const x=new XMLHttpRequest(); x.open("GET","' + path + '"); x.onerror=()=>{}; x.send()',
    'location.href="' + path + '"', caught + ';window.open("/other")',
    caught + ';document.body.append(document.createElement("iframe"))',
  ]) {
    net.requests.length = 0;
    net.body = control + script(code);
    const result = await explore();
    assert.equal(result.reason, 'boundary', code);
    assert.equal(result.approve, undefined);
    assert.deepEqual(net.requests, ['/']);
    assert.doesNotMatch(JSON.stringify(result), privateData);
  }
  net.body = Array.from({ length: 63 }, (_, i) =>
    '<link rel="stylesheet" href="/palette?scheme=color' + i + '">').join('') + optional;
  assert.equal((await explore()).boundary, 'limit');
});

test('an action and the next page cannot reopen the setup window, even with a rejection handler', async t => {
  const { net, explore } = setup(t);
  const caught = request + '.catch(() => {})';
  const link = '<a href="/article">Trails</a>';
  const detail = '<h1>Trails</h1>' + control;
  for (const [home, article, sent] of [
    [control + script('document.querySelector("input").onclick=()=>' + caught), null, ['/']],
    [link + script('document.querySelector("a").onclick=()=>' + caught), detail, ['/']],
    [link, detail + script(caught), ['/', '/article']],
  ]) {
    net.body = home;
    net.article = article;
    net.requests.length = 0;
    const result = await explore(article ? 'Follow Trails, then check the Wetlands checkbox' : undefined);
    assert.equal(result.reason, 'boundary');
    assert.equal(result.approve, undefined);
    assert.equal(result.boundary, 'fetchLate');
    assert.deepEqual(net.requests, sent);
  }
});

test('cancelling a visit during the fallback stops further work and spends the grant', async t => {
  const { net, preview, allow, explore } = setup(t);
  const controller = new AbortController();
  net.body = control + script(request + '.catch(() => document.head.append(Object.assign(' +
    'document.createElement("script"), {src:"/fallback.js"})))');
  net.onRequest = () => { if (net.requests.at(-1) === '/fallback.js') net.hold = () => controller.abort(); };
  const visit = await preview();
  const result = await allow(visit, controller.signal);
  assert.equal(result.reason, 'cancelled');
  assert.deepEqual(net.requests, ['/', '/fallback.js']);
  assert.equal(result.approve, undefined);
  await assert.rejects(allow(visit));
  net.hold = net.onRequest = undefined;
  net.body = optional;
  assert.equal((await explore()).status, 'complete');
});

test('replay requires the same denial and independently checks the control and its effect', async t => {
  const { app, root, explore, record } = setup(t);
  await app('approve', { token: (await explore()).approve });
  const saved = record();
  assert.equal(saved.plan.fetchDigests.length, 1);
  assert.match(saved.plan.fetchDigests[0], /^[a-f0-9]{64}$/);
  assert.deepEqual(saved.plan.fetchDigests, saved.fetchDigests);
  const prior = structuredClone(saved);
  delete prior.plan.fetchDigests;
  assert.doesNotMatch(render(prior.plan), /setupFetch|fetchChanged/);
  for (const fetchDigests of [1, true, null, path, [], [path], ['a'.repeat(63)], ['a'.repeat(64), 'a'.repeat(64)],
    Array.from({ length: 64 }, (_, i) => String(i).padStart(64, '0'))]) {
    assert.throws(() => render({ ...saved.plan, fetchDigests }));
  }
  assert.throws(() => render({ ...saved.plan, storagePolicy: undefined }));
  const caught = script(request + '.catch(() => {})');
  for (const [name, revision, html, boundary] of [
    ['previous', prior, optional, 'query'],
    ['removed', saved, control, 'fetchChanged'],
    ['address', saved, control + caught.replace('background-marker', 'changed'), 'fetchChanged'],
    ['query', saved, control + caught.replace('private-marker', 'changed'), 'fetchChanged'],
    ['repeated', saved, optional + caught, 'fetchRepeated'],
    ['unhandled', saved, control + script(request), 'scriptError'],
    ['quiet', saved, control + script('console.warn=()=>{};onunhandledrejection=e=>e.preventDefault();' + request), 'scriptError'],
    ['exception', saved, control + script(request + '.catch(()=>{throw Error("error-marker")})')],
    ['missing', saved, optional.replace('Wetlands', 'Desert')],
    ['checked', saved, optional.replace('<input ', '<input checked ')],
    ['effect', saved, optional.replace('<input ', '<input onclick="return false" ')],
    ['action', saved, optional + script('document.querySelector("input").onclick=()=>' + request + '.catch(()=>{})')],
  ]) {
    const dir = join(root, name);
    mkdirSync(dir, { mode: 0o700 });
    simulateDocuments(dir, html);
    const replay = await run(revision, 'browser', dir);
    assert.equal(replay.outcome, 'indeterminate', name);
    assert.equal(replay.confirmed, 0, name);
    const runs = join(dir, 'runs');
    const log = JSON.parse(readFileSync(join(runs, readdirSync(runs).find(f => f.endsWith('.json')))));
    assert.equal(log.requests, 1, name);
    if (boundary) {
      assert.equal(log.boundary, boundary, name);
      assert.equal(log.commandCount, 1, name);
    }
    assert.doesNotMatch(JSON.stringify(log), privateData);
  }
});

test('several distinct setup denials must match as a set, regardless of request order', async t => {
  const { app, net, explore, root, record } = setup(t);
  const second = script('fetch("/conditions?weather=private-marker&day=3").catch(()=>{})');
  net.body = optional + second;
  const result = await explore();
  assert.equal(result.withheldFetches, 2);
  assert.deepEqual(net.requests, ['/']);
  const saved = await app('approve', { token: result.approve });
  assert.equal(saved.withheldFetches, 2);
  const { cwd, contents } = await extract(t, app, await app('export', saved));
  assert.doesNotMatch(contents.toString(), privateData);
  simulateDocuments(cwd, second + optional);
  const replay = await replayExtraction(cwd);
  assert.equal(replay.unassisted.outcome, 'completed');
  assert.equal(replay.withheldFetches, 2);
  assert.equal(replay.requests, 1);
  for (const [name, html] of [
    ['fewer', optional],
    ['substitution', optional + second.replace('day=3', 'day=4')],
    ['additional', optional + second + second.replace('day=3', 'day=5')],
  ]) {
    const dir = join(root, name);
    mkdirSync(dir, { mode: 0o700 });
    simulateDocuments(dir, html);
    const failure = await run(record(), 'browser', dir);
    assert.equal(failure.outcome, 'indeterminate', name);
    assert.equal(failure.commands, 1, name);
  }
});

test('a changed full address stops before checking protected words in its path', () => {
  const counts = {};
  const guard = setupFetch(null, counts, (ok, boundary, resource) => {
    if (!ok) {
      Object.assign(counts, { boundary, resource });
      throw new Error('Outside guest scope');
    }
  }, () => assert.fail('The exact address failed first'));
  guard.forOutcome();
  guard.blockMenuBag();
  const url = new URL('/bag?view=private-marker', start);
  const request = {
    resourceType: () => 'xhr', isNavigationRequest: () => false,
    postDataBuffer: () => null, headers: () => ({}), url: () => url.href + '&other=private-marker',
  };
  assert.throws(() => guard.withhold({ request: () => request }, url), /Outside guest scope/);
  assert.deepEqual(counts, { resource: 'xhr', boundary: 'path', pathRule: 'exactAddress' });
  assert.deepEqual(guard.digests, []);
});
