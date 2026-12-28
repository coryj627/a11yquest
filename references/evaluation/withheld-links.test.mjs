// #353 and #355. No deployment artifacts or prior visit. Only disposable copies and
// simulated DNS/HTTPS, including in the worker running each extracted ZIP.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { hash } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { openGuest } from '../../web/discovery.mjs';
import { workspace } from '../../web/workspace.mjs';
import { start, transport, simulateDocuments } from '../playwright/document-transport.mjs';
import { extract, replayExtraction, replayResult, temporary } from '../playwright/zip.mjs';
import { limitedCoverage } from './limited-coverage.mjs';
import { trialGuest } from './guest-trial.mjs';
import { configure, reviewCoverage } from './withheld-guest.mjs';

const brief = 'Go to Guides, find Alpine Trails and open the article.';
const external = 'https://assets.example.org/extra.js';
const declaration = '<script src="' + external + '"></script>';
const first = '<h1>Home</h1><a href="/article">Guides</a>';
const home = declaration + first;
const listing = '<h1>Guides</h1><a href="/alpine">Alpine Trails</a>';
const article = '<h1>Alpine Trails</h1>';
const route = ['/', '/article', '/alpine'];

function documents({ body = home, index = listing, last = article, forest = false } = {}) {
  if (forest) return { body, article: listing + '<a href="/forest">Forest Trails</a>',
    scripts: { '/alpine': { body: article }, '/forest': { body: '<h1>Forest Trails</h1>' } } };
  return { body, article: index, scripts: { '/alpine': { body: last } } };
}

function checkHost(net, paths) {
  assert.deepEqual(net.requests, paths);
  assert.deepEqual([...new Set(net.lookups)], [new URL(start).hostname + '.']);
  assert.deepEqual(net.connections.map(c => c.servername), paths.map(() => new URL(start).hostname));
}

async function explore(t, app, options = {}) {
  const net = Object.assign(options.net ?? transport(t.mock), documents(options));
  const preview = await app('explorepreview', { url: start, brief });
  assert.equal(preview.problem, undefined);
  assert.deepEqual(net.lookups, []);
  if (!options.standard) process.once('trial-withheld', probe => {
    probe.omit = options.omit;
    if (options.inject) probe.prepare = page => page.addInitScript(options.inject);
  });
  const allow = () => app('exploreallow', { token: preview.token });
  const result = await allow();
  assert.ok(!JSON.stringify(result).includes(external));
  await assert.rejects(allow());
  t.diagnostic(JSON.stringify({ visit: result.status, stop: result.refusal?.stop ?? result.boundary,
    steps: result.confirmed.length, elapsed: result.browserMs }));
  checkHost(net, options.paths ?? route);
  assert.deepEqual((await app('home')).saved, []);
  return result;
}

function completed(result) {
  assert.deepEqual(result.coverage, limitedCoverage());
  assert.equal(result.withheldFetches, undefined);
  assert.deepEqual(result.refusal, { pages: 3, denied: 1, failed: 1, network: 1, errors: 1, clicks: 2, anchors: 2 });
  assert.equal(result.idPauses, 3);
  assert.equal(result.idResponses, 3);
  assert.equal(result.requests, 3);
  assert.equal(result.blockedRequests, 0);
}

test('the ordinary interactive guest stops at the foreign script before either click', async t => {
  const app = workspace(temporary(t), { allowDiscovery: true });
  t.after(app.close);
  const result = await explore(t, app, { standard: true, paths: ['/'] });
  assert.deepEqual([result.status, result.reason, result.boundary, result.resource],
    ['interrupted', 'boundary', 'origin', 'script']);
  assert.equal(result.coverage, undefined);
  assert.deepEqual(result.confirmed, []);
  assert.equal(result.approve, undefined);
});

function configureWorker(cwd, options = {}) {
  const site = documents(options);
  simulateDocuments(cwd, site.body, site.article, false, {}, site.scripts);
  // Test-only witness in the worker. No expected refusal address, browser
  // event or response from exploration is supplied to the fresh guest.
  appendFileSync(join(cwd, 'playwright.config.mjs'), [
    '', "import { writeFileSync } from 'node:fs';",
    'process.once("trial-withheld", probe => {',
    '  probe.omit = ' + JSON.stringify(options.omit) + ';',
    options.inject ? '  probe.prepare = page => page.addInitScript(' + options.inject + ');' : '',
    '  process.once("exit", () => writeFileSync("observed.json", JSON.stringify({',
    '    lookups: state.lookups, requests: state.requests,',
    '    connections: state.connections.map(({ servername }) => ({ servername }))',
    '  })));',
    '});', '',
  ].join('\n'));
}

async function replay(t, app, saved, options = {}) {
  const preview = await app('export', saved);
  assert.deepEqual(preview.coverage, limitedCoverage());
  assert.ok(preview.filename.startsWith('limited-journey-revision-' + saved.revision + '-'));
  const { cwd, contents } = await extract(t, app, preview);
  assert.ok(!contents.includes(external) && !contents.includes(home));
  assert.ok(!contents.includes('"fetchDigests": ['));
  const manifest = JSON.parse(readFileSync(join(cwd, 'replay.json')));
  const receipt = JSON.parse(readFileSync(join(cwd, 'coverage.json')));
  assert.deepEqual(receipt, { reviewKey: saved.key, coverage: limitedCoverage(), refusalDigest: manifest.plan.refusalDigest });
  assert.match(receipt.refusalDigest, /^[a-f0-9]{64}$/);
  assert.ok(!JSON.stringify([preview, app.handoff(saved.key)]).includes(receipt.refusalDigest));
  assert.deepEqual(manifest.plan.coverage, receipt.coverage);
  assert.deepEqual(JSON.parse(readFileSync(join(cwd, 'progress.json'))).map(a => [a.outcome, a.coverage]),
    saved.attempts.map(a => [a.outcome, a.coverage]));
  assert.ok(readFileSync(join(cwd, 'README.txt')).includes(limitedCoverage().notice));
  configureWorker(cwd, options);
  let result;
  try { result = await replayExtraction(cwd); }
  catch (error) {
    if (error.code !== 1 || !/^indeterminate /.test(error.stdout)) throw error;
    result = replayResult(cwd);
  }
  t.diagnostic(JSON.stringify({ replay: result.unassisted.outcome, stop: result.refusal?.stop ?? result.boundary,
    steps: result.unassisted.confirmed.length, elapsed: result.elapsedMs }));
  checkHost(JSON.parse(readFileSync(join(cwd, 'observed.json'))), options.paths ?? route);
  assert.ok(!JSON.stringify(result).includes(external));
  return result;
}

test('one inert declaration and three refusal reports precede two independently verified clicks', async t => {
  const make = await trialGuest(t, configure);
  const app = make(t);
  const result = await explore(t, app);
  assert.equal(result.status, 'complete', result.reason);
  completed(result);
  assert.deepEqual(result.confirmed.map(step => [step.control.name, step.url, step.shows.name]), [
    ['Guides', start + 'article', 'Guides'],
    ['Alpine Trails', start + 'alpine', 'Alpine Trails'],
  ]);
  const saved = await app('approve', { token: result.approve });
  assert.deepEqual(saved.coverage, limitedCoverage());
  assert.deepEqual(app.handoff(saved.key).coverage, limitedCoverage());
  for (const step of app.handoff(saved.key).steps) {
    assert.equal(step.observed.verifiedInput, 'click');
    assert.equal(step.observed.keyboardActivation, 'unmeasured');
    assert.equal(step.observed.keyboardReachability, 'unmeasured');
  }
  const fresh = await replay(t, app, saved);
  completed(fresh);
  assert.deepEqual(fresh.unassisted, { outcome: 'limited', confirmed: ['step-1', 'step-2'] });
});

// Drop one report without changing the network decision. The late
// mutation runs after the link has passed preparation.
const faults = [
  ['missing declaration', { body: first }, 'missing'],
  ['duplicate declaration', { body: declaration + home }, 'inert'],
  ['different additional script', { body: declaration.replace('extra', 'second') + home }, 'inert'],
  ['missing request failure', { omit: 'request' }, 'incomplete'],
  ['missing native failure', { omit: 'network' }, 'incomplete'],
  ['missing element error', { omit: 'element' }, 'incomplete'],
  ['unrelated exception', { inject: () => {
    addEventListener('DOMContentLoaded', () => { throw Error('separate error'); });
  } }, 'scriptError'],
  ['late change', { inject: () => {
    addEventListener('pointerdown', () => { document.links[0].href = '/changed'; }, true);
  } }, 'element'],
];

test('refusal uncertainty, independent errors and changed links stop before navigation or a save', async t => {
  const make = await trialGuest(t, configure);
  for (const [label, options, why] of [
    ...faults,
    ['body handler', { body: '<body onload="void 0">' + home + '</body>' }, 'inert'],
    ['inline code', { body: home + '<script>void 0</script>' }, 'inert'],
    ['event handler', { body: home.replace('<a ', '<a onclick="return false" ') }, 'inert'],
    ['preload', { body: '<link rel="preload" as="script" href="' + external + '">' + home }, 'inert'],
    ['extra parameter', { body: home.replace('.js', '.js?v=1') }, 'scope'],
    ['protected address', { body: home.replace('extra', 'checkout') }, 'scope'],
    ['same origin', { body: home.replace(external, start + 'extra.js') }, 'scope'],
  ]) await t.test(label, async child => {
    const result = await explore(child, make(child), { ...options, paths: ['/'] });
    assert.equal(result.status, 'interrupted');
    assert.equal(result.reason, 'boundary');
    assert.equal(result.refusal.stop ?? result.boundary, why);
    if (why === 'incomplete' || !result.refusal.pages) assert.equal(result.coverage, undefined);
    assert.deepEqual(result.confirmed, []);
    assert.equal(result.approve, undefined);
  });
});

test('each fresh extraction verifies the refusal, target, address and arrival again', async t => {
  const make = await trialGuest(t, configure);
  const app = make(t);
  const firstRun = await explore(t, app);
  completed(firstRun);
  const saved = await app('approve', { token: firstRun.approve });
  for (const [label, options, why, paths = ['/'], confirmed = []] of [
    ...faults,
    ['changed script', { body: home.replace('extra', 'changed') }, 'review'],
    ['changed source document', { body: home.replace('Home', 'Library') }, 'review'],
    ['new dependency on destination', { index: declaration + listing }, 'additional', route.slice(0, 2)],
    ['changed destination link', { index: listing.replace('/alpine', '/other') }, undefined, route.slice(0, 2), ['step-1']],
    ['competing control', { index: listing + '<a href="/other">Alpine Trails</a>' }, undefined, route.slice(0, 2), ['step-1']],
    ['changed arrival heading', { last: '<h1>Other</h1>' }, undefined, route, ['step-1']],
  ]) await t.test(label, async child => {
    const run = await replay(child, app, saved, { ...options, paths });
    assert.equal(run.unassisted.outcome, 'indeterminate');
    assert.deepEqual(run.unassisted.confirmed, confirmed);
    if (why) assert.equal(run.refusal.stop ?? run.boundary, why);
    if (why === 'review' || why === 'incomplete' || !run.refusal.pages) assert.equal(run.coverage, undefined);
    if (confirmed.length) assert.deepEqual(run.coverage, limitedCoverage());
  });
});

// Separate first-party controls in the unmodified guest. The script (when
// present) belongs to this synthetic site. It never stands in for a refused
// response. Use the same link text and identical headings at two addresses.
const cancelEnter = 'document.links[0].onkeydown = e => { if (e.key === "Enter") e.preventDefault(); }';
for (const [scenario, behavior, input, arrival] of [
  ['no dependency with a pointer', null, 'click', '/article'],
  ['no dependency with Enter', null, 'Enter', '/article'],
  ['corrected destination', 'document.links[0].href = "/current"', 'click', '/current'],
  ['keyboard barrier', cancelEnter, 'Enter', null],
  ['same barrier with a pointer', cancelEnter, 'click', '/article'],
]) test('separate application control — ' + scenario, async t => {
  const net = transport(t.mock);
  net.body = first + (behavior ? '<script src="/behavior.js"></script>' : '');
  net.article = '<h1>Guides</h1>';
  net.scripts = {
    '/current': { body: net.article },
    '/behavior.js': { body: behavior, headers: { 'content-type': 'text/javascript' } },
  };
  const counts = { blockedRequests: 0 };
  const { page, guard, close } = await openGuest(start, counts, AbortSignal.timeout(30000), true);
  t.after(close);
  const link = page.getByRole('link', { name: 'Guides', exact: true });
  assert.equal(await link.count(), 1);
  assert.equal(await link.getAttribute('href'), arrival ?? '/article');
  const url = new URL(arrival ?? '/article', start).href;
  if (input === 'Enter') {
    await page.keyboard.press('Tab');
    assert.equal(await link.evaluate(el => el === document.activeElement), true);
    // Observe the native event after the site's own listener.
    await page.evaluate(() => addEventListener('keydown', event => {
      if (event.isTrusted && event.key === 'Enter' && event.defaultPrevented) {
        document.title = 'Enter was cancelled';
      }
    }, { once: true }));
  }
  guard.confirm();
  guard.arm(url);
  if (input === 'click') await link.click();
  else await page.keyboard.press('Enter');
  if (arrival) {
    await page.waitForURL(url);
    guard.confirm();
    assert.ok(await page.getByRole('heading', { level: 1, name: 'Guides', exact: true }).isVisible());
  } else {
    assert.equal(await page.title(), 'Enter was cancelled');
    assert.equal(page.url(), start);
  }
  assert.equal(counts.blockedRequests, 0);
  checkHost(net, ['/', ...(behavior ? ['/behavior.js'] : []), ...(arrival ? [arrival] : [])]);
});

test('limited coverage precedes the existing decisions by keyboard and Virtual', t =>
  reviewCoverage(t, documents(), brief));

test('limited coverage survives reopening, a local attempt, a fresh edit and both ZIPs', async t => {
  const make = await trialGuest(t, configure);
  const root = temporary(t);
  const first = make(t, root);
  const net = transport(t.mock);
  const visit = await explore(t, first, { net, forest: true });
  const saved = await first('approve', { token: visit.approve });
  first.close();
  const app = make(t, root);
  const original = await app('open', saved);
  assert.deepEqual(original.coverage, limitedCoverage());
  const packet = app.handoff(saved.key);
  assert.equal(packet.format, 3);
  assert.deepEqual(packet.assumptions, [limitedCoverage().notice]);
  assert.ok(!JSON.stringify(packet).includes(external));
  for (const coverage of [undefined, { ...packet.coverage, blocked: [] },
    { ...packet.coverage, actualImpact: 'none' }, { ...packet.coverage, keyboard: 'verified' }]) {
    assert.throws(() => app.handoff(saved.key, { ...packet, coverage }), /handoff mismatch/);
  }
  let worker;
  process.once('limited-worker', dir => {
    worker = dir;
    configureWorker(dir, { forest: true });
  });
  const tested = await app('run', { token: original.run });
  assert.equal(tested.attempts.length, 1);
  assert.equal(tested.attempts[0].outcome, 'limited');
  assert.deepEqual(tested.attempts[0].coverage, limitedCoverage());
  checkHost(JSON.parse(readFileSync(join(worker, 'observed.json'))), route);
  await assert.rejects(app('run', { token: original.run }));
  // A new attempt missing the browser failure cannot borrow the saved
  // refusal. Only the revision's own coverage and first attempt keep it.
  process.once('limited-worker', dir => {
    worker = dir;
    configureWorker(dir, { forest: true, omit: 'network' });
  });
  const interrupted = await app('run', { token: tested.run });
  assert.deepEqual(interrupted.coverage, limitedCoverage());
  assert.deepEqual(interrupted.attempts.map(a => [a.outcome, a.confirmed, a.coverage]),
    [['limited', 2, limitedCoverage()], ['indeterminate', 0, undefined]]);
  checkHost(JSON.parse(readFileSync(join(worker, 'observed.json'))), ['/']);
  const change = await app('revise', { key: saved.key, request: 'Open Forest Trails instead' });
  assert.deepEqual(change.tasks, [brief.replace('Alpine', 'Forest')]);
  checkHost(net, route);
  const revisedRoute = ['/', '/article', '/forest'];
  process.once('trial-withheld', () => {});
  const next = await app('exploreallow', { token: change.token });
  completed(next);
  checkHost(net, [...route, ...revisedRoute]);
  const revised = await app('approve', { token: next.approve });
  assert.equal(revised.revision, 2);
  assert.deepEqual(revised.coverage, limitedCoverage());
  assert.deepEqual(revised.attempts, []);
  assert.deepEqual(app.handoff(saved.key), packet);
  assert.equal(app.handoff(revised.key).steps[1].control.name, 'Forest Trails');
  completed(await replay(t, app, interrupted, { forest: true }));
  completed(await replay(t, app, revised, { forest: true, paths: revisedRoute }));

  // An edited history file cannot erase the limitation in portable progress
  // or smuggle an external address into the archive.
  const path = join(root, original.key, '000001-browser', 'summary.json');
  const summary = JSON.parse(readFileSync(path));
  summary.coverage.notice = external;
  writeFileSync(path, JSON.stringify(summary));
  const { contents, cwd } = await extract(t, app, await app('export', original));
  assert.ok(!contents.includes(external));
  assert.deepEqual(JSON.parse(readFileSync(join(cwd, 'progress.json')))[0],
    { target: 'browser', outcome: 'unknown' });
});

test('limited coverage cannot be removed or contradicted in a record or extraction', async t => {
  const make = await trialGuest(t, configure);
  const root = temporary(t);
  const app = make(t, root);
  const result = await explore(t, app);
  const saved = await app('approve', { token: result.approve });
  const { cwd } = await extract(t, app, await app('export', saved));
  const path = join(cwd, 'replay.json');
  const manifest = JSON.parse(readFileSync(path));
  // No packages installed, no network. Every mismatch must stop before
  // creating a grant, even when the inventory omits the coverage file.
  for (const change of [
    m => { delete m.files['coverage.json']; },
    m => { delete m.plan.coverage; },
    m => { m.plan.coverage.blocked.push(m.plan.coverage.blocked[0]); },
    m => { m.plan.coverage.actualImpact = 'none'; },
    m => { m.plan.refusalDigest = '0'.repeat(64); },
    m => { m.plan.steps.pop(); },
    m => {
      // A matching file checksum alone cannot change the reviewed decision.
      const bytes = JSON.stringify({ reviewKey: saved.key, coverage: { ...limitedCoverage(), level: 'full' },
        refusalDigest: m.plan.refusalDigest });
      writeFileSync(join(cwd, 'coverage.json'), bytes);
      m.files['coverage.json'] = hash('sha256', bytes);
    },
  ]) {
    const copy = structuredClone(manifest);
    change(copy);
    writeFileSync(path, JSON.stringify(copy));
    assert.throws(() => execFileSync(process.execPath, ['replay.mjs', '--allow-once', 'browser'],
      { cwd, env: {}, stdio: 'pipe' }), /AssertionError/);
    assert.equal(existsSync(join(cwd, 'runs')), false);
  }
  const file = join(root, readdirSync(root).find(name => name.startsWith('d-' + saved.key)));
  const record = JSON.parse(readFileSync(file));
  delete record.plan.coverage;
  writeFileSync(file, JSON.stringify(record));
  const blocked = await app('open', saved);
  assert.ok(blocked.blocked);
  assert.equal(blocked.run, undefined);
  assert.throws(() => app.handoff(saved.key));
  await assert.rejects(app('export', saved));
});
