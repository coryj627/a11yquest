import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { start, transport, simulateDocuments } from '../playwright/document-transport.mjs';
import { extract, replayExtraction, replayResult, temporary } from '../playwright/zip.mjs';
import { site } from '../playwright/site.mjs';
import { workspace } from '../../web/workspace.mjs';
import { trialGuest } from './guest-trial.mjs';
import { restriction } from '../../skills/a11yquest-playwright/scripts/restricted-article.mjs';

function author(t, root = temporary(t), guestMode = 'interactive') {
  const app = workspace(root, { allowDiscovery: true, prepared: [], guestMode });
  t.after(app.close);
  return app;
}

const brief = 'Go to Guides, find Alpine Trails and open the article.';
const assets = '<link rel="icon" href="/icon">' + Array.from({ length: 6 }, (_, i) =>
  '<link rel="stylesheet" media="all" href="' + (i % 2 ? 'https://assets.example.org' : '') +
  '/file' + i + '.css?v=1">').join('') +
  '<script src="/app.js"></script><script async src="https://assets.example.org/load.js"></script>' +
  '<script>document.addEventListener("click", e => e.preventDefault())</script>';
const page = (title, body = '') => '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  assets + '</head><body><form><input aria-label="Search"></form><main><h1>' +
  title + '</h1>' + body + '</main></body></html>';
const first = '<a class="entry" href="/article">Guides</a>';
const second = '<a class="title" href="/alpine">Alpine Trails</a>';
const home = page('Welcome', '<nav aria-label="Topics">' + first + '</nav>');
const index = page('Guides', '<ul><li>' + second + '</li></ul>');
const article = page('Alpine Trails');
const paths = ['/', '/article', '/alpine'];
const expected = [['Guides', start + 'article'], ['Alpine Trails', start + 'alpine']];

async function explore(t, make, pages = [home, index, article]) {
  const app = make(t);
  const net = Object.assign(transport(t.mock), {
    body: pages[0], article: pages[1], scripts: { '/alpine': { body: pages[2] } },
  });
  let current = await app('explorepreview', { url: start, restrictedArticle: true, brief });
  assert.equal(current.problem, undefined);
  assert.deepEqual(current.tasks, [brief]);
  assert.deepEqual(current.remaining.map(a => [a.kind, a.name, a.line]),
    expected.map(([name]) => ['link', name, 1]));
  assert.deepEqual(net.lookups, []);
  for (const i of paths.keys()) {
    assert.equal(current.status, i ? 'review' : 'start', current.reason);
    assert.deepEqual(current.coverage, restriction);
    assert.equal(current.interactive, undefined);
    if (i) assert.deepEqual([current.step.control.name, current.step.url], expected[i - 1]);
    const allow = () => app('exploreallow', { token: current.token });
    const result = await allow();
    await assert.rejects(allow());
    assert.deepEqual(net.requests, paths.slice(0, i + 1));
    assert(net.lookups.every(host => host === new URL(start).hostname + '.'));
    current = result;
    if (result.status === 'interrupted') break;
  }
  return { app, current };
}

async function save(t, make) {
  const { app, current } = await explore(t, make);
  assert.equal(current.status, 'complete', current.reason);
  assert.deepEqual(current.confirmed.map(s => [s.control.name, s.url, s.shows.name]),
    expected.map(([name, url]) => [name, url, name]));
  assert.equal(current.anchorNavigations, 2);
  const saved = await app('approve', { token: current.approve });
  assert.equal(saved.guestMode, 'restricted');
  const packet = app.handoff(saved.key);
  assert.equal(packet.guestMode, 'restricted');
  for (const item of [current, saved, packet]) assert.deepEqual(item.coverage, restriction);
  for (const step of packet.steps) {
    assert.equal(step.observed.verifiedInput, 'click');
    assert.equal(step.observed.keyboardActivation, 'unmeasured');
    assert.equal(step.observed.keyboardReachability, 'unmeasured');
  }
  t.diagnostic(JSON.stringify({ visit: current.status, requests: current.requests, elapsed: current.browserMs }));
  return async run => {
    const preview = await app('export', saved);
    assert.deepEqual(preview.coverage, restriction);
    assert.match(preview.filename, /^limited-/);
    const { cwd, contents } = await extract(run, app, preview);
    assert(!contents.includes('assets.example.org') && !contents.includes(assets));
    const { plan } = JSON.parse(readFileSync(join(cwd, 'replay.json')));
    assert.equal(plan.guestPolicy, 1);
    assert.deepEqual(plan.steps.map(s => [s.control.name, s.url]), expected);
    assert(readFileSync(join(cwd, 'README.txt'), 'utf8').includes(restriction.notice));
    return cwd;
  };
}

test('two restricted article clicks and destinations are checked again in a fresh ZIP', async t => {
  const download = await save(t, author);
  const cwd = await download(t);
  simulatedWorker(cwd, [home, index, article]);
  const result = await replayExtraction(cwd);
  assert.deepEqual(result.coverage, restriction);
  assert.deepEqual(result.unassisted, { outcome: 'limited', confirmed: ['step-1', 'step-2'] });
  assert.deepEqual(result.events.flatMap(e => e.commands.value ?? []).map(c => [c.input, c.dispatch]),
    [['goto', 'sent'], ['click', 'sent'], ['click', 'sent']]);
  assert.equal(result.anchorNavigations, 2);
  assert.equal(result.requests, 3);
  assert.deepEqual(workerPaths(cwd), paths);
  assert.equal(result.blockedRequests, 0);
  t.diagnostic(JSON.stringify({ replay: result.unassisted.outcome, requests: result.requests, elapsed: result.elapsedMs }));
});

function simulatedWorker(cwd, [body, listing, last], files = { '/alpine': { body: last } }) {
  simulateDocuments(cwd, body, listing, false, {}, files);
  appendFileSync(join(cwd, 'playwright.config.mjs'), `
import { writeFileSync } from 'node:fs';
// The CLI loads this configuration too. Only the worker that made the
// simulated lookup can create a receipt. Reject a second writer.
process.once('exit', () => state.lookups.length && writeFileSync('observed.json', JSON.stringify({
  lookups: state.lookups, requests: state.requests,
  hosts: state.connections.map(c => c.servername)
}), { flag: 'wx' }));
`);
}

function workerPaths(cwd) {
  const { lookups, requests, hosts } = JSON.parse(readFileSync(join(cwd, 'observed.json')));
  const host = new URL(start).hostname;
  assert.deepEqual([...new Set(lookups)], [host + '.']);
  assert.deepEqual(hosts, requests.map(() => host));
  return requests;
}

test('restricted replay stops at the first changed link or destination', async t => {
  const download = await save(t, author);
  for (const [name, position, changed, confirmed, count] of [
    ['renamed index link', 0, home.replace('Guides', 'Topics'), 0, 1],
    ['changed first address', 0, home.replace('/article', '/other'), 0, 1],
    ['same name outside navigation', 0, home.replace(first, '') + first, 0, 1],
    ['second first-page control', 0, home + '<button>Guides</button>', 0, 1],
    ['wrong index heading', 1, index.replace('Guides', 'Other'), 0, 2],
    ['second index heading', 1, index + '<h1>Extra</h1>', 0, 2],
    ['article link removed', 1, index.replace(second, ''), 1, 2],
    ['second article link', 1, index + second, 1, 2],
    ['external article address', 1, index.replace('/alpine', 'https://other.example.org/alpine'), 1, 2],
    ['article becomes a menu', 1, index.replace('class="title"', 'aria-haspopup="menu"'), 1, 2],
    ['changed article address', 1, index.replace('/alpine', '/other'), 1, 2],
    ['wrong article heading', 2, page('Other'), 1, 3],
    ['hidden article heading', 2, article.replace('<h1>', '<h1 hidden>'), 1, 3],
  ]) await t.test(name, async run => {
    const cwd = await download(run);
    simulatedWorker(cwd, [home, index, article].with(position, changed));
    await assert.rejects(replayExtraction(cwd));
    const result = replayResult(cwd);
    assert.equal(result.unassisted.outcome, 'indeterminate');
    assert.deepEqual(result.coverage, restriction);
    assert.deepEqual(result.unassisted.confirmed, ['step-1'].slice(0, confirmed));
    assert.deepEqual(workerPaths(cwd), paths.slice(0, count));
  });
});

test('missing browser evidence stops exploration even when the destination is correct', async t => {
  const make = await trialGuest(t, insert => {
    insert('restricted-article', "    if (event.reason !== 'anchorClick'", '    if (counts.anchorNavigations === 1) return;');
  });
  const { current } = await explore(t, make);
  assert.equal(current.status, 'interrupted');
  assert.equal(current.anchorNavigations, 1);
  assert.equal(current.confirmed.length, 1);
  assert.equal(current.approve, undefined);
});

test('a changed or omitted warning cannot authorize a ZIP visit', async t => {
  const download = await save(t, author);
  const cwd = await download(t);
  const filename = join(cwd, 'replay.json');
  const original = JSON.parse(readFileSync(filename));
  for (const change of [
    m => delete m.files['coverage.json'],
    m => delete m.files['journey.spec.mjs'],
    m => delete m.plan.coverage,
    m => { m.plan.coverage.keyboard = 'verified'; },
    m => { m.plan.guestPolicy = 2; },
    m => { m.plan.steps[1].url = start + 'other'; },
  ]) {
    const manifest = structuredClone(original);
    change(manifest);
    writeFileSync(filename, JSON.stringify(manifest));
    assert.throws(() => execFileSync(process.execPath, ['replay.mjs', '--allow-once', 'browser'],
      { cwd, stdio: 'pipe' }));
    assert(!existsSync(join(cwd, 'runs')));
  }
});

test('article mode refuses unsupported requests before lookup and honors a declined visit', async t => {
  const app = author(t);
  const net = transport(t.mock);
  for (const request of ['Go to Guides', brief + ' Never open Alpine Trails.', brief + ' Click Next.',
    brief.replace('Alpine Trails', 'the first result'), brief.replace('Guides', 'Checkout'),
    brief.replace('Guides', 'Guides using the header navigation'), brief.replace('find', 'search for')]) {
    const preview = await app('explorepreview', { url: start, restrictedArticle: true, brief: request });
    assert(preview.problem, request);
    const stopped = await app('exploreallow', { token: preview.token });
    assert.equal(stopped.status, 'interrupted');
    assert.equal(stopped.approve, undefined);
  }
  const draft = await app('explorepreview', { url: start, restrictedArticle: true, brief });
  await app('explorestop', { id: draft.id });
  await assert.rejects(app('exploreallow', { token: draft.token }));
  assert.deepEqual(net.lookups, []);
});

test('the article option is explicit and stays restricted when a saved version is revised and reopened', async t => {
  const root = temporary(t);
  const app = author(t, root);
  const net = Object.assign(transport(t.mock), {
    body: home, article: index.replace(second, second + '<a href="/forest">Forest Trails</a>'),
    scripts: { '/alpine': { body: article }, '/forest': { body: page('Forest Trails') } },
  });
  const plain = await app('explorepreview', { url: start, brief });
  assert.equal(plain.interactive, true);
  assert.equal(plain.coverage, undefined);
  await app('explorestop', { id: plain.id });
  for (const extra of [{ restrictedArticle: 1 }, { restrictedArticle: true, interactive: true }, { articlePolicy: 1 }]) {
    await assert.rejects(app('explorepreview', { url: start, brief, ...extra }));
  }
  assert.deepEqual(net.lookups, []);

  async function approve(host, preview, name) {
    let state = preview;
    for (const expected of [undefined, 'Guides', name]) {
      assert.deepEqual(state.coverage, restriction);
      assert.equal(state.interactive, undefined);
      assert.equal(state.step.control?.name, expected);
      state = await host('exploreallow', { token: state.token });
    }
    assert.equal(state.status, 'complete', state.reason);
    const saved = await host('approve', { token: state.approve });
    assert.deepEqual(saved.coverage, restriction);
    return saved;
  }
  const first = await approve(app, await app('explorepreview', { url: start, brief, restrictedArticle: true }), 'Alpine Trails');
  const next = author(t, root, 'restricted');
  const key = first.key;
  for (const request of ['Open Checkout instead', 'Open Guides instead', 'Open Forest Trails then submit instead',
    'Change Guides to Maps', 'Find Forest Trails', 'Open Alpine Trails instead', 'Open Forest Trails instead of Guides',
    'Instead of opening Other, open Forest Trails']) {
    await assert.rejects(next('revise', { key, request }));
  }
  await assert.rejects(next('revise', { key, request: 'Open Forest Trails instead', restrictedArticle: false }));
  await assert.rejects(next('interpretpreview', { key, request: 'Open Forest Trails instead' }));
  for (const request of ['Instead of opening Alpine Trails, open Forest Trails', 'Open Forest Trails instead of Alpine Trails',
    'Find Forest Trails and open the article instead']) {
    const proposal = await next('revise', { key, request });
    assert.deepEqual(proposal.tasks, [brief.replace('Alpine', 'Forest')]);
    await next('explorestop', { id: proposal.id });
  }
  assert.deepEqual(net.requests, paths);
  const change = await next('revise', { key, request: 'Open Forest Trails instead.' });
  assert.deepEqual(change.tasks, [brief.replace('Alpine', 'Forest')]);
  const revised = await approve(next, change, 'Forest Trails');
  assert.equal(revised.revision, 2);
  assert.deepEqual(net.requests, [...paths, '/', '/article', '/forest']);
  const reopened = author(t, root);
  assert.deepEqual((await reopened('home')).saved.map(s => [s.revision, s.limited]), [[2, true], [1, true]]);
  assert.equal((await reopened('open', first)).canRevise, false);
  for (const [version, title, last] of [[first, 'Alpine Trails', '/alpine'], [revised, 'Forest Trails', '/forest']]) {
    const packet = reopened.handoff(version.key);
    assert.deepEqual(packet.coverage, restriction);
    assert.deepEqual(packet.steps.map(s => s.control.name), ['Guides', title]);
    await assert.rejects(async () => reopened.handoff(version.key, { ...packet, coverage: undefined }));
    const preview = await reopened('export', version);
    assert.deepEqual(preview.coverage, restriction);
    assert(preview.filename.includes('revision-' + version.revision + '-'));
    const { cwd } = await extract(t, reopened, preview);
    simulatedWorker(cwd, [home, net.article, article], net.scripts);
    const result = await replayExtraction(cwd);
    assert.deepEqual(result.unassisted, { outcome: 'limited', confirmed: ['step-1', 'step-2'] });
    assert.deepEqual(result.coverage, restriction);
    assert.deepEqual(workerPaths(cwd), ['/', '/article', last]);
  }
});

test('a revision cannot redirect the first link, move the article or reuse its old destination', async t => {
  const app = author(t);
  const net = Object.assign(transport(t.mock), { body: home, article: index, scripts: { '/alpine': { body: article } } });
  let state = await app('explorepreview', { url: start, brief, restrictedArticle: true });
  for (const _ of paths) state = await app('exploreallow', { token: state.token });
  const { key } = await app('approve', { token: state.approve });
  const replacement = '<a href="/forest">Forest Trails</a>';
  for (const [body, listing, count] of [
    [home.replace('/article', '/other'), index, 1],
    [home, page('Guides', '<nav aria-label="Other">' + replacement + '</nav>'), 2],
    [home, index.replace('Alpine Trails', 'Forest Trails'), 2],
  ]) {
    const before = net.requests.length;
    Object.assign(net, { body, article: listing });
    state = await app('revise', { key, request: 'Change the article to Forest Trails' });
    for (let i = 0; i < count; i++) state = await app('exploreallow', { token: state.token });
    assert.equal(state.status, 'interrupted');
    assert.equal(state.reason, 'unrelated');
    assert.equal(state.approve, undefined);
    assert.deepEqual(net.requests.slice(before), paths.slice(0, count));
  }
  assert.equal((await app('home')).saved.length, 1);
});

test('local run and export preserve the limitation even when a history entry claims completion', async t => {
  const make = await trialGuest(t, (_, edit) => {
    edit('web/artifacts.mjs', '  const flags = [];', "  assert(process.emit('article-worker', dir));");
  });
  const { app, current } = await explore(t, make);
  const saved = await app('approve', { token: current.approve });
  let dir;
  process.once('article-worker', path => {
    dir = path;
    simulatedWorker(path, [home, index, article]);
  });
  const tested = await app('run', { token: saved.run });
  await assert.rejects(app('run', { token: saved.run }));
  assert.equal(tested.attempts[0].outcome, 'limited');
  assert.equal(tested.attempts[0].confirmed, 2);
  assert.deepEqual(tested.attempts[0].coverage, restriction);
  assert.deepEqual(workerPaths(dir), paths);
  const progress = async () => {
    const { cwd } = await extract(t, app, await app('export', saved));
    return JSON.parse(readFileSync(join(cwd, 'progress.json')))[0];
  };
  assert.deepEqual((await progress()).coverage, restriction);
  const summary = join(dir, 'summary.json');
  for (const change of [{ outcome: 'completed' }, { coverage: undefined }]) {
    writeFileSync(summary, JSON.stringify({ ...tested.attempts[0], ...change }));
    const reopened = await app('open', saved);
    assert.deepEqual(reopened.coverage, restriction);
    assert.equal(reopened.attempts[0].outcome, 'unknown');
    assert.deepEqual(await progress(), { target: 'browser', outcome: 'unknown' });
  }
});

test('the option cannot switch a controlled site or reuse a declined link permission', async t => {
  const { url, requests } = await site(t, () => home);
  const local = workspace(temporary(t), { allowDiscovery: true, prepared: [],
    fixture: { url, open: () => assert.fail('Unexpected visit') } });
  t.after(local.close);
  assert.equal((await local('home')).restrictedArticles, undefined);
  await assert.rejects(local('explorepreview', { url, restrictedArticle: true, brief }));
  assert.deepEqual(requests, []);

  const app = author(t);
  const net = Object.assign(transport(t.mock), { body: home, article: index });
  const preview = await app('explorepreview', { url: start, brief, restrictedArticle: true });
  const first = await app('exploreallow', { token: preview.token });
  const second = await app('exploreallow', { token: first.token });
  assert.equal(second.step.control.name, 'Alpine Trails');
  await app('explorestop', { id: second.id });
  await assert.rejects(app('exploreallow', { token: second.token }));
  assert.deepEqual(net.requests, paths.slice(0, 2));
  assert.deepEqual((await app('home')).saved, []);
});
