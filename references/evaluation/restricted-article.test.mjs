import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { start, transport, simulateDocuments } from '../playwright/document-transport.mjs';
import { extract, replayExtraction, replayResult } from '../playwright/zip.mjs';
import { reviewCoverage } from './withheld-guest.mjs';
import { trialGuest } from './guest-trial.mjs';
import { restrictedArticle, restriction } from './restricted-article.mjs';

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
  let current = await app('explorepreview', { url: start, brief });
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
  const make = await trialGuest(t, restrictedArticle);
  const download = await save(t, make);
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

function simulatedWorker(cwd, [body, listing, last]) {
  simulateDocuments(cwd, body, listing, false, {}, { '/alpine': { body: last } });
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
  const download = await save(t, await trialGuest(t, restrictedArticle));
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

test('missing browser evidence stops the trial even when the destination is correct', async t => {
  const make = await trialGuest(t, (insert, edit) => {
    restrictedArticle(insert, edit);
    insert('public-guest', "    if (event.reason !== 'anchorClick'", '    if (counts.anchorNavigations === 1) return;');
  });
  const { current } = await explore(t, make);
  assert.equal(current.status, 'interrupted');
  assert.equal(current.anchorNavigations, 1);
  assert.equal(current.confirmed.length, 1);
  assert.equal(current.approve, undefined);
});

test('a changed or omitted warning cannot authorize a ZIP visit', async t => {
  const download = await save(t, await trialGuest(t, restrictedArticle));
  const cwd = await download(t);
  const filename = join(cwd, 'replay.json');
  const original = JSON.parse(readFileSync(filename));
  for (const change of [
    m => delete m.files['coverage.json'],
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

test('the trial refuses unsupported requests before lookup and honors a declined visit', async t => {
  const app = (await trialGuest(t, restrictedArticle))(t);
  const net = transport(t.mock);
  for (const request of ['Go to Guides', brief + ' Never open Alpine Trails.', brief + ' Click Next.',
    brief.replace('Alpine Trails', 'the first result'), brief.replace('Guides', 'Checkout'),
    brief.replace('Guides', 'Guides using the header navigation'), brief.replace('find', 'search for')]) {
    const preview = await app('explorepreview', { url: start, brief: request });
    assert(preview.problem, request);
    const stopped = await app('exploreallow', { token: preview.token });
    assert.equal(stopped.status, 'interrupted');
    assert.equal(stopped.approve, undefined);
  }
  const draft = await app('explorepreview', { url: start, brief });
  await app('explorestop', { id: draft.id });
  await assert.rejects(app('exploreallow', { token: draft.token }));
  assert.deepEqual(net.lookups, []);
});

async function restrictedReview(t, site, text) {
  const { net, page, input, brief, press, heading } = await guestEditor(t, 1, { guestMode: 'restricted' });
  const read = await reader(page, 230);
  Object.assign(net, site);
  await input.fill(start);
  await brief.fill(text);
  await press('Review new site');
  for (const [title, action, count] of [
    ['Allow the starting visit?', 'Allow starting visit', 0],
    ['Allow action 1?', 'Allow this action', 1],
    ['Allow action 2?', 'Allow this action', 2],
    ['Review your new plan', 'Approve and save plan', 3],
    ['Revision 1 saved', 'Review export', 3],
    ['Review your export', 'Download journey ZIP', 3],
  ]) {
    await heading(title);
    const spoken = await read(action);
    assert.match(spoken, /Limited coverage[\s\S]*blocks page scripts and linked stylesheets[\s\S]*effect on each step is unknown[\s\S]*screen reader access were not tested/);
    assert(spoken.indexOf(action) > spoken.indexOf('access were not tested'));
    assert.deepEqual(net.requests, ['/', '/article', '/alpine'].slice(0, count));
    if (action !== 'Download journey ZIP') await press(action);
  }
}

test('keyboard and Virtual encounter the limited warning before each decision', t =>
  reviewCoverage(t, { body: home, article: index, scripts: { '/alpine': { body: article } } },
    brief, 0, restrictedArticle, restrictedReview));
